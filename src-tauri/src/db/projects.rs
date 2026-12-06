use rusqlite::{Connection, OptionalExtension, Row, Transaction, params};
use serde::{Deserialize, Serialize};

use super::{new_id, now_ms};
use crate::error::AppError;

const MAX_TITLE_CHARS: usize = 200;
const COLUMNS: &str = "id, title, created_at";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub title: String,
    pub created_at: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewProject {
    pub title: String,
}

fn from_row(row: &Row<'_>) -> rusqlite::Result<Project> {
    Ok(Project {
        id: row.get(0)?,
        title: row.get(1)?,
        created_at: row.get(2)?,
    })
}

pub fn get(conn: &Connection, id: &str) -> Result<Project, AppError> {
    conn.query_row(
        &format!("SELECT {COLUMNS} FROM project WHERE id = ?1 AND deleted_at IS NULL"),
        [id],
        from_row,
    )
    .optional()?
    .ok_or(AppError::NotFound)
}

pub fn create(conn: &Connection, input: NewProject) -> Result<Project, AppError> {
    insert(conn, &input.title, new_id(), now_ms())
}

pub fn insert_in_tx(tx: &Transaction<'_>, title: &str, id: String, now: i64) -> Result<Project, AppError> {
    insert(tx, title, id, now)
}

fn insert(conn: &Connection, title: &str, id: String, now: i64) -> Result<Project, AppError> {
    let title = title.trim();
    if title.is_empty() {
        return Err(AppError::Invalid("title is required".into()));
    }
    if title.chars().count() > MAX_TITLE_CHARS {
        return Err(AppError::Invalid("title is too long".into()));
    }

    conn.execute(
        "INSERT INTO project (id, title, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)",
        params![id, title, now],
    )?;
    get(conn, &id)
}

/// Active projects, newest first.
pub fn list(conn: &Connection) -> Result<Vec<Project>, AppError> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {COLUMNS} FROM project
         WHERE deleted_at IS NULL AND status = 'active'
         ORDER BY created_at DESC, id DESC"
    ))?;
    let rows = stmt.query_map([], from_row)?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    #[test]
    fn creates_trims_and_lists_newest_first() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            let a = create(
                c,
                NewProject {
                    title: "  DEM app  ".into(),
                },
            )?;
            let b = create(
                c,
                NewProject {
                    title: "Reyun site".into(),
                },
            )?;
            assert_eq!(a.title, "DEM app");

            let all = list(c)?;
            assert_eq!(all.len(), 2);
            assert_eq!(all[0].id, b.id);
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn rejects_empty_titles_and_unknown_ids() {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            assert!(matches!(
                create(
                    c,
                    NewProject {
                        title: "   ".into()
                    }
                ),
                Err(AppError::Invalid(_))
            ));
            assert!(matches!(get(c, "nope"), Err(AppError::NotFound)));
            Ok(())
        })
        .unwrap();
    }
}
