import { useState } from "react";
import { ClipStrip } from "./components/ClipStrip";
import { TopBar } from "./components/TopBar";
import { useClips } from "./hooks/useClips";
import { strings } from "./lib/strings";

export default function App() {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const { state, retry } = useClips(query);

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
        onRetry={retry}
      />
    </main>
  );
}
