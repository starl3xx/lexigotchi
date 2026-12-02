import { describe, it, expect } from "vitest";
import { yieldLeaves, bountyLeaves, leavesTotal, type KeeperWord } from "@/lib/keeper/shares";
import { buildEpochFile, verifyEntry } from "@/lib/keeper/tree";
import { DEFAULT_PARAMS } from "@/lib/params";
import { TIERS, TIER_WEIGHT, wordTier } from "@/lib/economy";
import { wordsByTier } from "@/lib/ranking";

const A = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" as const;
const B = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" as const;

// secondsUnfed defaults to whatever daysUnfed says, so a fixture can set either one and the two
// stay consistent — the same invariant scanAllWords maintains by deriving days from seconds.
const mk = (over: Partial<KeeperWord>): KeeperWord => {
  const base = {
    tokenId: 1n,
    word: "ABOUT",
    owner: A,
    staked: true,
    daysUnfed: 0,
    prestigeLevel: 0,
    upperAll: true,
    ...over,
  };
  return { ...base, secondsUnfed: over.secondsUnfed ?? base.daysUnfed * 86_400 };
};

const POT = 10n ** 18n; // 1 $WORD

describe("yieldLeaves — the daily UPPERCASE yield split", () => {
  it("pays only staked, fully-UPPERCASE words", () => {
    const leaves = yieldLeaves(
      [
        mk({ tokenId: 1n }),
        mk({ tokenId: 2n, staked: false }),
        mk({ tokenId: 3n, upperAll: false }),
      ],
      POT,
      wordTier,
    );
    expect(leaves.map((l) => l.tokenId)).toEqual([1n]);
    expect(leaves[0].amount).toBe(POT); // the only eligible word takes the whole pot
  });

  it("halves peckish words and drops hungry ones — the care loop's teeth", () => {
    const p = DEFAULT_PARAMS;
    const leaves = yieldLeaves(
      [
        mk({ tokenId: 1n, daysUnfed: 0 }),
        mk({ tokenId: 2n, daysUnfed: p.care.peckishAfterDays, owner: B }),
        mk({ tokenId: 3n, daysUnfed: p.care.hungryAfterDays }),
      ],
      POT,
      wordTier,
    );
    expect(leaves).toHaveLength(2); // hungry word gone
    const fed = leaves.find((l) => l.tokenId === 1n)!;
    const peckish = leaves.find((l) => l.tokenId === 2n)!;
    // Same word, same tier — the fed one earns exactly double the peckish one.
    expect(fed.amount).toBe(peckish.amount * 2n);
  });

  it("weights by tier exactly as the sim does", () => {
    // Two words of different tiers, both fed: split ∝ TIER_WEIGHT.
    const wA = "ABOUT"; // whatever tiers these are, the ratio must match TIER_WEIGHT
    const wB = "JAZZY";
    const leaves = yieldLeaves(
      [mk({ tokenId: 1n, word: wA }), mk({ tokenId: 2n, word: wB, owner: B })],
      10n ** 24n, // big pot so integer rounding noise vanishes
      wordTier,
    );
    const ratio = Number(leaves.find((l) => l.tokenId === 2n)!.amount) / Number(leaves.find((l) => l.tokenId === 1n)!.amount);
    const expected = TIER_WEIGHT[wordTier(wB)] / TIER_WEIGHT[wordTier(wA)];
    expect(ratio).toBeCloseTo(expected, 3);
  });

  it("prestige multiplies the slice, never the pot", () => {
    const leaves = yieldLeaves(
      [mk({ tokenId: 1n }), mk({ tokenId: 2n, prestigeLevel: 1, owner: B })],
      10n ** 24n,
      wordTier,
    );
    const ratio = Number(leaves.find((l) => l.tokenId === 2n)!.amount) / Number(leaves.find((l) => l.tokenId === 1n)!.amount);
    expect(ratio).toBeCloseTo(DEFAULT_PARAMS.prestige.yieldMultPerLevel, 3);
    expect(leavesTotal(leaves) <= 10n ** 24n).toBe(true);
  });

  it("NEVER exceeds the pot — overpayment bricks the epoch's last claims on-chain", () => {
    const words = Array.from({ length: 37 }, (_, i) =>
      mk({ tokenId: BigInt(i + 1), daysUnfed: i % 2, prestigeLevel: i % 3, owner: i % 2 ? A : B }),
    );
    const total = leavesTotal(yieldLeaves(words, POT, wordTier));
    expect(total <= POT).toBe(true);
    // dust only: strictly less than one wei per leaf
    expect(POT - total < 37n).toBe(true);
  });

  it("is deterministic and tokenId-ordered — the published tree must be reproducible", () => {
    const words = [mk({ tokenId: 5n }), mk({ tokenId: 2n, owner: B }), mk({ tokenId: 9n })];
    const a = yieldLeaves(words, POT, wordTier);
    const b = yieldLeaves([...words].reverse(), POT, wordTier);
    expect(a).toEqual(b);
    expect(a.map((l) => l.tokenId)).toEqual([2n, 5n, 9n]);
  });
});

