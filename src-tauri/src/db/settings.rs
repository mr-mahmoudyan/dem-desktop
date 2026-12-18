//! App settings in the `setting` table (key, value as text).
//!
//! Only the keys listed here can be read or written from the UI, and every value is checked
//! and stored in one canonical form. Internal keys such as `app.heartbeat` are never exposed.
//! Pure repository: no Tauri imports.

use std::collections::BTreeMap;

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::AppError;

enum Kind {
    /// Whole number, inclusive range.
    Int(i64, i64),
    Bool,
    /// One of these words.
    Choice(&'static [&'static str]),
    /// A JSON object stored as text, at most this many bytes (or empty for "none").
    Json(usize),
}

const SETTINGS: &[(&str, Kind)] = &[
    ("timer.focus_minutes", Kind::Int(1, 180)),
    ("timer.short_break_minutes", Kind::Int(1, 60)),
    ("timer.long_break_minutes", Kind::Int(1, 120)),
    ("timer.sessions_before_long_break", Kind::Int(1, 12)),
    ("timer.auto_start_breaks", Kind::Bool),
    ("timer.auto_start_focus", Kind::Bool),
    (
        "appearance.theme",
        Kind::Choice(&["system", "light", "dark"]),
    ),
    (
        "appearance.language",
        Kind::Choice(&[
            "system", "en", "zh", "es", "ckb", "fa", "ar", "fr", "it", "de", "ja", "ko",
            "tr", "hi", "id", "pt", "ru", "th",
        ]),
    ),
    ("notifications.desktop", Kind::Bool),
    ("notifications.sound", Kind::Bool),
    ("focus.target", Kind::Json(4_000)),
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeLabels {
    pub notification_title: String,
    pub window_title: String,
    pub ready: String,
    pub focus: String,
    pub short_break: String,
    pub long_break: String,
    pub start: String,
    pub pause: String,
    pub resume: String,
    pub skip: String,
    pub paused: String,
    pub mini_timer: String,
    pub floating_timer: String,
    pub next_actions: String,
    pub quick_capture: String,
    pub open: String,
    pub quit: String,
    pub time_is_up: String,
}

impl NativeLabels {
    pub fn english() -> Self {
        let locale: serde_json::Value =
            serde_json::from_str(include_str!("../../../src/locales/en.json"))
                .expect("English locale JSON must be valid");
        serde_json::from_value(locale["native"].clone())
            .expect("English native labels must match NativeLabels")
    }
}

pub fn native_labels(conn: &Connection) -> Result<NativeLabels, AppError> {
    let stored = conn
        .query_row(
            "SELECT value FROM setting WHERE key = 'native.labels'",
            [],
            |row| row.get::<_, String>(0),
        )
        .optional()?;
    let Some(stored) = stored else {
        return Ok(NativeLabels::english());
    };
    match serde_json::from_str(&stored) {
        Ok(labels) => Ok(labels),
        Err(error) => {
            eprintln!("[dem] invalid native labels in settings: {error}");
            Ok(NativeLabels::english())
        }
    }
}

pub fn save_native_labels(conn: &Connection, labels: &NativeLabels) -> Result<(), AppError> {
    let value = serde_json::to_string(labels).map_err(|_| AppError::Internal)?;
    conn.execute(
        "INSERT INTO setting(key, value) VALUES('native.labels', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [value],
    )?;
    Ok(())
}

fn kind_of(key: &str) -> Option<&'static Kind> {
    SETTINGS
        .iter()
        .find(|(k, _)| *k == key)
        .map(|(_, kind)| kind)
}

