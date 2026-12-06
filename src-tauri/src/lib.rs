mod clipboard;
mod commands;
mod db;
mod error;
mod images;
mod models;
mod panel;
mod paste;
mod shortcut;
mod tray;

#[cfg(not(target_os = "macos"))]
compile_error!("CPM v0.1 hanya mendukung macOS (PRD §16).");

use std::sync::Arc;

use tauri::{Emitter, Manager};
use tauri_plugin_global_shortcut::ShortcutState;

use crate::clipboard::pasteboard::{Pasteboard, SystemPasteboard};
use crate::clipboard::watcher::{self, Config, Monitor};
use crate::commands::{AppState, EVENT_CLIPS_CHANGED};
use crate::db::Db;
use crate::images::ImageStore;

/// Custom URL scheme that serves image clip files to the panel: `cpm-image://localhost/<name>`.
const IMAGE_SCHEME: &str = "cpm-image";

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
        .register_asynchronous_uri_scheme_protocol(IMAGE_SCHEME, |ctx, request, responder| {
            let images = ctx.app_handle().state::<AppState>().images.clone();
            let name = request.uri().path().trim_start_matches('/').to_owned();
            tauri::async_runtime::spawn_blocking(move || {
                responder.respond(image_response(&images, &name));
            });
        })
        .setup(|app| {
            // No Dock icon and no Cmd+Tab entry; the menu bar icon replaces both.
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let db = Arc::new(Db::open(&dir.join("cpm.db"))?);
            let monitor = Arc::new(Monitor::default());
            let pasteboard: Arc<dyn Pasteboard> = Arc::new(SystemPasteboard);
            let config = Config::default();
            let images = ImageStore::new(dir.join("images"))?;

            let handle = app.handle().clone();
            watcher::spawn(
                pasteboard.clone(),
                monitor.clone(),
                db.clone(),
                images.clone(),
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
                images,
                config,
            });
            app.manage(panel::PanelState::default());

            panel::init(app.handle())?;
            tray::init(app)?;
            shortcut::init(app.handle());
            // Show once at launch so starting CPM visibly does something.
            panel::show(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_clips,
            commands::copy_clip,
            commands::hide_panel,
            commands::set_panel_expanded,
            commands::delete_clip,
            commands::set_clip_title,
            commands::clear_history,
            commands::set_monitoring,
            commands::get_monitoring,
            commands::get_settings,
            commands::set_shortcut,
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

/// Only names `ImageStore` writes are served; anything else is a 404.
fn image_response(images: &ImageStore, name: &str) -> tauri::http::Response<Vec<u8>> {
    use tauri::http::{Response, StatusCode, header};
    match images.read(name) {
        Ok(bytes) => Response::builder()
            .header(header::CONTENT_TYPE, "image/png")
            // Files are named by content hash, so they never change.
            .header(header::CACHE_CONTROL, "max-age=31536000, immutable")
            .body(bytes),
        Err(_) => Response::builder()
            .status(StatusCode::NOT_FOUND)
            .body(Vec::new()),
    }
    .unwrap_or_default()
}
