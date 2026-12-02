// @vitest-environment jsdom
/**
 * A word the player can spell is claimed from its own view (sheets/LookupSheet), in one tap that
 * names the fee (starl3xx, 2026-11-30: "If I click Spell [WORD] shouldn't it just initiate that tx
 * for me? And show me what it costs?"; decisions.md #31, amended). It used to hand the word to
 * Spell's rack, one more tap for the same claim.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { WORDS } from "@/lib/dictionary";

const hook = vi.hoisted(() => ({
  status: {} as Record<string, string>,
  hasLetters: true,
  here: { lower: Array(26).fill(0) as number[], upper: Array(26).fill(0) as number[] },
}));
vi.mock("@/components/game/useSets", () => ({
  useSets: () => ({ known: true, sets: [], gate: false, collab: new Map(), held: null, setNameOf: () => undefined, released: undefined, offeredWords: WORDS, offered: new Set(WORDS) }),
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
    here: hook.here,
    all: hook.here,
    hasLetters: hook.hasLetters,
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

/** The letters, lower case first, then UPPERCASE: "clung", "E". */
const give = (lower: string, upper = "") => {
  const l = Array(26).fill(0) as number[];
  const u = Array(26).fill(0) as number[];
  for (const ch of lower) l[ch.charCodeAt(0) - 97] += 1;
  for (const ch of upper) u[ch.charCodeAt(0) - 65] += 1;
  hook.here = { lower: l, upper: u };
  hook.hasLetters = true;
};
const FEE = 6_360_000;
function inGame(afford: boolean, cases?: boolean[]) {
  const api = {
    state: { chainBacked: false, status: "ready", view: "dictionary", bountyTheme: 0, words: [] },
    nav: vi.fn(),
    openSheet: vi.fn(),
    closeSheet: vi.fn(),
    claim: vi.fn(),
    claimFee: () => FEE,
    canAfford: (n: number) => afford && n === FEE,
    lettersLeft: null,
    market: { letterBook: {}, isMine: () => false },
  } as unknown as GameApi;
  render(
    <GameCtx.Provider value={api}>
      <LookupSheet word="DEBUG" cases={cases} />
    </GameCtx.Provider>,
  );
  return api;
}

describe("claiming from a word's view", () => {
  afterEach(() => {
    cleanup();
    hook.status = {};
  });

  it("one tap claims it, the fee on the button, in the case Spell's list claims in (UPPERCASE first)", () => {
    give("dbug", "E");
    const api = inGame(true);
    const button = screen.getByRole("button", { name: /^Claim DEBUG · 6\.36M (test )?\$WORD$/ });
    expect(screen.getByText("The letters above go into DEBUG.")).toBeTruthy();
    fireEvent.click(button);
    expect(api.claim).toHaveBeenCalledWith("DEBUG", [false, true, false, false, false]);
    // the word is the player's from here on: the view closes, as Buy's does
    expect(api.closeSheet).toHaveBeenCalled();
    // no detour through Spell
    expect(api.nav).not.toHaveBeenCalled();
    expect(screen.queryByText(/on the rack/)).toBeNull();
  });

  it("short of the fee, it says what the claim costs and opens the way to get it", () => {
    give("debug");
    const api = inGame(false);
    expect(screen.queryByRole("button", { name: /^Claim DEBUG/ })).toBeNull();
    expect(screen.getByText(/^Claiming DEBUG costs 6\.36M (test )?\$WORD/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Need 6\.36M (test )?\$WORD$/ }));
    expect(api.openSheet).toHaveBeenCalledWith({ kind: "balance", need: expect.objectContaining({ amount: FEE }) });
    expect(api.claim).not.toHaveBeenCalled();
  });

  it("offers no claim for a word the letters don't spell, or one somebody has", () => {
    give("debu");
    inGame(true);
    expect(screen.queryByRole("button", { name: /^Claim DEBUG/ })).toBeNull();
    cleanup();
    give("debug");
    hook.status = { DEBUG: "taken" };
    inGame(true);
    expect(screen.queryByRole("button", { name: /^Claim DEBUG/ })).toBeNull();
  });

  it("preserves explicit cases when opened from Spell's case filter or rack", () => {
    give("debug", "E");
    const lower = [false, false, false, false, false];
    const api = inGame(true, lower);
    fireEvent.click(screen.getByRole("button", { name: /^Claim DEBUG · 6\.36M (test )?\$WORD$/ }));
    expect(api.claim).toHaveBeenCalledWith("DEBUG", lower);
  });

  it("claims through the store's one claim, never one of its own", () => {
    const src = readFileSync("src/components/game/sheets/LookupSheet.tsx", "utf8");
    expect(src).toContain("g.claim(word, spellCases)");
    // the proof, the fee check, the voucher, and the send live in the store's claim alone
    expect(src).not.toMatch(/claimCalls|dictionary\/proof|sendCallsAttributed|sets\/voucher/);
  });
});
