"use client";
/**
 * Quiet contextual jump pill into a specific block of the Cheat sheet's "Prices & odds" tab.
 *
 * Placement guidance (starl3xx, 2026-12-03): use sparingly, only where a player genuinely has a
 * mid-flow question (~4-5 spots across the app as guidance, not a hard cap) so screens stay calm
 * instead of sprouting "?" pills on every card.
 */
import { useGame, type CheatSheetFocus } from "./state";

export function CheatLink({
  focus,
  label,
  className = "",
}: {
  focus: CheatSheetFocus;
  label: string;
  className?: string;
}) {
  const { openSheet } = useGame();
  return (
    <button
      type="button"
      onClick={() => openSheet({ kind: "cheatsheet", tab: "rates", focus })}
      className={`inline-flex items-center gap-1 rounded-full border border-ink/20 bg-paper-dark/40 px-2 py-0.5 text-xs font-medium text-ink/70 transition-colors hover:border-ink/40 hover:text-ink ${className}`}
    >
      <span
        aria-hidden
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-ink/30 text-xs font-medium leading-none"
      >
        ?
      </span>
      <span>{label}</span>
    </button>
  );
}
