import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ClipStrip } from "./ClipStrip";
import type { Clip } from "../lib/types";

const clip = (over: Partial<Clip>): Clip => ({
  id: 1,
  kind: "text",
  content: "halo",
  imagePath: null,
  imageWidth: null,
  imageHeight: null,
  preview: null,
  charCount: 4,
  sourceAppId: null,
  sourceAppName: null,
  pinboardId: null,
  createdAt: Date.now(),
  lastUsedAt: Date.now(),
  ...over,
});

const noop = () => {};

describe("ClipStrip", () => {
  it("shows the loading state", () => {
    render(<ClipStrip state={{ status: "loading" }} query="" selectedId={null} onSelect={noop} onActivate={noop} onMenu={noop} onRetry={noop} />);
    expect(screen.getByRole("status")).toHaveTextContent("Memuat riwayat");
  });

  it("shows the error state and retries", async () => {
    const onRetry = vi.fn();
    render(
      <ClipStrip
        state={{ status: "error", message: "Database terkunci." }}
        query=""
        selectedId={null}
        onSelect={noop}
        onActivate={noop} onMenu={noop}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Database terkunci.");
    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("shows the empty history message", () => {
    render(<ClipStrip state={{ status: "ready", clips: [] }} query="" selectedId={null} onSelect={noop} onActivate={noop} onMenu={noop} onRetry={noop} />);
    expect(screen.getByText(/Belum ada riwayat/)).toBeInTheDocument();
  });

  it("shows a no-results message that names the query", () => {
    render(
      <ClipStrip state={{ status: "ready", clips: [] }} query="resi" selectedId={null} onSelect={noop} onActivate={noop} onMenu={noop} onRetry={noop} />,
    );
    expect(screen.getByText("Tidak ada yang cocok dengan “resi”.")).toBeInTheDocument();
  });

  it("renders cards with type label, footer, and shortcut keycap", async () => {
    const onSelect = vi.fn();
    const clips = [
      clip({ id: 1 }),
      clip({ id: 2, kind: "link", content: "https://contoh.id/a", charCount: 19 }),
      clip({ id: 3, kind: "image", content: null, imagePath: `${"a".repeat(64)}.png`, imageWidth: 1400, imageHeight: 1200 }),
    ];
    render(<ClipStrip state={{ status: "ready", clips }} query="" selectedId={1} onSelect={onSelect} onActivate={noop} onMenu={noop} onRetry={noop} />);

    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(3);
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options[0]).toHaveTextContent("Teks");
    expect(options[0]).toHaveTextContent("4 karakter");
    expect(options[1]).toHaveTextContent("contoh.id");
    expect(options[2]).toHaveTextContent("1400 × 1200");
    expect(options[2]).toHaveTextContent("⌘3");
    expect(screen.getByRole("img", { name: "Gambar 1400 × 1200 piksel" })).toHaveAttribute(
      "src",
      `cpm-image://localhost/${"a".repeat(64)}.thumb.png`,
    );

    await userEvent.click(options[1]);
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("renders only nearby cards when the list is long", () => {
    const many = Array.from({ length: 300 }, (_, i) => clip({ id: i + 1, content: `item ${i + 1}` }));
    render(
      <ClipStrip
        state={{ status: "ready", clips: many }}
        query=""
        selectedId={1}
        onSelect={noop}
        onActivate={noop}
        onMenu={noop}
        onRetry={noop}
      />,
    );
    const options = screen.getAllByRole("option");
    expect(options.length).toBeLessThan(20);
    expect(options[0]).toHaveAttribute("aria-setsize", "300");
    expect(options[0]).toHaveAttribute("aria-posinset", "1");
  });

  it("renders every card when the list is short", () => {
    const few = Array.from({ length: 100 }, (_, i) => clip({ id: i + 1 }));
    render(
      <ClipStrip
        state={{ status: "ready", clips: few }}
        query=""
        selectedId={1}
        onSelect={noop}
        onActivate={noop}
        onMenu={noop}
        onRetry={noop}
      />,
    );
    expect(screen.getAllByRole("option")).toHaveLength(100);
  });
});

describe("image card", () => {
  it("says so when the thumbnail cannot be loaded", () => {
    const image = clip({ id: 9, kind: "image", content: null, imagePath: `${"b".repeat(64)}.png`, imageWidth: 10, imageHeight: 10 });
    render(<ClipStrip state={{ status: "ready", clips: [image] }} query="" selectedId={9} onSelect={noop} onActivate={noop} onMenu={noop} onRetry={noop} />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByText("Gambar tidak bisa ditampilkan.")).toBeInTheDocument();
  });
});
