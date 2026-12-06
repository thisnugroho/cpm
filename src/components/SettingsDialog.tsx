import { useState, type KeyboardEvent } from "react";
import { errorMessage } from "../lib/ipc";
import { formatShortcut, shortcutFromEvent } from "../lib/shortcut";
import { strings } from "../lib/strings";
import type { Settings } from "../lib/types";
import { Dialog, DialogButton } from "./Dialog";

interface SettingsDialogProps {
  settings: Settings;
  onShortcutChange: (accelerator: string) => Promise<void>;
  onClose: () => void;
}

export function SettingsDialog({ settings, onShortcutChange, onClose }: SettingsDialogProps) {
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "info" | "error" } | null>(null);
  const label = formatShortcut(settings.shortcut);

  async function save(accelerator: string) {
    setBusy(true);
    try {
      await onShortcutChange(accelerator);
      setMessage({ text: strings.shortcutSaved(formatShortcut(accelerator)), tone: "info" });
    } catch (err) {
      setMessage({ text: errorMessage(err), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  function onRecorderKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (!recording) return;
    // Keep every key, Esc and Tab included, away from the dialog and the panel while recording.
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") {
      setRecording(false);
      return;
    }
    const result = shortcutFromEvent(e);
    if (result.status === "incomplete") return;
    if (result.status === "needsModifier") {
      setMessage({ text: strings.shortcutNeedsModifier, tone: "error" });
      return;
    }
    if (result.status === "unsupported") {
      setMessage({ text: strings.shortcutUnsupported, tone: "error" });
      return;
    }
    setRecording(false);
    void save(result.accelerator);
  }

  return (
    <Dialog title={strings.settingsTitle} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 flex-col">
            <span className="font-medium text-text-primary">{strings.shortcutLabel}</span>
            <span className="text-[11px] leading-[14px] text-text-secondary">{strings.shortcutHint}</span>
          </div>
          <button
            type="button"
            data-autofocus
            aria-label={recording ? strings.shortcutRecording : strings.shortcutChange(label)}
            aria-pressed={recording}
            disabled={busy}
            onClick={() => {
              setMessage(null);
              setRecording((r) => !r);
            }}
            onKeyDown={onRecorderKey}
            onBlur={() => setRecording(false)}
            className={`h-7 min-w-24 shrink-0 rounded-[var(--radius-control)] border px-2 text-[13px] tabular-nums transition-colors duration-100 ${
              recording
                ? "border-transparent bg-control-active text-text-secondary shadow-[0_0_0_2px_var(--accent)]"
                : "border-card-border text-text-primary hover:bg-control-hover"
            }`}
          >
            {recording ? strings.shortcutRecording : label}
          </button>
        </div>

        {message && (
          <p
            role={message.tone === "error" ? "alert" : "status"}
            className={`-mt-2 text-[11px] leading-[14px] ${message.tone === "error" ? "text-danger-text" : "text-text-secondary"}`}
          >
            {message.text}
          </p>
        )}

        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 flex-col">
            <span className="font-medium text-text-primary">{strings.backup}</span>
            <span className="text-[11px] leading-[14px] text-text-secondary">{strings.backupBody}</span>
          </div>
          <span className="shrink-0 rounded-[var(--radius-control)] bg-control-hover px-2 py-0.5 text-[11px] leading-[14px] text-text-secondary">
            {strings.comingSoon}
          </span>
        </div>

        <div className="flex justify-end">
          <DialogButton variant="primary" onClick={onClose}>
            {strings.done}
          </DialogButton>
        </div>
      </div>
    </Dialog>
  );
}
