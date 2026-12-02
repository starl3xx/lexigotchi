/**
 * The Dictionary can show only the words for this week's bounty (starl3xx, 2026-11-30: "There
 * should be an ability to search for words that meet the weekly bounty"), as Spell can: one chip,
 * under every other filter, with the keeper's own theme test. The Jackpot page's bounty half links
 * to it with the chip on.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WORDS } from "@/lib/dictionary";
import { wordTier } from "@/lib/economy";
import { listDictionary, type DictQuery, type EntryStatus } from "@/lib/dictionaryList";
import { bagTotals, distanceOf, type LetterBag } from "@/lib/wordNeed";
import { THEMES, themePill } from "@/lib/themes";

const read = (f: string) => readFileSync(f, "utf8");
const bag = (lower: string): LetterBag => {
  const l = new Array(26).fill(0);
  for (const c of lower) l[c.charCodeAt(0) - 65]++;
  return { lower: l, upper: new Array(26).fill(0) };
};
// the practice game's seed bag, and nobody owns anything
const DIST = WORDS.map((w) => distanceOf(w, bagTotals(bag("AABCDEEGINOLRSTTU")), null));
const open = (): EntryStatus => "open";
const q = (over: Partial<DictQuery> = {}): DictQuery => ({ query: "", tier: "All", filter: "all", sort: "az", ...over });
const doubles = THEMES.find((t) => t.short === "double letters")!;
const ing = THEMES.find((t) => t.short === "-ING")!;

describe("the Dictionary's bounty filter", () => {
  it("keeps exactly the words that fit the theme", () => {
    for (const theme of THEMES) {
      expect(listDictionary(q({ bounty: theme.test }), open, DIST, wordTier, WORDS).words, theme.short).toEqual(WORDS.filter(theme.test));
    }
  });

  it("changes nothing when it is off", () => {
    expect(listDictionary(q({ bounty: null }), open, DIST, wordTier, WORDS).words).toEqual(listDictionary(q(), open, DIST, wordTier, WORDS).words);
  });

  it("works under every other filter, and the quick filters count under it", () => {
    const all = listDictionary(q(), open, DIST, wordTier, WORDS);
    const on = listDictionary(q({ bounty: ing.test }), open, DIST, wordTier, WORDS);
    // "Can spell" with the bounty on: the words both rules keep, and its count says so
    const can = listDictionary(q({ filter: "can", bounty: ing.test }), open, DIST, wordTier, WORDS);
    expect(can.words).toEqual(listDictionary(q({ filter: "can" }), open, DIST, wordTier, WORDS).words.filter(ing.test));
    expect(can.words.length).toBe(on.counts.can);
    expect(on.counts.can).toBeLessThan(all.counts.can);
    expect(on.counts.one).toBe(listDictionary(q({ filter: "one" }), open, DIST, wordTier, WORDS).words.filter(ing.test).length);
    // the search and the rarity too
    expect(listDictionary(q({ query: "zz", bounty: doubles.test }), open, DIST, wordTier, WORDS).words).toEqual(WORDS.filter((w) => w.includes("ZZ")));
  });

  it("is the screen's: one chip with its own count, let go by the Market's link, and switched on by the bounty's", () => {
    const dict = read("src/components/game/screens/DictionaryScreen.tsx");
    expect(dict).toContain("const theme = THEMES[g.state.bountyTheme];");
    expect(dict).toContain("set: pick, bounty, wished }");
    expect(dict).toContain('if (g.state.section === "bounty") setBountyOn(true);');
    // the Market's "and 45 more words" promises a number of cards: the bounty can't be left on under it
    expect(dict).toMatch(/setFilter\("letter"\);[\s\S]*?setSetId\(null\);\s*setBountyOn\(false\);/);
    expect(dict).toContain('data-section="bounty"');
    expect(dict).toContain("<ChipCount n={bountyCount} active={bountyOn} />");
    // the bounty's theme card links here
    expect(read("src/components/game/screens/BountySection.tsx")).toContain('g.nav("dictionary", "bounty")');
  });
});

describe("the bounty's pill", () => {
  // starl3xx, 2026-11-30: "The bounty should also be capitalized in the pill... Bookends instead of bookends"
  it("names the theme with a capital, and leaves the theme's own short name for sentences", () => {
    expect(themePill("bookends")).toBe("Bookends");
    expect(themePill("double letters")).toBe("Double letters");
    expect(themePill("-ING")).toBe("-ING");
    expect(themePill("3+ vowels")).toBe("3+ vowels");
    for (const t of THEMES) expect(themePill(t.short)[0], t.short).toBe(themePill(t.short)[0].toUpperCase());
    expect(read("src/components/game/screens/DictionaryScreen.tsx")).toContain("{themePill(theme.short)}");
    expect(read("src/components/game/screens/ClaimScreen.tsx")).toContain("Bounty: {themePill(theme.short)}");
  });
});
