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
