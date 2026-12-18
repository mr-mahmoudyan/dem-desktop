mod chime;
mod commands;
mod db;
mod error;
mod next_actions_window;
mod popover;
mod popover_logic;
mod quick_capture;
mod session_guard;
mod session_watch;
mod tray;

use std::sync::Arc;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // Starting DEM a second time just brings the first window back. It must be
    // the first plugin. This also rescues a hidden window on desktops without
    // tray support.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if db::gtd::quick::wants_capture(&argv) {
                let _ = quick_capture::show(app);
            } else {
                tray::show_main(app);
            }
        }));
    }

    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let database = Arc::new(db::Db::open(&dir.join("dem.db"))?);
            app.manage(database.clone());
            commands::trash::spawn_maintenance(app.handle().clone());
            session_watch::start(app.handle().clone(), database.clone());

            tray::setup(app)?;
            quick_capture::build_tray(app.handle())?;
            if db::gtd::quick::wants_capture(&std::env::args().collect::<Vec<_>>()) {
                let _ = quick_capture::show(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != tray::MAIN {
                return;
            }
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                if tray::timer_is_active(app) {
                    // A session is running: keep it going in the background.
                    api.prevent_close();
                    let _ = window.hide();
                    tray::show_mini(app);
                } else {
                    app.exit(0);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::tasks::task_create,
            commands::tasks::task_list,
            commands::tasks::task_list_for_project,
            commands::tasks::task_set_status,
            commands::tasks::task_delete,
            commands::projects::project_create,
            commands::projects::project_list,
            commands::projects::project_rows,
            commands::projects::project_detail,
            commands::projects::project_add,
            commands::projects::project_update,
            commands::projects::project_set_status,
            commands::projects::project_trash,
            commands::projects::project_task_add,
            commands::inbox::inbox_list,
            commands::inbox::inbox_count,
            commands::inbox::inbox_capture_text,
            commands::inbox::inbox_capture_file,
            commands::inbox::inbox_trash,
            commands::inbox::inbox_restore,
            commands::inbox::inbox_clarify,
            commands::next_actions::next_list,
            commands::next_actions::next_done_list,
            commands::next_actions::next_count,
            commands::next_actions::next_finish,
            commands::next_actions::next_reopen,
            commands::next_actions::next_set_quadrant,
            commands::next_actions::next_update,
            commands::next_actions::next_back_to_inbox,
            commands::next_actions::someday_list,
            commands::next_actions::next_move_to_next,
            commands::next_actions::subtask_list,
            commands::next_actions::subtask_add,
            commands::next_actions::subtask_set_done,
            commands::next_actions::subtask_rename,
            commands::next_actions::subtask_delete,
            commands::trash::trash_list,
            commands::habits::habit_list,
            commands::habits::habit_add,
            commands::habits::habit_update,
            commands::habits::habit_set_steps,
            commands::habits::habit_check,
            commands::habits::habit_trash,
            commands::trash::trash_restore,
            commands::trash::trash_delete_now,
            commands::trash::trash_empty,
            commands::trash::task_trash,
            commands::notes::note_list,
            commands::notes::note_get,
            commands::notes::note_create,
            commands::notes::note_update,
            commands::notes::note_trash,
            commands::notes::folder_list,
            commands::notes::folder_create,
            commands::notes::folder_rename,
            commands::notes::folder_delete,
            commands::notes::tag_list,
            commands::notes::note_attach,
            commands::notes::note_detach,
            commands::waiting::waiting_list,
            commands::waiting::waiting_due_count,
            commands::waiting::waiting_create,
            commands::waiting::waiting_update,
            commands::waiting::waiting_received,
            commands::waiting::waiting_reopen,
            commands::waiting::waiting_snooze,
            commands::waiting::follow_up_list,
            commands::waiting::follow_up_log,
            commands::waiting::follow_up_delete,
            commands::sessions::pomodoro_state,
            commands::sessions::session_start,
            commands::sessions::session_pause,
            commands::sessions::session_resume,
            commands::sessions::session_extend,
            commands::settings::setting_all,
            commands::settings::setting_set,
            commands::settings::set_native_labels,
            commands::sessions::session_finish,
            commands::stats::focus_stats,
            tray::timer_snapshot,
            tray::timer_snapshot_get,
            tray::show_main_window,
            tray::quit_app,
            tray::set_floating_visible,
            popover::show_popover,
            popover::hide_popover,
            popover::open_main_at,
            popover::open_quick_capture,
            next_actions_window::show_next_actions_window,
            next_actions_window::hide_next_actions_window,
            quick_capture::quick_capture_text,
            quick_capture::quick_capture_files,
            quick_capture::hide_quick_capture,
        ])
        .build(tauri::generate_context!())
        .expect("error while running DEM")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                let store = app.state::<Arc<db::Db>>();
                session_watch::freeze_on_quit(store.as_ref());
            }
        });
}
