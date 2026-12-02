/**
 * With a frozen table switched on, EVERY consumer follows `wordTier` (decisions.md #106): the
 * dictionary tree's (word, tier) leaves, the claim fee, the keeper's yield and bounty weights, the
 * counts, and the collab layer on top. The table here is doctored so that its answers differ from
 * the derived tiers: CRANE (derived Common) is frozen Mythic, JAZZY (derived Mythic) frozen Common.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/tierTables", async () => {
  const { WORDS } = await vi.importActual<typeof import("@/lib/dictionary")>("@/lib/dictionary");
  const others = WORDS.filter((w) => w !== "CRANE" && w !== "JAZZY");
  const uniform = Object.fromEntries("ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((c) => [c, 1 / 26]));
  const table = {
    version: 1,
    chainId: 8453,
    network: "base",
    frozenAt: "2026-11-28",
    dictionarySize: WORDS.length,
    dictionarySha256: "test",
    letterFrequency: uniform,
    // A word not in the table scores 5 × log10(26) ≈ 7.07 on this scale: Rare.
    thresholds: { Common: 0, Uncommon: 1, Rare: 2, Legendary: 100, Mythic: 200 },
    words: { Common: ["JAZZY"], Uncommon: [], Rare: others, Legendary: [], Mythic: ["CRANE"] },
  };
  return { FROZEN_TIER_TABLES: { 8453: table }, frozenTierTableFor: () => table };
});

const { CLAIM_MULTIPLE_BPS, TIER_COUNTS, TIER_WEIGHT, rankWords, wordTier } = await import("@/lib/economy");
const { WORDS } = await import("@/lib/dictionary");
const { NO_COLLAB, tierFn, tierWith } = await import("@/lib/rarity");
const { treeWithout } = await import("@/lib/onchain/dictionaryTree");
const { claimFeeWord } = await import("@/lib/claimFee");
const { bountyLeaves, yieldWeight } = await import("@/lib/keeper/shares");

describe("a frozen table, switched on", () => {
  it("is what wordTier answers, not the derived tiers", () => {
    const derived = new Map(rankWords(WORDS).map((r) => [r.word, r.tier]));
    expect(derived.get("CRANE")).toBe("Common");
    expect(derived.get("JAZZY")).toBe("Mythic");
    expect(wordTier("CRANE")).toBe("Mythic");
    expect(wordTier("JAZZY")).toBe("Common");
    expect(wordTier("ZZZZZ")).toBe("Rare"); // not in the table: by its thresholds
    expect(TIER_COUNTS.Mythic).toBe(1);
    expect(TIER_COUNTS.Common).toBe(1);
  });

  it("goes into the dictionary tree's leaves", () => {
    const tree = treeWithout([], { format: "tiered" });
    expect(tree.proofFor("CRANE")!.tier).toBe("Mythic");
    expect(tree.proofFor("JAZZY")!.tier).toBe("Common");
  });

  it("sets the claim fee", () => {
    const base = 1000;
    expect(claimFeeWord(base, CLAIM_MULTIPLE_BPS, tierWith("CRANE", NO_COLLAB))).toBe(8000);
    expect(claimFeeWord(base, CLAIM_MULTIPLE_BPS, tierWith("JAZZY", NO_COLLAB))).toBe(1000);
  });

  it("weighs the keeper's yield and bounty", () => {
    const word = (w: string) => ({ word: w, staked: true, upperAll: true, daysUnfed: 0, prestigeLevel: 0 });
    expect(yieldWeight(word("CRANE"), tierFn(NO_COLLAB))).toBe(TIER_WEIGHT.Mythic * yieldWeight(word("JAZZY"), tierFn(NO_COLLAB)));
    const leaves = bountyLeaves([word("CRANE"), word("JAZZY")].map((w, i) => ({ ...w, owner: `0x${String(i + 1).padStart(40, "0")}` }) as never), 1_000_000n, () => true, tierFn(NO_COLLAB));
    expect(leaves).toHaveLength(2);
  });

  it("keeps a collab word Legendary through tierWith, frozen or not", () => {
    const collab = new Set(["JAZZY", "CRANE"]);
    expect(tierWith("JAZZY", collab)).toBe("Legendary"); // frozen Common, raised
    expect(tierWith("CRANE", collab)).toBe("Mythic"); // frozen higher: keeps it
    expect(treeWithout([], { format: "tiered", collab }).proofFor("JAZZY")!.tier).toBe("Legendary");
  });
});
