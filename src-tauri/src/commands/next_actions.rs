use std::sync::Arc;
use tauri::State;

use crate::db::gtd::GtdError;
use crate::db::gtd::next_actions::{self, Quadrant, Subtask, TaskEdit, TaskQuery, TaskRow};
use crate::db::{Db, new_id, now_ms};

#[tauri::command]
pub fn next_list(
    db: State<'_, Arc<Db>>,
    query: Option<TaskQuery>,
) -> Result<Vec<TaskRow>, GtdError> {
    db.with_error(|c| next_actions::list_next(c, &query.unwrap_or_default()))
}

#[tauri::command]
pub fn next_done_list(
    db: State<'_, Arc<Db>>,
    query: Option<TaskQuery>,
) -> Result<Vec<TaskRow>, GtdError> {
    db.with_error(|c| next_actions::list_done(c, &query.unwrap_or_default()))
}

#[tauri::command]
pub fn next_count(db: State<'_, Arc<Db>>) -> Result<i64, GtdError> {
    db.with_error(|c| next_actions::count_next(c))
}

#[tauri::command]
pub fn next_finish(db: State<'_, Arc<Db>>, id: String) -> Result<TaskRow, GtdError> {
    db.with_error(|c| next_actions::finish(c, &id, now_ms()))
}

#[tauri::command]
pub fn next_reopen(db: State<'_, Arc<Db>>, id: String) -> Result<TaskRow, GtdError> {
    db.with_error(|c| next_actions::reopen(c, &id, now_ms()))
}

#[tauri::command]
pub fn next_set_quadrant(
    db: State<'_, Arc<Db>>,
    id: String,
    quadrant: Quadrant,
) -> Result<TaskRow, GtdError> {
    db.with_error(|c| next_actions::set_quadrant(c, &id, quadrant, now_ms()))
}

#[tauri::command]
pub fn next_update(
    db: State<'_, Arc<Db>>,
    id: String,
    edit: TaskEdit,
) -> Result<TaskRow, GtdError> {
    db.with_error(|c| next_actions::update_details(c, &id, &edit, now_ms()))
}

#[tauri::command]
pub fn next_back_to_inbox(db: State<'_, Arc<Db>>, id: String) -> Result<(), GtdError> {
    db.with_error(|c| next_actions::back_to_inbox(c, &id, &new_id(), now_ms()))
}

#[tauri::command]
pub fn someday_list(
    db: State<'_, Arc<Db>>,
    query: Option<TaskQuery>,
) -> Result<Vec<TaskRow>, GtdError> {
    db.with_error(|c| next_actions::list_someday(c, &query.unwrap_or_default()))
}

#[tauri::command]
pub fn next_move_to_next(db: State<'_, Arc<Db>>, id: String) -> Result<TaskRow, GtdError> {
    db.with_error(|c| next_actions::move_to_next(c, &id, now_ms()))
}

#[tauri::command]
pub fn subtask_list(db: State<'_, Arc<Db>>, task_id: String) -> Result<Vec<Subtask>, GtdError> {
    db.with_error(|c| next_actions::subtasks(c, &task_id))
}

#[tauri::command]
pub fn subtask_add(
    db: State<'_, Arc<Db>>,
    task_id: String,
    title: String,
) -> Result<Subtask, GtdError> {
    db.with_error(|c| next_actions::subtask_add(c, &new_id(), &task_id, &title, now_ms()))
}

#[tauri::command]
pub fn subtask_set_done(db: State<'_, Arc<Db>>, id: String, done: bool) -> Result<(), GtdError> {
    db.with_error(|c| next_actions::subtask_set_done(c, &id, done, now_ms()))
}

#[tauri::command]
pub fn subtask_rename(db: State<'_, Arc<Db>>, id: String, title: String) -> Result<(), GtdError> {
    db.with_error(|c| next_actions::subtask_rename(c, &id, &title, now_ms()))
}

#[tauri::command]
pub fn subtask_delete(db: State<'_, Arc<Db>>, id: String) -> Result<(), GtdError> {
    db.with_error(|c| next_actions::subtask_delete(c, &id))
}
