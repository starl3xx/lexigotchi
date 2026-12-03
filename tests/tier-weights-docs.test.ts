/**
 * The player docs state the earning weights in three places (decisions.md #67): the rarity table,
 * the "takes N times a Common word's share" line, and the Holographic Mythic figure. They are typed
 * by hand in Markdown, so this holds each to `TIER_WEIGHT` and params: a weight change that leaves
 * a page behind fails here.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CLAIM_MULTIPLE, TIERS, TIER_COUNTS, TIER_WEIGHT } from "@/lib/economy";
import { DEFAULT_PARAMS, claimFeeUsd } from "@/lib/params";

const page = (name: string) => readFileSync(resolve(__dirname, "../docs-site", name), "utf8");
const NUMBER_WORDS: Record<number, string> = { 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 8: "eight" };

/** A page's section: its heading's line to the next heading of the same or a higher level. */
function section(md: string, heading: string): string[] {
  const lines = md.split("\n");
  const start = lines.findIndex((l) => l.trim() === heading);
  expect(start, heading).toBeGreaterThanOrEqual(0);
  const level = heading.indexOf(" ");
  const end = lines.findIndex((l, i) => i > start && /^#+ /.test(l) && l.indexOf(" ") <= level);
  return lines.slice(start, end < 0 ? undefined : end);
}
const cells = (row: string) => row.split("|").map((c) => c.trim()).filter(Boolean);

describe("the docs' earning weights follow TIER_WEIGHT", () => {
  it("words.mdx: the rarity table's Weight column", () => {
    const rarity = section(page("words.mdx"), "## Rarity");
    for (const t of TIERS) {
      const row = rarity.find((l) => l.startsWith(`| ${t.name} |`));
      expect(row, `${t.name} row`).toBeDefined();
      const [, words, weight] = cells(row!);
      expect(words).toBe(TIER_COUNTS[t.name].toLocaleString("en-US"));
      expect(Number(weight)).toBe(TIER_WEIGHT[t.name]);
    }
  });

  it("words.mdx: the claim table keeps the fee ladder and the earning weights apart (decisions.md #60, #67)", () => {
    const claim = section(page("words.mdx"), "### What a claim costs");
    for (const t of TIERS) {
      const row = claim.find((l) => l.startsWith(`| ${t.name} |`));
      expect(row, `${t.name} row`).toBeDefined();
      const [, fee, share] = cells(row!);
      expect(fee).toBe(`\\$${claimFeeUsd(t.name).toFixed(2)} (${CLAIM_MULTIPLE[t.name]}×)`);
      expect(share).toBe(`${TIER_WEIGHT[t.name]}×`);
    }
  });

  it("a collab word's claim fee is the Legendary one, or Mythic's (decisions.md #53, #60)", () => {
    const fee = (t: "Legendary" | "Mythic") => `\\$${claimFeeUsd(t).toFixed(2)}`;
    const sets = page("sets.mdx");
    expect(sets).toContain(`the Legendary claim fee, ${fee("Legendary")}.`);
    expect(sets).toContain(`its claim fee stays Mythic’s, ${fee("Mythic")}.`);
    expect(section(page("words.mdx"), "### What a claim costs").join("\n")).toContain(
      `counts as Legendary, so it costs ${fee("Legendary")} (or ${fee("Mythic")} if it was already Mythic)`,
    );
    expect(page("faq.mdx")).toContain(`claiming one costs the Legendary claim fee, ${fee("Legendary")}.`);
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
