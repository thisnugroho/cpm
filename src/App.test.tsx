import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { Clip, Pinboard, Release, Settings, UpdateStatus } from "./lib/types";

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
const setClipTitle = vi.fn<(id: number, title: string | null) => Promise<null>>(() => Promise.resolve(null));
const setShortcut = vi.fn<(s: string) => Promise<Settings>>();
const setStartAtLogin = vi.fn<(on: boolean) => Promise<Settings>>();
let startAtLogin = false;
const checkForUpdates = vi.fn<() => Promise<null>>(() => Promise.resolve(null));
const installUpdate = vi.fn<() => Promise<null>>(() => Promise.resolve(null));
const dismissWhatsNew = vi.fn<() => Promise<null>>(() => Promise.resolve(null));
let updateStatus: UpdateStatus = { status: "idle" };
let updateChanged: ((s: UpdateStatus) => void) | undefined;
let updateOpen: (() => void) | undefined;
let whatsNew: Release[] = [];
let settingsOpen: (() => void) | undefined;
let monitoringOn = true;
let shortcutOk = true;
let monitoringChanged: ((on: boolean) => void) | undefined;
let panelShown: (() => void) | undefined;

const board: Pinboard = { id: 7, name: "Link penting", color: "red", position: 0, createdAt: 0 };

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
    setClipTitle: (id: number, title: string | null) => setClipTitle(id, title),
    moveToPinboard: (clipId: number, boardId: number) => moveToPinboard(clipId, boardId),
    getMonitoring: () => Promise.resolve(monitoringOn),
    setMonitoring: (on: boolean) => setMonitoring(on),
    onMonitoringChanged: (handler: (on: boolean) => void) => {
      monitoringChanged = handler;
      return Promise.resolve(() => {});
    },
    getSettings: () => Promise.resolve({ shortcut: "Super+Shift+KeyV", shortcutRegistered: shortcutOk, startAtLogin, version: "0.2.0" }),
    setStartAtLogin: (on: boolean) => setStartAtLogin(on),
    setShortcut: (shortcut: string) => setShortcut(shortcut),
    onSettingsOpen: (handler: () => void) => {
      settingsOpen = handler;
      return Promise.resolve(() => {});
    },
    getUpdateStatus: () => Promise.resolve(updateStatus),
    checkForUpdates: () => checkForUpdates(),
    installUpdate: () => installUpdate(),
    getWhatsNew: () => Promise.resolve(whatsNew),
    dismissWhatsNew: () => dismissWhatsNew(),
    onUpdateChanged: (handler: (s: UpdateStatus) => void) => {
      updateChanged = handler;
      return Promise.resolve(() => {});
    },
    onUpdateOpen: (handler: () => void) => {
      updateOpen = handler;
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
    const search = screen.getByRole("searchbox", { name: "Search history" });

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
    await waitFor(() => expect(screen.getByRole("searchbox", { name: "Search history" })).toHaveValue(""));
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
    expect(await screen.findByText(/This collection is empty/)).toBeInTheDocument();

    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(screen.getByRole("tab", { name: "Clipboard" })).toHaveAttribute("aria-selected", "true");
  });

  it("saves the selected card to a collection with ⌘S", async () => {
    await renderApp();
    await screen.findByRole("tab", { name: "Link penting" });
    await userEvent.keyboard("{Meta>}s{/Meta}");

    const menu = screen.getByRole("menu", { name: "Item actions" });
    expect(menu).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(addToPinboard).toHaveBeenCalledWith(1, 7);
    expect(await screen.findByRole("status")).toHaveTextContent("Saved to Link penting.");
  });

  it("creates a collection from ⌘S and saves the card into it", async () => {
    createPinboard.mockResolvedValue({ ...board, id: 9, name: "Kode", color: "green" });
    await renderApp();
    await screen.findByRole("tab", { name: "Link penting" });

    await userEvent.keyboard("{Meta>}s{/Meta}");
    await userEvent.click(screen.getByRole("menuitem", { name: /New Collection/ }));
    const dialog = screen.getByRole("dialog", { name: "New collection" });
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

    await userEvent.keyboard("Kode");
    await userEvent.click(screen.getByRole("radio", { name: "Green" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(createPinboard).toHaveBeenCalledWith("Kode", "green");
    await waitFor(() => expect(addToPinboard).toHaveBeenCalledWith(1, 9));
    expect(dialog).not.toBeInTheDocument();
  });

  it("closes a dialog with Esc without hiding the panel", async () => {
    await renderApp();
    await userEvent.click(screen.getByRole("button", { name: "New collection" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(hidePanel).not.toHaveBeenCalled();
  });

  it("deletes a collection only after confirming", async () => {
    await renderApp();
    const tab = await screen.findByRole("tab", { name: "Link penting" });
    await userEvent.pointer({ keys: "[MouseRight]", target: tab });
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete Collection…" }));

    const confirm = screen.getByRole("alertdialog", { name: "Delete the “Link penting” collection?" });
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(deletePinboard).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(deletePinboard).toHaveBeenCalledWith(7);
    expect(confirm).not.toBeInTheDocument();
  });

  it("opens the card actions with ⌘K, including collection actions on a collection tab", async () => {
    await renderApp();
    await screen.findByRole("tab", { name: "Link penting" });
    await userEvent.keyboard("{Meta>}k{/Meta}");
    expect(screen.getByRole("menuitem", { name: /Paste/ })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Delete Collection…" })).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(hidePanel).not.toHaveBeenCalled();

    getClips.mockImplementation(() => Promise.resolve(clips));
    await userEvent.keyboard("{Tab}");
    await userEvent.keyboard("{Meta>}k{/Meta}");
    expect(screen.getByRole("menuitem", { name: "Delete Collection…" })).toBeInTheDocument();
  });

  it("gives a card a title from its menu and shows it in the header", async () => {
    const options = await renderApp();
    fireEvent.contextMenu(options[1]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Add Title…" }));
    const dialog = screen.getByRole("dialog", { name: "Item title" });
    const input = within(dialog).getByRole("textbox", { name: "Title" });
    expect(input).toHaveFocus();
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();

    await userEvent.type(input, "  Daftar tugas  {Enter}");
    expect(setClipTitle).toHaveBeenCalledWith(2, "Daftar tugas");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(hidePanel).not.toHaveBeenCalled();
  });

  it("shows a title with the type label and removes it when cleared", async () => {
    const named = { ...clip(1, "satu"), title: "Daftar tugas" };
    getClips.mockImplementation((p) => Promise.resolve(p.pinboardId ? [] : [named, ...clips.slice(1)]));
    const options = await renderApp();
    expect(within(options[0]).getByText("Daftar tugas")).toBeInTheDocument();
    expect(within(options[0]).getByText(/^Text · /)).toBeInTheDocument();

    fireEvent.contextMenu(options[0]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Rename…" }));
    const input = screen.getByRole("textbox", { name: "Title" });
    await userEvent.clear(input);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(setClipTitle).toHaveBeenCalledWith(1, null);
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
    const card = await screen.findByRole("option", { name: /Image/ });
    fireEvent.contextMenu(card);
    await userEvent.click(screen.getByRole("menuitem", { name: /Preview/ }));

    const dialog = screen.getByRole("dialog", { name: "Image 1400 × 900" });
    expect(within(dialog).getByRole("img", { name: "Image, 1400 × 900 pixels" })).toHaveAttribute(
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
    expect(screen.queryByRole("menuitem", { name: /Preview/ })).not.toBeInTheDocument();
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
    expect(await screen.findByRole("status")).toHaveTextContent("Saved to Link penting.");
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
    const plus = screen.getByRole("button", { name: "New collection" });
    const dt = dataTransfer();

    fireEvent.dragStart(options[0], { dataTransfer: dt });
    fireEvent.dragOver(plus, { dataTransfer: dt });
    fireEvent.drop(plus, { dataTransfer: dt });

    await userEvent.keyboard("Baru");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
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
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Pause Recording" }));
    expect(setMonitoring).toHaveBeenCalledWith(false);

    // The backend confirms through monitoring://changed, as it does for the menu bar item.
    act(() => monitoringChanged?.(false));
    expect(screen.getByText("Recording paused")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(setMonitoring).toHaveBeenLastCalledWith(true);
  });

  it("shows the paused banner when the app opens paused", async () => {
    monitoringOn = false;
    await renderApp();
    expect(await screen.findByText("Recording paused")).toBeInTheDocument();
  });

  it("clears history only after confirming", async () => {
    await renderApp();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Clear History/ }));

    expect(screen.getByRole("alertdialog", { name: "Clear all history?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(clearHistory).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(clearHistory).toHaveBeenCalledOnce();
  });

  it("says so when ⌘⇧V could not be registered", async () => {
    shortcutOk = false;
    await renderApp();
    expect(await screen.findByRole("alert")).toHaveTextContent("⇧⌘V can’t be used");
  });
});

describe("Settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    shortcutOk = true;
    startAtLogin = false;
    getClips.mockImplementation(() => Promise.resolve(clips));
  });

  async function openSettings() {
    await renderApp();
    await userEvent.keyboard("{Meta>},{/Meta}");
    return screen.getByRole("dialog", { name: "Settings" });
  }

  it("opens with ⌘, and from the menu bar event, and Done closes it", async () => {
    await openSettings();
    expect(screen.getByRole("button", { name: /Shortcut to open the panel: ⇧⌘V/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    act(() => settingsOpen?.());
    expect(screen.getByRole("dialog", { name: "Settings" })).toBeInTheDocument();
  });

  it("turns start at login on from the keyboard", async () => {
    setStartAtLogin.mockResolvedValue({ shortcut: "Super+Shift+KeyV", shortcutRegistered: true, startAtLogin: true, version: "0.2.0" });
    await openSettings();
    const toggle = screen.getByRole("switch", { name: "Start at login" });
    expect(toggle).toHaveFocus();
    expect(toggle).not.toBeChecked();

    await userEvent.keyboard(" ");
    expect(setStartAtLogin).toHaveBeenCalledWith(true);
    await waitFor(() => expect(toggle).toBeChecked());
  });

  it("reads start at login again each time Settings opens", async () => {
    await renderApp();
    startAtLogin = true;
    act(() => settingsOpen?.());
    await waitFor(() => expect(screen.getByRole("switch", { name: "Start at login" })).toBeChecked());
  });

  it("keeps the switch off and says why when start at login fails", async () => {
    setStartAtLogin.mockRejectedValue("Move CPM to the Applications folder, then try again.");
    await openSettings();
    const toggle = screen.getByRole("switch", { name: "Start at login" });
    await userEvent.click(toggle);
    expect(await screen.findByRole("alert")).toHaveTextContent("Move CPM to the Applications folder");
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription("Move CPM to the Applications folder, then try again.");
  });

  it("records a new shortcut and saves it", async () => {
    setShortcut.mockResolvedValue({ shortcut: "Alt+Super+KeyC", shortcutRegistered: true, startAtLogin: false, version: "0.2.0" });
    await openSettings();
    await userEvent.click(screen.getByRole("button", { name: /Shortcut to open the panel/ }));
    expect(screen.getByRole("button", { name: "Press keys…" })).toBeInTheDocument();

    await userEvent.keyboard("{Alt>}{Meta>}c{/Meta}{/Alt}");
    expect(setShortcut).toHaveBeenCalledWith("Alt+Super+KeyC");
    expect(await screen.findByRole("status")).toHaveTextContent("Shortcut changed to ⌥⌘C.");
    expect(screen.getByRole("button", { name: /Shortcut to open the panel: ⌥⌘C/ })).toBeInTheDocument();
  });

  it("refuses a shortcut without ⌘, ⌃, or ⌥ and keeps recording", async () => {
    await openSettings();
    await userEvent.click(screen.getByRole("button", { name: /Shortcut to open the panel/ }));
    await userEvent.keyboard("{Shift>}c{/Shift}");
    expect(setShortcut).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Use at least one of ⌘, ⌃, or ⌥.");
  });

  it("shows the backend reason when the shortcut is taken, and Esc while recording only cancels", async () => {
    setShortcut.mockRejectedValue("This shortcut is already in use.");
    const dialog = await openSettings();
    await userEvent.click(screen.getByRole("button", { name: /Shortcut to open the panel/ }));
    await userEvent.keyboard("{Meta>}{Shift>}v{/Shift}{/Meta}");
    expect(await screen.findByRole("alert")).toHaveTextContent("already in use");

    await userEvent.click(screen.getByRole("button", { name: /Shortcut to open the panel/ }));
    await userEvent.keyboard("{Escape}");
    expect(dialog).toBeInTheDocument();
    expect(hidePanel).not.toHaveBeenCalled();
  });
});

describe("Updates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateStatus = { status: "idle" };
    whatsNew = [];
    getClips.mockImplementation(() => Promise.resolve(clips));
  });

  it("never checks on its own", async () => {
    await renderApp();
    act(() => panelShown?.());
    await userEvent.keyboard("{Meta>},{/Meta}");
    expect(checkForUpdates).not.toHaveBeenCalled();
  });

  it("checks from Settings, shows the notes, then installs", async () => {
    await renderApp();
    await userEvent.keyboard("{Meta>},{/Meta}");
    await userEvent.click(screen.getByRole("button", { name: "Check for Updates" }));
    expect(checkForUpdates).toHaveBeenCalledOnce();

    act(() => updateChanged?.({ status: "available", version: "0.3.0", notes: "### New\n- Faster search" }));
    const dialog = screen.getByRole("dialog", { name: "CPM 0.3.0 is available" });
    expect(within(dialog).getByRole("heading", { name: "New" })).toBeInTheDocument();
    expect(within(dialog).getByRole("listitem")).toHaveTextContent("Faster search");
    expect(screen.getByRole("button", { name: "Install and Restart" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(installUpdate).toHaveBeenCalledOnce();

    act(() => updateChanged?.({ status: "downloading", version: "0.3.0", percent: 40 }));
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
  });

  it("opens from the menu bar and offers another try after an error", async () => {
    await renderApp();
    act(() => updateOpen?.());
    act(() => updateChanged?.({ status: "error", message: "CPM couldn’t reach GitHub." }));
    expect(screen.getByRole("alert")).toHaveTextContent("couldn’t reach GitHub");
    await userEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(checkForUpdates).toHaveBeenCalledTimes(2);
  });

  it("shows a running download again when the panel reopens", async () => {
    await renderApp();
    updateStatus = { status: "downloading", version: "0.3.0", percent: 10 };
    act(() => updateChanged?.(updateStatus));
    act(() => panelShown?.());
    expect(await screen.findByRole("dialog", { name: "Downloading CPM 0.3.0" })).toBeInTheDocument();
  });

  it("shows what is new after an update until it is closed", async () => {
    whatsNew = [{ version: "0.2.0", date: "2026-12-16", notes: "### New\n- Start at login" }];
    await renderApp();
    expect(await screen.findByRole("dialog", { name: "What’s new in CPM 0.2.0" })).toHaveTextContent("Start at login");

    // Losing focus hides the panel; the notes come back.
    act(() => panelShown?.());
    expect(await screen.findByRole("dialog", { name: "What’s new in CPM 0.2.0" })).toBeInTheDocument();
    expect(dismissWhatsNew).not.toHaveBeenCalled();

    await userEvent.keyboard("{Escape}");
    expect(dismissWhatsNew).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
