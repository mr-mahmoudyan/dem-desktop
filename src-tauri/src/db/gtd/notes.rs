//! Reference: notes with folders, tags, pin, project link and file attachments.

use rusqlite::{Connection, OptionalExtension, Row, params, params_from_iter, types::Value};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

use super::{GtdError, MAX_NOTES_CHARS, MAX_TITLE_CHARS, Result, check_len, like, project_exists};

pub const MAX_FOLDER_CHARS: usize = 100;
pub const MAX_TAG_CHARS: usize = 40;
pub const MAX_TAGS: usize = 20;
pub const MAX_FILE_BYTES: u64 = 200 * 1024 * 1024;

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NoteRow {
    pub id: String,
    pub title: String,
    /// First ~120 characters of the body on one line.
    pub preview: String,
    pub folder_id: Option<String>,
    pub project_id: Option<String>,
    pub project_title: Option<String>,
    pub pinned: bool,
    pub tags: Vec<String>,
    pub attachment_count: i64,
    pub updated_at: i64,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Attachment {
    pub id: String,
    pub file_name: String,
    pub file_mime: String,
    pub file_size: i64,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NoteDetail {
    #[serde(flatten)]
    pub row: NoteRow,
    pub body: String,
    pub attachments: Vec<Attachment>,
}

#[derive(Deserialize, Clone, Debug, Default, PartialEq, Eq)]
#[serde(tag = "kind", content = "value", rename_all = "snake_case")]
pub enum Scope {
    #[default]
    All,
    Pinned,
    Folder(String),
    Tag(String),
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct NoteQuery {
    pub scope: Scope,
    pub search: Option<String>,
}

const SELECT: &str =
    "SELECT n.id, n.title, n.body, n.folder_id, n.project_id, p.title, n.pinned, n.updated_at,
    (SELECT COUNT(*) FROM note_attachment a WHERE a.note_id = n.id)
  FROM note n LEFT JOIN project p ON p.id = n.project_id AND p.deleted_at IS NULL";

fn preview(body: &str) -> String {
    let one: String = body.split_whitespace().collect::<Vec<_>>().join(" ");
    one.chars().take(120).collect()
}

fn tags_of(conn: &Connection, note_id: &str) -> Result<Vec<String>> {
    let mut stmt = conn.prepare("SELECT tag FROM note_tag WHERE note_id = ?1 ORDER BY tag")?;
    let rows = stmt.query_map([note_id], |r| r.get::<_, String>(0))?;
    Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
}

/// Returns the row and the full body.
fn read(conn: &Connection, r: &Row<'_>) -> Result<(NoteRow, String)> {
    let id: String = r.get(0)?;
    let body: String = r.get(2)?;
    let row = NoteRow {
        title: r.get(1)?,
        preview: preview(&body),
        folder_id: r.get(3)?,
        project_id: r.get(4)?,
        project_title: r.get(5)?,
        pinned: r.get::<_, i64>(6)? != 0,
        tags: tags_of(conn, &id)?,
        updated_at: r.get(7)?,
        attachment_count: r.get(8)?,
        id,
    };
    Ok((row, body))
}

fn fetch(
    conn: &Connection,
    where_sql: &str,
    args: Vec<Value>,
    order: &str,
) -> Result<Vec<(NoteRow, String)>> {
    let sql = format!("{SELECT} WHERE n.deleted_at IS NULL AND {where_sql} ORDER BY {order}");
    let mut stmt = conn.prepare(&sql)?;
    let mut rows = stmt.query(params_from_iter(args))?;
    let mut out = Vec::new();
    while let Some(r) = rows.next()? {
        out.push(read(conn, r)?);
    }
    Ok(out)
}

pub fn list(conn: &Connection, q: &NoteQuery) -> Result<Vec<NoteRow>> {
    let mut sql = "1 = 1".to_string();
    let mut args: Vec<Value> = Vec::new();
    match &q.scope {
        Scope::All => {}
        Scope::Pinned => sql.push_str(" AND n.pinned = 1"),
        Scope::Folder(f) => {
            args.push(f.clone().into());
            sql.push_str(&format!(" AND n.folder_id = ?{}", args.len()));
        }
        Scope::Tag(t) => {
            args.push(t.trim().to_lowercase().into());
            sql.push_str(&format!(
                " AND EXISTS (SELECT 1 FROM note_tag g WHERE g.note_id = n.id AND g.tag = ?{})",
                args.len()
            ));
        }
    }
    if let Some(s) = q.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        args.push(like(s).into());
        let n = args.len();
        sql.push_str(&format!(
            " AND (n.title LIKE ?{n} ESCAPE '\\' OR n.body LIKE ?{n} ESCAPE '\\'
                  OR EXISTS (SELECT 1 FROM note_tag g WHERE g.note_id = n.id AND g.tag LIKE ?{n} ESCAPE '\\'))"));
    }
    Ok(fetch(
        conn,
        &sql,
        args,
        "n.pinned DESC, n.updated_at DESC, n.id DESC",
    )?
    .into_iter()
    .map(|(r, _)| r)
    .collect())
}

pub fn get(conn: &Connection, id: &str) -> Result<NoteDetail> {
    let (row, body) = fetch(conn, "n.id = ?1", vec![id.to_string().into()], "n.id")?
        .into_iter()
        .next()
        .ok_or(GtdError::NotFound)?;
    Ok(NoteDetail {
        row,
        body,
        attachments: attachments(conn, id)?,
    })
}

pub fn attachments(conn: &Connection, note_id: &str) -> Result<Vec<Attachment>> {
    let mut stmt = conn.prepare(
        "SELECT id, file_name, file_mime, file_size FROM note_attachment WHERE note_id = ?1 ORDER BY created_at, id")?;
    let rows = stmt.query_map([note_id], |r| {
        Ok(Attachment {
            id: r.get(0)?,
            file_name: r.get(1)?,
            file_mime: r.get(2)?,
            file_size: r.get(3)?,
        })
    })?;
    Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
}

// ----------------------------------------------------- folders, tags

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: String,
    pub name: String,
    pub note_count: i64,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
pub struct TagCount {
    pub tag: String,
    pub count: i64,
}

pub fn folders(conn: &Connection) -> Result<Vec<Folder>> {
    let mut stmt = conn.prepare(
        "SELECT f.id, f.name, (SELECT COUNT(*) FROM note n WHERE n.folder_id = f.id AND n.deleted_at IS NULL)
           FROM note_folder f ORDER BY f.name COLLATE NOCASE, f.id")?;
    let rows = stmt.query_map([], |r| {
        Ok(Folder {
            id: r.get(0)?,
            name: r.get(1)?,
            note_count: r.get(2)?,
        })
    })?;
    Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
}

pub fn tag_counts(conn: &Connection) -> Result<Vec<TagCount>> {
    let mut stmt = conn.prepare(
        "SELECT g.tag, COUNT(*) FROM note_tag g JOIN note n ON n.id = g.note_id AND n.deleted_at IS NULL
          GROUP BY g.tag ORDER BY g.tag")?;
    let rows = stmt.query_map([], |r| {
        Ok(TagCount {
            tag: r.get(0)?,
            count: r.get(1)?,
        })
    })?;
    Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
}

fn folder_name(name: &str) -> Result<&str> {
    let n = name.trim();
    if n.is_empty() {
        return Err(GtdError::Invalid("Name the folder"));
    }
    check_len(n, MAX_FOLDER_CHARS, "The folder name is too long")?;
    Ok(n)
}

pub fn folder_create(conn: &Connection, id: &str, name: &str, now: i64) -> Result<Folder> {
    let name = folder_name(name)?;
    let dup: i64 = conn.query_row(
        "SELECT COUNT(*) FROM note_folder WHERE name = ?1 COLLATE NOCASE",
        [name],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(GtdError::Invalid("A folder with this name already exists"));
    }
    conn.execute(
        "INSERT INTO note_folder (id, name, created_at) VALUES (?1, ?2, ?3)",
        params![id, name, now],
    )?;
    Ok(Folder {
        id: id.into(),
        name: name.into(),
        note_count: 0,
    })
}

pub fn folder_rename(conn: &Connection, id: &str, name: &str) -> Result<()> {
    let name = folder_name(name)?;
    let dup: i64 = conn.query_row(
        "SELECT COUNT(*) FROM note_folder WHERE name = ?1 COLLATE NOCASE AND id <> ?2",
        params![name, id],
        |r| r.get(0),
    )?;
    if dup > 0 {
        return Err(GtdError::Invalid("A folder with this name already exists"));
    }
    let n = conn.execute(
        "UPDATE note_folder SET name = ?2 WHERE id = ?1",
        params![id, name],
    )?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

/// Deletes the folder only. Its notes move to "All notes".
pub fn folder_delete(conn: &Connection, id: &str) -> Result<()> {
    conn.execute(
        "UPDATE note SET folder_id = NULL WHERE folder_id = ?1",
        [id],
    )?;
    let n = conn.execute("DELETE FROM note_folder WHERE id = ?1", [id])?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

fn clean_tags(tags: &[String]) -> Result<Vec<String>> {
    let mut out: Vec<String> = Vec::new();
    for t in tags {
        let t = t.trim().trim_start_matches('#').trim().to_lowercase();
        if t.is_empty() {
            continue;
        }
        check_len(&t, MAX_TAG_CHARS, "A tag is too long")?;
        if !out.contains(&t) {
            out.push(t);
        }
    }
    if out.len() > MAX_TAGS {
        return Err(GtdError::Invalid("Too many tags"));
    }
    Ok(out)
}

// ----------------------------------------------------------- notes

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct NoteEdit {
    pub title: String,
    pub body: String,
    pub folder_id: Option<String>,
    pub project_id: Option<String>,
    pub pinned: bool,
    pub tags: Vec<String>,
}

fn validate(
    conn: &Connection,
    e: &NoteEdit,
) -> Result<(Option<String>, Option<String>, Vec<String>)> {
    check_len(&e.title, MAX_TITLE_CHARS, "The title is too long")?;
    check_len(&e.body, MAX_NOTES_CHARS, "The note is too long")?;
    let folder = e
        .folder_id
        .as_deref()
        .filter(|f| !f.is_empty())
        .map(String::from);
    if let Some(f) = &folder {
        let n: i64 =
            conn.query_row("SELECT COUNT(*) FROM note_folder WHERE id = ?1", [f], |r| {
                r.get(0)
            })?;
        if n == 0 {
            return Err(GtdError::Invalid("That folder no longer exists"));
        }
    }
    let project = e
        .project_id
        .as_deref()
        .filter(|p| !p.is_empty())
        .map(String::from);
    if let Some(p) = &project {
        project_exists(conn, p)?;
    }
    Ok((folder, project, clean_tags(&e.tags)?))
}

fn write_tags(conn: &Connection, id: &str, tags: &[String]) -> Result<()> {
    conn.execute("DELETE FROM note_tag WHERE note_id = ?1", [id])?;
    for t in tags {
        conn.execute(
            "INSERT INTO note_tag (note_id, tag) VALUES (?1, ?2)",
            params![id, t],
        )?;
    }
    Ok(())
}

/// Works with a `&Transaction` too. An empty title is allowed (a new note starts blank).
pub fn create(conn: &Connection, id: &str, e: &NoteEdit, now: i64) -> Result<()> {
    let (folder, project, tags) = validate(conn, e)?;
    conn.execute(
        "INSERT INTO note (id, title, body, folder_id, project_id, pinned, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
        params![id, e.title.trim(), e.body, folder, project, e.pinned, now],
    )?;
    write_tags(conn, id, &tags)
}

pub fn update(conn: &Connection, id: &str, e: &NoteEdit, now: i64) -> Result<NoteDetail> {
    let (folder, project, tags) = validate(conn, e)?;
    let n = conn.execute(
        "UPDATE note SET title = ?2, body = ?3, folder_id = ?4, project_id = ?5, pinned = ?6, updated_at = ?7
          WHERE id = ?1 AND deleted_at IS NULL",
        params![id, e.title.trim(), e.body, folder, project, e.pinned, now],
    )?;
    if n == 0 {
        return Err(GtdError::NotFound);
    }
    write_tags(conn, id, &tags)?;
    get(conn, id)
}

pub fn trash(conn: &Connection, id: &str, now: i64) -> Result<()> {
    let n = conn.execute(
        "UPDATE note SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )?;
    if n == 0 {
        Err(GtdError::NotFound)
    } else {
        Ok(())
    }
}

// ------------------------------------------------------- attachments

pub struct StoredFile {
    pub path: String,
    pub name: String,
    pub mime: &'static str,
    pub size: i64,
}

fn mime_for(ext: &str) -> &'static str {
    match ext.to_ascii_lowercase().as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "pdf" => "application/pdf",
        "txt" | "md" => "text/plain",
        "csv" => "text/csv",
        "json" => "application/json",
        "zip" => "application/zip",
        _ => "application/octet-stream",
    }
}

/// Copies `source` to `files_dir/<id>[.ext]`. Refuses folders, big files and existing targets.
pub fn store_file(files_dir: &Path, id: &str, source: &Path) -> Result<StoredFile> {
    let meta = std::fs::metadata(source)?;
    if !meta.is_file() {
        return Err(GtdError::Invalid("Pick a file, not a folder"));
    }
    if meta.len() > MAX_FILE_BYTES {
        return Err(GtdError::Invalid("File is too large (200 MB max)"));
    }
    let ext = source
        .extension()
        .and_then(|e| e.to_str())
        .filter(|e| !e.is_empty() && e.len() <= 10 && e.chars().all(|c| c.is_ascii_alphanumeric()));
    let name = source
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .ok_or(GtdError::Invalid("Invalid file name"))?;
    std::fs::create_dir_all(files_dir)?;
    let mut dest: PathBuf = files_dir.join(id);
    if let Some(e) = ext {
        dest.set_extension(e);
    }
    if dest.exists() {
        return Err(GtdError::Invalid("Duplicate item"));
    }
    std::fs::copy(source, &dest)?;
    Ok(StoredFile {
        path: dest.to_string_lossy().into_owned(),
        name,
        mime: mime_for(ext.unwrap_or("")),
        size: meta.len() as i64,
    })
}

/// Links an already stored file (used when an inbox item becomes a note).
pub fn link_file(
    conn: &Connection,
    id: &str,
    note_id: &str,
    path: &str,
    name: &str,
    mime: &str,
    size: i64,
    now: i64,
) -> Result<()> {
    conn.execute(
        "INSERT INTO note_attachment (id, note_id, file_path, file_name, file_mime, file_size, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![id, note_id, path, name, mime, size, now],
    )?;
    Ok(())
}

pub fn attach_file(
    conn: &Connection,
    id: &str,
    note_id: &str,
    files_dir: &Path,
    source: &Path,
    now: i64,
) -> Result<Attachment> {
    let n: i64 = conn.query_row(
        "SELECT COUNT(*) FROM note WHERE id = ?1 AND deleted_at IS NULL",
        [note_id],
        |r| r.get(0),
    )?;
    if n == 0 {
        return Err(GtdError::NotFound);
    }
    let f = store_file(files_dir, id, source)?;
    if let Err(e) = link_file(conn, id, note_id, &f.path, &f.name, f.mime, f.size, now) {
        let _ = std::fs::remove_file(&f.path);
        return Err(e);
    }
    conn.execute(
        "UPDATE note SET updated_at = ?2 WHERE id = ?1",
        params![note_id, now],
    )?;
    Ok(Attachment {
        id: id.into(),
        file_name: f.name,
        file_mime: f.mime.into(),
        file_size: f.size,
    })
}

/// Absolute path for "open file"; None if the attachment does not exist.
pub fn attachment_path(conn: &Connection, id: &str) -> Result<Option<String>> {
    Ok(conn
        .query_row(
            "SELECT file_path FROM note_attachment WHERE id = ?1",
            [id],
            |r| r.get(0),
        )
        .optional()?)
}

/// Removes the row; deletes the stored file only if nothing else points at it.
pub fn detach_file(conn: &Connection, id: &str) -> Result<()> {
    let path = attachment_path(conn, id)?.ok_or(GtdError::NotFound)?;
    conn.execute("DELETE FROM note_attachment WHERE id = ?1", [id])?;
    super::trash::release_file(conn, &path);
    Ok(())
}

// -------------------------------------------------------------- tests

#[cfg(test)]
mod tests {
    use super::super::testutil::{db, project};
    use super::*;
    use std::fs;

    fn edit(title: &str, body: &str) -> NoteEdit {
        NoteEdit {
            title: title.into(),
            body: body.into(),
            folder_id: None,
            project_id: None,
            pinned: false,
            tags: vec![],
        }
    }
    fn ids(v: Vec<NoteRow>) -> Vec<String> {
        v.into_iter().map(|n| n.id).collect()
    }
    fn tmp(name: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("dem-notes-test-{name}"));
        let _ = fs::remove_dir_all(&p);
        fs::create_dir_all(&p).unwrap();
        p
    }

    #[test]
    fn create_get_and_preview() {
        let c = db();
        project(&c, "p1", "Website");
        let mut e = edit("  Wifi codes ", "Line one\n\n   line   two\tend");
        e.project_id = Some("p1".into());
        e.tags = vec!["#Home".into(), "home".into(), " Router ".into(), "".into()];
        create(&c, "n1", &e, 10).unwrap();
        let d = get(&c, "n1").unwrap();
        assert_eq!(
            (
                d.row.title.as_str(),
                d.row.preview.as_str(),
                d.row.project_title.as_deref()
            ),
            ("Wifi codes", "Line one line two end", Some("Website"))
        );
        assert_eq!(d.row.tags, ["home", "router"]); // normalized, deduped, sorted
        assert_eq!(d.body, "Line one\n\n   line   two\tend");
        assert_eq!(preview(&"x".repeat(500)).chars().count(), 120);
    }

    #[test]
    fn blank_new_note_is_allowed_but_limits_apply() {
        let c = db();
        create(&c, "n1", &edit("", ""), 1).unwrap();
        assert!(matches!(
            create(&c, "n2", &edit(&"x".repeat(MAX_TITLE_CHARS + 1), ""), 1),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            create(&c, "n3", &edit("t", &"x".repeat(MAX_NOTES_CHARS + 1)), 1),
            Err(GtdError::Invalid(_))
        ));
        let too_many = NoteEdit {
            tags: (0..21).map(|i| format!("t{i}")).collect(),
            ..edit("t", "")
        };
        assert!(matches!(
            create(&c, "n4", &too_many, 1),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            create(
                &c,
                "n5",
                &NoteEdit {
                    folder_id: Some("ghost".into()),
                    ..edit("t", "")
                },
                1
            ),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            create(
                &c,
                "n6",
                &NoteEdit {
                    project_id: Some("ghost".into()),
                    ..edit("t", "")
                },
                1
            ),
            Err(GtdError::Invalid(_))
        ));
        assert_eq!(list(&c, &NoteQuery::default()).unwrap().len(), 1);
    }

    #[test]
    fn list_scopes_search_and_order() {
        let c = db();
        folder_create(&c, "f1", "Home", 1).unwrap();
        create(
            &c,
            "a",
            &NoteEdit {
                folder_id: Some("f1".into()),
                tags: vec!["wifi".into()],
                ..edit("Router", "password in drawer")
            },
            10,
        )
        .unwrap();
        create(
            &c,
            "b",
            &NoteEdit {
                pinned: true,
                ..edit("Passport", "renew by May")
            },
            20,
        )
        .unwrap();
        create(&c, "c", &edit("100% plan", "x_y"), 30).unwrap();
        let ls = |scope: Scope, s: Option<&str>| {
            ids(list(
                &c,
                &NoteQuery {
                    scope,
                    search: s.map(Into::into),
                },
            )
            .unwrap())
        };
        assert_eq!(ls(Scope::All, None), ["b", "c", "a"]); // pinned first, then newest
        assert_eq!(ls(Scope::Pinned, None), ["b"]);
        assert_eq!(ls(Scope::Folder("f1".into()), None), ["a"]);
        assert_eq!(ls(Scope::Tag(" WiFi ".into()), None), ["a"]);
        assert_eq!(ls(Scope::All, Some("drawer")), ["a"]);
        assert_eq!(ls(Scope::All, Some("wifi")), ["a"]); // matches tags
        assert_eq!(ls(Scope::All, Some("%")), ["c"]);
        assert_eq!(ls(Scope::All, Some("x_y")), ["c"]);
        assert_eq!(ls(Scope::All, Some("zzz")), Vec::<String>::new());
    }

    #[test]
    fn update_replaces_tags_and_bumps_time() {
        let c = db();
        create(
            &c,
            "a",
            &NoteEdit {
                tags: vec!["old".into()],
                ..edit("A", "body")
            },
            10,
        )
        .unwrap();
        let d = update(
            &c,
            "a",
            &NoteEdit {
                tags: vec!["new".into()],
                pinned: true,
                ..edit("A2", "body2")
            },
            50,
        )
        .unwrap();
        assert_eq!(
            (
                d.row.title.as_str(),
                d.row.tags.clone(),
                d.row.pinned,
                d.row.updated_at
            ),
            ("A2", vec!["new".to_string()], true, 50)
        );
        assert!(matches!(
            update(&c, "zz", &edit("x", ""), 1),
            Err(GtdError::NotFound)
        ));
        assert!(tag_counts(&c).unwrap().iter().all(|t| t.tag != "old"));
    }

    #[test]
    fn folders_crud_and_counts() {
        let c = db();
        folder_create(&c, "f1", " Home ", 1).unwrap();
        assert!(matches!(
            folder_create(&c, "f2", "home", 2),
            Err(GtdError::Invalid(_))
        )); // case-insensitive duplicate
        assert!(matches!(
            folder_create(&c, "f3", "  ", 2),
            Err(GtdError::Invalid(_))
        ));
        folder_create(&c, "f2", "Work", 2).unwrap();
        create(
            &c,
            "a",
            &NoteEdit {
                folder_id: Some("f1".into()),
                ..edit("A", "")
            },
            1,
        )
        .unwrap();
        create(
            &c,
            "b",
            &NoteEdit {
                folder_id: Some("f1".into()),
                ..edit("B", "")
            },
            1,
        )
        .unwrap();
        trash(&c, "b", 5).unwrap();
        assert_eq!(
            folders(&c)
                .unwrap()
                .iter()
                .map(|f| (f.name.as_str(), f.note_count))
                .collect::<Vec<_>>(),
            [("Home", 1), ("Work", 0)]
        );
        folder_rename(&c, "f2", "Office").unwrap();
        assert!(matches!(
            folder_rename(&c, "f2", "home"),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            folder_rename(&c, "zz", "x"),
            Err(GtdError::NotFound)
        ));
        folder_delete(&c, "f1").unwrap();
        assert!(get(&c, "a").unwrap().row.folder_id.is_none()); // note survives
        assert!(matches!(folder_delete(&c, "f1"), Err(GtdError::NotFound)));
    }

    #[test]
    fn tag_counts_ignore_trashed_notes() {
        let c = db();
        create(
            &c,
            "a",
            &NoteEdit {
                tags: vec!["x".into(), "y".into()],
                ..edit("A", "")
            },
            1,
        )
        .unwrap();
        create(
            &c,
            "b",
            &NoteEdit {
                tags: vec!["x".into()],
                ..edit("B", "")
            },
            1,
        )
        .unwrap();
        assert_eq!(
            tag_counts(&c).unwrap(),
            [
                TagCount {
                    tag: "x".into(),
                    count: 2
                },
                TagCount {
                    tag: "y".into(),
                    count: 1
                }
            ]
        );
        trash(&c, "b", 5).unwrap();
        assert_eq!(tag_counts(&c).unwrap()[0].count, 1);
    }

    #[test]
    fn trash_hides_and_restore_returns() {
        let c = db();
        create(&c, "a", &edit("A", ""), 1).unwrap();
        trash(&c, "a", 5).unwrap();
        assert!(list(&c, &NoteQuery::default()).unwrap().is_empty());
        assert!(matches!(get(&c, "a"), Err(GtdError::NotFound)));
        assert!(matches!(trash(&c, "a", 6), Err(GtdError::NotFound)));
        super::super::trash::restore(&c, super::super::trash::TrashKind::Note, "a", 7).unwrap();
        assert_eq!(list(&c, &NoteQuery::default()).unwrap().len(), 1);
    }

    #[test]
    fn attachments_copy_link_and_detach() {
        let c = db();
        let dir = tmp("attach");
        let src = dir.join("Passport scan.PDF");
        fs::write(&src, b"pdf!").unwrap();
        let store = dir.join("store");
        create(&c, "n1", &edit("Passport", ""), 1).unwrap();

        let a = attach_file(&c, "a1", "n1", &store, &src, 9).unwrap();
        assert_eq!(
            (a.file_name.as_str(), a.file_mime.as_str(), a.file_size),
            ("Passport scan.PDF", "application/pdf", 4)
        );
        assert_eq!(fs::read(store.join("a1.PDF")).unwrap(), b"pdf!");
        let d = get(&c, "n1").unwrap();
        assert_eq!(
            (
                d.attachments.len(),
                d.row.attachment_count,
                d.row.updated_at
            ),
            (1, 1, 9)
        );
        assert!(
            attachment_path(&c, "a1")
                .unwrap()
                .unwrap()
                .ends_with("a1.PDF")
        );

        assert!(matches!(
            attach_file(&c, "a2", "ghost", &store, &src, 1),
            Err(GtdError::NotFound)
        ));
        assert!(matches!(
            attach_file(&c, "a3", "n1", &store, &dir, 1),
            Err(GtdError::Invalid(_))
        )); // folder
        assert!(matches!(
            attach_file(&c, "a1", "n1", &store, &src, 1),
            Err(GtdError::Invalid(_))
        )); // duplicate id
        assert!(store.join("a1.PDF").exists());

        detach_file(&c, "a1").unwrap();
        assert!(!store.join("a1.PDF").exists());
        assert!(matches!(detach_file(&c, "a1"), Err(GtdError::NotFound)));
    }

    #[test]
    fn detach_keeps_a_file_still_used_elsewhere() {
        let c = db();
        let dir = tmp("shared");
        let f = dir.join("shared.txt");
        fs::write(&f, b"x").unwrap();
        create(&c, "n1", &edit("A", ""), 1).unwrap();
        create(&c, "n2", &edit("B", ""), 1).unwrap();
        let path = f.to_string_lossy().into_owned();
        link_file(&c, "a1", "n1", &path, "shared.txt", "text/plain", 1, 1).unwrap();
        link_file(&c, "a2", "n2", &path, "shared.txt", "text/plain", 1, 1).unwrap();
        detach_file(&c, "a1").unwrap();
        assert!(f.exists());
        detach_file(&c, "a2").unwrap();
        assert!(!f.exists());
    }
}
