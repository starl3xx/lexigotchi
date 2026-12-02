/**
 * The words the game offers (decisions.md #111; the owner, 2026-12-02: held words "shouldn't even be
 * viewable, let alone wishlist-able or claimable"). The browser is sent the words on offer and no
 * other: every list, search, and suggestion draws from them, a word nobody holds that isn't among
 * them is held, and while they aren't known no such word is open.
 *
 * Made-up held sets only: no real held word is named in this file (the repository is public).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WORDS, isWord } from "@/lib/dictionary";
import { entryStatus, listDictionary, type WordHolders } from "@/lib/dictionaryList";
import { anagramsOf, spellableNow } from "@/components/game/state";
import { newlySpellableWith } from "@/components/game/sheets/BoughtLettersSheet";
import { rarestFirst } from "@/lib/market/deals";
import { typedWhy } from "@/components/game/spellList";
import { offeredPath, offeredPollMs } from "@/components/game/sets";
import { readdirSync, statSync } from "node:fs";

const ROOT = join(__dirname, "..");
/** A made-up held set: the first three words of the dictionary. */
const HELD = new Set(WORDS.slice(0, 3));
const OFFERED_WORDS = WORDS.filter((w) => !HELD.has(w));
const OFFERED = new Set(OFFERED_WORDS);
const [H0] = [...HELD];

const holders = (over: Partial<WordHolders> = {}): WordHolders => ({
  owned: new Set(),
  owners: {},
  wallets: new Set(["0xme"]),
  listed: new Map(),
  ownersKnown: true,
  ...over,
});

describe("a word's status asks the words on offer", () => {
  it("a word nobody holds that isn't offered is held, never open", () => {
    expect(entryStatus(H0, holders({ offered: OFFERED }))).toBe("held");
    expect(entryStatus(OFFERED_WORDS[0], holders({ offered: OFFERED }))).toBe("open");
  });

  it("while the offered words aren't known, no word nobody holds is open", () => {
    expect(entryStatus(OFFERED_WORDS[0], holders({ offered: null }))).toBe("unknown");
    expect(entryStatus(H0, holders({ offered: null }))).toBe("unknown");
  });

  it("a word somebody holds is theirs, offered or not (a test build's word claimed before it was held)", () => {
    expect(entryStatus(H0, holders({ offered: OFFERED, owned: new Set([H0]) }))).toBe("mine");
    expect(entryStatus(H0, holders({ offered: OFFERED, owners: { [H0]: "0xthem" } }))).toBe("taken");
    expect(entryStatus(H0, holders({ offered: null, owners: { [H0]: "0xme" } }))).toBe("mineAway");
  });
});

