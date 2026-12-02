/**
 * @vitest-environment jsdom
 *
 * The practice game draws from the words on offer (decisions.md #111): the browser carries no other
 * list. Its store claims only a word on offer, claims nothing while they aren't known, and picks its
 * next daily word from them. The words are picked by what the practice bag spells, never by name.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import { WORDS } from "@/lib/dictionary";

const offer = vi.hoisted(() => ({ words: null as readonly string[] | null }));
vi.mock("@/components/game/useSets", async (orig) => {
  const real = await orig<typeof import("@/components/game/useSets")>();
  return {
    ...real,
    useSets: () => ({ ...real.useSets(), offeredWords: offer.words, offered: offer.words ? new Set(offer.words) : null }),
  };
});

const { GameProvider, useGame, mineLower, mineUpper, spellableNow, claimCase } = await import("@/components/game/state");
const { stallPicks, pastPick, seedPracticeMarket } = await import("@/components/game/market/practiceMarket");
const { wordTier } = await import("@/lib/economy");
type GameApi = ReturnType<typeof useGame>;

let g!: GameApi;
function Probe() {
  g = useGame();
  return null;
}
const play = () =>
  render(
    <GameProvider>
      <Probe />
    </GameProvider>,
  );

/** A word the practice bag spells that nobody holds: the claim's other checks all pass for it. */
function spellable(): { word: string; cases: boolean[] } {
  const owned = new Set([...g.state.words.map((w) => w.word), ...g.wordBoard.map((l) => l.word)]);
  const word = spellableNow(mineLower(g.state), mineUpper(g.state), owned, 1, WORDS)[0];
  expect(word).toBeTruthy();
  return { word, cases: claimCase(word, mineUpper(g.state)) };
}
const holds = (word: string) => g.state.words.some((w) => w.word === word);

afterEach(() => {
  cleanup();
  offer.words = null;
});

describe("the practice store and the words on offer", () => {
  it("claims a word on offer (the check below refuses only for that reason)", () => {
    offer.words = WORDS;
    play();
    const { word, cases } = spellable();
    act(() => g.claim(word, cases));
    expect(holds(word)).toBe(true);
  });

  it("refuses a word the game doesn't offer, even one the letters spell", () => {
    offer.words = WORDS;
    play();
    const { word, cases } = spellable();
    offer.words = WORDS.filter((w) => w !== word);
    cleanup();
    play();
    act(() => g.claim(word, cases));
    expect(holds(word)).toBe(false);
    expect(g.state.toasts.map((t) => t.text)).toContain("Can’t claim that word");
  });

  it("claims nothing while the words on offer aren't known", () => {
    offer.words = WORDS;
    play();
    const { word, cases } = spellable();
    offer.words = null;
    cleanup();
    play();
    act(() => g.claim(word, cases));
    expect(holds(word)).toBe(false);
  });

  it("draws the next daily word from the words on offer", () => {
    offer.words = WORDS.slice(0, 3);
    play();
    for (let i = 0; i < 5; i++) {
      act(() => g.skipDay());
      expect(offer.words).toContain(g.state.jackpotWord);
    }
  });
});

// Counts and tiers only: which words a made-up held block leaves out is never written here.
describe("the practice Market's stall and past days take words on offer (the owner, 2026-12-02)", () => {
  const TIERS_OF_STALL = ["Mythic", "Legendary", "Legendary", "Rare", "Rare", "Uncommon", "Uncommon", "Common", "Common"];

  it("names no word until the words on offer are known, then lists nine of them, each of its own rarity", () => {
    const seeded = seedPracticeMarket(0);
    expect(seeded.words).toEqual([]);
    expect(seeded.stallAt).toBe(0);
    // a made-up held block: every third word
    offer.words = WORDS.filter((_, i) => i % 3 !== 0);
    const offered = new Set(offer.words);
    play();
    const stall = g.wordBoard;
    expect(stall).toHaveLength(9);
    expect(stall.every((l) => offered.has(l.word))).toBe(true);
    expect(stall.map((l) => wordTier(l.word))).toEqual(TIERS_OF_STALL);
    expect(new Set(stall.map((l) => l.word)).size).toBe(9);
    expect(stall.map((l) => l.orderHash)).toEqual(Array.from({ length: 9 }, (_, i) => `practice-w${i + 1}`));
    expect(g.market.loading).toBe(false);
  });

  it("while the words on offer aren't known, the Market is reading, never an empty stall", () => {
    play();
    expect(g.wordBoard).toEqual([]);
    expect(g.market.loading).toBe(true);
  });

  it("each rarity's listings are its rarest words on offer, never the player's own, and the past day is none of them", () => {
    const picks = stallPicks(WORDS);
    const withSkip = stallPicks(WORDS, new Set([picks[0]!]));
    expect(withSkip[0]).not.toBe(picks[0]);
    expect(wordTier(withSkip[0]!)).toBe("Mythic");
    const past = pastPick(WORDS)!;
    expect(wordTier(past)).toBe("Legendary");
    expect(picks).not.toContain(past);
    // a rarity with nothing on offer lists nothing, and names no held word
    const noMythic = WORDS.filter((w) => wordTier(w) !== "Mythic");
    expect(stallPicks(noMythic)[0]).toBeNull();
    expect(pastPick(noMythic.filter((w) => wordTier(w) !== "Legendary"))).toBeNull();
  });
});
