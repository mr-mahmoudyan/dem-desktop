//! Trash: soft-deleted inbox items, tasks, projects, notes and habits. Kept 14 days, then purged.

use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};

use super::{GtdError, Result, like};

pub const RETENTION_MS: i64 = 14 * 24 * 60 * 60 * 1000;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TrashKind {
    Inbox,
    Task,
    Project,
    Note,
    Habit,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TrashRow {
    pub kind: TrashKind,
    pub id: String,
    pub title: String,
    /// "from [Project name]" for tasks and notes.
    pub from_project: Option<String>,
    pub deleted_at: i64,
    pub expires_at: i64,
    /// "Next actions", "Waiting for", "Maybe one day", "Inbox", "Projects", "Reference", "Habits"
    pub restores_to: &'static str,
    pub notes: String,
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct TrashQuery {
    pub kind: Option<TrashKind>,
    pub search: Option<String>,
}

fn task_destination(status: &str) -> &'static str {
    match status {
        "waiting" => "Waiting for",
        "someday" => "Maybe one day",
        _ => "Next actions",
    }
}

/// Newest deletion first. Tasks sent back to the Inbox are not listed (they were not deleted by the user).
pub fn list(conn: &Connection, q: &TrashQuery) -> Result<Vec<TrashRow>> {
    let pattern = q
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(like);
    let want = |k: TrashKind| q.kind.map_or(true, |w| w == k);
    let mut out: Vec<TrashRow> = Vec::new();
    let search = |col: &str| {
        if pattern.is_some() {
            format!(" AND {col} LIKE ?1 ESCAPE '\\'")
        } else {
            String::new()
        }
    };
    let args = |p: &Option<String>| -> Vec<String> { p.iter().cloned().collect() };

    if want(TrashKind::Inbox) {
        let sql = format!(
            "SELECT id, title, IFNULL(note, ''), deleted_at FROM inbox_item WHERE deleted_at IS NOT NULL{}",
            search("title")
        );
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(args(&pattern)), |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, i64>(3)?,
            ))
        })?;
        for r in rows {
            let (id, title, notes, deleted_at) = r?;
            out.push(TrashRow {
                kind: TrashKind::Inbox,
                id,
                title,
                from_project: None,
                deleted_at,
                expires_at: deleted_at + RETENTION_MS,
                restores_to: "Inbox",
                notes,
            });
        }
    }
    if want(TrashKind::Task) {
        let sql = format!(
            "SELECT t.id, t.title, t.notes, t.deleted_at, t.status, p.title FROM task t
               LEFT JOIN project p ON p.id = t.project_id
              WHERE t.deleted_at IS NOT NULL AND t.moved_to_inbox_at IS NULL{}",
            search("t.title")
        );
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(args(&pattern)), |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, i64>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, Option<String>>(5)?,
            ))
        })?;
        for r in rows {
            let (id, title, notes, deleted_at, status, project) = r?;
            out.push(TrashRow {
                kind: TrashKind::Task,
                id,
                title,
                from_project: project,
                deleted_at,
                expires_at: deleted_at + RETENTION_MS,
                restores_to: task_destination(&status),
                notes,
            });
        }
    }
    if want(TrashKind::Project) {
        let sql = format!(
            "SELECT id, title, notes, deleted_at FROM project WHERE deleted_at IS NOT NULL{}",
            search("title")
        );
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(args(&pattern)), |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, i64>(3)?,
            ))
        })?;
        for r in rows {
            let (id, title, notes, deleted_at) = r?;
            out.push(TrashRow {
                kind: TrashKind::Project,
                id,
                title,
                from_project: None,
                deleted_at,
                expires_at: deleted_at + RETENTION_MS,
                restores_to: "Projects",
                notes,
            });
        }
    }
    if want(TrashKind::Note) {
        let sql = format!(
            "SELECT n.id, n.title, n.body, n.deleted_at, p.title FROM note n LEFT JOIN project p ON p.id = n.project_id
              WHERE n.deleted_at IS NOT NULL{}", search("n.title"));
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(args(&pattern)), |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, i64>(3)?,
                r.get::<_, Option<String>>(4)?,
            ))
        })?;
        for r in rows {
            let (id, title, body, deleted_at, project) = r?;
            let title = if title.is_empty() {
                "Untitled note".to_string()
            } else {
                title
            };
            out.push(TrashRow {
                kind: TrashKind::Note,
                id,
                title,
                from_project: project,
                deleted_at,
                expires_at: deleted_at + RETENTION_MS,
                restores_to: "Reference",
                notes: body,
            });
        }
    }
    if want(TrashKind::Habit) {
        let sql = format!(
            "SELECT id, title, deleted_at FROM habit WHERE deleted_at IS NOT NULL{}",
            search("title")
        );
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(args(&pattern)), |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
            ))
        })?;
        for r in rows {
            let (id, title, deleted_at) = r?;
            out.push(TrashRow {
                kind: TrashKind::Habit,
                id,
                title,
                from_project: None,
                deleted_at,
                expires_at: deleted_at + RETENTION_MS,
                restores_to: "Habits",
                notes: String::new(),
            });
        }
    }
    out.sort_by(|a, b| {
        b.deleted_at
            .cmp(&a.deleted_at)
            .then_with(|| a.id.cmp(&b.id))
    });
    Ok(out)
}

