//! GTD organize layer: Next actions, Waiting for, Reference, Trash.
//! Pure repositories: no Tauri imports. `now` (Unix ms UTC) and ids are parameters.

pub mod clarify;
pub mod dates;
pub mod habits;
pub mod next_actions;
pub mod notes;
pub mod projects;
pub mod quick;
pub mod trash;
pub mod waiting;

use std::fmt;

#[derive(Debug)]
pub enum GtdError {
    NotFound,
    Invalid(&'static str),
    Db(rusqlite::Error),
    Io(std::io::Error),
}

impl From<rusqlite::Error> for GtdError {
    fn from(e: rusqlite::Error) -> Self {
        GtdError::Db(e)
    }
}
impl From<std::io::Error> for GtdError {
    fn from(e: std::io::Error) -> Self {
        GtdError::Io(e)
    }
}
impl fmt::Display for GtdError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            GtdError::NotFound => f.write_str("NotFound"),
            GtdError::Invalid(message) => write!(f, "Invalid({message:?})"),
            GtdError::Db(error) => write!(f, "Db({error:?})"),
            GtdError::Io(error) => write!(f, "Io({error:?})"),
        }
    }
}

impl GtdError {
    /// Sanitized text for the UI. Never leaks paths or SQL.
    pub fn ui_message(&self) -> &'static str {
        match self {
            GtdError::NotFound => "Item not found",
            GtdError::Invalid(m) => m,
            GtdError::Db(_) => "Could not save. Try again",
            GtdError::Io(_) => "Could not read or copy the file",
        }
    }
}

/// Errors cross into the webview as plain strings; details are logged here, never sent.
impl serde::Serialize for GtdError {
    fn serialize<S: serde::Serializer>(
        &self,
        serializer: S,
    ) -> std::result::Result<S::Ok, S::Error> {
        if matches!(self, GtdError::Db(_) | GtdError::Io(_)) {
            eprintln!("[dem] {self}");
        }
        serializer.serialize_str(self.ui_message())
    }
}

pub type Result<T> = std::result::Result<T, GtdError>;

pub const MAX_TITLE_CHARS: usize = 1000;
pub const MAX_NOTES_CHARS: usize = 20_000;

pub(crate) fn check_len(s: &str, max: usize, msg: &'static str) -> Result<()> {
    if s.chars().count() > max {
        Err(GtdError::Invalid(msg))
    } else {
        Ok(())
    }
}

/// `%term%` for LIKE ... ESCAPE '\', with wildcards in the term taken literally.
pub(crate) fn like(s: &str) -> String {
    format!(
        "%{}%",
        s.trim()
            .replace('\\', "\\\\")
            .replace('%', "\\%")
            .replace('_', "\\_")
    )
}

pub(crate) fn project_exists(conn: &rusqlite::Connection, id: &str) -> Result<()> {
    let n: i64 = conn.query_row(
        "SELECT COUNT(*) FROM project WHERE id = ?1 AND deleted_at IS NULL",
        [id],
        |r| r.get(0),
    )?;
    if n == 0 {
        Err(GtdError::Invalid("That project no longer exists"))
    } else {
        Ok(())
    }
}

#[cfg(test)]
pub(crate) mod testutil {
    use rusqlite::{Connection, params};

    /// Fresh in-memory DB with every migration applied and foreign keys on.
    pub fn db() -> Connection {
        let mut c = Connection::open_in_memory().unwrap();
        c.execute_batch("PRAGMA foreign_keys = ON").unwrap();
        crate::db::migrations::run(&mut c).unwrap(); // your runner
        c
    }

    pub fn project(c: &Connection, id: &str, title: &str) {
        c.execute(
            "INSERT INTO project (id, title, created_at, updated_at) VALUES (?1, ?2, 1, 1)",
            params![id, title],
        )
        .unwrap();
    }

    pub fn task(c: &Connection, id: &str, title: &str, status: &str, created: i64) {
        c.execute(
            "INSERT INTO task (id, title, status, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)",
            params![id, title, status, created],
        ).unwrap();
    }

    pub fn focus(c: &Connection, id: &str, task: &str, focused_ms: i64, ended: bool) {
        c.execute(
            "INSERT INTO focus_session (id, task_id, kind, planned_seconds, started_at, ended_at, outcome, focused_ms)
             VALUES (?1, ?2, 'focus', 1500, 1, ?3, ?4, ?5)",
            params![id, task, if ended { Some(2i64) } else { None }, if ended { Some("completed") } else { None }, focused_ms],
        ).unwrap();
    }
}
