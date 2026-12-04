/**
 * Which sound a letter roll makes, and when (RollSheet, RollRoundSheet, WordRollRoundSheet).
 * Pure, so every transition is tested without a DOM or AudioContext.
 */
import type { RollCue } from "@/lib/sound";

export type RollOutcomeKind = "none" | "win" | "miss";

/** What a roll sheet shows, as far as sound cares. */
export interface RollView {
  /** A roll or round is actively in flight. */
  rolling: boolean;
  /** The landed result of the roll (none while picking, rolling, cancelled, or stranded). */
  outcome: RollOutcomeKind;
}

export interface RollCueEvent {
  cue: RollCue;
  rate?: number;
  gain?: number;
}

/**
 * The cue for one step of a roll sheet.
 *
 * - Mounting in `rolling: true` (e.g. `WordRollRoundSheet` launched directly from a click on
 *   `WordSheet`) plays `roll_start` once; mounting in ready/pick is silent.
 * - Entering `rolling: true` from ready/pick or from a prior result ("Roll again") plays `roll_start`.
 * - Leaving `rolling: true` into `"win"` or `"miss"` plays `roll_win` or `roll_miss`.
 * - Leaving `rolling: true` into `"none"` (cancelled signature or stranded/finishing) is silent.
 */
export function cuesForRollStep(prev: RollView | null, next: RollView): RollCueEvent[] {
  if (!prev) {
    return next.rolling ? [{ cue: "roll_start" }] : [];
  }
  if (!prev.rolling && next.rolling) return [{ cue: "roll_start" }];
  if (prev.rolling && !next.rolling) {
    if (next.outcome === "win") return [{ cue: "roll_win" }];
    if (next.outcome === "miss") return [{ cue: "roll_miss" }];
  }
  return [];
}
