import { useCallback, useEffect, useState } from "react";
import { getSettings, setShortcut } from "../lib/ipc";
import type { Settings } from "../lib/types";

const FALLBACK: Settings = { shortcut: "Super+Shift+KeyV", shortcutRegistered: true };

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(FALLBACK);

  useEffect(() => {
    let active = true;
    getSettings().then(
      (s) => {
        if (active) setSettings(s);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, []);

  /** Rejects with the backend message; the previous shortcut stays in place. */
  const changeShortcut = useCallback(async (accelerator: string) => {
    setSettings(await setShortcut(accelerator));
  }, []);

  return { settings, changeShortcut };
}
