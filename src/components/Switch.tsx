interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  labelledBy: string;
  describedBy?: string;
  disabled?: boolean;
}

/** macOS-style on/off switch. The knob position carries the state, not only the color. */
export function Switch({ checked, onChange, labelledBy, describedBy, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-[background-color,opacity] duration-100 hover:opacity-85 active:opacity-70 disabled:opacity-50 ${
        checked ? "bg-text-primary" : "bg-text-secondary"
      }`}
    >
      <span
        aria-hidden="true"
        className={`size-4 rounded-full bg-card-bg transition-transform duration-100 ${checked ? "translate-x-4" : ""}`}
      />
    </button>
  );
}
