"use client";
import { Check } from "../ui/icons";

/**
 * Tactile selection pill directly beneath a pickable lowercase tile in multi-roll
 * (`WordSheet`, `WordRollRoundSheet`, `RollRoundSheet`). Keeps the tile artwork free of rings:
 * picked tiles lift gently and wear a solid ink `✓ 40%` pill; unpicked ones rest quietly as `40%`.
 */
export function RollOddsPill({
  percent,
  selected,
  disabled = false,
  onClick,
  title,
}: {
  percent: number;
  selected: boolean;
  disabled?: boolean;
  onClick?: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-pressed={selected}
      className={`inline-flex items-center justify-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-xs leading-tight transition-colors ${
        selected ? "bg-ink text-paper" : "text-ink/70"
      } disabled:pointer-events-none`}
    >
      {selected && <Check weight="bold" size={10} className="shrink-0" aria-hidden />}
      <span className="fact">{percent}%</span>
    </button>
  );
}
