// The only module that talks to the Rust backend. Contract: AGENTS.md §5.
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { Clip, Pinboard, PinboardColor } from "./types";

export const EVENTS = {
  clipsChanged: "clips://changed",
  pinboardsChanged: "pinboards://changed",
  panelShown: "panel://shown",
  monitoringChanged: "monitoring://changed",
} as const;

export interface GetClipsParams {
  query?: string;
  pinboardId?: number;
  limit?: number;
  offset?: number;
}

export const getClips = (params: GetClipsParams = {}) => invoke<Clip[]>("get_clips", { ...params });

/**
 * Put the clip on the clipboard, hide the panel, and (with `paste`) send ⌘V to the app that
 * was in front. Pasting needs the macOS Accessibility permission; without it the clip is only copied.
 */
export const copyClip = (id: number, paste = true) => invoke<null>("copy_clip", { id, paste });

/** Hide the panel and hand focus back to the app that was in front. */
export const hidePanel = () => invoke<null>("hide_panel");

export const deleteClip = (id: number) => invoke<null>("delete_clip", { id });

/** Delete every history item; pinboard items stay. */
export const clearHistory = () => invoke<null>("clear_history");

export const setMonitoring = (enabled: boolean) => invoke<null>("set_monitoring", { enabled });

export const getMonitoring = () => invoke<boolean>("get_monitoring");

/** False when ⌘⇧V could not be registered at launch. */
export const getShortcutRegistered = () => invoke<boolean>("get_shortcut_registered");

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

export const onPinboardsChanged = (handler: () => void): Promise<UnlistenFn> =>
  listen(EVENTS.pinboardsChanged, () => handler());

/** Backend errors arrive as the AppError message string. */
export function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  return String(err);
}
