use std::{path::PathBuf, sync::Arc};
use tauri::{
    AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
    menu::Menu,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

use crate::db::gtd::{quick, GtdError};
use crate::db::{inbox, new_id, now_ms, Db};

pub const LABEL: &str = "quick-capture";
const WIDTH: f64 = 416.0;
const HEIGHT: f64 = 250.0;

/// In front of everything, on the workspace you are looking at, with the keyboard focus.
/// Called on every open: hiding and showing a window can drop these settings.
fn bring_to_front(w: &WebviewWindow) -> tauri::Result<()> {
    w.show()?;
    w.unminimize()?;
    w.set_always_on_top(true)?;
    w.set_visible_on_all_workspaces(true)?;
    w.center()?;
    w.set_focus()?;
    Ok(())
}

/// Shows the capture window, creating it the first time.
pub fn show(app: &AppHandle) -> tauri::Result<()> {
    if let Some(w) = app.get_webview_window(LABEL) {
        bring_to_front(&w)?;
        let _ = w.emit("quick-capture-opened", ());
        return Ok(());
    }
    // ADAPT: use "index.html#/quick-capture" if your router is a hash router
    let w = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("quick-capture".into()))
        .title("DEM Quick capture")
        .inner_size(WIDTH, HEIGHT)
        .resizable(true)
        .decorations(false)
        .always_on_top(true)
        .visible_on_all_workspaces(true)
        .skip_taskbar(true)
        .center()
        .focused(true)
        .build()?;
    // Alt+F4 only hides it, so the next open is instant and keeps the draft.
    let handle = w.clone();
    w.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = handle.hide();
        }
    });
    bring_to_front(&w)?;
    Ok(())
}

/// The second top-bar icon (D with a plus) opens the capture window directly.
pub fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let menu = Menu::new(app)?;
    TrayIconBuilder::with_id("quick-capture-tray")
        .icon(tauri::include_image!("icons/tray-capture.png"))
        .tooltip("DEM Quick capture")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                let _ = show(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

#[tauri::command]
pub fn quick_capture_text(app: AppHandle, db: State<'_, Arc<Db>>, text: String) -> Result<(), GtdError> {
    db.with_error(|c| inbox::create_text(c, &new_id(), &text, now_ms()).map(|_| ()))?;
    let _ = app.emit("inbox-changed", ());
    Ok(())
}

/// Adds every file it can. If one fails the others are still added and the first error is returned.
#[tauri::command]
pub fn quick_capture_files(app: AppHandle, db: State<'_, Arc<Db>>, paths: Vec<String>) -> Result<usize, GtdError> {
    let dir: PathBuf = app
        .path()
        .app_data_dir()
        .map_err(|_| GtdError::Invalid("Could not find the data folder"))?
        .join("inbox_files");
    let out = db.with_error(|c| Ok::<_, GtdError>(quick::capture_files(c, &dir, &paths, now_ms(), new_id)))?;
    if out.added > 0 {
        let _ = app.emit("inbox-changed", ());
    }
    match out.first_error {
        Some(e) => Err(e),
        None => Ok(out.added),
    }
}

#[tauri::command]
pub fn hide_quick_capture(app: AppHandle) {
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.hide();
    }
}