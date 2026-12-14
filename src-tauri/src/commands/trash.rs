use std::sync::Arc;
use tauri::{Manager, State};

use crate::db::gtd::GtdError;
use crate::db::gtd::clarify;
use crate::db::gtd::trash::{self, TrashKind, TrashQuery, TrashRow};
use crate::db::{Db, new_id, now_ms};

#[tauri::command]
pub fn trash_list(
    db: State<'_, Arc<Db>>,
    query: Option<TrashQuery>,
) -> Result<Vec<TrashRow>, GtdError> {
    db.with_error(|c| trash::list(c, &query.unwrap_or_default()))
}

#[tauri::command]
pub fn trash_restore(db: State<'_, Arc<Db>>, kind: TrashKind, id: String) -> Result<(), GtdError> {
    db.with_error(|c| trash::restore(c, kind, &id, now_ms()))
}

#[tauri::command]
pub fn trash_delete_now(
    db: State<'_, Arc<Db>>,
    kind: TrashKind,
    id: String,
) -> Result<(), GtdError> {
    db.with_error(|c| trash::delete_now(c, kind, &id))
}

#[tauri::command]
pub fn trash_empty(db: State<'_, Arc<Db>>) -> Result<usize, GtdError> {
    db.with_error(|c| trash::empty(c))
}

/// Used by Maybe one day and Waiting for.
#[tauri::command]
pub fn task_trash(db: State<'_, Arc<Db>>, id: String) -> Result<(), GtdError> {
    db.with_error(|c| trash::trash_task(c, &id, now_ms()))
}

/// At startup and every 6 hours: remove items past their 14 days, and give notes to
/// inbox items that were clarified as Reference before notes existed.
pub fn spawn_maintenance(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        loop {
            {
                let db = app.state::<Arc<Db>>();
                let now = now_ms();
                let r = db.with_error(|c| -> Result<(), GtdError> {
                    trash::purge_expired(c, now)?;
                    clarify::backfill_reference_notes(c, now, new_id)?;
                    Ok(())
                });
                if let Err(e) = r {
                    eprintln!("[dem] maintenance: {e}");
                }
            }
            std::thread::sleep(std::time::Duration::from_secs(6 * 60 * 60));
        }
    });
}
