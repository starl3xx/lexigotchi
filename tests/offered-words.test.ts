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
import { WORDS } from "@/lib/dictionary";
import { entryStatus, listDictionary, type WordHolders } from "@/lib/dictionaryList";
import { spellableNow } from "@/components/game/state";
import { typedWhy } from "@/components/game/spellList";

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

  it("a typed word says nothing until the words on offer are known", () => {
    const statusOf = () => "unknown" as const;
    expect(typedWhy(H0, [], new Set(), statusOf, () => false, false)).toBeNull();
    expect(typedWhy(H0, [], new Set(), () => "held", () => false, true)).toBe("notYet");
  });

  it("no screen that lists or searches words reads the whole dictionary", () => {
    for (const file of [
      "src/components/game/screens/DictionaryScreen.tsx",
      "src/components/game/screens/MarketScreen.tsx",
      "src/components/game/sheets/LookupSheet.tsx",
      "src/components/game/QuickJump.tsx",
    ]) {
      const src = readFileSync(join(ROOT, file), "utf8");
      expect(src, file).not.toMatch(/import \{[^}]*\bWORDS\b[^}]*\} from "@\/lib\/dictionary"/);
    }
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
