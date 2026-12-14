use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};

use crate::db::gtd::GtdError;
use crate::db::gtd::clarify::{self, ClarifyRequest};
use crate::db::inbox::{self, InboxItem, ListQuery};
use crate::db::{Db, new_id, now_ms};

#[tauri::command]
pub fn inbox_list(
    db: State<'_, Arc<Db>>,
    query: Option<ListQuery>,
) -> Result<Vec<InboxItem>, GtdError> {
    db.with_error(|c| inbox::list(c, &query.unwrap_or_default()))
}

#[tauri::command]
pub fn inbox_count(db: State<'_, Arc<Db>>) -> Result<i64, GtdError> {
    db.with_error(|c| inbox::count_open(c))
}

#[tauri::command]
pub fn inbox_capture_text(db: State<'_, Arc<Db>>, text: String) -> Result<InboxItem, GtdError> {
    db.with_error(|c| inbox::create_text(c, &new_id(), &text, now_ms()))
}

#[tauri::command]
pub fn inbox_capture_file(
    app: AppHandle,
    db: State<'_, Arc<Db>>,
    source_path: String,
) -> Result<InboxItem, GtdError> {
    let dir: PathBuf = app
        .path()
        .app_data_dir()
        .map_err(|_| GtdError::Invalid("Could not find the data folder"))?
        .join("inbox_files");
    db.with_error(|c| {
        inbox::create_file(c, &new_id(), &dir, &PathBuf::from(&source_path), now_ms())
    })
}

#[tauri::command]
pub fn inbox_trash(db: State<'_, Arc<Db>>, id: String) -> Result<(), GtdError> {
    db.with_error(|c| inbox::trash(c, &id, now_ms()))
}

#[tauri::command]
pub fn inbox_restore(db: State<'_, Arc<Db>>, id: String) -> Result<(), GtdError> {
    db.with_error(|c| inbox::restore(c, &id, now_ms()))
}

#[tauri::command]
pub fn inbox_clarify(db: State<'_, Arc<Db>>, input: ClarifyRequest) -> Result<InboxItem, GtdError> {
    db.with_error(|c| clarify::clarify_item(c, &input, now_ms(), new_id))
}
