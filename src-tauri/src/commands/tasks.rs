use tauri::State;
use std::sync::Arc;

use crate::db::{
    Db,
    tasks::{self, NewTask, Task, TaskStatus},
};
use crate::error::AppError;

#[tauri::command]
pub async fn task_create(db: State<'_, Arc<Db>>, input: NewTask) -> Result<Task, AppError> {
    db.with(|c| tasks::create(c, input))
}

#[tauri::command]
pub async fn task_list(
    db: State<'_, Arc<Db>>,
    status: Option<TaskStatus>,
) -> Result<Vec<Task>, AppError> {
    db.with(|c| tasks::list(c, status))
}

#[tauri::command]
pub async fn task_list_for_project(
    db: State<'_, Arc<Db>>,
    project_id: String,
) -> Result<Vec<Task>, AppError> {
    db.with(|c| tasks::list_for_project(c, &project_id))
}

#[tauri::command]
pub async fn task_set_status(
    db: State<'_, Arc<Db>>,
    id: String,
    status: TaskStatus,
) -> Result<Task, AppError> {
    db.with(|c| tasks::set_status(c, &id, status))
}

#[tauri::command]
pub async fn task_delete(db: State<'_, Arc<Db>>, id: String) -> Result<(), AppError> {
    db.with(|c| tasks::delete(c, &id))
}
