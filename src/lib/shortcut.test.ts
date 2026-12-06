import { describe, expect, it } from "vitest";
import { formatShortcut, shortcutFromEvent } from "./shortcut";

const key = (over: Partial<Parameters<typeof shortcutFromEvent>[0]>) => ({
  key: "v",
  code: "KeyV",
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...over,
});

describe("formatShortcut", () => {
  it("uses macOS symbols in menu order", () => {
    expect(formatShortcut("Super+Shift+KeyV")).toBe("⇧⌘V");
    expect(formatShortcut("Control+Alt+Space")).toBe("⌃⌥Spasi");
    expect(formatShortcut("CmdOrCtrl+Digit1")).toBe("⌘1");
  });
});

describe("shortcutFromEvent", () => {
  it("builds an accelerator from modifiers and the physical key", () => {
    expect(shortcutFromEvent(key({ metaKey: true, shiftKey: true }))).toEqual({
      status: "ok",
      accelerator: "Shift+Super+KeyV",
    });
  });

  it("waits while only modifiers are held", () => {
    expect(shortcutFromEvent(key({ key: "Meta", code: "MetaLeft", metaKey: true }))).toEqual({ status: "incomplete" });
  });

  it("rejects a key without ⌘, ⌃, or ⌥", () => {
    expect(shortcutFromEvent(key({ shiftKey: true }))).toEqual({ status: "needsModifier" });
  });

  it("rejects keys it cannot name", () => {
    expect(shortcutFromEvent(key({ key: "Dead", code: "IntlBackslash", metaKey: true }))).toEqual({
      status: "unsupported",
    });
  });
});
