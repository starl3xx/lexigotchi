/**
 * lib/economy.ts carries no word list (decisions.md #111): it takes the dictionary's size, its 26
 * letters' slots, and each tier's lowest score from the generated lib/dictionaryStats.ts. These
 * tests hold that file to the dictionary, and hold economy.ts's answers to the ranking of the whole
 * list (lib/ranking.ts), word for word: a tier is in every claim's Merkle leaf.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { WORDS } from "@/lib/dictionary";
import { LETTER_SLOTS, TIERS, TIER_COUNTS, rankWords, rarerFirst, rarityScore, tierCuts, wordScore, wordTier, frozenTierOf, type Tier } from "@/lib/economy";
import { DICTIONARY_SIZE } from "@/lib/dictionaryStats";
import { RANKED_WORDS } from "@/lib/ranking";
import { FROZEN_TIER_TABLES } from "@/lib/tierTables";
import { FROZEN_TIER_WORDS } from "@/lib/tierTables/words";
import { HOUSE_CARDS } from "@/lib/houseCards";
import { STATS_FILE, renderDictionaryStats } from "../scripts/derive-dictionary-stats";

const ranked = rankWords(WORDS);

describe("lib/dictionaryStats.ts", () => {
  it("is what `npm run derive:stats` writes for the dictionary today", () => {
    expect(readFileSync(STATS_FILE, "utf8")).toBe(renderDictionaryStats(WORDS));
  });

  it("names no word", () => {
    const text = readFileSync(STATS_FILE, "utf8");
    const words = new Set(WORDS);
    // Five capitals in a row that are a dictionary word: none (the letters A to Z are single capitals).
    expect((text.match(/\b[A-Z]{5}\b/g) ?? []).filter((w) => words.has(w))).toEqual([]);
  });

  it("gives the dictionary's size and letter slots", () => {
    expect(DICTIONARY_SIZE).toBe(WORDS.length);
    const slots: Record<string, number> = {};
    for (const w of WORDS) for (const ch of w) slots[ch] = (slots[ch] ?? 0) + 1;
    for (const [L, n] of Object.entries(LETTER_SLOTS)) expect(n, L).toBe(slots[L] ?? 0);
  });

  it("no tier's cut falls between two words of one score (else a tier is no function of the score)", () => {
    // If a re-vendor ever fails this, a threshold can't tell the two words apart: the stats file
    // must then carry each cut's (score, word) pair instead, and must still name no held word.
    for (const cut of tierCuts(ranked.length)) {
      expect(ranked[cut - 1].score, `cut at rank ${cut}`).toBeLessThan(ranked[cut].score);
    }
  });
});

describe("economy.ts without the list answers as the list does", () => {
  it("every word's tier is its tier in the ranking of the whole dictionary", () => {
    const wrong = ranked.filter((r) => wordTier(r.word) !== r.tier || wordTier(r.word.toLowerCase()) !== r.tier);
    expect(wrong.map((r) => r.rank)).toEqual([]);
  });

  it("the tier counts are the ranking's", () => {
    const counts = Object.fromEntries(TIERS.map((t) => [t.name, 0])) as Record<Tier, number>;
    for (const r of ranked) counts[r.tier] += 1;
    expect(TIER_COUNTS).toEqual(counts);
    expect(TIER_COUNTS).toEqual({ Common: 2189, Uncommon: 1314, Rare: 626, Legendary: 200, Mythic: 50 });
  });

  it("every word's score is its score in the ranking, to the bit", () => {
    for (const r of RANKED_WORDS) expect(Object.is(wordScore(r.word), r.score) && Object.is(rarityScore(r.word), r.score)).toBe(true);
  });

  it("rarest first is the ranking read backwards, ties included", () => {
    const order = [...WORDS].sort(rarerFirst);
    expect(order).toEqual([...RANKED_WORDS].reverse().map((r) => r.word));
    // ties exist, so the tiebreak is what this checks
    expect(ranked.some((r, i) => i > 0 && r.score === ranked[i - 1].score)).toBe(true);
  });

  it("a house card is Common, as it was when an unknown word was", () => {
    for (const w of HOUSE_CARDS) expect(wordTier(w)).toBe("Common");
  });

  it("every frozen table holds the dictionary's words, so its own counts are the dictionary's", () => {
    // TIER_COUNTS takes a frozen table's counts from the table. A re-vendor after a freeze that adds
    // or removes a word fails here: the counts would then need the live list (lib/ranking.ts).
    for (const [id, table] of Object.entries(FROZEN_TIER_TABLES)) {
      if (!table) continue;
      // The words are the server's record (tierTables/words.ts); the browser has the table without them.
      const words = FROZEN_TIER_WORDS[Number(id) as keyof typeof FROZEN_TIER_WORDS];
      expect(words, `chain ${id} has its words`).toBeDefined();
      const frozen = TIERS.flatMap((t) => words![t.name]);
      expect(new Set(frozen)).toEqual(new Set(WORDS));
      for (const t of TIERS) expect(table.counts[t.name]).toBe(words![t.name].length);
      // The thresholds alone, as the browser has them, give every word its frozen tier.
      const tierOf = frozenTierOf(table);
      for (const t of TIERS) for (const w of words![t.name]) expect(tierOf(w)).toBe(t.name);
    }
    // and every table's words are registered with it
    expect(Object.keys(FROZEN_TIER_WORDS).sort()).toEqual(Object.keys(FROZEN_TIER_TABLES).sort());
  });

  it("economy.ts and what it loads import no word list", () => {
    const root = join(__dirname, "..");
    for (const f of ["src/lib/economy.ts", "src/lib/dictionaryStats.ts", "src/lib/houseCards.ts", "src/lib/tierTables/index.ts"]) {
      const src = readFileSync(join(root, f), "utf8");
      expect(/from\s+["'][^"']*(\/dictionary|\/ranking|guess_words_clean|answerPool|\.words|\/words)["']/.test(src), f).toBe(false);
    }
  });
});
