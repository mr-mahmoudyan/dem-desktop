mod commands;
mod db;
mod error;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        // keep any `.plugin(...)` lines your template had here
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let database = db::Db::open(&dir.join("dem.db"))?;
            app.manage(database);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::tasks::task_create,
            commands::tasks::task_list,
            commands::tasks::task_set_status,
            commands::tasks::task_delete,
            commands::sessions::pomodoro_state,
            commands::sessions::session_start,
            commands::sessions::session_pause,
            commands::sessions::session_resume,
            commands::sessions::session_finish,
        ])
        .run(tauri::generate_context!())
        .expect("error while running DEM");
}