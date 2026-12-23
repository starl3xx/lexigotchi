/**
 * The world read behind the leaderboard and the Dictionary's owners (src/lib/world.ts): letter
 * balances rebuilt from transfer events, and the rankings.
 */
import { describe, it, expect } from "vitest";
import {
  buildLeaderboards,
  buildMonthlyLeaderboards,
  letterTotals,
  utcMonthKey,
  utcMonthLabel,
  utcMonthStartSec,
  type MonthlyActivity,
  type WorldSnapshot,
} from "@/lib/world";
import { linkMapFrom } from "@/lib/db/walletLinks";

const ZERO = "0x0000000000000000000000000000000000000000";
const WORDS_CONTRACT = "0x00000000000000000000000000000000000000aa";
const A = "0x00000000000000000000000000000000000000a1";
const B = "0x00000000000000000000000000000000000000b2";
const skip = new Set([ZERO, WORDS_CONTRACT]);

describe("letterTotals", () => {
  it("replays mints, an upgrade, and an escrow into each wallet's loose letters", () => {
    const totals = letterTotals(
      [
        { from: ZERO, to: A, ids: [0n, 1n, 2n, 3n, 4n], values: [1n, 1n, 1n, 1n, 2n] }, // a pack: a b c d e e
        { from: A, to: ZERO, ids: [4n], values: [1n] }, // a roll hit burns one lowercase e…
        { from: ZERO, to: A, ids: [30n], values: [1n] }, // …and mints an UPPERCASE E
        { from: A, to: WORDS_CONTRACT, ids: [0n, 1n, 2n], values: [1n, 1n, 1n] }, // three go into a word
        { from: ZERO, to: B, ids: [25n], values: [1n] },
      ],
      skip,
    );
    expect(totals[A.toLowerCase()]).toEqual({ lower: 2, upper: 1 }); // d, e loose; E loose
    expect(totals[B.toLowerCase()]).toEqual({ lower: 1, upper: 0 });
    expect(totals[WORDS_CONTRACT]).toBeUndefined(); // the game's contracts aren't players
    expect(totals[ZERO]).toBeUndefined();
  });

  it("drops a wallet that holds nothing anymore", () => {
    const totals = letterTotals(
      [
        { from: ZERO, to: A, ids: [7n], values: [1n] },
        { from: A, to: B, ids: [7n], values: [1n] },
      ],
      skip,
    );
    expect(totals[A]).toBeUndefined();
    expect(totals[B]).toEqual({ lower: 1, upper: 0 });
  });
});

describe("buildLeaderboards", () => {
  const snap: WorldSnapshot = {
    words: [
      { word: "AGLOW", owner: A, staked: true, raised: 1 },
      { word: "CRANE", owner: A, staked: false, raised: 5 },
      { word: "ENROL", owner: B, staked: true, raised: 0 },
    ],
    letters: { [A]: { lower: 3, upper: 0 }, [B]: { lower: 20, upper: 2 } },
    wins: { [B]: { count: 1, amount: 500 }, [A]: { count: 1, amount: 900 } },
    yieldWeight: 0, weights: {}, bountyWeights: {},
  };
  const boards = buildLeaderboards(snap);

  it("words counts each owner's words", () => {
    expect(boards.words).toEqual([{ address: A, value: 2 }, { address: B, value: 1 }]);
  });

  it("letters counts loose letters plus five per word", () => {
    expect(boards.letters).toEqual([{ address: B, value: 27 }, { address: A, value: 13 }]);
  });

  it("raised counts UPPERCASE letters, loose or in words", () => {
    expect(boards.raised).toEqual([{ address: A, value: 6 }, { address: B, value: 2 }]);
  });

  it("wins ties are broken by the $WORD won", () => {
    expect(boards.wins.map((r) => r.address)).toEqual([A, B]);
    expect(boards.wins[0]).toEqual({ address: A, value: 1, amount: 900 });
  });

  it("caps each board", () => {
    expect(buildLeaderboards(snap, 1).words).toHaveLength(1);
  });
});

