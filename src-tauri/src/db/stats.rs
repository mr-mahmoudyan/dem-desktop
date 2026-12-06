use std::collections::HashMap;

use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};

use crate::error::AppError;

/// The period starts are computed by the UI in the user's local time zone
/// (Unix ms), so "today" and "this week" always match the user's calendar.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StatsQuery {
    pub project_id: Option<String>,
    pub since_today: i64,
    pub since_week: i64,
    pub since_month: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusStats {
    pub today_ms: i64,
    pub week_ms: i64,
    pub month_ms: i64,
    /// Focus time on all tasks of the requested project.
    pub project_ms: i64,
    /// Focus time per task id, for the requested project.
    pub task_ms: HashMap<String, i64>,
}

/// Only finished focus sessions count; breaks never do.
pub fn focus_stats(conn: &Connection, query: &StatsQuery) -> Result<FocusStats, AppError> {
    let earliest = query
        .since_today
        .min(query.since_week)
        .min(query.since_month);

    let (today_ms, week_ms, month_ms): (i64, i64, i64) = conn.query_row(
        "SELECT
           COALESCE(SUM(CASE WHEN started_at >= ?1 THEN focused_ms END), 0),
           COALESCE(SUM(CASE WHEN started_at >= ?2 THEN focused_ms END), 0),
           COALESCE(SUM(CASE WHEN started_at >= ?3 THEN focused_ms END), 0)
         FROM focus_session
         WHERE kind = 'focus' AND ended_at IS NOT NULL AND started_at >= ?4",
        params![
            query.since_today,
            query.since_week,
            query.since_month,
            earliest
        ],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )?;

    let mut task_ms = HashMap::new();
    if let Some(project_id) = &query.project_id {
        let mut stmt = conn.prepare(
            "SELECT s.task_id, SUM(s.focused_ms)
             FROM focus_session s
             JOIN task t ON t.id = s.task_id
             WHERE s.kind = 'focus' AND s.ended_at IS NOT NULL AND t.project_id = ?1
             GROUP BY s.task_id",
        )?;
        let rows = stmt.query_map([project_id], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
        })?;
        for row in rows {
            let (task_id, ms) = row?;
            task_ms.insert(task_id, ms);
        }
    }
    let project_ms = task_ms.values().sum();

    Ok(FocusStats {
        today_ms,
        week_ms,
        month_ms,
        project_ms,
        task_ms,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{
        Db,
        projects::{self, NewProject},
        sessions::{self, NewSession, SessionKind, SessionOutcome},
        tasks::{self, NewTask},
    };

    const MIN: i64 = 60_000;
    const DAY: i64 = 24 * 60 * MIN;
    const T0: i64 = 100 * DAY; // "today" starts here

    fn task(c: &Connection, title: &str, project_id: Option<&str>) -> String {
        tasks::create(
            c,
            NewTask {
                title: title.into(),
                notes: String::new(),
                status: None,
                project_id: project_id.map(String::from),
                due_date: None,
                important: false,
                urgent: false,
            },
        )
        .unwrap()
        .id
    }

    /// Runs a session of `planned` minutes and stops it after `spent` minutes.
    fn session(
        c: &Connection,
        kind: SessionKind,
        task_id: Option<&str>,
        at: i64,
        planned: i64,
        spent: i64,
    ) {
        let s = sessions::start(
            c,
            NewSession {
                kind,
                planned_seconds: planned * 60,
                task_id: task_id.map(String::from),
            },
            at,
        )
        .unwrap();
        sessions::finish(c, &s.id, SessionOutcome::Stopped, at + spent * MIN).unwrap();
    }

    #[test]
    fn sums_focus_time_per_period_project_and_task() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let project = projects::create(
                c,
                NewProject {
                    title: "DEM".into(),
                },
            )?
            .id;
            let a = task(c, "Write spec", Some(&project));
            let b = task(c, "Design", Some(&project));
            let other = task(c, "Elsewhere", None);

            // Today: 25 on a, 10 on b (stopped early), 5 on a task outside the project.
            session(c, SessionKind::Focus, Some(&a), T0 + 60 * MIN, 25, 25);
            session(c, SessionKind::Focus, Some(&b), T0 + 120 * MIN, 25, 10);
            session(c, SessionKind::Focus, Some(&other), T0 + 180 * MIN, 25, 5);
            // A break never counts.
            session(c, SessionKind::ShortBreak, None, T0 + 240 * MIN, 5, 5);
            // Three days ago: inside the week and month, not today.
            session(c, SessionKind::Focus, Some(&a), T0 - 3 * DAY, 25, 20);
            // Twenty days ago: inside the month only.
            session(c, SessionKind::Focus, None, T0 - 20 * DAY, 25, 15);

            let stats = focus_stats(
                c,
                &StatsQuery {
                    project_id: Some(project.clone()),
                    since_today: T0,
                    since_week: T0 - 5 * DAY,
                    since_month: T0 - 25 * DAY,
                },
            )?;

            assert_eq!(stats.today_ms, 40 * MIN);
            assert_eq!(stats.week_ms, 60 * MIN);
            assert_eq!(stats.month_ms, 75 * MIN);
            assert_eq!(stats.task_ms[&a], 45 * MIN);
            assert_eq!(stats.task_ms[&b], 10 * MIN);
            assert!(!stats.task_ms.contains_key(&other));
            assert_eq!(stats.project_ms, 55 * MIN);
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn without_a_project_only_the_totals_are_filled() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let stats = focus_stats(
                c,
                &StatsQuery {
                    project_id: None,
                    since_today: T0,
                    since_week: T0,
                    since_month: T0,
                },
            )?;
            assert_eq!(stats.today_ms, 0);
            assert!(stats.task_ms.is_empty());
            assert_eq!(stats.project_ms, 0);
            Ok(())
        })
        .unwrap();
    }
}