describe("the example words the pages outside the game show", () => {
  it("are dictionary words from one pool, longer than the pages need, and every slot takes one of the first offered", async () => {
    const { EXAMPLE_COUNT, exampleSlots, HOUSE_SLOTS, HOUSE_WORD } = await import("@/lib/examples");
    const { EXAMPLE_POOL, offeredExamples } = await import("@/lib/examplePool");
    const { isWord } = await import("@/lib/dictionary");
    expect(EXAMPLE_POOL.every(isWord)).toBe(true);
    expect(new Set(EXAMPLE_POOL).size).toBe(EXAMPLE_POOL.length);
    expect(EXAMPLE_POOL.length).toBeGreaterThanOrEqual(EXAMPLE_COUNT * 3);
    // a made-up held block: every other word of the pool
    const offeredHere = new Set(WORDS.filter((w) => EXAMPLE_POOL.indexOf(w) % 2 !== 0));
    const picks = offeredExamples(offeredHere);
    expect(picks).toEqual(EXAMPLE_POOL.filter((_, i) => i % 2 === 1).slice(0, EXAMPLE_COUNT));
    const slots = exampleSlots("ZZZZZ", picks)!;
    for (const w of [slots.lead, ...slots.hero, ...slots.deck, ...slots.quick]) expect(picks).toContain(w);
    expect(exampleSlots("ZZZZZ", picks.slice(0, EXAMPLE_COUNT - 1))).toBeNull(); // too few: can't tell, the house card
    expect(isWord(HOUSE_WORD)).toBe(false);
    expect(HOUSE_SLOTS.quick).toEqual([]);
  });

  it("the browser-side module names no dictionary word: the pool is the server's (the owner, 2026-12-02)", async () => {
    const { readFileSync } = await import("node:fs");
    const { isWord } = await import("@/lib/dictionary");
    const src = readFileSync("src/lib/examples.ts", "utf8");
    // counts only: how many quoted dictionary words the file carries
    expect([...src.matchAll(/["'`]([A-Z]{5})["'`]/g)].filter((m) => isWord(m[1])).length).toBe(0);
  });

  it("the hero leads with the rarest word on offer, and nothing without one", async () => {
    const { slotsFor } = await import("@/lib/sets/landingExamples");
    const { MYTHICS } = await import("@/lib/ranking");
    const held = new Set(MYTHICS.slice(0, 5)); // made up: the five rarest
    expect(slotsFor(new Set(WORDS.filter((w) => !held.has(w))))!.rarest).toBe(MYTHICS[5]);
    expect(slotsFor(new Set(WORDS.filter((w) => !MYTHICS.includes(w))))).toBeNull();
  });
});

describe("the game asks for the words on offer again at a release", () => {
  it("asks by the count, so a release is a new address and no copy from before it comes back", () => {
    expect(offeredPath(null)).toBe("/api/dictionary/words");
    expect(offeredPath(4072)).toBe("/api/dictionary/words?n=4072");
    expect(offeredPath(4092)).not.toBe(offeredPath(4072));
  });

  it("asks again soon while the list disagrees with the count, and every five minutes once it agrees", () => {
    expect(offeredPollMs(OFFERED_WORDS, OFFERED_WORDS.length + 20)).toBe(8_000); // a list from before the release
    expect(offeredPollMs(OFFERED_WORDS, OFFERED_WORDS.length)).toBe(300_000);
    expect(offeredPollMs(null, 10)).toBe(300_000); // nothing yet: the query's own retry asks
    expect(offeredPollMs(OFFERED_WORDS, null)).toBe(300_000); // no count to compare
  });
});

describe("every list draws from the words on offer", () => {
  it("the Dictionary lists exactly the words it is given", () => {
    const statusOf = (w: string) => entryStatus(w, holders({ offered: OFFERED }));
    const list = listDictionary({ query: "", tier: "All", filter: "all", sort: "az" }, statusOf, null, undefined, OFFERED_WORDS);
    expect(list.words).toEqual(OFFERED_WORDS);
    expect(list.words.some((w) => HELD.has(w))).toBe(false);
    // and nothing at all while the words aren't known (the screen says it is opening)
    expect(listDictionary({ query: "", tier: "All", filter: "all", sort: "az" }, statusOf, null, undefined, []).words).toEqual([]);
  });

  it("Spell and Today spell only from the words they are given", () => {
    // every letter, five of each: these letters spell every word
    const lots = Array(26).fill(5);
    const none = Array(26).fill(0);
    const spelled = spellableNow(lots, none, new Set(), Infinity, OFFERED_WORDS);
    expect(spelled.length).toBe(OFFERED_WORDS.length);
    expect(spelled.some((w) => HELD.has(w))).toBe(false);
    expect(spellableNow(lots, none, new Set(), Infinity, [])).toEqual([]);
  });

  it("the rack's anagrams come only from the words it is given", () => {
    // a word, and its letters in another order: the rack finds it only in a list that has it
    const word = WORDS.find((w) => new Set(w).size === 5)!;
    const letters = [...word].reverse();
    expect(anagramsOf(letters, WORDS)).toContain(word);
    expect(anagramsOf(letters, WORDS.filter((w) => w !== word))).not.toContain(word);
    expect(anagramsOf(letters, [])).toEqual([]);
  });

  it("a pack's \"now you can spell\" names only words it is given (the mail sheet's count)", () => {
    // the letters of one word, all but its last before the pack and the last one in it
    const word = WORDS.find((w) => new Set(w).size === 5)!;
    const lower = Array<number>(26).fill(0);
    for (const c of word) lower[c.charCodeAt(0) - 65] += 1;
    const last = word.charCodeAt(4) - 65;
    const added = [{ letterId: last, count: 1, had: 0 }];
    const none = Array<number>(26).fill(0);
    const named = (pool: readonly string[]) => newlySpellableWith(lower, none, added, new Set(), rarestFirst, pool).map((f) => f.word);
    expect(named(WORDS)).toContain(word);
    expect(named(WORDS.filter((w) => w !== word))).not.toContain(word);
  });

  it("a typed word says nothing until the words on offer are known", () => {
    const statusOf = () => "unknown" as const;
    expect(typedWhy(H0, [], new Set(), statusOf, () => false, false, isWord)).toBeNull();
    expect(typedWhy(H0, [], new Set(), () => "held", () => false, true, isWord)).toBe("notYet");
  });

  it("no component reads the whole dictionary", () => {
    // The browser carries no word list (decisions.md #111): the game takes the words on offer, a
    // typed word asks /api/dictionary/word, and the operator console asks the gated
    // /api/admin/words. Add a file here only with its reason.
    const ALLOWED: Record<string, string> = {};
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(join(ROOT, dir))) {
        const rel = `${dir}/${name}`;
        if (statSync(join(ROOT, rel)).isDirectory()) walk(rel);
        else if (/\.tsx?$/.test(name)) files.push(rel);
      }
    };
    walk("src/components");
    // Any value import (a type import is fine) from a module that holds or reads the whole list.
    const LIST_MODULES = /^import (?!type\b)[^;]*? from "@\/lib\/(dictionary|ranking|admin\/dictionaryPlanCheck|showcaseServer|sceneSavesServer)"/m;
    const readers = files.filter((f) => LIST_MODULES.test(readFileSync(join(ROOT, f), "utf8")));
    expect(readers.sort()).toEqual(Object.keys(ALLOWED).sort());
    // the check itself sees such an import
    expect(LIST_MODULES.test('import { isWord } from "@/lib/dictionary";')).toBe(true);
    expect(LIST_MODULES.test('import {\n  MYTHICS,\n} from "@/lib/ranking";')).toBe(true);
    expect(LIST_MODULES.test('import type { Ranked } from "@/lib/ranking";')).toBe(false);
    // the pages outside the game ask for the words on offer, too
    for (const file of ["src/components/landing/WordSearch.tsx", "src/components/landing/LandingCardPlayground.tsx"]) {
      expect(readFileSync(join(ROOT, file), "utf8"), file).toContain("useOfferedWords()");
    }
  });
});

const offered = vi.hoisted(() => ({ words: null as string[] | null }));
vi.mock("@/lib/sets/server", () => ({
  releasedWords: async () => offered.words,
  isHeld: async (w: string) => (pages.held.has(w) ? pages.held.get(w)! : false),
}));
const pages = vi.hoisted(() => ({ held: new Map<string, boolean | null>(), numbers: new Map<string, number>() }));
vi.mock("@/lib/onchain/cardNumbers", () => ({ cardNumberSoon: async (w: string) => pages.numbers.get(w) ?? null }));

describe("GET /api/dictionary/words", () => {
  afterEach(() => {
    offered.words = null;
  });

  it("sends the words on offer, A to Z, and nothing else", async () => {
    offered.words = OFFERED_WORDS;
    const { GET } = await import("@/app/api/dictionary/words/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true, words: OFFERED_WORDS });
    expect(res.headers.get("cache-control")).toContain("s-maxage=10");
  });

  it("can't tell: 503, never the whole dictionary", async () => {
    const { GET } = await import("@/app/api/dictionary/words/route");
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: "try_again" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("a held word's share page and pictures (hiddenFromPages)", () => {
  afterEach(() => {
    pages.held.clear();
    pages.numbers.clear();
  });

  it("hides a held word nobody holds, and never a word somebody holds", async () => {
    const { hiddenFromPages } = await import("@/lib/sets/pageHidden");
    const [a, b, c, d] = OFFERED_WORDS;
    pages.held.set(a, true);
    expect(await hiddenFromPages(a)).toBe(true);
    pages.held.set(b, true);
    pages.numbers.set(b, 7); // claimed before it was put in a set: still its holder's
    expect(await hiddenFromPages(b)).toBe(false);
    expect(await hiddenFromPages(c)).toBe(false); // offered
    // can't tell whether it is held: hidden only when no card number is known either
    pages.held.set(d, null);
    expect(await hiddenFromPages(d)).toBe(true);
    pages.numbers.set(d, 12);
    expect(await hiddenFromPages(d)).toBe(false);
    expect(await hiddenFromPages("HEYOO")).toBe(false); // no dictionary word: the page decides
  });
});
