//! Inbox items (GTD capture). Pure repository: no Tauri imports.
//! Ids and `now` (Unix ms UTC) are passed in so everything is testable.

use rusqlite::{Connection, OptionalExtension, Row, Transaction, params, types::Type};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

pub use super::gtd::GtdError as InboxError;

pub const MAX_TITLE_CHARS: usize = 1000;
pub const MAX_NOTE_CHARS: usize = 20_000;
pub const MAX_WAITING_FOR_CHARS: usize = 200;
pub const MAX_FILE_BYTES: u64 = 200 * 1024 * 1024;

// ----------------------------------------------------------------- types

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    Text,
    Voice,
    Image,
    File,
}

impl Kind {
    pub fn as_str(self) -> &'static str {
        match self {
            Kind::Text => "text",
            Kind::Voice => "voice",
            Kind::Image => "image",
            Kind::File => "file",
        }
    }
    fn parse(s: &str) -> Option<Kind> {
        Some(match s {
            "text" => Kind::Text,
            "voice" => Kind::Voice,
            "image" => Kind::Image,
            "file" => Kind::File,
            _ => return None,
        })
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Outcome {
    NextAction,
    Project,
    WaitingFor,
    Reference,
    MaybeOneDay,
    Done,
}

impl Outcome {
    pub fn as_str(self) -> &'static str {
        match self {
            Outcome::NextAction => "next_action",
            Outcome::Project => "project",
            Outcome::WaitingFor => "waiting_for",
            Outcome::Reference => "reference",
            Outcome::MaybeOneDay => "maybe_one_day",
            Outcome::Done => "done",
        }
    }
    fn parse(s: &str) -> Option<Outcome> {
        Some(match s {
            "next_action" => Outcome::NextAction,
            "project" => Outcome::Project,
            "waiting_for" => Outcome::WaitingFor,
            "reference" => Outcome::Reference,
            "maybe_one_day" => Outcome::MaybeOneDay,
            "done" => Outcome::Done,
            _ => return None,
        })
    }
    /// Outcomes that need a text for the new task or project.
    pub fn needs_text(self) -> bool {
        matches!(
            self,
            Outcome::NextAction | Outcome::Project | Outcome::WaitingFor
        )
    }
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct InboxItem {
    pub id: String,
    pub kind: Kind,
    pub title: String,
    pub note: Option<String>,
    /// Absolute path inside the app data dir. Never sent to the UI.
    #[serde(skip)]
    pub file_path: Option<String>,
    pub file_name: Option<String>,
    pub file_mime: Option<String>,
    pub file_size: Option<i64>,
    pub duration_ms: Option<i64>,
    /// "inbox" | "clarified"
    pub status: String,
    pub outcome: Option<Outcome>,
    pub target_id: Option<String>,
    pub captured_at: i64,
    pub clarified_at: Option<i64>,
    pub deleted_at: Option<i64>,
}

#[derive(Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "snake_case")]
pub enum Sort {
    #[default]
    Newest,
    Oldest,
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ListQuery {
    pub kind: Option<Kind>,
    pub search: Option<String>,
    pub sort: Sort,
}

const COLS: &str = "id, kind, title, note, file_path, file_name, file_mime, file_size, duration_ms, \
                    status, outcome, target_id, captured_at, clarified_at, deleted_at";

fn bad(idx: usize, what: &str) -> rusqlite::Error {
    rusqlite::Error::FromSqlConversionFailure(idx, Type::Text, what.to_string().into())
}

fn from_row(r: &Row<'_>) -> rusqlite::Result<InboxItem> {
    let kind: String = r.get(1)?;
    let outcome: Option<String> = r.get(10)?;
    Ok(InboxItem {
        id: r.get(0)?,
        kind: Kind::parse(&kind).ok_or_else(|| bad(1, "kind"))?,
        title: r.get(2)?,
        note: r.get(3)?,
        file_path: r.get(4)?,
        file_name: r.get(5)?,
        file_mime: r.get(6)?,
        file_size: r.get(7)?,
        duration_ms: r.get(8)?,
        status: r.get(9)?,
        outcome: match outcome {
            None => None,
            Some(o) => Some(Outcome::parse(&o).ok_or_else(|| bad(10, "outcome"))?),
        },
        target_id: r.get(11)?,
        captured_at: r.get(12)?,
        clarified_at: r.get(13)?,
        deleted_at: r.get(14)?,
    })
}

// --------------------------------------------------------------- queries

pub fn get(conn: &Connection, id: &str) -> Result<InboxItem, InboxError> {
    conn.query_row(
        &format!("SELECT {COLS} FROM inbox_item WHERE id = ?1"),
        [id],
        from_row,
    )
    .optional()?
    .ok_or(InboxError::NotFound)
}

fn escape_like(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

/// Open inbox items (not clarified, not trashed).
pub fn list(conn: &Connection, q: &ListQuery) -> Result<Vec<InboxItem>, InboxError> {
    let mut sql =
        format!("SELECT {COLS} FROM inbox_item WHERE status = 'inbox' AND deleted_at IS NULL");
    let mut args: Vec<String> = Vec::new();
    if let Some(k) = q.kind {
        args.push(k.as_str().to_string());
        sql.push_str(&format!(" AND kind = ?{}", args.len()));
    }
    if let Some(s) = q.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        args.push(format!("%{}%", escape_like(s)));
        let n = args.len();
        sql.push_str(&format!(
            " AND (title LIKE ?{n} ESCAPE '\\' OR IFNULL(note,'') LIKE ?{n} ESCAPE '\\' OR IFNULL(file_name,'') LIKE ?{n} ESCAPE '\\')"
        ));
    }
    sql.push_str(match q.sort {
        Sort::Newest => " ORDER BY captured_at DESC, id DESC",
        Sort::Oldest => " ORDER BY captured_at ASC, id ASC",
    });
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(rusqlite::params_from_iter(args.iter()), from_row)?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

pub fn count_open(conn: &Connection) -> Result<i64, InboxError> {
    Ok(conn.query_row(
        "SELECT COUNT(*) FROM inbox_item WHERE status = 'inbox' AND deleted_at IS NULL",
        [],
        |r| r.get(0),
    )?)
}

// -------------------------------------------------------------- capture

/// First line becomes the title, the rest becomes the note.
pub fn create_text(
    conn: &Connection,
    id: &str,
    text: &str,
    now: i64,
) -> Result<InboxItem, InboxError> {
    let text = text.trim();
    if text.is_empty() {
        return Err(InboxError::Invalid("Write something first"));
    }
    let (title, note) = match text.split_once('\n') {
        Some((first, rest)) => {
            let rest = rest.trim();
            (
                first.trim(),
                if rest.is_empty() { None } else { Some(rest) },
            )
        }
        None => (text, None),
    };
    if title.chars().count() > MAX_TITLE_CHARS {
        return Err(InboxError::Invalid("The first line is too long"));
    }
    if note.map_or(false, |n| n.chars().count() > MAX_NOTE_CHARS) {
        return Err(InboxError::Invalid("The text is too long"));
    }
    conn.execute(
        "INSERT INTO inbox_item (id, kind, title, note, captured_at, created_at, updated_at)
         VALUES (?1, 'text', ?2, ?3, ?4, ?4, ?4)",
        params![id, title, note, now],
    )?;
    get(conn, id)
}

fn mime_for(ext: &str) -> &'static str {
    match ext.to_ascii_lowercase().as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "bmp" => "image/bmp",
        "pdf" => "application/pdf",
        "txt" | "md" => "text/plain",
        "csv" => "text/csv",
        "json" => "application/json",
        "zip" => "application/zip",
        _ => "application/octet-stream",
    }
}

fn safe_ext(path: &Path) -> Option<String> {
    let e = path.extension()?.to_str()?;
    (!e.is_empty() && e.len() <= 10 && e.chars().all(|c| c.is_ascii_alphanumeric()))
        .then(|| e.to_string())
}

/// Copies `source` into `files_dir/<id>[.ext]` and records it. Images get kind `image`.
pub fn create_file(
    conn: &Connection,
    id: &str,
    files_dir: &Path,
    source: &Path,
    now: i64,
) -> Result<InboxItem, InboxError> {
    let meta = std::fs::metadata(source)?;
    if !meta.is_file() {
        return Err(InboxError::Invalid("Pick a file, not a folder"));
    }
    if meta.len() > MAX_FILE_BYTES {
        return Err(InboxError::Invalid("File is too large (200 MB max)"));
    }
    let ext = safe_ext(source);
    let mime = mime_for(ext.as_deref().unwrap_or(""));
    let kind = if mime.starts_with("image/") {
        Kind::Image
    } else {
        Kind::File
    };
    let name = source
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .ok_or(InboxError::Invalid("Invalid file name"))?;
    let title: String = name.chars().take(MAX_TITLE_CHARS).collect();

    std::fs::create_dir_all(files_dir)?;
    let mut dest: PathBuf = files_dir.join(id);
    if let Some(e) = &ext {
        dest.set_extension(e);
    }
    if dest.exists() {
        return Err(InboxError::Invalid("Duplicate item"));
    }
    std::fs::copy(source, &dest)?;

    let res = conn.execute(
        "INSERT INTO inbox_item
           (id, kind, title, file_path, file_name, file_mime, file_size, captured_at, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8, ?8)",
        params![id, kind.as_str(), title, dest.to_string_lossy(), name, mime, meta.len() as i64, now],
    );
    if let Err(e) = res {
        let _ = std::fs::remove_file(&dest);
        return Err(e.into());
    }
    get(conn, id)
}

// ------------------------------------------------------------- clarify

/// Moves an inbox item out of the inbox. `create_target` runs in the same
/// transaction; it creates the task/project and returns its id (or `None`
/// for outcomes without a target). If it fails, nothing is changed.
pub fn clarify<F>(
    conn: &mut Connection,
    id: &str,
    outcome: Outcome,
    now: i64,
    create_target: F,
) -> Result<InboxItem, InboxError>
where
    F: FnOnce(&Transaction, &InboxItem) -> Result<Option<String>, InboxError>,
{
    let tx = conn.transaction()?;
    let item = get(&tx, id)?;
    if item.deleted_at.is_some() {
        return Err(InboxError::NotFound);
    }
    if item.status != "inbox" {
        return Err(InboxError::Invalid("Already clarified"));
    }
    let target = create_target(&tx, &item)?;
    tx.execute(
        "UPDATE inbox_item
            SET status = 'clarified', outcome = ?2, target_id = ?3, clarified_at = ?4, updated_at = ?4
          WHERE id = ?1",
        params![id, outcome.as_str(), target, now],
    )?;
    let out = get(&tx, id)?;
    tx.commit()?;
    Ok(out)
}

// ------------------------------------------------------ trash / restore

pub fn trash(conn: &Connection, id: &str, now: i64) -> Result<(), InboxError> {
    let n = conn.execute(
        "UPDATE inbox_item SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )?;
    if n == 0 {
        Err(InboxError::NotFound)
    } else {
        Ok(())
    }
}

pub fn restore(conn: &Connection, id: &str, now: i64) -> Result<(), InboxError> {
    let n = conn.execute(
        "UPDATE inbox_item SET deleted_at = NULL, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NOT NULL",
        params![id, now],
    )?;
    if n == 0 {
        Err(InboxError::NotFound)
    } else {
        Ok(())
    }
}

// ----------------------------------------------------------- validation

/// Fields the clarify form can send, validated before anything is written.
pub struct ClarifyFields<'a> {
    pub outcome: Outcome,
    pub action_text: Option<&'a str>,
    pub due_date: Option<&'a str>,
    pub estimate_min: Option<i64>,
    pub waiting_for: Option<&'a str>,
}

fn days_in_month(y: i32, m: u32) -> u32 {
    match m {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        _ => {
            if (y % 4 == 0 && y % 100 != 0) || y % 400 == 0 {
                29
            } else {
                28
            }
        }
    }
}

/// "YYYY-MM-DD", real calendar date.
pub fn is_valid_due_date(s: &str) -> bool {
    let b = s.as_bytes();
    if b.len() != 10 || b[4] != b'-' || b[7] != b'-' {
        return false;
    }
    let digits = |r: std::ops::Range<usize>| s[r].chars().all(|c| c.is_ascii_digit());
    if !(digits(0..4) && digits(5..7) && digits(8..10)) {
        return false;
    }
    let (y, m, d): (i32, u32, u32) = (
        s[0..4].parse().unwrap(),
        s[5..7].parse().unwrap(),
        s[8..10].parse().unwrap(),
    );
    (1..=12).contains(&m) && d >= 1 && d <= days_in_month(y, m) && y >= 1970
}

pub fn validate_clarify(f: &ClarifyFields) -> Result<(), InboxError> {
    let text = f.action_text.map(str::trim).unwrap_or("");
    if f.outcome.needs_text() {
        if text.is_empty() {
            return Err(InboxError::Invalid("Write the next action first"));
        }
        if text.chars().count() > MAX_TITLE_CHARS {
            return Err(InboxError::Invalid("The text is too long"));
        }
    }
    if f.outcome == Outcome::WaitingFor {
        let w = f.waiting_for.map(str::trim).unwrap_or("");
        if w.is_empty() {
            return Err(InboxError::Invalid("Who are you waiting for?"));
        }
        if w.chars().count() > MAX_WAITING_FOR_CHARS {
            return Err(InboxError::Invalid("The name is too long"));
        }
    }
    if let Some(d) = f.due_date.filter(|d| !d.is_empty()) {
        if !is_valid_due_date(d) {
            return Err(InboxError::Invalid("Use a valid date"));
        }
    }
    if let Some(e) = f.estimate_min {
        if !(1..=1440).contains(&e) {
            return Err(InboxError::Invalid("Estimate must be 1 to 1440 minutes"));
        }
    }
    Ok(())
}

// ----------------------------------------------------------------- tests

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn db() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch(include_str!("../../migrations/0003_inbox_item.sql"))
            .unwrap();
        c
    }

    fn tmp(name: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("dem-inbox-test-{name}"));
        let _ = fs::remove_dir_all(&p);
        fs::create_dir_all(&p).unwrap();
        p
    }

    fn q() -> ListQuery {
        ListQuery::default()
    }

    #[test]
    fn text_first_line_is_title_rest_is_note() {
        let c = db();
        let it = create_text(&c, "a", "  Call dentist\n\n  ask about Friday  ", 100).unwrap();
        assert_eq!(it.title, "Call dentist");
        assert_eq!(it.note.as_deref(), Some("ask about Friday"));
        assert_eq!(
            (it.kind, it.status.as_str(), it.captured_at),
            (Kind::Text, "inbox", 100)
        );
    }

    #[test]
    fn text_single_line_has_no_note() {
        let c = db();
        assert_eq!(create_text(&c, "a", "Buy milk", 1).unwrap().note, None);
    }

    #[test]
    fn text_rejects_empty_and_too_long() {
        let c = db();
        assert!(matches!(
            create_text(&c, "a", "  \n ", 1),
            Err(InboxError::Invalid(_))
        ));
        let long = "x".repeat(MAX_TITLE_CHARS + 1);
        assert!(matches!(
            create_text(&c, "b", &long, 1),
            Err(InboxError::Invalid(_))
        ));
        assert_eq!(count_open(&c).unwrap(), 0);
    }

    #[test]
    fn list_sorts_and_filters() {
        let c = db();
        create_text(&c, "1", "first", 100).unwrap();
        create_text(&c, "2", "second", 200).unwrap();
        let ids = |v: Vec<InboxItem>| v.into_iter().map(|i| i.id).collect::<Vec<_>>();
        assert_eq!(ids(list(&c, &q()).unwrap()), ["2", "1"]);
        assert_eq!(
            ids(list(
                &c,
                &ListQuery {
                    sort: Sort::Oldest,
                    ..q()
                }
            )
            .unwrap()),
            ["1", "2"]
        );
        assert!(
            list(
                &c,
                &ListQuery {
                    kind: Some(Kind::Voice),
                    ..q()
                }
            )
            .unwrap()
            .is_empty()
        );
        assert_eq!(
            ids(list(
                &c,
                &ListQuery {
                    kind: Some(Kind::Text),
                    ..q()
                }
            )
            .unwrap())
            .len(),
            2
        );
    }

    #[test]
    fn search_matches_title_and_note_and_escapes_wildcards() {
        let c = db();
        create_text(&c, "1", "Pay invoice\nfor the 100% plan", 1).unwrap();
        create_text(&c, "2", "snake_case rename", 2).unwrap();
        create_text(&c, "3", "plain", 3).unwrap();
        let find = |s: &str| {
            list(
                &c,
                &ListQuery {
                    search: Some(s.into()),
                    ..q()
                },
            )
            .unwrap()
            .len()
        };
        assert_eq!(find("invoice"), 1);
        assert_eq!(find("100%"), 1); // % is literal
        assert_eq!(find("%"), 1);
        assert_eq!(find("e_c"), 1); // _ is literal
        assert_eq!(find("a_e"), 0);
        assert_eq!(find("  "), 3); // blank search = no filter
    }

    #[test]
    fn trashed_and_clarified_leave_the_inbox() {
        let mut c = db();
        create_text(&c, "1", "a", 1).unwrap();
        create_text(&c, "2", "b", 2).unwrap();
        create_text(&c, "3", "c", 3).unwrap();
        trash(&c, "1", 10).unwrap();
        clarify(&mut c, "2", Outcome::Reference, 11, |_, _| Ok(None)).unwrap();
        assert_eq!(count_open(&c).unwrap(), 1);
        restore(&c, "1", 12).unwrap();
        assert_eq!(count_open(&c).unwrap(), 2);
    }

    #[test]
    fn trash_and_restore_report_not_found() {
        let c = db();
        assert!(matches!(trash(&c, "nope", 1), Err(InboxError::NotFound)));
        create_text(&c, "1", "a", 1).unwrap();
        assert!(matches!(restore(&c, "1", 2), Err(InboxError::NotFound)));
        trash(&c, "1", 3).unwrap();
        assert!(matches!(trash(&c, "1", 4), Err(InboxError::NotFound)));
        assert_eq!(get(&c, "1").unwrap().deleted_at, Some(3));
    }

    #[test]
    fn clarify_records_outcome_and_target() {
        let mut c = db();
        create_text(&c, "1", "Write report", 1).unwrap();
        let it = clarify(&mut c, "1", Outcome::NextAction, 50, |_, item| {
            assert_eq!(item.title, "Write report");
            Ok(Some("task-1".into()))
        })
        .unwrap();
        assert_eq!(
            (
                it.status.as_str(),
                it.outcome,
                it.target_id.as_deref(),
                it.clarified_at
            ),
            (
                "clarified",
                Some(Outcome::NextAction),
                Some("task-1"),
                Some(50)
            )
        );
    }

    #[test]
    fn clarify_rolls_back_when_target_fails() {
        let mut c = db();
        create_text(&c, "1", "x", 1).unwrap();
        let r = clarify(&mut c, "1", Outcome::NextAction, 50, |tx, _| {
            tx.execute("UPDATE inbox_item SET title = 'changed' WHERE id = '1'", [])
                .unwrap();
            Err(InboxError::Invalid("boom"))
        });
        assert!(r.is_err());
        let it = get(&c, "1").unwrap();
        assert_eq!(
            (it.status.as_str(), it.title.as_str(), it.outcome),
            ("inbox", "x", None)
        );
    }

    #[test]
    fn clarify_twice_or_trashed_is_refused() {
        let mut c = db();
        create_text(&c, "1", "x", 1).unwrap();
        create_text(&c, "2", "y", 1).unwrap();
        clarify(&mut c, "1", Outcome::Done, 2, |_, _| Ok(None)).unwrap();
        assert!(matches!(
            clarify(&mut c, "1", Outcome::Done, 3, |_, _| Ok(None)),
            Err(InboxError::Invalid(_))
        ));
        trash(&c, "2", 4).unwrap();
        assert!(matches!(
            clarify(&mut c, "2", Outcome::Done, 5, |_, _| Ok(None)),
            Err(InboxError::NotFound)
        ));
        assert!(matches!(
            clarify(&mut c, "zz", Outcome::Done, 5, |_, _| Ok(None)),
            Err(InboxError::NotFound)
        ));
    }

    #[test]
    fn file_capture_copies_and_classifies() {
        let c = db();
        let dir = tmp("file");
        let pdf = dir.join("Contract v2.pdf");
        let png = dir.join("shot.PNG");
        fs::write(&pdf, b"pdf").unwrap();
        fs::write(&png, b"png").unwrap();
        let store = dir.join("store");

        let f = create_file(&c, "f1", &store, &pdf, 5).unwrap();
        assert_eq!(
            (
                f.kind,
                f.file_name.as_deref(),
                f.file_mime.as_deref(),
                f.file_size
            ),
            (
                Kind::File,
                Some("Contract v2.pdf"),
                Some("application/pdf"),
                Some(3)
            )
        );
        assert_eq!(f.title, "Contract v2.pdf");
        assert_eq!(fs::read(store.join("f1.pdf")).unwrap(), b"pdf");
        assert_eq!(
            f.file_path.as_deref(),
            Some(store.join("f1.pdf").to_str().unwrap())
        );

        let i = create_file(&c, "f2", &store, &png, 6).unwrap();
        assert_eq!(i.kind, Kind::Image);
        assert!(store.join("f2.PNG").exists());
        assert_eq!(
            list(
                &c,
                &ListQuery {
                    kind: Some(Kind::Image),
                    ..q()
                }
            )
            .unwrap()
            .len(),
            1
        );
        assert_eq!(
            list(
                &c,
                &ListQuery {
                    search: Some("contract".into()),
                    ..q()
                }
            )
            .unwrap()
            .len(),
            1
        );
    }

    #[test]
    fn file_capture_rejects_bad_sources_and_duplicates() {
        let c = db();
        let dir = tmp("file-bad");
        let store = dir.join("store");
        assert!(matches!(
            create_file(&c, "a", &store, &dir, 1),
            Err(InboxError::Invalid(_))
        )); // folder
        assert!(matches!(
            create_file(&c, "a", &store, &dir.join("missing"), 1),
            Err(InboxError::Io(_))
        ));

        let big = dir.join("big.bin");
        fs::File::create(&big)
            .unwrap()
            .set_len(MAX_FILE_BYTES + 1)
            .unwrap(); // sparse
        assert!(matches!(
            create_file(&c, "b", &store, &big, 1),
            Err(InboxError::Invalid(_))
        ));
        assert!(!store.join("b.bin").exists());

        let ok = dir.join("ok.txt");
        fs::write(&ok, b"hi").unwrap();
        create_file(&c, "c", &store, &ok, 1).unwrap();
        assert!(matches!(
            create_file(&c, "c", &store, &ok, 2),
            Err(InboxError::Invalid(_))
        ));
        assert!(store.join("c.txt").exists()); // first copy untouched
        assert_eq!(count_open(&c).unwrap(), 1);
    }

    #[test]
    fn odd_extensions_are_not_used_in_stored_name() {
        let c = db();
        let dir = tmp("ext");
        let f = dir.join("a.we ird");
        fs::write(&f, b"x").unwrap();
        let it = create_file(&c, "e1", &dir.join("s"), &f, 1).unwrap();
        assert!(dir.join("s").join("e1").exists());
        assert_eq!(it.file_name.as_deref(), Some("a.we ird"));
    }

    #[test]
    fn due_date_validation() {
        for ok in ["2026-12-06", "2028-02-29", "2026-01-31"] {
            assert!(is_valid_due_date(ok), "{ok}");
        }
        for no in [
            "2026-02-29",
            "2026-13-01",
            "2026-00-10",
            "2026-12-32",
            "26-12-06",
            "2026/12/06",
            "2026-1-06",
            "",
            "abcd-ef-gh",
            "1969-12-31",
        ] {
            assert!(!is_valid_due_date(no), "{no}");
        }
    }

    #[test]
    fn clarify_validation() {
        let f = |outcome, text, due, est, who| ClarifyFields {
            outcome,
            action_text: text,
            due_date: due,
            estimate_min: est,
            waiting_for: who,
        };
        assert!(
            validate_clarify(&f(
                Outcome::NextAction,
                Some("Call Sam"),
                Some("2026-12-24"),
                Some(25),
                None
            ))
            .is_ok()
        );
        assert!(validate_clarify(&f(Outcome::NextAction, Some("  "), None, None, None)).is_err());
        assert!(validate_clarify(&f(Outcome::Project, None, None, None, None)).is_err());
        assert!(
            validate_clarify(&f(Outcome::WaitingFor, Some("Quote"), None, None, None)).is_err()
        );
        assert!(
            validate_clarify(&f(
                Outcome::WaitingFor,
                Some("Quote"),
                None,
                None,
                Some("Lena")
            ))
            .is_ok()
        );
        assert!(validate_clarify(&f(Outcome::Reference, None, None, None, None)).is_ok());
        assert!(
            validate_clarify(&f(
                Outcome::NextAction,
                Some("x"),
                Some("2026-02-30"),
                None,
                None
            ))
            .is_err()
        );
        assert!(validate_clarify(&f(Outcome::NextAction, Some("x"), Some(""), None, None)).is_ok());
        assert!(validate_clarify(&f(Outcome::NextAction, Some("x"), None, Some(0), None)).is_err());
        assert!(
            validate_clarify(&f(Outcome::NextAction, Some("x"), None, Some(1441), None)).is_err()
        );
    }
}
