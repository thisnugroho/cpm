import type { Clip, ClipKind } from "../lib/types";
import { strings } from "../lib/strings";
import { relativeTime } from "../lib/time";

const dotClass: Record<ClipKind, string> = {
  text: "bg-type-text",
  link: "bg-type-link",
  image: "bg-type-image",
};

interface ClipCardProps {
  clip: Clip;
  /** 1-based position; cards 1 to 9 show their ⌘ shortcut. */
  position: number;
  selected: boolean;
  onSelect: () => void;
}

function footerText(clip: Clip): string {
  if (clip.kind === "image" && clip.imageWidth && clip.imageHeight) {
    return `${clip.imageWidth} × ${clip.imageHeight}`;
  }
  if (clip.kind === "link" && clip.content) {
    try {
      return new URL(clip.content).hostname;
    } catch {
      return clip.content;
    }
  }
  return clip.charCount != null ? strings.charCount(clip.charCount) : "";
}

export function ClipCard({ clip, position, selected, onSelect }: ClipCardProps) {
  const body = clip.preview ?? clip.content ?? "";

  return (
    <div
      role="option"
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      className={[
        "flex h-[212px] w-[220px] shrink-0 flex-col rounded-[var(--radius-card)] border bg-card-bg transition-colors duration-100",
        selected
          ? "border-transparent shadow-[0_0_0_1px_var(--color-card-bg),0_0_0_3px_var(--accent)]"
          : "border-card-border hover:border-card-border-hover",
      ].join(" ")}
    >
      <div className="flex h-8 items-center justify-between px-3">
        <span className="flex items-center gap-1.5 text-[13px] font-medium leading-4 text-text-secondary">
          <span className={`size-2 rounded-full ${dotClass[clip.kind]}`} aria-hidden="true" />
          {strings.kind[clip.kind]}
        </span>
        <time
          dateTime={new Date(clip.lastUsedAt).toISOString()}
          className="text-[11px] leading-[14px] tabular-nums text-text-secondary"
        >
          {relativeTime(clip.lastUsedAt)}
        </time>
      </div>

      <p className="line-clamp-6 flex-1 overflow-hidden px-3 break-words whitespace-pre-wrap text-text-primary">
        {body}
      </p>

      <div className="flex h-6 items-center justify-between px-3 pb-1 text-[11px] leading-[14px] tabular-nums text-text-secondary">
        <span className="truncate">{footerText(clip)}</span>
        {position <= 9 && (
          <kbd className="rounded-[var(--radius-keycap)] border border-card-border px-1 font-sans">
            ⌘{position}
          </kbd>
        )}
      </div>
    </div>
  );
}
