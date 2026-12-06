//! Menu bar icon. With the Accessory activation policy it is the only way to quit CPM.

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{App, Manager};

use crate::commands::AppState;
use crate::panel;

const OPEN: &str = "open";
const PAUSE: &str = "pause";
const QUIT: &str = "quit";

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
                let state = app.state::<AppState>();
                let enable = !state.monitor.is_enabled();
                state.monitor.set_enabled(enable);
                if let Err(e) = pause.set_checked(!enable) {
                    log::warn!("tray pause item: {e}");
                }
            }
            QUIT => app.exit(0),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}
