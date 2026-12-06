import { useEffect, useState } from "react";
import { errorMessage, listPinboards, onPinboardsChanged } from "../lib/ipc";
import type { Pinboard } from "../lib/types";

/** Every pinboard in tab order. Reloads when the backend emits `pinboards://changed`. */
export function usePinboards() {
  const [boards, setBoards] = useState<Pinboard[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    listPinboards().then(
      (list) => {
        if (!active) return;
        setBoards(list);
        setError(null);
      },
      (err: unknown) => {
        if (active) setError(errorMessage(err));
      },
    );
    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void onPinboardsChanged(() => setReloadKey((k) => k + 1)).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  return { boards, error };
}
