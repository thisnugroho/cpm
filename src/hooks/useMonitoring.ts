import { useCallback, useEffect, useState } from "react";
import { errorMessage, getMonitoring, onMonitoringChanged, setMonitoring } from "../lib/ipc";

/**
 * Whether clipboard recording is on. The menu bar item can change it too, so the hook follows
 * `monitoring://changed` instead of trusting its own last write.
 */
export function useMonitoring(onError: (message: string) => void) {
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    let active = true;
    getMonitoring().then(
      (on) => {
        if (active) setEnabled(on);
      },
      (err: unknown) => {
        if (active) onError(errorMessage(err));
      },
    );
    return () => {
      active = false;
    };
  }, [onError]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void onMonitoringChanged(setEnabled).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const toggle = useCallback(
    (on: boolean) => {
      setMonitoring(on).catch((err: unknown) => onError(errorMessage(err)));
    },
    [onError],
  );

  return { enabled, setEnabled: toggle };
}
