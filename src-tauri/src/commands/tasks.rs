use tauri::State;

use crate::db::{
    Db,
    tasks::{self, NewTask, Task, TaskStatus},
};
use crate::error::AppError;

#[tauri::command]
pub async fn task_create(db: State<'_, Db>, input: NewTask) -> Result<Task, AppError> {
    db.with(|c| tasks::create(c, input))
}

#[tauri::command]
pub async fn task_list(
    db: State<'_, Db>,
    status: Option<TaskStatus>,
) -> Result<Vec<Task>, AppError> {
    db.with(|c| tasks::list(c, status))
}

#[tauri::command]
pub async fn task_set_status(
    db: State<'_, Db>,
    id: String,
    status: TaskStatus,
) -> Result<Task, AppError> {
    db.with(|c| tasks::set_status(c, &id, status))
}

#[tauri::command]
pub async fn task_delete(db: State<'_, Db>, id: String) -> Result<(), AppError> {
    db.with(|c| tasks::delete(c, &id))
}