fn normalize(kind: &Kind, value: &str) -> Result<String, AppError> {
    let invalid = |msg: &str| Err(AppError::Invalid(msg.to_string()));
    match kind {
        Kind::Int(min, max) => match value.trim().parse::<i64>() {
            Ok(n) if (*min..=*max).contains(&n) => Ok(n.to_string()),
            _ => invalid("The number is out of range"),
        },
        Kind::Bool => match value {
            "true" | "false" => Ok(value.to_string()),
            _ => invalid("The value must be true or false"),
        },
        Kind::Choice(options) => {
            if options.contains(&value) {
                Ok(value.to_string())
            } else {
                invalid("That is not one of the options")
            }
        }
        Kind::Json(max) => {
            if value.is_empty() {
                return Ok(String::new());
            }
            if value.len() > *max {
                return invalid("The value is too long");
            }
            match serde_json::from_str::<serde_json::Value>(value) {
                Ok(v) if v.is_object() => Ok(value.to_string()),
                _ => invalid("The value is not valid"),
            }
        }
    }
}

/// Every stored setting that the UI may see. Missing keys fall back to defaults in the UI.
pub fn all(conn: &Connection) -> Result<BTreeMap<String, String>, AppError> {
    let mut stmt = conn.prepare("SELECT key, value FROM setting")?;
    let rows = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows
        .into_iter()
        .filter(|(k, _)| kind_of(k).is_some())
        .collect())
}

/// Saves one setting and returns the value as stored.
pub fn set(conn: &Connection, key: &str, value: &str) -> Result<String, AppError> {
    let Some(kind) = kind_of(key) else {
        return Err(AppError::Invalid("Unknown setting".to_string()));
    };
    let value = normalize(kind, value)?;
    conn.execute(
        "INSERT INTO setting(key, value) VALUES(?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(value)
}

/// A yes/no setting, with the default when it was never saved.
pub fn get_bool(conn: &Connection, key: &str, default: bool) -> bool {
    let stored: Option<String> = conn
        .query_row("SELECT value FROM setting WHERE key = ?1", [key], |r| {
            r.get(0)
        })
        .ok();
    match stored.as_deref() {
        Some("true") => true,
        Some("false") => false,
        _ => default,
    }
}

/// What the timer watcher needs to know when a session ends.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct NotifyPrefs {
    pub desktop: bool,
    pub sound: bool,
}

