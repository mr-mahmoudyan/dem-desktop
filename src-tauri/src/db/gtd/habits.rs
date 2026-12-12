//! Habits: a routine slot, the weekdays it repeats on, ordered steps, and one check per day done.
//! Streaks and completion are computed in the UI from `checks` (pure TS, tested there).
//! Pure repositories: no Tauri imports. `now` (Unix ms UTC), `today` ("YYYY-MM-DD", local) and ids are parameters.

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

use super::{check_len, dates, GtdError, Result, MAX_TITLE_CHARS};

pub const MAX_STEPS: usize = 30;
const MAX_MINUTES: i64 = 24 * 60;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Routine {
    Morning,
    Noon,
    Evening,
    Night,
    Anytime,
}

impl Routine {
    fn as_str(self) -> &'static str {
        match self {
            Routine::Morning => "morning",
            Routine::Noon => "noon",
            Routine::Evening => "evening",
            Routine::Night => "night",
            Routine::Anytime => "anytime",
        }
    }

    fn parse(s: &str) -> Routine {
        match s {
            "morning" => Routine::Morning,
            "noon" => Routine::Noon,
            "evening" => Routine::Evening,
            "night" => Routine::Night,
            _ => Routine::Anytime,
        }
    }
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HabitStep {
    pub id: String,
    pub title: String,
    pub minutes: Option<i64>,
}

#[derive(Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StepInput {
    pub title: String,
    pub minutes: Option<i64>,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Habit {
    pub id: String,
    pub title: String,
    pub routine: Routine,
    /// Weekdays it repeats on, Monday = 0 ... Sunday = 6, ascending.
    pub days: Vec<u8>,
    pub reminder: bool,
    pub created_at: i64,
    pub steps: Vec<HabitStep>,
    /// Every day marked done, "YYYY-MM-DD", ascending.
    pub checks: Vec<String>,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct NewHabit {
    pub title: String,
    pub routine: Routine,
    pub days: Vec<u8>,
    pub reminder: bool,
    pub steps: Vec<StepInput>,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct HabitEdit {
    pub title: String,
    pub routine: Routine,
    pub days: Vec<u8>,
    pub reminder: bool,
}

fn clean_title(title: &str, empty: &'static str, long: &'static str) -> Result<String> {
    let title = title.trim();
    if title.is_empty() {
        return Err(GtdError::Invalid(empty));
    }
    check_len(title, MAX_TITLE_CHARS, long)?;
    Ok(title.to_string())
}

fn to_mask(days: &[u8]) -> Result<i64> {
    let mut mask = 0i64;
    for d in days {
        if *d > 6 {
            return Err(GtdError::Invalid("Pick days from Monday to Sunday"));
        }
        mask |= 1 << d;
    }
    if mask == 0 {
        return Err(GtdError::Invalid("Pick at least one day"));
    }
    Ok(mask)
}

fn from_mask(mask: i64) -> Vec<u8> {
    (0u8..7).filter(|d| mask & (1 << d) != 0).collect()
}

/// Trims titles, drops steps without a title and checks the time of the rest.
fn clean_steps(steps: &[StepInput]) -> Result<Vec<StepInput>> {
    let mut out = Vec::new();
    for s in steps {
        let title = s.title.trim();
        if title.is_empty() {
            continue;
        }
        check_len(title, MAX_TITLE_CHARS, "That step name is too long")?;
        if let Some(m) = s.minutes {
            if !(1..=MAX_MINUTES).contains(&m) {
                return Err(GtdError::Invalid("A step takes 1 to 1440 minutes"));
            }
        }
        out.push(StepInput { title: title.to_string(), minutes: s.minutes });
    }
    if out.len() > MAX_STEPS {
        return Err(GtdError::Invalid("That is too many steps"));
    }
    Ok(out)
}

fn insert_steps(conn: &Connection, habit_id: &str, steps: &[StepInput], ids: &[String]) -> Result<()> {
    if ids.len() < steps.len() {
        return Err(GtdError::Invalid("Missing step ids"));
    }
    for (i, s) in steps.iter().enumerate() {
        conn.execute(
            "INSERT INTO habit_step (id, habit_id, title, minutes, position) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![ids[i], habit_id, s.title, s.minutes, i as i64],
        )?;
    }
    Ok(())
}

fn exists(conn: &Connection, id: &str) -> Result<()> {
    let n: i64 = conn.query_row("SELECT COUNT(*) FROM habit WHERE id = ?1 AND deleted_at IS NULL", [id], |r| r.get(0))?;
    if n == 0 { Err(GtdError::NotFound) } else { Ok(()) }
}

fn load(conn: &Connection, id: &str, title: String, routine: String, days: i64, reminder: i64, created_at: i64) -> Result<Habit> {
    let mut stmt = conn.prepare("SELECT id, title, minutes FROM habit_step WHERE habit_id = ?1 ORDER BY position, id")?;
    let steps = stmt
        .query_map([id], |r| Ok(HabitStep { id: r.get(0)?, title: r.get(1)?, minutes: r.get(2)? }))?
        .collect::<std::result::Result<Vec<_>, _>>()?;
    let mut stmt = conn.prepare("SELECT day FROM habit_check WHERE habit_id = ?1 ORDER BY day")?;
    let checks = stmt.query_map([id], |r| r.get::<_, String>(0))?.collect::<std::result::Result<Vec<_>, _>>()?;
    Ok(Habit {
        id: id.to_string(),
        title,
        routine: Routine::parse(&routine),
        days: from_mask(days),
        reminder: reminder != 0,
        created_at,
        steps,
        checks,
    })
}

const HABIT_SQL: &str = "SELECT id, title, routine, days, reminder, created_at FROM habit WHERE deleted_at IS NULL";

type RawHabit = (String, String, String, i64, i64, i64);

fn raw(r: &rusqlite::Row<'_>) -> rusqlite::Result<RawHabit> {
    Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?))
}

