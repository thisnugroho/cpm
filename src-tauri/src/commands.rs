//! Tauri commands. Contract documented in AGENTS.md §5; mirrored by `src/lib/ipc.ts`.

use std::sync::Arc;

use tauri::{AppHandle, Emitter, State};

use crate::clipboard::pasteboard::{Content, Pasteboard};
use crate::clipboard::watcher::{Config, Monitor};
use crate::db::clips::{self, ListQuery};
use crate::db::pinboards::{self, PinboardUpdate};
use crate::db::{Db, now_ms};
use crate::error::AppError;
use crate::images::ImageStore;
use crate::models::{Clip, ClipKind, Pinboard, Settings};
use crate::shortcut::{self, ShortcutState};
use crate::{autostart, changelog, panel, paste, tray, update};

pub const EVENT_CLIPS_CHANGED: &str = "clips://changed";
pub const EVENT_PINBOARDS_CHANGED: &str = "pinboards://changed";

pub struct AppState {
    pub db: Arc<Db>,
    pub monitor: Arc<Monitor>,
    pub pasteboard: Arc<dyn Pasteboard>,
    pub images: ImageStore,
    pub config: Config,
}

impl AppState {
    /// Delete image files whose last clip is gone. A failure only leaves files behind.
    fn clean_images(&self) {
        if let Err(e) = self.images.remove_unreferenced(&self.db.conn()) {
            log::warn!("image cleanup: {e}");
        }
    }
}

fn emit(app: &AppHandle, event: &str) {
    if let Err(e) = app.emit(event, ()) {
        log::warn!("emit {event}: {e}");
    }
}

#[tauri::command]
pub async fn get_clips(
    state: State<'_, AppState>,
    query: Option<String>,
    pinboard_id: Option<i64>,
    limit: Option<u32>,
    offset: Option<u32>,
) -> Result<Vec<Clip>, AppError> {
    clips::list(
        &state.db.conn(),
        &ListQuery {
            query,
            pinboard_id,
            limit,
            offset,
        },
    )
}

/// Put a clip back on the clipboard, move it to the front of the history, hide the panel,
/// and paste unless `paste` is false (PRD §16 decision 1).
#[tauri::command]
pub async fn copy_clip(
    app: AppHandle,
    state: State<'_, AppState>,
    id: i64,
    paste: Option<bool>,
) -> Result<(), AppError> {
    let clip = clips::get(&state.db.conn(), id)?;
    let pb = state.pasteboard.as_ref();
    match (
        clip.kind,
        clip.content.as_deref(),
        clip.image_path.as_deref(),
    ) {
        (ClipKind::Image, _, Some(name)) => {
            let png = state.images.read(name).map_err(|e| {
                log::warn!("read image clip {id}: {e}");
                AppError::Invalid("This image file no longer exists.".into())
            })?;
            state.monitor.write_own(pb, Content::Png(&png))?;
        }
        (_, Some(text), _) => state.monitor.write_own(pb, Content::Text(text))?,
        _ => {
            return Err(AppError::Invalid("This item can’t be copied again.".into()));
        }
    }

    let now = now_ms();
    let trimmed = {
        let mut conn = state.db.conn();
        if clip.pinboard_id.is_none() {
            clips::touch(&conn, id, now)?;
            0
        } else {
            // Copying from a pinboard also puts the item at the front of the history,
            // because the watcher skips CPM's own writes.
            let tx = conn.transaction()?;
            let (_, inserted) = clips::copy_to_history(&tx, id, now)?;
            let trimmed = if inserted {
                clips::trim_history(&tx, state.config.history_limit)?
            } else {
                0
            };
            tx.commit()?;
            trimmed
        }
    };
    if trimmed > 0 {
        state.clean_images();
    }
    emit(&app, EVENT_CLIPS_CHANGED);
    // Hiding hands focus back to the previous app, which then receives ⌘V (PRD §16).
    panel::hide(&app, true);
    if paste.unwrap_or(true) {
        paste::paste_into_previous_app();
    }
    Ok(())
}

#[tauri::command]
pub async fn hide_panel(app: AppHandle) -> Result<(), AppError> {
    panel::hide(&app, true);
    Ok(())
}

/// Fill the screen while an image preview is open; `false` returns to the bottom strip.
#[tauri::command]
pub async fn set_panel_expanded(app: AppHandle, expanded: bool) -> Result<(), AppError> {
    panel::set_expanded(&app, expanded);
    Ok(())
}

#[tauri::command]
pub async fn delete_clip(
    app: AppHandle,
    state: State<'_, AppState>,
    id: i64,
) -> Result<(), AppError> {
    clips::delete(&state.db.conn(), id)?;
    state.clean_images();
    emit(&app, EVENT_CLIPS_CHANGED);
    Ok(())
}

#[tauri::command]
pub async fn set_clip_title(
    app: AppHandle,
    state: State<'_, AppState>,
    id: i64,
    title: Option<String>,
) -> Result<Clip, AppError> {
    let clip = clips::set_title(&state.db.conn(), id, title.as_deref())?;
    emit(&app, EVENT_CLIPS_CHANGED);
    Ok(clip)
}

