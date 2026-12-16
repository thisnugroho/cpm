import { useCallback, useEffect, useState } from "react";
import { getSettings, setShortcut, setStartAtLogin } from "../lib/ipc";
import type { Settings } from "../lib/types";

const FALLBACK: Settings = { shortcut: "Super+Shift+KeyV", shortcutRegistered: true, startAtLogin: false, version: "" };

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(FALLBACK);

  const refresh = useCallback(() => {
    getSettings().then(setSettings, () => {});
  }, []);

  useEffect(refresh, [refresh]);

  /** Rejects with the backend message; the previous shortcut stays in place. */
  const changeShortcut = useCallback(async (accelerator: string) => {
    setSettings(await setShortcut(accelerator));
  }, []);

  /** Rejects with the backend message; the setting stays as it was. */
  const changeStartAtLogin = useCallback(async (enabled: boolean) => {
    setSettings(await setStartAtLogin(enabled));
  }, []);

  return { settings, refresh, changeShortcut, changeStartAtLogin };
}
