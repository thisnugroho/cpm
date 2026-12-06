//! Auto-paste: after CPM puts an item on the clipboard and hands focus back, send one ⌘V.
//! macOS only allows synthetic key events with the Accessibility permission; without it the
//! item stays on the clipboard and the user pastes it themselves.

use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

/// Time for the previous app to become active again before ⌘V arrives.
const FOCUS_DELAY: Duration = Duration::from_millis(150);
/// `kVK_ANSI_V`
const KEY_V: u16 = 9;
/// `kCGEventFlagMaskCommand`
const FLAG_COMMAND: u64 = 1 << 20;
/// `kCGHIDEventTap`
const HID_EVENT_TAP: u32 = 0;

/// The permission prompt is shown at most once per launch.
static PROMPTED: AtomicBool = AtomicBool::new(false);

type CFTypeRef = *const c_void;

#[link(name = "ApplicationServices", kind = "framework")]
unsafe extern "C" {
    fn AXIsProcessTrusted() -> bool;
    fn AXIsProcessTrustedWithOptions(options: CFTypeRef) -> bool;
    static kAXTrustedCheckOptionPrompt: CFTypeRef;
    fn CGEventCreateKeyboardEvent(source: CFTypeRef, keycode: u16, key_down: bool) -> CFTypeRef;
    fn CGEventSetFlags(event: CFTypeRef, flags: u64);
    fn CGEventPost(tap: u32, event: CFTypeRef);
}

#[link(name = "CoreFoundation", kind = "framework")]
unsafe extern "C" {
    static kCFBooleanTrue: CFTypeRef;
    static kCFTypeDictionaryKeyCallBacks: u8;
    static kCFTypeDictionaryValueCallBacks: u8;
    fn CFDictionaryCreate(
        allocator: CFTypeRef,
        keys: *const CFTypeRef,
        values: *const CFTypeRef,
        count: isize,
        key_callbacks: *const u8,
        value_callbacks: *const u8,
    ) -> CFTypeRef;
    fn CFRelease(cf: CFTypeRef);
}

/// Paste into the app that is about to get focus back. Returns false when the permission is
/// missing; macOS then shows its own prompt (once per launch).
pub fn paste_into_previous_app() -> bool {
    // SAFETY: plain query with no arguments.
    if !unsafe { AXIsProcessTrusted() } {
        request_permission();
        log::info!("auto-paste skipped: Accessibility permission not granted");
        return false;
    }
    let spawned = std::thread::Builder::new()
        .name("auto-paste".into())
        .spawn(|| {
            std::thread::sleep(FOCUS_DELAY);
            send_command_v();
        });
    if let Err(e) = spawned {
        log::warn!("auto-paste thread: {e}");
        return false;
    }
    true
}

fn request_permission() {
    if PROMPTED.swap(true, Ordering::Relaxed) {
        return;
    }
    // SAFETY: the dictionary holds two immortal CF constants, uses the standard CFType callbacks,
    // and is released after the call.
    unsafe {
        let keys = [kAXTrustedCheckOptionPrompt];
        let values = [kCFBooleanTrue];
        let options = CFDictionaryCreate(
            std::ptr::null(),
            keys.as_ptr(),
            values.as_ptr(),
            1,
            &raw const kCFTypeDictionaryKeyCallBacks,
            &raw const kCFTypeDictionaryValueCallBacks,
        );
        if options.is_null() {
            return;
        }
        AXIsProcessTrustedWithOptions(options);
        CFRelease(options);
    }
}

/// One ⌘V press and release. CGEventPost is safe to call from any thread.
fn send_command_v() {
    for key_down in [true, false] {
        // SAFETY: a null source is allowed; each event is checked, posted once, and released.
        unsafe {
            let event = CGEventCreateKeyboardEvent(std::ptr::null(), KEY_V, key_down);
            if event.is_null() {
                log::warn!("auto-paste: could not create key event");
                return;
            }
            CGEventSetFlags(event, FLAG_COMMAND);
            CGEventPost(HID_EVENT_TAP, event);
            CFRelease(event);
        }
    }
}
