/**
 * Pure step-driven cue tests for Banks 2-4:
 * - Bank 2: Letter Roll / Raise (`rollCues.ts`)
 * - Bank 3: Word Ascension (`ascendCues.ts`)
 * - Bank 4: Spell, Claim & Wake (`wordCues.ts`)
 */
import { describe, it, expect } from "vitest";
import { cuesForRollStep } from "@/components/game/rollCues";
import { GILDED_CLIMB, cuesForAscendStep } from "@/components/game/ascendCues";
import { PLACE_CLIMB, cuesForPlaceStep, cuesForWakeStep } from "@/components/game/wordCues";

describe("Bank 2: Letter Roll cues (rollCues)", () => {
  it("is silent when mounted ready/picking, and plays roll_start on launch when mounted rolling", () => {
    expect(cuesForRollStep(null, { rolling: false, outcome: "none" })).toEqual([]);
    expect(cuesForRollStep(null, { rolling: true, outcome: "none" })).toEqual([{ cue: "roll_start" }]);
  });

  it("plays roll_start then roll_win or roll_miss, and supports Roll again", () => {
    expect(cuesForRollStep({ rolling: false, outcome: "none" }, { rolling: true, outcome: "none" })).toEqual([{ cue: "roll_start" }]);
    expect(cuesForRollStep({ rolling: true, outcome: "none" }, { rolling: false, outcome: "win" })).toEqual([{ cue: "roll_win" }]);
    expect(cuesForRollStep({ rolling: false, outcome: "win" }, { rolling: false, outcome: "win" })).toEqual([]);
    expect(cuesForRollStep({ rolling: false, outcome: "win" }, { rolling: true, outcome: "none" })).toEqual([{ cue: "roll_start" }]);
    expect(cuesForRollStep({ rolling: true, outcome: "none" }, { rolling: false, outcome: "miss" })).toEqual([{ cue: "roll_miss" }]);
  });

  it("stays silent on cancel (not-started) or stranded/finishing rolls", () => {
    expect(cuesForRollStep({ rolling: true, outcome: "none" }, { rolling: false, outcome: "none" })).toEqual([]);
  });
});

describe("Bank 3: Word Ascension cues (ascendCues)", () => {
  it("is silent on mount and plays ascend_try when entering trying", () => {
    expect(cuesForAscendStep(null, { phase: "ready", level: 0 })).toEqual([]);
    expect(cuesForAscendStep({ phase: "ready", level: 0 }, { phase: "trying", level: 0 })).toEqual([{ cue: "ascend_try" }]);
    // Try again directly from a prior result
    expect(cuesForAscendStep({ phase: "miss", level: 0 }, { phase: "trying", level: 0 })).toEqual([{ cue: "ascend_try" }]);
    expect(cuesForAscendStep({ phase: "hit", level: 1 }, { phase: "trying", level: 1 })).toEqual([{ cue: "ascend_try" }]);
  });

  it("climbs +4% per Gilded stage (levels 1..4) and plays ascend_holo at Stage 5 (Holographic)", () => {
    const g1 = cuesForAscendStep({ phase: "trying", level: 0 }, { phase: "hit", level: 1 });
    const g2 = cuesForAscendStep({ phase: "trying", level: 1 }, { phase: "hit", level: 2 });
    const g3 = cuesForAscendStep({ phase: "trying", level: 2 }, { phase: "hit", level: 3 });
    const g4 = cuesForAscendStep({ phase: "trying", level: 3 }, { phase: "hit", level: 4 });
    const holo = cuesForAscendStep({ phase: "trying", level: 4 }, { phase: "hit", level: 5 });

    expect(g1).toEqual([{ cue: "ascend_gilded", rate: 1 }]);
    expect(g2).toEqual([{ cue: "ascend_gilded", rate: 1 + GILDED_CLIMB }]);
    expect(g3).toEqual([{ cue: "ascend_gilded", rate: 1 + 2 * GILDED_CLIMB }]);
    expect(g4).toEqual([{ cue: "ascend_gilded", rate: 1 + 3 * GILDED_CLIMB }]);
    expect(holo).toEqual([{ cue: "ascend_holo" }]);
  });

  it("plays ascend_miss on miss and stays silent on cancel or stranded", () => {
    expect(cuesForAscendStep({ phase: "trying", level: 2 }, { phase: "miss", level: 2 })).toEqual([{ cue: "ascend_miss" }]);
    expect(cuesForAscendStep({ phase: "miss", level: 2 }, { phase: "miss", level: 2 })).toEqual([]);
    expect(cuesForAscendStep({ phase: "trying", level: 2 }, { phase: "ready", level: 2 })).toEqual([]);
    expect(cuesForAscendStep({ phase: "trying", level: 2 }, { phase: "stranded", level: 2 })).toEqual([]);
  });
});

describe("Bank 4: Spell rack & Wake cues (wordCues)", () => {
  it("climbs +5% across rack slots 1..5, and stays silent on mount, removals, clears, and handoffs", () => {
    expect(cuesForPlaceStep(null, { count: 0, handoff: 0 })).toEqual([]);
    const placed = [1, 2, 3, 4, 5].map((count) =>
      cuesForPlaceStep({ count: count - 1, handoff: 0 }, { count, handoff: 0 })[0],
    );
    expect(placed).toEqual([
      { cue: "tile_place", rate: 1 },
      { cue: "tile_place", rate: 1 + PLACE_CLIMB },
      { cue: "tile_place", rate: 1 + 2 * PLACE_CLIMB },
      { cue: "tile_place", rate: 1 + 3 * PLACE_CLIMB },
      { cue: "tile_place", rate: 1 + 4 * PLACE_CLIMB },
    ]);
    // removing a tile or clearing the rack is silent
    expect(cuesForPlaceStep({ count: 3, handoff: 0 }, { count: 2, handoff: 0 })).toEqual([]);
    expect(cuesForPlaceStep({ count: 5, handoff: 0 }, { count: 0, handoff: 0 })).toEqual([]);
    // Dictionary handoff fills all 5 slots silently
    expect(cuesForPlaceStep({ count: 0, handoff: 0 }, { count: 5, handoff: 1 })).toEqual([]);
  });

  it("plays wake once when a wake lands (both chain waiting->landed and fast practice null->landed)", () => {
    // mount never plays
    expect(cuesForWakeStep(null, { id: null, phase: null })).toEqual([]);
    expect(cuesForWakeStep(null, { id: 1, phase: "landed" })).toEqual([]);
    // chain path: null -> waiting (silent) -> landed (wake) -> null (silent)
    expect(cuesForWakeStep({ id: null, phase: null }, { id: 1, phase: "waiting" })).toEqual([]);
    expect(cuesForWakeStep({ id: 1, phase: "waiting" }, { id: 1, phase: "landed" })).toEqual([{ cue: "wake" }]);
    expect(cuesForWakeStep({ id: 1, phase: "landed" }, { id: 1, phase: "landed" })).toEqual([]);
    expect(cuesForWakeStep({ id: 1, phase: "landed" }, { id: null, phase: null })).toEqual([]);
    // cancelled wake: waiting -> null (silent)
    expect(cuesForWakeStep({ id: 2, phase: "waiting" }, { id: null, phase: null })).toEqual([]);
    // fast practice path: null -> landed in one step
    expect(cuesForWakeStep({ id: null, phase: null }, { id: 3, phase: "landed" })).toEqual([{ cue: "wake" }]);
    // back-to-back wakes with distinct ids both fire
    expect(cuesForWakeStep({ id: 3, phase: "landed" }, { id: 4, phase: "landed" })).toEqual([{ cue: "wake" }]);
  });
});
