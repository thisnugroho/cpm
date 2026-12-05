import { useState } from "react";
import { ClipStrip } from "./components/ClipStrip";
import { TopBar } from "./components/TopBar";
import type { LoadState } from "./lib/types";
import { strings } from "./lib/strings";

// M0 shell: there is no backend data yet, so the strip starts empty.
// M1 replaces this with useClips() backed by the get_clips command.
const state: LoadState = { status: "ready", clips: [] };

export default function App() {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  return (
    <main
      aria-label={strings.appName}
      className="flex h-full flex-col overflow-hidden rounded-[var(--radius-panel)] bg-panel-fill"
    >
      <h1 className="sr-only">{strings.appName}</h1>
      <TopBar query={query} onQueryChange={setQuery} />
      <ClipStrip
        state={state}
        query={query}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onRetry={() => window.location.reload()}
      />
    </main>
  );
}
