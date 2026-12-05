/** Mirrors src-tauri/src/models.rs. Keep both in sync. */
export type ClipKind = "text" | "link" | "image";

export interface Clip {
  id: number;
  kind: ClipKind;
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

export interface Pinboard {
  id: number;
  name: string;
  color: string;
  position: number;
  createdAt: number;
}

export type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; clips: Clip[] };
