use rusqlite::{
    Connection, OptionalExtension, Row, ToSql, Transaction, params,
    types::{FromSql, FromSqlError, FromSqlResult, ToSqlOutput, ValueRef},
};
use serde::{Deserialize, Serialize};

use super::{new_id, now_ms, projects};
use crate::error::AppError;

const MAX_TITLE_CHARS: usize = 500;
const COLUMNS: &str = "id, title, notes, status, project_id, due_date, \
                       important, urgent, completed_at, created_at, updated_at";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TaskStatus {
    Next,
    Waiting,
    Someday,
    Done,
}

impl TaskStatus {
    fn as_str(self) -> &'static str {
        match self {
            TaskStatus::Next => "next",
            TaskStatus::Waiting => "waiting",
            TaskStatus::Someday => "someday",
            TaskStatus::Done => "done",
        }
    }
}

impl ToSql for TaskStatus {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        Ok(self.as_str().into())
    }
}

impl FromSql for TaskStatus {
    fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
        match value.as_str()? {
            "next" => Ok(TaskStatus::Next),
            "waiting" => Ok(TaskStatus::Waiting),
            "someday" => Ok(TaskStatus::Someday),
            "done" => Ok(TaskStatus::Done),
            other => Err(FromSqlError::Other(
                format!("unknown task status: {other}").into(),
            )),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    pub notes: String,
    pub status: TaskStatus,
    pub project_id: Option<String>,
    pub due_date: Option<String>,
    pub important: bool,
    pub urgent: bool,
    pub completed_at: Option<i64>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewTask {
    pub title: String,
    #[serde(default)]
    pub notes: String,
    pub status: Option<TaskStatus>,
    pub project_id: Option<String>,
    pub due_date: Option<String>,
    #[serde(default)]
    pub important: bool,
    #[serde(default)]
    pub urgent: bool,
}

fn from_row(row: &Row<'_>) -> rusqlite::Result<Task> {
    Ok(Task {
        id: row.get(0)?,
        title: row.get(1)?,
        notes: row.get(2)?,
        status: row.get(3)?,
        project_id: row.get(4)?,
        due_date: row.get(5)?,
        important: row.get(6)?,
        urgent: row.get(7)?,
        completed_at: row.get(8)?,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
    })
}

/// Dates are plain local calendar dates ("YYYY-MM-DD"), not instants.
fn validate_date(value: &str) -> Result<(), AppError> {
    let invalid = || AppError::Invalid("dueDate must be a date like 2026-12-31".into());
    let b = value.as_bytes();
    if b.len() != 10 || b[4] != b'-' || b[7] != b'-' {
        return Err(invalid());
    }
    let digits_ok = b
        .iter()
        .enumerate()
        .all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit());
    let month: u32 = value[5..7].parse().map_err(|_| invalid())?;
    let day: u32 = value[8..10].parse().map_err(|_| invalid())?;
    if digits_ok && (1..=12).contains(&month) && (1..=31).contains(&day) {
        Ok(())
    } else {
        Err(invalid())
    }
}

pub fn get(conn: &Connection, id: &str) -> Result<Task, AppError> {
    conn.query_row(
        &format!("SELECT {COLUMNS} FROM task WHERE id = ?1 AND deleted_at IS NULL"),
        [id],
        from_row,
    )
    .optional()?
    .ok_or(AppError::NotFound)
}

pub fn create(conn: &Connection, input: NewTask) -> Result<Task, AppError> {
    insert(conn, input, new_id(), now_ms())
}

pub fn insert_in_tx(tx: &Transaction<'_>, input: NewTask, id: String, now: i64) -> Result<Task, AppError> {
    insert(tx, input, id, now)
}

fn insert(conn: &Connection, input: NewTask, id: String, now: i64) -> Result<Task, AppError> {
    let title = input.title.trim();
    if title.is_empty() {
        return Err(AppError::Invalid("title is required".into()));
    }
    if title.chars().count() > MAX_TITLE_CHARS {
        return Err(AppError::Invalid("title is too long".into()));
    }
    if let Some(date) = &input.due_date {
        validate_date(date)?;
    }
    if let Some(project_id) = &input.project_id {
        projects::get(conn, project_id)?; // NotFound if the project does not exist
    }

    conn.execute(
        "INSERT INTO task (id, title, notes, status, project_id, due_date,
                           important, urgent, completed_at, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)",
        params![
            id,
            title,
            input.notes,
            input.status.unwrap_or(TaskStatus::Next),
            input.project_id,
            input.due_date,
            input.important,
            input.urgent,
            (input.status == Some(TaskStatus::Done)).then_some(now),
            now,
        ],
    )?;
    get(conn, &id)
}

pub fn list(conn: &Connection, status: Option<TaskStatus>) -> Result<Vec<Task>, AppError> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {COLUMNS} FROM task
         WHERE deleted_at IS NULL AND (?1 IS NULL OR status = ?1)
         ORDER BY created_at DESC, id DESC"
    ))?;
    let rows = stmt.query_map([status], from_row)?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

/// Open tasks of a project (everything not done), oldest first so they keep
/// the order they were added in.
pub fn list_for_project(conn: &Connection, project_id: &str) -> Result<Vec<Task>, AppError> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {COLUMNS} FROM task
         WHERE deleted_at IS NULL AND project_id = ?1 AND status != 'done'
         ORDER BY created_at ASC, id ASC"
    ))?;
    let rows = stmt.query_map([project_id], from_row)?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

