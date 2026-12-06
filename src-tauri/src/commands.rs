//! Tauri commands. Contract documented in AGENTS.md §5; mirrored by `src/lib/ipc.ts`.

use std::sync::Arc;

use tauri::{AppHandle, Emitter, State};

use crate::clipboard::detect::prepare_text;
use crate::clipboard::pasteboard::Pasteboard;
use crate::clipboard::watcher::{Config, Monitor};
use crate::db::clips::{self, ListQuery};
use crate::db::pinboards::{self, PinboardUpdate};
use crate::db::{Db, now_ms};
use crate::error::AppError;
use crate::models::{Clip, Pinboard, Settings};
use crate::shortcut::{self, ShortcutState};
use crate::{panel, paste, tray};

pub const EVENT_CLIPS_CHANGED: &str = "clips://changed";
pub const EVENT_PINBOARDS_CHANGED: &str = "pinboards://changed";

pub struct AppState {
    pub db: Arc<Db>,
    pub monitor: Arc<Monitor>,
    pub pasteboard: Arc<dyn Pasteboard>,
    pub config: Config,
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

/// Put a clip back on the clipboard and move it to the front of the history.
/// Never pastes (PRD §16 decision 1).
#[tauri::command]
pub async fn copy_clip(
    app: AppHandle,
    state: State<'_, AppState>,
    id: i64,
    paste: Option<bool>,
) -> Result<(), AppError> {
    let clip = clips::get(&state.db.conn(), id)?;
    let Some(text) = clip.content.as_deref() else {
        return Err(AppError::Invalid(
            "Item ini belum bisa disalin ulang.".into(),
        ));
    };
    state.monitor.write_own(state.pasteboard.as_ref(), text)?;

    let now = now_ms();
    {
        let mut conn = state.db.conn();
        if clip.pinboard_id.is_none() {
            clips::touch(&conn, id, now)?;
        } else if let Some(new) = prepare_text(text, state.config.max_text_bytes) {
            // Copying from a pinboard also puts the item at the front of the history,
            // because the watcher skips CPM's own writes.
            let tx = conn.transaction()?;
            let (_, inserted) = clips::upsert_history(&tx, &new, now)?;
            if inserted {
                clips::trim_history(&tx, state.config.history_limit)?;
            }
            tx.commit()?;
        }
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

#[tauri::command]
pub async fn delete_clip(
    app: AppHandle,
    state: State<'_, AppState>,
    id: i64,
) -> Result<(), AppError> {
    clips::delete(&state.db.conn(), id)?;
    emit(&app, EVENT_CLIPS_CHANGED);
    Ok(())
}

#[tauri::command]
pub async fn clear_history(app: AppHandle, state: State<'_, AppState>) -> Result<(), AppError> {
    clips::clear_history(&state.db.conn())?;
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

fn settings_from(current: shortcut::Current) -> Settings {
    Settings {
        shortcut: current.accelerator,
        shortcut_registered: current.registered,
    }
}

#[tauri::command]
pub async fn get_settings(state: State<'_, ShortcutState>) -> Result<Settings, AppError> {
    Ok(settings_from(state.current()))
}

/// Replace the panel shortcut. On failure the previous shortcut stays active.
#[tauri::command]
pub async fn set_shortcut(app: AppHandle, shortcut: String) -> Result<Settings, AppError> {
    shortcut::change(&app, &shortcut).map(settings_from)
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
