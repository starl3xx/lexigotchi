/**
 * The wishlist's rules (lib/wishlist; decisions.md #92; starl3xx, 2026-11-30: "adding NIGHT to my
 * wishlist would help the game promote that word first if it became available to spell (instead of
 * other random words)"), and every order that names "the word" for the player putting a wished
 * word first: the shared order, the Market's letter lists and picks, Today's next steps, Spell's
 * "Rarest first", and the Dictionary's "Closest first" and its Wishlist filter.
 */
import { describe, expect, it } from "vitest";
import { WORDS } from "@/lib/dictionary";
import { wordTier } from "@/lib/economy";
import { WISH_LIMIT, applyWishOps, wishToggle, wishedFirst } from "@/lib/wishlist";
import { oneLetterShort, pickDeals, rarestFirst, rarestFirstBy } from "@/lib/market/deals";
import { listDictionary, type DictQuery, type EntryStatus } from "@/lib/dictionaryList";
import { bagTotals, distanceOf, type LetterBag } from "@/lib/wordNeed";
import { nextSteps } from "@/components/game/todaySteps";
import { spellList } from "@/components/game/spellList";
import { rollSuccessProbability } from "@/lib/params";
import type { LetterAsk, LetterBook } from "@/lib/market/types";
import type { CostPrices } from "@/lib/wordCost";

const bag = (lower: string, upper = ""): LetterBag => {
  const l = new Array(26).fill(0);
  const u = new Array(26).fill(0);
  for (const c of lower.toUpperCase()) l[c.charCodeAt(0) - 65]++;
  for (const c of upper.toUpperCase()) u[c.charCodeAt(0) - 65]++;
  return { lower: l, upper: u };
};

describe("the list itself", () => {
  it("holds at most twelve words, newest first, each once", () => {
    expect(WISH_LIMIT).toBe(12);
    expect(applyWishOps([], [{ word: "night", on: true }, { word: "CRANE", on: true }])).toEqual(["CRANE", "NIGHT"]);
    expect(applyWishOps(["CRANE", "NIGHT"], [{ word: "NIGHT", on: true }])).toEqual(["NIGHT", "CRANE"]);
    expect(applyWishOps(["CRANE", "NIGHT"], [{ word: "crane", on: false }])).toEqual(["NIGHT"]);
    const full = WORDS.slice(0, WISH_LIMIT);
    expect(applyWishOps(full, [{ word: "NIGHT", on: true }])).toEqual(full);
  });

  it("a tap adds, takes off, or does nothing on a full list", () => {
    expect(wishToggle([], "night")).toBe("add");
    expect(wishToggle(["NIGHT"], "night")).toBe("remove");
    expect(wishToggle(WORDS.slice(0, WISH_LIMIT), "NIGHT")).toBe("full");
    expect(wishToggle(WORDS.slice(0, WISH_LIMIT), WORDS[0])).toBe("remove");
  });

  it("puts wished words first and leaves the order alone without any", () => {
    const words = ["ABODE", "NIGHT", "JAZZY", "CRANE"];
    expect(words.slice().sort(wishedFirst(new Set(["NIGHT", "CRANE"]), rarestFirst))).toEqual(
      ["NIGHT", "CRANE"].sort(rarestFirst).concat(["ABODE", "JAZZY"].sort(rarestFirst)),
    );
    expect(wishedFirst(null, rarestFirst)).toBe(rarestFirst);
    expect(wishedFirst(new Set(), rarestFirst)).toBe(rarestFirst);
  });
});

describe("the shared order (lib/market/deals rarestFirstBy)", () => {
  it("names a wished word before a rarer one", () => {
    const rare = "JAZZY";
    expect(["NIGHT", rare].sort(rarestFirstBy(wordTier))[0]).toBe(rare);
    expect(["NIGHT", rare].sort(rarestFirstBy(wordTier, new Set(["NIGHT"])))[0]).toBe("NIGHT");
    // with no wishes it is the order it always was
    expect(rarestFirstBy(wordTier)).toBe(rarestFirst);
  });
});

describe("the Market", () => {
  // NIGHT, missing only its G: the G finishes it, as it finishes THING, which ranks first unwished.
  // Both are Rare and anagrams, so only a rounding difference in their scores orders them, and it
  // flipped when PAXOS joined (decisions.md #136; THING led before the 4,379-word dictionary too).
  const here = bag("NIHT");
  const unclaimed = WORDS.filter((w) => w !== "NIGHT").concat("NIGHT");
  it("a wished word leads its letter's list", () => {
    const g = "G".charCodeAt(0) - 65;
    const plain = oneLetterShort(here, here, unclaimed).get(g)!;
    expect(plain).toContain("NIGHT");
    expect(plain[0]).not.toBe("NIGHT");
    expect(oneLetterShort(here, here, unclaimed, wordTier, new Set(["NIGHT"])).get(g)![0]).toBe("NIGHT");
  });

  it("and its letter leads the picks, ahead of a rarer word's letter", () => {
    const prices: CostPrices = { pack: 5_000_000, roll: 1_000_000, claim: () => 2_000_000, prestigeSnack: 100_000, prestigeFee: () => 3_000_000 };
    const ask = (letterId: number, unitPrice: number): LetterAsk => ({ orderHash: `h${letterId}`, maker: "0xseller", letterId, unitPrice, available: 1, listedAt: "2026-11-30T00:00:00.000Z" });
    const book: Record<number, LetterBook> = { 6: { asks: [ask(6, 9_000_000)] } as LetterBook, 25: { asks: [ask(25, 1_000_000)] } as LetterBook };
    const short = new Map<number, string[]>([
      [25, ["JAZZY"]],
      [6, ["NIGHT"]],
    ]);
    const args = { book, words: [], short, isMine: () => false, prices, balance: 1e12 };
    expect(pickDeals(args)[0]).toMatchObject({ kind: "finish", word: "JAZZY" });
    expect(pickDeals({ ...args, wished: new Set(["NIGHT"]) })[0]).toMatchObject({ kind: "finish", word: "NIGHT" });
  });
});

