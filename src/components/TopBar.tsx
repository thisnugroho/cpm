import { useState, type DragEvent, type MouseEvent, type RefObject } from "react";
import { strings } from "../lib/strings";
import type { Pinboard } from "../lib/types";
import { boardDotClass } from "./BoardDialogs";
import { MoreIcon, PlusIcon, SearchIcon } from "./Icons";

export interface Notice {
  text: string;
  tone: "info" | "error";
}

interface TopBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  boards: Pinboard[];
  /** `null` is the clipboard history tab. */
  activeBoard: number | null;
  onTabChange: (boardId: number | null) => void;
  onBoardMenu: (board: Pinboard, x: number, y: number) => void;
  onCreateBoard: () => void;
  notice: Notice | null;
  paused: boolean;
  onResume: () => void;
  onMoreMenu: (x: number, y: number) => void;
  /** A card is being dragged; collection tabs and `+` accept it. */
  dragging?: boolean;
  onDropOnBoard?: (board: Pinboard) => void;
  onDropOnNew?: () => void;
}

const tabClass = (active: boolean, dropOver = false) =>
  [
    "flex h-7 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-[13px] font-medium leading-4 transition-[background-color,box-shadow] duration-100",
    active || dropOver ? "bg-control-active text-text-primary" : "text-text-secondary-on-panel hover:bg-control-hover",
    dropOver ? "shadow-[0_0_0_2px_var(--accent)]" : "",
  ].join(" ");

type DropTarget = number | "new";

export function TopBar({
  query,
  onQueryChange,
  inputRef,
  boards,
  activeBoard,
  onTabChange,
  onBoardMenu,
  onCreateBoard,
  notice,
  paused,
  onResume,
  onMoreMenu,
  dragging = false,
  onDropOnBoard = () => {},
  onDropOnNew = () => {},
}: TopBarProps) {
  const [over, setOver] = useState<DropTarget | null>(null);
  const dropOver = dragging ? over : null;

  /** Drag handlers for a target, or none when nothing is being dragged. */
  function dropProps(target: DropTarget, onDrop: () => void) {
    if (!dragging) return {};
    return {
      onDragOver: (e: DragEvent) => {
        e.preventDefault();
        // A card from a collection moves; a history card is copied (DESIGN.md §5).
        e.dataTransfer.dropEffect = activeBoard === null || target === "new" ? "copy" : "move";
        setOver(target);
      },
      onDragLeave: () => setOver((cur) => (cur === target ? null : cur)),
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        setOver(null);
        onDrop();
      },
    };
  }

  function openMenu(board: Pinboard, e: MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    onBoardMenu(board, e.clientX, e.clientY);
  }

  return (
    <header className="relative flex h-11 shrink-0 items-center justify-center gap-2 px-4">
      <label
        htmlFor="search"
        className="flex h-7 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] px-2 text-text-secondary-on-panel transition-colors duration-100 focus-within:bg-control-active hover:bg-control-hover"
      >
        <SearchIcon />
        <span className="sr-only">{strings.searchLabel}</span>
        <input
          ref={inputRef}
          id="search"
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.currentTarget.value)}
          placeholder={strings.searchPlaceholder}
          autoComplete="off"
          spellCheck={false}
          className={`bg-transparent text-[13px] text-text-primary placeholder:text-text-secondary-on-panel focus:outline-none ${
            query ? "w-60" : "w-16 focus:w-60"
          }`}
        />
      </label>

      <div
        role="tablist"
        aria-label={strings.tabListLabel}
        className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeBoard === null}
          tabIndex={-1}
          onClick={() => onTabChange(null)}
          className={tabClass(activeBoard === null)}
        >
          {strings.tabClipboard}
        </button>
        {boards.map((board) => (
          <button
            key={board.id}
            type="button"
            role="tab"
            aria-selected={activeBoard === board.id}
            tabIndex={-1}
            title={board.name}
            onClick={() => onTabChange(board.id)}
            onContextMenu={(e) => openMenu(board, e)}
            {...(board.id === activeBoard ? {} : dropProps(board.id, () => onDropOnBoard(board)))}
            className={tabClass(activeBoard === board.id, dropOver === board.id)}
          >
            <span aria-hidden="true" className={`pointer-events-none size-2 rounded-full ${boardDotClass[board.color]}`} />
            <span className="pointer-events-none max-w-[16ch] truncate">{board.name}</span>
          </button>
        ))}
      </div>

      <button
        type="button"
        aria-label={strings.newBoard}
        title={strings.newBoard}
        onClick={onCreateBoard}
        {...dropProps("new", onDropOnNew)}
        className={`flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] transition-[background-color,box-shadow] duration-100 ${
          dropOver === "new"
            ? "bg-control-active text-text-primary shadow-[0_0_0_2px_var(--accent)]"
            : "text-text-secondary-on-panel hover:bg-control-hover"
        }`}
      >
        <PlusIcon className="pointer-events-none" />
      </button>

      {paused && (
        <div className="absolute left-4 flex items-center gap-2">
          <p role="status" className="text-[11px] leading-[14px] text-text-secondary-on-panel">
            {strings.paused}
          </p>
          <button
            type="button"
            onClick={onResume}
            className="h-6 rounded-[var(--radius-control)] bg-control-hover px-2 text-[11px] font-medium leading-[14px] text-text-primary transition-colors duration-100 hover:bg-control-active"
          >
            {strings.resume}
          </button>
        </div>
      )}

      <div className="absolute right-4 flex max-w-[30%] items-center gap-2">
        {notice && (
          <p
            role={notice.tone === "error" ? "alert" : "status"}
            className="truncate text-[11px] leading-[14px] text-text-secondary-on-panel"
          >
            {notice.text}
          </p>
        )}
        <button
          type="button"
          aria-label={strings.moreMenu}
          title={strings.moreMenu}
          aria-haspopup="menu"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            onMoreMenu(r.right, r.bottom + 4);
          }}
          className="flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-text-secondary-on-panel transition-colors duration-100 hover:bg-control-hover"
        >
          <MoreIcon />
        </button>
      </div>
    </header>
  );
}
