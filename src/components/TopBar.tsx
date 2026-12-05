import { strings } from "../lib/strings";
import { SearchIcon } from "./Icons";

interface TopBarProps {
  query: string;
  onQueryChange: (query: string) => void;
}

export function TopBar({ query, onQueryChange }: TopBarProps) {
  return (
    <header className="flex h-11 shrink-0 items-center justify-center gap-2 px-4">
      <label
        htmlFor="search"
        className="flex h-7 items-center gap-1.5 rounded-[var(--radius-control)] px-2 text-text-secondary-on-panel transition-colors duration-100 focus-within:bg-control-active hover:bg-control-hover"
      >
        <SearchIcon />
        <span className="sr-only">{strings.searchLabel}</span>
        <input
          id="search"
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.currentTarget.value)}
          placeholder={strings.searchPlaceholder}
          autoComplete="off"
          spellCheck={false}
          className="w-24 bg-transparent text-[13px] text-text-primary placeholder:text-text-secondary-on-panel focus:w-60 focus:outline-none"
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
    </header>
  );
}