#[tauri::command]
pub async fn clear_history(app: AppHandle, state: State<'_, AppState>) -> Result<(), AppError> {
    clips::clear_history(&state.db.conn())?;
    state.clean_images();
    emit(&app, EVENT_CLIPS_CHANGED);
    Ok(())
}

#[tauri::command]
pub async fn set_monitoring(app: AppHandle, enabled: bool) -> Result<(), AppError> {
    tray::set_monitoring(&app, enabled);
    Ok(())
}

#[tauri::command]
pub async fn get_monitoring(state: State<'_, AppState>) -> Result<bool, AppError> {
    Ok(state.monitor.is_enabled())
}

fn settings_from(app: &AppHandle, current: shortcut::Current) -> Settings {
    Settings {
        shortcut: current.accelerator,
        shortcut_registered: current.registered,
        start_at_login: autostart::is_enabled(app),
        version: app.package_info().version.to_string(),
    }
}

#[tauri::command]
pub async fn get_settings(
    app: AppHandle,
    state: State<'_, ShortcutState>,
) -> Result<Settings, AppError> {
    Ok(settings_from(&app, state.current()))
}

/// Replace the panel shortcut. On failure the previous shortcut stays active.
#[tauri::command]
pub async fn set_shortcut(app: AppHandle, shortcut: String) -> Result<Settings, AppError> {
    shortcut::change(&app, &shortcut).map(|current| settings_from(&app, current))
}

#[tauri::command]
pub async fn set_start_at_login(
    app: AppHandle,
    state: State<'_, ShortcutState>,
    enabled: bool,
) -> Result<Settings, AppError> {
    autostart::set(&app, enabled)?;
    Ok(settings_from(&app, state.current()))
}

#[tauri::command]
pub async fn get_update_status(app: AppHandle) -> Result<update::UpdateStatus, AppError> {
    Ok(update::status(&app))
}

/// Progress and the result arrive as `update://changed`.
#[tauri::command]
pub async fn check_for_updates(app: AppHandle) -> Result<(), AppError> {
    update::check(app).await;
    Ok(())
}

#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), AppError> {
    update::install(app).await;
    Ok(())
}

#[tauri::command]
pub async fn get_whats_new(app: AppHandle) -> Result<Vec<changelog::Release>, AppError> {
    changelog::unseen(&app)
}

#[tauri::command]
pub async fn dismiss_whats_new(app: AppHandle) -> Result<(), AppError> {
    panel::set_pinned(&app, false);
    changelog::mark_seen(&app)
}

#[tauri::command]
pub async fn list_pinboards(state: State<'_, AppState>) -> Result<Vec<Pinboard>, AppError> {
    pinboards::list(&state.db.conn())
}

#[tauri::command]
pub async fn create_pinboard(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    color: String,
) -> Result<Pinboard, AppError> {
    let p = pinboards::create(&state.db.conn(), &name, &color, now_ms())?;
    emit(&app, EVENT_PINBOARDS_CHANGED);
    Ok(p)
}

#[tauri::command]
pub async fn update_pinboard(
    app: AppHandle,
    state: State<'_, AppState>,
    id: i64,
    name: Option<String>,
    color: Option<String>,
    position: Option<i64>,
) -> Result<Pinboard, AppError> {
    let p = pinboards::update(
        &state.db.conn(),
        id,
        &PinboardUpdate {
            name,
            color,
            position,
        },
    )?;
    emit(&app, EVENT_PINBOARDS_CHANGED);
    Ok(p)
}

#[tauri::command]
pub async fn delete_pinboard(
    app: AppHandle,
    state: State<'_, AppState>,
    id: i64,
) -> Result<(), AppError> {
    pinboards::delete(&state.db.conn(), id)?;
    state.clean_images();
    emit(&app, EVENT_PINBOARDS_CHANGED);
    emit(&app, EVENT_CLIPS_CHANGED);
    Ok(())
}

#[tauri::command]
pub async fn add_to_pinboard(
    app: AppHandle,
    state: State<'_, AppState>,
    clip_id: i64,
    pinboard_id: i64,
) -> Result<Clip, AppError> {
    let clip = clips::add_to_pinboard(&state.db.conn(), clip_id, pinboard_id, now_ms())?;
    emit(&app, EVENT_CLIPS_CHANGED);
    Ok(clip)
}

#[tauri::command]
pub async fn move_to_pinboard(
    app: AppHandle,
    state: State<'_, AppState>,
    clip_id: i64,
    pinboard_id: i64,
) -> Result<Clip, AppError> {
    let clip = {
        let mut conn = state.db.conn();
        let tx = conn.transaction()?;
        let clip = clips::move_to_pinboard(&tx, clip_id, pinboard_id, now_ms())?;
        tx.commit()?;
        clip
    };
    emit(&app, EVENT_CLIPS_CHANGED);
    Ok(clip)
}