/// Oldest first. The UI groups them by routine.
pub fn list(conn: &Connection) -> Result<Vec<Habit>> {
    let sql = format!("{HABIT_SQL} ORDER BY created_at, id");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], raw)?.collect::<std::result::Result<Vec<_>, _>>()?;
    rows.into_iter().map(|(id, t, r, d, rem, c)| load(conn, &id, t, r, d, rem, c)).collect()
}

pub fn get(conn: &Connection, id: &str) -> Result<Habit> {
    let sql = format!("{HABIT_SQL} AND id = ?1");
    let (id, t, r, d, rem, c) = match conn.query_row(&sql, [id], raw) {
        Ok(v) => v,
        Err(rusqlite::Error::QueryReturnedNoRows) => return Err(GtdError::NotFound),
        Err(e) => return Err(e.into()),
    };
    load(conn, &id, t, r, d, rem, c)
}

/// `step_ids` must hold at least one id per step with a title.
pub fn create(conn: &Connection, id: &str, step_ids: &[String], input: &NewHabit, now: i64) -> Result<Habit> {
    let title = clean_title(&input.title, "Write a name first", "That name is too long")?;
    let mask = to_mask(&input.days)?;
    let steps = clean_steps(&input.steps)?;
    let tx = conn.unchecked_transaction()?;
    tx.execute(
        "INSERT INTO habit (id, title, routine, days, reminder, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)",
        params![id, title, input.routine.as_str(), mask, input.reminder as i64, now],
    )?;
    insert_steps(&tx, id, &steps, step_ids)?;
    tx.commit()?;
    get(conn, id)
}

pub fn update(conn: &Connection, id: &str, edit: &HabitEdit, now: i64) -> Result<()> {
    let title = clean_title(&edit.title, "Write a name first", "That name is too long")?;
    let mask = to_mask(&edit.days)?;
    let n = conn.execute(
        "UPDATE habit SET title = ?2, routine = ?3, days = ?4, reminder = ?5, updated_at = ?6 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, title, edit.routine.as_str(), mask, edit.reminder as i64, now],
    )?;
    if n == 0 { Err(GtdError::NotFound) } else { Ok(()) }
}

/// Replaces all steps, in the order given.
pub fn set_steps(conn: &Connection, id: &str, steps: &[StepInput], step_ids: &[String], now: i64) -> Result<Vec<HabitStep>> {
    exists(conn, id)?;
    let steps = clean_steps(steps)?;
    let tx = conn.unchecked_transaction()?;
    tx.execute("DELETE FROM habit_step WHERE habit_id = ?1", [id])?;
    insert_steps(&tx, id, &steps, step_ids)?;
    tx.execute("UPDATE habit SET updated_at = ?2 WHERE id = ?1", params![id, now])?;
    tx.commit()?;
    Ok(get(conn, id)?.steps)
}

/// Marks a day done or not done. Only today or earlier.
pub fn set_check(conn: &Connection, id: &str, day: &str, done: bool, today: &str, now: i64) -> Result<()> {
    if !dates::is_valid(day) || !dates::is_valid(today) {
        return Err(GtdError::Invalid("That is not a date"));
    }
    if day > today {
        return Err(GtdError::Invalid("You can only mark today or an earlier day"));
    }
    exists(conn, id)?;
    if done {
        conn.execute("INSERT OR IGNORE INTO habit_check (habit_id, day, created_at) VALUES (?1, ?2, ?3)", params![id, day, now])?;
    } else {
        conn.execute("DELETE FROM habit_check WHERE habit_id = ?1 AND day = ?2", params![id, day])?;
    }
    Ok(())
}

