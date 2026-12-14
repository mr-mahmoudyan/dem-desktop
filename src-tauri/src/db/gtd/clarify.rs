//! Inbox "Clarify": turns an inbox item into a task, waiting item, project or a plain outcome.
//! One transaction: either the new record and the inbox update both happen, or nothing does.

use rusqlite::{Connection, params};
use serde::Deserialize;

use super::Result;
use super::next_actions::{self, Initial, NewTaskRow, Quadrant};
use super::notes::{self, NoteEdit};
use super::waiting::{self, NewWaiting};
use crate::db::inbox::{self, ClarifyFields, InboxItem, Outcome};

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ClarifyRequest {
    pub id: String,
    pub outcome: Outcome,
    pub action_text: Option<String>,
    pub project_id: Option<String>,
    pub estimate_min: Option<i64>,
    pub due_date: Option<String>,
    pub waiting_for: Option<String>,
    #[serde(default)]
    pub important: bool,
    #[serde(default)]
    pub urgent: bool,
}

/// The form has two toggles. Touching neither leaves the task unsorted in the matrix.
pub fn quadrant_from_toggles(important: bool, urgent: bool) -> Quadrant {
    match (important, urgent) {
        (true, true) => Quadrant::DoFirst,
        (true, false) => Quadrant::Schedule,
        (false, true) => Quadrant::Delegate,
        (false, false) => Quadrant::Unsorted,
    }
}

fn non_empty(o: &Option<String>) -> Option<String> {
    o.as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
}

/// A reference note carries the item's title, its text, and (for files and images) the stored file.
fn note_from_item(
    conn: &Connection,
    item: &InboxItem,
    note_id: &str,
    project_id: Option<String>,
    new_id: &mut impl FnMut() -> String,
    now: i64,
) -> Result<()> {
    notes::create(
        conn,
        note_id,
        &NoteEdit {
            title: item.title.clone(),
            body: item.note.clone().unwrap_or_default(),
            folder_id: None,
            project_id,
            pinned: false,
            tags: vec![],
        },
        now,
    )?;
    if let (Some(path), Some(name)) = (&item.file_path, &item.file_name) {
        notes::link_file(
            conn,
            &new_id(),
            note_id,
            path,
            name,
            item.file_mime
                .as_deref()
                .unwrap_or("application/octet-stream"),
            item.file_size.unwrap_or(0),
            now,
        )?;
    }
    Ok(())
}

