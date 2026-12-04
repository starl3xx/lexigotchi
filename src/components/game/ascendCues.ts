/**
 * Which sound word ascension makes, and when (`AscendSheet`). Pure, so every case is tested.
 *
 * - `ascend_try`: five tumbling wooden dice (same sonic family as `roll_start` at 5-letter word scale).
 * - `ascend_gilded`: golden harp & cast brass sweep for Gilded I..IV, climbing +4% in pitch per stage.
 * - `ascend_holo`: prismatic celesta, harp & heavenly choir crown for Stage 5 (Holographic).
 * - `ascend_miss`: warm 3-note descending rosewood chord sigh ("Held its ground").
 */
import { HOLOGRAPHIC_LEVEL } from "@/lib/ascension";
import type { AscendCue } from "@/lib/sound";
import type { AscendPhase } from "./ascendFlow";

/** How much `ascend_gilded`'s pitch climbs per Gilded stage (I: 1.00, II: 1.04, III: 1.08, IV: 1.12). */
export const GILDED_CLIMB = 0.04;

export interface AscendView {
  phase: AscendPhase;
  /** The stage the word stands at (already the newly landed level when `phase === "hit"`). */
  level: number;
}

export interface AscendCueEvent {
  cue: AscendCue;
  rate?: number;
  gain?: number;
}

export function cuesForAscendStep(prev: AscendView | null, next: AscendView): AscendCueEvent[] {
  if (!prev) return [];
  if (prev.phase !== "trying" && next.phase === "trying") {
    return [{ cue: "ascend_try" }];
  }
  if (prev.phase === "trying" && next.phase === "hit") {
    if (next.level >= HOLOGRAPHIC_LEVEL) return [{ cue: "ascend_holo" }];
    const step = Math.max(0, next.level - 1);
    return [{ cue: "ascend_gilded", rate: 1 + step * GILDED_CLIMB }];
  }
  if (prev.phase === "trying" && next.phase === "miss") {
    return [{ cue: "ascend_miss" }];
  }
  return [];
}
