//! The system tray icon, its menu, and the always-on-top floating timer.
//!
//! The timer itself lives in the UI (it needs the database and the page
//! logic). It publishes a small snapshot here; this module only displays it,
//! counts the seconds from the stored end time, and forwards menu clicks back
//! to the UI as `timer-command` events.
//!
//! Linux note: tray icons cannot receive clicks, only show a menu, and whether
//! the text next to the icon is displayed depends on the desktop environment.
//! The menu's first line always shows the time.

use std::{sync::Mutex, thread, time::Duration};

use serde::{Deserialize, Serialize};
use tauri::{
    image::Image,
    menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem},
    tray::{TrayIcon, TrayIconBuilder},
    AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

use crate::db::{now_ms, sessions::SessionKind, settings::NativeLabels};
use crate::error::AppError;

pub const MAIN: &str = "main";
pub const MINI: &str = "mini";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TimerStatus {
    #[default]
    Idle,
    Running,
    Paused,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerSnapshot {
    pub status: TimerStatus,
    pub kind: SessionKind,
    /// Absolute end time (Unix ms); used while running.
    pub ends_at: i64,
    /// Time left while paused or idle.
    pub remaining_ms: i64,
    /// Name of the task being worked on, if any.
    pub title: Option<String>,
    /// "Session N of 4": the focus session that is running or next (1 to 4).
    #[serde(default = "first_session")]
    pub session: i64,
    /// Planned length of the running or next session, so a popover can draw its ring.
    /// It grows when a break is extended.
    #[serde(default)]
    pub planned_ms: i64,
}

fn first_session() -> i64 {
    1
}

impl Default for TimerSnapshot {
    fn default() -> Self {
        Self {
            status: TimerStatus::Idle,
            kind: SessionKind::Focus,
            ends_at: 0,
            remaining_ms: 0,
            title: None,
            session: 1,
            planned_ms: 0,
        }
    }
}

impl TimerSnapshot {
    fn remaining(&self, now: i64) -> i64 {
        match self.status {
            TimerStatus::Running => (self.ends_at - now).max(0),
            _ => self.remaining_ms.max(0),
        }
    }
}

pub struct Tray {
    snapshot: Mutex<TimerSnapshot>,
    icon: TrayIcon,
    status: MenuItem<tauri::Wry>,
    toggle: MenuItem<tauri::Wry>,
    skip: MenuItem<tauri::Wry>,
    popover: MenuItem<tauri::Wry>,
    float: MenuItem<tauri::Wry>,
    next_actions: MenuItem<tauri::Wry>,
    capture: MenuItem<tauri::Wry>,
    open: MenuItem<tauri::Wry>,
    quit: MenuItem<tauri::Wry>,
    labels: Mutex<NativeLabels>,
    idle_image: Image<'static>,
}

fn clock(ms: i64) -> String {
    let seconds = (ms.max(0) + 999) / 1000;
    format!("{:02}:{:02}", seconds / 60, seconds % 60)
}

fn kind_label(kind: SessionKind, labels: &NativeLabels) -> &str {
    match kind {
        SessionKind::Focus => &labels.focus,
        SessionKind::ShortBreak => &labels.short_break,
        SessionKind::LongBreak => &labels.long_break,
    }
}

fn shorten(text: &str, max: usize) -> String {
    if text.chars().count() <= max {
        return text.to_string();
    }
    let cut: String = text.chars().take(max - 1).collect();
    format!("{cut}…")
}

/// True while a session is running or paused: closing the window must then
/// keep the app alive.
pub fn timer_is_active(app: &AppHandle) -> bool {
    app.try_state::<Tray>()
        .and_then(|tray| {
            tray.snapshot
                .lock()
                .ok()
                .map(|s| s.status != TimerStatus::Idle)
        })
        .unwrap_or(false)
}

pub fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    if let Some(mini) = app.get_webview_window(MINI) {
        let _ = mini.hide();
    }
}

pub fn show_mini(app: &AppHandle) {
    if let Some(mini) = app.get_webview_window(MINI) {
        let _ = mini.show();
    }
}

fn toggle_mini(app: &AppHandle) {
    if let Some(mini) = app.get_webview_window(MINI) {
        if mini.is_visible().unwrap_or(false) {
            let _ = mini.hide();
        } else {
            let _ = mini.show();
        }
    }
}

/// The floating timer: a small borderless window that stays on top. It loads
/// the same app with `?window=mini`, which renders only the timer pill.
fn create_mini(app: &tauri::App) -> tauri::Result<()> {
    let window =
        WebviewWindowBuilder::new(app, MINI, WebviewUrl::App("index.html?window=mini".into()))
            .title(NativeLabels::english().window_title)
            .inner_size(176.0, 56.0)
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .always_on_top(true)
            .resizable(false)
            .skip_taskbar(true)
            .visible(false)
            .build()?;
    let handle = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = handle.hide();
        }
    });
    Ok(())
}

