//! The mini timer popover: a small window in the top-right corner that mirrors the timer.
//!
//! On Linux a tray icon cannot receive clicks, so it opens from the tray menu ("Mini timer").
//! It shows the same state as the tray and the floating timer, stays open when it loses focus,
//! and sends its buttons to the main window as `timer-command` events.

use tauri::{
    AppHandle, Emitter, LogicalPosition, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};

use crate::popover_logic::{corner, valid_app_path, WINDOW_HEIGHT, WINDOW_WIDTH};
use crate::tray;

pub const LABEL: &str = "popover";

fn build(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let w = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("mini-timer".into()))
        .title("DEM Mini timer")
        .inner_size(WINDOW_WIDTH, WINDOW_HEIGHT)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .resizable(false)
        .skip_taskbar(true)
        .visible_on_all_workspaces(true)
        .visible(false)
        .build()?;
    let handle = w.clone();
    w.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = handle.hide();
        }
    });
    Ok(w)
}

fn place(app: &AppHandle, w: &WebviewWindow) {
    let Ok(Some(monitor)) = app.primary_monitor() else {
        return;
    };
    let scale = monitor.scale_factor();
    let pos = monitor.position();
    let size = monitor.size();
    let (x, y) = corner(
        pos.x as f64 / scale,
        pos.y as f64 / scale,
        size.width as f64 / scale,
    );
    let _ = w.set_position(LogicalPosition::new(x, y));
}

pub fn show(app: &AppHandle) -> tauri::Result<()> {
    let w = match app.get_webview_window(LABEL) {
        Some(w) => w,
        None => build(app)?,
    };
    place(app, &w);
    w.show()?;
    w.set_always_on_top(true)?;
    w.set_focus()?;
    Ok(())
}

pub fn hide(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.hide();
    }
}

pub fn toggle(app: &AppHandle) {
    let open = app
        .get_webview_window(LABEL)
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    if open {
        hide(app);
    } else {
        let _ = show(app);
    }
}

#[tauri::command]
pub fn show_popover(app: AppHandle) {
    let _ = show(&app);
}

#[tauri::command]
pub fn hide_popover(app: AppHandle) {
    hide(&app);
}

/// Opens the main window on a page. Used by the right-click menu and the popover.
#[tauri::command]
pub fn open_main_at(app: AppHandle, path: String) -> Result<(), String> {
    if !valid_app_path(&path) {
        return Err("That page does not exist".to_string());
    }
    tray::show_main(&app);
    hide(&app);
    app.emit_to(tray::MAIN, "navigate", path)
        .map_err(|_| "Could not open the page".to_string())
}

/// Opens the quick capture window from the floating timer's menu.
#[tauri::command]
pub fn open_quick_capture(app: AppHandle) {
    let _ = crate::quick_capture::show(&app);
}
