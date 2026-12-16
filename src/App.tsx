import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BoardForm, ConfirmDeleteBoard } from "./components/BoardDialogs";
import { ConfirmDialog } from "./components/Dialog";
import { cardDomId } from "./components/ClipCard";
import { ClipStrip } from "./components/ClipStrip";
import { ClipTitleForm } from "./components/ClipTitleForm";
import { ImagePreview } from "./components/ImagePreview";
import { Menu, type MenuItem } from "./components/Menu";
import { TopBar, type Notice } from "./components/TopBar";
import { useClips } from "./hooks/useClips";
import { useMonitoring } from "./hooks/useMonitoring";
import { useSettings } from "./hooks/useSettings";
import { useUpdate } from "./hooks/useUpdate";
import { SettingsDialog } from "./components/SettingsDialog";
import { UpdateDialog } from "./components/UpdateDialog";
import { WhatsNewDialog } from "./components/WhatsNewDialog";
import { formatShortcut } from "./lib/shortcut";
import { usePinboards } from "./hooks/usePinboards";
import {
  addToPinboard,
  clearHistory,
  copyClip,
  createPinboard,
  deleteClip,
  deletePinboard,
  dismissWhatsNew,
  errorMessage,
  getUpdateStatus,
  getWhatsNew,
  hidePanel,
  moveToPinboard,
  onPanelShown,
  onSettingsOpen,
  onUpdateOpen,
  setClipTitle,
  updatePinboard,
} from "./lib/ipc";
import { strings } from "./lib/strings";
import type { Clip, Pinboard, PinboardColor, Release } from "./lib/types";

type Overlay =
  | { kind: "cardMenu"; clipId: number; x: number; y: number; saveOnly: boolean }
  | { kind: "boardMenu"; board: Pinboard; x: number; y: number }
  | { kind: "boardForm"; board?: Pinboard; saveClipId?: number }
  | { kind: "confirmDelete"; board: Pinboard }
  | { kind: "moreMenu"; x: number; y: number }
  | { kind: "confirmClear" }
  | { kind: "settings" }
  | { kind: "update" }
  | { kind: "whatsNew"; releases: Release[] }
  | { kind: "preview"; clip: Clip }
  | { kind: "titleForm"; clip: Clip };

const NOTICE_MS = 3000;