fn on_menu_event(app: &AppHandle, event: MenuEvent) {
    match event.id().as_ref() {
        "toggle" => {
            let _ = app.emit("timer-command", "toggle");
        }
        "skip" => {
            let _ = app.emit("timer-command", "skip");
        }
        "popover" => crate::popover::toggle(app),
        "float" => toggle_mini(app),
        "next_actions" => crate::next_actions_window::toggle(app),
        "open" => show_main(app),
        "quick_capture" => {
            let _ = crate::quick_capture::show(app);
        }
        "quit" => app.exit(0),
        _ => {}
    }
}

pub fn setup(app: &tauri::App) -> tauri::Result<()> {
    create_mini(app)?;

    let handle = app.handle();
    let labels = app
        .state::<std::sync::Arc<crate::db::Db>>()
        .with(|conn| crate::db::settings::native_labels(conn))
        .map_err(|_| tauri::Error::AssetNotFound("native labels".into()))?;
    let status = MenuItem::with_id(handle, "status", &labels.ready, false, None::<&str>)?;
    let toggle = MenuItem::with_id(handle, "toggle", &labels.start, true, None::<&str>)?;
    let skip = MenuItem::with_id(handle, "skip", &labels.skip, false, None::<&str>)?;
    let popover = MenuItem::with_id(handle, "popover", &labels.mini_timer, true, None::<&str>)?;
    let float = MenuItem::with_id(handle, "float", &labels.floating_timer, true, None::<&str>)?;
    let next_actions =
        MenuItem::with_id(handle, "next_actions", &labels.next_actions, true, None::<&str>)?;
    let capture = MenuItem::with_id(handle, "quick_capture", &labels.quick_capture, true, None::<&str>)?;
    let open = MenuItem::with_id(handle, "open", &labels.open, true, None::<&str>)?;
    let quit = MenuItem::with_id(handle, "quit", &labels.quit, true, None::<&str>)?;
    let menu = make_menu(
        handle,
        &status,
        &toggle,
        &skip,
        &popover,
        &float,
        &next_actions,
        &capture,
        &open,
        &quit,
    )?;

    let idle_image = Image::from_bytes(include_bytes!("../icons/tray/idle.png"))?;
    let icon = TrayIconBuilder::with_id("timer")
        .icon(idle_image.clone())
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(on_menu_event)
        .build(app)?;

    app.manage(Tray {
        snapshot: Mutex::new(TimerSnapshot::default()),
        icon,
        status,
        toggle,
        skip,
        popover,
        float,
        next_actions,
        capture,
        open,
        quit,
        labels: Mutex::new(labels),
        idle_image,
    });

    // Update the countdown text once a second, counting from the end time, so
    // it stays right even if the window is hidden.
    let ticker = handle.clone();
    thread::spawn(move || {
        loop {
            thread::sleep(Duration::from_secs(1));
            refresh_text(&ticker);
        }
    });
    Ok(())
}

fn make_menu(
    handle: &AppHandle,
    status: &MenuItem<tauri::Wry>,
    toggle: &MenuItem<tauri::Wry>,
    skip: &MenuItem<tauri::Wry>,
    popover: &MenuItem<tauri::Wry>,
    float: &MenuItem<tauri::Wry>,
    next_actions: &MenuItem<tauri::Wry>,
    capture: &MenuItem<tauri::Wry>,
    open: &MenuItem<tauri::Wry>,
    quit: &MenuItem<tauri::Wry>,
) -> tauri::Result<Menu<tauri::Wry>> {
    let line_a = PredefinedMenuItem::separator(handle)?;
    let line_b = PredefinedMenuItem::separator(handle)?;
    Menu::with_items(
        handle,
        &[
            status, &line_a, toggle, skip, &line_b, popover, float, next_actions, capture, open,
            quit,
        ],
    )
}

fn refresh_text(app: &AppHandle) {
    let Some(tray) = app.try_state::<Tray>() else {
        return;
    };
    let Ok(guard) = tray.snapshot.lock() else {
        return;
    };
    let snap = guard.clone();
    drop(guard);

    let time = clock(snap.remaining(now_ms()));
    let labels = match tray.labels.lock() {
        Ok(labels) => labels.clone(),
        Err(_) => return,
    };
    let label = kind_label(snap.kind, &labels);
    let task = snap
        .title
        .as_deref()
        .filter(|t| snap.kind == SessionKind::Focus && !t.is_empty())
        .map(|t| format!(" · {}", shorten(t, 26)))
        .unwrap_or_default();

    let (title, line) = match snap.status {
        TimerStatus::Idle => (None, labels.ready.clone()),
        TimerStatus::Running => {
            let short = if snap.kind == SessionKind::Focus {
                time.clone()
            } else {
                format!("{label} {time}")
            };
            (Some(short), format!("{label} · {time}{task}"))
        }
        TimerStatus::Paused => {
            let short = if snap.kind == SessionKind::Focus {
                format!("Ⅱ {time}")
            } else {
                format!("Ⅱ {label} {time}")
            };
            (
                Some(short),
                format!("{} · {label} · {time}{task}", labels.paused),
            )
        }
    };

    let _ = tray.icon.set_title(title.as_deref());
    let _ = tray.status.set_text(line);
}

