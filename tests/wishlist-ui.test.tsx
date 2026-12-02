// @vitest-environment jsdom
/**
 * The wishlist's heart on a word's view (sheets/LookupSheet; decisions.md #92): it adds and takes
 * off a wish and says so, says when the list is full, and isn't on the player's own words.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { WISH_LIMIT } from "@/lib/wishlist";
import { WORDS } from "@/lib/dictionary";

const hook = vi.hoisted(() => ({ status: {} as Record<string, string> }));
vi.mock("@/components/game/useSets", () => ({
  useSets: () => ({ known: true, sets: [], gate: false, collab: new Map(), held: null, setNameOf: () => undefined, released: undefined }),
  useMinuteClock: () => Date.parse("2026-12-01T12:00:00Z"),
}));
vi.mock("@/components/game/useDictionary", () => ({
  useDictionary: () => ({
    statusOf: (w: string) => hook.status[w] ?? "open",
    words: WORDS,
    wordsKnown: true,
    wordsFailed: false,
    listings: new Map(),
    holderOf: () => null,
    here: { lower: Array(26).fill(0), upper: Array(26).fill(0) },
    all: { lower: Array(26).fill(0), upper: Array(26).fill(0) },
    hasLetters: true,
    numbers: undefined,
    checkFailed: false,
  }),
}));
vi.mock("@/components/game/useWorld", () => ({ useWorld: () => ({ data: undefined }) }));
vi.mock("@/components/game/useLetterSupply", () => ({ useLetterSupply: () => ({ data: undefined }) }));
vi.mock("@/components/game/WordValue", () => ({ useCostToMake: () => null, WordValue: () => null }));
vi.mock("@/components/game/useRarity", () => ({ useTierOf: () => () => "Rare" }));
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

const { GameCtx, useGame } = await import("@/components/game/state");
const { LookupSheet } = await import("@/components/game/sheets/LookupSheet");
type GameApi = ReturnType<typeof useGame>;

const toast = vi.fn();
const open = (word: string) =>
  render(
    <GameCtx.Provider
      value={
        {
          state: { chainBacked: false, status: "ready", view: "dictionary", bountyTheme: 0, words: [] },
          nav: vi.fn(),
          openSheet: vi.fn(),
          closeSheet: vi.fn(),
          claim: vi.fn(),
          claimFee: () => 6_360_000,
          canAfford: () => true,
          toast,
          lettersLeft: null,
          market: { letterBook: {}, isMine: () => false },
        } as unknown as GameApi
      }
    >
      <LookupSheet word={word} />
    </GameCtx.Provider>,
  );

describe("the heart on a word's view", () => {
  beforeEach(() => {
    localStorage.clear();
    toast.mockReset();
    hook.status = {};
  });
  afterEach(cleanup);

  it("adds the word to the wishlist and says what that does, then takes it off", () => {
    open("NIGHT");
    const heart = screen.getByRole("button", { name: "Add NIGHT to your wishlist" });
    expect(heart.getAttribute("aria-pressed")).toBe("false");
    act(() => void fireEvent.click(heart));
    expect(toast).toHaveBeenCalledWith("NIGHT is on your wishlist. It comes first when you can spell it.", "good");
    const on = screen.getByRole("button", { name: "Take NIGHT off your wishlist" });
    expect(on.getAttribute("aria-pressed")).toBe("true");
    act(() => void fireEvent.click(on));
    expect(toast).toHaveBeenLastCalledWith("NIGHT is off your wishlist.", "info");
    expect(screen.getByRole("button", { name: "Add NIGHT to your wishlist" })).toBeTruthy();
  });

  it(`says so when the list already holds ${WISH_LIMIT}`, () => {
    localStorage.setItem("lexigotchi:wishes:v1:practice", JSON.stringify({ words: WORDS.slice(0, WISH_LIMIT), queue: [] }));
    open("NIGHT");
    act(() => void fireEvent.click(screen.getByRole("button", { name: "Add NIGHT to your wishlist" })));
    expect(toast).toHaveBeenCalledWith(`Your wishlist holds ${WISH_LIMIT} words. Take one off first.`, "info");
  });

  it("isn't on a word the player holds", () => {
    hook.status = { NIGHT: "mineAway" };
    open("NIGHT");
    expect(screen.queryByRole("button", { name: /wishlist/ })).toBeNull();
  });
});
