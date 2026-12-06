import { describe, expect, it } from "vitest";
import { relativeTime } from "./time";

describe("relativeTime", () => {
  const now = 1_700_000_000_000;

  it("says baru saja under 45 seconds", () => {
    expect(relativeTime(now - 10_000, now)).toBe("just now");
  });

  it("uses minutes, hours, and days", () => {
    expect(relativeTime(now - 3 * 60_000, now)).toBe("3 minutes ago");
    expect(relativeTime(now - 2 * 3_600_000, now)).toBe("2 hours ago");
    expect(relativeTime(now - 3 * 86_400_000, now)).toBe("3 days ago");
  });
});
