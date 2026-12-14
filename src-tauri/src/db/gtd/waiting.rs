//! Waiting for: a task with status 'waiting' plus a `waiting_info` row and a follow-up log.

use rusqlite::{Connection, Row, params, params_from_iter, types::Value};
use serde::{Deserialize, Serialize};

use super::{
    GtdError, MAX_NOTES_CHARS, MAX_TITLE_CHARS, Result, check_len, dates, like, project_exists,
};

pub const MAX_PERSON_CHARS: usize = 200;
pub const MAX_FOLLOW_UP_CHARS: usize = 500;
const CHANNELS: [&str; 5] = ["email", "phone", "chat", "in_person", "other"];

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WaitingRow {
    pub task_id: String,
    /// What you asked for.
    pub what: String,
    pub notes: String,
    pub person: String,
    pub channel: Option<String>,
    pub asked_on: Option<String>,
    pub follow_up_on: Option<String>,
    pub project_id: Option<String>,
    pub project_title: Option<String>,
    pub blocks_task_id: Option<String>,
    pub blocks_task_title: Option<String>,
    pub received_at: Option<i64>,
    pub follow_up_count: i64,
    /// follow_up_on is today or earlier, and not received.
    pub follow_up_now: bool,
    /// follow_up_on is before today, and not received.
    pub overdue: bool,
}

#[derive(Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "snake_case")]
pub enum WaitingFilter {
    #[default]
    All,
    Overdue,
    Received,
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct WaitingQuery {
    pub filter: WaitingFilter,
    pub search: Option<String>,
}

const SELECT: &str =
    "SELECT t.id, t.title, t.notes, w.person, w.channel, w.asked_on, w.follow_up_on,
    t.project_id, p.title, w.blocks_task_id, b.title, w.received_at,
    (SELECT COUNT(*) FROM follow_up f WHERE f.task_id = t.id)
  FROM waiting_info w
  JOIN task t ON t.id = w.task_id
  LEFT JOIN project p ON p.id = t.project_id AND p.deleted_at IS NULL
  LEFT JOIN task b ON b.id = w.blocks_task_id AND b.deleted_at IS NULL";

fn row(today: &str) -> impl Fn(&Row<'_>) -> rusqlite::Result<WaitingRow> + '_ {
    move |r| {
        let follow_up_on: Option<String> = r.get(6)?;
        let received_at: Option<i64> = r.get(11)?;
        let open = received_at.is_none();
        Ok(WaitingRow {
            task_id: r.get(0)?,
            what: r.get(1)?,
            notes: r.get(2)?,
            person: r.get(3)?,
            channel: r.get(4)?,
            asked_on: r.get(5)?,
            project_id: r.get(7)?,
            project_title: r.get(8)?,
            blocks_task_id: r.get(9)?,
            blocks_task_title: r.get(10)?,
            received_at,
            follow_up_count: r.get(12)?,
            follow_up_now: open && follow_up_on.as_deref().map_or(false, |d| d <= today),
            overdue: open && follow_up_on.as_deref().map_or(false, |d| d < today),
            follow_up_on,
        })
    }
}

fn fetch(
    conn: &Connection,
    where_sql: &str,
    args: Vec<Value>,
    order: &str,
    today: &str,
) -> Result<Vec<WaitingRow>> {
    let sql = format!("{SELECT} WHERE t.deleted_at IS NULL AND {where_sql} ORDER BY {order}");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(args), row(today))?;
    Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
}

pub fn get_row(conn: &Connection, task_id: &str, today: &str) -> Result<WaitingRow> {
    fetch(
        conn,
        "t.id = ?1",
        vec![task_id.to_string().into()],
        "t.id",
        today,
    )?
    .into_iter()
    .next()
    .ok_or(GtdError::NotFound)
}

/// `today` is the user's local date, "YYYY-MM-DD".
pub fn list(conn: &Connection, q: &WaitingQuery, today: &str) -> Result<Vec<WaitingRow>> {
    if !dates::is_valid(today) {
        return Err(GtdError::Invalid("Invalid date"));
    }
    let (mut sql, order) = match q.filter {
        WaitingFilter::All => (
            "t.status = 'waiting' AND w.received_at IS NULL".to_string(),
            "w.follow_up_on IS NULL, w.follow_up_on, w.asked_on, t.created_at",
        ),
        WaitingFilter::Overdue => (
            "t.status = 'waiting' AND w.received_at IS NULL AND w.follow_up_on < ?1".to_string(),
            "w.follow_up_on, t.created_at",
        ),
        WaitingFilter::Received => (
            "w.received_at IS NOT NULL".to_string(),
            "w.received_at DESC",
        ),
    };
    let mut args: Vec<Value> = Vec::new();
    if q.filter == WaitingFilter::Overdue {
        args.push(today.to_string().into());
    }
    if let Some(s) = q.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        args.push(like(s).into());
        let n = args.len();
        sql.push_str(&format!(" AND (t.title LIKE ?{n} ESCAPE '\\' OR w.person LIKE ?{n} ESCAPE '\\' OR t.notes LIKE ?{n} ESCAPE '\\')"));
    }
    fetch(conn, &sql, args, order, today)
}

