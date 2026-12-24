// @vitest-environment jsdom
/** The ascend and spell rows on Today's "Your next steps", and the Gilded 4 line that must not repeat a row. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { prestigeSuccessProbability, rollSuccessProbability } from "@/lib/params";
import { wordTier } from "@/lib/economy";
import type { GameApi } from "@/components/game/state";

let pool: string[] = [];
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
vi.mock("@/components/game/useTodayPlan", () => ({ useTakenWords: () => new Set(), useWordPool: () => pool }));
vi.mock("@/components/game/useForSale", () => ({ useForSale: () => new Map() }));
vi.mock("@/components/game/useRarity", () => ({ useTierOf: () => wordTier }));
vi.mock("@/components/game/useWishlist", () => ({ useWishlist: () => ({ set: new Set() }) }));
vi.mock("@/components/game/useDictionary", () => ({ useOpenWord: () => () => {} }));

const { GameCtx } = await import("@/components/game/state");
const { NextSteps } = await import("@/components/game/NextSteps");
afterEach(() => {
  cleanup();
  pool = [];
});

const word = (w: string, o = {}) => ({ word: w, tier: "Common", upper: Array(5).fill(true), staked: true, daysUnfed: 0, prestigeLevel: 0, prestigePity: 0, mine: true, ...o });
const none = Array(26).fill(0);
const counts = (letters: string) => none.map((_, i) => [...letters].filter((c) => c.charCodeAt(0) - 65 === i).length);
const show = (words: unknown[], bag: { lower?: number[]; upper?: number[] } = {}) => {
  const openSheet = vi.fn();
  const nav = vi.fn();
  const api = {
    state: { status: "ready", words, lower: none, upper: none, ...bag, pity: none, wordsSpelled: 20, network: "practice", wallets: null },
    claimables: [],
    rollProb: rollSuccessProbability,
    prestigeProb: (level: number, pity: number) => prestigeSuccessProbability(pity, level),
    maxPrestigeLevel: 5,
    unfinishedAscents: new Set(),
    price: () => 2,
    canAfford: () => true,
    openSheet,
    nav,
    claimFee: () => 2,
    claim: vi.fn(),
  } as unknown as GameApi;
  const { container } = render(<GameCtx.Provider value={api}><NextSteps /></GameCtx.Provider>);
  return { openSheet, nav, text: () => container.textContent ?? "" };
};

describe("Your next steps: ascend", () => {
  it("names the word, the stage, and the odds, and opens the ascend sheet", () => {
    const { openSheet, text } = show([word("HUFFY", { prestigeLevel: 1 })]);
    expect(text()).toContain("Ascend HUFFY to Gilded 2: 35% odds.");
    fireEvent.click(screen.getByRole("button", { name: "Ascend" }));
    expect(openSheet).toHaveBeenCalledWith({ kind: "ascend", word: "HUFFY" });
  });

  it("the Gilded 4 line goes when the row names the same word, and stays for another word", () => {
    const line = "one step from Holographic";
    const same = show([word("HUFFY", { prestigeLevel: 4 })]);
    expect(same.text()).toContain("Ascend HUFFY to Holographic: 20% odds.");
    expect(same.text()).not.toContain(line);
    cleanup();
    const other = show([word("HUFFY", { prestigeLevel: 4 }), word("CRANE")]);
    expect(other.text()).toContain("Ascend CRANE to Gilded 1: 40% odds.");
    expect(other.text()).toContain(line);
  });

  it("the Gilded 4 line stays while the row is behind Show more", () => {
    const { text } = show([word("HUFFY", { prestigeLevel: 4 }), ...["CRANE", "STORE", "FRESH", "PIXEL"].map((w) => word(w, { staked: false }))]);
    expect(text()).toContain("one step from Holographic");
  });
});

describe("Your next steps: spell", () => {
  it("one row: the best word with its Claim button, and a count of the others that opens Spell", () => {
    pool = ["CRANE", "BLAST", "STALE"];
    const { nav, text } = show([], { lower: counts("CRANEBLAST") });
    expect(text()).toContain("You can spell CRANE and 2 other words with your letters.");
    expect(screen.getAllByRole("button", { name: /^Claim/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "2 other words" }));
    expect(nav).toHaveBeenCalledWith("claim");
  });

  it("says 1 other word, and nothing about others when there are none", () => {
    pool = ["CRANE", "BLAST"];
    expect(show([], { lower: counts("CRANEBLAST") }).text()).toContain("You can spell CRANE and 1 other word with your letters.");
    cleanup();
    pool = ["CRANE"];
    expect(show([], { upper: counts("CRANE") }).text()).toContain(
      "You can spell CRANE with your letters. CRANE would be all UPPERCASE, so it earns $WORD from day one once staked.",
    );
  });

  it("a mixed word says how many UPPERCASE letters the claim would lock in", () => {
    pool = ["CRANE"];
    expect(show([], { lower: counts("ANE"), upper: counts("CR") }).text()).toContain("You can spell CRANE with your letters. CRANE would use 2 UPPERCASE letters.");
    cleanup();
    expect(show([], { lower: counts("RANE"), upper: counts("C") }).text()).toContain("CRANE would use 1 UPPERCASE letter.");
    cleanup();
    expect(show([], { lower: counts("CRANE") }).text()).not.toContain("UPPERCASE");
  });
});
