"use client";
/**
 * Interactive tap-to-wake character demo for the landing page's "They nod off." card.
 * Tapping wakes the sleeping lowercase y into a celebrating y (and back again), teaching the
 * care mechanic in one click with zero extra words or icons.
 */
import { useState } from "react";
import { TileCharacter } from "@/components/game/TileCharacter";

/**
 * What the tag beside the letter wears, by the letter's state: awake the teal tint, asleep the
 * card's own colour. A table, and not a choice written inside the tag's class string, because
 * tests/flat-tints.test.ts reads a class string whole: a tint and the card's colour must never
 * stand in one string, and it cannot tell that two lists in one string are either-or.
 */
const WAKE_TAG = {
  awake: "border-teal-ink/35 bg-wash-teal text-teal-ink",
  asleep: "border-ink/25 bg-card text-ink",
} as const;

export function WakeDemo() {
  const [awake, setAwake] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={awake}
      onClick={() => setAwake((a) => !a)}
      className="char-stage press flex h-[132px] w-full items-end justify-center gap-3 rounded-xl border-2 border-ink/25 bg-paper px-4 pb-3 transition-colors hover:border-ink/50"
    >
      <TileCharacter char="y" detail="full" state={awake ? "celebrate" : "hungry"} size={awake ? 64 : 58} />
      <span className={`mb-2 rounded-full border-[1.25px] px-2.5 py-0.5 text-xs font-medium ${WAKE_TAG[awake ? "awake" : "asleep"]}`}>
        {awake ? "Awake! Tap to nap" : "Tap to wake y"}
      </span>
    </button>
  );
}
