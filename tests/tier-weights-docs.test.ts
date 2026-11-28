/**
 * The player docs state the earning weights in three places (decisions.md #67): the rarity table,
 * the "takes N times a Common word's share" line, and the Holographic Mythic figure. They are typed
 * by hand in Markdown, so this holds each to `TIER_WEIGHT` and params: a weight change that leaves
 * a page behind fails here.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { TIERS, TIER_COUNTS, TIER_WEIGHT } from "@/lib/economy";
import { DEFAULT_PARAMS } from "@/lib/params";

const page = (name: string) => readFileSync(resolve(__dirname, "../docs-site", name), "utf8");
const NUMBER_WORDS: Record<number, string> = { 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 8: "eight" };

describe("the docs' earning weights follow TIER_WEIGHT", () => {
  it("words.mdx: the rarity table's Weight column", () => {
    const md = page("words.mdx");
    for (const t of TIERS) {
      const row = md.split("\n").find((l) => l.startsWith(`| ${t.name} |`));
      expect(row, `${t.name} row`).toBeDefined();
      const [, words, weight] = row!.split("|").map((c) => c.trim()).filter(Boolean);
      expect(words).toBe(TIER_COUNTS[t.name].toLocaleString("en-US"));
      expect(Number(weight)).toBe(TIER_WEIGHT[t.name]);
    }
  });

  it("earning.mdx: a Mythic word's share against a Common word's", () => {
    const times = TIER_WEIGHT.Mythic / TIER_WEIGHT.Common;
    expect(page("earning.mdx")).toContain(`a Mythic word takes ${NUMBER_WORDS[times]} times a Common word’s share`);
  });

  it("ascension.mdx: a Holographic Mythic word's share against a Common word's", () => {
    const p = DEFAULT_PARAMS.prestige;
    const times = (TIER_WEIGHT.Mythic / TIER_WEIGHT.Common) * p.yieldMultPerLevel ** p.levels;
    expect(page("ascension.mdx")).toContain(`A Holographic Mythic word takes about ${times.toFixed(1)} times a Common word’s share`);
  });
});
