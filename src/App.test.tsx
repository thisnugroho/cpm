import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { Clip, Pinboard } from "./lib/types";

const copyClip = vi.fn<(id: number, paste?: boolean) => Promise<null>>(() => Promise.resolve(null));
const hidePanel = vi.fn(() => Promise.resolve(null));
const getClips = vi.fn<(p: { pinboardId?: number }) => Promise<Clip[]>>();
const addToPinboard = vi.fn<(clipId: number, boardId: number) => Promise<null>>(() => Promise.resolve(null));
const createPinboard = vi.fn<(name: string, color: string) => Promise<Pinboard>>();
const deletePinboard = vi.fn<(id: number) => Promise<null>>(() => Promise.resolve(null));
const moveToPinboard = vi.fn<(clipId: number, boardId: number) => Promise<null>>(() => Promise.resolve(null));
const deleteClip = vi.fn<(id: number) => Promise<null>>(() => Promise.resolve(null));
const setMonitoring = vi.fn<(on: boolean) => Promise<null>>(() => Promise.resolve(null));
const clearHistory = vi.fn<() => Promise<null>>(() => Promise.resolve(null));
const setPanelExpanded = vi.fn<(on: boolean) => Promise<null>>(() => Promise.resolve(null));
const setShortcut = vi.fn<(s: string) => Promise<{ shortcut: string; shortcutRegistered: boolean }>>();
let settingsOpen: (() => void) | undefined;
let monitoringOn = true;
let shortcutOk = true;
let monitoringChanged: ((on: boolean) => void) | undefined;
let panelShown: (() => void) | undefined;