describe("buildLeaderboards with linked wallets", () => {
  // Made-up wallets: A heads an account that B joined; C plays alone.
  const A = "0x1111111111111111111111111111111111111111";
  const B = "0x2222222222222222222222222222222222222222";
  const C = "0x3333333333333333333333333333333333333333";
  const links = linkMapFrom([{ address: B, account: A }]);
  const snap: WorldSnapshot = {
    words: [
      { word: "CRANE", owner: A, staked: true, raised: 1 },
      { word: "SLATE", owner: B, staked: false, raised: 0 },
      { word: "TRACE", owner: C, staked: true, raised: 5 },
    ],
    letters: { [B]: { lower: 3, upper: 2 }, [C]: { lower: 1, upper: 0 } },
    wins: { [B]: { count: 1, amount: 100 }, [A]: { count: 1, amount: 50 } },
    yieldWeight: 0, weights: {}, bountyWeights: {},
  };

  it("sums every wallet in an account into one row, named by the account", () => {
    const boards = buildLeaderboards(snap, 25, links.accountOf);
    expect(boards.words).toEqual([{ address: A, value: 2, wallets: 2 }, { address: C, value: 1 }]);
    expect(boards.letters[0]).toEqual({ address: A, value: 15, wallets: 2 });
    expect(boards.raised).toEqual([{ address: C, value: 5 }, { address: A, value: 3, wallets: 2 }]);
    expect(boards.wins).toEqual([{ address: A, value: 2, amount: 150, wallets: 2 }]);
  });

  it("sums before the cut, so two wallets that each miss it can make it together", () => {
    expect(buildLeaderboards(snap, 1, links.accountOf).words).toEqual([{ address: A, value: 2, wallets: 2 }]);
  });

  it("with no links, every wallet is its own row (as before)", () => {
    expect(buildLeaderboards(snap).words.map((r) => r.address).sort()).toEqual([A, B, C].sort());
  });
});

describe("UTC month helpers and buildMonthlyLeaderboards", () => {
  it("computes the 1st of the UTC month, stable key, and human label", () => {
    const ms = Date.UTC(2026, 11, 18, 23, 59, 59); // 2026-12-18T23:59:59Z
    expect(utcMonthStartSec(ms)).toBe(Date.UTC(2026, 11, 1, 0, 0, 0) / 1000);
    expect(utcMonthKey(ms)).toBe("2026-12");
    expect(utcMonthLabel(ms)).toBe("December 2026");

    const jan = Date.UTC(2027, 0, 1, 0, 0, 0);
    expect(utcMonthStartSec(jan)).toBe(Date.UTC(2027, 0, 1, 0, 0, 0) / 1000);
    expect(utcMonthKey(jan)).toBe("2027-01");
    expect(utcMonthLabel(jan)).toBe("January 2027");
  });

  it("ranks monthly activity, breaks win ties by $WORD, and sums linked wallets before the top-N cut", () => {
    const W1 = "0x1111111111111111111111111111111111111111";
    const W2 = "0x2222222222222222222222222222222222222222";
    const W3 = "0x3333333333333333333333333333333333333333";
    const links = linkMapFrom([{ address: W2, account: W1 }]);

    const monthly: MonthlyActivity = {
      words: { [W1]: 2, [W2]: 2, [W3]: 3 },
      letters: { [W1]: 5, [W2]: 10, [W3]: 12 },
      raised: { [W1]: 1, [W3]: 4 },
      wins: { [W1]: { count: 1, amount: 100 }, [W2]: { count: 1, amount: 50 }, [W3]: { count: 2, amount: 400 } },
    };

    const boards = buildMonthlyLeaderboards(monthly, 25, links.accountOf);
    expect(boards.words).toEqual([{ address: W1, value: 4, wallets: 2 }, { address: W3, value: 3 }]);
    expect(boards.letters).toEqual([{ address: W1, value: 15, wallets: 2 }, { address: W3, value: 12 }]);
    expect(boards.raised).toEqual([{ address: W3, value: 4 }, { address: W1, value: 1 }]);
    expect(boards.wins).toEqual([
      { address: W3, value: 2, amount: 400 },
      { address: W1, value: 2, amount: 150, wallets: 2 },
    ]);

    expect(buildMonthlyLeaderboards(monthly, 1, links.accountOf).words).toEqual([{ address: W1, value: 4, wallets: 2 }]);
  });
});

