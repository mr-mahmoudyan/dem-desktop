use std::sync::Arc;
use tauri::State;

use crate::db::gtd::GtdError;
use crate::db::gtd::habits::{self, Habit, HabitEdit, HabitStep, NewHabit, StepInput};
use crate::db::{Db, new_id, now_ms};

fn ids_for(n: usize) -> Vec<String> {
    (0..n).map(|_| new_id()).collect()
}

#[tauri::command]
pub fn habit_list(db: State<'_, Arc<Db>>) -> Result<Vec<Habit>, GtdError> {
    db.with_error(|c| habits::list(c))
}

#[tauri::command]
pub fn habit_add(db: State<'_, Arc<Db>>, input: NewHabit) -> Result<Habit, GtdError> {
    let step_ids = ids_for(input.steps.len());
    db.with_error(|c| habits::create(c, &new_id(), &step_ids, &input, now_ms()))
}

#[tauri::command]
pub fn habit_update(db: State<'_, Arc<Db>>, id: String, edit: HabitEdit) -> Result<(), GtdError> {
    db.with_error(|c| habits::update(c, &id, &edit, now_ms()))
}

#[tauri::command]
pub fn habit_set_steps(
    db: State<'_, Arc<Db>>,
    id: String,
    steps: Vec<StepInput>,
) -> Result<Vec<HabitStep>, GtdError> {
    let step_ids = ids_for(steps.len());
    db.with_error(|c| habits::set_steps(c, &id, &steps, &step_ids, now_ms()))
}

#[tauri::command]
pub fn habit_check(
    db: State<'_, Arc<Db>>,
    id: String,
    day: String,
    done: bool,
    today: String,
) -> Result<(), GtdError> {
    db.with_error(|c| habits::set_check(c, &id, &day, done, &today, now_ms()))
}

#[tauri::command]
pub fn habit_trash(db: State<'_, Arc<Db>>, id: String) -> Result<(), GtdError> {
    db.with_error(|c| habits::trash(c, &id, now_ms()))
}