/// "[2] need a follow-up today"
pub fn follow_up_due_count(conn: &Connection, today: &str) -> Result<i64> {
    Ok(conn.query_row(
        "SELECT COUNT(*) FROM waiting_info w JOIN task t ON t.id = w.task_id
          WHERE t.deleted_at IS NULL AND t.status = 'waiting' AND w.received_at IS NULL
            AND w.follow_up_on IS NOT NULL AND w.follow_up_on <= ?1",
        [today],
        |r| r.get(0),
    )?)
}

// ------------------------------------------------------------ writes

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct NewWaiting {
    pub what: String,
    pub person: String,
    pub project_id: Option<String>,
    pub channel: Option<String>,
    pub asked_on: Option<String>,
    pub follow_up_on: Option<String>,
    pub note: Option<String>,
}

fn clean(o: &Option<String>) -> Option<&str> {
    o.as_deref().map(str::trim).filter(|s| !s.is_empty())
}

fn validate(
    what: &str,
    person: &str,
    channel: Option<&str>,
    asked: Option<&str>,
    follow: Option<&str>,
    note: &str,
) -> Result<()> {
    if what.trim().is_empty() {
        return Err(GtdError::Invalid("What did you ask for?"));
    }
    check_len(what, MAX_TITLE_CHARS, "The text is too long")?;
    if person.trim().is_empty() {
        return Err(GtdError::Invalid("Who are you waiting for?"));
    }
    check_len(person, MAX_PERSON_CHARS, "The name is too long")?;
    if channel.map_or(false, |c| !CHANNELS.contains(&c)) {
        return Err(GtdError::Invalid("Pick a channel from the list"));
    }
    if asked.map_or(false, |d| !dates::is_valid(d)) || follow.map_or(false, |d| !dates::is_valid(d))
    {
        return Err(GtdError::Invalid("Use a valid date"));
    }
    check_len(note, MAX_NOTES_CHARS, "The note is too long")
}

/// Creates the task and its waiting row. Works with a `&Transaction` too.
pub fn create(conn: &Connection, task_id: &str, n: &NewWaiting, now: i64) -> Result<()> {
    let (channel, asked, follow) = (
        clean(&n.channel),
        clean(&n.asked_on),
        clean(&n.follow_up_on),
    );
    let note = n.note.as_deref().unwrap_or("");
    validate(&n.what, &n.person, channel, asked, follow, note)?;
    let project = clean(&n.project_id);
    if let Some(p) = project {
        project_exists(conn, p)?;
    }
    conn.execute(
        "INSERT INTO task (id, title, notes, status, project_id, created_at, updated_at)
         VALUES (?1, ?2, ?3, 'waiting', ?4, ?5, ?5)",
        params![task_id, n.what.trim(), note, project, now],
    )?;
    conn.execute(
        "INSERT INTO waiting_info (task_id, person, channel, asked_on, follow_up_on) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![task_id, n.person.trim(), channel, asked, follow],
    )?;
    Ok(())
}

/// Full replace of the detail panel's fields.
#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct WaitingEdit {
    pub what: String,
    pub person: String,
    pub channel: Option<String>,
    pub asked_on: Option<String>,
    pub follow_up_on: Option<String>,
    pub project_id: Option<String>,
    pub blocks_task_id: Option<String>,
    pub note: String,
}