/// Soft-deletes a task (used by Maybe one day and Waiting for).
pub fn trash_task(conn: &Connection, id: &str, now: i64) -> Result<()> {
    let n = conn.execute(
        "UPDATE task SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL AND moved_to_inbox_at IS NULL",
        params![id, now])?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

pub fn restore(conn: &Connection, kind: TrashKind, id: &str, now: i64) -> Result<()> {
    let sql = match kind {
        TrashKind::Inbox => {
            "UPDATE inbox_item SET deleted_at = NULL, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NOT NULL"
        }
        TrashKind::Task => {
            "UPDATE task SET deleted_at = NULL, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NOT NULL AND moved_to_inbox_at IS NULL"
        }
        TrashKind::Project => {
            "UPDATE project SET deleted_at = NULL, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NOT NULL"
        }
        TrashKind::Note => {
            "UPDATE note SET deleted_at = NULL, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NOT NULL"
        }
        TrashKind::Habit => {
            "UPDATE habit SET deleted_at = NULL, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NOT NULL"
        }
    };
    let n = conn.execute(sql, params![id, now])?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

/// Deletes the stored file when no inbox item or attachment still points at it. Best effort.
pub fn release_file(conn: &Connection, path: &str) {
    let refs: i64 = conn
        .query_row(
            "SELECT (SELECT COUNT(*) FROM inbox_item WHERE file_path = ?1) + (SELECT COUNT(*) FROM note_attachment WHERE file_path = ?1)",
            [path], |r| r.get(0))
        .unwrap_or(1); // on doubt keep the file
    if refs == 0 {
        let _ = std::fs::remove_file(path);
    }
}

fn files_of(conn: &Connection, sql: &str, id: &str) -> Result<Vec<String>> {
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map([id], |r| r.get::<_, String>(0))?;
    Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
}

/// Permanently removes one trashed item (and its dependent rows and files). Only items already in Trash.
pub fn delete_now(conn: &Connection, kind: TrashKind, id: &str) -> Result<()> {
    let (exists_sql, files_sql, delete_sqls): (&str, Option<&str>, &[&str]) = match kind {
        TrashKind::Inbox => (
            "SELECT COUNT(*) FROM inbox_item WHERE id = ?1 AND deleted_at IS NOT NULL",
            Some("SELECT file_path FROM inbox_item WHERE id = ?1 AND file_path IS NOT NULL"),
            &["DELETE FROM inbox_item WHERE id = ?1"],
        ),
        TrashKind::Task => (
            "SELECT COUNT(*) FROM task WHERE id = ?1 AND deleted_at IS NOT NULL AND moved_to_inbox_at IS NULL",
            None,
            &[
                "DELETE FROM subtask WHERE task_id = ?1",
                "DELETE FROM follow_up WHERE task_id = ?1",
                "DELETE FROM waiting_info WHERE task_id = ?1",
                "UPDATE waiting_info SET blocks_task_id = NULL WHERE blocks_task_id = ?1",
                "UPDATE focus_session SET task_id = NULL WHERE task_id = ?1",
                "DELETE FROM task WHERE id = ?1",
            ],
        ),
        TrashKind::Project => (
            "SELECT COUNT(*) FROM project WHERE id = ?1 AND deleted_at IS NOT NULL",
            None,
            &[
                "UPDATE task SET project_id = NULL WHERE project_id = ?1",
                "UPDATE note SET project_id = NULL WHERE project_id = ?1",
                "DELETE FROM project WHERE id = ?1",
            ],
        ),
        TrashKind::Note => (
            "SELECT COUNT(*) FROM note WHERE id = ?1 AND deleted_at IS NOT NULL",
            Some("SELECT file_path FROM note_attachment WHERE note_id = ?1"),
            &[
                "DELETE FROM note_attachment WHERE note_id = ?1",
                "DELETE FROM note_tag WHERE note_id = ?1",
                "DELETE FROM note WHERE id = ?1",
            ],
        ),
        TrashKind::Habit => (
            "SELECT COUNT(*) FROM habit WHERE id = ?1 AND deleted_at IS NOT NULL",
            None,
            &[
                "DELETE FROM habit_check WHERE habit_id = ?1",
                "DELETE FROM habit_step WHERE habit_id = ?1",
                "DELETE FROM habit WHERE id = ?1",
            ],
        ),
    };
    let n: i64 = conn.query_row(exists_sql, [id], |r| r.get(0))?;
    if n == 0 {
        return Err(GtdError::NotFound);
    }
    let files = match files_sql {
        Some(s) => files_of(conn, s, id)?,
        None => vec![],
    };
    for sql in delete_sqls {
        conn.execute(sql, [id])?;
    }
    for f in files {
        release_file(conn, &f);
    }
    Ok(())
}

/// Items whose retention has ended, as (kind, id).
fn expired(conn: &Connection, cutoff: i64) -> Result<Vec<(TrashKind, String)>> {
    let mut out = Vec::new();
    for (kind, sql) in [
        (
            TrashKind::Inbox,
            "SELECT id FROM inbox_item WHERE deleted_at IS NOT NULL AND deleted_at <= ?1",
        ),
        // includes tasks sent back to the Inbox: they are removed after the same 14 days
        (
            TrashKind::Task,
            "SELECT id FROM task WHERE deleted_at IS NOT NULL AND deleted_at <= ?1",
        ),
        (
            TrashKind::Project,
            "SELECT id FROM project WHERE deleted_at IS NOT NULL AND deleted_at <= ?1",
        ),
        (
            TrashKind::Note,
            "SELECT id FROM note WHERE deleted_at IS NOT NULL AND deleted_at <= ?1",
        ),
        (
            TrashKind::Habit,
            "SELECT id FROM habit WHERE deleted_at IS NOT NULL AND deleted_at <= ?1",
        ),
    ] {
        let mut stmt = conn.prepare(sql)?;
        let rows = stmt.query_map([cutoff], |r| r.get::<_, String>(0))?;
        for id in rows {
            out.push((kind, id?));
        }
    }
    Ok(out)
}

fn purge(conn: &mut Connection, items: Vec<(TrashKind, String)>) -> Result<usize> {
    let tx = conn.transaction()?;
    for (kind, id) in &items {
        // moved-to-inbox tasks are not "in Trash" for delete_now, so mark them eligible first
        if *kind == TrashKind::Task {
            tx.execute(
                "UPDATE task SET moved_to_inbox_at = NULL WHERE id = ?1",
                [id],
            )?;
        }
        delete_now(&tx, *kind, id)?;
    }
    tx.commit()?;
    Ok(items.len())
}

/// Run at startup and every few hours. Returns how many items were removed for good.
pub fn purge_expired(conn: &mut Connection, now: i64) -> Result<usize> {
    let items = expired(conn, now - RETENTION_MS)?;
    purge(conn, items)
}

/// "Empty trash": everything currently listed (tasks sent back to the Inbox keep their 14 days).
pub fn empty(conn: &mut Connection) -> Result<usize> {
    let items = list(conn, &TrashQuery::default())?
        .into_iter()
        .map(|r| (r.kind, r.id))
        .collect();
    purge(conn, items)
}

// -------------------------------------------------------------- tests

#[cfg(test)]
mod tests {
    use super::super::testutil::{db, project, task};
    use super::super::{next_actions, notes, waiting};
    use super::*;
    use crate::db::inbox;
    use std::fs;

    fn row_ids(v: Vec<TrashRow>) -> Vec<String> {
        v.into_iter().map(|r| r.id).collect()
    }
    fn count(c: &Connection, table: &str) -> i64 {
        c.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0))
            .unwrap()
    }

    fn seed(c: &mut Connection) {
        project(c, "p1", "Website");
        task(c, "t1", "Write copy", "next", 1);
        task(c, "t2", "Chase quote", "next", 1);
        c.execute("UPDATE task SET project_id = 'p1' WHERE id = 't1'", [])
            .unwrap();
        inbox::create_text(c, "i1", "Idea", 1).unwrap();
        notes::create(
            c,
            "n1",
            &notes::NoteEdit {
                title: "Wifi".into(),
                body: "pw".into(),
                folder_id: None,
                project_id: Some("p1".into()),
                pinned: false,
                tags: vec![],
            },
            1,
        )
        .unwrap();
        c.execute("UPDATE task SET deleted_at = 100 WHERE id = 't1'", [])
            .unwrap();
        inbox::trash(c, "i1", 200).unwrap();
        notes::trash(c, "n1", 300).unwrap();
        c.execute("UPDATE project SET deleted_at = 400 WHERE id = 'p1'", [])
            .unwrap();
    }

    #[test]
    fn lists_all_kinds_newest_first_with_expiry() {
        let mut c = db();
        seed(&mut c);
        let all = list(&c, &TrashQuery::default()).unwrap();
        assert_eq!(row_ids(all.clone()), ["p1", "n1", "i1", "t1"]);
        assert_eq!(all[3].expires_at, 100 + RETENTION_MS);
        assert_eq!(
            (all[3].from_project.as_deref(), all[3].restores_to),
            (Some("Website"), "Next actions")
        );
        assert_eq!(all[1].restores_to, "Reference");
        assert_eq!(
            row_ids(
                list(
                    &c,
                    &TrashQuery {
                        kind: Some(TrashKind::Task),
                        search: None
                    }
                )
                .unwrap()
            ),
            ["t1"]
        );
        assert_eq!(
            row_ids(
                list(
                    &c,
                    &TrashQuery {
                        kind: None,
                        search: Some("WIFI".into())
                    }
                )
                .unwrap()
            ),
            ["n1"]
        );
        assert!(
            list(
                &c,
                &TrashQuery {
                    kind: None,
                    search: Some("zzz".into())
                }
            )
            .unwrap()
            .is_empty()
        );
    }

    #[test]
    fn trash_task_hides_a_task_and_restore_brings_it_back() {
        let c = db();
        task(&c, "s", "Learn pottery", "someday", 1);
        trash_task(&c, "s", 100).unwrap();
        assert!(
            next_actions::list_someday(&c, &Default::default())
                .unwrap()
                .is_empty()
        );
        let rows = list(&c, &TrashQuery::default()).unwrap();
        assert_eq!(
            (rows[0].id.as_str(), rows[0].restores_to, rows[0].deleted_at),
            ("s", "Maybe one day", 100)
        );
        assert!(matches!(trash_task(&c, "s", 101), Err(GtdError::NotFound)));
        restore(&c, TrashKind::Task, "s", 102).unwrap();
        assert_eq!(
            next_actions::list_someday(&c, &Default::default())
                .unwrap()
                .len(),
            1
        );
    }

    #[test]
    fn task_destination_follows_status() {
        let c = db();
        task(&c, "w", "W", "waiting", 1);
        task(&c, "s", "S", "someday", 1);
        c.execute("UPDATE task SET deleted_at = 5", []).unwrap();
        let rows = list(&c, &TrashQuery::default()).unwrap();
        let dest = |id: &str| rows.iter().find(|r| r.id == id).unwrap().restores_to;
        assert_eq!((dest("w"), dest("s")), ("Waiting for", "Maybe one day"));
    }

    #[test]
    fn back_to_inbox_tasks_are_not_listed_or_restorable() {
        let mut c = db();
        task(&c, "a", "Unclear", "next", 1);
        next_actions::back_to_inbox(&mut c, "a", "i1", 10).unwrap();
        assert!(list(&c, &TrashQuery::default()).unwrap().is_empty());
        assert!(matches!(
            restore(&c, TrashKind::Task, "a", 11),
            Err(GtdError::NotFound)
        ));
        assert!(matches!(
            delete_now(&c, TrashKind::Task, "a"),
            Err(GtdError::NotFound)
        ));
        assert_eq!(empty(&mut c).unwrap(), 0);
        assert_eq!(count(&c, "task"), 1);
    }

    #[test]
    fn restore_each_kind() {
        let mut c = db();
        seed(&mut c);
        for (k, id) in [
            (TrashKind::Task, "t1"),
            (TrashKind::Inbox, "i1"),
            (TrashKind::Note, "n1"),
            (TrashKind::Project, "p1"),
        ] {
            restore(&c, k, id, 999).unwrap();
            assert!(matches!(restore(&c, k, id, 999), Err(GtdError::NotFound)));
        }
        assert!(list(&c, &TrashQuery::default()).unwrap().is_empty());
        assert_eq!(
            next_actions::list_next(&c, &Default::default())
                .unwrap()
                .len(),
            2
        );
        assert_eq!(inbox::count_open(&c).unwrap(), 1);
    }

    #[test]
    fn delete_now_only_touches_trashed_items_and_cleans_up() {
        let c = db();
        waiting::create(
            &c,
            "w1",
            &waiting::NewWaiting {
                what: "Quote".into(),
                person: "Lena".into(),
                project_id: None,
                channel: None,
                asked_on: None,
                follow_up_on: None,
                note: None,
            },
            1,
        )
        .unwrap();
        waiting::log_follow_up(&c, "f1", "w1", "Emailed", "2026-12-01", 1).unwrap();
        task(&c, "blocked", "Blocked task", "next", 1);
        c.execute(
            "UPDATE waiting_info SET blocks_task_id = 'blocked' WHERE task_id = 'w1'",
            [],
        )
        .unwrap();
        next_actions::subtask_add(&c, "s1", "blocked", "Step", 1).unwrap();
        super::super::testutil::focus(&c, "fs1", "blocked", 1000, true);

        assert!(matches!(
            delete_now(&c, TrashKind::Task, "w1"),
            Err(GtdError::NotFound)
        )); // not trashed yet
        c.execute(
            "UPDATE task SET deleted_at = 5 WHERE id IN ('w1', 'blocked')",
            [],
        )
        .unwrap();
        delete_now(&c, TrashKind::Task, "w1").unwrap();
        assert_eq!((count(&c, "waiting_info"), count(&c, "follow_up")), (0, 0));
        delete_now(&c, TrashKind::Task, "blocked").unwrap();
        assert_eq!((count(&c, "task"), count(&c, "subtask")), (0, 0));
        let sid: Option<String> = c
            .query_row(
                "SELECT task_id FROM focus_session WHERE id='fs1'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(sid, None); // session history kept, link cleared
    }

    #[test]
    fn deleting_inbox_item_and_note_removes_files_unless_shared() {
        let c = db();
        let dir = std::env::temp_dir().join("dem-trash-test-files");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let src = dir.join("scan.pdf");
        fs::write(&src, b"x").unwrap();
        let store = dir.join("store");
        let item = inbox::create_file(&c, "i1", &store, &src, 1).unwrap();
        let path = item.file_path.clone().unwrap();

        // the same stored file is also attached to a note (inbox item clarified as Reference)
        notes::create(
            &c,
            "n1",
            &notes::NoteEdit {
                title: "Scan".into(),
                body: String::new(),
                folder_id: None,
                project_id: None,
                pinned: false,
                tags: vec![],
            },
            1,
        )
        .unwrap();
        notes::link_file(&c, "a1", "n1", &path, "scan.pdf", "application/pdf", 1, 1).unwrap();

        inbox::trash(&c, "i1", 5).unwrap();
        delete_now(&c, TrashKind::Inbox, "i1").unwrap();
        assert!(
            std::path::Path::new(&path).exists(),
            "still used by the note"
        );

        notes::trash(&c, "n1", 6).unwrap();
        delete_now(&c, TrashKind::Note, "n1").unwrap();
        assert!(!std::path::Path::new(&path).exists());
        assert_eq!(
            (
                count(&c, "note"),
                count(&c, "note_attachment"),
                count(&c, "inbox_item")
            ),
            (0, 0, 0)
        );
    }

    #[test]
    fn deleting_a_project_keeps_its_tasks_and_notes() {
        let mut c = db();
        seed(&mut c);
        c.execute("UPDATE task SET deleted_at = NULL WHERE id = 't1'", [])
            .unwrap();
        delete_now(&c, TrashKind::Project, "p1").unwrap();
        assert!(
            next_actions::get_row(&c, "t1")
                .unwrap()
                .project_id
                .is_none()
        );
        let pid: Option<String> = c
            .query_row("SELECT project_id FROM note WHERE id='n1'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(pid, None);
    }

    #[test]
    fn purge_expired_uses_the_14_day_cutoff() {
        let mut c = db();
        seed(&mut c); // deleted_at: t1=100, i1=200, n1=300, p1=400
        let now = 200 + RETENTION_MS; // t1 and i1 are exactly due; n1 and p1 are not
        assert_eq!(purge_expired(&mut c, now).unwrap(), 2);
        assert_eq!(
            row_ids(list(&c, &TrashQuery::default()).unwrap()),
            ["p1", "n1"]
        );
        assert_eq!(purge_expired(&mut c, now).unwrap(), 0);
        assert_eq!(purge_expired(&mut c, 10_000 + RETENTION_MS).unwrap(), 2);
        assert!(list(&c, &TrashQuery::default()).unwrap().is_empty());
    }

    #[test]
    fn purge_also_removes_expired_back_to_inbox_tasks() {
        let mut c = db();
        task(&c, "a", "Unclear", "next", 1);
        next_actions::back_to_inbox(&mut c, "a", "i1", 10).unwrap();
        assert_eq!(purge_expired(&mut c, 10 + RETENTION_MS).unwrap(), 1);
        assert_eq!(count(&c, "task"), 0);
        assert_eq!(inbox::count_open(&c).unwrap(), 1); // the inbox item it created stays
    }

    #[test]
    fn empty_trash_removes_everything_listed_atomically() {
        let mut c = db();
        seed(&mut c);
        assert_eq!(empty(&mut c).unwrap(), 4);
        assert_eq!(
            (
                count(&c, "task") - 1,
                count(&c, "inbox_item"),
                count(&c, "note"),
                count(&c, "project")
            ),
            (0, 0, 0, 0)
        ); // t2 untouched
    }
}
