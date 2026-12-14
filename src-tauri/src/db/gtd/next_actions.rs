//! Next actions (List / Matrix / Done), Maybe one day, subtasks, back to Inbox.

use rusqlite::{Connection, Row, params, params_from_iter, types::Value};
use serde::{Deserialize, Serialize};

use super::{
    GtdError, MAX_NOTES_CHARS, MAX_TITLE_CHARS, Result, check_len, dates, like, project_exists,
};

// ------------------------------------------------------------ matrix

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Quadrant {
    DoFirst,
    Schedule,
    Delegate,
    LetGo,
    Unsorted,
}

/// (sorted, important, urgent) stored for a quadrant.
pub fn flags(q: Quadrant) -> (bool, bool, bool) {
    match q {
        Quadrant::DoFirst => (true, true, true),
        Quadrant::Schedule => (true, true, false),
        Quadrant::Delegate => (true, false, true),
        Quadrant::LetGo => (true, false, false),
        Quadrant::Unsorted => (false, false, false),
    }
}

pub fn quadrant_of(sorted: bool, important: bool, urgent: bool) -> Quadrant {
    match (sorted, important, urgent) {
        (false, _, _) => Quadrant::Unsorted,
        (true, true, true) => Quadrant::DoFirst,
        (true, true, false) => Quadrant::Schedule,
        (true, false, true) => Quadrant::Delegate,
        (true, false, false) => Quadrant::LetGo,
    }
}

fn quadrant_sql(q: Quadrant) -> &'static str {
    match q {
        Quadrant::DoFirst => "t.sorted = 1 AND t.important = 1 AND t.urgent = 1",
        Quadrant::Schedule => "t.sorted = 1 AND t.important = 1 AND t.urgent = 0",
        Quadrant::Delegate => "t.sorted = 1 AND t.important = 0 AND t.urgent = 1",
        Quadrant::LetGo => "t.sorted = 1 AND t.important = 0 AND t.urgent = 0",
        Quadrant::Unsorted => "t.sorted = 0",
    }
}

// -------------------------------------------------------------- rows

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TaskRow {
    pub id: String,
    pub title: String,
    pub notes: String,
    pub status: String,
    pub project_id: Option<String>,
    pub project_title: Option<String>,
    pub due_date: Option<String>,
    pub estimate_min: Option<i64>,
    pub quadrant: Quadrant,
    pub completed_at: Option<i64>,
    pub created_at: i64,
    pub subtask_total: i64,
    pub subtask_done: i64,
    /// Total focused time on this task, all sessions.
    pub focused_ms: i64,
    pub sessions: i64,
}

const SELECT: &str = "SELECT t.id, t.title, t.notes, t.status, t.project_id, p.title, t.due_date, t.estimate_min,
    t.sorted, t.important, t.urgent, t.completed_at, t.created_at,
    (SELECT COUNT(*) FROM subtask s WHERE s.task_id = t.id),
    (SELECT COUNT(*) FROM subtask s WHERE s.task_id = t.id AND s.done = 1),
    (SELECT COALESCE(SUM(f.focused_ms), 0) FROM focus_session f WHERE f.task_id = t.id AND f.kind = 'focus'),
    (SELECT COUNT(*) FROM focus_session f WHERE f.task_id = t.id AND f.kind = 'focus' AND f.ended_at IS NOT NULL)
  FROM task t LEFT JOIN project p ON p.id = t.project_id AND p.deleted_at IS NULL";

fn row(r: &Row<'_>) -> rusqlite::Result<TaskRow> {
    Ok(TaskRow {
        id: r.get(0)?,
        title: r.get(1)?,
        notes: r.get(2)?,
        status: r.get(3)?,
        project_id: r.get(4)?,
        project_title: r.get(5)?,
        due_date: r.get(6)?,
        estimate_min: r.get(7)?,
        quadrant: quadrant_of(
            r.get::<_, i64>(8)? != 0,
            r.get::<_, i64>(9)? != 0,
            r.get::<_, i64>(10)? != 0,
        ),
        completed_at: r.get(11)?,
        created_at: r.get(12)?,
        subtask_total: r.get(13)?,
        subtask_done: r.get(14)?,
        focused_ms: r.get(15)?,
        sessions: r.get(16)?,
    })
}

