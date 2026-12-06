//! The global shortcut that toggles the panel. Stored in the `settings` table; changeable at runtime.

use std::sync::Mutex;

use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Modifiers, Shortcut};

use crate::commands::AppState;
use crate::db::settings;
use crate::error::AppError;

pub const DEFAULT: &str = "Super+Shift+KeyV";

pub struct ShortcutState {
    inner: Mutex<Current>,
}

#[derive(Clone)]
pub struct Current {
    pub accelerator: String,
    /// False when registration failed. Another app that owns the combination can still win
    /// silently, so true does not guarantee CPM receives it.
    pub registered: bool,
}

impl ShortcutState {
    pub fn current(&self) -> Current {
        self.inner
            .lock()
            .map(|c| c.clone())
            .unwrap_or_else(|p| p.into_inner().clone())
    }

    fn replace(&self, next: Current) {
        match self.inner.lock() {
            Ok(mut c) => *c = next,
            Err(p) => *p.into_inner() = next,
        }
    }
}

/// Parse and check a combination: it needs ⌘, ⌃, or ⌥ so plain typing never triggers it.
fn parse(accelerator: &str) -> Result<Shortcut, AppError> {
    let shortcut: Shortcut = accelerator
        .parse()
        .map_err(|_| AppError::Invalid("Kombinasi tombol ini tidak dikenali.".into()))?;
    if !shortcut
        .mods
        .intersects(Modifiers::SUPER | Modifiers::CONTROL | Modifiers::ALT)
    {
        return Err(AppError::Invalid(
            "Pakai minimal satu dari ⌘, ⌃, atau ⌥.".into(),
        ));
    }
    Ok(shortcut)
}

/// Register the saved shortcut (or the default) at launch and manage its state.
pub fn init(app: &AppHandle) {
    let saved = {
        let state = app.state::<AppState>();
        settings::get(&state.db.conn(), settings::SHORTCUT)
    };
    let accelerator = match saved {
        Ok(Some(s)) if parse(&s).is_ok() => s,
        Ok(_) => DEFAULT.to_string(),
        Err(e) => {
            log::warn!("read shortcut setting: {e}");
            DEFAULT.to_string()
        }
    };
    let registered = parse(&accelerator)
        .and_then(|s| {
            app.global_shortcut()
                .register(s)
                .map_err(|e| AppError::Invalid(e.to_string()))
        })
        .inspect_err(|e| log::error!("register shortcut {accelerator}: {e}"))
        .is_ok();
    app.manage(ShortcutState {
        inner: Mutex::new(Current {
            accelerator,
            registered,
        }),
    });
}

/// Swap to a new shortcut. On failure the previous one is registered again and kept.
pub fn change(app: &AppHandle, accelerator: &str) -> Result<Current, AppError> {
    let next = parse(accelerator)?;
    let state = app.state::<ShortcutState>();
    let old = state.current();
    if old.accelerator == accelerator && old.registered {
        return Ok(old);
    }

    let gs = app.global_shortcut();
    let old_shortcut = parse(&old.accelerator).ok();
    if old.registered
        && let Some(s) = old_shortcut
        && let Err(e) = gs.unregister(s)
    {
        log::warn!("unregister shortcut {}: {e}", old.accelerator);
    }

    if let Err(e) = gs.register(next) {
        log::warn!("register shortcut {accelerator}: {e}");
        if old.registered
            && let Some(s) = old_shortcut
            && let Err(e) = gs.register(s)
        {
            log::error!("restore shortcut {}: {e}", old.accelerator);
        }
        return Err(AppError::Invalid(
            "Kombinasi ini sudah dipakai sistem atau app lain.".into(),
        ));
    }

    {
        let db = &app.state::<AppState>().db;
        settings::set(&db.conn(), settings::SHORTCUT, accelerator)?;
    }
    let current = Current {
        accelerator: accelerator.to_string(),
        registered: true,
    };
    state.replace(current.clone());
    log::info!("shortcut changed to {accelerator}");
    Ok(current)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_default_and_rejects_shift_only_or_garbage() {
        assert!(parse(DEFAULT).is_ok());
        assert!(parse("Alt+Space").is_ok());
        assert!(matches!(parse("Shift+KeyV"), Err(AppError::Invalid(_))));
        assert!(matches!(parse("KeyV"), Err(AppError::Invalid(_))));
        assert!(matches!(parse("Super+Bogus"), Err(AppError::Invalid(_))));
    }
}
