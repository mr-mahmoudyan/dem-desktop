use std::collections::BTreeMap;
use std::sync::Arc;

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

use crate::db::{settings, Db};
use crate::error::AppError;
use crate::tray::{self, Tray};

#[derive(Serialize, Clone)]
struct Changed {
    key: String,
    value: String,
}

#[tauri::command]
pub async fn setting_all(db: State<'_, Arc<Db>>) -> Result<BTreeMap<String, String>, AppError> {
    db.with(|c| settings::all(c))
}

/// Saves one setting, then tells every window so the small windows follow (theme, timer lengths).
#[tauri::command]
pub async fn setting_set(
    app: AppHandle,
    db: State<'_, Arc<Db>>,
    key: String,
    value: String,
) -> Result<String, AppError> {
    let stored = db.with(|c| settings::set(c, &key, &value))?;
    let _ = app.emit(
        "setting-changed",
        Changed {
            key,
            value: stored.clone(),
        },
    );
    Ok(stored)
}

#[tauri::command]
pub fn set_native_labels(
    app: AppHandle,
    db: State<'_, Arc<Db>>,
    tray: State<'_, Tray>,
    labels: settings::NativeLabels,
) -> Result<(), AppError> {
    db.with(|conn| settings::save_native_labels(conn, &labels))?;
    tray::set_native_labels(&app, &tray, labels)
}
