import { describe, expect, it } from "vitest";
import { relativeTime } from "./time";

describe("relativeTime", () => {
  const now = 1_700_000_000_000;

  it("says baru saja under 45 seconds", () => {
    expect(relativeTime(now - 10_000, now)).toBe("baru saja");
  });

  it("uses minutes, hours, and days", () => {
    expect(relativeTime(now - 3 * 60_000, now)).toBe("3 menit yang lalu");
    expect(relativeTime(now - 2 * 3_600_000, now)).toBe("2 jam yang lalu");
    expect(relativeTime(now - 3 * 86_400_000, now)).toBe("3 hari yang lalu");
  });
});