fn fetch(
    conn: &Connection,
    where_sql: &str,
    args: Vec<Value>,
    order: &str,
) -> Result<Vec<TaskRow>> {
    let sql = format!("{SELECT} WHERE {where_sql} ORDER BY {order}");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(args), row)?;
    Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
}

pub fn get_row(conn: &Connection, id: &str) -> Result<TaskRow> {
    fetch(
        conn,
        "t.id = ?1 AND t.deleted_at IS NULL",
        vec![id.to_string().into()],
        "t.id",
    )?
    .into_iter()
    .next()
    .ok_or(GtdError::NotFound)
}

// ----------------------------------------------------------- queries

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct TaskQuery {
    pub quadrant: Option<Quadrant>,
    pub project_id: Option<String>,
    pub search: Option<String>,
    /// Done list only: completed at or after this Unix ms (the UI sends the local start of today/week/month).
    pub since: Option<i64>,
}

fn filters(base: &str, q: &TaskQuery) -> (String, Vec<Value>) {
    let mut sql = format!("t.deleted_at IS NULL AND t.moved_to_inbox_at IS NULL AND {base}");
    let mut args: Vec<Value> = Vec::new();
    if let Some(quad) = q.quadrant {
        sql.push_str(&format!(" AND {}", quadrant_sql(quad)));
    }
    if let Some(p) = q.project_id.as_deref().filter(|p| !p.is_empty()) {
        args.push(p.to_string().into());
        sql.push_str(&format!(" AND t.project_id = ?{}", args.len()));
    }
    if let Some(s) = q.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        args.push(like(s).into());
        let n = args.len();
        sql.push_str(&format!(
            " AND (t.title LIKE ?{n} ESCAPE '\\' OR t.notes LIKE ?{n} ESCAPE '\\')"
        ));
    }
    (sql, args)
}

/// Open next actions: soonest due first, then newest.
pub fn list_next(conn: &Connection, q: &TaskQuery) -> Result<Vec<TaskRow>> {
    let (sql, args) = filters("t.status = 'next'", q);
    fetch(
        conn,
        &sql,
        args,
        "t.due_date IS NULL, t.due_date, t.created_at DESC, t.id DESC",
    )
}

pub fn count_next(conn: &Connection) -> Result<i64> {
    Ok(conn.query_row(
        "SELECT COUNT(*) FROM task WHERE status = 'next' AND deleted_at IS NULL AND moved_to_inbox_at IS NULL",
        [], |r| r.get(0))?)
}

/// Finished tasks, newest first.
pub fn list_done(conn: &Connection, q: &TaskQuery) -> Result<Vec<TaskRow>> {
    let (mut sql, mut args) = filters("t.status = 'done' AND t.completed_at IS NOT NULL", q);
    if let Some(since) = q.since {
        args.push(since.into());
        sql.push_str(&format!(" AND t.completed_at >= ?{}", args.len()));
    }
    fetch(conn, &sql, args, "t.completed_at DESC, t.id DESC")
}

/// Maybe one day.
pub fn list_someday(conn: &Connection, q: &TaskQuery) -> Result<Vec<TaskRow>> {
    let (sql, args) = filters("t.status = 'someday'", q);
    fetch(conn, &sql, args, "t.created_at DESC, t.id DESC")
}

// -------------------------------------------------------- transitions

fn transition(
    conn: &Connection,
    id: &str,
    from: &str,
    to: &str,
    completed: Option<i64>,
    now: i64,
    msg: &'static str,
) -> Result<TaskRow> {
    let n = conn.execute(
        "UPDATE task SET status = ?3, completed_at = ?4, updated_at = ?5
          WHERE id = ?1 AND status = ?2 AND deleted_at IS NULL",
        params![id, from, to, completed, now],
    )?;
    if n == 0 {
        get_row(conn, id)?; // NotFound when it does not exist
        return Err(GtdError::Invalid(msg));
    }
    get_row(conn, id)
}

pub fn finish(conn: &Connection, id: &str, now: i64) -> Result<TaskRow> {
    transition(
        conn,
        id,
        "next",
        "done",
        Some(now),
        now,
        "This task is not an open next action",
    )
}
pub fn reopen(conn: &Connection, id: &str, now: i64) -> Result<TaskRow> {
    transition(
        conn,
        id,
        "done",
        "next",
        None,
        now,
        "This task is not finished",
    )
}
pub fn move_to_next(conn: &Connection, id: &str, now: i64) -> Result<TaskRow> {
    transition(
        conn,
        id,
        "someday",
        "next",
        None,
        now,
        "This task is not in Maybe one day",
    )
}

