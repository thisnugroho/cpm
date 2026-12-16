/** Mirrors src-tauri/src/models.rs. Keep both in sync. */
export type ClipKind = "text" | "link" | "image";

export interface Clip {
  id: number;
  kind: ClipKind;
  /** Set by the user; shared by the history item and its collection copies. */
  title: string | null;
  content: string | null;
  imagePath: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  preview: string | null;
  charCount: number | null;
  sourceAppId: string | null;
  sourceAppName: string | null;
  pinboardId: number | null;
  /** Unix milliseconds. */
  createdAt: number;
  /** Unix milliseconds. */
  lastUsedAt: number;
}

/** macOS label colors, see DESIGN.md §2 and `pinboards::COLORS` in Rust. */
export type PinboardColor = "red" | "orange" | "yellow" | "green" | "blue" | "purple" | "gray";

export interface Pinboard {
  id: number;
  name: string;
  color: PinboardColor;
  position: number;
  createdAt: number;
}

/** Mirrors `models::Settings`. */
export interface Settings {
  /** `global-hotkey` string, e.g. "Super+Shift+KeyV". */
  shortcut: string;
  shortcutRegistered: boolean;
  startAtLogin: boolean;
  /** Version of the running app. */
  version: string;
}

/** Mirrors `update::UpdateStatus`. */
export type UpdateStatus =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "upToDate" }
  | { status: "available"; version: string; notes: string }
  | { status: "downloading"; version: string; percent: number | null }
  | { status: "error"; message: string };

/** Mirrors `changelog::Release`. */
export interface Release {
  version: string;
  date: string;
  notes: string;
}

export type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; clips: Clip[] };
