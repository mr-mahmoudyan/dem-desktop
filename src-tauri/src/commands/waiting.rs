use std::sync::Arc;

use tauri::State;

use crate::db::gtd::waiting::{self, FollowUp, NewWaiting, WaitingEdit, WaitingQuery, WaitingRow};
use crate::db::gtd::GtdError;
use crate::db::{new_id, now_ms, Db};

#[tauri::command]
pub fn waiting_list(
    db: State<'_, Arc<Db>>,
    query: Option<WaitingQuery>,
    today: String,
) -> Result<Vec<WaitingRow>, GtdError> {
    db.with_error(|c| waiting::list(c, &query.unwrap_or_default(), &today))
}

#[tauri::command]
pub fn waiting_due_count(db: State<'_, Arc<Db>>, today: String) -> Result<i64, GtdError> {
    db.with_error(|c| waiting::follow_up_due_count(c, &today))
}

#[tauri::command]
pub fn waiting_create(
    db: State<'_, Arc<Db>>,
    input: NewWaiting,
    today: String,
) -> Result<WaitingRow, GtdError> {
    db.with_error(|c| {
        let task_id = new_id();
        waiting::create(c, &task_id, &input, now_ms())?;
        waiting::get_row(c, &task_id, &today)
    })
}

#[tauri::command]
pub fn waiting_update(
    db: State<'_, Arc<Db>>,
    task_id: String,
    edit: WaitingEdit,
    today: String,
) -> Result<WaitingRow, GtdError> {
    db.with_error(|c| waiting::update(c, &task_id, &edit, &today, now_ms()))
}

#[tauri::command]
pub fn waiting_received(
    db: State<'_, Arc<Db>>,
    task_id: String,
    today: String,
) -> Result<WaitingRow, GtdError> {
    db.with_error(|c| waiting::mark_received(c, &task_id, &today, now_ms()))
}

#[tauri::command]
pub fn waiting_reopen(
    db: State<'_, Arc<Db>>,
    task_id: String,
    today: String,
) -> Result<WaitingRow, GtdError> {
    db.with_error(|c| waiting::reopen(c, &task_id, &today, now_ms()))
}

#[tauri::command]
pub fn waiting_snooze(
    db: State<'_, Arc<Db>>,
    task_id: String,
    days: i64,
    today: String,
) -> Result<WaitingRow, GtdError> {
    db.with_error(|c| waiting::snooze(c, &task_id, days, &today, now_ms()))
}

#[tauri::command]
pub fn follow_up_list(db: State<'_, Arc<Db>>, task_id: String) -> Result<Vec<FollowUp>, GtdError> {
    db.with_error(|c| waiting::follow_ups(c, &task_id))
}

#[tauri::command]
pub fn follow_up_log(
    db: State<'_, Arc<Db>>,
    task_id: String,
    note: String,
    happened_on: String,
) -> Result<FollowUp, GtdError> {
    db.with_error(|c| waiting::log_follow_up(c, &new_id(), &task_id, &note, &happened_on, now_ms()))
}

#[tauri::command]
pub fn follow_up_delete(db: State<'_, Arc<Db>>, id: String) -> Result<(), GtdError> {
    db.with_error(|c| waiting::delete_follow_up(c, &id))
}
