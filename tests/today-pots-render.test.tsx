// @vitest-environment jsdom
/**
 * Today's pots as drawn (TodayPots in src/components/game/screens/HomeScreen.tsx): three tiles in
 * one row, each one button into its pot's own place. Run on the test network, where the chain
 * game shows "test $WORD" with an "≈$X" read at the current $WORD price (decisions.md #80), while
 * practice mode shows the real game's "about $X".
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";

process.env.NEXT_PUBLIC_CHAIN_ID = "84532";
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

// Today's revealed word onchain comes from the jackpot's days (usePastWords) and "you" from the
// player's wallets: both are other hooks' tests, so here they are plain values.
const ME = "0x00000000000000000000000000000000000000aa";
let pastDays: { day: number; word: string | null; winner?: string; amount?: number; rolled?: number; held?: true }[] | null = null;
vi.mock("@/components/game/usePastWords", async (orig) => {
  const real = await orig<typeof import("@/components/game/usePastWords")>();
  return { ...real, usePastWords: () => ({ days: pastDays, failed: false, profiles: {} }) };
});
vi.mock("@/components/game/useWorld", () => ({ useMyWallets: () => new Set<string>([ME]) }));
vi.mock("@/components/game/useRarity", async () => {
  const { wordTier } = await import("@/lib/economy");
  return { useTierOf: () => wordTier };
});

const { GameCtx, useGame } = await import("@/components/game/state");
const { TodayPots } = await import("@/components/game/screens/HomeScreen");
const { NETWORK } = await import("@/lib/onchain/network");
const { setLiveWordUsd } = await import("@/lib/params");
// The oracle has answered: a dollar figure shows only at a live price (decisions.md #80).
setLiveWordUsd(0.000_000_2, Date.now());
type GameApi = ReturnType<typeof useGame>;

function fakeGame(state: Partial<GameApi["state"]> = {}) {
  const nav = vi.fn();
  const openSheet = vi.fn();
  const api = {
    state: {
      chainBacked: false,
      potsKnown: true,
      jackpotPot: 18_500_000,
      bountyPool: 9_400_000,
      rewardsPool: 64_000_000,
      bountyTheme: 1,
      jackpotWord: "",
      jackpotRevealed: false,
      words: [],
      wordsLoading: false,
      wordsError: false,
      ...state,
    },
    nav,
    openSheet,
  } as unknown as GameApi;
  render(
    <GameCtx.Provider value={api}>
      <TodayPots />
    </GameCtx.Provider>,
  );
  return { nav, openSheet };
}

const tiles = () => within(screen.getByRole("region", { name: "Today’s pots" })).getAllByRole("button");

afterEach(cleanup);

describe("Today's pots", () => {
  it("runs on the test network (the case the chain game names test $WORD on)", () => {
    expect(NETWORK.isTestnet).toBe(true);
  });

  it("draws the jackpot, the bounty, and the Rewards Pool as three tiles, in that order", () => {
    fakeGame();
    const t = tiles();
    expect(t).toHaveLength(3);
    expect(t[0].textContent).toMatch(/^Jackpot18\.50M\$WORDabout \$/);
    expect(t[1].textContent).toMatch(/^Bounty9\.40M\$WORDabout \$/);
    expect(t[1].textContent).toContain("Has a repeated letter");
    expect(t[2].textContent).toMatch(/^Rewards Pool64\.00M\$WORDabout \$/);
    expect(t[2].textContent).toContain("1% shared every day");
  });

  it("shows test $WORD with its quiet ≈ figure in the chain game on a test network", () => {
    fakeGame({ chainBacked: true });
    for (const t of tiles()) {
      expect(t.textContent).toContain("test $WORD");
      expect(t.textContent).toMatch(/≈\$/);
      expect(t.textContent).not.toMatch(/about \$/); // the real game's words, never test $WORD's
    }
    // U1 (decisions.md #120): the canonical USD disclaimer lives in CheatSheet + BalanceSheet, not under Today's pots.
    expect(screen.queryByText("Dollar figures (≈) are at current $WORD price.")).toBeNull();
  });

  it("shows a dash, never 0, for pots not read yet", () => {
    fakeGame({ chainBacked: true, potsKnown: false, jackpotPot: 0, bountyPool: 0, rewardsPool: 0 });
    for (const t of tiles()) {
      expect(t.textContent).toMatch(/^(Jackpot|Bounty|Rewards Pool)–test \$WORD/);
    }
  });

  it("opens each pot's own place", () => {
    const { nav, openSheet } = fakeGame();
    const [jackpot, bounty, rewards] = tiles();
    fireEvent.click(jackpot);
    expect(nav).toHaveBeenLastCalledWith("jackpot");
    fireEvent.click(bounty);
    expect(nav).toHaveBeenLastCalledWith("jackpot", "bounty");
    fireEvent.click(rewards);
    expect(openSheet).toHaveBeenLastCalledWith({ kind: "earnings" });
  });

  it("tells a player with no words how to get into the jackpot", () => {
    fakeGame();
    expect(tiles()[0].textContent).toContain("Spell a word, stake it, and wake it every day to enter");
  });

  describe("once today's word is out, onchain", () => {
    const today = Math.floor(Date.now() / 86_400_000);
    const word = (w: string, o: Partial<{ staked: boolean; daysUnfed: number }> = {}) => ({ word: w, upper: [false, false, false, false, false], staked: true, daysUnfed: 0, prestigeLevel: 0, tier: "Common", mine: true, ...o });
    afterEach(() => {
      pastDays = null;
    });

    it("names today's word and the player's closest word", () => {
      pastDays = [{ day: today, word: "CRANE", rolled: 221_650_000 }];
      fakeGame({ chainBacked: true, words: [word("CRANK"), word("VANES")] as never });
      expect(tiles()[0].textContent).toContain("Today’s word was CRANE");
      expect(tiles()[0].textContent).toContain("Your CRANK shares 4 letters.");
    });

    it("tells the owner their word sat out, asleep, and names no closest word", () => {
      pastDays = [{ day: today, word: "CRANE", rolled: 221_650_000 }];
      fakeGame({ chainBacked: true, words: [word("CRANE", { daysUnfed: 5 }), word("CRANK")] as never });
      expect(tiles()[0].textContent).toContain("Yours, but it’s asleep, so it sat out.");
      expect(tiles()[0].textContent).not.toContain("CRANK");
    });

    it("tells the winner they held it", () => {
      pastDays = [{ day: today, word: "CRANE", winner: ME, amount: 221_650_000 }];
      fakeGame({ chainBacked: true, words: [word("CRANE")] as never });
      expect(tiles()[0].textContent).toContain("You held it, staked and awake.");
    });

    it("says nothing about a word held back in a set, nor about yesterday's", () => {
      pastDays = [{ day: today, word: null, held: true, rolled: 221_650_000 }];
      fakeGame({ chainBacked: true, words: [word("CRANK")] as never });
      expect(tiles()[0].textContent).not.toContain("Today’s word was");
      cleanup();
      pastDays = [{ day: today - 1, word: "CRANE", rolled: 221_650_000 }];
      fakeGame({ chainBacked: true, words: [word("CRANK")] as never });
      expect(tiles()[0].textContent).not.toContain("CRANE");
    });

    it("names no closest word while the player's words are unread", () => {
      pastDays = [{ day: today, word: "CRANE", rolled: 221_650_000 }];
      fakeGame({ chainBacked: true, wordsLoading: true, words: [word("CRANK")] as never });
      expect(tiles()[0].textContent).toContain("Today’s word was CRANE");
      expect(tiles()[0].textContent).not.toContain("CRANK");
    });
  });
});
