import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { strings } from "../lib/strings";

interface DialogProps {
  title: string;
  role?: "dialog" | "alertdialog";
  /** `wide` is for settings rows (DESIGN.md §5). */
  width?: "normal" | "wide";
  onClose: () => void;
  children: ReactNode;
}

const FOCUSABLE = 'input:not([disabled]), button:not([disabled]), [tabindex="0"]';

/** Modal card over the panel. Esc closes it without hiding the panel; Tab stays inside. */
export function Dialog({ title, role = "dialog", width = "normal", onClose, children }: DialogProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const first = ref.current?.querySelector<HTMLElement>("[data-autofocus]") ??
      ref.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
  }, []);

  function onKeyDown(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !ref.current) return;
    const nodes = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/25"
      onMouseDown={onClose}
    >
      <div
        ref={ref}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        onMouseDown={(e) => e.stopPropagation()}
        className={`${width === "wide" ? "w-[440px]" : "w-80"} rounded-[var(--radius-card)] border border-card-border bg-card-bg p-4 shadow-[var(--shadow-menu)]`}
      >
        <h2 id={titleId} className="mb-3 text-[13px] font-semibold leading-4 text-text-primary">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

interface ButtonProps {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "plain" | "primary" | "danger";
  disabled?: boolean;
  /** Focused when the dialog opens. */
  autoFocus?: boolean;
}

export function DialogButton({ children, onClick, type = "button", variant = "plain", disabled, autoFocus }: ButtonProps) {
  const look = {
    plain: "bg-control-hover text-text-primary hover:bg-control-active",
    primary: "bg-text-primary text-card-bg hover:opacity-90",
    danger: "bg-danger text-white hover:brightness-110",
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      data-autofocus={autoFocus || undefined}
      className={`h-7 shrink-0 whitespace-nowrap rounded-[var(--radius-control)] px-3 font-medium transition-colors duration-100 disabled:opacity-50 ${look}`}
    >
      {children}
    </button>
  );
}

interface ConfirmDialogProps {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}

/** Destructive confirmation. Focus starts on "Batal" so Enter never deletes by accident. */
export function ConfirmDialog({ title, body, confirmLabel, onConfirm, onClose }: ConfirmDialogProps) {
  return (
    <Dialog title={title} role="alertdialog" onClose={onClose}>
      <p className="mb-4 text-text-secondary">{body}</p>
      <div className="flex justify-end gap-2">
        <DialogButton onClick={onClose}>{strings.cancel}</DialogButton>
        <DialogButton
          variant="danger"
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {confirmLabel}
        </DialogButton>
      </div>
    </Dialog>
  );
}
