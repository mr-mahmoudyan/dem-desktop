use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};

use crate::db::gtd::GtdError;
use crate::db::gtd::notes::{
    self, Attachment, Folder, NoteDetail, NoteEdit, NoteQuery, NoteRow, TagCount,
};
use crate::db::{Db, new_id, now_ms};

#[tauri::command]
pub fn note_list(
    db: State<'_, Arc<Db>>,
    query: Option<NoteQuery>,
) -> Result<Vec<NoteRow>, GtdError> {
    db.with_error(|c| notes::list(c, &query.unwrap_or_default()))
}

#[tauri::command]
pub fn note_get(db: State<'_, Arc<Db>>, id: String) -> Result<NoteDetail, GtdError> {
    db.with_error(|c| notes::get(c, &id))
}

#[tauri::command]
pub fn note_create(db: State<'_, Arc<Db>>, edit: NoteEdit) -> Result<NoteDetail, GtdError> {
    db.with_error(|c| {
        let id = new_id();
        notes::create(c, &id, &edit, now_ms())?;
        notes::get(c, &id)
    })
}

#[tauri::command]
pub fn note_update(
    db: State<'_, Arc<Db>>,
    id: String,
    edit: NoteEdit,
) -> Result<NoteDetail, GtdError> {
    db.with_error(|c| notes::update(c, &id, &edit, now_ms()))
}

#[tauri::command]
pub fn note_trash(db: State<'_, Arc<Db>>, id: String) -> Result<(), GtdError> {
    db.with_error(|c| notes::trash(c, &id, now_ms()))
}

#[tauri::command]
pub fn folder_list(db: State<'_, Arc<Db>>) -> Result<Vec<Folder>, GtdError> {
    db.with_error(|c| notes::folders(c))
}

#[tauri::command]
pub fn folder_create(db: State<'_, Arc<Db>>, name: String) -> Result<Folder, GtdError> {
    db.with_error(|c| notes::folder_create(c, &new_id(), &name, now_ms()))
}

#[tauri::command]
pub fn folder_rename(db: State<'_, Arc<Db>>, id: String, name: String) -> Result<(), GtdError> {
    db.with_error(|c| notes::folder_rename(c, &id, &name))
}

#[tauri::command]
pub fn folder_delete(db: State<'_, Arc<Db>>, id: String) -> Result<(), GtdError> {
    db.with_error(|c| notes::folder_delete(c, &id))
}

#[tauri::command]
pub fn tag_list(db: State<'_, Arc<Db>>) -> Result<Vec<TagCount>, GtdError> {
    db.with_error(|c| notes::tag_counts(c))
}

#[tauri::command]
pub fn note_attach(
    app: AppHandle,
    db: State<'_, Arc<Db>>,
    note_id: String,
    source_path: String,
) -> Result<Attachment, GtdError> {
    let dir: PathBuf = app
        .path()
        .app_data_dir()
        .map_err(|_| GtdError::Invalid("Could not find the data folder"))?
        .join("note_files");
    db.with_error(|c| {
        notes::attach_file(
            c,
            &new_id(),
            &note_id,
            &dir,
            Path::new(&source_path),
            now_ms(),
        )
    })
}

#[tauri::command]
pub fn note_detach(db: State<'_, Arc<Db>>, attachment_id: String) -> Result<(), GtdError> {
    db.with_error(|c| notes::detach_file(c, &attachment_id))
}
