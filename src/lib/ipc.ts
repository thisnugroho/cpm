// The only module that talks to the Rust backend. Contract: AGENTS.md §5.
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { Clip, Pinboard, PinboardColor, Release, Settings, UpdateStatus } from "./types";

export const EVENTS = {
  clipsChanged: "clips://changed",
  pinboardsChanged: "pinboards://changed",
  panelShown: "panel://shown",
  monitoringChanged: "monitoring://changed",
  settingsOpen: "settings://open",
  updateOpen: "update://open",
  updateChanged: "update://changed",
} as const;

export interface GetClipsParams {
  query?: string;
  pinboardId?: number;
  limit?: number;
  offset?: number;
}

export const getClips = (params: GetClipsParams = {}) => invoke<Clip[]>("get_clips", { ...params });

/** URL of an image clip's full image, served by the `cpm-image` scheme (see `thumbnailUrl`). */
export function imageUrl(clip: Clip): string | null {
  if (clip.kind !== "image" || !clip.imagePath) return null;
  return `cpm-image://localhost/${clip.imagePath}`;
}

/**
 * URL of an image clip's card thumbnail, served by the `cpm-image` scheme in src-tauri/src/lib.rs.
 * `imagePath` is "<hash>.png"; the thumbnail sits next to it as "<hash>.thumb.png".
 */
export function thumbnailUrl(clip: Clip): string | null {
  if (clip.kind !== "image" || !clip.imagePath) return null;
  return `cpm-image://localhost/${clip.imagePath.replace(/\.png$/, ".thumb.png")}`;
}

/**
 * Put the clip on the clipboard, hide the panel, and (with `paste`) send ⌘V to the app that
 * was in front. Pasting needs the macOS Accessibility permission; without it the clip is only copied.
 */
export const copyClip = (id: number, paste = true) => invoke<null>("copy_clip", { id, paste });

/** Fill the screen for an image preview; `false` returns the panel to the bottom strip. */
export const setPanelExpanded = (expanded: boolean) => invoke<null>("set_panel_expanded", { expanded });

/** Hide the panel and hand focus back to the app that was in front. */
export const hidePanel = () => invoke<null>("hide_panel");

/** A blank or null title removes it. */
export const setClipTitle = (id: number, title: string | null) => invoke<Clip>("set_clip_title", { id, title });

export const deleteClip = (id: number) => invoke<null>("delete_clip", { id });

/** Delete every history item; pinboard items stay. */
export const clearHistory = () => invoke<null>("clear_history");

export const setMonitoring = (enabled: boolean) => invoke<null>("set_monitoring", { enabled });

export const getMonitoring = () => invoke<boolean>("get_monitoring");

export const getSettings = () => invoke<Settings>("get_settings");

/** Replace the panel shortcut. Rejects (and keeps the old one) if the combination is taken or invalid. */
export const setShortcut = (shortcut: string) => invoke<Settings>("set_shortcut", { shortcut });

/** Rejects when CPM is not running from an installed app bundle (a .dmg or a dev build). */
export const setStartAtLogin = (enabled: boolean) => invoke<Settings>("set_start_at_login", { enabled });

export const getUpdateStatus = () => invoke<UpdateStatus>("get_update_status");

/** Contacts GitHub. The result arrives through `onUpdateChanged`. */
export const checkForUpdates = () => invoke<null>("check_for_updates");

/** Download the update that was found, install it, and restart CPM. */
export const installUpdate = () => invoke<null>("install_update");

/** Release notes since the last version the user has seen, newest first. */
export const getWhatsNew = () => invoke<Release[]>("get_whats_new");

export const dismissWhatsNew = () => invoke<null>("dismiss_whats_new");

export const listPinboards = () => invoke<Pinboard[]>("list_pinboards");

export const createPinboard = (name: string, color: PinboardColor) =>
  invoke<Pinboard>("create_pinboard", { name, color });

export interface PinboardUpdate {
  name?: string;
  color?: PinboardColor;
  position?: number;
}

export const updatePinboard = (id: number, update: PinboardUpdate) =>
  invoke<Pinboard>("update_pinboard", { id, ...update });

/** Delete a pinboard and every clip in it. */
export const deletePinboard = (id: number) => invoke<null>("delete_pinboard", { id });

export const addToPinboard = (clipId: number, pinboardId: number) =>
  invoke<Clip>("add_to_pinboard", { clipId, pinboardId });

/** Put a clip into a pinboard; a clip from another pinboard leaves its old one. */
export const moveToPinboard = (clipId: number, pinboardId: number) =>
  invoke<Clip>("move_to_pinboard", { clipId, pinboardId });

export const onClipsChanged = (handler: () => void): Promise<UnlistenFn> =>
  listen(EVENTS.clipsChanged, () => handler());

export const onPanelShown = (handler: () => void): Promise<UnlistenFn> =>
  listen(EVENTS.panelShown, () => handler());

export const onMonitoringChanged = (handler: (enabled: boolean) => void): Promise<UnlistenFn> =>
  listen<boolean>(EVENTS.monitoringChanged, (e) => handler(e.payload));

/** The menu bar asked for the settings dialog; it arrives right after `panel://shown`. */
export const onSettingsOpen = (handler: () => void): Promise<UnlistenFn> =>
  listen(EVENTS.settingsOpen, () => handler());

/** The menu bar asked for the update dialog; it arrives right after `panel://shown`. */
export const onUpdateOpen = (handler: () => void): Promise<UnlistenFn> =>
  listen(EVENTS.updateOpen, () => handler());

export const onUpdateChanged = (handler: (status: UpdateStatus) => void): Promise<UnlistenFn> =>
  listen<UpdateStatus>(EVENTS.updateChanged, (e) => handler(e.payload));

export const onPinboardsChanged = (handler: () => void): Promise<UnlistenFn> =>
  listen(EVENTS.pinboardsChanged, () => handler());

/** Backend errors arrive as the AppError message string. */
export function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  return String(err);
}
