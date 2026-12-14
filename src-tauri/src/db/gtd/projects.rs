//! Projects page: list with progress, detail, edit, status, trash, add a task.
//! "Subtasks" on the page are the project's tasks: Next actions (`next`) and finished ones (`done`).
//! Waiting-for and Maybe-one-day tasks are not counted. A project's "On hold" is status `someday`.
//! Pure repositories: no Tauri imports. `now` (Unix ms UTC) and ids are parameters.

use rusqlite::{Connection, Row, params};
use serde::{Deserialize, Serialize};

use super::{GtdError, MAX_NOTES_CHARS, MAX_TITLE_CHARS, Result, check_len, project_exists};

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ProjectStatus {
    Active,
    Someday,
    Done,
}

impl ProjectStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            ProjectStatus::Active => "active",
            ProjectStatus::Someday => "someday",
            ProjectStatus::Done => "done",
        }
    }

    fn parse(s: &str) -> ProjectStatus {
        match s {
            "someday" => ProjectStatus::Someday,
            "done" => ProjectStatus::Done,
            _ => ProjectStatus::Active,
        }
    }
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectRow {
    pub id: String,
    pub title: String,
    pub status: ProjectStatus,
    pub created_at: i64,
    pub task_total: i64,
    pub task_done: i64,
    /// Finished focus time on all tasks of the project (same rule as `stats::focus_stats`).
    pub focused_ms: i64,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectTask {
    pub id: String,
    pub title: String,
    pub done: bool,
    pub focused_ms: i64,
    pub created_at: i64,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDetail {
    #[serde(flatten)]
    pub row: ProjectRow,
    /// "Desired outcome". Stored in `project.notes`.
    pub outcome: String,
    /// Focus time since `since_week` (the UI sends the local Monday midnight).
    pub week_ms: i64,
    pub tasks: Vec<ProjectTask>,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ProjectEdit {
    pub title: String,
    pub outcome: String,
}

const ROW_SQL: &str = "SELECT p.id, p.title, p.status, p.created_at,
    (SELECT COUNT(*) FROM task t WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status IN ('next', 'done')),
    (SELECT COUNT(*) FROM task t WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status = 'done'),
    (SELECT COALESCE(SUM(f.focused_ms), 0) FROM focus_session f JOIN task t ON t.id = f.task_id
       WHERE t.project_id = p.id AND f.kind = 'focus' AND f.ended_at IS NOT NULL)
  FROM project p";

fn row(r: &Row<'_>) -> rusqlite::Result<ProjectRow> {
    Ok(ProjectRow {
        id: r.get(0)?,
        title: r.get(1)?,
        status: ProjectStatus::parse(&r.get::<_, String>(2)?),
        created_at: r.get(3)?,
        task_total: r.get(4)?,
        task_done: r.get(5)?,
        focused_ms: r.get(6)?,
    })
}

fn get_row(conn: &Connection, id: &str) -> Result<ProjectRow> {
    let sql = format!("{ROW_SQL} WHERE p.id = ?1 AND p.deleted_at IS NULL");
    match conn.query_row(&sql, [id], row) {
        Ok(r) => Ok(r),
        Err(rusqlite::Error::QueryReturnedNoRows) => Err(GtdError::NotFound),
        Err(e) => Err(e.into()),
    }
}

/// Projects with the given status, newest first.
pub fn list(conn: &Connection, status: ProjectStatus) -> Result<Vec<ProjectRow>> {
    let sql = format!(
        "{ROW_SQL} WHERE p.deleted_at IS NULL AND p.status = ?1 ORDER BY p.created_at DESC, p.id DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([status.as_str()], row)?;
    Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
}

pub fn detail(conn: &Connection, id: &str, since_week: i64) -> Result<ProjectDetail> {
    let row = get_row(conn, id)?;
    let outcome: String = conn.query_row("SELECT notes FROM project WHERE id = ?1", [id], |r| {
        r.get(0)
    })?;
    let week_ms: i64 = conn.query_row(
        "SELECT COALESCE(SUM(f.focused_ms), 0) FROM focus_session f JOIN task t ON t.id = f.task_id
         WHERE t.project_id = ?1 AND f.kind = 'focus' AND f.ended_at IS NOT NULL AND f.started_at >= ?2",
        params![id, since_week],
        |r| r.get(0),
    )?;
    let mut stmt = conn.prepare(
        "SELECT t.id, t.title, t.status = 'done', t.created_at,
                (SELECT COALESCE(SUM(f.focused_ms), 0) FROM focus_session f
                   WHERE f.task_id = t.id AND f.kind = 'focus' AND f.ended_at IS NOT NULL)
         FROM task t
         WHERE t.project_id = ?1 AND t.deleted_at IS NULL AND t.status IN ('next', 'done')
         ORDER BY t.created_at, t.id",
    )?;
    let tasks = stmt
        .query_map([id], |r| {
            Ok(ProjectTask {
                id: r.get(0)?,
                title: r.get(1)?,
                done: r.get::<_, i64>(2)? != 0,
                created_at: r.get(3)?,
                focused_ms: r.get(4)?,
            })
        })?
        .collect::<std::result::Result<Vec<_>, _>>()?;
    Ok(ProjectDetail {
        row,
        outcome,
        week_ms,
        tasks,
    })
}

fn clean_title(title: &str) -> Result<String> {
    let title = title.trim();
    if title.is_empty() {
        return Err(GtdError::Invalid("Write a name first"));
    }
    check_len(title, MAX_TITLE_CHARS, "That name is too long")?;
    Ok(title.to_string())
}

pub fn create(conn: &Connection, id: &str, title: &str, now: i64) -> Result<ProjectRow> {
    let title = clean_title(title)?;
    conn.execute(
        "INSERT INTO project (id, title, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)",
        params![id, title, now],
    )?;
    get_row(conn, id)
}

pub fn update(conn: &Connection, id: &str, edit: &ProjectEdit, now: i64) -> Result<()> {
    let title = clean_title(&edit.title)?;
    let outcome = edit.outcome.trim();
    check_len(outcome, MAX_NOTES_CHARS, "That outcome is too long")?;
    let n = conn.execute(
        "UPDATE project SET title = ?2, notes = ?3, updated_at = ?4 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, title, outcome, now],
    )?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

pub fn set_status(conn: &Connection, id: &str, status: ProjectStatus, now: i64) -> Result<()> {
    let n = conn.execute(
        "UPDATE project SET status = ?2, updated_at = ?3 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, status.as_str(), now],
    )?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

/// Soft delete. Restoring and purging go through `trash`.
pub fn trash(conn: &Connection, id: &str, now: i64) -> Result<()> {
    let n = conn.execute(
        "UPDATE project SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

/// A new Next action inside the project.
pub fn add_task(
    conn: &Connection,
    project_id: &str,
    task_id: &str,
    title: &str,
    now: i64,
) -> Result<ProjectTask> {
    project_exists(conn, project_id)?;
    let title = clean_title(title).map_err(|_| GtdError::Invalid("Write a title first"))?;
    conn.execute(
        "INSERT INTO task (id, title, status, project_id, created_at, updated_at) VALUES (?1, ?2, 'next', ?3, ?4, ?4)",
        params![task_id, title, project_id, now],
    )?;
    Ok(ProjectTask {
        id: task_id.to_string(),
        title,
        done: false,
        focused_ms: 0,
        created_at: now,
    })
}

#[cfg(test)]
mod tests {
    use super::super::testutil::{db, focus, project, task};
    use super::super::trash as trash_mod;
    use super::*;

    fn in_project(c: &Connection, id: &str, project_id: &str) {
        c.execute(
            "UPDATE task SET project_id = ?2 WHERE id = ?1",
            params![id, project_id],
        )
        .unwrap();
    }

    #[test]
    fn list_counts_next_and_done_tasks_and_focus_time() {
        let c = db();
        project(&c, "p1", "Website");
        task(&c, "a", "Write copy", "done", 1);
        task(&c, "b", "Design", "next", 2);
        task(&c, "w", "Ask client", "waiting", 3);
        task(&c, "s", "Blog idea", "someday", 4);
        for id in ["a", "b", "w", "s"] {
            in_project(&c, id, "p1");
        }
        focus(&c, "f1", "a", 40 * 60_000, true);
        focus(&c, "f2", "b", 5 * 60_000, true);
        focus(&c, "f3", "b", 99 * 60_000, false); // still running: not counted

        let rows = list(&c, ProjectStatus::Active).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!((rows[0].task_total, rows[0].task_done), (2, 1)); // waiting and someday are left out
        assert_eq!(rows[0].focused_ms, 45 * 60_000);
    }

    #[test]
    fn list_filters_by_status_newest_first_and_hides_trashed() {
        let c = db();
        project(&c, "p1", "Old");
        project(&c, "p2", "New");
        project(&c, "p3", "Paused");
        project(&c, "p4", "Gone");
        c.execute("UPDATE project SET created_at = 5 WHERE id = 'p2'", [])
            .unwrap();
        set_status(&c, "p3", ProjectStatus::Someday, 9).unwrap();
        trash(&c, "p4", 9).unwrap();

        let active: Vec<_> = list(&c, ProjectStatus::Active)
            .unwrap()
            .into_iter()
            .map(|r| r.id)
            .collect();
        assert_eq!(active, ["p2", "p1"]);
        assert_eq!(list(&c, ProjectStatus::Someday).unwrap()[0].id, "p3");
        assert!(list(&c, ProjectStatus::Done).unwrap().is_empty());
    }

    #[test]
    fn detail_lists_tasks_in_order_with_time_and_week_focus() {
        let c = db();
        project(&c, "p1", "Website");
        task(&c, "b", "Second", "next", 20);
        task(&c, "a", "First", "done", 10);
        task(&c, "x", "Deleted", "next", 30);
        task(&c, "w", "Waiting", "waiting", 40);
        for id in ["a", "b", "x", "w"] {
            in_project(&c, id, "p1");
        }
        c.execute("UPDATE task SET deleted_at = 1 WHERE id = 'x'", [])
            .unwrap();
        c.execute(
            "UPDATE project SET notes = 'Site is live' WHERE id = 'p1'",
            [],
        )
        .unwrap();
        // started_at: 100 (before the week), 1000 and 2000 (inside)
        for (id, task_id, started, ms) in [
            ("f1", "a", 100, 60_000),
            ("f2", "a", 1000, 120_000),
            ("f3", "b", 2000, 30_000),
        ] {
            c.execute(
                "INSERT INTO focus_session (id, task_id, kind, planned_seconds, started_at, ended_at, outcome, focused_ms)
                 VALUES (?1, ?2, 'focus', 1500, ?3, ?3 + 1, 'completed', ?4)",
                params![id, task_id, started, ms],
            ).unwrap();
        }

        let d = detail(&c, "p1", 1000).unwrap();
        assert_eq!(d.outcome, "Site is live");
        assert_eq!(d.row.focused_ms, 210_000);
        assert_eq!(d.week_ms, 150_000); // the session at 1000 counts: the week starts at or before it
        let titles: Vec<_> = d
            .tasks
            .iter()
            .map(|t| (t.title.as_str(), t.done, t.focused_ms))
            .collect();
        assert_eq!(
            titles,
            [("First", true, 180_000), ("Second", false, 30_000)]
        );
    }

    #[test]
    fn create_trims_and_rejects_empty_or_long_names() {
        let c = db();
        let p = create(&c, "p1", "  DEM app  ", 7).unwrap();
        assert_eq!(
            (p.title.as_str(), p.created_at, p.task_total),
            ("DEM app", 7, 0)
        );
        assert!(matches!(
            create(&c, "p2", "   ", 7),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            create(&c, "p3", &"x".repeat(MAX_TITLE_CHARS + 1), 7),
            Err(GtdError::Invalid(_))
        ));
    }

    #[test]
    fn update_saves_title_and_outcome_and_validates() {
        let c = db();
        project(&c, "p1", "Old");
        update(
            &c,
            "p1",
            &ProjectEdit {
                title: " New ".into(),
                outcome: " Done means live ".into(),
            },
            5,
        )
        .unwrap();
        let d = detail(&c, "p1", 0).unwrap();
        assert_eq!(
            (d.row.title.as_str(), d.outcome.as_str()),
            ("New", "Done means live")
        );
        assert!(matches!(
            update(
                &c,
                "p1",
                &ProjectEdit {
                    title: "".into(),
                    outcome: "".into()
                },
                5
            ),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            update(
                &c,
                "nope",
                &ProjectEdit {
                    title: "A".into(),
                    outcome: "".into()
                },
                5
            ),
            Err(GtdError::NotFound)
        ));
    }

    #[test]
    fn status_changes_and_trash_roundtrip() {
        let c = db();
        project(&c, "p1", "Website");
        set_status(&c, "p1", ProjectStatus::Done, 5).unwrap();
        assert_eq!(get_row(&c, "p1").unwrap().status, ProjectStatus::Done);

        trash(&c, "p1", 6).unwrap();
        assert!(matches!(get_row(&c, "p1"), Err(GtdError::NotFound)));
        assert!(matches!(trash(&c, "p1", 7), Err(GtdError::NotFound)));
        assert!(matches!(
            set_status(&c, "p1", ProjectStatus::Active, 7),
            Err(GtdError::NotFound)
        ));

        trash_mod::restore(&c, trash_mod::TrashKind::Project, "p1", 8).unwrap();
        assert_eq!(get_row(&c, "p1").unwrap().status, ProjectStatus::Done); // comes back as it was
    }

    #[test]
    fn add_task_creates_a_next_action_in_the_project() {
        let c = db();
        project(&c, "p1", "Website");
        let t = add_task(&c, "p1", "t1", "  Write copy ", 9).unwrap();
        assert_eq!((t.title.as_str(), t.done), ("Write copy", false));

        let d = detail(&c, "p1", 0).unwrap();
        assert_eq!(d.tasks.len(), 1);
        let status: String = c
            .query_row("SELECT status FROM task WHERE id = 't1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(status, "next");

        assert!(matches!(
            add_task(&c, "p1", "t2", "  ", 9),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            add_task(&c, "nope", "t3", "A", 9),
            Err(GtdError::Invalid(_))
        ));
    }
}
