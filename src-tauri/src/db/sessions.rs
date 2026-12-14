use rusqlite::{
    Connection, OptionalExtension, Row, ToSql, params,
    types::{FromSql, FromSqlError, FromSqlResult, ToSqlOutput, ValueRef},
};
use serde::{Deserialize, Serialize};

use super::{new_id, tasks};
use crate::error::AppError;

const MAX_PLANNED_SECONDS: i64 = 3 * 60 * 60;
/// "Add 2 minutes" on a break. One call can add at most this much.
const MAX_EXTEND_SECONDS: i64 = 60 * 60;
/// A session may be marked completed up to this long before its end time.
const COMPLETION_TOLERANCE_MS: i64 = 1_500;
const COLUMNS: &str = "id, task_id, kind, planned_seconds, started_at, ends_at, \
                       paused_remaining_ms, ended_at, outcome, focused_ms";

macro_rules! sql_text_enum {
    ($ty:ident { $($variant:ident => $text:literal),+ $(,)? }) => {
        impl $ty {
            fn as_str(self) -> &'static str {
                match self { $($ty::$variant => $text),+ }
            }
        }
        impl ToSql for $ty {
            fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
                Ok(self.as_str().into())
            }
        }
        impl FromSql for $ty {
            fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
                match value.as_str()? {
                    $($text => Ok($ty::$variant),)+
                    other => Err(FromSqlError::Other(
                        format!("unknown {}: {other}", stringify!($ty)).into(),
                    )),
                }
            }
        }
    };
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SessionKind {
    Focus,
    ShortBreak,
    LongBreak,
}
sql_text_enum!(SessionKind {
    Focus => "focus",
    ShortBreak => "short_break",
    LongBreak => "long_break",
});

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SessionOutcome {
    Completed,
    Stopped,
}
sql_text_enum!(SessionOutcome {
    Completed => "completed",
    Stopped => "stopped",
});

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub id: String,
    pub task_id: Option<String>,
    pub kind: SessionKind,
    pub planned_seconds: i64,
    pub started_at: i64,
    /// Absolute end time (Unix ms). Meaningful while running.
    pub ends_at: i64,
    /// Set while paused: how much time was left when it was paused.
    pub paused_remaining_ms: Option<i64>,
    pub ended_at: Option<i64>,
    pub outcome: Option<SessionOutcome>,
    /// Time actually spent on the timer (excludes pauses and skipped time).
    pub focused_ms: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewSession {
    pub kind: SessionKind,
    pub planned_seconds: i64,
    pub task_id: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PomodoroState {
    pub active: Option<Session>,
    pub last_ended: Option<Session>,
    /// Completed focus sessions since the last long break (any outcome).
    pub cycle_focus_count: i64,
}

fn from_row(row: &Row<'_>) -> rusqlite::Result<Session> {
    Ok(Session {
        id: row.get(0)?,
        task_id: row.get(1)?,
        kind: row.get(2)?,
        planned_seconds: row.get(3)?,
        started_at: row.get(4)?,
        ends_at: row.get(5)?,
        paused_remaining_ms: row.get(6)?,
        ended_at: row.get(7)?,
        outcome: row.get(8)?,
        focused_ms: row.get(9)?,
    })
}

pub fn get(conn: &Connection, id: &str) -> Result<Session, AppError> {
    conn.query_row(
        &format!("SELECT {COLUMNS} FROM focus_session WHERE id = ?1"),
        [id],
        from_row,
    )
    .optional()?
    .ok_or(AppError::NotFound)
}

/// The unfinished session, if any. A running session whose end time has already
/// passed (the app was closed or killed meanwhile) is recorded as completed at
/// its end time, so no time is ever lost or double counted.
pub fn active(conn: &Connection, now: i64) -> Result<Option<Session>, AppError> {
    let found = conn
        .query_row(
            &format!("SELECT {COLUMNS} FROM focus_session WHERE ended_at IS NULL LIMIT 1"),
            [],
            from_row,
        )
        .optional()?;
    let Some(session) = found else {
        return Ok(None);
    };

    if session.paused_remaining_ms.is_none() && session.ends_at <= now {
        conn.execute(
            "UPDATE focus_session
             SET ended_at = ends_at, outcome = 'completed', focused_ms = planned_seconds * 1000
             WHERE id = ?1",
            [&session.id],
        )?;
        return Ok(None);
    }
    Ok(Some(session))
}

pub fn start(conn: &Connection, input: NewSession, now: i64) -> Result<Session, AppError> {
    if !(1..=MAX_PLANNED_SECONDS).contains(&input.planned_seconds) {
        return Err(AppError::Invalid("plannedSeconds is out of range".into()));
    }
    if active(conn, now)?.is_some() {
        return Err(AppError::Invalid("a session is already running".into()));
    }
    if let Some(task_id) = &input.task_id {
        tasks::get(conn, task_id)?; // NotFound if the task does not exist
    }

    let id = new_id();
    conn.execute(
        "INSERT INTO focus_session (id, task_id, kind, planned_seconds, started_at, ends_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            id,
            input.task_id,
            input.kind,
            input.planned_seconds,
            now,
            now + input.planned_seconds * 1000,
        ],
    )?;
    get(conn, &id)
}

