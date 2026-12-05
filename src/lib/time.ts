import { strings } from "./strings";

const rtf = new Intl.RelativeTimeFormat("id", { numeric: "auto" });

/** "baru saja", "3 menit yang lalu", "2 hari yang lalu". */
export function relativeTime(thenMs: number, nowMs: number = Date.now()): string {
  const seconds = Math.round((thenMs - nowMs) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return strings.justNow;
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  return rtf.format(Math.round(seconds / 86400), "day");
}
