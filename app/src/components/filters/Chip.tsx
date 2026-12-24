"use client";

interface ChipProps {
  readonly on: boolean;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
}

/** A filter that is on or off, tall enough for a thumb. */
export function Chip({ on, onClick, children }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-11 rounded-sm border px-3.5 text-base ${
        on ? "border-signal bg-signal font-semibold text-signal-foreground" : "border-input hover:bg-secondary"
      }`}
    >
      {children}
    </button>
  );
}