fn require_open(conn: &Connection, task_id: &str) -> Result<()> {
    let n: i64 = conn.query_row(
        "SELECT COUNT(*) FROM waiting_info w JOIN task t ON t.id = w.task_id WHERE t.id = ?1 AND t.deleted_at IS NULL",
        [task_id], |r| r.get(0))?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

pub fn update(
    conn: &Connection,
    task_id: &str,
    e: &WaitingEdit,
    today: &str,
    now: i64,
) -> Result<WaitingRow> {
    require_open(conn, task_id)?;
    let (channel, asked, follow) = (
        clean(&e.channel),
        clean(&e.asked_on),
        clean(&e.follow_up_on),
    );
    validate(&e.what, &e.person, channel, asked, follow, &e.note)?;
    let project = clean(&e.project_id);
    if let Some(p) = project {
        project_exists(conn, p)?;
    }
    let blocks = clean(&e.blocks_task_id);
    if let Some(b) = blocks {
        if b == task_id {
            return Err(GtdError::Invalid("A task cannot block itself"));
        }
        let n: i64 = conn.query_row(
            "SELECT COUNT(*) FROM task WHERE id = ?1 AND deleted_at IS NULL",
            [b],
            |r| r.get(0),
        )?;
        if n == 0 {
            return Err(GtdError::Invalid("That task no longer exists"));
        }
    }
    conn.execute(
        "UPDATE task SET title = ?2, notes = ?3, project_id = ?4, updated_at = ?5 WHERE id = ?1",
        params![task_id, e.what.trim(), e.note, project, now],
    )?;
    conn.execute(
        "UPDATE waiting_info SET person = ?2, channel = ?3, asked_on = ?4, follow_up_on = ?5, blocks_task_id = ?6 WHERE task_id = ?1",
        params![task_id, e.person.trim(), channel, asked, follow, blocks],
    )?;
    get_row(conn, task_id, today)
}

pub fn mark_received(
    conn: &Connection,
    task_id: &str,
    today: &str,
    now: i64,
) -> Result<WaitingRow> {
    require_open(conn, task_id)?;
    let n = conn.execute(
        "UPDATE waiting_info SET received_at = ?2 WHERE task_id = ?1 AND received_at IS NULL",
        params![task_id, now],
    )?;
    if n == 0 {
        return Err(GtdError::Invalid("Already marked as received"));
    }
    conn.execute(
        "UPDATE task SET status = 'done', completed_at = ?2, updated_at = ?2 WHERE id = ?1",
        params![task_id, now],
    )?;
    get_row(conn, task_id, today)
}

/// Undo for "Mark as received".
pub fn reopen(conn: &Connection, task_id: &str, today: &str, now: i64) -> Result<WaitingRow> {
    require_open(conn, task_id)?;
    let n = conn.execute(
        "UPDATE waiting_info SET received_at = NULL WHERE task_id = ?1 AND received_at IS NOT NULL",
        [task_id],
    )?;
    if n == 0 {
        return Err(GtdError::Invalid("This item is still waiting"));
    }
    conn.execute(
        "UPDATE task SET status = 'waiting', completed_at = NULL, updated_at = ?2 WHERE id = ?1",
        params![task_id, now],
    )?;
    get_row(conn, task_id, today)
}

/// Pushes the next follow-up `days` after today, or after the planned date when that is later.
pub fn snooze(
    conn: &Connection,
    task_id: &str,
    days: i64,
    today: &str,
    now: i64,
) -> Result<WaitingRow> {
    if !(1..=60).contains(&days) {
        return Err(GtdError::Invalid("Snooze between 1 and 60 days"));
    }
    if !dates::is_valid(today) {
        return Err(GtdError::Invalid("Invalid date"));
    }
    require_open(conn, task_id)?;
    let current: Option<String> = conn
        .query_row(
            "SELECT follow_up_on FROM waiting_info WHERE task_id = ?1 AND received_at IS NULL",
            [task_id],
            |r| r.get(0),
        )
        .map_err(|e| match e {
            rusqlite::Error::QueryReturnedNoRows => GtdError::Invalid("Already marked as received"),
            other => other.into(),
        })?;
    let base = match current.as_deref() {
        Some(c) if c > today => c,
        _ => today,
    };
    let next = dates::add_days(base, days).ok_or(GtdError::Invalid("Invalid date"))?;
    conn.execute(
        "UPDATE waiting_info SET follow_up_on = ?2 WHERE task_id = ?1",
        params![task_id, next],
    )?;
    conn.execute(
        "UPDATE task SET updated_at = ?2 WHERE id = ?1",
        params![task_id, now],
    )?;
    get_row(conn, task_id, today)
}

// --------------------------------------------------------- follow-ups

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FollowUp {
    pub id: String,
    pub task_id: String,
    pub note: String,
    pub happened_on: String,
}

pub fn follow_ups(conn: &Connection, task_id: &str) -> Result<Vec<FollowUp>> {
    let mut stmt = conn.prepare(
        "SELECT id, task_id, note, happened_on FROM follow_up WHERE task_id = ?1 ORDER BY happened_on DESC, created_at DESC, id DESC")?;
    let rows = stmt.query_map([task_id], |r| {
        Ok(FollowUp {
            id: r.get(0)?,
            task_id: r.get(1)?,
            note: r.get(2)?,
            happened_on: r.get(3)?,
        })
    })?;
    Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
}

pub fn log_follow_up(
    conn: &Connection,
    id: &str,
    task_id: &str,
    note: &str,
    happened_on: &str,
    now: i64,
) -> Result<FollowUp> {
    let note = note.trim();
    if note.is_empty() {
        return Err(GtdError::Invalid("What happened?"));
    }
    check_len(note, MAX_FOLLOW_UP_CHARS, "The follow-up is too long")?;
    if !dates::is_valid(happened_on) {
        return Err(GtdError::Invalid("Use a valid date"));
    }
    require_open(conn, task_id)?;
    conn.execute(
        "INSERT INTO follow_up (id, task_id, note, happened_on, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![id, task_id, note, happened_on, now])?;
    Ok(FollowUp {
        id: id.into(),
        task_id: task_id.into(),
        note: note.into(),
        happened_on: happened_on.into(),
    })
}

pub fn delete_follow_up(conn: &Connection, id: &str) -> Result<()> {
    let n = conn.execute("DELETE FROM follow_up WHERE id = ?1", [id])?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

// -------------------------------------------------------------- tests

#[cfg(test)]
mod tests {
    use super::super::testutil::{db, project, task};
    use super::*;

    const TODAY: &str = "2026-12-06";

    fn new(what: &str, person: &str, follow: Option<&str>) -> NewWaiting {
        NewWaiting {
            what: what.into(),
            person: person.into(),
            project_id: None,
            channel: Some("email".into()),
            asked_on: Some("2026-11-24".into()),
            follow_up_on: follow.map(Into::into),
            note: None,
        }
    }
    fn q(filter: WaitingFilter) -> WaitingQuery {
        WaitingQuery {
            filter,
            search: None,
        }
    }
    fn ids(v: Vec<WaitingRow>) -> Vec<String> {
        v.into_iter().map(|w| w.task_id).collect()
    }

    #[test]
    fn create_makes_a_waiting_task() {
        let c = db();
        project(&c, "p1", "Website");
        let mut n = new("Send the quote", "Lena", Some("2026-12-08"));
        n.project_id = Some("p1".into());
        n.note = Some("Agreed 24 Nov".into());
        create(&c, "w1", &n, 5).unwrap();
        let r = get_row(&c, "w1", TODAY).unwrap();
        assert_eq!(
            (
                r.what.as_str(),
                r.person.as_str(),
                r.channel.as_deref(),
                r.project_title.as_deref(),
                r.notes.as_str()
            ),
            (
                "Send the quote",
                "Lena",
                Some("email"),
                Some("Website"),
                "Agreed 24 Nov"
            )
        );
        let status: String = c
            .query_row("SELECT status FROM task WHERE id='w1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(status, "waiting");
    }

    #[test]
    fn create_validates_and_leaves_nothing_behind() {
        let c = db();
        for bad in [
            new("  ", "Lena", None),
            new("x", " ", None),
            NewWaiting {
                channel: Some("pigeon".into()),
                ..new("x", "L", None)
            },
            NewWaiting {
                follow_up_on: Some("2026-02-30".into()),
                ..new("x", "L", None)
            },
            NewWaiting {
                project_id: Some("ghost".into()),
                ..new("x", "L", None)
            },
        ] {
            assert!(matches!(
                create(&c, "w", &bad, 1),
                Err(GtdError::Invalid(_))
            ));
        }
        let n: i64 = c
            .query_row(
                "SELECT (SELECT COUNT(*) FROM task) + (SELECT COUNT(*) FROM waiting_info)",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(n, 0);
    }

    #[test]
    fn list_splits_follow_up_now_overdue_and_received() {
        let c = db();
        create(&c, "a", &new("A", "Ann", Some("2026-12-01")), 1).unwrap(); // overdue
        create(&c, "b", &new("B", "Bo", Some(TODAY)), 2).unwrap(); // today
        create(&c, "c", &new("C", "Cy", Some("2026-12-12")), 3).unwrap(); // later
        create(&c, "d", &new("D", "Di", None), 4).unwrap(); // no date
        create(&c, "e", &new("E", "Ed", Some("2026-12-02")), 5).unwrap();
        mark_received(&c, "e", TODAY, 50).unwrap();

        let all = list(&c, &q(WaitingFilter::All), TODAY).unwrap();
        assert_eq!(ids(all.clone()), ["a", "b", "c", "d"]); // by follow-up date, undated last
        assert_eq!(
            all.iter()
                .map(|w| (w.follow_up_now, w.overdue))
                .collect::<Vec<_>>(),
            [(true, true), (true, false), (false, false), (false, false)]
        );
        assert_eq!(
            ids(list(&c, &q(WaitingFilter::Overdue), TODAY).unwrap()),
            ["a"]
        );
        assert_eq!(
            ids(list(&c, &q(WaitingFilter::Received), TODAY).unwrap()),
            ["e"]
        );
        assert_eq!(follow_up_due_count(&c, TODAY).unwrap(), 2);
        let e = get_row(&c, "e", TODAY).unwrap();
        assert!(!e.follow_up_now && !e.overdue); // received items never nag
    }

    #[test]
    fn search_matches_what_person_and_note() {
        let c = db();
        create(&c, "a", &new("Send the quote", "Lena", None), 1).unwrap();
        create(&c, "b", &new("Contract", "Omar", None), 2).unwrap();
        let s = |t: &str| {
            ids(list(
                &c,
                &WaitingQuery {
                    filter: WaitingFilter::All,
                    search: Some(t.into()),
                },
                TODAY,
            )
            .unwrap())
        };
        assert_eq!(
            (s("quote"), s("OMAR"), s("zzz")),
            (
                vec!["a".to_string()],
                vec!["b".to_string()],
                Vec::<String>::new()
            )
        );
    }

    #[test]
    fn mark_received_and_undo() {
        let c = db();
        create(&c, "a", &new("A", "Ann", Some("2026-12-01")), 1).unwrap();
        let r = mark_received(&c, "a", TODAY, 77).unwrap();
        assert_eq!(r.received_at, Some(77));
        let (status, done): (String, Option<i64>) = c
            .query_row(
                "SELECT status, completed_at FROM task WHERE id='a'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert_eq!((status.as_str(), done), ("done", Some(77)));
        assert!(matches!(
            mark_received(&c, "a", TODAY, 78),
            Err(GtdError::Invalid(_))
        ));
        assert!(list(&c, &q(WaitingFilter::All), TODAY).unwrap().is_empty());

        let r = reopen(&c, "a", TODAY, 90).unwrap();
        assert_eq!((r.received_at, r.overdue), (None, true));
        assert_eq!(ids(list(&c, &q(WaitingFilter::All), TODAY).unwrap()), ["a"]);
        assert!(matches!(
            reopen(&c, "a", TODAY, 91),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            mark_received(&c, "zz", TODAY, 1),
            Err(GtdError::NotFound)
        ));
    }

    #[test]
    fn snooze_moves_into_the_future() {
        let c = db();
        create(&c, "a", &new("A", "Ann", Some("2026-12-01")), 1).unwrap(); // overdue: counts from today
        create(&c, "b", &new("B", "Bo", Some("2026-12-20")), 2).unwrap(); // future: counts from planned date
        create(&c, "d", &new("D", "Di", None), 3).unwrap();
        assert_eq!(
            snooze(&c, "a", 3, TODAY, 9)
                .unwrap()
                .follow_up_on
                .as_deref(),
            Some("2026-12-09")
        );
        assert_eq!(
            snooze(&c, "b", 7, TODAY, 9)
                .unwrap()
                .follow_up_on
                .as_deref(),
            Some("2026-12-27")
        );
        assert_eq!(
            snooze(&c, "d", 1, TODAY, 9)
                .unwrap()
                .follow_up_on
                .as_deref(),
            Some("2026-12-07")
        );
        assert!(!get_row(&c, "a", TODAY).unwrap().follow_up_now);
        for bad in [0, 61, -1] {
            assert!(matches!(
                snooze(&c, "a", bad, TODAY, 9),
                Err(GtdError::Invalid(_))
            ));
        }
        mark_received(&c, "a", TODAY, 10).unwrap();
        assert!(matches!(
            snooze(&c, "a", 1, TODAY, 11),
            Err(GtdError::Invalid(_))
        ));
    }

    #[test]
    fn update_replaces_fields_and_checks_blocks() {
        let c = db();
        project(&c, "p1", "Website");
        task(&c, "t1", "Launch page", "next", 1);
        create(&c, "a", &new("A", "Ann", None), 1).unwrap();
        let e = WaitingEdit {
            what: " Quote v2 ".into(),
            person: "Lena".into(),
            channel: Some("phone".into()),
            asked_on: Some("2026-12-01".into()),
            follow_up_on: Some("2026-12-10".into()),
            project_id: Some("p1".into()),
            blocks_task_id: Some("t1".into()),
            note: "call after lunch".into(),
        };
        let r = update(&c, "a", &e, TODAY, 9).unwrap();
        assert_eq!(
            (
                r.what.as_str(),
                r.person.as_str(),
                r.channel.as_deref(),
                r.blocks_task_title.as_deref(),
                r.project_title.as_deref(),
                r.notes.as_str()
            ),
            (
                "Quote v2",
                "Lena",
                Some("phone"),
                Some("Launch page"),
                Some("Website"),
                "call after lunch"
            )
        );
        for bad in [
            WaitingEdit {
                blocks_task_id: Some("a".into()),
                ..e.clone()
            },
            WaitingEdit {
                blocks_task_id: Some("ghost".into()),
                ..e.clone()
            },
            WaitingEdit {
                person: "".into(),
                ..e.clone()
            },
            WaitingEdit {
                channel: Some("x".into()),
                ..e.clone()
            },
        ] {
            assert!(matches!(
                update(&c, "a", &bad, TODAY, 10),
                Err(GtdError::Invalid(_))
            ));
        }
        assert!(matches!(
            update(&c, "zz", &e, TODAY, 1),
            Err(GtdError::NotFound)
        ));
        let cleared = WaitingEdit {
            blocks_task_id: None,
            project_id: None,
            channel: None,
            ..e
        };
        let r = update(&c, "a", &cleared, TODAY, 11).unwrap();
        assert_eq!(
            (r.blocks_task_id, r.project_id, r.channel),
            (None, None, None)
        );
    }

    #[test]
    fn follow_up_log_is_newest_first_and_validated() {
        let c = db();
        create(&c, "a", &new("A", "Ann", None), 1).unwrap();
        log_follow_up(&c, "f1", "a", "Emailed", "2026-12-01", 1).unwrap();
        log_follow_up(&c, "f2", "a", " Called ", "2026-12-04", 2).unwrap();
        log_follow_up(&c, "f3", "a", "Chat", "2026-12-04", 3).unwrap();
        let l = follow_ups(&c, "a").unwrap();
        assert_eq!(
            l.iter().map(|f| f.id.as_str()).collect::<Vec<_>>(),
            ["f3", "f2", "f1"]
        );
        assert_eq!(l[1].note, "Called");
        assert_eq!(get_row(&c, "a", TODAY).unwrap().follow_up_count, 3);
        assert!(matches!(
            log_follow_up(&c, "x", "a", " ", TODAY, 1),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            log_follow_up(&c, "x", "a", "ok", "2026-13-01", 1),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            log_follow_up(&c, "x", "zz", "ok", TODAY, 1),
            Err(GtdError::NotFound)
        ));
        delete_follow_up(&c, "f2").unwrap();
        assert!(matches!(
            delete_follow_up(&c, "f2"),
            Err(GtdError::NotFound)
        ));
        assert_eq!(follow_ups(&c, "a").unwrap().len(), 2);
    }

    #[test]
    fn waiting_tasks_stay_out_of_next_actions() {
        let c = db();
        create(&c, "a", &new("A", "Ann", None), 1).unwrap();
        assert!(
            super::super::next_actions::list_next(&c, &Default::default())
                .unwrap()
                .is_empty()
        );
    }
}
