/**
 * Spell can show only the words for this week's bounty (starl3xx, 2026-11-29: "there should
 * probably be a filter in the 'Spell' tab for matching the weekly bounty, too"), and the Jackpot
 * page's bounty half opens Spell with it on.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { spellList } from "@/components/game/spellList";
import { THEMES } from "@/lib/themes";
import { wordTier } from "@/lib/economy";

const read = (f: string) => readFileSync(f, "utf8");
const base = { query: "", tier: "All" as const, set: null, order: "az" as const };

describe("Spell's bounty filter", () => {
  const spellable = ["ABBEY", "ACORN", "BOOTS", "CRANE", "DIZZY"];
  const doubles = THEMES.find((t) => t.short === "double letters")!;

  it("narrows the list to the theme's words, with the keeper's own test", () => {
    expect(spellList(spellable, { ...base, bounty: doubles.test }, wordTier)).toEqual(["ABBEY", "BOOTS", "DIZZY"]);
    expect(spellList(spellable, { ...base, bounty: null }, wordTier)).toEqual(spellable);
    expect(spellList(spellable, base, wordTier)).toEqual(spellable);
  });

  it("works with the search like every other chip", () => {
    expect(spellList(spellable, { ...base, query: "oo", bounty: doubles.test }, wordTier)).toEqual(["BOOTS"]);
  });

  it("is the screen's: counted before the search, let go by Show all, and switched on by a bounty link", () => {
    const spell = read("src/components/game/screens/ClaimScreen.tsx");
    expect(spell).toContain("spellable.filter(theme.test).length");
    expect(spell).toContain("bounty: activeBounty ? theme.test : null");
    expect(spell).toMatch(/const showAll = \(\) => \{[^}]*setBountyOn\(false\);/);
    expect(spell).toContain('if (section === "bounty") setBountyOn(true);');
    // the "and N more" link opens Spell with the bounty filter on, and tapping a claimable word opens its lookup view
    const bounty = read("src/components/game/screens/BountySection.tsx");
    expect(bounty).not.toMatch(/nav\("claim"\)/);
    expect(bounty).toContain('nav("claim", "bounty")');
    expect(bounty).toContain("openWord(w)");
  });
});
