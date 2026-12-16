import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { errorMessage } from "../lib/ipc";
import { formatShortcut, shortcutFromEvent } from "../lib/shortcut";
import { strings } from "../lib/strings";
import type { Settings } from "../lib/types";
import { Dialog, DialogButton } from "./Dialog";
import { Switch } from "./Switch";

interface RowMessage {
  text: string;
  tone: "info" | "error";
}

interface SettingsDialogProps {
  settings: Settings;
  onShortcutChange: (accelerator: string) => Promise<void>;
  onStartAtLoginChange: (enabled: boolean) => Promise<void>;
  onCheckForUpdates: () => void;
  onClose: () => void;
}

interface SettingsRowProps {
  label: string;
  hint: string;
  /** Replaces the hint, so feedback sits next to the control it is about. */
  message?: RowMessage | null;
  children: (ids: { labelId: string; hintId: string }) => ReactNode;
}

function SettingsRow({ label, hint, message, children }: SettingsRowProps) {
  const labelId = useId();
  const hintId = useId();
  return (
    <div className="flex items-center justify-between gap-4 px-3 py-2">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span id={labelId} className="font-medium leading-4 text-text-primary">
          {label}
        </span>
        {/* Keyed, so a message is a new element and screen readers announce it. */}
        <span
          key={message?.text ?? "hint"}
          id={hintId}
          role={message ? (message.tone === "error" ? "alert" : "status") : undefined}
          className={`text-[11px] leading-[14px] ${message?.tone === "error" ? "text-danger-text" : "text-text-secondary"}`}
        >
          {message?.text ?? hint}
        </span>
      </div>
      {children({ labelId, hintId })}
    </div>
  );
}

export function SettingsDialog({ settings, onShortcutChange, onStartAtLoginChange, onCheckForUpdates, onClose }: SettingsDialogProps) {
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<RowMessage | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginMessage, setLoginMessage] = useState<RowMessage | null>(null);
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

  async function toggleStartAtLogin(enabled: boolean) {
    if (loginBusy) return;
    setLoginBusy(true);
    setLoginMessage(null);
    try {
      await onStartAtLoginChange(enabled);
    } catch (err) {
      setLoginMessage({ text: errorMessage(err), tone: "error" });
    } finally {
      setLoginBusy(false);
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
    <Dialog title={strings.settingsTitle} width="wide" onClose={onClose}>
      <div className="mb-4 divide-y divide-card-border rounded-[var(--radius-menu)] border border-card-border">
        <SettingsRow label={strings.startAtLogin} hint={strings.startAtLoginHint} message={loginMessage}>
          {({ labelId, hintId }) => (
            <Switch
              checked={settings.startAtLogin}
              onChange={(on) => void toggleStartAtLogin(on)}
              labelledBy={labelId}
              describedBy={hintId}
            />
          )}
        </SettingsRow>

        <SettingsRow label={strings.shortcutLabel} hint={strings.shortcutHint} message={message}>
          {({ hintId }) => (
            <button
              type="button"
              aria-label={recording ? strings.shortcutRecording : strings.shortcutChange(label)}
              aria-describedby={hintId}
              aria-pressed={recording}
              disabled={busy}
              onClick={(e) => {
                // WebKit does not focus a clicked button, and recording needs its key events.
                e.currentTarget.focus();
                setMessage(null);
                setRecording((r) => !r);
              }}
              onKeyDown={onRecorderKey}
              onBlur={() => setRecording(false)}
              className={`h-7 min-w-24 shrink-0 rounded-[var(--radius-control)] border px-2 text-[13px] tabular-nums transition-colors duration-100 disabled:opacity-50 ${
                recording
                  ? "border-transparent bg-control-active text-text-primary shadow-[0_0_0_2px_var(--accent)]"
                  : "border-card-border text-text-primary hover:bg-control-hover active:bg-control-active"
              }`}
            >
              {recording ? strings.shortcutRecording : label}
            </button>
          )}
        </SettingsRow>

        <SettingsRow label={strings.appVersion(settings.version)} hint={strings.updateHint}>
          {() => <DialogButton onClick={onCheckForUpdates}>{strings.checkForUpdates}</DialogButton>}
        </SettingsRow>
      </div>

      <div className="flex justify-end">
        <DialogButton variant="primary" onClick={onClose}>
          {strings.done}
        </DialogButton>
      </div>
    </Dialog>
  );
}
