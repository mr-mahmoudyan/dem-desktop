use std::{
    sync::Arc,
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter};
use tauri_plugin_notification::NotificationExt;

use crate::chime::play_chime;
use crate::db::settings::{NativeLabels, NotifyPrefs};
use crate::session_guard::{on_quit, on_startup_recover, Announcer, Freeze, RunningSession};

/// ADAPT: implement on top of your existing session repo.
pub trait SessionStore: Send + Sync + 'static {
    /// The currently running (not paused) session, if any.
    fn running(&self) -> Option<RunningSession>;
    /// Set the session to paused with this remaining time.
    fn freeze(&self, id: &str, remaining_ms: i64, now: i64);
    fn heartbeat(&self) -> Option<i64>;
    fn touch_heartbeat(&self, now: i64);
    /// Settings > Notifications: whether to show a notification and play the sound.
    fn notify_prefs(&self) -> NotifyPrefs;
    fn native_labels(&self) -> NativeLabels;
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis() as i64
}

pub fn start(app: AppHandle, store: Arc<dyn SessionStore>) {
    let mut ann = Announcer::default();

    // Crash / kill -9 recovery: freeze at the last heartbeat.
    if let Some(s) = store.running() {
        match on_startup_recover(&s, store.heartbeat(), now_ms()) {
            Freeze::Paused { remaining_ms } => store.freeze(&s.id, remaining_ms, now_ms()),
            Freeze::AlreadyEnded => ann.mark(&s), // no chime for a stale end
        }
    }

    thread::spawn(move || {
        let mut tick: u32 = 0;
        loop {
            thread::sleep(Duration::from_millis(500));
            tick = tick.wrapping_add(1);
            let now = now_ms();
            let Some(s) = store.running() else { continue };

            if ann.should_fire(&s, now) {
                let prefs = store.notify_prefs();
                if prefs.sound {
                    thread::spawn(|| {
                        if let Err(e) = play_chime() {
                            eprintln!("chime failed: {e}");
                        }
                    });
                }
                if prefs.desktop {
                    let labels = store.native_labels();
                    let _ = app
                        .notification()
                        .builder()
                        .title(labels.notification_title)
                        .body(labels.time_is_up)
                        .show();
                }
                let _ = app.emit("session-due", &s.id);
            } else if tick % 4 == 0 {
                store.touch_heartbeat(now); // every ~2 s while running
            }
        }
    });
}

/// Call on clean exit. Freezes the running session at this moment.
pub fn freeze_on_quit(store: &dyn SessionStore) {
    let now = now_ms();
    if let Some(s) = store.running() {
        if let Freeze::Paused { remaining_ms } = on_quit(&s, now) {
            store.freeze(&s.id, remaining_ms, now);
        }
    }
}