describe("Today's next steps", () => {
  const none = Array(26).fill(0);
  const counts = (letters: string) => {
    const c = Array(26).fill(0);
    for (const ch of letters) c[ch.charCodeAt(0) - 65]++;
    return c;
  };
  const base = { words: [], claimables: [], pity: none, rollProb: (p: number) => rollSuccessProbability(p), upper: none, pool: WORDS };
  it("offer a wished word to claim first", () => {
    // letters that spell several words, NIGHT among them
    const lower = counts("NIGHTLABOR");
    const plain = nextSteps({ ...base, lower }).filter((s) => s.kind === "spell");
    expect(plain.length).toBeGreaterThan(0);
    expect(plain[0]).not.toMatchObject({ word: "NIGHT" });
    const wished = nextSteps({ ...base, lower, wished: new Set(["NIGHT"]) }).filter((s) => s.kind === "spell");
    expect(wished[0]).toMatchObject({ kind: "spell", word: "NIGHT" });
  });
});

describe("Spell", () => {
  it("puts a wished word first under Rarest first, and leaves A–Z alphabetical", () => {
    const spellable = ["ABODE", "JAZZY", "NIGHT"];
    const q = { query: "", tier: "All" as const, set: null, order: "rarest" as const };
    expect(spellList(spellable, q, wordTier)[0]).toBe("JAZZY");
    expect(spellList(spellable, { ...q, wished: new Set(["NIGHT"]) }, wordTier)[0]).toBe("NIGHT");
    expect(spellList(spellable, { ...q, order: "az", wished: new Set(["NIGHT"]) }, wordTier)).toEqual(spellable);
  });
});

describe("the Dictionary", () => {
  const DIST = WORDS.map((w) => distanceOf(w, bagTotals(bag("NIHTCRANEJAZY")), null));
  const open = (): EntryStatus => "open";
  const q = (over: Partial<DictQuery> = {}): DictQuery => ({ query: "", tier: "All", filter: "all", sort: "closest", ...over });
  const wished = new Set(["NIGHT", "QUAKE"]);

  it("the Wishlist filter shows exactly the wished words, and counts them under the other filters", () => {
    expect(listDictionary(q({ filter: "wished", sort: "az", wished }), open, DIST, wordTier, WORDS).words).toEqual(["NIGHT", "QUAKE"]);
    expect(listDictionary(q({ wished }), open, DIST, wordTier, WORDS).totals.wished).toBe(2);
    expect(listDictionary(q({ query: "nig", wished }), open, DIST, wordTier, WORDS).totals.wished).toBe(1);
    expect(listDictionary(q({ wished: null }), open, DIST, wordTier, WORDS).totals.wished).toBe(0);
  });

  it("a held word stays hidden, wished or not", () => {
    const held = (w: string): EntryStatus => (w === "QUAKE" ? "held" : "open");
    expect(listDictionary(q({ filter: "wished", wished }), held, DIST, wordTier, WORDS).words).toEqual(["NIGHT"]);
  });

  it("Closest first puts a wished word ahead of every word as close", () => {
    const plain = listDictionary(q(), open, DIST, wordTier, WORDS).words;
    const one = (w: string) => DIST[WORDS.indexOf(w)].missing;
    // NIGHT is one letter away; with it wished it leads the one-away words
    expect(one("NIGHT")).toBe(1);
    const first1 = (list: string[]) => list.find((w) => one(w) === 1);
    expect(first1(plain)).not.toBe("NIGHT");
    expect(first1(listDictionary(q({ wished }), open, DIST, wordTier, WORDS).words)).toBe("NIGHT");
    // a wish never puts a farther word ahead of a closer one
    const withWish = listDictionary(q({ wished }), open, DIST, wordTier, WORDS).words;
    const missing = withWish.map(one);
    expect([...missing].sort((a, b) => a - b)).toEqual(missing);
  });
});

describe("every list that sorts by the wishlist's order follows the wishlist", () => {
  // Bugbot on #454: four lists sorted by `wordOrder` but kept `tierOf` in their memo's
  // dependencies, so a wish made while one was showing never moved its word to the front.
  const { readFileSync, readdirSync, statSync } = require("node:fs") as typeof import("node:fs");
  const { join } = require("node:path") as typeof import("node:path");
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : [];
    });
  /** Each `useMemo(...)` / `useCallback(...)` call's text, by matching its brackets. */
  const memos = (src: string): string[] => {
    const out: string[] = [];
    for (const m of src.matchAll(/use(?:Memo|Callback)\(/g)) {
      let depth = 0;
      for (let i = m.index! + m[0].length - 1; i < src.length; i++) {
        if (src[i] === "(") depth++;
        else if (src[i] === ")" && --depth === 0) {
          out.push(src.slice(m.index!, i + 1));
          break;
        }
      }
    }
    return out;
  };
  it("names `wordOrder` in the dependencies of every memo that uses it", () => {
    const users = files("src/components").filter((f) => readFileSync(f, "utf8").includes("useWordOrder()"));
    expect(users.length).toBeGreaterThanOrEqual(5);
    for (const f of users) {
      for (const memo of memos(readFileSync(f, "utf8"))) {
        if (!/\bwordOrder\b/.test(memo)) continue;
        const deps = memo.slice(memo.lastIndexOf("["));
        expect(deps, `${f}: ${memo.slice(0, 80)}`).toMatch(/\bwordOrder\b/);
      }
    }
  });
});
