// @vitest-environment jsdom
/**
 * The Jackpot page in the CHAIN game (screens/JackpotScreen; starl3xx, 2026-11-29): the recent
 * jackpot words come from the jackpot's own events (lib/world `scanDraws`, /api/world `draws`), and
 * the next reveal is said from the jackpot's last day. Unknown is never "none": a world still
 * loading, or one whose read failed, says so.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import type { WorldDraw } from "@/lib/world";

window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

const ME = "0x00000000000000000000000000000000000000aa";
const THEM = "0x00000000000000000000000000000000000000bb";
let world: { data?: { live: boolean; draws?: WorldDraw[]; profiles?: object }; isError?: boolean };
let words: { word: string; upper: boolean[]; staked: boolean; daysUnfed: number; prestigeLevel: number; tier: string; mine: boolean }[] = [];
const openSheet = vi.fn();

vi.mock("@/components/game/useWorld", () => ({
  useWorld: () => world,
  useMyWallets: () => new Set<string>([ME]),
  shortAddress: (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`,
}));
vi.mock("@/components/game/useRarity", async () => {
  const { wordTier } = await import("@/lib/economy");
  return { useTierOf: () => wordTier };
});
// the cards themselves are other tests' (face-down-card, watching-cards): here, which word each shows
vi.mock("@/components/scenes/SceneFrame", () => ({ SceneFrame: (p: { word: string; state?: string }) => <div data-testid="card" data-word={p.word} data-state={p.state ?? ""} /> }));
vi.mock("@/components/scenes/useWordScene", () => ({ useWordScene: () => ({ scene: "stock" }) }));
vi.mock("@/components/game/state", async (orig) => {
  const real = await orig<typeof import("@/components/game/state")>();
  return { ...real, useGame: () => ({ state: { chainBacked: true, words }, openSheet, nav() {} }) };
});

const { RecentWords, NextReveal } = await import("@/components/game/screens/JackpotScreen");
const today = Math.floor(Date.now() / 86_400_000);

afterEach(() => {
  cleanup();
  words = [];
  openSheet.mockClear();
  vi.useRealTimers();
});

describe("the recent jackpot words, onchain", () => {
  it("shows the latest word face up, what happened to the pot, and the days before it", () => {
    world = {
      data: {
        live: true,
        draws: [
          { day: today, word: "NOMAD", rolled: 403_697_257 },
          { day: today - 1, word: "TULSI", rolled: 316_009_000 },
          { day: today - 2, word: "SHINE", winner: THEM, amount: 140_000_000 },
        ],
      },
    };
    render(<RecentWords />);
    expect(screen.getByText("Today’s word")).toBeTruthy();
    expect(screen.getByTestId("card").dataset.word).toBe("NOMAD");
    expect(screen.getByText(/Nobody held it, staked and awake, so 403\.70M .*rolled over to the next day\./)).toBeTruthy();
    // the earlier days, each its word, and who held it or what rolled over
    expect(screen.getByRole("button", { name: "TULSI" })).toBeTruthy();
    expect(screen.getByText("316.01M")).toBeTruthy();
    expect(screen.getByRole("button", { name: "SHINE" })).toBeTruthy();
    expect(screen.getByText(/won by/)).toBeTruthy();
    expect(screen.getByText("0x0000…00bb")).toBeTruthy();
    expect(screen.getByText("A revealed word is never drawn again.")).toBeTruthy();
  });

  it("shows the player's own card, cheering, when they held the word", () => {
    words = [{ word: "NOMAD", upper: [true, true, false, false, false], staked: true, daysUnfed: 0, prestigeLevel: 0, tier: "Common", mine: true }];
    world = { data: { live: true, draws: [{ day: today, word: "NOMAD", winner: ME, amount: 403_697_257 }] } };
    render(<RecentWords />);
    expect(screen.getByTestId("card").dataset.state).toBe("celebrate");
    expect(screen.getByText(/You held it, staked and awake, and won 403\.70M/)).toBeTruthy();
  });

  it("opens the latest word from its card, as an earlier day's word opens from its name", () => {
    world = { data: { live: true, draws: [{ day: today, word: "NOMAD", rolled: 1_000_000 }, { day: today - 1, word: "TULSI", rolled: 1_000_000 }] } };
    render(<RecentWords />);
    fireEvent.click(screen.getByRole("button", { name: "Open NOMAD" }));
    expect(openSheet).toHaveBeenLastCalledWith({ kind: "lookup", word: "NOMAD" });
    // the card is inside the button, never under one laid over it: so the letters still get the pointer
    expect(screen.getByRole("button", { name: "Open NOMAD" }).contains(screen.getByTestId("card"))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "TULSI" }));
    expect(openSheet).toHaveBeenLastCalledWith({ kind: "lookup", word: "TULSI" });
  });

  it("opens the winner's own card as their word", () => {
    words = [{ word: "NOMAD", upper: [true, true, false, false, false], staked: true, daysUnfed: 0, prestigeLevel: 0, tier: "Common", mine: true }];
    world = { data: { live: true, draws: [{ day: today, word: "NOMAD", winner: ME, amount: 403_697_257 }] } };
    render(<RecentWords />);
    fireEvent.click(screen.getByRole("button", { name: "Open NOMAD" }));
    expect(openSheet).toHaveBeenLastCalledWith({ kind: "word", word: "NOMAD" });
  });

  it("tells a player who holds the word now that it wasn't in the running when it was revealed", () => {
    words = [{ word: "NOMAD", upper: [false, false, false, false, false], staked: false, daysUnfed: 0, prestigeLevel: 0, tier: "Common", mine: true }];
    world = { data: { live: true, draws: [{ day: today - 1, word: "NOMAD", rolled: 1_000_000 }] } };
    render(<RecentWords />);
    expect(screen.getByText("Yesterday’s word")).toBeTruthy();
    expect(screen.getByText(/It’s yours now, but it wasn’t staked and awake when it was revealed/)).toBeTruthy();
  });

  describe("today's word and the player's own words (starl3xx, 2026-12-05)", () => {
    const w = (word: string, o: Partial<{ staked: boolean; daysUnfed: number }> = {}) => ({ word, upper: [false, false, false, false, false], staked: true, daysUnfed: 0, prestigeLevel: 0, tier: "Common", mine: true, ...o });

    it("names the player's closest word under today's, with their own card, as word play", () => {
      words = [w("CRANK"), w("VANES"), w("OXBOW")];
      world = { data: { live: true, draws: [{ day: today, word: "CRANE", rolled: 1_000_000 }] } };
      render(<RecentWords />);
      expect(screen.getByText("Your CRANK shares 4 letters with it, each in the same place.")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Open CRANK" }));
      expect(openSheet).toHaveBeenLastCalledWith({ kind: "word", word: "CRANK" });
    });

    it("names none for an earlier day, a day held back in a set, or words that share under 2 letters", () => {
      words = [w("CRANK")];
      world = { data: { live: true, draws: [{ day: today - 1, word: "CRANE", rolled: 1_000_000 }] } };
      render(<RecentWords />);
      expect(screen.queryByText(/shares/)).toBeNull();
      cleanup();
      world = { data: { live: true, draws: [{ day: today, word: null, held: true, rolled: 1_000_000 }] } };
      render(<RecentWords />);
      expect(screen.queryByText(/shares/)).toBeNull();
      cleanup();
      words = [w("OXBOW")];
      world = { data: { live: true, draws: [{ day: today, word: "CRANE", rolled: 1_000_000 }] } };
      render(<RecentWords />);
      expect(screen.queryByText(/shares/)).toBeNull();
    });

    it("tells the owner their word is asleep now, as it is now, never why it sat out at the reveal, and names no closest word", () => {
      words = [w("CRANE", { daysUnfed: 5 }), w("CRANK")];
      world = { data: { live: true, draws: [{ day: today, word: "CRANE", rolled: 1_000_000 }] } };
      render(<RecentWords />);
      expect(screen.getByText(/Nobody held it, staked and awake, so 1\.00M .*rolled over\. Yours is asleep now, and an asleep word sits out the jackpot\. Wake your words every day to keep them in the running\./)).toBeTruthy();
      expect(screen.queryByText(/so it sat out/)).toBeNull(); // its sleep clock runs unstaked and goes with a sale (Bugbot on #585)
      expect(screen.queryByText(/shares/)).toBeNull();
    });

    it("gives the advice only where this wallet can wake the word: its owner's or its caretaker's (Bugbot on #585)", () => {
      words = [{ ...w("CRANE", { daysUnfed: 5 }), mine: false }];
      world = { data: { live: true, draws: [{ day: today, word: "CRANE", rolled: 1_000_000 }] } };
      render(<RecentWords />);
      expect(screen.getByText(/Yours is asleep now/)).toBeTruthy();
      expect(screen.queryByText(/Wake your words/)).toBeNull();
      cleanup();
      words = [{ ...w("CRANE", { daysUnfed: 5 }), mine: false, care: true } as never];
      render(<RecentWords />);
      expect(screen.getByText(/Wake your words every day/)).toBeTruthy();
    });

    it("says nothing about why for an unstaked word: it may have been spelled or bought since the reveal", () => {
      words = [w("CRANE", { staked: false })];
      world = { data: { live: true, draws: [{ day: today, word: "CRANE", rolled: 1_000_000 }] } };
      render(<RecentWords />);
      expect(screen.getByText(/It’s yours now, but it wasn’t staked and awake when it was revealed/)).toBeTruthy();
      expect(screen.queryByText(/isn’t staked|Stake it/)).toBeNull();
    });

    it("keeps the plain line for a word woken since the reveal", () => {
      words = [w("CRANE")];
      world = { data: { live: true, draws: [{ day: today, word: "CRANE", rolled: 1_000_000 }] } };
      render(<RecentWords />);
      expect(screen.getByText(/It’s yours now, but it wasn’t staked and awake when it was revealed/)).toBeTruthy();
    });
  });

  it("says when there has been no reveal yet: an empty list from the chain", () => {
    world = { data: { live: true, draws: [] } };
    render(<RecentWords />);
    expect(screen.getByText(/No word has been revealed yet/)).toBeTruthy();
  });

  it("never reads a world that is loading, or a failed read, as no words", () => {
    world = { data: undefined };
    render(<RecentWords />);
    expect(screen.getByText("Reading the past words…")).toBeTruthy();
    cleanup();
    world = { data: undefined, isError: true };
    render(<RecentWords />);
    expect(screen.getByText("The past words couldn’t be read just now.")).toBeTruthy();
    cleanup();
    // the world was read, and its read of the days failed inside it
    world = { data: { live: true } };
    render(<RecentWords />);
    expect(screen.getByText("The past words couldn’t be read just now.")).toBeTruthy();
    expect(screen.queryByText(/No word has been revealed yet/)).toBeNull();
  });
});

describe("when the next word is revealed", () => {
  it("counts down to just after midnight UTC once today's word is out", () => {
    render(<NextReveal lastDay={today} />);
    expect(screen.getByText("Next word revealed in")).toBeTruthy();
    expect(screen.getByText("just after midnight UTC")).toBeTruthy();
  });

  it("says today's word is due, never a day-long countdown, in the minutes after midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 10, 30, 0, 3)));
    const day = Math.floor(Date.now() / 86_400_000);
    render(<NextReveal lastDay={day - 1} />);
    expect(screen.getByText("Any minute now")).toBeTruthy();
    expect(screen.queryByText("Next word revealed in")).toBeNull();
  });

  it("gives no number while the days are unknown in the minutes after midnight, when today's word may be out or not", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 10, 30, 0, 3)));
    render(<NextReveal lastDay={null} />);
    expect(screen.getByText("Today’s word is revealed around now.")).toBeTruthy();
    expect(screen.queryByText("Next word revealed in")).toBeNull();
    expect(screen.queryByText("Any minute now")).toBeNull();
    cleanup();
    // later in the day the next reveal is the next midnight, whatever the days say
    vi.setSystemTime(new Date(Date.UTC(2026, 10, 30, 12, 0)));
    render(<NextReveal lastDay={null} />);
    expect(screen.getByText("Next word revealed in")).toBeTruthy();
  });

  it("has a countdown in the practice game, which has no keeper to ask", () => {
    render(<NextReveal lastDay={undefined} />);
    expect(screen.getByText("Next word revealed in")).toBeTruthy();
  });
});