/// Soft delete. Restoring and purging go through `trash`.
pub fn trash(conn: &Connection, id: &str, now: i64) -> Result<()> {
    let n = conn.execute(
        "UPDATE habit SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )?;
    if n == 0 { Err(GtdError::NotFound) } else { Ok(()) }
}

#[cfg(test)]
mod tests {
    use super::super::testutil::db;
    use super::super::trash as trash_mod;
    use super::*;

    fn ids(n: usize) -> Vec<String> {
        (0..n).map(|i| format!("s{i}")).collect()
    }

    fn step(title: &str, minutes: Option<i64>) -> StepInput {
        StepInput { title: title.into(), minutes }
    }

    fn new_habit(title: &str) -> NewHabit {
        NewHabit { title: title.into(), routine: Routine::Morning, days: vec![0, 1, 2, 3, 4], reminder: true, steps: vec![step("Meditation", Some(10)), step("Exercise", Some(20))] }
    }

    #[test]
    fn create_saves_steps_in_order_and_decodes_days() {
        let c = db();
        let h = create(&c, "h1", &ids(2), &new_habit("  Morning  "), 5).unwrap();
        assert_eq!((h.title.as_str(), h.routine, h.reminder, h.created_at), ("Morning", Routine::Morning, true, 5));
        assert_eq!(h.days, [0, 1, 2, 3, 4]);
        let steps: Vec<_> = h.steps.iter().map(|s| (s.title.as_str(), s.minutes)).collect();
        assert_eq!(steps, [("Meditation", Some(10)), ("Exercise", Some(20))]);
        assert!(h.checks.is_empty());
    }

    #[test]
    fn create_validates_name_days_and_steps_and_saves_nothing_on_failure() {
        let c = db();
        let mut bad = new_habit("  ");
        assert!(matches!(create(&c, "h1", &ids(2), &bad, 5), Err(GtdError::Invalid(_))));
        bad = new_habit("A");
        bad.days = vec![];
        assert!(matches!(create(&c, "h1", &ids(2), &bad, 5), Err(GtdError::Invalid(_))));
        bad.days = vec![7];
        assert!(matches!(create(&c, "h1", &ids(2), &bad, 5), Err(GtdError::Invalid(_))));
        bad = new_habit("A");
        bad.steps = vec![step("Run", Some(0))];
        assert!(matches!(create(&c, "h1", &ids(1), &bad, 5), Err(GtdError::Invalid(_))));
        bad.steps = vec![step("Run", Some(1441))];
        assert!(matches!(create(&c, "h1", &ids(1), &bad, 5), Err(GtdError::Invalid(_))));
        // not enough ids: the habit row must be rolled back too
        assert!(create(&c, "h2", &ids(1), &new_habit("B"), 5).is_err());
        assert!(list(&c).unwrap().is_empty());
    }

    #[test]
    fn steps_without_a_title_are_dropped_and_a_habit_may_have_none() {
        let c = db();
        let mut input = new_habit("Read");
        input.steps = vec![step("  ", None), step("Open the book", None)];
        let h = create(&c, "h1", &ids(2), &input, 5).unwrap();
        assert_eq!(h.steps.len(), 1);
        assert_eq!(h.steps[0].minutes, None);

        input.steps = vec![];
        assert!(create(&c, "h2", &[], &input, 6).unwrap().steps.is_empty());
    }

    #[test]
    fn list_is_oldest_first_and_hides_trashed_habits() {
        let c = db();
        for (id, title, at) in [("b", "B", 20), ("a", "A", 10), ("z", "Z", 30)] {
            let step_ids = [format!("{id}0"), format!("{id}1")];
            create(&c, id, &step_ids, &new_habit(title), at).unwrap();
        }
        trash(&c, "z", 40).unwrap();
        let titles: Vec<_> = list(&c).unwrap().into_iter().map(|h| h.title).collect();
        assert_eq!(titles, ["A", "B"]);
    }

    #[test]
    fn update_changes_fields_and_validates() {
        let c = db();
        create(&c, "h1", &ids(2), &new_habit("Old"), 5).unwrap();
        update(&c, "h1", &HabitEdit { title: " New ".into(), routine: Routine::Evening, days: vec![5, 6], reminder: false }, 6).unwrap();
        let h = get(&c, "h1").unwrap();
        assert_eq!((h.title.as_str(), h.routine, h.reminder), ("New", Routine::Evening, false));
        assert_eq!(h.days, [5, 6]);
        assert_eq!(h.steps.len(), 2); // untouched

        let edit = |t: &str, d: Vec<u8>| HabitEdit { title: t.into(), routine: Routine::Anytime, days: d, reminder: false };
        assert!(matches!(update(&c, "h1", &edit("", vec![0]), 7), Err(GtdError::Invalid(_))));
        assert!(matches!(update(&c, "h1", &edit("A", vec![]), 7), Err(GtdError::Invalid(_))));
        assert!(matches!(update(&c, "nope", &edit("A", vec![0]), 7), Err(GtdError::NotFound)));
    }

    #[test]
    fn set_steps_replaces_the_list() {
        let c = db();
        create(&c, "h1", &ids(2), &new_habit("A"), 5).unwrap();
        let steps = set_steps(&c, "h1", &[step("Stretch", Some(5))], &["n0".to_string()], 6).unwrap();
        assert_eq!(steps.len(), 1);
        assert_eq!((steps[0].id.as_str(), steps[0].title.as_str()), ("n0", "Stretch"));
        assert!(set_steps(&c, "h1", &[], &[], 7).unwrap().is_empty());
        assert!(matches!(set_steps(&c, "nope", &[], &[], 7), Err(GtdError::NotFound)));
    }

    #[test]
    fn checks_toggle_are_idempotent_and_come_back_sorted() {
        let c = db();
        create(&c, "h1", &ids(2), &new_habit("A"), 5).unwrap();
        set_check(&c, "h1", "2026-12-03", true, "2026-12-04", 6).unwrap();
        set_check(&c, "h1", "2026-12-01", true, "2026-12-04", 6).unwrap();
        set_check(&c, "h1", "2026-12-01", true, "2026-12-04", 6).unwrap();
        assert_eq!(get(&c, "h1").unwrap().checks, ["2026-12-01", "2026-12-03"]);
        set_check(&c, "h1", "2026-12-01", false, "2026-12-04", 7).unwrap();
        set_check(&c, "h1", "2026-12-01", false, "2026-12-04", 7).unwrap();
        assert_eq!(get(&c, "h1").unwrap().checks, ["2026-12-03"]);
    }

    #[test]
    fn checks_refuse_the_future_bad_dates_and_unknown_habits() {
        let c = db();
        create(&c, "h1", &ids(2), &new_habit("A"), 5).unwrap();
        assert!(matches!(set_check(&c, "h1", "2026-12-05", true, "2026-12-04", 6), Err(GtdError::Invalid(_))));
        assert!(matches!(set_check(&c, "h1", "2026-02-30", true, "2026-12-04", 6), Err(GtdError::Invalid(_))));
        assert!(matches!(set_check(&c, "h1", "2026-12-04", true, "today", 6), Err(GtdError::Invalid(_))));
        assert!(matches!(set_check(&c, "nope", "2026-12-04", true, "2026-12-04", 6), Err(GtdError::NotFound)));
        set_check(&c, "h1", "2026-12-04", true, "2026-12-04", 6).unwrap(); // today is fine
    }

    #[test]
    fn trash_restore_and_delete_now_keep_the_history() {
        let c = db();
        create(&c, "h1", &ids(2), &new_habit("A"), 5).unwrap();
        set_check(&c, "h1", "2026-12-03", true, "2026-12-04", 6).unwrap();
        trash(&c, "h1", 7).unwrap();
        assert!(matches!(get(&c, "h1"), Err(GtdError::NotFound)));
        assert!(matches!(trash(&c, "h1", 8), Err(GtdError::NotFound)));
        assert!(matches!(set_check(&c, "h1", "2026-12-04", true, "2026-12-04", 8), Err(GtdError::NotFound)));

        let listed = trash_mod::list(&c, &trash_mod::TrashQuery::default()).unwrap();
        assert_eq!((listed[0].kind, listed[0].restores_to), (trash_mod::TrashKind::Habit, "Habits"));

        trash_mod::restore(&c, trash_mod::TrashKind::Habit, "h1", 9).unwrap();
        let h = get(&c, "h1").unwrap();
        assert_eq!((h.checks.len(), h.steps.len()), (1, 2));

        trash(&c, "h1", 10).unwrap();
        trash_mod::delete_now(&c, trash_mod::TrashKind::Habit, "h1").unwrap();
        for table in ["habit", "habit_step", "habit_check"] {
            let n: i64 = c.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0)).unwrap();
            assert_eq!(n, 0, "{table}");
        }
    }

    #[test]
    fn expired_trashed_habits_are_purged_after_14_days() {
        let mut c = db();
        create(&c, "h1", &ids(2), &new_habit("A"), 5).unwrap();
        trash(&c, "h1", 1_000).unwrap();
        assert_eq!(trash_mod::purge_expired(&mut c, 1_000 + trash_mod::RETENTION_MS - 1).unwrap(), 0);
        assert_eq!(trash_mod::purge_expired(&mut c, 1_000 + trash_mod::RETENTION_MS).unwrap(), 1);
    }
}
