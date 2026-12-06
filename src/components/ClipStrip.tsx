import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Clip, LoadState } from "../lib/types";
import { strings } from "../lib/strings";
import { ClipCard } from "./ClipCard";

interface ClipStripProps {
  state: LoadState;
  query: string;
  selectedId: number | null;
  onSelect: (id: number) => void;
  /** Enter, double-click, or ⌘n: paste the clip (`paste` false: copy only). */
  onActivate: (id: number, paste: boolean) => void;
  onMenu: (id: number, x: number, y: number) => void;
  onRetry: () => void;
  draggingId?: number | null;
  onDragStart?: (id: number) => void;
  onDragEnd?: () => void;
  /** Current panel shortcut, for the empty history message. */
  shortcutLabel?: string;
  /** True on a pinboard tab, which has its own empty message. */
  inBoard?: boolean;
}

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-text-secondary-on-panel">
      {children}
    </div>
  );
}

export function ClipStrip({
  state,
  query,
  selectedId,
  onSelect,
  onActivate,
  onMenu,
  onRetry,
  inBoard = false,
  shortcutLabel = "⇧⌘V",
  draggingId = null,
  onDragStart = () => {},
  onDragEnd = () => {},
}: ClipStripProps) {
  if (state.status === "loading") {
    return (
      <Message>
        {/* Hidden for the first 150 ms so fast loads never flash (DESIGN.md §7). */}
        <p role="status" className="cpm-delayed">
          {strings.loading}
        </p>
      </Message>
    );
  }

  if (state.status === "error") {
    return (
      <Message>
        <div role="alert">
          <p className="font-medium text-text-primary">{strings.errorTitle}</p>
          <p>{state.message}</p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="h-7 rounded-[var(--radius-control)] bg-control-hover px-3 font-medium text-text-primary transition-colors duration-100 hover:bg-control-active active:bg-control-active"
        >
          {strings.retry}
        </button>
      </Message>
    );
  }

  if (state.clips.length === 0) {
    return (
      <Message>
        <p>{query ? strings.noResults(query) : inBoard ? strings.emptyBoard : strings.emptyHistory(shortcutLabel)}</p>
      </Message>
    );
  }

  return (
    <Cards
      clips={state.clips}
      selectedId={selectedId}
      onSelect={onSelect}
      onActivate={onActivate}
      onMenu={onMenu}
      draggingId={draggingId}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    />
  );
}

/** Lists longer than this render only the cards near the viewport (AGENTS.md §6). */
export const VIRTUALIZE_AFTER = 100;
const CARD_WIDTH = 236;
const CARD_HEIGHT = 224;
const GAP = 12;
const STRIDE = CARD_WIDTH + GAP;
const PAD = 16;
const OVERSCAN = 4;

interface CardsProps {
  clips: Clip[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onActivate: (id: number, paste: boolean) => void;
  onMenu: (id: number, x: number, y: number) => void;
  draggingId: number | null;
  onDragStart: (id: number) => void;
  onDragEnd: () => void;
}

function Cards({ clips, selectedId, onSelect, onActivate, onMenu, draggingId, onDragStart, onDragEnd }: CardsProps) {
  const virtual = clips.length > VIRTUALIZE_AFTER;
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!virtual || !el) return;
    const update = () => setView({ left: el.scrollLeft, width: el.clientWidth });
    update();
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [virtual]);

  // Cards scroll themselves into view; in the virtual strip the selected one may not exist yet.
  const selectedIndex = clips.findIndex((c) => c.id === selectedId);
  useEffect(() => {
    const el = ref.current;
    if (!virtual || !el || selectedIndex < 0) return;
    const left = PAD + selectedIndex * STRIDE;
    const right = left + CARD_WIDTH;
    if (left - PAD < el.scrollLeft) el.scrollLeft = left - PAD;
    else if (right + PAD > el.scrollLeft + el.clientWidth) el.scrollLeft = right + PAD - el.clientWidth;
  }, [virtual, selectedIndex]);

  const first = virtual ? Math.max(0, Math.floor((view.left - PAD) / STRIDE) - OVERSCAN) : 0;
  const last = virtual ? Math.min(clips.length, Math.ceil((view.left + view.width) / STRIDE) + OVERSCAN) : clips.length;

  const cards = clips.slice(first, last).map((clip, offset) => {
    const i = first + offset;
    return (
      <ClipCard
        key={clip.id}
        clip={clip}
        position={i + 1}
        total={clips.length}
        selected={clip.id === selectedId}
        onSelect={() => onSelect(clip.id)}
        onActivate={(paste) => onActivate(clip.id, paste)}
        onMenu={(x, y) => onMenu(clip.id, x, y)}
        dragging={clip.id === draggingId}
        onDragStart={() => onDragStart(clip.id)}
        onDragEnd={onDragEnd}
        autoScroll={!virtual}
        style={virtual ? { position: "absolute", top: 0, left: i * STRIDE } : undefined}
      />
    );
  });

  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={strings.stripLabel}
      aria-orientation="horizontal"
      className="flex flex-1 items-center gap-3 overflow-x-auto scroll-smooth px-4 pb-4 [scrollbar-width:none]"
    >
      {virtual ? (
        <div
          className="relative shrink-0"
          style={{ width: clips.length * STRIDE - GAP + PAD, height: CARD_HEIGHT }}
        >
          {cards}
        </div>
      ) : (
        cards
      )}
    </div>
  );
}
