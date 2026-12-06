import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClipStrip } from "./components/ClipStrip";
import { TopBar } from "./components/TopBar";
import { useClips } from "./hooks/useClips";
import { copyClip, errorMessage, hidePanel, onPanelShown } from "./lib/ipc";
import { strings } from "./lib/strings";

export default function App() {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const { state, retry } = useClips(query);

  const clips = useMemo(() => (state.status === "ready" ? state.clips : []), [state]);
  // Fall back to the first card so Enter always has a target.
  const selected = clips.find((c) => c.id === selectedId)?.id ?? clips[0]?.id ?? null;

  const activate = useCallback((id: number) => {
    setActionError(null);
    copyClip(id).catch((err: unknown) => setActionError(errorMessage(err)));
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void onPanelShown(() => {
      setQuery("");
      setSelectedId(null);
      setActionError(null);
      searchRef.current?.blur();
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const index = clips.findIndex((c) => c.id === selected);

      if (e.key === "Escape") {
        e.preventDefault();
        if (query) setQuery("");
        else void hidePanel();
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        if (clips.length === 0) return;
        e.preventDefault();
        const step = e.key === "ArrowRight" ? 1 : -1;
        const next = Math.min(Math.max(index + step, 0), clips.length - 1);
        setSelectedId(clips[next].id);
        return;
      }
      if (e.key === "Enter" && selected != null) {
        e.preventDefault();
        activate(selected);
        return;
      }
      if (e.metaKey && /^[1-9]$/.test(e.key)) {
        const clip = clips[Number(e.key) - 1];
        if (clip) {
          e.preventDefault();
          activate(clip.id);
        }
        return;
      }
      // Typing anywhere starts a search; the key lands in the field that just got focus.
      const typing = e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey;
      if (typing && document.activeElement !== searchRef.current) {
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clips, selected, query, activate]);

  return (
    <main
      aria-label={strings.appName}
      className="flex h-full flex-col overflow-hidden rounded-[var(--radius-panel)] bg-panel-fill"
    >
      <h1 className="sr-only">{strings.appName}</h1>
      <TopBar
        query={query}
        onQueryChange={(q) => {
          setQuery(q);
          setSelectedId(null);
        }}
        inputRef={searchRef}
        error={actionError}
      />
      <ClipStrip
        state={state}
        query={query}
        selectedId={selected}
        onSelect={setSelectedId}
        onActivate={activate}
        onRetry={retry}
      />
    </main>
  );
}
