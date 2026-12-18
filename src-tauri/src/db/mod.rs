pub mod gtd;
pub mod inbox;
pub mod migrations;
pub mod projects;
pub mod sessions;
pub mod settings;
pub mod stats;
pub mod tasks;

use std::{
    path::Path,
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};

use rusqlite::Connection;

use crate::error::AppError;
use crate::session_guard::RunningSession;
use crate::session_watch::SessionStore;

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

    pub fn with_error<T, E>(&self, f: impl FnOnce(&mut Connection) -> Result<T, E>) -> Result<T, E>
    where
        E: From<rusqlite::Error>,
    {
        let mut guard = self
            .0
            .lock()
            .map_err(|_| E::from(rusqlite::Error::InvalidQuery))?;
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

impl SessionStore for Db {
    fn running(&self) -> Option<RunningSession> {
        let now = now_ms();
        self.with(|conn| {
            let session = sessions::active(conn, now)?;
            Ok(session
                .filter(|session| session.paused_remaining_ms.is_none())
                .map(|session| RunningSession {
                    id: session.id,
                    end_at: session.ends_at,
                }))
        })
        .unwrap_or(None)
    }

    fn freeze(&self, id: &str, remaining_ms: i64, _now: i64) {
        let _ = self.with(|conn| {
            conn.execute(
                "UPDATE focus_session
                 SET paused_remaining_ms = ?1
                 WHERE id = ?2 AND ended_at IS NULL",
                rusqlite::params![remaining_ms, id],
            )?;
            Ok(())
        });
    }

    fn heartbeat(&self) -> Option<i64> {
        self.with(|conn| {
            let value = conn
                .query_row(
                    "SELECT value FROM setting WHERE key = 'app.heartbeat'",
                    [],
                    |row| row.get::<_, String>(0),
                )
                .ok();
            Ok(value.and_then(|value| value.parse::<i64>().ok()))
        })
        .unwrap_or(None)
    }

    fn notify_prefs(&self) -> settings::NotifyPrefs {
        self.with(|conn| Ok(settings::notify_prefs(conn)))
            .unwrap_or(settings::NotifyPrefs {
                desktop: true,
                sound: true,
            })
    }

    fn native_labels(&self) -> settings::NativeLabels {
        self.with(|conn| settings::native_labels(conn))
            .unwrap_or_else(|error| {
                eprintln!("[dem] could not read native labels: {error}");
                settings::NativeLabels::english()
            })
    }

    fn touch_heartbeat(&self, now: i64) {
        let _ = self.with(|conn| {
            conn.execute(
                "INSERT INTO setting(key, value) VALUES('app.heartbeat', ?1)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                rusqlite::params![now.to_string()],
            )?;
            Ok(())
        });
    }
}
