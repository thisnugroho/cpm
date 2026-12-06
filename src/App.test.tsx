import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { Clip } from "./lib/types";

const copyClip = vi.fn<(id: number) => Promise<null>>(() => Promise.resolve(null));
const hidePanel = vi.fn(() => Promise.resolve(null));
let panelShown: (() => void) | undefined;

const clip = (id: number, content: string): Clip => ({
  id,
  kind: "text",
  content,
  imagePath: null,
  imageWidth: null,
  imageHeight: null,
  preview: null,
  charCount: content.length,
  sourceAppId: null,
  sourceAppName: null,
  pinboardId: null,
  createdAt: Date.now(),
  lastUsedAt: Date.now(),
});

const clips = [clip(1, "satu"), clip(2, "dua"), clip(3, "tiga")];

vi.mock("./lib/ipc", async (importOriginal) => {
  const real = await importOriginal<typeof import("./lib/ipc")>();
  return {
    ...real,
    getClips: () => Promise.resolve(clips),
    copyClip: (id: number) => copyClip(id),
    hidePanel: () => hidePanel(),
    onClipsChanged: () => Promise.resolve(() => {}),
    onPanelShown: (handler: () => void) => {
      panelShown = handler;
      return Promise.resolve(() => {});
    },
  };
});

async function renderApp() {
  render(<App />);
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(3));
  return screen.getAllByRole("option");
}

describe("App keyboard", () => {
  afterEach(cleanup);

  beforeEach(() => {
    copyClip.mockClear();
    hidePanel.mockClear();
  });

  it("selects the first card, moves with arrows, and copies with Enter", async () => {
    const options = await renderApp();
    expect(options[0]).toHaveAttribute("aria-selected", "true");

    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(screen.getAllByRole("option")[2]).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{ArrowLeft}{Enter}");
    expect(copyClip).toHaveBeenCalledWith(2);
  });

  it("copies by position with ⌘ and a digit", async () => {
    await renderApp();
    await userEvent.keyboard("{Meta>}3{/Meta}");
    expect(copyClip).toHaveBeenCalledWith(3);
  });

  it("copies on double-click", async () => {
    const options = await renderApp();
    await userEvent.dblClick(options[1]);
    expect(copyClip).toHaveBeenCalledWith(2);
  });

  it("starts a search when typing, Esc clears it, then Esc hides the panel", async () => {
    await renderApp();
    const search = screen.getByRole("searchbox", { name: "Cari riwayat" });

    await userEvent.keyboard("du");
    expect(search).toHaveFocus();
    expect(search).toHaveValue("du");

    await userEvent.keyboard("{Escape}");
    expect(search).toHaveValue("");
    expect(hidePanel).not.toHaveBeenCalled();

    await userEvent.keyboard("{Escape}");
    expect(hidePanel).toHaveBeenCalledOnce();
  });

  it("resets search and selection when the panel is shown again", async () => {
    await renderApp();
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("x");

    panelShown?.();
    await waitFor(() => expect(screen.getByRole("searchbox", { name: "Cari riwayat" })).toHaveValue(""));
    expect(screen.getAllByRole("option")[0]).toHaveAttribute("aria-selected", "true");
  });
});
