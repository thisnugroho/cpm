import type { ReactNode } from "react";
import type { LoadState } from "../lib/types";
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
        <p>{query ? strings.noResults(query) : inBoard ? strings.emptyBoard : strings.emptyHistory}</p>
      </Message>
    );
  }

  return (
    <div
      role="listbox"
      aria-label={strings.stripLabel}
      aria-orientation="horizontal"
      className="flex flex-1 items-center gap-3 overflow-x-auto scroll-smooth px-4 pb-4 [scrollbar-width:none]"
    >
      {state.clips.map((clip, i) => (
        <ClipCard
          key={clip.id}
          clip={clip}
          position={i + 1}
          selected={clip.id === selectedId}
          onSelect={() => onSelect(clip.id)}
          onActivate={(paste) => onActivate(clip.id, paste)}
          onMenu={(x, y) => onMenu(clip.id, x, y)}
          dragging={clip.id === draggingId}
          onDragStart={() => onDragStart(clip.id)}
          onDragEnd={onDragEnd}
        />
      ))}
    </div>
  );
}
