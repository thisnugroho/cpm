import { useState, type FormEvent } from "react";
import { errorMessage } from "../lib/ipc";
import { strings } from "../lib/strings";
import type { Pinboard, PinboardColor } from "../lib/types";
import { Dialog, DialogButton } from "./Dialog";

export const BOARD_COLORS: PinboardColor[] = ["red", "orange", "yellow", "green", "blue", "purple", "gray"];

export const boardDotClass: Record<PinboardColor, string> = {
  red: "bg-board-red",
  orange: "bg-board-orange",
  yellow: "bg-board-yellow",
  green: "bg-board-green",
  blue: "bg-board-blue",
  purple: "bg-board-purple",
  gray: "bg-board-gray",
};

const NAME_MAX = 40;

interface BoardFormProps {
  /** Present when editing; absent when creating. */
  board?: Pinboard;
  onSubmit: (name: string, color: PinboardColor) => Promise<void>;
  onClose: () => void;
}

export function BoardForm({ board, onSubmit, onClose }: BoardFormProps) {
  const [name, setName] = useState(board?.name ?? "");
  const [color, setColor] = useState<PinboardColor>(board?.color ?? "blue");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(name.trim(), color);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Dialog title={board ? strings.editBoardTitle : strings.newBoard} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] leading-[14px] text-text-secondary">{strings.boardName}</span>
          <input
            data-autofocus
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            maxLength={NAME_MAX}
            placeholder={strings.boardNamePlaceholder}
            autoComplete="off"
            spellCheck={false}
            className="h-7 rounded-[var(--radius-control)] border border-card-border bg-transparent px-2 text-text-primary placeholder:text-text-secondary focus:border-transparent focus:outline-2 focus:outline-[var(--accent)]"
          />
        </label>

        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-[11px] leading-[14px] text-text-secondary">{strings.boardColor}</legend>
          <div className="flex gap-2">
            {BOARD_COLORS.map((c) => (
              <label key={c} className="relative flex size-6 items-center justify-center">
                <input
                  type="radio"
                  name="board-color"
                  value={c}
                  checked={color === c}
                  onChange={() => setColor(c)}
                  aria-label={strings.colors[c]}
                  className="peer absolute inset-0 appearance-none rounded-full"
                />
                <span
                  aria-hidden="true"
                  className={`size-4 rounded-full ${boardDotClass[c]} peer-checked:shadow-[0_0_0_2px_var(--color-card-bg),0_0_0_4px_var(--accent)]`}
                />
              </label>
            ))}
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="text-[11px] leading-[14px] text-danger-text">
            {error}
          </p>
        )}

        <div className="mt-1 flex justify-end gap-2">
          <DialogButton onClick={onClose}>{strings.cancel}</DialogButton>
          <DialogButton type="submit" variant="primary" disabled={!name.trim() || busy}>
            {strings.save}
          </DialogButton>
        </div>
      </form>
    </Dialog>
  );
}

interface ConfirmDeleteProps {
  board: Pinboard;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDeleteBoard({ board, onConfirm, onClose }: ConfirmDeleteProps) {
  return (
    <Dialog title={strings.deleteBoardTitle(board.name)} role="alertdialog" onClose={onClose}>
      <p className="mb-4 text-text-secondary">{strings.deleteBoardBody}</p>
      <div className="flex justify-end gap-2">
        <DialogButton onClick={onClose}>{strings.cancel}</DialogButton>
        <DialogButton
          variant="danger"
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {strings.delete}
        </DialogButton>
      </div>
    </Dialog>
  );
}