fn unfinished(conn: &Connection, id: &str) -> Result<Session, AppError> {
    let session = get(conn, id)?;
    if session.ended_at.is_some() {
        return Err(AppError::Invalid("session has already ended".into()));
    }
    Ok(session)
}

pub fn pause(conn: &Connection, id: &str, now: i64) -> Result<Session, AppError> {
    let session = unfinished(conn, id)?;
    if session.paused_remaining_ms.is_some() {
        return Err(AppError::Invalid("session is already paused".into()));
    }
    let remaining = (session.ends_at - now).max(0);
    conn.execute(
        "UPDATE focus_session SET paused_remaining_ms = ?1 WHERE id = ?2",
        params![remaining, id],
    )?;
    get(conn, id)
}

pub fn resume(conn: &Connection, id: &str, now: i64) -> Result<Session, AppError> {
    let session = unfinished(conn, id)?;
    let Some(remaining) = session.paused_remaining_ms else {
        return Err(AppError::Invalid("session is not paused".into()));
    };
    conn.execute(
        "UPDATE focus_session SET ends_at = ?1, paused_remaining_ms = NULL WHERE id = ?2",
        params![now + remaining, id],
    )?;
    get(conn, id)
}

/// Adds time to a running or paused break. Focus sessions keep their planned length,
/// so the time they report never drifts from what was planned.
pub fn extend(
    conn: &Connection,
    id: &str,
    extra_seconds: i64,
    now: i64,
) -> Result<Session, AppError> {
    if !(1..=MAX_EXTEND_SECONDS).contains(&extra_seconds) {
        return Err(AppError::Invalid("extraSeconds is out of range".into()));
    }
    let session = unfinished(conn, id)?;
    if session.kind == SessionKind::Focus {
        return Err(AppError::Invalid("only a break can be extended".into()));
    }
    let planned = session.planned_seconds + extra_seconds;
    if planned > MAX_PLANNED_SECONDS {
        return Err(AppError::Invalid("the break would be too long".into()));
    }
    let extra_ms = extra_seconds * 1000;
    match session.paused_remaining_ms {
        Some(remaining) => conn.execute(
            "UPDATE focus_session SET planned_seconds = ?1, paused_remaining_ms = ?2 WHERE id = ?3",
            params![planned, remaining + extra_ms, id],
        )?,
        None => {
            if session.ends_at <= now {
                return Err(AppError::Invalid("the break has already ended".into()));
            }
            conn.execute(
                "UPDATE focus_session SET planned_seconds = ?1, ends_at = ?2 WHERE id = ?3",
                params![planned, session.ends_at + extra_ms, id],
            )?
        }
    };
    get(conn, id)
}

pub fn finish(
    conn: &Connection,
    id: &str,
    outcome: SessionOutcome,
    now: i64,
) -> Result<Session, AppError> {
    let session = get(conn, id)?;

    // Finishing twice with the same outcome is harmless (e.g. a timer that was
    // already recorded as completed after the app was closed).
    if session.ended_at.is_some() {
        return if session.outcome == Some(outcome) {
            Ok(session)
        } else {
            Err(AppError::Invalid("session has already ended".into()))
        };
    }

    let planned_ms = session.planned_seconds * 1000;
    let remaining = session
        .paused_remaining_ms
        .unwrap_or_else(|| (session.ends_at - now).max(0));

    if outcome == SessionOutcome::Completed && remaining > COMPLETION_TOLERANCE_MS {
        return Err(AppError::Invalid("session has not finished yet".into()));
    }
    let focused_ms = match outcome {
        SessionOutcome::Completed => planned_ms,
        SessionOutcome::Stopped => (planned_ms - remaining).clamp(0, planned_ms),
    };

    conn.execute(
        "UPDATE focus_session
         SET ended_at = ?1, outcome = ?2, focused_ms = ?3, paused_remaining_ms = NULL
         WHERE id = ?4",
        params![now, outcome, focused_ms, id],
    )?;
    get(conn, id)
}