const board: Pinboard = { id: 7, name: "Link penting", color: "red", position: 0, createdAt: 0 };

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
    getClips: (p: { pinboardId?: number }) => getClips(p),
    listPinboards: () => Promise.resolve([board]),
    onPinboardsChanged: () => Promise.resolve(() => {}),
    addToPinboard: (clipId: number, boardId: number) => addToPinboard(clipId, boardId),
    createPinboard: (name: string, color: string) => createPinboard(name, color),
    deletePinboard: (id: number) => deletePinboard(id),
    deleteClip: (id: number) => deleteClip(id),
    moveToPinboard: (clipId: number, boardId: number) => moveToPinboard(clipId, boardId),
    getMonitoring: () => Promise.resolve(monitoringOn),
    setMonitoring: (on: boolean) => setMonitoring(on),
    onMonitoringChanged: (handler: (on: boolean) => void) => {
      monitoringChanged = handler;
      return Promise.resolve(() => {});
    },
    getSettings: () => Promise.resolve({ shortcut: "Super+Shift+KeyV", shortcutRegistered: shortcutOk }),
    setShortcut: (shortcut: string) => setShortcut(shortcut),
    onSettingsOpen: (handler: () => void) => {
      settingsOpen = handler;
      return Promise.resolve(() => {});
    },
    clearHistory: () => clearHistory(),
    copyClip: (id: number, paste?: boolean) => copyClip(id, paste),
    hidePanel: () => hidePanel(),
    setPanelExpanded: (on: boolean) => setPanelExpanded(on),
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
    vi.clearAllMocks();
    getClips.mockImplementation((p) => Promise.resolve(p.pinboardId ? [] : clips));
  });

  it("selects the first card, moves with arrows, and copies with Enter", async () => {
    const options = await renderApp();
    expect(options[0]).toHaveAttribute("aria-selected", "true");

    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(screen.getAllByRole("option")[2]).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{ArrowLeft}{Enter}");
    expect(copyClip).toHaveBeenCalledWith(2, true);
  });

  it("copies without pasting with ⌥⏎", async () => {
    await renderApp();
    await userEvent.keyboard("{Alt>}{Enter}{/Alt}");
    expect(copyClip).toHaveBeenCalledWith(1, false);
  });

  it("copies by position with ⌘ and a digit", async () => {
    await renderApp();
    await userEvent.keyboard("{Meta>}3{/Meta}");
    expect(copyClip).toHaveBeenCalledWith(3, true);
  });

  it("copies on double-click", async () => {
    const options = await renderApp();
    await userEvent.dblClick(options[1]);
    expect(copyClip).toHaveBeenCalledWith(2, true);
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

describe("App collections", () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    getClips.mockImplementation((p) => Promise.resolve(p.pinboardId ? [] : clips));
  });

  it("shows collection tabs and switches with Tab", async () => {
    await renderApp();
    const tab = await screen.findByRole("tab", { name: "Link penting" });
    expect(tab).toHaveAttribute("aria-selected", "false");

    await userEvent.keyboard("{Tab}");
    expect(tab).toHaveAttribute("aria-selected", "true");
    expect(getClips).toHaveBeenLastCalledWith(expect.objectContaining({ pinboardId: 7 }));
    expect(await screen.findByText(/Koleksi ini masih kosong/)).toBeInTheDocument();

    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(screen.getByRole("tab", { name: "Clipboard" })).toHaveAttribute("aria-selected", "true");
  });

  it("saves the selected card to a collection with ⌘S", async () => {
    await renderApp();
    await screen.findByRole("tab", { name: "Link penting" });
    await userEvent.keyboard("{Meta>}s{/Meta}");

    const menu = screen.getByRole("menu", { name: "Tindakan item" });
    expect(menu).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(addToPinboard).toHaveBeenCalledWith(1, 7);
    expect(await screen.findByRole("status")).toHaveTextContent("Disimpan ke Link penting.");
  });

  it("creates a collection from ⌘S and saves the card into it", async () => {
    createPinboard.mockResolvedValue({ ...board, id: 9, name: "Kode", color: "green" });
    await renderApp();
    await screen.findByRole("tab", { name: "Link penting" });

    await userEvent.keyboard("{Meta>}s{/Meta}");
    await userEvent.click(screen.getByRole("menuitem", { name: /koleksi baru/ }));
    const dialog = screen.getByRole("dialog", { name: "Koleksi baru" });
    expect(screen.getByRole("button", { name: "Simpan" })).toBeDisabled();

    await userEvent.keyboard("Kode");
    await userEvent.click(screen.getByRole("radio", { name: "Hijau" }));
    await userEvent.click(screen.getByRole("button", { name: "Simpan" }));

    expect(createPinboard).toHaveBeenCalledWith("Kode", "green");
    await waitFor(() => expect(addToPinboard).toHaveBeenCalledWith(1, 9));
    expect(dialog).not.toBeInTheDocument();
  });

  it("closes a dialog with Esc without hiding the panel", async () => {
    await renderApp();
    await userEvent.click(screen.getByRole("button", { name: "Koleksi baru" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(hidePanel).not.toHaveBeenCalled();
  });

  it("deletes a collection only after confirming", async () => {
    await renderApp();
    const tab = await screen.findByRole("tab", { name: "Link penting" });
    await userEvent.pointer({ keys: "[MouseRight]", target: tab });
    await userEvent.click(screen.getByRole("menuitem", { name: "Hapus koleksi…" }));

    const confirm = screen.getByRole("alertdialog", { name: "Hapus koleksi “Link penting”?" });
    expect(screen.getByRole("button", { name: "Batal" })).toHaveFocus();
    expect(deletePinboard).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Hapus" }));
    expect(deletePinboard).toHaveBeenCalledWith(7);
    expect(confirm).not.toBeInTheDocument();
  });

  it("opens the card actions with ⌘K, including collection actions on a collection tab", async () => {
    await renderApp();
    await screen.findByRole("tab", { name: "Link penting" });
    await userEvent.keyboard("{Meta>}k{/Meta}");
    expect(screen.getByRole("menuitem", { name: /Tempel/ })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Hapus koleksi…" })).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(hidePanel).not.toHaveBeenCalled();

    getClips.mockImplementation(() => Promise.resolve(clips));
    await userEvent.keyboard("{Tab}");
    await userEvent.keyboard("{Meta>}k{/Meta}");
    expect(screen.getByRole("menuitem", { name: "Hapus koleksi…" })).toBeInTheDocument();
  });

  it("previews an image from the card menu, grows the panel, and pastes from the preview", async () => {
    const image: Clip = {
      ...clip(4, ""),
      kind: "image",
      content: null,
      charCount: null,
      imagePath: `${"c".repeat(64)}.png`,
      imageWidth: 1400,
      imageHeight: 900,
    };
    getClips.mockImplementation((p) => Promise.resolve(p.pinboardId ? [] : [image, ...clips]));
    render(<App />);
    const card = await screen.findByRole("option", { name: /Gambar/ });
    fireEvent.contextMenu(card);
    await userEvent.click(screen.getByRole("menuitem", { name: /Pratinjau/ }));

    const dialog = screen.getByRole("dialog", { name: "Gambar 1400 × 900" });
    expect(within(dialog).getByRole("img", { name: "Gambar 1400 × 900 piksel" })).toHaveAttribute(
      "src",
      `cpm-image://localhost/${"c".repeat(64)}.png`,
    );
    expect(setPanelExpanded).toHaveBeenLastCalledWith(true);

    // Esc closes only the preview; the panel stays open.
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(setPanelExpanded).toHaveBeenLastCalledWith(false);
    expect(hidePanel).not.toHaveBeenCalled();

    // Space reopens it for the selected image card; Enter pastes it.
    await userEvent.keyboard(" ");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
    expect(copyClip).toHaveBeenCalledWith(4, true);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not offer a preview for text cards", async () => {
    await renderApp();
    fireEvent.contextMenu(screen.getAllByRole("option")[0]);
    expect(screen.queryByRole("menuitem", { name: /Pratinjau/ })).not.toBeInTheDocument();
  });

  it("deletes the selected card with ⌘⌫", async () => {
    await renderApp();
    await userEvent.keyboard("{ArrowRight}{Meta>}{Backspace}{/Meta}");
    expect(deleteClip).toHaveBeenCalledWith(2);
  });

  const dataTransfer = () => ({ setData: vi.fn(), effectAllowed: "", dropEffect: "" });

  it("drags a history card onto a collection tab to save it there", async () => {
    const options = await renderApp();
    const tab = await screen.findByRole("tab", { name: "Link penting" });
    const dt = dataTransfer();

    fireEvent.dragStart(options[1], { dataTransfer: dt });
    expect(dt.setData).toHaveBeenCalledWith("application/x-cpm-clip", "2");
    fireEvent.dragOver(tab, { dataTransfer: dt });
    expect(dt.dropEffect).toBe("copy");
    fireEvent.drop(tab, { dataTransfer: dt });

    expect(moveToPinboard).toHaveBeenCalledWith(2, 7);
    expect(await screen.findByRole("status")).toHaveTextContent("Disimpan ke Link penting.");
  });

  it("ignores drops when nothing from CPM is being dragged", async () => {
    await renderApp();
    const tab = await screen.findByRole("tab", { name: "Link penting" });
    fireEvent.drop(tab, { dataTransfer: dataTransfer() });
    expect(moveToPinboard).not.toHaveBeenCalled();
  });

  it("drops a card on + to create a collection for it", async () => {
    createPinboard.mockResolvedValue({ ...board, id: 9, name: "Baru" });
    const options = await renderApp();
    const plus = screen.getByRole("button", { name: "Koleksi baru" });
    const dt = dataTransfer();

    fireEvent.dragStart(options[0], { dataTransfer: dt });
    fireEvent.dragOver(plus, { dataTransfer: dt });
    fireEvent.drop(plus, { dataTransfer: dt });

    await userEvent.keyboard("Baru");
    await userEvent.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(addToPinboard).toHaveBeenCalledWith(1, 9));
  });
});

describe("App menu and status", () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    monitoringOn = true;
    shortcutOk = true;
    getClips.mockImplementation((p) => Promise.resolve(p.pinboardId ? [] : clips));
  });

  it("pauses recording from the … menu and shows the paused banner", async () => {
    await renderApp();
    await userEvent.click(screen.getByRole("button", { name: "Lainnya" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Jeda perekaman" }));
    expect(setMonitoring).toHaveBeenCalledWith(false);

    // The backend confirms through monitoring://changed, as it does for the menu bar item.
    act(() => monitoringChanged?.(false));
    expect(screen.getByText("Perekaman dijeda")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Lanjutkan" }));
    expect(setMonitoring).toHaveBeenLastCalledWith(true);
  });

  it("shows the paused banner when the app opens paused", async () => {
    monitoringOn = false;
    await renderApp();
    expect(await screen.findByText("Perekaman dijeda")).toBeInTheDocument();
  });

  it("clears history only after confirming", async () => {
    await renderApp();
    await userEvent.click(screen.getByRole("button", { name: "Lainnya" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Hapus semua riwayat/ }));

    expect(screen.getByRole("alertdialog", { name: "Hapus semua riwayat?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Batal" })).toHaveFocus();
    expect(clearHistory).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Hapus" }));
    expect(clearHistory).toHaveBeenCalledOnce();
  });

  it("says so when ⌘⇧V could not be registered", async () => {
    shortcutOk = false;
    await renderApp();
    expect(await screen.findByRole("alert")).toHaveTextContent("⇧⌘V tidak bisa dipakai");
  });
});

describe("Settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    shortcutOk = true;
    getClips.mockImplementation(() => Promise.resolve(clips));
  });

  async function openSettings() {
    await renderApp();
    await userEvent.keyboard("{Meta>},{/Meta}");
    return screen.getByRole("dialog", { name: "Pengaturan" });
  }

  it("opens with ⌘, and from the menu bar event, showing backup as coming soon", async () => {
    const dialog = await openSettings();
    expect(dialog).toHaveTextContent("Segera hadir");
    expect(screen.getByRole("button", { name: /Shortcut buka panel: ⇧⌘V/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Selesai" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    act(() => settingsOpen?.());
    expect(screen.getByRole("dialog", { name: "Pengaturan" })).toBeInTheDocument();
  });

  it("records a new shortcut and saves it", async () => {
    setShortcut.mockResolvedValue({ shortcut: "Alt+Super+KeyC", shortcutRegistered: true });
    await openSettings();
    await userEvent.click(screen.getByRole("button", { name: /Shortcut buka panel/ }));
    expect(screen.getByRole("button", { name: "Tekan kombinasi baru…" })).toBeInTheDocument();

    await userEvent.keyboard("{Alt>}{Meta>}c{/Meta}{/Alt}");
    expect(setShortcut).toHaveBeenCalledWith("Alt+Super+KeyC");
    expect(await screen.findByRole("status")).toHaveTextContent("Shortcut diganti ke ⌥⌘C.");
    expect(screen.getByRole("button", { name: /Shortcut buka panel: ⌥⌘C/ })).toBeInTheDocument();
  });

  it("refuses a shortcut without ⌘, ⌃, or ⌥ and keeps recording", async () => {
    await openSettings();
    await userEvent.click(screen.getByRole("button", { name: /Shortcut buka panel/ }));
    await userEvent.keyboard("{Shift>}c{/Shift}");
    expect(setShortcut).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Pakai minimal satu dari ⌘, ⌃, atau ⌥.");
  });

  it("shows the backend reason when the shortcut is taken, and Esc while recording only cancels", async () => {
    setShortcut.mockRejectedValue("Kombinasi ini sudah dipakai sistem atau app lain.");
    const dialog = await openSettings();
    await userEvent.click(screen.getByRole("button", { name: /Shortcut buka panel/ }));
    await userEvent.keyboard("{Meta>}{Shift>}v{/Shift}{/Meta}");
    expect(await screen.findByRole("alert")).toHaveTextContent("sudah dipakai");

    await userEvent.click(screen.getByRole("button", { name: /Shortcut buka panel/ }));
    await userEvent.keyboard("{Escape}");
    expect(dialog).toBeInTheDocument();
    expect(hidePanel).not.toHaveBeenCalled();
  });
});
