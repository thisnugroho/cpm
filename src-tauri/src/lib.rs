mod clipboard;
mod commands;
mod db;
mod error;
mod models;
mod panel;
mod paste;
mod tray;

#[cfg(not(target_os = "macos"))]
compile_error!("CPM v0.1 hanya mendukung macOS (PRD §16).");

use std::sync::Arc;

use tauri::{Emitter, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::clipboard::pasteboard::{Pasteboard, SystemPasteboard};
use crate::clipboard::watcher::{self, Config, Monitor};
use crate::commands::{AppState, EVENT_CLIPS_CHANGED};
use crate::db::Db;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Registered first, as the plugin requires. A second launch only opens the running panel.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            panel::show(app);
        }))
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        panel::toggle(app);
                    }
                })
                .build(),
        )
        .setup(|app| {
            // No Dock icon and no Cmd+Tab entry; the menu bar icon replaces both.
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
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
            app.manage(panel::PanelState::default());

            panel::init(app.handle())?;
            tray::init(app)?;
            let toggle = Shortcut::new(Some(Modifiers::SUPER | Modifiers::SHIFT), Code::KeyV);
            let registered = match app.global_shortcut().register(toggle) {
                Ok(()) => true,
                Err(e) => {
                    log::error!("register ⌘⇧V: {e}");
                    false
                }
            };
            app.manage(commands::ShortcutStatus { registered });
            // Show once at launch so starting CPM visibly does something.
            panel::show(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_clips,
            commands::copy_clip,
            commands::hide_panel,
            commands::delete_clip,
            commands::clear_history,
            commands::set_monitoring,
            commands::get_monitoring,
            commands::get_shortcut_registered,
            commands::list_pinboards,
            commands::create_pinboard,
            commands::update_pinboard,
            commands::delete_pinboard,
            commands::add_to_pinboard,
            commands::move_to_pinboard,
        ])
        .run(tauri::generate_context!())
        .expect("error while running CPM");
}
