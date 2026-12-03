use tauri::State;

use crate::db::{
    now_ms,
    sessions::{self, NewSession, PomodoroState, Session, SessionOutcome},
    Db,
};
use crate::error::AppError;

#[tauri::command]
pub async fn pomodoro_state(db: State<'_, Db>) -> Result<PomodoroState, AppError> {
    db.with(|c| sessions::state(c, now_ms()))
}

#[tauri::command]
pub async fn session_start(db: State<'_, Db>, input: NewSession) -> Result<Session, AppError> {
    db.with(|c| sessions::start(c, input, now_ms()))
}

#[tauri::command]
pub async fn session_pause(db: State<'_, Db>, id: String) -> Result<Session, AppError> {
    db.with(|c| sessions::pause(c, &id, now_ms()))
}

#[tauri::command]
pub async fn session_resume(db: State<'_, Db>, id: String) -> Result<Session, AppError> {
    db.with(|c| sessions::resume(c, &id, now_ms()))
}

#[tauri::command]
pub async fn session_finish(
    db: State<'_, Db>,
    id: String,
    outcome: SessionOutcome,
) -> Result<Session, AppError> {
    db.with(|c| sessions::finish(c, &id, outcome, now_ms()))
}