pub fn set_quadrant(conn: &Connection, id: &str, q: Quadrant, now: i64) -> Result<TaskRow> {
    let (sorted, important, urgent) = flags(q);
    let n = conn.execute(
        "UPDATE task SET sorted = ?2, important = ?3, urgent = ?4, updated_at = ?5
          WHERE id = ?1 AND deleted_at IS NULL",
        params![id, sorted, important, urgent, now],
    )?;
    if n == 0 {
        return Err(GtdError::NotFound);
    }
    get_row(conn, id)
}

// ------------------------------------------------------------- edits

/// Full replace of the detail panel's fields.
#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TaskEdit {
    pub title: String,
    pub notes: String,
    pub project_id: Option<String>,
    pub due_date: Option<String>,
    pub estimate_min: Option<i64>,
}

fn validate_common(
    title: &str,
    notes: &str,
    due: Option<&str>,
    estimate: Option<i64>,
) -> Result<()> {
    if title.trim().is_empty() {
        return Err(GtdError::Invalid("Give the task a name"));
    }
    check_len(title, MAX_TITLE_CHARS, "The name is too long")?;
    check_len(notes, MAX_NOTES_CHARS, "The notes are too long")?;
    if due.map_or(false, |d| !dates::is_valid(d)) {
        return Err(GtdError::Invalid("Use a valid date"));
    }
    if estimate.map_or(false, |e| !(1..=1440).contains(&e)) {
        return Err(GtdError::Invalid("Estimate must be 1 to 1440 minutes"));
    }
    Ok(())
}

pub fn update_details(conn: &Connection, id: &str, e: &TaskEdit, now: i64) -> Result<TaskRow> {
    let due = e.due_date.as_deref().filter(|d| !d.is_empty());
    validate_common(&e.title, &e.notes, due, e.estimate_min)?;
    let project = e.project_id.as_deref().filter(|p| !p.is_empty());
    if let Some(p) = project {
        project_exists(conn, p)?;
    }
    let n = conn.execute(
        "UPDATE task SET title = ?2, notes = ?3, project_id = ?4, due_date = ?5, estimate_min = ?6, updated_at = ?7
          WHERE id = ?1 AND deleted_at IS NULL",
        params![id, e.title.trim(), e.notes, project, due, e.estimate_min, now],
    )?;
    if n == 0 {
        return Err(GtdError::NotFound);
    }
    get_row(conn, id)
}

// ------------------------------------------------------ create (clarify)

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Initial {
    Next,
    Someday,
}

pub struct NewTaskRow {
    pub title: String,
    pub notes: String,
    pub project_id: Option<String>,
    pub due_date: Option<String>,
    pub estimate_min: Option<i64>,
    pub quadrant: Quadrant,
    pub initial: Initial,
}

/// Inserts a task. Works with a `&Transaction` too (it derefs to `&Connection`).
pub fn create_task(conn: &Connection, id: &str, n: &NewTaskRow, now: i64) -> Result<()> {
    let due = n.due_date.as_deref().filter(|d| !d.is_empty());
    validate_common(&n.title, &n.notes, due, n.estimate_min)?;
    let project = n.project_id.as_deref().filter(|p| !p.is_empty());
    if let Some(p) = project {
        project_exists(conn, p)?;
    }
    let (sorted, important, urgent) = flags(n.quadrant);
    conn.execute(
        "INSERT INTO task (id, title, notes, status, project_id, due_date, estimate_min, sorted, important, urgent, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11)",
        params![
            id, n.title.trim(), n.notes, if n.initial == Initial::Next { "next" } else { "someday" },
            project, due, n.estimate_min, sorted, important, urgent, now
        ],
    )?;
    Ok(())
}

