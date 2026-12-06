import { useId, useState, type FormEvent } from "react";
import { errorMessage } from "../lib/ipc";
import { strings } from "../lib/strings";
import { Dialog, DialogButton } from "./Dialog";

/** Same limit as `clips::TITLE_MAX` in Rust. */
const TITLE_MAX = 80;

interface ClipTitleFormProps {
  title: string | null;
  /** An empty string removes the title. */
  onSubmit: (title: string) => Promise<void>;
  onClose: () => void;
}

export function ClipTitleForm({ title, onSubmit, onClose }: ClipTitleFormProps) {
  const [value, setValue] = useState(title ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hintId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(value.trim());
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Dialog title={strings.titleDialog} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] leading-[14px] text-text-secondary">{strings.titleLabel}</span>
          <input
            data-autofocus
            value={value}
            onChange={(e) => setValue(e.currentTarget.value)}
            onFocus={(e) => e.currentTarget.select()}
            aria-describedby={title ? hintId : undefined}
            maxLength={TITLE_MAX}
            placeholder={strings.titlePlaceholder}
            autoComplete="off"
            spellCheck={false}
            className="h-7 rounded-[var(--radius-control)] border border-card-border bg-transparent px-2 text-text-primary placeholder:text-text-secondary focus:border-transparent focus:outline-2 focus:outline-[var(--accent)]"
          />
        </label>
        {title && (
          <p id={hintId} className="-mt-2 text-[11px] leading-[14px] text-text-secondary">
            {strings.titleHint}
          </p>
        )}

        {error && (
          <p role="alert" className="text-[11px] leading-[14px] text-danger-text">
            {error}
          </p>
        )}

        <div className="mt-1 flex justify-end gap-2">
          <DialogButton onClick={onClose}>{strings.cancel}</DialogButton>
          <DialogButton type="submit" variant="primary" disabled={busy || (!title && !value.trim())}>
            {strings.save}
          </DialogButton>
        </div>
      </form>
    </Dialog>
  );
}