pub fn state(conn: &Connection, now: i64) -> Result<PomodoroState, AppError> {
    let active = active(conn, now)?; // may close an overdue session first

    let last_ended = conn
        .query_row(
            &format!(
                "SELECT {COLUMNS} FROM focus_session WHERE ended_at IS NOT NULL
                 ORDER BY ended_at DESC, started_at DESC LIMIT 1"
            ),
            [],
            from_row,
        )
        .optional()?;

    let cycle_focus_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM focus_session
         WHERE kind = 'focus' AND outcome = 'completed'
           AND ended_at > COALESCE(
                 (SELECT MAX(ended_at) FROM focus_session
                  WHERE kind = 'long_break' AND ended_at IS NOT NULL), 0)",
        [],
        |r| r.get(0),
    )?;

    Ok(PomodoroState {
        active,
        last_ended,
        cycle_focus_count,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{Db, tasks::NewTask};

    const T0: i64 = 1_000_000;
    const MIN: i64 = 60_000;

    fn focus(seconds: i64) -> NewSession {
        NewSession {
            kind: SessionKind::Focus,
            planned_seconds: seconds,
            task_id: None,
        }
    }

    #[test]
    fn pause_and_resume_keep_the_remaining_time() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let s = start(c, focus(25 * 60), T0)?;
            assert_eq!(s.ends_at, T0 + 25 * MIN);

            let paused = pause(c, &s.id, T0 + 10 * MIN)?;
            assert_eq!(paused.paused_remaining_ms, Some(15 * MIN));

            // Ten minutes pass while paused; nothing is lost.
            let resumed = resume(c, &s.id, T0 + 20 * MIN)?;
            assert_eq!(resumed.paused_remaining_ms, None);
            assert_eq!(resumed.ends_at, T0 + 35 * MIN);

            assert!(matches!(resume(c, &s.id, T0), Err(AppError::Invalid(_))));
            Ok(())
        })
        .unwrap();
    }

    fn short_break(seconds: i64) -> NewSession {
        NewSession {
            kind: SessionKind::ShortBreak,
            planned_seconds: seconds,
            task_id: None,
        }
    }

    #[test]
    fn extending_a_running_break_moves_the_end_and_the_planned_length() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let s = start(c, short_break(5 * 60), T0)?;
            let longer = extend(c, &s.id, 120, T0 + MIN)?;
            assert_eq!(longer.ends_at, T0 + 7 * MIN);
            assert_eq!(longer.planned_seconds, 7 * 60);
            assert_eq!(longer.paused_remaining_ms, None);
            // It can be extended again.
            assert_eq!(extend(c, &s.id, 120, T0 + 2 * MIN)?.ends_at, T0 + 9 * MIN);
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn extending_a_paused_break_adds_to_the_time_left() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let s = start(c, short_break(5 * 60), T0)?;
            pause(c, &s.id, T0 + MIN)?; // 4 minutes left
            let longer = extend(c, &s.id, 120, T0 + 10 * MIN)?;
            assert_eq!(longer.paused_remaining_ms, Some(6 * MIN));
            assert_eq!(longer.planned_seconds, 7 * 60);
            // Resuming counts down the full 6 minutes.
            assert_eq!(resume(c, &s.id, T0 + 20 * MIN)?.ends_at, T0 + 26 * MIN);
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn only_a_break_that_is_still_going_can_be_extended() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let f = start(c, focus(25 * 60), T0)?;
            assert!(matches!(
                extend(c, &f.id, 120, T0),
                Err(AppError::Invalid(_))
            ));
            finish(c, &f.id, SessionOutcome::Stopped, T0 + MIN)?;

            let b = start(c, short_break(5 * 60), T0 + 2 * MIN)?;
            // Past its end time: too late.
            assert!(matches!(
                extend(c, &b.id, 120, T0 + 8 * MIN),
                Err(AppError::Invalid(_))
            ));
            assert!(matches!(
                extend(c, &b.id, 0, T0 + 3 * MIN),
                Err(AppError::Invalid(_))
            ));
            assert!(matches!(
                extend(c, &b.id, 3601, T0 + 3 * MIN),
                Err(AppError::Invalid(_))
            ));
            assert!(matches!(
                extend(c, "missing", 120, T0),
                Err(AppError::NotFound)
            ));
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn a_break_cannot_be_extended_beyond_the_longest_session() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let b = start(c, short_break(MAX_PLANNED_SECONDS - 60), T0)?;
            assert!(matches!(
                extend(c, &b.id, 120, T0),
                Err(AppError::Invalid(_))
            ));
            assert_eq!(
                extend(c, &b.id, 60, T0)?.planned_seconds,
                MAX_PLANNED_SECONDS
            );
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn only_one_session_at_a_time() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            start(c, focus(60), T0)?;
            assert!(matches!(
                start(c, focus(60), T0 + 1),
                Err(AppError::Invalid(_))
            ));
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn the_database_itself_refuses_two_active_sessions() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            start(c, focus(60), T0)?;
            let second = c.execute(
                "INSERT INTO focus_session (id, kind, planned_seconds, started_at, ends_at)
                 VALUES ('x', 'focus', 60, 1, 2)",
                [],
            );
            assert!(second.is_err());
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn a_session_survives_the_app_being_killed() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let s = start(c, focus(25 * 60), T0)?;

            // Reopened 10 minutes later: still running, same absolute end time.
            let still = active(c, T0 + 10 * MIN)?.expect("still running");
            assert_eq!(still.ends_at, s.ends_at);

            // Reopened after the end time: recorded as completed at its end time.
            assert!(active(c, T0 + 40 * MIN)?.is_none());
            let done = get(c, &s.id)?;
            assert_eq!(done.outcome, Some(SessionOutcome::Completed));
            assert_eq!(done.ended_at, Some(s.ends_at));
            assert_eq!(done.focused_ms, 25 * MIN);
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn stopping_counts_only_the_time_spent() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let s = start(c, focus(25 * 60), T0)?;
            pause(c, &s.id, T0 + 5 * MIN)?;
            let stopped = finish(c, &s.id, SessionOutcome::Stopped, T0 + 90 * MIN)?;
            assert_eq!(stopped.focused_ms, 5 * MIN); // the long pause is not counted
            assert_eq!(stopped.outcome, Some(SessionOutcome::Stopped));
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn completing_early_is_rejected_but_finishing_twice_is_fine() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let s = start(c, focus(25 * 60), T0)?;
            assert!(matches!(
                finish(c, &s.id, SessionOutcome::Completed, T0 + 5 * MIN),
                Err(AppError::Invalid(_))
            ));

            let end = s.ends_at;
            let done = finish(c, &s.id, SessionOutcome::Completed, end)?;
            assert_eq!(done.focused_ms, 25 * MIN);
            let again = finish(c, &s.id, SessionOutcome::Completed, end + 5)?;
            assert_eq!(again.ended_at, done.ended_at);
            assert!(matches!(
                finish(c, &s.id, SessionOutcome::Stopped, end + 5),
                Err(AppError::Invalid(_))
            ));
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn cycle_counts_completed_focus_sessions_until_a_long_break() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let mut t = T0;
            for _ in 0..4 {
                let s = start(c, focus(60), t)?;
                t = s.ends_at;
                finish(c, &s.id, SessionOutcome::Completed, t)?;
                t += 1;
            }
            assert_eq!(state(c, t)?.cycle_focus_count, 4);

            let lb = start(
                c,
                NewSession {
                    kind: SessionKind::LongBreak,
                    planned_seconds: 60,
                    task_id: None,
                },
                t,
            )?;
            // Skipping the long break still closes the cycle.
            finish(c, &lb.id, SessionOutcome::Stopped, t + 1000)?;
            let st = state(c, t + 2000)?;
            assert_eq!(st.cycle_focus_count, 0);
            assert_eq!(st.last_ended.unwrap().kind, SessionKind::LongBreak);
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn rejects_bad_input_and_unknown_tasks() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            assert!(matches!(start(c, focus(0), T0), Err(AppError::Invalid(_))));
            assert!(matches!(
                start(c, focus(99 * 3600), T0),
                Err(AppError::Invalid(_))
            ));

            let mut with_task = focus(60);
            with_task.task_id = Some("missing".into());
            assert!(matches!(start(c, with_task, T0), Err(AppError::NotFound)));

            let task = tasks::create(
                c,
                NewTask {
                    title: "Write".into(),
                    notes: String::new(),
                    status: None,
                    project_id: None,
                    due_date: None,
                    important: false,
                    urgent: false,
                },
            )?;
            let mut ok = focus(60);
            ok.task_id = Some(task.id.clone());
            assert_eq!(start(c, ok, T0)?.task_id, Some(task.id));
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn matches_the_typescript_contract() {
        let input: NewSession =
            serde_json::from_str(r#"{"kind":"short_break","plannedSeconds":300,"taskId":null}"#)
                .unwrap();
        assert_eq!(input.kind, SessionKind::ShortBreak);

        let db = Db::open_in_memory().unwrap();
        let st = db
            .with(|c| {
                start(c, input, T0)?;
                state(c, T0)
            })
            .unwrap();
        let v = serde_json::to_value(&st).unwrap();
        assert!(v.get("lastEnded").is_some() && v.get("cycleFocusCount").is_some());
        let a = &v["active"];
        for key in [
            "id",
            "taskId",
            "kind",
            "plannedSeconds",
            "startedAt",
            "endsAt",
            "pausedRemainingMs",
            "endedAt",
            "outcome",
            "focusedMs",
        ] {
            assert!(a.get(key).is_some(), "missing {key}");
        }
        assert_eq!(a["kind"], "short_break");
    }
}