/// "It needs review: back to Inbox". The task is hidden (and purged with Trash after 14 days);
/// a new inbox item carries its title and notes.
pub fn back_to_inbox(conn: &mut Connection, task_id: &str, inbox_id: &str, now: i64) -> Result<()> {
    let tx = conn.transaction()?;
    let (title, notes, status): (String, String, String) = tx
        .query_row(
            "SELECT title, notes, status FROM task WHERE id = ?1 AND deleted_at IS NULL",
            [task_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|e| match e {
            rusqlite::Error::QueryReturnedNoRows => GtdError::NotFound,
            other => other.into(),
        })?;
    if status != "next" {
        return Err(GtdError::Invalid(
            "Only an open next action can go back to the inbox",
        ));
    }
    tx.execute(
        "INSERT INTO inbox_item (id, kind, title, note, captured_at, created_at, updated_at)
         VALUES (?1, 'text', ?2, ?3, ?4, ?4, ?4)",
        params![
            inbox_id,
            title,
            if notes.trim().is_empty() {
                None
            } else {
                Some(notes)
            },
            now
        ],
    )?;
    tx.execute(
        "UPDATE task SET moved_to_inbox_at = ?2, deleted_at = ?2, updated_at = ?2 WHERE id = ?1",
        params![task_id, now],
    )?;
    tx.commit()?;
    Ok(())
}

// ---------------------------------------------------------- subtasks

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Subtask {
    pub id: String,
    pub task_id: String,
    pub title: String,
    pub done: bool,
    pub position: i64,
}

fn sub_row(r: &Row<'_>) -> rusqlite::Result<Subtask> {
    Ok(Subtask {
        id: r.get(0)?,
        task_id: r.get(1)?,
        title: r.get(2)?,
        done: r.get::<_, i64>(3)? != 0,
        position: r.get(4)?,
    })
}

pub fn subtasks(conn: &Connection, task_id: &str) -> Result<Vec<Subtask>> {
    let mut stmt = conn.prepare(
        "SELECT id, task_id, title, done, position FROM subtask WHERE task_id = ?1 ORDER BY position, id")?;
    let rows = stmt.query_map([task_id], sub_row)?;
    Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
}

fn subtask_title(t: &str) -> Result<&str> {
    let t = t.trim();
    if t.is_empty() {
        return Err(GtdError::Invalid("Write the subtask first"));
    }
    check_len(t, MAX_TITLE_CHARS, "The subtask is too long")?;
    Ok(t)
}

pub fn subtask_add(
    conn: &Connection,
    id: &str,
    task_id: &str,
    title: &str,
    now: i64,
) -> Result<Subtask> {
    let title = subtask_title(title)?;
    let exists: i64 = conn.query_row(
        "SELECT COUNT(*) FROM task WHERE id = ?1 AND deleted_at IS NULL",
        [task_id],
        |r| r.get(0),
    )?;
    if exists == 0 {
        return Err(GtdError::NotFound);
    }
    conn.execute(
        "INSERT INTO subtask (id, task_id, title, position, created_at, updated_at)
         VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(position), 0) + 1 FROM subtask WHERE task_id = ?2), ?4, ?4)",
        params![id, task_id, title, now],
    )?;
    Ok(conn.query_row(
        "SELECT id, task_id, title, done, position FROM subtask WHERE id = ?1",
        [id],
        sub_row,
    )?)
}

