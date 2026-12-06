use serde::Deserialize;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};

use crate::db::inbox::{self, ClarifyFields, InboxError, InboxItem, ListQuery, Outcome};
use crate::db::{projects, tasks, Db};
use crate::error::AppError;

fn now_ms() -> i64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis() as i64
}
fn new_id() -> String { uuid::Uuid::now_v7().to_string() }

fn ui<T>(r: Result<T, InboxError>) -> Result<T, String> {
    r.map_err(|e| { eprintln!("inbox: {e}"); e.ui_message().to_string() })
}

#[tauri::command]
pub fn inbox_list(db: State<'_, Arc<Db>>, query: Option<ListQuery>) -> Result<Vec<InboxItem>, String> {
    ui(db.with_error(|c| inbox::list(c, &query.unwrap_or_default())))
}

#[tauri::command]
pub fn inbox_count(db: State<'_, Arc<Db>>) -> Result<i64, String> {
    ui(db.with_error(|c| inbox::count_open(c)))
}

#[tauri::command]
pub fn inbox_capture_text(db: State<'_, Arc<Db>>, text: String) -> Result<InboxItem, String> {
    let id = new_id();
    ui(db.with_error(|c| inbox::create_text(c, &id, &text, now_ms())))
}

#[tauri::command]
pub fn inbox_capture_file(app: AppHandle, db: State<'_, Arc<Db>>, source_path: String) -> Result<InboxItem, String> {
    let dir: PathBuf = app.path().app_data_dir().map_err(|_| "Could not find data folder")?.join("inbox_files");
    let id = new_id();
    ui(db.with_error(|c| inbox::create_file(c, &id, &dir, &PathBuf::from(source_path), now_ms())))
}

#[tauri::command]
pub fn inbox_trash(db: State<'_, Arc<Db>>, id: String) -> Result<(), String> {
    ui(db.with_error(|c| inbox::trash(c, &id, now_ms())))
}

#[tauri::command]
pub fn inbox_restore(db: State<'_, Arc<Db>>, id: String) -> Result<(), String> {
    ui(db.with_error(|c| inbox::restore(c, &id, now_ms())))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClarifyInput {
    pub id: String,
    pub outcome: Outcome,
    pub action_text: Option<String>,
    pub project_id: Option<String>,
    pub estimate_min: Option<i64>,
    pub due_date: Option<String>,
    pub waiting_for: Option<String>,
    #[serde(default)] pub important: bool,
    #[serde(default)] pub urgent: bool,
}

#[tauri::command]
pub fn inbox_clarify(db: State<'_, Arc<Db>>, input: ClarifyInput) -> Result<InboxItem, String> {
    ui(inbox::validate_clarify(&ClarifyFields {
        outcome: input.outcome,
        action_text: input.action_text.as_deref(),
        due_date: input.due_date.as_deref(),
        estimate_min: input.estimate_min,
        waiting_for: input.waiting_for.as_deref(),
    }))?;

    let now = now_ms();
    ui(db.with_error(|c| inbox::clarify(c, &input.id, input.outcome, now, |tx, item| {
        let text = input.action_text.as_deref().unwrap_or("").trim();
        match input.outcome {
            Outcome::NextAction | Outcome::WaitingFor => {
                let mut notes = item.note.clone().unwrap_or_default();
                if let Some(estimate) = input.estimate_min {
                    if !notes.is_empty() { notes.push_str("\n\n"); }
                    notes.push_str(&format!("Estimate: {estimate} minutes"));
                }
                if input.outcome == Outcome::WaitingFor {
                    let waiting = input.waiting_for.as_deref().unwrap_or("").trim();
                    if !notes.is_empty() { notes.push_str("\n\n"); }
                    notes.push_str("Waiting for: ");
                    notes.push_str(waiting);
                }
                let task = tasks::insert_in_tx(tx, tasks::NewTask {
                    title: text.to_owned(),
                    notes,
                    status: Some(if input.outcome == Outcome::WaitingFor { tasks::TaskStatus::Waiting } else { tasks::TaskStatus::Next }),
                    project_id: input.project_id.clone(),
                    due_date: input.due_date.clone(),
                    important: input.important,
                    urgent: input.urgent,
                }, new_id(), now).map_err(app_error_to_inbox)?;
                Ok(Some(task.id))
            }
            Outcome::Project => {
                let project = projects::insert_in_tx(tx, text, new_id(), now).map_err(app_error_to_inbox)?;
                Ok(Some(project.id))
            }
            Outcome::Reference | Outcome::MaybeOneDay | Outcome::Done => Ok(None),
        }
    })))
}

fn app_error_to_inbox(error: AppError) -> InboxError {
    match error {
        AppError::Db(error) => InboxError::Db(error),
        AppError::NotFound => InboxError::NotFound,
        AppError::Invalid(_) => InboxError::Invalid("Could not create the task"),
        AppError::Internal => InboxError::Invalid("Could not save. Try again"),
    }
}