pub fn set_status(conn: &Connection, id: &str, status: TaskStatus) -> Result<Task, AppError> {
    let changed = conn.execute(
        "UPDATE task
         SET status = ?1,
             completed_at = CASE WHEN ?1 = 'done' THEN COALESCE(completed_at, ?2) ELSE NULL END,
             updated_at = ?2
         WHERE id = ?3 AND deleted_at IS NULL",
        params![status, now_ms(), id],
    )?;
    if changed == 0 {
        return Err(AppError::NotFound);
    }
    get(conn, id)
}

/// Soft delete: the row moves to Trash and can be restored.
pub fn delete(conn: &Connection, id: &str) -> Result<(), AppError> {
    let now = now_ms();
    let changed = conn.execute(
        "UPDATE task SET deleted_at = ?1, updated_at = ?1
         WHERE id = ?2 AND deleted_at IS NULL",
        params![now, id],
    )?;
    if changed == 0 {
        return Err(AppError::NotFound);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    fn new_task(title: &str) -> NewTask {
        NewTask {
            title: title.into(),
            notes: String::new(),
            status: None,
            project_id: None,
            due_date: None,
            important: false,
            urgent: false,
        }
    }

    #[test]
    fn creates_and_lists_newest_first() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let a = create(c, new_task("  Write README  "))?;
            let b = create(c, new_task("Ship shell"))?;
            assert_eq!(a.title, "Write README"); // trimmed
            assert_eq!(a.status, TaskStatus::Next);

            let all = list(c, None)?;
            assert_eq!(all.len(), 2);
            assert_eq!(all[0].id, b.id);
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn rejects_bad_input() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            assert!(matches!(
                create(c, new_task("   ")),
                Err(AppError::Invalid(_))
            ));

            let mut bad_date = new_task("x");
            bad_date.due_date = Some("2026-13-40".into());
            assert!(matches!(create(c, bad_date), Err(AppError::Invalid(_))));

            let mut good_date = new_task("x");
            good_date.due_date = Some("2026-12-31".into());
            assert!(create(c, good_date).is_ok());
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn completing_sets_and_clears_completed_at() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let t = create(c, new_task("Finish step 4"))?;
            let done = set_status(c, &t.id, TaskStatus::Done)?;
            assert!(done.completed_at.is_some());

            let again = set_status(c, &t.id, TaskStatus::Done)?;
            assert_eq!(again.completed_at, done.completed_at); // not reset

            let reopened = set_status(c, &t.id, TaskStatus::Next)?;
            assert_eq!(reopened.completed_at, None);

            assert_eq!(list(c, Some(TaskStatus::Done))?.len(), 0);
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn delete_hides_the_task_and_missing_ids_error() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let t = create(c, new_task("Temporary"))?;
            delete(c, &t.id)?;
            assert!(list(c, None)?.is_empty());
            assert!(matches!(get(c, &t.id), Err(AppError::NotFound)));
            assert!(matches!(delete(c, &t.id), Err(AppError::NotFound)));
            assert!(matches!(
                set_status(c, "nope", TaskStatus::Done),
                Err(AppError::NotFound)
            ));
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn project_tasks_are_listed_oldest_first_without_done_ones() {
        use crate::db::projects::{self, NewProject};
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let p = projects::create(
                c,
                NewProject {
                    title: "DEM".into(),
                },
            )?;
            let mut first = new_task("First");
            first.project_id = Some(p.id.clone());
            let mut second = new_task("Second");
            second.project_id = Some(p.id.clone());
            let mut done = new_task("Finished");
            done.project_id = Some(p.id.clone());

            let a = create(c, first)?;
            let b = create(c, second)?;
            let d = create(c, done)?;
            create(c, new_task("Not in the project"))?;
            set_status(c, &d.id, TaskStatus::Done)?;

            let listed = list_for_project(c, &p.id)?;
            assert_eq!(
                listed.iter().map(|t| &t.id).collect::<Vec<_>>(),
                vec![&a.id, &b.id]
            );

            // A task cannot point at a project that does not exist.
            let mut orphan = new_task("Orphan");
            orphan.project_id = Some("missing".into());
            assert!(matches!(create(c, orphan), Err(AppError::NotFound)));
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn status_filter_works() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let mut waiting = new_task("Reply from Sam");
            waiting.status = Some(TaskStatus::Waiting);
            create(c, waiting)?;
            create(c, new_task("Do it"))?;

            assert_eq!(list(c, Some(TaskStatus::Waiting))?.len(), 1);
            assert_eq!(list(c, Some(TaskStatus::Next))?.len(), 1);
            assert_eq!(list(c, None)?.len(), 2);
            Ok(())
        })
        .unwrap();
    }
}

#[cfg(test)]
mod json_shape {
    use super::*;
    use crate::db::Db;

    #[test]
    fn matches_the_typescript_contract() {
        let input: NewTask =
            serde_json::from_str(r#"{"title":"x","dueDate":"2026-12-31","important":true}"#)
                .unwrap();
        assert_eq!(input.due_date.as_deref(), Some("2026-12-31"));
        assert!(input.important && !input.urgent);

        let db = Db::open_in_memory().unwrap();
        let task = db.with(|c| create(c, input)).unwrap();
        let v = serde_json::to_value(&task).unwrap();
        for key in [
            "id",
            "title",
            "notes",
            "status",
            "projectId",
            "dueDate",
            "important",
            "urgent",
            "completedAt",
            "createdAt",
            "updatedAt",
        ] {
            assert!(v.get(key).is_some(), "missing {key}");
        }
        assert_eq!(v["status"], "next");
        assert_eq!(
            serde_json::from_str::<Option<TaskStatus>>("\"done\"").unwrap(),
            Some(TaskStatus::Done)
        );
    }
}
