pub mod migrations;
pub mod sessions;
pub mod tasks;

use std::{
    path::Path,
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};

use rusqlite::Connection;

use crate::error::AppError;

/// The single SQLite connection, shared behind a mutex. Queries here are tiny,
/// so one connection in WAL mode is plenty for a personal app.
pub struct Db(Mutex<Connection>);

impl Db {
    pub fn open(path: &Path) -> Result<Self, AppError> {
        Self::init(Connection::open(path)?)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, AppError> {
        Self::init(Connection::open_in_memory()?)
    }

    fn init(mut conn: Connection) -> Result<Self, AppError> {
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;
             PRAGMA synchronous = NORMAL;
             PRAGMA busy_timeout = 5000;",
        )?;
        migrations::run(&mut conn)?;
        Ok(Self(Mutex::new(conn)))
    }

    pub fn with<T>(
        &self,
        f: impl FnOnce(&mut Connection) -> Result<T, AppError>,
    ) -> Result<T, AppError> {
        let mut guard = self.0.lock().map_err(|_| AppError::Internal)?;
        f(&mut guard)
    }
}

/// Current time as Unix milliseconds (UTC).
pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Time-ordered UUID (v7), generated on the client so records can sync later.
pub fn new_id() -> String {
    uuid::Uuid::now_v7().to_string()
}
