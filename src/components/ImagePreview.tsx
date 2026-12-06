import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { imageUrl, setPanelExpanded } from "../lib/ipc";
import { strings } from "../lib/strings";
import type { Clip } from "../lib/types";
import { DialogButton } from "./Dialog";

interface ImagePreviewProps {
  clip: Clip;
  /** `paste` is false for ⌥⏎: copy without pasting. */
  onActivate: (paste: boolean) => void;
  onClose: () => void;
}

/**
 * Full-size view of an image clip. The panel grows to fill the screen while this is open and
 * returns to the bottom strip when it closes, whichever way it closes.
 */
export function ImagePreview({ clip, onActivate, onClose }: ImagePreviewProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const src = imageUrl(clip);
  const width = clip.imageWidth ?? 0;
  const height = clip.imageHeight ?? 0;

  useEffect(() => {
    void setPanelExpanded(true);
    ref.current?.focus();
    return () => void setPanelExpanded(false);
  }, []);

  function onKeyDown(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === "Escape" || e.key === " ") {
      e.preventDefault();
      onClose();
    } else if (e.key === "Enter") {
      e.preventDefault();
      onActivate(!e.altKey);
    }
  }

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-30 flex flex-col rounded-[var(--radius-panel)] bg-panel-fill outline-none"
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 px-4">
        <h2 id={titleId} className="text-[13px] font-semibold leading-4 tabular-nums text-text-primary">
          {strings.previewTitle(width, height)}
        </h2>
        <div className="flex gap-2">
          <DialogButton onClick={onClose}>
            {strings.close} <span className="text-text-secondary">Esc</span>
          </DialogButton>
          <DialogButton variant="primary" onClick={() => onActivate(true)}>
            {strings.paste} <span className="opacity-70">⏎</span>
          </DialogButton>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-4 pb-4">
        {src && !failed ? (
          <img
            src={src}
            alt={strings.imageAlt(width, height)}
            draggable={false}
            onError={() => setFailed(true)}
            className="max-h-full max-w-full rounded-[var(--radius-card)] object-contain"
          />
        ) : (
          <p className="text-text-secondary">{strings.imageMissing}</p>
        )}
      </div>
    </div>
  );
}
