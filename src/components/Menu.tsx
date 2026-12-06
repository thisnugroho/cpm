import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

export interface MenuItem {
  label: string;
  shortcut?: string;
  danger?: boolean;
  onSelect: () => void;
}

interface MenuProps {
  label: string;
  items: MenuItem[];
  /** Viewport point the menu opens from; it is moved inward if it would overflow. */
  x: number;
  y: number;
  /** "end": `x` is the menu's right edge, for menus opened from the right side. */
  align?: "start" | "end";
  onClose: () => void;
}

const EDGE = 8;

export function Menu({ label, items, x, y, align = "start", onClose }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const left = align === "end" ? x - width : x;
    setPos({
      left: Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE)),
      top: Math.max(EDGE, Math.min(y, window.innerHeight - height - EDGE)),
    });
    el.focus();
  }, [x, y, align]);

  function choose(item: MenuItem) {
    onClose();
    item.onSelect();
  }

  function onKeyDown(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + items.length) % items.length);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const item = items[active] as MenuItem | undefined;
      if (item) choose(item);
    } else if (e.key === "Tab") {
      e.preventDefault();
    }
  }

  return (
    <div className="fixed inset-0 z-20" onMouseDown={onClose} onContextMenu={(e) => e.preventDefault()}>
      <div
        ref={ref}
        role="menu"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onMouseDown={(e) => e.stopPropagation()}
        style={{ left: pos.left, top: pos.top }}
        className="fixed min-w-48 max-w-72 rounded-[var(--radius-menu)] border border-card-border bg-card-bg p-1 shadow-[var(--shadow-menu)] focus:outline-none"
      >
        {items.map((item, i) => (
          <div
            key={item.label}
            role="menuitem"
            tabIndex={-1}
            onMouseEnter={() => setActive(i)}
            onClick={() => choose(item)}
            className={[
              "flex h-7 items-center justify-between gap-6 rounded-[var(--radius-control)] px-2",
              i === active ? "bg-control-active" : "",
              item.danger ? "text-danger-text" : "text-text-primary",
            ].join(" ")}
          >
            <span className="truncate">{item.label}</span>
            {item.shortcut && <span className="text-text-secondary tabular-nums">{item.shortcut}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
