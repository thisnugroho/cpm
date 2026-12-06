import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke: (...args: unknown[]) => invoke(...args) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

const ipc = await import("./ipc");

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue(undefined);
});

describe("ipc", () => {
  it("maps commands and camelCase arguments", async () => {
    await ipc.getClips({ query: "x", pinboardId: 2 });
    await ipc.copyClip(5);
    await ipc.addToPinboard(5, 2);
    await ipc.updatePinboard(2, { color: "green" });
    await ipc.clearHistory();

    expect(invoke.mock.calls).toEqual([
      ["get_clips", { query: "x", pinboardId: 2 }],
      ["copy_clip", { id: 5, paste: true }],
      ["add_to_pinboard", { clipId: 5, pinboardId: 2 }],
      ["update_pinboard", { id: 2, color: "green" }],
      ["clear_history"],
    ]);
  });

  it("turns any rejection into a message", () => {
    expect(ipc.errorMessage("Item 3 tidak ditemukan.")).toBe("Item 3 tidak ditemukan.");
    expect(ipc.errorMessage(new Error("boom"))).toBe("boom");
  });
});
