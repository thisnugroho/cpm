// Global shortcuts are stored as `global-hotkey` strings, e.g. "Super+Shift+KeyV".

const MODIFIERS: [token: string, symbol: string][] = [
  ["Control", "⌃"],
  ["Alt", "⌥"],
  ["Shift", "⇧"],
  ["Super", "⌘"],
];

const KEY_SYMBOLS: Record<string, string> = {
  Space: "Space",
  Enter: "↩",
  Backspace: "⌫",
  Tab: "⇥",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
};

function keySymbol(code: string): string | null {
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1];
  const digit = /^Digit(\d)$/.exec(code);
  if (digit) return digit[1];
  if (/^F([1-9]|1\d|20)$/.test(code)) return code;
  return KEY_SYMBOLS[code] ?? null;
}

const MODIFIER_ALIASES: Record<string, string> = {
  control: "Control",
  ctrl: "Control",
  alt: "Alt",
  option: "Alt",
  shift: "Shift",
  super: "Super",
  command: "Super",
  cmd: "Super",
  commandorcontrol: "Super",
  cmdorctrl: "Super",
};

/** "Super+Shift+KeyV" → "⌘⇧V", in macOS menu order (⌃⌥⇧⌘). */
export function formatShortcut(accelerator: string): string {
  const tokens = accelerator.split("+").map((t) => t.trim());
  const key = tokens.pop() ?? "";
  const mods = new Set(tokens.map((t) => MODIFIER_ALIASES[t.toLowerCase()] ?? t));
  const symbols = MODIFIERS.filter(([token]) => mods.has(token)).map(([, symbol]) => symbol);
  return symbols.join("") + (keySymbol(key) ?? key.replace(/^Key/, ""));
}

export type RecordResult =
  | { status: "incomplete" }
  | { status: "needsModifier" }
  | { status: "unsupported" }
  | { status: "ok"; accelerator: string };

interface KeyLike {
  key: string;
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/** Turn a keydown into a shortcut. It needs ⌘, ⌃, or ⌥ so plain typing never triggers it. */
export function shortcutFromEvent(e: KeyLike): RecordResult {
  if (["Meta", "Control", "Alt", "Shift"].includes(e.key)) return { status: "incomplete" };
  if (!keySymbol(e.code)) return { status: "unsupported" };
  if (!e.metaKey && !e.ctrlKey && !e.altKey) return { status: "needsModifier" };
  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Control");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (e.metaKey) mods.push("Super");
  return { status: "ok", accelerator: [...mods, e.code].join("+") };
}
