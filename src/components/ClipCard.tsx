import { useEffect, useRef, useState, type CSSProperties } from "react";
import { thumbnailUrl } from "../lib/ipc";
import type { Clip, ClipKind } from "../lib/types";
import { strings } from "../lib/strings";
import { relativeTime } from "../lib/time";

const headerClass: Record<ClipKind, string> = {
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
  /** `paste` is false when ⌥ is held: copy without pasting. */
  onActivate: (paste: boolean) => void;
  onMenu: (x: number, y: number) => void;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  /** Number of cards in the whole list, which can be larger than what is rendered. */
  total: number;
  /** Off when the virtualized strip scrolls itself. */
  autoScroll?: boolean;
  style?: CSSProperties;
}

/** Drag payload type: only CPM's own drop targets accept it, so dropping in another app does nothing. */
export const CLIP_DRAG_TYPE = "application/x-cpm-clip";

/** DOM id of a card, used to anchor keyboard-opened menus. */
export const cardDomId = (id: number) => `clip-${id}`;

function hostname(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function footerText(clip: Clip): string {
  if (clip.kind === "image" && clip.imageWidth && clip.imageHeight) {
    return `${clip.imageWidth} × ${clip.imageHeight}`;
  }
  if (clip.kind === "link" && clip.content) {
    return strings.charCount(clip.content.length);
  }
  return clip.charCount != null ? strings.charCount(clip.charCount) : "";
}

function ImageBody({ clip, src }: { clip: Clip; src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <p className="flex-1 px-3 pt-3 text-text-secondary">{strings.imageMissing}</p>;
  }
  return (
    <div className="min-h-0 flex-1 overflow-hidden">
      <img
        src={src}
        alt={strings.imageAlt(clip.imageWidth ?? 0, clip.imageHeight ?? 0)}
        draggable={false}
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}

function Body({ clip }: { clip: Clip }) {
  const src = thumbnailUrl(clip);
  if (src) return <ImageBody clip={clip} src={src} />;

  const text = clip.preview ?? clip.content ?? "";
  const host = clip.kind === "link" && clip.content ? hostname(clip.content) : null;

  if (host) {
    return (
      <div className="flex flex-1 flex-col gap-1 overflow-hidden px-3 pt-3">
        <p className="truncate text-[15px] font-semibold leading-5 text-text-primary">{host}</p>
        <p className="line-clamp-4 break-all text-text-secondary">{clip.content}</p>
      </div>
    );
  }
  return (
    // The clamp sits on an inner element: stretched to fill the card, it would show part of line 8.
    <div className="min-h-0 flex-1 overflow-hidden px-3 pt-3">
      <p className="line-clamp-7 break-words whitespace-pre-wrap text-text-primary">{text}</p>
    </div>
  );
}

export function ClipCard({
  clip,
  position,
  selected,
  onSelect,
  onActivate,
  onMenu,
  dragging,
  onDragStart,
  onDragEnd,
  total,
  autoScroll = true,
  style,
}: ClipCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected && autoScroll) ref.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [selected, autoScroll]);

  return (
    <div
      ref={ref}
      id={cardDomId(clip.id)}
      role="option"
      aria-selected={selected}
      aria-posinset={position}
      aria-setsize={total}
      style={style}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      onDoubleClick={(e) => onActivate(!e.altKey)}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(CLIP_DRAG_TYPE, String(clip.id));
        e.dataTransfer.effectAllowed = "copyMove";
        onSelect();
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onContextMenu={(e) => {
        e.preventDefault();
        onSelect();
        onMenu(e.clientX, e.clientY);
      }}
      className={[
        "flex h-[224px] w-[236px] shrink-0 flex-col overflow-hidden rounded-[var(--radius-card)] border bg-card-bg transition-[border-color,box-shadow,opacity] duration-100",
        dragging ? "opacity-50" : "",
        selected
          ? "border-transparent shadow-[0_0_0_2px_var(--color-card-bg),0_0_0_5px_var(--accent)]"
          : "border-card-border hover:border-card-border-hover",
      ].join(" ")}
    >
      <div className={`flex h-11 shrink-0 items-center justify-between gap-2 px-3 text-on-type ${headerClass[clip.kind]}`}>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[13px] font-semibold leading-4">{clip.title ?? strings.kind[clip.kind]}</span>
          <time
            dateTime={new Date(clip.lastUsedAt).toISOString()}
            className="truncate text-[11px] leading-[14px] tabular-nums"
          >
            {clip.title
              ? strings.kindAndTime(strings.kind[clip.kind], relativeTime(clip.lastUsedAt))
              : relativeTime(clip.lastUsedAt)}
          </time>
        </div>
        {position <= 9 && (
          <kbd className="rounded-[var(--radius-keycap)] border border-white/70 px-1.5 font-sans text-[11px] leading-[16px] tabular-nums">
            ⌘{position}
          </kbd>
        )}
      </div>

      <Body clip={clip} />

      <div className="flex h-7 shrink-0 items-center justify-center px-3 text-[11px] leading-[14px] tabular-nums text-text-secondary">
        <span className="truncate">{footerText(clip)}</span>
      </div>
    </div>
  );
}
