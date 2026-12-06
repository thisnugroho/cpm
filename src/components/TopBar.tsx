import type { RefObject } from "react";
import { strings } from "../lib/strings";
import { SearchIcon } from "./Icons";

interface TopBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  /** Last failed action, such as a copy the backend refused. */
  error: string | null;
}

export function TopBar({ query, onQueryChange, inputRef, error }: TopBarProps) {
  return (
    <header className="relative flex h-11 shrink-0 items-center justify-center gap-2 px-4">
      <label
        htmlFor="search"
        className="flex h-7 items-center gap-1.5 rounded-[var(--radius-control)] px-2 text-text-secondary-on-panel transition-colors duration-100 focus-within:bg-control-active hover:bg-control-hover"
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

      <div role="tablist" aria-label={strings.tabListLabel} className="flex items-center gap-1">
        <button
          type="button"
          role="tab"
          aria-selected="true"
          className="h-7 rounded-[var(--radius-control)] bg-control-active px-2.5 text-[13px] font-medium leading-4 text-text-primary"
        >
          {strings.tabClipboard}
        </button>
      </div>

      {error && (
        <p role="alert" className="absolute right-4 max-w-[40%] truncate text-[11px] leading-[14px] text-text-secondary-on-panel">
          {error}
        </p>
      )}
    </header>
  );
}