fn apply_snapshot(app: &AppHandle, tray: &Tray, snap: &TimerSnapshot) {
    // Keep the Pomodoro mark (D with a dot) visible in every state. The pause
    // indicator belongs beside the countdown title, not in place of the mark.
    let _ = tray.icon.set_icon(Some(tray.idle_image.clone()));

    let labels = match tray.labels.lock() {
        Ok(labels) => labels.clone(),
        Err(_) => return,
    };
    let toggle_text = match snap.status {
        TimerStatus::Idle => &labels.start,
        TimerStatus::Running => &labels.pause,
        TimerStatus::Paused => &labels.resume,
    };
    let _ = tray.toggle.set_text(toggle_text);
    let _ = tray.skip.set_enabled(snap.status != TimerStatus::Idle);

    refresh_text(app);
}

pub fn set_native_labels(
    app: &AppHandle,
    tray: &Tray,
    labels: NativeLabels,
) -> Result<(), AppError> {
    let status = &tray.status;
    let toggle = &tray.toggle;
    let skip = &tray.skip;
    let popover = &tray.popover;
    let float = &tray.float;
    let next_actions = &tray.next_actions;
    let capture = &tray.capture;
    let open = &tray.open;
    let quit = &tray.quit;
    skip.set_text(&labels.skip).map_err(|_| AppError::Internal)?;
    let menu = make_menu(
        app,
        status,
        toggle,
        skip,
        popover,
        float,
        next_actions,
        capture,
        open,
        quit,
    )
    .map_err(|_| AppError::Internal)?;

    status.set_text(&labels.ready).map_err(|_| AppError::Internal)?;
    popover
        .set_text(&labels.mini_timer)
        .map_err(|_| AppError::Internal)?;
    float
        .set_text(&labels.floating_timer)
        .map_err(|_| AppError::Internal)?;
    next_actions
        .set_text(&labels.next_actions)
        .map_err(|_| AppError::Internal)?;
    capture
        .set_text(&labels.quick_capture)
        .map_err(|_| AppError::Internal)?;
    open.set_text(&labels.open).map_err(|_| AppError::Internal)?;
    quit.set_text(&labels.quit).map_err(|_| AppError::Internal)?;
    tray.icon.set_menu(Some(menu)).map_err(|_| AppError::Internal)?;
    *tray.labels.lock().map_err(|_| AppError::Internal)? = labels;
    if let Some(mini) = app.get_webview_window(MINI) {
        mini.set_title(&tray.labels.lock().map_err(|_| AppError::Internal)?.window_title)
            .map_err(|_| AppError::Internal)?;
    }
    let snapshot = tray
        .snapshot
        .lock()
        .map_err(|_| AppError::Internal)?
        .clone();
    apply_snapshot(app, tray, &snapshot);
    Ok(())
}

/// Called by the UI whenever the timer changes (start, pause, resume, end...).
#[tauri::command]
pub fn timer_snapshot(
    app: AppHandle,
    tray: State<'_, Tray>,
    snapshot: TimerSnapshot,
) -> Result<(), AppError> {
    *tray.snapshot.lock().map_err(|_| AppError::Internal)? = snapshot.clone();
    apply_snapshot(&app, &tray, &snapshot);
    app.emit("timer-snapshot", &snapshot)
        .map_err(|_| AppError::Internal)?;
    Ok(())
}

/// The floating timer asks for the current state when it opens.
#[tauri::command]
pub fn timer_snapshot_get(tray: State<'_, Tray>) -> Result<TimerSnapshot, AppError> {
    let snapshot = tray.snapshot.lock().map_err(|_| AppError::Internal)?;
    Ok(snapshot.clone())
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) {
    show_main(&app);
}

#[tauri::command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
pub fn set_floating_visible(app: AppHandle, visible: bool) -> Result<(), String> {
    let window = app
        .get_webview_window(MINI)
        .ok_or_else(|| "Window unavailable".to_string())?;
    if visible {
        window
            .show()
            .map_err(|_| "Could not show window".to_string())?;
        window
            .set_always_on_top(true)
            .map_err(|_| "Could not pin window".to_string())?;
    } else {
        window
            .hide()
            .map_err(|_| "Could not hide window".to_string())?;
    }
    Ok(())
}
