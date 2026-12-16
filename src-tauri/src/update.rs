//! Updates from GitHub Releases. The only code in CPM that uses the network, and only after the
//! user asks: one request to check, one to download. Nothing about the user or clips is sent.
//! The plugin refuses a download that is not signed with the key in `tauri.conf.json`.

use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Error as UpdaterError, Update, UpdaterExt};

use crate::autostart;

pub const EVENT_UPDATE_CHANGED: &str = "update://changed";

#[derive(Debug, Clone, Default, Serialize)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum UpdateStatus {
    #[default]
    Idle,
    Checking,
    UpToDate,
    Available {
        version: String,
        notes: String,
    },
    /// `percent` is missing when the server does not send a size.
    Downloading {
        version: String,
        percent: Option<u8>,
    },
    Error {
        message: String,
    },
}

/// Kept in Rust so a download goes on, and can be shown again, after the panel hides.
#[derive(Default)]
pub struct UpdateState {
    status: Mutex<UpdateStatus>,
    found: Mutex<Option<Update>>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

pub fn status(app: &AppHandle) -> UpdateStatus {
    lock(&app.state::<UpdateState>().status).clone()
}

fn set_status(app: &AppHandle, next: UpdateStatus) {
    *lock(&app.state::<UpdateState>().status) = next.clone();
    if let Err(e) = app.emit(EVENT_UPDATE_CHANGED, next) {
        log::warn!("emit {EVENT_UPDATE_CHANGED}: {e}");
    }
}

fn fail(app: &AppHandle, message: &str) {
    set_status(
        app,
        UpdateStatus::Error {
            message: message.into(),
        },
    );
}

/// Move to `next` unless a check or download is already running.
fn begin(app: &AppHandle, next: UpdateStatus) -> bool {
    {
        let state = app.state::<UpdateState>();
        let mut status = lock(&state.status);
        if matches!(
            *status,
            UpdateStatus::Checking | UpdateStatus::Downloading { .. }
        ) {
            return false;
        }
        *status = next.clone();
    }
    set_status(app, next);
    true
}

fn explain(e: &UpdaterError) -> &'static str {
    match e {
        UpdaterError::Reqwest(_) | UpdaterError::Network(_) => {
            "CPM couldn’t reach GitHub. Check your internet connection, then try again."
        }
        UpdaterError::ReleaseNotFound => {
            "GitHub has no update information right now. Try again later."
        }
        UpdaterError::Minisign(_) | UpdaterError::Base64(_) | UpdaterError::SignatureUtf8(_) => {
            "The download isn’t signed by CPM, so it wasn’t installed."
        }
        UpdaterError::Io(_) => {
            "The update couldn’t be installed. CPM may not be allowed to change its folder."
        }
        _ => "The update didn’t work. Try again later.",
    }
}

pub async fn check(app: AppHandle) {
    if !begin(&app, UpdateStatus::Checking) {
        return;
    }
    let result = match app.updater() {
        Ok(updater) => updater.check().await,
        Err(e) => Err(e),
    };
    let next = match result {
        Ok(Some(update)) => {
            log::info!("update found: {}", update.version);
            let next = UpdateStatus::Available {
                version: update.version.clone(),
                notes: update.body.clone().unwrap_or_default(),
            };
            *lock(&app.state::<UpdateState>().found) = Some(update);
            next
        }
        Ok(None) => UpdateStatus::UpToDate,
        Err(e) => {
            log::warn!("check for updates: {e}");
            UpdateStatus::Error {
                message: explain(&e).into(),
            }
        }
    };
    set_status(&app, next);
}

/// Download, verify, replace the app, and restart. Returns only when something went wrong.
pub async fn install(app: AppHandle) {
    let Some(update) = lock(&app.state::<UpdateState>().found).clone() else {
        return;
    };
    if !autostart::running_from_installed_app() {
        fail(&app, autostart::NOT_INSTALLED);
        return;
    }
    let version = update.version.clone();
    let downloading = |percent| UpdateStatus::Downloading {
        version: version.clone(),
        percent,
    };
    if !begin(&app, downloading(None)) {
        return;
    }

    let mut received = 0u64;
    let mut shown = None;
    let result = update
        .download_and_install(
            |chunk, total| {
                received += chunk as u64;
                let percent = total
                    .filter(|t| *t > 0)
                    .map(|t| (received * 100 / t).min(100) as u8);
                if percent != shown {
                    shown = percent;
                    set_status(&app, downloading(percent));
                }
            },
            || {},
        )
        .await;
    match result {
        Ok(()) => {
            log::info!("updated to {version}, restarting");
            app.restart();
        }
        Err(e) => {
            log::error!("install update {version}: {e}");
            fail(&app, explain(&e));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_matches_the_typescript_union() {
        let json = |s| serde_json::to_string(&s).unwrap();
        assert_eq!(json(UpdateStatus::UpToDate), r#"{"status":"upToDate"}"#);
        assert_eq!(
            json(UpdateStatus::Downloading {
                version: "1.0.0".into(),
                percent: Some(5)
            }),
            r#"{"status":"downloading","version":"1.0.0","percent":5}"#
        );
    }
}
