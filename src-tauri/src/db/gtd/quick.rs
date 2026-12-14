//! Quick capture: the small capture window and the `dem --capture` shortcut.

use rusqlite::Connection;
use std::path::{Path, PathBuf};

use super::GtdError;
use crate::db::inbox;

/// Result of adding several files at once: some may succeed while one fails.
#[derive(Debug)]
pub struct FilesOutcome {
    pub added: usize,
    pub first_error: Option<GtdError>,
}

/// Adds every path to the inbox. A bad file does not stop the others.
pub fn capture_files(
    conn: &Connection,
    files_dir: &Path,
    paths: &[String],
    now: i64,
    mut new_id: impl FnMut() -> String,
) -> FilesOutcome {
    let mut out = FilesOutcome {
        added: 0,
        first_error: None,
    };
    for p in paths {
        match inbox::create_file(conn, &new_id(), files_dir, &PathBuf::from(p), now) {
            Ok(_) => out.added += 1,
            Err(e) => {
                out.first_error.get_or_insert(e);
            }
        }
    }
    out
}

/// True when the program was started (or re-launched) with the `--capture` flag.
pub fn wants_capture<S: AsRef<str>>(args: &[S]) -> bool {
    args.iter().skip(1).any(|a| a.as_ref() == "--capture")
}

#[cfg(test)]
mod tests {
    use super::super::testutil::db;
    use super::*;
    use std::fs;

    fn ids() -> impl FnMut() -> String {
        let mut n = 0;
        move || {
            n += 1;
            format!("q{n}")
        }
    }

    fn tmp(name: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("dem-quick-test-{name}"));
        let _ = fs::remove_dir_all(&p);
        fs::create_dir_all(&p).unwrap();
        p
    }

    #[test]
    fn adds_every_file() {
        let c = db();
        let dir = tmp("all");
        let a = dir.join("a.txt");
        let b = dir.join("b.png");
        fs::write(&a, b"a").unwrap();
        fs::write(&b, b"b").unwrap();
        let r = capture_files(
            &c,
            &dir.join("store"),
            &[a.to_string_lossy().into(), b.to_string_lossy().into()],
            5,
            ids(),
        );
        assert_eq!((r.added, r.first_error.is_none()), (2, true));
        assert_eq!(inbox::count_open(&c).unwrap(), 2);
    }

    #[test]
    fn a_bad_path_does_not_stop_the_others() {
        let c = db();
        let dir = tmp("mixed");
        let good = dir.join("good.txt");
        fs::write(&good, b"x").unwrap();
        let paths: Vec<String> = vec![
            dir.to_string_lossy().into(),
            good.to_string_lossy().into(),
            "/no/such/file".into(),
        ];
        let r = capture_files(&c, &dir.join("store"), &paths, 5, ids());
        assert_eq!(r.added, 1);
        assert!(matches!(r.first_error, Some(GtdError::Invalid(_)))); // the folder came first
        assert_eq!(inbox::count_open(&c).unwrap(), 1);
    }

    #[test]
    fn no_paths_adds_nothing() {
        let c = db();
        let r = capture_files(&c, &tmp("none"), &[], 5, ids());
        assert_eq!((r.added, r.first_error.is_none()), (0, true));
    }

    #[test]
    fn capture_flag_is_recognised() {
        assert!(wants_capture(&["dem", "--capture"]));
        assert!(wants_capture(&[
            "/usr/bin/dem".to_string(),
            "--other".into(),
            "--capture".into()
        ]));
        assert!(!wants_capture(&["dem"]));
        assert!(!wants_capture(&["dem", "--captured"]));
        assert!(!wants_capture(&["--capture"])); // argv[0] is the program, never a flag
        assert!(!wants_capture::<&str>(&[]));
    }
}