pub fn subtask_set_done(conn: &Connection, id: &str, done: bool, now: i64) -> Result<()> {
    let n = conn.execute(
        "UPDATE subtask SET done = ?2, updated_at = ?3 WHERE id = ?1",
        params![id, done, now],
    )?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

pub fn subtask_rename(conn: &Connection, id: &str, title: &str, now: i64) -> Result<()> {
    let title = subtask_title(title)?;
    let n = conn.execute(
        "UPDATE subtask SET title = ?2, updated_at = ?3 WHERE id = ?1",
        params![id, title, now],
    )?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

pub fn subtask_delete(conn: &Connection, id: &str) -> Result<()> {
    let n = conn.execute("DELETE FROM subtask WHERE id = ?1", [id])?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

// -------------------------------------------------------------- tests

#[cfg(test)]
mod tests {
    use super::super::testutil::{db, focus, project, task};
    use super::*;

    fn q() -> TaskQuery {
        TaskQuery::default()
    }
    fn ids(v: Vec<TaskRow>) -> Vec<String> {
        v.into_iter().map(|t| t.id).collect()
    }

    #[test]
    fn quadrant_flags_round_trip() {
        for quad in [
            Quadrant::DoFirst,
            Quadrant::Schedule,
            Quadrant::Delegate,
            Quadrant::LetGo,
            Quadrant::Unsorted,
        ] {
            let (s, i, u) = flags(quad);
            assert_eq!(quadrant_of(s, i, u), quad);
        }
        assert_eq!(quadrant_of(false, true, true), Quadrant::Unsorted); // flags ignored when unsorted
    }

    #[test]
    fn migration_backfills_sorted_for_existing_flags() {
        // ADAPT: your migration file names. 0001..0003 first, then a flagged task, then 0004.
        let c = Connection::open_in_memory().unwrap();
        for sql in [
            include_str!("../../../migrations/0001_init.sql"),
            include_str!("../../../migrations/0002_sessions.sql"),
            include_str!("../../../migrations/0003_inbox_item.sql"),
        ] {
            c.execute_batch(sql).unwrap();
        }
        c.execute_batch("INSERT INTO task (id,title,important,created_at,updated_at) VALUES ('a','a',1,1,1), ('b','b',0,1,1)").unwrap();
        c.execute_batch(include_str!("../../../migrations/0004_organize.sql"))
            .unwrap();
        let s: Vec<i64> = ["a", "b"]
            .iter()
            .map(|i| {
                c.query_row("SELECT sorted FROM task WHERE id=?1", [i], |r| r.get(0))
                    .unwrap()
            })
            .collect();
        assert_eq!(s, [1, 0]);
    }

    #[test]
    fn list_next_filters_orders_and_hides() {
        let c = db();
        project(&c, "p1", "Website");
        task(&c, "a", "Write copy", "next", 10);
        task(&c, "b", "Fix bug", "next", 20);
        task(&c, "c", "Old idea", "someday", 30);
        task(&c, "d", "Done thing", "done", 40);
        task(&c, "e", "Gone", "next", 50);
        task(&c, "f", "Returned", "next", 60);
        c.execute_batch("UPDATE task SET deleted_at = 5 WHERE id = 'e'; UPDATE task SET moved_to_inbox_at = 5, deleted_at = 5 WHERE id = 'f';
                         UPDATE task SET project_id = 'p1', due_date = '2026-12-20' WHERE id = 'a';
                         UPDATE task SET sorted = 1, important = 1, urgent = 1 WHERE id = 'b'").unwrap();

        assert_eq!(ids(list_next(&c, &q()).unwrap()), ["a", "b"]); // due date first
        assert_eq!(count_next(&c).unwrap(), 2);
        assert_eq!(
            ids(list_next(
                &c,
                &TaskQuery {
                    quadrant: Some(Quadrant::DoFirst),
                    ..q()
                }
            )
            .unwrap()),
            ["b"]
        );
        assert_eq!(
            ids(list_next(
                &c,
                &TaskQuery {
                    quadrant: Some(Quadrant::Unsorted),
                    ..q()
                }
            )
            .unwrap()),
            ["a"]
        );
        assert!(
            list_next(
                &c,
                &TaskQuery {
                    quadrant: Some(Quadrant::Delegate),
                    ..q()
                }
            )
            .unwrap()
            .is_empty()
        );
        assert_eq!(
            ids(list_next(
                &c,
                &TaskQuery {
                    project_id: Some("p1".into()),
                    ..q()
                }
            )
            .unwrap()),
            ["a"]
        );
        assert_eq!(
            ids(list_next(
                &c,
                &TaskQuery {
                    search: Some("BUG".into()),
                    ..q()
                }
            )
            .unwrap()),
            ["b"]
        );
        assert_eq!(ids(list_someday(&c, &q()).unwrap()), ["c"]);
        let a = &list_next(&c, &q()).unwrap()[0];
        assert_eq!(
            (
                a.project_title.as_deref(),
                a.due_date.as_deref(),
                a.quadrant
            ),
            (Some("Website"), Some("2026-12-20"), Quadrant::Unsorted)
        );
    }

    #[test]
    fn search_treats_wildcards_literally() {
        let c = db();
        task(&c, "a", "100% done", "next", 1);
        task(&c, "b", "snake_case", "next", 2);
        task(&c, "c", "plain", "next", 3);
        let n = |s: &str| {
            list_next(
                &c,
                &TaskQuery {
                    search: Some(s.into()),
                    ..q()
                },
            )
            .unwrap()
            .len()
        };
        assert_eq!((n("%"), n("e_c"), n("a_e"), n("  ")), (1, 1, 0, 3));
    }

    #[test]
    fn row_carries_subtask_and_focus_stats() {
        let c = db();
        task(&c, "a", "Write", "next", 1);
        subtask_add(&c, "s1", "a", "Outline", 1).unwrap();
        subtask_add(&c, "s2", "a", "Draft", 1).unwrap();
        subtask_set_done(&c, "s1", true, 2).unwrap();
        focus(&c, "f1", "a", 1_500_000, true);
        c.execute("INSERT INTO focus_session (id,task_id,kind,planned_seconds,started_at,ended_at,outcome,focused_ms) VALUES ('b1','a','short_break',300,1,2,'completed',300000)", []).unwrap();
        let r = get_row(&c, "a").unwrap();
        assert_eq!(
            (r.subtask_total, r.subtask_done, r.focused_ms, r.sessions),
            (2, 1, 1_500_000, 1)
        ); // breaks do not count
    }

    #[test]
    fn done_list_respects_since_and_order() {
        let c = db();
        for (id, t) in [("a", 100), ("b", 300), ("c", 200)] {
            task(&c, id, id, "next", 1);
            finish(&c, id, t).unwrap();
        }
        assert_eq!(ids(list_done(&c, &q()).unwrap()), ["b", "c", "a"]);
        assert_eq!(
            ids(list_done(
                &c,
                &TaskQuery {
                    since: Some(200),
                    ..q()
                }
            )
            .unwrap()),
            ["b", "c"]
        );
        assert!(list_next(&c, &q()).unwrap().is_empty());
    }

    #[test]
    fn finish_reopen_and_move_to_next() {
        let c = db();
        task(&c, "a", "A", "next", 1);
        task(&c, "s", "S", "someday", 1);
        let r = finish(&c, "a", 50).unwrap();
        assert_eq!((r.status.as_str(), r.completed_at), ("done", Some(50)));
        assert!(matches!(finish(&c, "a", 60), Err(GtdError::Invalid(_))));
        let r = reopen(&c, "a", 70).unwrap();
        assert_eq!((r.status.as_str(), r.completed_at), ("next", None));
        assert!(matches!(reopen(&c, "a", 80), Err(GtdError::Invalid(_))));
        assert_eq!(move_to_next(&c, "s", 90).unwrap().status, "next");
        assert!(matches!(finish(&c, "nope", 1), Err(GtdError::NotFound)));
        task(&c, "z", "Z", "someday", 1);
        assert!(matches!(finish(&c, "z", 1), Err(GtdError::Invalid(_))));
    }

    #[test]
    fn set_quadrant_updates_flags() {
        let c = db();
        task(&c, "a", "A", "next", 1);
        assert_eq!(
            set_quadrant(&c, "a", Quadrant::Delegate, 5)
                .unwrap()
                .quadrant,
            Quadrant::Delegate
        );
        assert_eq!(
            set_quadrant(&c, "a", Quadrant::LetGo, 6).unwrap().quadrant,
            Quadrant::LetGo
        );
        assert_eq!(
            set_quadrant(&c, "a", Quadrant::Unsorted, 7)
                .unwrap()
                .quadrant,
            Quadrant::Unsorted
        );
        assert!(matches!(
            set_quadrant(&c, "zz", Quadrant::DoFirst, 8),
            Err(GtdError::NotFound)
        ));
    }

    #[test]
    fn update_details_validates() {
        let c = db();
        project(&c, "p1", "Website");
        task(&c, "a", "A", "next", 1);
        let ok = TaskEdit {
            title: " New name ".into(),
            notes: "n".into(),
            project_id: Some("p1".into()),
            due_date: Some("2026-12-24".into()),
            estimate_min: Some(25),
        };
        let r = update_details(&c, "a", &ok, 9).unwrap();
        assert_eq!(
            (
                r.title.as_str(),
                r.project_title.as_deref(),
                r.due_date.as_deref(),
                r.estimate_min
            ),
            ("New name", Some("Website"), Some("2026-12-24"), Some(25))
        );

        let cleared = TaskEdit {
            project_id: Some(String::new()),
            due_date: Some(String::new()),
            estimate_min: None,
            ..ok.clone()
        };
        let r = update_details(&c, "a", &cleared, 10).unwrap();
        assert_eq!(
            (r.project_id, r.due_date, r.estimate_min),
            (None, None, None)
        );

        for bad in [
            TaskEdit {
                title: "  ".into(),
                ..ok.clone()
            },
            TaskEdit {
                due_date: Some("2026-02-30".into()),
                ..ok.clone()
            },
            TaskEdit {
                estimate_min: Some(0),
                ..ok.clone()
            },
            TaskEdit {
                project_id: Some("ghost".into()),
                ..ok.clone()
            },
        ] {
            assert!(matches!(
                update_details(&c, "a", &bad, 11),
                Err(GtdError::Invalid(_))
            ));
        }
        assert!(matches!(
            update_details(&c, "zz", &ok, 1),
            Err(GtdError::NotFound)
        ));
        assert_eq!(get_row(&c, "a").unwrap().title, "New name"); // failed edits changed nothing
    }

    #[test]
    fn create_task_inside_a_transaction_rolls_back() {
        let mut c = db();
        let n = NewTaskRow {
            title: "Call Sam".into(),
            notes: String::new(),
            project_id: None,
            due_date: Some("2026-12-24".into()),
            estimate_min: Some(15),
            quadrant: Quadrant::Schedule,
            initial: Initial::Next,
        };
        {
            let tx = c.transaction().unwrap();
            create_task(&tx, "t1", &n, 5).unwrap();
            // dropped without commit
        }
        assert!(get_row(&c, "t1").is_err());
        let tx = c.transaction().unwrap();
        create_task(&tx, "t1", &n, 5).unwrap();
        create_task(
            &tx,
            "t2",
            &NewTaskRow {
                initial: Initial::Someday,
                quadrant: Quadrant::Unsorted,
                ..n
            },
            6,
        )
        .unwrap();
        tx.commit().unwrap();
        let t = get_row(&c, "t1").unwrap();
        assert_eq!(
            (t.status.as_str(), t.quadrant, t.estimate_min),
            ("next", Quadrant::Schedule, Some(15))
        );
        assert_eq!(get_row(&c, "t2").unwrap().status, "someday");
    }

    #[test]
    fn subtasks_keep_order_and_validate() {
        let c = db();
        task(&c, "a", "A", "next", 1);
        subtask_add(&c, "s1", "a", " First ", 1).unwrap();
        let s2 = subtask_add(&c, "s2", "a", "Second", 2).unwrap();
        assert_eq!(s2.position, 2);
        subtask_delete(&c, "s1").unwrap();
        assert_eq!(subtask_add(&c, "s3", "a", "Third", 3).unwrap().position, 3);
        subtask_rename(&c, "s2", "Second!", 4).unwrap();
        subtask_set_done(&c, "s3", true, 5).unwrap();
        let list = subtasks(&c, "a").unwrap();
        assert_eq!(
            list.iter()
                .map(|s| (s.title.as_str(), s.done))
                .collect::<Vec<_>>(),
            [("Second!", false), ("Third", true)]
        );
        assert!(matches!(
            subtask_add(&c, "x", "a", "  ", 1),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            subtask_add(&c, "x", "ghost", "Hi", 1),
            Err(GtdError::NotFound)
        ));
        assert!(matches!(
            subtask_delete(&c, "nope"),
            Err(GtdError::NotFound)
        ));
    }

    #[test]
    fn back_to_inbox_hides_task_and_creates_item() {
        let mut c = db();
        task(&c, "a", "Unclear thing", "next", 1);
        c.execute("UPDATE task SET notes = 'details' WHERE id = 'a'", [])
            .unwrap();
        back_to_inbox(&mut c, "a", "i1", 99).unwrap();
        assert!(get_row(&c, "a").is_err());
        assert!(list_next(&c, &q()).unwrap().is_empty());
        let item = crate::db::inbox::get(&c, "i1").unwrap();
        assert_eq!(
            (
                item.title.as_str(),
                item.note.as_deref(),
                item.status.as_str(),
                item.captured_at
            ),
            ("Unclear thing", Some("details"), "inbox", 99)
        );
        assert!(matches!(
            back_to_inbox(&mut c, "a", "i2", 100),
            Err(GtdError::NotFound)
        ));
        task(&c, "d", "Done", "done", 1);
        assert!(matches!(
            back_to_inbox(&mut c, "d", "i3", 100),
            Err(GtdError::Invalid(_))
        ));
        assert!(crate::db::inbox::get(&c, "i3").is_err()); // nothing leaked
    }
}
