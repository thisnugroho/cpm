import { useCallback, useEffect, useState } from "react";
import { checkForUpdates, errorMessage, getUpdateStatus, installUpdate, onUpdateChanged } from "../lib/ipc";
import type { UpdateStatus } from "../lib/types";

/** Mirrors the update state kept in Rust. Nothing here contacts the network until `check` is called. */
export function useUpdate() {
  const [update, setUpdate] = useState<UpdateStatus>({ status: "idle" });

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void onUpdateChanged(setUpdate).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    getUpdateStatus().then(
      (s) => {
        if (!cancelled) setUpdate(s);
      },
      () => {},
    );
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const fail = useCallback((err: unknown) => setUpdate({ status: "error", message: errorMessage(err) }), []);
  const check = useCallback(() => {
    checkForUpdates().catch(fail);
  }, [fail]);
  const install = useCallback(() => {
    installUpdate().catch(fail);
  }, [fail]);

  return { update, check, install };
}