export default function App() {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [boardId, setBoardId] = useState<number | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const { boards } = usePinboards();
  // A deleted pinboard falls back to the history tab.
  const activeBoard = boards.some((b) => b.id === boardId) ? boardId : null;
  const { state, retry } = useClips(query, activeBoard ?? undefined);

  const clips = useMemo(() => (state.status === "ready" ? state.clips : []), [state]);
  // Fall back to the first card so Enter always has a target.
  const selected = clips.find((c) => c.id === selectedId)?.id ?? clips[0]?.id ?? null;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const fail = useCallback((err: unknown) => setNotice({ text: errorMessage(err), tone: "error" }), []);
  const showError = useCallback((text: string) => setNotice({ text, tone: "error" }), []);
  const monitoring = useMonitoring(showError);
  const { settings, refresh: refreshSettings, changeShortcut, changeStartAtLogin } = useSettings();
  const { update, check: checkUpdate, install: installUpdate } = useUpdate();

  const openUpdate = useCallback(() => {
    setOverlay({ kind: "update" });
    checkUpdate();
  }, [checkUpdate]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void onUpdateOpen(openUpdate).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [openUpdate]);

  /** Bring back what must not get lost when the panel hides: a running download, or unread notes. */
  const restoreOverlay = useCallback(() => {
    void Promise.all([getUpdateStatus(), getWhatsNew()]).then(
      ([status, releases]) => {
        const next: Overlay | null =
          status.status === "downloading"
            ? { kind: "update" }
            : releases.length > 0
              ? { kind: "whatsNew", releases }
              : null;
        if (next) setOverlay((current) => current ?? next);
      },
      () => {},
    );
  }, []);

  // At launch the panel can be shown before this page listens for it.
  useEffect(restoreOverlay, [restoreOverlay]);

  const shortcutLabel = formatShortcut(settings.shortcut);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void onSettingsOpen(() => setOverlay({ kind: "settings" })).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const settingsShown = overlay?.kind === "settings";
  useEffect(() => {
    // The login item can be removed outside CPM, so read it again each time.
    if (settingsShown) refreshSettings();
  }, [settingsShown, refreshSettings]);

  const activate = useCallback(
    (id: number, paste = true) => {
      setNotice(null);
      copyClip(id, paste).catch(fail);
    },
    [fail],
  );

  const saveTo = useCallback(
    (clipId: number, board: Pinboard) => {
      addToPinboard(clipId, board.id).then(
        () => setNotice({ text: strings.savedTo(board.name), tone: "info" }),
        fail,
      );
    },
    [fail],
  );

  function dropOnBoard(board: Pinboard) {
    if (draggingId == null) return;
    const moved = activeBoard !== null;
    setDraggingId(null);
    moveToPinboard(draggingId, board.id).then(
      () => setNotice({ text: moved ? strings.movedTo(board.name) : strings.savedTo(board.name), tone: "info" }),
      fail,
    );
  }

  function dropOnNew() {
    if (draggingId == null) return;
    setOverlay({ kind: "boardForm", saveClipId: draggingId });
    setDraggingId(null);
  }

  const remove = useCallback(
    (clipId: number) => {
      const index = clips.findIndex((c) => c.id === clipId);
      const neighbor = clips[index + 1] ?? clips[index - 1];
      deleteClip(clipId).then(() => setSelectedId(neighbor?.id ?? null), fail);
    },
    [clips, fail],
  );

  const switchTab = useCallback((id: number | null) => {
    setBoardId(id);
    setSelectedId(null);
  }, []);

  async function submitBoard(name: string, color: PinboardColor, board?: Pinboard, saveClipId?: number) {
    if (board) {
      await updatePinboard(board.id, { name, color });
      return;
    }
    const created = await createPinboard(name, color);
    if (saveClipId != null) saveTo(saveClipId, created);
    else switchTab(created.id);
  }

  function removeBoard(board: Pinboard) {
    deletePinboard(board.id).then(() => {
      if (activeBoard === board.id) switchTab(null);
    }, fail);
  }

  const openCardMenu = useCallback(
    (saveOnly: boolean) => {
      if (selected == null) return;
      const rect = document.getElementById(cardDomId(selected))?.getBoundingClientRect();
      setOverlay({
        kind: "cardMenu",
        clipId: selected,
        x: rect ? rect.left + 12 : 16,
        y: rect ? rect.top + 44 : 56,
        saveOnly,
      });
    },
    [selected],
  );

  function cardMenuItems(clipId: number, saveOnly: boolean): MenuItem[] {
    const items: MenuItem[] = [];
    if (!saveOnly) {
      items.push({ label: strings.paste, shortcut: "⏎", onSelect: () => activate(clipId) });
      items.push({ label: strings.copyOnly, shortcut: "⌥⏎", onSelect: () => activate(clipId, false) });
      const clip = clips.find((c) => c.id === clipId);
      if (clip?.kind === "image") {
        items.push({ label: strings.preview, shortcut: strings.spaceKey, onSelect: () => setOverlay({ kind: "preview", clip }) });
      }
      if (clip) {
        items.push({
          label: clip.title ? strings.editTitle : strings.setTitle,
          onSelect: () => setOverlay({ kind: "titleForm", clip }),
        });
      }
    }
    for (const board of boards) {
      if (board.id !== activeBoard) items.push({ label: strings.saveTo(board.name), onSelect: () => saveTo(clipId, board) });
    }
    items.push({
      label: strings.saveToNew,
      shortcut: saveOnly ? undefined : "⌘S",
      onSelect: () => setOverlay({ kind: "boardForm", saveClipId: clipId }),
    });
    if (saveOnly) return items;

    items.push({ label: strings.delete, shortcut: "⌘⌫", danger: true, onSelect: () => remove(clipId) });
    const board = boards.find((b) => b.id === activeBoard);
    if (board) items.push(...boardMenuItems(board));
    return items;
  }

  function moreMenuItems(): MenuItem[] {
    return [
      monitoring.enabled
        ? { label: strings.pauseRecording, onSelect: () => monitoring.setEnabled(false) }
        : { label: strings.resumeRecording, onSelect: () => monitoring.setEnabled(true) },
      { label: strings.settings, shortcut: "⌘,", onSelect: () => setOverlay({ kind: "settings" }) },
      { label: strings.clearHistory, danger: true, onSelect: () => setOverlay({ kind: "confirmClear" }) },
    ];
  }

  function boardMenuItems(board: Pinboard): MenuItem[] {
    return [
      { label: strings.editBoard, onSelect: () => setOverlay({ kind: "boardForm", board }) },
      { label: strings.deleteBoard, danger: true, onSelect: () => setOverlay({ kind: "confirmDelete", board }) },
    ];
  }

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void onPanelShown(() => {
      setQuery("");
      setSelectedId(null);
      setBoardId(null);
      setOverlay(null);
      setNotice(null);
      searchRef.current?.blur();
      restoreOverlay();
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [restoreOverlay]);

  useEffect(() => {
    // Menus and dialogs handle their own keys.
    if (overlay) return;

    function onKeyDown(e: KeyboardEvent) {
      const index = clips.findIndex((c) => c.id === selected);
      const inSearch = document.activeElement === searchRef.current;

      if (e.key === "Escape") {
        e.preventDefault();
        if (query) setQuery("");
        else void hidePanel();
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        const tabs = [null, ...boards.map((b) => b.id)];
        const at = tabs.indexOf(activeBoard);
        switchTab(tabs[(at + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length] ?? null);
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        if (clips.length === 0) return;
        e.preventDefault();
        const step = e.key === "ArrowRight" ? 1 : -1;
        const next = Math.min(Math.max(index + step, 0), clips.length - 1);
        setSelectedId(clips[next].id);
        return;
      }
      if (e.key === "Enter" && selected != null) {
        e.preventDefault();
        // ⌥⏎ copies without pasting.
        activate(selected, !e.altKey);
        return;
      }
      // Space opens an image like Quick Look does. On other cards it starts a search as usual.
      if (e.key === " " && !inSearch && selected != null) {
        const clip = clips[index];
        if (clip?.kind === "image") {
          e.preventDefault();
          setOverlay({ kind: "preview", clip });
          return;
        }
      }
      if (e.metaKey && e.key === ",") {
        e.preventDefault();
        setOverlay({ kind: "settings" });
        return;
      }
      if (e.metaKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        openCardMenu(true);
        return;
      }
      if (e.metaKey && e.key === "Backspace") {
        // Inside a non-empty search field, ⌘⌫ keeps its text-editing meaning.
        if (inSearch && query) return;
        e.preventDefault();
        if (selected != null) remove(selected);
        return;
      }
      const actionsKey = e.metaKey && e.key.toLowerCase() === "k";
      if (actionsKey || e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
        e.preventDefault();
        openCardMenu(false);
        return;
      }
      if (e.metaKey && /^[1-9]$/.test(e.key)) {
        const clip = clips[Number(e.key) - 1] as Clip | undefined;
        if (clip) {
          e.preventDefault();
          activate(clip.id);
        }
        return;
      }
      // Typing anywhere starts a search; the key lands in the field that just got focus.
      const typing = e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey;
      if (typing && !inSearch) searchRef.current?.focus();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [overlay, clips, selected, query, boards, activeBoard, activate, remove, switchTab, openCardMenu]);

  return (
    <main
      aria-label={strings.appName}
      className="flex h-full flex-col overflow-hidden rounded-[var(--radius-panel)] bg-panel-fill"
    >
      <h1 className="sr-only">{strings.appName}</h1>
      <TopBar
        query={query}
        onQueryChange={(q) => {
          setQuery(q);
          setSelectedId(null);
        }}
        inputRef={searchRef}
        boards={boards}
        activeBoard={activeBoard}
        onTabChange={switchTab}
        onBoardMenu={(board, x, y) => setOverlay({ kind: "boardMenu", board, x, y })}
        onCreateBoard={() => setOverlay({ kind: "boardForm" })}
        notice={
          notice ?? (settings.shortcutRegistered ? null : { text: strings.shortcutFailed(shortcutLabel), tone: "error" })
        }
        paused={!monitoring.enabled}
        onResume={() => monitoring.setEnabled(true)}
        onMoreMenu={(x, y) => setOverlay({ kind: "moreMenu", x, y })}
        dragging={draggingId !== null}
        onDropOnBoard={dropOnBoard}
        onDropOnNew={dropOnNew}
      />
      <ClipStrip
        state={state}
        query={query}
        selectedId={selected}
        onSelect={setSelectedId}
        onActivate={activate}
        onMenu={(clipId, x, y) => setOverlay({ kind: "cardMenu", clipId, x, y, saveOnly: false })}
        onRetry={retry}
        inBoard={activeBoard !== null}
        shortcutLabel={shortcutLabel}
        draggingId={draggingId}
        onDragStart={setDraggingId}
        onDragEnd={() => setDraggingId(null)}
      />

      {overlay?.kind === "cardMenu" && (
        <Menu
          label={strings.cardMenuLabel}
          items={cardMenuItems(overlay.clipId, overlay.saveOnly)}
          x={overlay.x}
          y={overlay.y}
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay?.kind === "boardMenu" && (
        <Menu
          label={strings.boardMenuLabel}
          items={boardMenuItems(overlay.board)}
          x={overlay.x}
          y={overlay.y}
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay?.kind === "moreMenu" && (
        <Menu
          label={strings.moreMenu}
          items={moreMenuItems()}
          x={overlay.x}
          y={overlay.y}
          align="end"
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay?.kind === "preview" && (
        <ImagePreview
          clip={overlay.clip}
          onActivate={(paste) => {
            setOverlay(null);
            activate(overlay.clip.id, paste);
          }}
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay?.kind === "titleForm" && (
        <ClipTitleForm
          title={overlay.clip.title}
          onSubmit={async (title) => {
            await setClipTitle(overlay.clip.id, title || null);
          }}
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay?.kind === "settings" && (
        <SettingsDialog
          settings={settings}
          onShortcutChange={changeShortcut}
          onStartAtLoginChange={changeStartAtLogin}
          onCheckForUpdates={openUpdate}
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay?.kind === "update" && (
        <UpdateDialog
          update={update}
          version={settings.version}
          onCheck={checkUpdate}
          onInstall={installUpdate}
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay?.kind === "whatsNew" && (
        <WhatsNewDialog
          releases={overlay.releases}
          onClose={() => {
            setOverlay(null);
            dismissWhatsNew().catch(fail);
          }}
        />
      )}
      {overlay?.kind === "confirmClear" && (
        <ConfirmDialog
          title={strings.clearHistoryTitle}
          body={strings.clearHistoryBody}
          confirmLabel={strings.delete}
          onConfirm={() => {
            clearHistory().catch(fail);
          }}
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay?.kind === "boardForm" && (
        <BoardForm
          board={overlay.board}
          onSubmit={(name, color) => submitBoard(name, color, overlay.board, overlay.saveClipId)}
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay?.kind === "confirmDelete" && (
        <ConfirmDeleteBoard
          board={overlay.board}
          onConfirm={() => removeBoard(overlay.board)}
          onClose={() => setOverlay(null)}
        />
      )}
    </main>
  );
}
