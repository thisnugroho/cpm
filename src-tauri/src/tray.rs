//! Menu bar icon. With the Accessory activation policy it is the only way to quit CPM.

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{App, AppHandle, Emitter, Manager, Wry};

use crate::commands::AppState;
use crate::panel;

const OPEN: &str = "open";
const PAUSE: &str = "pause";
const QUIT: &str = "quit";

pub const EVENT_MONITORING_CHANGED: &str = "monitoring://changed";

/// Keeps the pause item so the panel and the menu bar always show the same state.
struct TrayState {
    pause: CheckMenuItem<Wry>,
}

/// Pause or resume recording from anywhere, and tell the menu bar item and the panel.
pub fn set_monitoring(app: &AppHandle, enabled: bool) {
    app.state::<AppState>().monitor.set_enabled(enabled);
    log::info!("monitoring enabled={enabled}");
    if let Some(tray) = app.try_state::<TrayState>()
        && let Err(e) = tray.pause.set_checked(!enabled)
    {
        log::warn!("tray pause item: {e}");
    }
    if let Err(e) = app.emit(EVENT_MONITORING_CHANGED, enabled) {
        log::warn!("emit {EVENT_MONITORING_CHANGED}: {e}");
    }
}

pub fn init(app: &App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, OPEN, "Buka CPM", true, Some("CmdOrCtrl+Shift+V"))?;
    let pause = CheckMenuItem::with_id(app, PAUSE, "Jeda perekaman", true, false, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT, "Keluar CPM", true, Some("CmdOrCtrl+Q"))?;
    let menu = Menu::with_items(
        app,
        &[&open, &pause, &PredefinedMenuItem::separator(app)?, &quit],
    )?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("CPM")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            OPEN => panel::show(app),
            PAUSE => {
                let enable = !app.state::<AppState>().monitor.is_enabled();
                set_monitoring(app, enable);
            }
            QUIT => app.exit(0),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    app.manage(TrayState { pause });
    Ok(())
}
