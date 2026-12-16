//! Start at login, through a per-user LaunchAgent in `~/Library/LaunchAgents`.
//! That file is the only record of the setting, so CPM never disagrees with macOS about it.

use std::path::Path;

use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Wry};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

use crate::error::AppError;

/// Passed by the LaunchAgent, so a start at login can be told apart from the user opening CPM.
const FLAG: &str = "--autostart";

pub const NOT_INSTALLED: &str = "Move CPM to the Applications folder, then try again.";

pub fn plugin() -> TauriPlugin<Wry> {
    tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec![FLAG]))
}

pub fn launched_at_login() -> bool {
    std::env::args().any(|a| a == FLAG)
}

pub fn is_enabled(app: &AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or_else(|e| {
        log::warn!("read start at login: {e}");
        false
    })
}

pub fn set(app: &AppHandle, enabled: bool) -> Result<(), AppError> {
    let manager = app.autolaunch();
    let result = if enabled {
        if !running_from_installed_app() {
            return Err(AppError::Invalid(NOT_INSTALLED.into()));
        }
        manager.enable()
    } else {
        manager.disable()
    };
    result.map_err(|e| {
        log::error!("set start at login to {enabled}: {e}");
        AppError::Invalid("macOS didn’t save this setting. Try again.".into())
    })?;
    log::info!("start at login enabled={enabled}");
    Ok(())
}

/// Write the entry again when it is on, so it follows CPM after the app is moved.
pub fn init(app: &AppHandle) {
    if is_enabled(app)
        && running_from_installed_app()
        && let Err(e) = app.autolaunch().enable()
    {
        log::warn!("refresh start at login: {e}");
    }
}

pub fn running_from_installed_app() -> bool {
    std::env::current_exe()
        .and_then(|p| p.canonicalize())
        .is_ok_and(|p| can_register(&p))
}

/// Only an app bundle at a lasting path: not a dev binary, a mounted .dmg, or the random
/// read-only copy macOS runs a quarantined app from (App Translocation).
fn can_register(exe: &Path) -> bool {
    let path = exe.to_string_lossy();
    path.contains(".app/Contents/MacOS/")
        && !path.starts_with("/Volumes/")
        && !path.contains("/AppTranslocation/")
        // The plugin writes the path into XML without escaping it.
        && !path.contains(['&', '<'])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registers_only_an_installed_bundle() {
        let ok = |p: &str| can_register(Path::new(p));
        assert!(ok("/Applications/CPM.app/Contents/MacOS/cpm"));
        assert!(ok("/Users/me/Applications/CPM.app/Contents/MacOS/cpm"));
        assert!(!ok("/Volumes/CPM/CPM.app/Contents/MacOS/cpm"));
        assert!(!ok(
            "/private/var/folders/ab/T/AppTranslocation/1234/d/CPM.app/Contents/MacOS/cpm"
        ));
        assert!(!ok("/Users/me/cpm/src-tauri/target/debug/cpm"));
        assert!(!ok("/Users/me/A & B/CPM.app/Contents/MacOS/cpm"));
    }
}
