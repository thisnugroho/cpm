mod clipboard;
mod commands;
mod db;
mod error;
mod models;

#[cfg(not(target_os = "macos"))]
compile_error!("CPM v0.1 hanya mendukung macOS (PRD §16).");

use std::sync::Arc;

use tauri::{Emitter, Manager};

use crate::clipboard::pasteboard::{Pasteboard, SystemPasteboard};
use crate::clipboard::watcher::{self, Config, Monitor};
use crate::commands::{AppState, EVENT_CLIPS_CHANGED};
use crate::db::Db;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let db = Arc::new(Db::open(&dir.join("cpm.db"))?);
            let monitor = Arc::new(Monitor::default());
            let pasteboard: Arc<dyn Pasteboard> = Arc::new(SystemPasteboard);
            let config = Config::default();

            let handle = app.handle().clone();
            watcher::spawn(
                pasteboard.clone(),
                monitor.clone(),
                db.clone(),
                config.clone(),
                move || {
                    if let Err(e) = handle.emit(EVENT_CLIPS_CHANGED, ()) {
                        log::warn!("emit {EVENT_CLIPS_CHANGED}: {e}");
                    }
                },
            )?;

            app.manage(AppState {
                db,
                monitor,
                pasteboard,
                config,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_clips,
            commands::copy_clip,
            commands::delete_clip,
            commands::clear_history,
            commands::set_monitoring,
            commands::get_monitoring,
            commands::list_pinboards,
            commands::create_pinboard,
            commands::update_pinboard,
            commands::delete_pinboard,
            commands::add_to_pinboard,
        ])
        .run(tauri::generate_context!())
        .expect("error while running CPM");
}
