/**
 * The launch's held-back words, as counts (lib/launchCounts; decisions.md #97), and every place the
 * docs and the landing page quote them. Counts only: no held word is named anywhere here.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { WORD_COUNT } from "@/lib/dictionary";
import { TIERS, TIER_COUNTS } from "@/lib/economy";
import { LAUNCH_CLAIMABLE, LAUNCH_CLAIMABLE_BY_TIER, LAUNCH_HELD, LAUNCH_HELD_BY_TIER, LAUNCH_SETS } from "@/lib/launchCounts";
import { CLAIMABLE, HELD, HOW_IT_WORKS, TOP_TIER } from "@/lib/howItWorks";

const docs = resolve(__dirname, "../docs-site");
const page = (name: string) => readFileSync(resolve(docs, name), "utf8");
const n = (x: number) => x.toLocaleString("en-US");

describe("the launch counts", () => {
  it("add up: themed sets and reserves, and the same total by tier", () => {
    expect(LAUNCH_HELD).toBe(LAUNCH_SETS.themedWords + LAUNCH_SETS.reserveWords);
    expect(Object.values(LAUNCH_HELD_BY_TIER).reduce((a, b) => a + b, 0)).toBe(LAUNCH_HELD);
    expect(LAUNCH_CLAIMABLE).toBe(WORD_COUNT - LAUNCH_HELD);
    for (const t of TIERS) expect(LAUNCH_CLAIMABLE_BY_TIER[t.name]).toBe(TIER_COUNTS[t.name] - LAUNCH_HELD_BY_TIER[t.name]);
    expect(Object.values(LAUNCH_CLAIMABLE_BY_TIER).reduce((a, b) => a + b, 0)).toBe(LAUNCH_CLAIMABLE);
  });
  it("hold no tier below zero (a held word keeps its tier in the full dictionary)", () => {
    for (const t of TIERS) expect(LAUNCH_CLAIMABLE_BY_TIER[t.name]).toBeGreaterThanOrEqual(0);
  });
});

describe("the docs quote them as they are", () => {
  it("words.mdx: the rarity table's 'Claimable at launch' column", () => {
    // The rarity section's table: the page has a claim-fee table by tier above it, too.
    const md = page("words.mdx").split("## Rarity")[1];
    for (const t of TIERS) {
      const row = md.split("\n").find((l) => l.startsWith(`| ${t.name} |`));
      const cells = row!.split("|").map((c) => c.trim()).filter(Boolean);
      expect(cells[3]).toBe(n(LAUNCH_CLAIMABLE_BY_TIER[t.name]));
    }
  });
  it("every page that says how many words launch, or how many are held back, says the counts'", () => {
    const pages = readdirSync(docs).filter((f) => f.endsWith(".mdx"));
    const claimable = /([\d,]+) claimable words/g;
    const held = /([\d,]+) held back for themed sets/g;
    let quoted = 0;
    for (const f of pages) {
      const md = page(f);
      for (const m of md.matchAll(claimable)) (quoted++, expect(m[1], f).toBe(n(LAUNCH_CLAIMABLE)));
      for (const m of md.matchAll(held)) (quoted++, expect(m[1], f).toBe(n(LAUNCH_HELD)));
    }
    expect(quoted).toBeGreaterThanOrEqual(6);
  });
  it("no player page quotes the old dictionary size", () => {
    for (const f of readdirSync(docs).filter((x) => x.endsWith(".mdx"))) expect(page(f), f).not.toMatch(/4,584|4,438/);
  });
  it("the landing page's copy reads the same counts", () => {
    expect(CLAIMABLE).toBe(n(LAUNCH_CLAIMABLE));
    expect(HELD).toBe(n(LAUNCH_HELD));
    expect(HOW_IT_WORKS.find((s) => s.id === "spell")?.body).toContain(`Lexigotchi launches with ${CLAIMABLE} claimable words`);
  });
  it("the landing page's top-tier figure is its words at launch, never the dictionary's (decisions.md #111)", () => {
    expect(TOP_TIER.atLaunch).toBe(LAUNCH_CLAIMABLE_BY_TIER[TOP_TIER.name]);
    expect(TOP_TIER.atLaunch).toBeLessThan(TIER_COUNTS[TOP_TIER.name]);
    const landing = readFileSync(resolve(__dirname, "../src/components/landing/LandingPage.tsx"), "utf8");
    expect(landing).toContain("{TOP_TIER.atLaunch}");
    expect(landing).toContain("{TOP_TIER.name} words at launch");
  });
});
