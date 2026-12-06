import { useCallback, useEffect, useState } from "react";
import { errorMessage, getClips, onClipsChanged } from "../lib/ipc";
import type { LoadState } from "../lib/types";

/**
 * Above the backend's default of 200 so a full history (500 items) is reachable; the strip
 * virtualizes long lists.
 */
const LIST_LIMIT = 1000;

/**
 * Clips for the history (`pinboardId` undefined) or one pinboard, filtered by `query`.
 * Reloads when the backend emits `clips://changed`. After the first load the current
 * list stays on screen while a new one is fetched, so typing never flashes a spinner.
 */
export function useClips(query: string, pinboardId?: number) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    // `active` drops responses from a previous query that arrive late.
    let active = true;
    getClips({ query: query || undefined, pinboardId, limit: LIST_LIMIT }).then(
      (clips) => {
        if (active) setState({ status: "ready", clips });
      },
      (err: unknown) => {
        if (active) setState({ status: "error", message: errorMessage(err) });
      },
    );
    return () => {
      active = false;
    };
  }, [query, pinboardId, reloadKey]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void onClipsChanged(() => setReloadKey((k) => k + 1)).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setReloadKey((k) => k + 1);
  }, []);

  return { state, retry };
}
