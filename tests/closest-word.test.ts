import { describe, expect, it } from "vitest";
import type { Tier } from "@/lib/economy";
import { CLOSEST_MIN_SHARED, closestLine, closestShort, closestWord, lettersShared } from "@/lib/closestWord";

// Tiers as the game gives them for these words today; a test names its own so it never drifts.
const TIER: Record<string, Tier> = { CRANK: "Uncommon", CRAVE: "Uncommon", TRACE: "Common", REACT: "Common", VANES: "Common", OXBOW: "Mythic", PLUMB: "Rare" };
const tierOf = (w: string): Tier => TIER[w] ?? "Common";

describe("lettersShared", () => {
  it("counts letters in place and letters shared anywhere", () => {
    expect(lettersShared("CRANK", "CRANE")).toEqual({ place: 4, shared: 4 });
    expect(lettersShared("TRACE", "CRANE")).toEqual({ place: 3, shared: 4 });
    expect(lettersShared("REACT", "CRANE")).toEqual({ place: 1, shared: 4 });
    expect(lettersShared("VANES", "CRANE")).toEqual({ place: 0, shared: 3 });
    expect(lettersShared("OXBOW", "CRANE")).toEqual({ place: 0, shared: 0 });
  });

  it("counts a repeated letter once per match, never more than both words have it", () => {
    // EERIE has three Es, ELDER two: two Es and one R are shared
    expect(lettersShared("EERIE", "ELDER")).toEqual({ place: 1, shared: 3 });
    expect(lettersShared("ELDER", "EERIE")).toEqual({ place: 1, shared: 3 });
  });

  it("ignores case", () => {
    expect(lettersShared("crank", "CRANE")).toEqual({ place: 4, shared: 4 });
  });
});

describe("closestWord", () => {
  it("puts letters in place first, then letters shared anywhere", () => {
    expect(closestWord("CRANE", ["REACT", "TRACE", "CRANK", "VANES"], tierOf)?.word).toBe("CRANK");
    expect(closestWord("CRANE", ["REACT", "TRACE", "VANES"], tierOf)?.word).toBe("TRACE");
    expect(closestWord("CRANE", ["REACT", "VANES"], tierOf)?.word).toBe("REACT");
  });

  it("breaks a tie on letters by the rarer tier, then A to Z", () => {
    expect(closestWord("CRANE", ["CRAVE", "CRANK"], (w) => (w === "CRAVE" ? "Rare" : "Uncommon"))?.word).toBe("CRAVE");
    expect(closestWord("CRANE", ["CRAVE", "CRANK"], tierOf)?.word).toBe("CRANK");
  });

  it("answers nothing under the floor, so a player whose words share little sees no line", () => {
    expect(CLOSEST_MIN_SHARED).toBe(2);
    expect(closestWord("CRANE", ["OXBOW", "PLUMB"], tierOf)).toBeNull();
    expect(closestWord("CRANE", [], tierOf)).toBeNull();
  });

  it("leaves out the day's word itself: holding it is the win or the care line", () => {
    expect(closestWord("CRANE", ["CRANE"], tierOf)).toBeNull();
    expect(closestWord("crane", ["CRANE", "VANES"], tierOf)?.word).toBe("VANES");
  });

  it("returns the counts with the word", () => {
    expect(closestWord("CRANE", ["CRANK"], tierOf)).toEqual({ word: "CRANK", place: 4, shared: 4 });
  });
});

describe("the lines", () => {
  it("say what is shared, and nothing about the pot", () => {
    expect(closestLine({ word: "CRANK", place: 4, shared: 4 })).toBe("Your CRANK shares 4 letters with it, each in the same place.");
    expect(closestLine({ word: "TRACE", place: 3, shared: 4 })).toBe("Your TRACE shares 4 letters with it, 3 in the same place.");
    expect(closestLine({ word: "VANES", place: 0, shared: 3 })).toBe("Your VANES shares 3 letters with it.");
    expect(closestLine({ word: "REACT", place: 1, shared: 5 })).toBe("Your REACT shares all 5 letters with it, 1 in the same place.");
    expect(closestShort({ word: "CRANK", place: 4, shared: 4 })).toBe("Your CRANK shares 4 letters.");
  });

  it("never frames it as a near win", () => {
    const lines = [
      closestLine({ word: "CRANK", place: 4, shared: 4 }),
      closestLine({ word: "TRACE", place: 3, shared: 4 }),
      closestShort({ word: "CRANK", place: 4, shared: 4 }),
    ].join(" ");
    expect(lines).not.toMatch(/close|almost|nearly|away|jackpot|pot|win|won/i);
  });
});
