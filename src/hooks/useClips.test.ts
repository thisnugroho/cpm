import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Clip } from "../lib/types";

const getClips = vi.fn();
let changed: (() => void) | undefined;
const unlisten = vi.fn();

vi.mock("../lib/ipc", async (importOriginal) => {
  const real = await importOriginal<typeof import("../lib/ipc")>();
  return {
    ...real,
    getClips: (...args: unknown[]) => getClips(...args),
    onClipsChanged: (handler: () => void) => {
      changed = handler;
      return Promise.resolve(unlisten);
    },
  };
});

const { useClips } = await import("./useClips");

const clip = (id: number, content: string): Clip => ({
  id,
  kind: "text",
  title: null,
  content,
  imagePath: null,
  imageWidth: null,
  imageHeight: null,
  preview: null,
  charCount: content.length,
  sourceAppId: null,
  sourceAppName: null,
  pinboardId: null,
  createdAt: 0,
  lastUsedAt: 0,
});

beforeEach(() => {
  getClips.mockReset();
  unlisten.mockReset();
  changed = undefined;
});

describe("useClips", () => {
  it("loads the history", async () => {
    getClips.mockResolvedValue([clip(1, "a")]);
    const { result } = renderHook(() => useClips(""));
    expect(result.current.state.status).toBe("loading");
    await waitFor(() => expect(result.current.state).toEqual({ status: "ready", clips: [clip(1, "a")] }));
    expect(getClips).toHaveBeenCalledWith({ query: undefined, pinboardId: undefined, limit: 1000 });
  });

  it("passes query and pinboard", async () => {
    getClips.mockResolvedValue([]);
    renderHook(() => useClips("resi", 3));
    await waitFor(() => expect(getClips).toHaveBeenCalledWith({ query: "resi", pinboardId: 3, limit: 1000 }));
  });

  it("reloads on clips://changed and unlistens on unmount", async () => {
    getClips.mockResolvedValueOnce([clip(1, "a")]).mockResolvedValueOnce([clip(2, "b"), clip(1, "a")]);
    const { result, unmount } = renderHook(() => useClips(""));
    await waitFor(() => expect(result.current.state.status).toBe("ready"));
    await waitFor(() => expect(changed).toBeDefined());

    act(() => changed?.());
    await waitFor(() => {
      const s = result.current.state;
      expect(s.status === "ready" && s.clips.length).toBe(2);
    });

    unmount();
    expect(unlisten).toHaveBeenCalled();
  });

  it("reports backend errors and retries", async () => {
    getClips.mockRejectedValueOnce("Database bermasalah: locked").mockResolvedValueOnce([]);
    const { result } = renderHook(() => useClips(""));
    await waitFor(() =>
      expect(result.current.state).toEqual({ status: "error", message: "Database bermasalah: locked" }),
    );
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.state).toEqual({ status: "ready", clips: [] }));
  });

  it("ignores a stale response when the query changes quickly", async () => {
    let resolveFirst: (v: Clip[]) => void = () => {};
    getClips
      .mockImplementationOnce(() => new Promise<Clip[]>((r) => (resolveFirst = r)))
      .mockResolvedValueOnce([clip(2, "baru")]);
    const { result, rerender } = renderHook(({ q }) => useClips(q), { initialProps: { q: "a" } });
    rerender({ q: "ab" });
    await waitFor(() => expect(result.current.state).toEqual({ status: "ready", clips: [clip(2, "baru")] }));
    act(() => resolveFirst([clip(1, "lama")]));
    expect(result.current.state).toEqual({ status: "ready", clips: [clip(2, "baru")] });
  });
});
