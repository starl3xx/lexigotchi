/**
 * The mainnet tier freeze (decisions.md #106): Base mainnet's table (`base.v1`, 2026-12-21) is frozen,
 * and Base Sepolia derives its tiers. A frozen table keeps every frozen word's tier through any later
 * re-vendor; a word added later takes its tier from the table's thresholds, scored with the table's
 * own letter frequencies.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { WORDS } from "@/lib/dictionary";
import {
  ACTIVE_TIER_TABLE,
  LETTER_ODDS,
  MYTHIC_COUNT,
  TIERS,
  applyTierTable,
  buildTierTable,
  frozenTierOf,
  frozenTiersOf,
  tierTableDisagreements,
  rankWords,
  rarityScore,
  scoreWith,
  tierFromThresholds,
  type Tier,
  type TierTable,
} from "@/lib/economy";
import { FROZEN_TIER_TABLES, frozenTierTableFor } from "@/lib/tierTables";
import { FROZEN_TIER_WORDS } from "@/lib/tierTables/words";
import { TIER_TABLE_V1 } from "@/lib/tierTables/base.v1";
import { TIER_WORDS_V1 } from "@/lib/tierTables/base.v1.words";
import { renderTierIndex, renderTierTable, renderTierWords, renderTierWordsIndex } from "../scripts/freeze-tiers";

const freeze = (words: readonly string[]): TierTable =>
  buildTierTable(rankWords(words), {
    chainId: 8453,
    network: "base",
    frozenAt: "2026-11-28",
    dictionarySha256: "test",
    letterFrequency: { ...LETTER_ODDS },
  });

/** Words with a rare letter mix, none in the dictionary: they score above every Mythic. */
const RARE_NEW = Array.from({ length: 60 }, (_, i) => `Z${String.fromCharCode(65 + (i % 26))}QJ${String.fromCharCode(88 + Math.floor(i / 26))}`);
const ORDER = TIERS.map((t) => t.name);

describe("a frozen tier table", () => {
  const table = freeze(WORDS);
  const tierOf = frozenTierOf(table);

  it("holds every word once, by tier, with each tier's lowest score as its threshold", () => {
    const all = ORDER.flatMap((t) => table.words[t]);
    expect(all).toHaveLength(WORDS.length);
    expect(new Set(all).size).toBe(WORDS.length);
    for (const t of ORDER) {
      expect(table.thresholds[t]).toBe(Math.min(...table.words[t].map((w) => rarityScore(w))));
    }
    for (let i = 1; i < ORDER.length; i++) expect(table.thresholds[ORDER[i]]).toBeGreaterThanOrEqual(table.thresholds[ORDER[i - 1]]);
    expect(table.dictionarySize).toBe(WORDS.length);
    expect(table.letterFrequency).toEqual({ ...LETTER_ODDS });
  });

  it("gives every frozen word its own tier", () => {
    for (const r of rankWords(WORDS)) expect(tierOf(r.word)).toBe(r.tier);
  });

  it("never moves a frozen word when words are added, though the derived tiers would", () => {
    const grown = [...WORDS, ...RARE_NEW];
    const derived = new Map(rankWords(grown).map((r) => [r.word, r.tier]));
    // Without the freeze, 60 rarer newcomers push 60 of today's Mythics down a tier…
    expect(WORDS.filter((w) => derived.get(w) !== tierOf(w)).length).toBeGreaterThan(0);
    // …with it, not one frozen word moves.
    const applied = applyTierTable(rankWords(grown), table);
    for (const r of applied) if (WORDS.includes(r.word)) expect(r.tier).toBe(tierOf(r.word));
  });

  it("gives a new word the tier its score earns against the thresholds, on the frozen scale", () => {
    for (const w of [...RARE_NEW, "EEEEE", "SEARS", "AAAAZ", "VOXXY"]) {
      if (WORDS.includes(w)) continue;
      const score = scoreWith(w, table.letterFrequency);
      const tier = tierOf(w);
      expect(tier).toBe(tierFromThresholds(score, table.thresholds));
      // Every tier above Common starts at its threshold; Common takes everything below Uncommon's.
      if (tier !== "Common") expect(score).toBeGreaterThanOrEqual(table.thresholds[tier]);
      const above = ORDER[ORDER.indexOf(tier) + 1] as Tier | undefined;
      if (above) expect(score).toBeLessThan(table.thresholds[above]);
    }
    expect(tierOf("EEEEE")).toBe("Common");
    expect(tierOf(RARE_NEW[0])).toBe("Mythic");
  });

  it("keeps a post-freeze word's tier across a second re-vendor (its score uses the table's letter odds)", () => {
    const later = "ZAQJX";
    const first = tierOf(later);
    // A second re-vendor changes the live letter odds; the frozen lookup never reads them.
    const secondOdds = { ...LETTER_ODDS, Z: LETTER_ODDS.Z * 3, Q: LETTER_ODDS.Q * 3 };
    expect(scoreWith(later, secondOdds)).not.toBe(scoreWith(later, table.letterFrequency));
    expect(frozenTierOf(table)(later)).toBe(first);
  });

  it("lets the top counts drift above 50 and 200 as rarer words arrive (expected)", () => {
    const applied = applyTierTable(rankWords([...WORDS, ...RARE_NEW]), table);
    expect(applied.filter((r) => r.tier === "Mythic").length).toBe(MYTHIC_COUNT + RARE_NEW.length);
  });

  it("is written as two files the script never overwrites, registered by the two indexes it rewrites", () => {
    // The table without its words, which the browser loads (decisions.md #111)…
    const file = renderTierTable(table);
    expect(file).toContain("export const TIER_TABLE_V1: FrozenTiers = ");
    expect(file).toContain(JSON.stringify(frozenTiersOf(table), null, 2));
    expect(file).toContain("NEVER EDIT");
    expect(frozenTiersOf(table)).not.toHaveProperty("words");
    expect(WORDS.filter((w) => file.includes(`"${w}"`))).toEqual([]);
    expect(renderTierIndex(["base.v1.ts"])).toContain(`import { TIER_TABLE_V1 as baseV1 } from "./base.v1";`);
    expect(renderTierIndex(["base.v1.ts"])).toContain("  8453: baseV1,");
    expect(renderTierIndex(["base.v1.ts"])).not.toMatch(/from "[^"]*words"/);
    // …and its words, the server's record.
    const words = renderTierWords(table);
    expect(words).toContain(JSON.stringify(table.words, null, 2));
    expect(words).toContain("SERVER ONLY");
    expect(renderTierWordsIndex(["base.v1.ts"])).toContain(`import { TIER_WORDS_V1 as baseV1 } from "./base.v1.words";`);
    expect(renderTierWordsIndex(["base.v1.ts"])).toContain("  8453: baseV1,");
  });

  it("gives every word the same tier from the thresholds alone, as the browser has them", () => {
    expect(tierTableDisagreements(table)).toBe(0);
    const browser = frozenTierOf(frozenTiersOf(table));
    for (const r of rankWords(WORDS)) expect(browser(r.word)).toBe(r.tier);
    for (const t of ORDER) expect(table.counts[t]).toBe(table.words[t].length);
  });

  it("finds a table whose words disagree with its thresholds (the freeze refuses it)", () => {
    // A cut between two words of one score: move the lowest-scoring Uncommon word down to Common.
    const lowest = [...table.words.Uncommon].sort((a, b) => scoreWith(a, table.letterFrequency) - scoreWith(b, table.letterFrequency))[0];
    const doctored: TierTable = {
      ...table,
      words: { ...table.words, Common: [...table.words.Common, lowest], Uncommon: table.words.Uncommon.filter((w) => w !== lowest) },
    };
    expect(tierTableDisagreements(doctored)).toBe(1);
  });
});