describe("bountyLeaves — the theme bounty split", () => {
  const isRare = (w: string) => /[QZXJ]/.test(w);

  it("pays staked matching words regardless of case — the casual-reach virtue", () => {
    const leaves = bountyLeaves(
      [
        mk({ tokenId: 1n, word: "JAZZY", upperAll: false }), // lowercase still counts
        mk({ tokenId: 2n, word: "ABOUT" }), // no rare letter → out
        mk({ tokenId: 3n, word: "QUERY", staked: false }), // unstaked → out
      ],
      POT,
      isRare,
      wordTier,
    );
    expect(leaves.map((l) => l.tokenId)).toEqual([1n]);
  });

  it("respects requiresNotHungry from params", () => {
    const p = DEFAULT_PARAMS;
    const hungry = mk({ tokenId: 1n, word: "JAZZY", daysUnfed: p.care.hungryAfterDays });
    const leaves = bountyLeaves([hungry], POT, isRare, wordTier, p);
    expect(leaves.length).toBe(p.bounty.requiresNotHungry ? 0 : 1);
  });
});

describe("fractional tier weights (1, 1.25, 1.75, 2.5, 4: decisions.md #67)", () => {
  // One word of each tier, rarest last, each its own token and owner slot.
  const oneOfEach = TIERS.map((t, i) => mk({ tokenId: BigInt(i + 1), word: wordsByTier(t.name)[0], owner: i % 2 ? A : B }));
  const SCALE = 1_000_000;

  it("every weight scales to an exact integer, so the bigint split has no float in it", () => {
    for (const t of TIERS) {
      expect(Number.isInteger(TIER_WEIGHT[t.name] * SCALE)).toBe(true);
      expect(Math.round(TIER_WEIGHT[t.name] * SCALE)).toBe(TIER_WEIGHT[t.name] * SCALE); // 1.25 → 1,250,000
    }
  });

  it("yield and bounty shares sum EXACTLY to a pot the weights divide, each its tier's exact part", () => {
    // Σ weights = 10.5, so a pot of 10.5 $WORD pays each tier its weight in whole $WORD to the wei.
    const pot = 10_500_000n * 10n ** 12n;
    const expected = TIERS.map((t) => BigInt(TIER_WEIGHT[t.name] * SCALE) * 10n ** 12n);
    const y = yieldLeaves(oneOfEach, pot, wordTier);
    const b = bountyLeaves(oneOfEach, pot, () => true, wordTier);
    for (const leaves of [y, b]) {
      expect(leaves.map((l) => l.amount)).toEqual(expected);
      expect(leavesTotal(leaves)).toBe(pot);
    }
    expect(y[1].amount * 4n).toBe(y[0].amount * 5n); // Uncommon is exactly 1.25 Commons
    expect(y[4].amount).toBe(y[0].amount * 4n); // Mythic is exactly 4 Commons
  });

  it("any other pot: never over, short by fewer wei than there are leaves, and every wei the epoch pulls is paid", () => {
    // Mixed tiers, prestige, and sleepy words, over a pot nothing divides.
    const words = Array.from({ length: 41 }, (_, i) =>
      mk({
        tokenId: BigInt(1000 - i), // reverse order: the split must sort by tokenId itself
        word: wordsByTier(TIERS[i % 5].name)[i],
        owner: i % 2 ? A : B,
        daysUnfed: i % 3 === 0 ? DEFAULT_PARAMS.care.peckishAfterDays : 0,
        prestigeLevel: i % 6,
      }),
    );
    const pot = 10n ** 18n + 7n;
    const tilted = { ...DEFAULT_PARAMS, bounty: { ...DEFAULT_PARAMS.bounty, rarityWeight: 0.5 } };
    for (const leaves of [
      yieldLeaves(words, pot, wordTier),
      bountyLeaves(words, pot, () => true, wordTier),
      bountyLeaves(words, pot, () => true, wordTier, tilted),
    ]) {
      const total = leavesTotal(leaves);
      expect(total <= pot).toBe(true);
      expect(pot - total < BigInt(leaves.length)).toBe(true);
      // The keeper opens the epoch for the leaves' own total (jobs.ts `leavesTotal`), never the pot:
      // what an epoch pulls from the pool, it pays out in full. The remainder stays in the pool.
      expect(BigInt(buildEpochFile(leaves).total)).toBe(total);
      // Order-stable: tokenId order whatever order the words came in.
      expect(leaves.map((l) => l.tokenId)).toEqual([...leaves.map((l) => l.tokenId)].sort((x, y) => (x < y ? -1 : 1)));
    }
    expect(yieldLeaves([...words].reverse(), pot, wordTier)).toEqual(yieldLeaves(words, pot, wordTier));
  });
});

describe("buildEpochFile — the tree the contract will verify", () => {
  it("round-trips every proof against its own root", () => {
    const leaves = yieldLeaves(
      Array.from({ length: 9 }, (_, i) => mk({ tokenId: BigInt(i + 1), owner: i % 2 ? A : B })),
      POT,
      wordTier,
    );
    const epoch = buildEpochFile(leaves);
    expect(epoch.entries).toHaveLength(9);
    expect(BigInt(epoch.total)).toBe(leavesTotal(leaves));
    for (const e of epoch.entries) expect(verifyEntry(epoch.root, e)).toBe(true);
    // and a tampered amount must fail
    const forged = { ...epoch.entries[0], amount: (BigInt(epoch.entries[0].amount) + 1n).toString() };
    expect(verifyEntry(epoch.root, forged)).toBe(false);
  });
});
