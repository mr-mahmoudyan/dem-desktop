use std::sync::Arc;
use tauri::State;

use crate::db::gtd::GtdError;
use crate::db::gtd::projects::{
    self as page, ProjectDetail, ProjectEdit, ProjectRow, ProjectStatus, ProjectTask,
};
use crate::db::{
    Db, new_id, now_ms,
    projects::{self, NewProject, Project},
};
use crate::error::AppError;

#[tauri::command]
pub async fn project_create(
    db: State<'_, Arc<Db>>,
    input: NewProject,
) -> Result<Project, AppError> {
    db.with(|c| projects::create(c, input))
}

#[tauri::command]
pub async fn project_list(db: State<'_, Arc<Db>>) -> Result<Vec<Project>, AppError> {
    db.with(|c| projects::list(c))
}

// ---- Projects page

#[tauri::command]
pub fn project_rows(
    db: State<'_, Arc<Db>>,
    status: ProjectStatus,
) -> Result<Vec<ProjectRow>, GtdError> {
    db.with_error(|c| page::list(c, status))
}

#[tauri::command]
pub fn project_detail(
    db: State<'_, Arc<Db>>,
    id: String,
    since_week: i64,
) -> Result<ProjectDetail, GtdError> {
    db.with_error(|c| page::detail(c, &id, since_week))
}

#[tauri::command]
pub fn project_add(db: State<'_, Arc<Db>>, title: String) -> Result<ProjectRow, GtdError> {
    db.with_error(|c| page::create(c, &new_id(), &title, now_ms()))
}

#[tauri::command]
pub fn project_update(
    db: State<'_, Arc<Db>>,
    id: String,
    edit: ProjectEdit,
) -> Result<(), GtdError> {
    db.with_error(|c| page::update(c, &id, &edit, now_ms()))
}

#[tauri::command]
pub fn project_set_status(
    db: State<'_, Arc<Db>>,
    id: String,
    status: ProjectStatus,
) -> Result<(), GtdError> {
    db.with_error(|c| page::set_status(c, &id, status, now_ms()))
}

#[tauri::command]
pub fn project_trash(db: State<'_, Arc<Db>>, id: String) -> Result<(), GtdError> {
    db.with_error(|c| page::trash(c, &id, now_ms()))
}

#[tauri::command]
pub fn project_task_add(
    db: State<'_, Arc<Db>>,
    project_id: String,
    title: String,
) -> Result<ProjectTask, GtdError> {
    db.with_error(|c| page::add_task(c, &project_id, &new_id(), &title, now_ms()))
}
