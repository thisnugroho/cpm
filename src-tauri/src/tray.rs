//! Menu bar icon. With the Accessory activation policy it is the only way to quit CPM.

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{App, AppHandle, Emitter, Manager, Wry};

use crate::commands::AppState;
use crate::panel;

const OPEN: &str = "open";
const PAUSE: &str = "pause";
const SETTINGS: &str = "settings";
const UPDATE: &str = "update";
const QUIT: &str = "quit";

/// Asks the panel to open its settings dialog.
pub const EVENT_SETTINGS_OPEN: &str = "settings://open";

/// Asks the panel to open the update dialog.
pub const EVENT_UPDATE_OPEN: &str = "update://open";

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
    // No accelerator text: the shortcut is user-defined, and menu bar items have no ⌘Q of their own.
    let open = MenuItem::with_id(app, OPEN, "Open CPM", true, None::<&str>)?;
    let pause = CheckMenuItem::with_id(app, PAUSE, "Pause Recording", true, false, None::<&str>)?;
    let settings = MenuItem::with_id(app, SETTINGS, "Settings…", true, None::<&str>)?;
    let update = MenuItem::with_id(app, UPDATE, "Check for Updates…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT, "Quit CPM", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &open,
            &pause,
            &settings,
            &update,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;

    let builder = TrayIconBuilder::with_id("main")
        // Black glyph on transparent; as a template image macOS tints it for light and dark menu bars.
        .icon(tauri::include_image!("icons/tray-template.png"))
        .icon_as_template(true)
        .tooltip("CPM")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            OPEN => panel::show(app),
            SETTINGS => panel::show_then(app, Some(EVENT_SETTINGS_OPEN)),
            UPDATE => panel::show_then(app, Some(EVENT_UPDATE_OPEN)),
            PAUSE => {
                let enable = !app.state::<AppState>().monitor.is_enabled();
                set_monitoring(app, enable);
            }
            QUIT => app.exit(0),
            _ => {}
        });
    builder.build(app)?;
    app.manage(TrayState { pause });
    Ok(())
}
