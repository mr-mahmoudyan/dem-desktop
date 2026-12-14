//! Habits: a routine slot, weekly or monthly schedule, ordered steps, and one check per day done.
//! Streaks and completion are computed in the UI from `checks` (pure TS, tested there).
//! Pure repositories: no Tauri imports. `now` (Unix ms UTC), `today` ("YYYY-MM-DD", local) and ids are parameters.

use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};

use super::{GtdError, MAX_TITLE_CHARS, Result, check_len, dates};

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

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Frequency {
    #[default]
    Weekly,
    Monthly,
}

impl Frequency {
    fn as_str(self) -> &'static str {
        match self {
            Frequency::Weekly => "weekly",
            Frequency::Monthly => "monthly",
        }
    }

    fn parse(s: &str) -> Frequency {
        match s {
            "monthly" => Frequency::Monthly,
            _ => Frequency::Weekly,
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
    pub frequency: Frequency,
    /// Weekdays it repeats on, Monday = 0 ... Sunday = 6, ascending.
    pub days: Vec<u8>,
    /// Day of month for monthly habits; shorter months use their last day.
    pub month_day: Option<u8>,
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
    #[serde(default)]
    pub frequency: Frequency,
    pub days: Vec<u8>,
    pub month_day: Option<u8>,
    pub reminder: bool,
    pub steps: Vec<StepInput>,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct HabitEdit {
    pub title: String,
    pub routine: Routine,
    #[serde(default)]
    pub frequency: Frequency,
    pub days: Vec<u8>,
    pub month_day: Option<u8>,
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

fn validate_schedule(frequency: Frequency, days: &[u8], month_day: Option<u8>) -> Result<i64> {
    let mask = to_mask(days)?;
    match (frequency, month_day) {
        (Frequency::Monthly, Some(1..=31)) => Ok(mask),
        (Frequency::Monthly, _) => Err(GtdError::Invalid("Pick a day from 1 to 31")),
        (Frequency::Weekly, None) => Ok(mask),
        (Frequency::Weekly, Some(_)) => {
            Err(GtdError::Invalid("A monthly day needs a monthly repeat"))
        }
    }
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
        out.push(StepInput {
            title: title.to_string(),
            minutes: s.minutes,
        });
    }
    if out.len() > MAX_STEPS {
        return Err(GtdError::Invalid("That is too many steps"));
    }
    Ok(out)
}

fn insert_steps(
    conn: &Connection,
    habit_id: &str,
    steps: &[StepInput],
    ids: &[String],
) -> Result<()> {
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
    let n: i64 = conn.query_row(
        "SELECT COUNT(*) FROM habit WHERE id = ?1 AND deleted_at IS NULL",
        [id],
        |r| r.get(0),
    )?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

fn load(
    conn: &Connection,
    id: &str,
    title: String,
    routine: String,
    frequency: String,
    days: i64,
    month_day: Option<i64>,
    reminder: i64,
    created_at: i64,
) -> Result<Habit> {
    let mut stmt = conn.prepare(
        "SELECT id, title, minutes FROM habit_step WHERE habit_id = ?1 ORDER BY position, id",
    )?;
    let steps = stmt
        .query_map([id], |r| {
            Ok(HabitStep {
                id: r.get(0)?,
                title: r.get(1)?,
                minutes: r.get(2)?,
            })
        })?
        .collect::<std::result::Result<Vec<_>, _>>()?;
    let mut stmt = conn.prepare("SELECT day FROM habit_check WHERE habit_id = ?1 ORDER BY day")?;
    let checks = stmt
        .query_map([id], |r| r.get::<_, String>(0))?
        .collect::<std::result::Result<Vec<_>, _>>()?;
    Ok(Habit {
        id: id.to_string(),
        title,
        routine: Routine::parse(&routine),
        frequency: Frequency::parse(&frequency),
        days: from_mask(days),
        month_day: month_day.map(|day| day as u8),
        reminder: reminder != 0,
        created_at,
        steps,
        checks,
    })
}

const HABIT_SQL: &str = "SELECT id, title, routine, frequency, days, month_day, reminder, created_at FROM habit WHERE deleted_at IS NULL";

type RawHabit = (String, String, String, String, i64, Option<i64>, i64, i64);

fn raw(r: &rusqlite::Row<'_>) -> rusqlite::Result<RawHabit> {
    Ok((
        r.get(0)?,
        r.get(1)?,
        r.get(2)?,
        r.get(3)?,
        r.get(4)?,
        r.get(5)?,
        r.get(6)?,
        r.get(7)?,
    ))
}

/// Oldest first. The UI groups them by routine.
pub fn list(conn: &Connection) -> Result<Vec<Habit>> {
    let sql = format!("{HABIT_SQL} ORDER BY created_at, id");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt
        .query_map([], raw)?
        .collect::<std::result::Result<Vec<_>, _>>()?;
    rows.into_iter()
        .map(|(id, t, r, f, d, md, rem, c)| load(conn, &id, t, r, f, d, md, rem, c))
        .collect()
}

pub fn get(conn: &Connection, id: &str) -> Result<Habit> {
    let sql = format!("{HABIT_SQL} AND id = ?1");
    let (id, t, r, f, d, md, rem, c) = match conn.query_row(&sql, [id], raw) {
        Ok(v) => v,
        Err(rusqlite::Error::QueryReturnedNoRows) => return Err(GtdError::NotFound),
        Err(e) => return Err(e.into()),
    };
    load(conn, &id, t, r, f, d, md, rem, c)
}

/// `step_ids` must hold at least one id per step with a title.
pub fn create(
    conn: &Connection,
    id: &str,
    step_ids: &[String],
    input: &NewHabit,
    now: i64,
) -> Result<Habit> {
    let title = clean_title(&input.title, "Write a name first", "That name is too long")?;
    let mask = validate_schedule(input.frequency, &input.days, input.month_day)?;
    let steps = clean_steps(&input.steps)?;
    let tx = conn.unchecked_transaction()?;
    tx.execute(
        "INSERT INTO habit (id, title, routine, frequency, days, month_day, reminder, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)",
        params![id, title, input.routine.as_str(), input.frequency.as_str(), mask, input.month_day.map(i64::from), input.reminder as i64, now],
    )?;
    insert_steps(&tx, id, &steps, step_ids)?;
    tx.commit()?;
    get(conn, id)
}

pub fn update(conn: &Connection, id: &str, edit: &HabitEdit, now: i64) -> Result<()> {
    let title = clean_title(&edit.title, "Write a name first", "That name is too long")?;
    let mask = validate_schedule(edit.frequency, &edit.days, edit.month_day)?;
    let n = conn.execute(
        "UPDATE habit SET title = ?2, routine = ?3, frequency = ?4, days = ?5, month_day = ?6, reminder = ?7, updated_at = ?8 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, title, edit.routine.as_str(), edit.frequency.as_str(), mask, edit.month_day.map(i64::from), edit.reminder as i64, now],
    )?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

/// Replaces all steps, in the order given.
pub fn set_steps(
    conn: &Connection,
    id: &str,
    steps: &[StepInput],
    step_ids: &[String],
    now: i64,
) -> Result<Vec<HabitStep>> {
    exists(conn, id)?;
    let steps = clean_steps(steps)?;
    let tx = conn.unchecked_transaction()?;
    tx.execute("DELETE FROM habit_step WHERE habit_id = ?1", [id])?;
    insert_steps(&tx, id, &steps, step_ids)?;
    tx.execute(
        "UPDATE habit SET updated_at = ?2 WHERE id = ?1",
        params![id, now],
    )?;
    tx.commit()?;
    Ok(get(conn, id)?.steps)
}

/// Marks a day done or not done. Only today or earlier.
pub fn set_check(
    conn: &Connection,
    id: &str,
    day: &str,
    done: bool,
    today: &str,
    now: i64,
) -> Result<()> {
    if !dates::is_valid(day) || !dates::is_valid(today) {
        return Err(GtdError::Invalid("That is not a date"));
    }
    if day > today {
        return Err(GtdError::Invalid(
            "You can only mark today or an earlier day",
        ));
    }
    exists(conn, id)?;
    if done {
        conn.execute(
            "INSERT OR IGNORE INTO habit_check (habit_id, day, created_at) VALUES (?1, ?2, ?3)",
            params![id, day, now],
        )?;
    } else {
        conn.execute(
            "DELETE FROM habit_check WHERE habit_id = ?1 AND day = ?2",
            params![id, day],
        )?;
    }
    Ok(())
}

/// Soft delete. Restoring and purging go through `trash`.
pub fn trash(conn: &Connection, id: &str, now: i64) -> Result<()> {
    let n = conn.execute(
        "UPDATE habit SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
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
        StepInput {
            title: title.into(),
            minutes,
        }
    }

    fn new_habit(title: &str) -> NewHabit {
        NewHabit {
            title: title.into(),
            routine: Routine::Morning,
            frequency: Frequency::Weekly,
            days: vec![0, 1, 2, 3, 4],
            month_day: None,
            reminder: true,
            steps: vec![step("Meditation", Some(10)), step("Exercise", Some(20))],
        }
    }

    #[test]
    fn create_saves_steps_in_order_and_decodes_days() {
        let c = db();
        let h = create(&c, "h1", &ids(2), &new_habit("  Morning  "), 5).unwrap();
        assert_eq!(
            (h.title.as_str(), h.routine, h.reminder, h.created_at),
            ("Morning", Routine::Morning, true, 5)
        );
        assert_eq!((h.frequency, h.month_day), (Frequency::Weekly, None));
        assert_eq!(h.days, [0, 1, 2, 3, 4]);
        let steps: Vec<_> = h
            .steps
            .iter()
            .map(|s| (s.title.as_str(), s.minutes))
            .collect();
        assert_eq!(steps, [("Meditation", Some(10)), ("Exercise", Some(20))]);
        assert!(h.checks.is_empty());
    }

    #[test]
    fn monthly_repeat_persists_the_selected_day_and_validates_it() {
        let c = db();
        let mut input = new_habit("Monthly review");
        input.frequency = Frequency::Monthly;
        input.month_day = Some(31);
        let h = create(&c, "h1", &ids(2), &input, 5).unwrap();
        assert_eq!((h.frequency, h.month_day), (Frequency::Monthly, Some(31)));

        input.month_day = None;
        assert!(matches!(
            create(&c, "h2", &ids(2), &input, 6),
            Err(GtdError::Invalid(_))
        ));
        input.month_day = Some(32);
        assert!(matches!(
            create(&c, "h3", &ids(2), &input, 7),
            Err(GtdError::Invalid(_))
        ));
        input.frequency = Frequency::Weekly;
        input.month_day = Some(1);
        assert!(matches!(
            create(&c, "h4", &ids(2), &input, 8),
            Err(GtdError::Invalid(_))
        ));
    }

    #[test]
    fn create_validates_name_days_and_steps_and_saves_nothing_on_failure() {
        let c = db();
        let mut bad = new_habit("  ");
        assert!(matches!(
            create(&c, "h1", &ids(2), &bad, 5),
            Err(GtdError::Invalid(_))
        ));
        bad = new_habit("A");
        bad.days = vec![];
        assert!(matches!(
            create(&c, "h1", &ids(2), &bad, 5),
            Err(GtdError::Invalid(_))
        ));
        bad.days = vec![7];
        assert!(matches!(
            create(&c, "h1", &ids(2), &bad, 5),
            Err(GtdError::Invalid(_))
        ));
        bad = new_habit("A");
        bad.steps = vec![step("Run", Some(0))];
        assert!(matches!(
            create(&c, "h1", &ids(1), &bad, 5),
            Err(GtdError::Invalid(_))
        ));
        bad.steps = vec![step("Run", Some(1441))];
        assert!(matches!(
            create(&c, "h1", &ids(1), &bad, 5),
            Err(GtdError::Invalid(_))
        ));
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
        update(
            &c,
            "h1",
            &HabitEdit {
                title: " New ".into(),
                routine: Routine::Evening,
                frequency: Frequency::Weekly,
                days: vec![5, 6],
                month_day: None,
                reminder: false,
            },
            6,
        )
        .unwrap();
        let h = get(&c, "h1").unwrap();
        assert_eq!(
            (h.title.as_str(), h.routine, h.reminder),
            ("New", Routine::Evening, false)
        );
        assert_eq!(h.days, [5, 6]);
        assert_eq!(h.steps.len(), 2); // untouched

        let edit = |t: &str, d: Vec<u8>| HabitEdit {
            title: t.into(),
            routine: Routine::Anytime,
            frequency: Frequency::Weekly,
            days: d,
            month_day: None,
            reminder: false,
        };
        assert!(matches!(
            update(&c, "h1", &edit("", vec![0]), 7),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            update(&c, "h1", &edit("A", vec![]), 7),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            update(&c, "nope", &edit("A", vec![0]), 7),
            Err(GtdError::NotFound)
        ));
    }

    #[test]
    fn set_steps_replaces_the_list() {
        let c = db();
        create(&c, "h1", &ids(2), &new_habit("A"), 5).unwrap();
        let steps = set_steps(
            &c,
            "h1",
            &[step("Stretch", Some(5))],
            &["n0".to_string()],
            6,
        )
        .unwrap();
        assert_eq!(steps.len(), 1);
        assert_eq!(
            (steps[0].id.as_str(), steps[0].title.as_str()),
            ("n0", "Stretch")
        );
        assert!(set_steps(&c, "h1", &[], &[], 7).unwrap().is_empty());
        assert!(matches!(
            set_steps(&c, "nope", &[], &[], 7),
            Err(GtdError::NotFound)
        ));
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
        assert!(matches!(
            set_check(&c, "h1", "2026-12-05", true, "2026-12-04", 6),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            set_check(&c, "h1", "2026-02-30", true, "2026-12-04", 6),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            set_check(&c, "h1", "2026-12-04", true, "today", 6),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            set_check(&c, "nope", "2026-12-04", true, "2026-12-04", 6),
            Err(GtdError::NotFound)
        ));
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
        assert!(matches!(
            set_check(&c, "h1", "2026-12-04", true, "2026-12-04", 8),
            Err(GtdError::NotFound)
        ));

        let listed = trash_mod::list(&c, &trash_mod::TrashQuery::default()).unwrap();
        assert_eq!(
            (listed[0].kind, listed[0].restores_to),
            (trash_mod::TrashKind::Habit, "Habits")
        );

        trash_mod::restore(&c, trash_mod::TrashKind::Habit, "h1", 9).unwrap();
        let h = get(&c, "h1").unwrap();
        assert_eq!((h.checks.len(), h.steps.len()), (1, 2));

        trash(&c, "h1", 10).unwrap();
        trash_mod::delete_now(&c, trash_mod::TrashKind::Habit, "h1").unwrap();
        for table in ["habit", "habit_step", "habit_check"] {
            let n: i64 = c
                .query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0))
                .unwrap();
            assert_eq!(n, 0, "{table}");
        }
    }

    #[test]
    fn expired_trashed_habits_are_purged_after_14_days() {
        let mut c = db();
        create(&c, "h1", &ids(2), &new_habit("A"), 5).unwrap();
        trash(&c, "h1", 1_000).unwrap();
        assert_eq!(
            trash_mod::purge_expired(&mut c, 1_000 + trash_mod::RETENTION_MS - 1).unwrap(),
            0
        );
        assert_eq!(
            trash_mod::purge_expired(&mut c, 1_000 + trash_mod::RETENTION_MS).unwrap(),
            1
        );
    }
}