/// Items clarified as Reference before notes existed get their note now. Safe to run repeatedly.
pub fn backfill_reference_notes(
    conn: &mut Connection,
    now: i64,
    mut new_id: impl FnMut() -> String,
) -> Result<usize> {
    let ids: Vec<String> = {
        let mut stmt = conn.prepare(
            "SELECT id FROM inbox_item
              WHERE status = 'clarified' AND outcome = 'reference' AND target_id IS NULL AND deleted_at IS NULL")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.collect::<std::result::Result<Vec<_>, _>>()?
    };
    for id in &ids {
        let tx = conn.transaction()?;
        let item = inbox::get(&tx, id)?;
        let note_id = new_id();
        note_from_item(&tx, &item, &note_id, None, &mut new_id, now)?;
        tx.execute(
            "UPDATE inbox_item SET target_id = ?2 WHERE id = ?1",
            params![id, note_id],
        )?;
        tx.commit()?;
    }
    Ok(ids.len())
}

pub fn clarify_item(
    conn: &mut Connection,
    req: &ClarifyRequest,
    now: i64,
    mut new_id: impl FnMut() -> String,
) -> Result<InboxItem> {
    inbox::validate_clarify(&ClarifyFields {
        outcome: req.outcome,
        action_text: req.action_text.as_deref(),
        due_date: req.due_date.as_deref(),
        estimate_min: req.estimate_min,
        waiting_for: req.waiting_for.as_deref(),
    })?;

    inbox::clarify(conn, &req.id, req.outcome, now, |tx, item| {
        let text = non_empty(&req.action_text).unwrap_or_else(|| item.title.clone());
        let notes = item.note.clone().unwrap_or_default();
        match req.outcome {
            Outcome::NextAction | Outcome::MaybeOneDay => {
                let id = new_id();
                let (quadrant, initial) = if req.outcome == Outcome::NextAction {
                    (
                        quadrant_from_toggles(req.important, req.urgent),
                        Initial::Next,
                    )
                } else {
                    (Quadrant::Unsorted, Initial::Someday)
                };
                next_actions::create_task(
                    tx,
                    &id,
                    &NewTaskRow {
                        title: text,
                        notes,
                        project_id: req.project_id.clone(),
                        due_date: non_empty(&req.due_date),
                        estimate_min: req.estimate_min,
                        quadrant,
                        initial,
                    },
                    now,
                )?;
                Ok(Some(id))
            }
            Outcome::WaitingFor => {
                let id = new_id();
                // The form's "Due" field is the follow-up date for a waiting item.
                waiting::create(
                    tx,
                    &id,
                    &NewWaiting {
                        what: text,
                        person: req.waiting_for.clone().unwrap_or_default(),
                        project_id: req.project_id.clone(),
                        channel: None,
                        asked_on: None,
                        follow_up_on: non_empty(&req.due_date),
                        note: Some(notes),
                    },
                    now,
                )?;
                Ok(Some(id))
            }
            Outcome::Project => {
                let id = new_id();
                tx.execute(
                    "INSERT INTO project (id, title, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)",
                    params![id, text, now],
                )?;
                Ok(Some(id))
            }
            Outcome::Reference => {
                let id = new_id();
                note_from_item(tx, item, &id, non_empty(&req.project_id), &mut new_id, now)?;
                Ok(Some(id))
            }
            Outcome::Done => Ok(None),
        }
    })
}

#[cfg(test)]
mod tests {
    use super::super::GtdError;
    use super::super::testutil::{db, project};
    use super::*;

    fn req(id: &str, outcome: Outcome) -> ClarifyRequest {
        ClarifyRequest {
            id: id.into(),
            outcome,
            action_text: None,
            project_id: None,
            estimate_min: None,
            due_date: None,
            waiting_for: None,
            important: false,
            urgent: false,
        }
    }
    fn ids() -> impl FnMut() -> String {
        let mut n = 0;
        move || {
            n += 1;
            format!("new{n}")
        }
    }
    fn count(c: &Connection, sql: &str) -> i64 {
        c.query_row(sql, [], |r| r.get(0)).unwrap()
    }

    #[test]
    fn next_action_creates_a_task_with_the_form_values() {
        let mut c = db();
        project(&c, "p1", "Website");
        inbox::create_text(&c, "i1", "call dentist\nabout friday", 1).unwrap();
        let r = ClarifyRequest {
            action_text: Some("  Call the dentist about Friday @phone ".into()),
            project_id: Some("p1".into()),
            estimate_min: Some(15),
            due_date: Some("2026-12-24".into()),
            important: true,
            urgent: false,
            ..req("i1", Outcome::NextAction)
        };
        let item = clarify_item(&mut c, &r, 50, ids()).unwrap();
        assert_eq!(
            (
                item.status.as_str(),
                item.outcome,
                item.target_id.as_deref(),
                item.clarified_at
            ),
            (
                "clarified",
                Some(Outcome::NextAction),
                Some("new1"),
                Some(50)
            )
        );
        let t = next_actions::get_row(&c, "new1").unwrap();
        assert_eq!(
            (
                t.title.as_str(),
                t.notes.as_str(),
                t.status.as_str(),
                t.project_title.as_deref(),
                t.estimate_min,
                t.due_date.as_deref(),
                t.quadrant
            ),
            (
                "Call the dentist about Friday @phone",
                "about friday",
                "next",
                Some("Website"),
                Some(15),
                Some("2026-12-24"),
                Quadrant::Schedule
            )
        );
        assert_eq!(inbox::count_open(&c).unwrap(), 0);
    }

    #[test]
    fn toggles_map_to_quadrants() {
        assert_eq!(quadrant_from_toggles(true, true), Quadrant::DoFirst);
        assert_eq!(quadrant_from_toggles(true, false), Quadrant::Schedule);
        assert_eq!(quadrant_from_toggles(false, true), Quadrant::Delegate);
        assert_eq!(quadrant_from_toggles(false, false), Quadrant::Unsorted);
    }

    #[test]
    fn waiting_for_creates_a_waiting_item_with_follow_up_date() {
        let mut c = db();
        inbox::create_text(&c, "i1", "quote", 1).unwrap();
        let r = ClarifyRequest {
            action_text: Some("Send the quote".into()),
            waiting_for: Some(" Lena ".into()),
            due_date: Some("2026-12-10".into()),
            ..req("i1", Outcome::WaitingFor)
        };
        let item = clarify_item(&mut c, &r, 50, ids()).unwrap();
        assert_eq!(item.target_id.as_deref(), Some("new1"));
        let w = waiting::get_row(&c, "new1", "2026-12-06").unwrap();
        assert_eq!(
            (
                w.what.as_str(),
                w.person.as_str(),
                w.follow_up_on.as_deref()
            ),
            ("Send the quote", "Lena", Some("2026-12-10"))
        );
        assert!(
            next_actions::list_next(&c, &Default::default())
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn maybe_one_day_creates_a_someday_task_titled_like_the_item() {
        let mut c = db();
        inbox::create_text(&c, "i1", "Learn pottery", 1).unwrap();
        clarify_item(&mut c, &req("i1", Outcome::MaybeOneDay), 50, ids()).unwrap();
        let t = next_actions::get_row(&c, "new1").unwrap();
        assert_eq!(
            (t.title.as_str(), t.status.as_str(), t.quadrant),
            ("Learn pottery", "someday", Quadrant::Unsorted)
        );
        assert_eq!(
            next_actions::list_someday(&c, &Default::default())
                .unwrap()
                .len(),
            1
        );
    }

    #[test]
    fn project_outcome_creates_a_project() {
        let mut c = db();
        inbox::create_text(&c, "i1", "Redo the website", 1).unwrap();
        let r = ClarifyRequest {
            action_text: Some("Redo the website".into()),
            ..req("i1", Outcome::Project)
        };
        let item = clarify_item(&mut c, &r, 50, ids()).unwrap();
        assert_eq!(item.target_id.as_deref(), Some("new1"));
        let title: String = c
            .query_row("SELECT title FROM project WHERE id = 'new1'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(title, "Redo the website");
    }

    #[test]
    fn done_creates_nothing() {
        let mut c = db();
        inbox::create_text(&c, "i1", "pay bill", 1).unwrap();
        let a = clarify_item(&mut c, &req("i1", Outcome::Done), 5, ids()).unwrap();
        assert_eq!((a.target_id, a.outcome), (None, Some(Outcome::Done)));
        assert_eq!(
            count(
                &c,
                "SELECT (SELECT COUNT(*) FROM task) + (SELECT COUNT(*) FROM note)"
            ),
            0
        );
        assert_eq!(inbox::count_open(&c).unwrap(), 0);
    }

    #[test]
    fn reference_creates_a_note_with_text() {
        let mut c = db();
        inbox::create_text(&c, "i1", "Wifi password\nin the kitchen drawer", 1).unwrap();
        let item = clarify_item(&mut c, &req("i1", Outcome::Reference), 6, ids()).unwrap();
        assert_eq!(
            (item.outcome, item.target_id.as_deref()),
            (Some(Outcome::Reference), Some("new1"))
        );
        let n = notes::get(&c, "new1").unwrap();
        assert_eq!(
            (n.row.title.as_str(), n.body.as_str(), n.attachments.len()),
            ("Wifi password", "in the kitchen drawer", 0)
        );
        assert_eq!(count(&c, "SELECT COUNT(*) FROM task"), 0);
    }

    #[test]
    fn reference_from_a_file_links_the_stored_file() {
        let mut c = db();
        let dir = std::env::temp_dir().join("dem-clarify-test-ref");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let src = dir.join("Lease.pdf");
        std::fs::write(&src, b"pdf").unwrap();
        let item = inbox::create_file(&c, "i1", &dir.join("store"), &src, 1).unwrap();
        clarify_item(&mut c, &req("i1", Outcome::Reference), 6, ids()).unwrap();
        let n = notes::get(&c, "new1").unwrap();
        assert_eq!(n.attachments.len(), 1);
        assert_eq!(
            (
                n.attachments[0].file_name.as_str(),
                n.attachments[0].file_mime.as_str(),
                n.attachments[0].file_size
            ),
            ("Lease.pdf", "application/pdf", 3)
        );
        assert_eq!(notes::attachment_path(&c, "new2").unwrap(), item.file_path);
    }

    #[test]
    fn reference_failure_rolls_back() {
        let mut c = db();
        inbox::create_text(&c, "i1", "x", 1).unwrap();
        let r = ClarifyRequest {
            project_id: Some("ghost".into()),
            ..req("i1", Outcome::Reference)
        };
        assert!(clarify_item(&mut c, &r, 5, ids()).is_err());
        assert_eq!(
            (
                inbox::count_open(&c).unwrap(),
                count(&c, "SELECT COUNT(*) FROM note")
            ),
            (1, 0)
        );
    }

    #[test]
    fn backfill_turns_old_reference_items_into_notes_once() {
        let mut c = db();
        inbox::create_text(&c, "i1", "Old ref\ndetails", 1).unwrap();
        inbox::create_text(&c, "i2", "Another", 1).unwrap();
        inbox::create_text(&c, "i3", "Trashed ref", 1).unwrap();
        inbox::create_text(&c, "i4", "Open item", 1).unwrap();
        // clarified before notes existed: outcome set, no target
        c.execute_batch("UPDATE inbox_item SET status='clarified', outcome='reference', clarified_at=5 WHERE id IN ('i1','i2','i3');
                         UPDATE inbox_item SET deleted_at = 9 WHERE id = 'i3'").unwrap();
        assert_eq!(backfill_reference_notes(&mut c, 50, ids()).unwrap(), 2);
        assert_eq!(notes::get(&c, "new1").unwrap().body, "details");
        assert_eq!(
            count(
                &c,
                "SELECT COUNT(*) FROM inbox_item WHERE outcome = 'reference' AND target_id IS NOT NULL"
            ),
            2
        );
        assert_eq!(backfill_reference_notes(&mut c, 51, ids()).unwrap(), 0); // idempotent
        assert_eq!(count(&c, "SELECT COUNT(*) FROM note"), 2);
        assert_eq!(inbox::count_open(&c).unwrap(), 1);
    }

    #[test]
    fn invalid_input_changes_nothing() {
        let mut c = db();
        inbox::create_text(&c, "i1", "x", 1).unwrap();
        for bad in [
            ClarifyRequest {
                action_text: Some("  ".into()),
                ..req("i1", Outcome::NextAction)
            },
            ClarifyRequest {
                action_text: Some("ok".into()),
                due_date: Some("2026-02-30".into()),
                ..req("i1", Outcome::NextAction)
            },
            ClarifyRequest {
                action_text: Some("ok".into()),
                ..req("i1", Outcome::WaitingFor)
            }, // no person
            ClarifyRequest {
                action_text: Some("ok".into()),
                estimate_min: Some(0),
                ..req("i1", Outcome::NextAction)
            },
        ] {
            assert!(clarify_item(&mut c, &bad, 5, ids()).is_err());
        }
        assert_eq!(
            (
                inbox::count_open(&c).unwrap(),
                count(&c, "SELECT COUNT(*) FROM task")
            ),
            (1, 0)
        );
    }

    #[test]
    fn a_failing_target_rolls_everything_back() {
        let mut c = db();
        inbox::create_text(&c, "i1", "x", 1).unwrap();
        let r = ClarifyRequest {
            action_text: Some("ok".into()),
            project_id: Some("ghost".into()),
            ..req("i1", Outcome::NextAction)
        };
        assert!(matches!(
            clarify_item(&mut c, &r, 5, ids()),
            Err(GtdError::Invalid(_))
        ));
        assert_eq!(
            (
                inbox::count_open(&c).unwrap(),
                count(&c, "SELECT COUNT(*) FROM task")
            ),
            (1, 0)
        );
        let w = ClarifyRequest {
            action_text: Some("ok".into()),
            waiting_for: Some("Lena".into()),
            project_id: Some("ghost".into()),
            ..req("i1", Outcome::WaitingFor)
        };
        assert!(clarify_item(&mut c, &w, 5, ids()).is_err());
        assert_eq!(
            count(
                &c,
                "SELECT (SELECT COUNT(*) FROM task) + (SELECT COUNT(*) FROM waiting_info)"
            ),
            0
        );
    }

    #[test]
    fn clarifying_twice_or_a_missing_item_is_refused() {
        let mut c = db();
        inbox::create_text(&c, "i1", "x", 1).unwrap();
        clarify_item(&mut c, &req("i1", Outcome::Done), 5, ids()).unwrap();
        assert!(matches!(
            clarify_item(&mut c, &req("i1", Outcome::Done), 6, ids()),
            Err(GtdError::Invalid(_))
        ));
        assert!(matches!(
            clarify_item(&mut c, &req("zz", Outcome::Done), 6, ids()),
            Err(GtdError::NotFound)
        ));
    }

    #[test]
    fn request_deserializes_from_the_ui_shape() {
        // quick buttons send only id and outcome
        let r: ClarifyRequest =
            serde_json::from_str(r#"{"id":"i","outcome":"reference"}"#).unwrap();
        assert_eq!(
            (r.outcome, r.important, r.urgent, r.action_text),
            (Outcome::Reference, false, false, None)
        );
        let r: ClarifyRequest = serde_json::from_str(
            r#"{"id":"i","outcome":"waiting_for","actionText":"Quote","waitingFor":"Lena","dueDate":"2026-12-10","estimateMin":15,"projectId":"p","important":true}"#).unwrap();
        assert_eq!(
            (
                r.outcome,
                r.waiting_for.as_deref(),
                r.estimate_min,
                r.important
            ),
            (Outcome::WaitingFor, Some("Lena"), Some(15), true)
        );
    }

    #[test]
    fn errors_serialize_as_plain_sanitized_strings() {
        assert_eq!(
            serde_json::to_string(&GtdError::Invalid("Write the next action first")).unwrap(),
            r#""Write the next action first""#
        );
        assert_eq!(
            serde_json::to_string(&GtdError::NotFound).unwrap(),
            r#""Item not found""#
        );
        let db_err = GtdError::Db(rusqlite::Error::InvalidQuery);
        assert_eq!(
            serde_json::to_string(&db_err).unwrap(),
            r#""Could not save. Try again""#
        );
    }
}
