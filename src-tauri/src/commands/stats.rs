use std::sync::Arc;
use tauri::State;

use crate::db::{
    Db,
    stats::{self, FocusStats, StatsQuery},
};
use crate::error::AppError;

#[tauri::command]
pub async fn focus_stats(
    db: State<'_, Arc<Db>>,
    query: StatsQuery,
) -> Result<FocusStats, AppError> {
    db.with(|c| stats::focus_stats(c, &query))
}
