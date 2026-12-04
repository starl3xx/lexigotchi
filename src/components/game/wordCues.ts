/**
 * Which sounds spelling tiles, claiming a word, and waking sleepy words make (`ClaimScreen`,
 * `CelebrateSheet`, and `useWakeRun`). Pure step rules, tested without a DOM or AudioContext.
 */
import type { WordCue } from "@/lib/sound";
import type { WakePhase } from "./wake/wakeFlow";

/** How much `tile_place`'s pitch climbs per rack slot (slots 1..5 -> 1.00, 1.05, 1.10, 1.15, 1.20). */
export const PLACE_CLIMB = 0.05;

export interface PlaceView {
  /** Number of tiles currently on the spelling rack (0..5). */
  count: number;
  /** Incremented when the rack is filled automatically on handoff (silent). */
  handoff: number;
}

export interface WordCueEvent {
  cue: WordCue;
  rate?: number;
  gain?: number;
}

/**
 * Tile placement sound on the spelling rack.
 *
 * - Silent on mount, on removing tiles, on clearing the rack, and on a Dictionary handoff.
 * - Plays one wooden rack snap when the player adds a tile, climbing +5% per slot (1..5).
 */
export function cuesForPlaceStep(prev: PlaceView | null, next: PlaceView): WordCueEvent[] {
  if (!prev) return [];
  if (next.handoff !== prev.handoff) return [];
  if (next.count > prev.count) {
    const slot = Math.max(0, Math.min(4, next.count - 1));
    return [{ cue: "tile_place", rate: 1 + slot * PLACE_CLIMB }];
  }
  return [];
}

export interface WakeCueView {
  id: number | null;
  phase: WakePhase | null;
}

/**
 * Wake ritual sound (`wake`, cozy rising rosewood perk-up).
 *
 * - Silent on mount (never fires for an already-landed wake).
 * - Fires once when a wake transitions to `"landed"` (whether via `"waiting"` onchain or directly
 *   in practice mode).
 * - Silent when cancelled or failed (`waiting -> null`).
 */
export function cuesForWakeStep(prev: WakeCueView | null, next: WakeCueView): WordCueEvent[] {
  if (!prev) return [];
  if (next.phase === "landed" && next.id !== null && (prev.phase !== "landed" || prev.id !== next.id)) {
    return [{ cue: "wake" }];
  }
  return [];
}