describe("meaningful leaderboard tie-breakers", () => {
  const P1 = "0x0000000000000000000000000000000000000001"; // lowest hex — would wrongly win hex tie-break
  const P2 = "0x0000000000000000000000000000000000000002";
  const P3 = "0x0000000000000000000000000000000000000003";
  const P4 = "0x0000000000000000000000000000000000000004";

  it("breaks all-time words ties by UPPERCASE, then total letters, then earliest word card #, then address", () => {
    const snap: WorldSnapshot = {
      words: [
        // All four players own 1 word each:
        { word: "ALPHA", owner: P1, staked: false, raised: 0, number: 50 }, // 0 raised, 5 letters, #50
        { word: "BRAVO", owner: P2, staked: false, raised: 0, number: 12 }, // 0 raised, 5 letters, #12 (beats P1 by earliest #)
        { word: "CHARM", owner: P3, staked: false, raised: 0, number: 99 }, // 0 raised, 15 letters (beats P2 by letters)
        { word: "DELTA", owner: P4, staked: false, raised: 2, number: 100 }, // 2 raised (beats everyone by UPPERCASE)
      ],
      letters: { [P3]: { lower: 10, upper: 0 } },
      wins: {},
      yieldWeight: 0,
      bountyWeights: {},
      weights: {},
    };
    const boards = buildLeaderboards(snap, Infinity);
    expect(boards.words.map((r) => r.address)).toEqual([P4, P3, P2, P1]);
  });

  it("breaks all-time letters, raised, and wins ties by secondary game progression", () => {
    const snap: WorldSnapshot = {
      words: [
        // P2 has 1 word (5 letters, 0 raised); P3 has 2 words (10 letters, 2 raised)
        { word: "CRANE", owner: P2, staked: false, raised: 0, number: 10 },
        { word: "SLATE", owner: P3, staked: false, raised: 1, number: 11 },
        { word: "TRACE", owner: P3, staked: false, raised: 1, number: 12 },
      ],
      letters: {
        // Everyone has 10 total letters:
        // P1: 0 words, 10 loose (0 upper)
        // P2: 1 word (5) + 5 loose (0 upper) = 10 letters, 1 word, 0 raised
        // P3: 2 words (10) + 0 loose = 10 letters, 2 words, 2 raised
        // P4: 0 words, 10 loose (2 upper) = 10 letters, 0 words, 2 raised
        [P1]: { lower: 10, upper: 0 },
        [P2]: { lower: 5, upper: 0 },
        [P4]: { lower: 8, upper: 2 },
      },
      wins: {
        // P1 and P3 tied on 1 win and 500 $WORD, but P3 owns 2 words vs P1's 0
        [P1]: { count: 1, amount: 500 },
        [P3]: { count: 1, amount: 500 },
      },
      yieldWeight: 0,
      bountyWeights: {},
      weights: {},
    };
    const boards = buildLeaderboards(snap, Infinity);
    // letters (all 10): P3 (2 raised, 2 words) > P4 (2 raised, 0 words) > P2 (0 raised, 1 word) > P1 (0 raised, 0 words)
    expect(boards.letters.map((r) => r.address)).toEqual([P3, P4, P2, P1]);
    // raised (P3 & P4 both have 2): P3 (2 words) > P4 (0 words)
    expect(boards.raised.map((r) => r.address)).toEqual([P3, P4]);
    // wins (P1 & P3 tied on count & $WORD): P3 (2 words) > P1 (0 words)
    expect(boards.wins.map((r) => r.address)).toEqual([P3, P1]);
  });

  it("breaks monthly ties by secondary monthly activity instead of wallet hex", () => {
    const monthly: MonthlyActivity = {
      words: { [P1]: 2, [P2]: 2, [P3]: 2 },
      letters: { [P1]: 10, [P2]: 20, [P3]: 10 },
      raised: { [P1]: 0, [P2]: 0, [P3]: 3 },
      wins: {
        [P1]: { count: 1, amount: 100 },
        [P4]: { count: 1, amount: 100 },
      },
    };
    const boards = buildMonthlyLeaderboards(monthly, Infinity);
    // words (all 2): P3 (3 raised) > P2 (0 raised, 20 letters) > P1 (0 raised, 10 letters)
    expect(boards.words.map((r) => r.address)).toEqual([P3, P2, P1]);
    // letters (P1 & P3 tied at 10): P3 (3 raised) > P1 (0 raised)
    expect(boards.letters.map((r) => r.address)).toEqual([P2, P3, P1]);
    // wins (P1 & P4 tied on count & $WORD): P1 (2 monthly words) > P4 (0 monthly words)
    expect(boards.wins.map((r) => r.address)).toEqual([P1, P4]);
  });
});