describe("Base mainnet is frozen, and only Base mainnet", () => {
  it("registers mainnet's table, so a mainnet build answers from it and Sepolia derives", () => {
    expect(Object.keys(FROZEN_TIER_TABLES)).toEqual(["8453"]);
    expect(Object.keys(FROZEN_TIER_WORDS)).toEqual(["8453"]);
    expect(frozenTierTableFor(undefined)).toBe(TIER_TABLE_V1);
    expect(frozenTierTableFor("8453")).toBe(TIER_TABLE_V1);
    expect(frozenTierTableFor("84532")).toBeUndefined();
    expect(ACTIVE_TIER_TABLE).toBe(frozenTierTableFor(process.env.NEXT_PUBLIC_CHAIN_ID));
    // The committed indexes are exactly what the script writes for this one table.
    expect(readFileSync("src/lib/tierTables/index.ts", "utf8")).toBe(renderTierIndex(["base.v1.ts"]));
    expect(readFileSync("src/lib/tierTables/words.ts", "utf8")).toBe(renderTierWordsIndex(["base.v1.ts"]));
  });

  it("holds the 4,382-word dictionary of decisions.md #136, with the fixed top tiers", () => {
    expect(TIER_TABLE_V1).toMatchObject({ version: 1, chainId: 8453, network: "base", frozenAt: "2026-12-21", dictionarySize: 4382 });
    expect(TIER_TABLE_V1.counts).toEqual({ Common: 2191, Uncommon: 1314, Rare: 627, Legendary: 200, Mythic: MYTHIC_COUNT });
    // The words file is the same table: each tier's words, once each, summing to the dictionary.
    const all = TIERS.flatMap((t) => TIER_WORDS_V1[t.name]);
    for (const t of TIERS) expect(TIER_WORDS_V1[t.name].length).toBe(TIER_TABLE_V1.counts[t.name]);
    expect(new Set(all).size).toBe(4382);
    // The browser has the thresholds only: they give every frozen word its frozen tier.
    expect(tierTableDisagreements({ ...TIER_TABLE_V1, words: TIER_WORDS_V1 })).toBe(0);
  });
});
