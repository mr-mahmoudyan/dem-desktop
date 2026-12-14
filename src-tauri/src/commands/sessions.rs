use std::sync::Arc;
use tauri::State;

use crate::db::{
    Db, now_ms,
    sessions::{self, NewSession, PomodoroState, Session, SessionOutcome},
};
use crate::error::AppError;

#[tauri::command]
pub async fn pomodoro_state(db: State<'_, Arc<Db>>) -> Result<PomodoroState, AppError> {
    db.with(|c| sessions::state(c, now_ms()))
}

#[tauri::command]
pub async fn session_start(db: State<'_, Arc<Db>>, input: NewSession) -> Result<Session, AppError> {
    db.with(|c| sessions::start(c, input, now_ms()))
}

#[tauri::command]
pub async fn session_pause(db: State<'_, Arc<Db>>, id: String) -> Result<Session, AppError> {
    db.with(|c| sessions::pause(c, &id, now_ms()))
}

#[tauri::command]
pub async fn session_resume(db: State<'_, Arc<Db>>, id: String) -> Result<Session, AppError> {
    db.with(|c| sessions::resume(c, &id, now_ms()))
}

#[tauri::command]
pub async fn session_finish(
    db: State<'_, Arc<Db>>,
    id: String,
    outcome: SessionOutcome,
) -> Result<Session, AppError> {
    db.with(|c| sessions::finish(c, &id, outcome, now_ms()))
}

#[tauri::command]
pub async fn session_extend(
    db: State<'_, Arc<Db>>,
    id: String,
    extra_seconds: i64,
) -> Result<Session, AppError> {
    db.with(|c| sessions::extend(c, &id, extra_seconds, now_ms()))
}
