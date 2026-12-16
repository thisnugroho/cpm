//! The bottom panel: one window created at startup, then only shown and hidden.

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

pub const EVENT_PANEL_SHOWN: &str = "panel://shown";

const LABEL: &str = "main";
/// Logical sizes from DESIGN.md §5.
const MARGIN: f64 = 16.0;
const HEIGHT: f64 = 300.0;

/// The app that was in front before the panel opened, so an explicit hide can hand focus back.
#[derive(Default)]
pub struct PanelState {
    previous_app: Mutex<Option<i32>>,
    /// Stay visible without focus, see `set_pinned`.
    pinned: AtomicBool,
}

fn window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(LABEL)
}

/// Window setup that has to happen once, on the main thread.
pub fn init(app: &AppHandle) -> tauri::Result<()> {
    let Some(win) = window(app) else {
        return Ok(());
    };
    native::join_all_spaces(&win)?;

    let handle = app.clone();
    win.on_window_event(move |event| {
        // Clicking elsewhere already moved focus to another app; do not steal it back.
        if let tauri::WindowEvent::Focused(false) = event
            && !handle.state::<PanelState>().pinned.load(Ordering::Relaxed)
        {
            hide(&handle, false);
        }
    });
    Ok(())
}

/// Keep the panel open when it has no focus. macOS does not focus an app that restarts itself,
/// so without this the release notes would vanish right after an update. Any explicit hide unpins.
pub fn set_pinned(app: &AppHandle, pinned: bool) {
    app.state::<PanelState>()
        .pinned
        .store(pinned, Ordering::Relaxed);
}

pub fn toggle(app: &AppHandle) {
    match window(app).map(|w| w.is_visible()) {
        Some(Ok(true)) => hide(app, true),
        _ => show(app),
    }
}

pub fn show(app: &AppHandle) {
    show_then(app, None);
}

/// Show the panel, then emit `then` after `panel://shown`, so the panel resets before it reacts.
pub fn show_then(app: &AppHandle, then: Option<&'static str>) {
    let handle = app.clone();
    let result = app.run_on_main_thread(move || {
        let Some(win) = window(&handle) else { return };
        if let Ok(mut prev) = handle.state::<PanelState>().previous_app.lock() {
            *prev = native::frontmost_app();
        }
        if let Err(e) = place_on_cursor_screen(&handle, &win, false) {
            log::warn!("panel position: {e}");
        }
        if let Err(e) = win.show().and_then(|()| win.set_focus()) {
            log::warn!("panel show: {e}");
            return;
        }
        for event in std::iter::once(EVENT_PANEL_SHOWN).chain(then) {
            if let Err(e) = handle.emit(event, ()) {
                log::warn!("emit {event}: {e}");
            }
        }
    });
    if let Err(e) = result {
        log::warn!("panel show dispatch: {e}");
    }
}

/// `restore_focus` reactivates the app that was in front before the panel opened.
pub fn hide(app: &AppHandle, restore_focus: bool) {
    set_pinned(app, false);
    let handle = app.clone();
    let result = app.run_on_main_thread(move || {
        let Some(win) = window(&handle) else { return };
        if !win.is_visible().unwrap_or(false) {
            return;
        }
        if let Err(e) = win.hide() {
            log::warn!("panel hide: {e}");
        }
        let prev = handle
            .state::<PanelState>()
            .previous_app
            .lock()
            .ok()
            .and_then(|mut p| p.take());
        if restore_focus && let Some(pid) = prev {
            native::activate_app(pid);
        }
    });
    if let Err(e) = result {
        log::warn!("panel hide dispatch: {e}");
    }
}

/// Grow the panel to fill the screen (image preview) or return it to the bottom strip.
/// Showing the panel always starts collapsed.
pub fn set_expanded(app: &AppHandle, expanded: bool) {
    let handle = app.clone();
    let result = app.run_on_main_thread(move || {
        let Some(win) = window(&handle) else { return };
        if let Err(e) = place_on_cursor_screen(&handle, &win, expanded) {
            log::warn!("panel resize: {e}");
        }
    });
    if let Err(e) = result {
        log::warn!("panel resize dispatch: {e}");
    }
}

/// Full width of the screen under the cursor minus margins, resting just above the Dock.
/// `expanded` also takes the full height.
fn place_on_cursor_screen(
    app: &AppHandle,
    win: &WebviewWindow,
    expanded: bool,
) -> tauri::Result<()> {
    let cursor = app.cursor_position()?;
    let monitor = match app.monitor_from_point(cursor.x, cursor.y)? {
        Some(m) => m,
        None => match app.primary_monitor()? {
            Some(m) => m,
            None => return Ok(()),
        },
    };
    let scale = monitor.scale_factor();
    let area = monitor.work_area();
    let margin = (MARGIN * scale).round() as i32;
    let height = if expanded {
        area.size.height.saturating_sub(2 * margin as u32)
    } else {
        (HEIGHT * scale).round() as u32
    };
    let width = area.size.width.saturating_sub(2 * margin as u32);

    win.set_size(PhysicalSize::new(width, height))?;
    win.set_position(PhysicalPosition::new(
        area.position.x + margin,
        area.position.y + area.size.height as i32 - height as i32 - margin,
    ))?;
    Ok(())
}

/// AppKit calls Tauri does not expose. Callers run them on the main thread.
mod native {
    use objc2_app_kit::{
        NSApplicationActivationOptions, NSRunningApplication, NSWindow, NSWindowCollectionBehavior,
        NSWorkspace,
    };
    use tauri::WebviewWindow;

    /// Show on every Space and above fullscreen apps, and stay out of window cycling.
    pub fn join_all_spaces(win: &WebviewWindow) -> tauri::Result<()> {
        let ptr = win.ns_window()?;
        // SAFETY: Tauri returns the live NSWindow backing this webview window, and init runs on the
        // main thread during setup.
        let ns_window: &NSWindow = unsafe { &*ptr.cast() };
        ns_window.setCollectionBehavior(
            NSWindowCollectionBehavior::CanJoinAllSpaces
                | NSWindowCollectionBehavior::FullScreenAuxiliary
                | NSWindowCollectionBehavior::IgnoresCycle,
        );
        Ok(())
    }

    pub fn frontmost_app() -> Option<i32> {
        let app = NSWorkspace::sharedWorkspace().frontmostApplication()?;
        let pid = app.processIdentifier();
        (pid > 0 && pid != std::process::id() as i32).then_some(pid)
    }

    pub fn activate_app(pid: i32) {
        if let Some(app) = NSRunningApplication::runningApplicationWithProcessIdentifier(pid) {
            app.activateWithOptions(NSApplicationActivationOptions::empty());
        }
    }
}
