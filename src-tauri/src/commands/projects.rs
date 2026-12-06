use tauri::State;
use std::sync::Arc;

use crate::db::{
    Db,
    projects::{self, NewProject, Project},
};
use crate::error::AppError;

#[tauri::command]
pub async fn project_create(db: State<'_, Arc<Db>>, input: NewProject) -> Result<Project, AppError> {
    db.with(|c| projects::create(c, input))
}

#[tauri::command]
pub async fn project_list(db: State<'_, Arc<Db>>) -> Result<Vec<Project>, AppError> {
    db.with(|c| projects::list(c))
}