pub fn notify_prefs(conn: &Connection) -> NotifyPrefs {
    NotifyPrefs {
        desktop: get_bool(conn, "notifications.desktop", true),
        sound: get_bool(conn, "notifications.sound", true),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    fn with_db(f: impl FnOnce(&Connection)) {
        let db = Db::open_in_memory().unwrap();
        db.with(|c| {
            f(c);
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn saves_and_lists_settings() {
        with_db(|c| {
            assert!(all(c).unwrap().is_empty());
            assert_eq!(set(c, "timer.focus_minutes", "30").unwrap(), "30");
            assert_eq!(set(c, "appearance.theme", "dark").unwrap(), "dark");
            assert_eq!(set(c, "appearance.language", "zh").unwrap(), "zh");
            let saved = all(c).unwrap();
            assert_eq!(saved["timer.focus_minutes"], "30");
            assert_eq!(saved["appearance.theme"], "dark");
            assert_eq!(saved["appearance.language"], "zh");
        });
    }

    #[test]
    fn a_second_save_replaces_the_first() {
        with_db(|c| {
            set(c, "notifications.sound", "false").unwrap();
            set(c, "notifications.sound", "true").unwrap();
            assert_eq!(all(c).unwrap()["notifications.sound"], "true");
        });
    }

    #[test]
    fn numbers_are_checked_and_stored_in_one_form() {
        with_db(|c| {
            assert_eq!(set(c, "timer.focus_minutes", " 045 ").unwrap(), "45");
            for bad in ["0", "181", "-5", "abc", "", "2.5", "25 min"] {
                assert!(
                    matches!(
                        set(c, "timer.focus_minutes", bad),
                        Err(AppError::Invalid(_))
                    ),
                    "{bad:?}"
                );
            }
            assert!(set(c, "timer.short_break_minutes", "61").is_err());
            assert!(set(c, "timer.long_break_minutes", "121").is_err());
            assert!(set(c, "timer.sessions_before_long_break", "13").is_err());
            assert_eq!(
                set(c, "timer.sessions_before_long_break", "12").unwrap(),
                "12"
            );
            // A refused value changes nothing.
            assert_eq!(all(c).unwrap()["timer.focus_minutes"], "45");
        });
    }

    #[test]
    fn switches_and_choices_accept_only_their_own_words() {
        with_db(|c| {
            assert!(set(c, "timer.auto_start_breaks", "true").is_ok());
            for bad in ["yes", "1", "True", ""] {
                assert!(set(c, "timer.auto_start_breaks", bad).is_err(), "{bad:?}");
            }
            assert!(set(c, "appearance.theme", "system").is_ok());
            assert!(set(c, "appearance.theme", "sepia").is_err());
            assert!(set(c, "appearance.language", "en").is_ok());
            assert!(set(c, "appearance.language", "es").is_ok());
            assert!(set(c, "appearance.language", "ckb").is_ok());
            assert!(set(c, "appearance.language", "fa").is_ok());
            for language in ["ar", "fr", "it", "de", "ja", "ko", "tr", "hi", "id", "pt", "ru", "th"] {
                assert!(set(c, "appearance.language", language).is_ok());
            }
            assert!(set(c, "appearance.language", "ckb-IR").is_err());
        });
    }

    #[test]
    fn native_labels_are_persisted_separately_from_web_settings() {
        with_db(|c| {
            let mut labels = NativeLabels::english();
            labels.ready = "DEM · 准备就绪".to_string();
            save_native_labels(c, &labels).unwrap();
            assert_eq!(native_labels(c).unwrap().ready, "DEM · 准备就绪");
            assert!(!all(c).unwrap().contains_key("native.labels"));
        });
    }

    #[test]
    fn the_focus_target_must_be_a_json_object_of_reasonable_size() {
        with_db(|c| {
            let ok = r#"{"projectId":"p","projectTitle":"Site","taskId":null,"taskTitle":null}"#;
            assert_eq!(set(c, "focus.target", ok).unwrap(), ok);
            assert_eq!(set(c, "focus.target", "").unwrap(), ""); // cleared
            for bad in ["not json", "[1,2]", "\"text\"", "42", "{\"a\":"] {
                assert!(set(c, "focus.target", bad).is_err(), "{bad:?}");
            }
            let long = format!("{{\"a\":\"{}\"}}", "x".repeat(5_000));
            assert!(set(c, "focus.target", &long).is_err());
        });
    }

    #[test]
    fn unknown_keys_cannot_be_written_or_seen() {
        with_db(|c| {
            assert!(matches!(
                set(c, "app.heartbeat", "1"),
                Err(AppError::Invalid(_))
            ));
            assert!(set(c, "anything.else", "x").is_err());
            // Internal keys that exist in the table stay out of the list.
            c.execute(
                "INSERT INTO setting(key, value) VALUES('app.heartbeat', '123')",
                [],
            )
            .unwrap();
            set(c, "timer.focus_minutes", "25").unwrap();
            let keys: Vec<_> = all(c).unwrap().into_keys().collect();
            assert_eq!(keys, ["timer.focus_minutes"]);
        });
    }

    #[test]
    fn notification_preferences_default_to_on() {
        with_db(|c| {
            assert_eq!(
                notify_prefs(c),
                NotifyPrefs {
                    desktop: true,
                    sound: true
                }
            );
            set(c, "notifications.sound", "false").unwrap();
            assert_eq!(
                notify_prefs(c),
                NotifyPrefs {
                    desktop: true,
                    sound: false
                }
            );
            set(c, "notifications.desktop", "false").unwrap();
            assert_eq!(
                notify_prefs(c),
                NotifyPrefs {
                    desktop: false,
                    sound: false
                }
            );
        });
    }

    #[test]
    fn a_garbled_stored_value_falls_back_to_the_default() {
        with_db(|c| {
            c.execute(
                "INSERT INTO setting(key, value) VALUES('notifications.sound', 'maybe')",
                [],
            )
            .unwrap();
            assert!(get_bool(c, "notifications.sound", true));
            assert!(!get_bool(c, "notifications.sound", false));
        });
    }
}
