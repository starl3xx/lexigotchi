/**
 * Letters on sale are out of play (decisions.md #115): a listed letter stays in the wallet (a
 * Seaport order moves nothing until it fills), so the game keeps it out of every word and roll
 * until the player takes it off sale. The rule's counting, the practice store's guard, and the
 * mail and bought-letters sheets' "now you can spell".
 */
import { describe, it, expect } from "vitest";
import { freeAcrossWallets, lessForSale, letterNames, listedLetters, onSaleBlocking, onSaleIds, onSaleLine, onSaleOf } from "@/lib/market/forSale";
import { forSaleLower, reducer, seedState, spendLower, spendUpper, mineLower, type GameState } from "@/components/game/state";
import { practiceForSale, practiceMyLetters } from "@/components/game/market/practiceMarket";
import { newlySpellableWith } from "@/components/game/sheets/BoughtLettersSheet";
import { rarestFirst } from "@/lib/market/deals";
import { WORDS } from "@/lib/dictionary";

const AT = 1_795_000_000_000;
const id = (ch: string) => (ch === ch.toUpperCase() ? ch.charCodeAt(0) - 65 + 26 : ch.charCodeAt(0) - 97);
/** 52 counts from letters, "crane" = one each of c, r, a, n, e; "W" = one UPPERCASE W. */
const held52 = (letters: string) => {
  const out = new Array<number>(52).fill(0);
  for (const ch of letters) out[id(ch)]++;
  return out;
};
const bag26 = (letters: string) => {
  const out = new Array<number>(26).fill(0);
  for (const ch of letters) out[ch.charCodeAt(0) - 97]++;
  return out;
};
const lower5 = [false, false, false, false, false];

describe("counting letters on sale", () => {
  it("sums each letter's unsold across listings, and ignores ids that aren't letters", () => {
    const listed = listedLetters([
      { letterId: id("w"), unsold: 1 },
      { letterId: id("w"), unsold: 2 },
      { letterId: id("N"), unsold: 1 },
      { letterId: 52, unsold: 5 },
      { letterId: -1, unsold: 5 },
      { letterId: id("e"), unsold: 0 },
    ]);
    expect(listed[id("w")]).toBe(3);
    expect(listed[id("N")]).toBe(1);
    expect(listed[id("e")]).toBe(0);
    expect(listed.reduce((a, b) => a + b, 0)).toBe(4);
  });

  it("what can be played is what is held less what is listed, never below 0", () => {
    const held = held52("wwN");
    const listed = listedLetters([{ letterId: id("w"), unsold: 1 }, { letterId: id("N"), unsold: 3 }]);
    const free = lessForSale(held, listed);
    expect(free[id("w")]).toBe(1);
    expect(free[id("N")]).toBe(0);
    // shown "on sale" never exceeds what is held: a paused listing of 3 N's shows the 1 N held
    expect(onSaleOf(held, listed)[id("N")]).toBe(1);
    expect(lessForSale(held, undefined)).toEqual(held);
  });

  it("a paused listing claims the next letter that comes in", () => {
    // The screenshot's N: listed, then spelled away (before this rule), so the wallet holds none.
    const listed = listedLetters([{ letterId: id("N"), unsold: 1 }]);
    expect(lessForSale(held52(""), listed)[id("N")]).toBe(0);
    // A new N arrives: it goes straight to the listing, and stays out of play.
    expect(lessForSale(held52("N"), listed)[id("N")]).toBe(0);
    // A second one is free.
    expect(lessForSale(held52("NN"), listed)[id("N")]).toBe(1);
  });

  it("names the letters on sale, UPPERCASE first", () => {
    const lower = bag26("w");
    const upper = bag26("n");
    expect(onSaleIds(lower, upper)).toEqual([id("N"), id("w")]);
    expect(letterNames([id("w")])).toBe("w");
    expect(letterNames([id("N"), id("w")])).toBe("N and w");
    expect(letterNames([id("N"), id("w"), id("E")])).toBe("N, w, and E");
  });
});

describe("letters across wallets (the Dictionary's all)", () => {
  it("a paused listing in another wallet never hides a third wallet's copy (Bugbot on #553)", () => {
    // here holds nothing; wallet B listed a w and holds none (paused, available 0); wallet C holds a w
    const union = held52("w");
    const here = held52("");
    const otherListings = [{ letterId: id("w"), available: 0 }];
    expect(freeAcrossWallets(union, here, undefined, otherListings)[id("w")]).toBe(1);
  });

  it("another wallet's live listing holds back what it can sell", () => {
    const union = held52("ww");
    const here = held52("");
    expect(freeAcrossWallets(union, here, undefined, [{ letterId: id("w"), available: 1 }])[id("w")]).toBe(1);
  });

  it("the connected wallet's own listings come off its own letters only", () => {
    // here holds one w, listed (and a paused second unsold); another wallet holds a free w
    const union = held52("ww");
    const here = held52("w");
    const hereListed = listedLetters([{ letterId: id("w"), unsold: 2 }]);
    expect(freeAcrossWallets(union, here, hereListed, [])[id("w")]).toBe(1);
  });
});

describe("why a word can't use a letter", () => {
  it("names the held letters for sale that the word needs", () => {
    const held = held52("blazez");
    const listed = listedLetters([{ letterId: id("z"), unsold: 2 }]);
    expect(onSaleBlocking("BLAZE", lower5, held, listed)).toEqual([id("z")]);
    expect(onSaleLine([id("z")], "spell BLAZE")).toBe("Your z is for sale. Take it off sale on the Market to spell BLAZE.");
    expect(onSaleLine([id("w"), id("N")], "roll them")).toBe("Your w and N are for sale. Take them off sale on the Market to roll them.");
    expect(onSaleLine([], "spell BLAZE")).toBe("");
  });

  it("blames nothing for sale when the word is short of a letter the wallet never held", () => {
    const held = held52("blaz"); // no e at all
    const listed = listedLetters([{ letterId: id("z"), unsold: 1 }]);
    expect(onSaleBlocking("BLAZE", lower5, held, listed)).toEqual([]);
  });

  it("counts doubles: BLOOD needs both o's, and one is on sale", () => {
    const held = held52("blood");
    const listed = listedLetters([{ letterId: id("o"), unsold: 1 }]);
    expect(onSaleBlocking("BLOOD", lower5, held, listed)).toEqual([id("o")]);
  });

  it("reads the case each letter is spelled in", () => {
    const held = held52("blaZe");
    const listed = listedLetters([{ letterId: id("Z"), unsold: 1 }]);
    expect(onSaleBlocking("BLAZE", [false, false, false, true, false], held, listed)).toEqual([id("Z")]);
    // spelled with a lowercase z it isn't held, so nothing for sale is to blame
    expect(onSaleBlocking("BLAZE", lower5, held, listed)).toEqual([]);
  });
});

describe("the practice store", () => {
  const WORD = WORDS.find((w) => new Set(w).size === 5)!;
  const first = WORD[0].toLowerCase();
  /** A practice bag that holds exactly WORD's letters, lowercase, with plenty of $WORD. */
  const ready = (): GameState => {
    const s = reducer(seedState(), { t: "marketOffer", offered: WORDS });
    return { ...s, lower: bag26(WORD.toLowerCase()), upper: new Array<number>(26).fill(0), balance: 1e12 };
  };

  it("won't claim a word with a letter on sale, and will once it comes off sale", () => {
    const s = ready();
    const listed = reducer(s, { t: "marketListLetters", letterId: id(first), qty: 1, unitPrice: 100_000, at: AT });
    expect(practiceForSale(listed)[id(first)]).toBe(1);
    expect(spendLower({ ...listed, forSale: practiceForSale(listed) })[id(first)]).toBe(0);
    // the letter is still in the bag: listing moves nothing
    expect(mineLower(listed)[id(first)]).toBe(1);

    const refused = reducer(listed, { t: "claim", word: WORD, cases: lower5, fee: 0 });
    expect(refused).toBe(listed);

    const orderHash = practiceMyLetters(listed)[0].orderHash;
    const off = reducer(listed, { t: "marketCancel", orderHash });
    const claimed = reducer(off, { t: "claim", word: WORD, cases: lower5, fee: 0 });
    expect(claimed.words.some((w) => w.word === WORD)).toBe(true);
    expect(claimed.lower[id(first)]).toBe(0);
  });

  it("keeps the listing live, since the letter is never spent", () => {
    const s = ready();
    const listed = reducer(s, { t: "marketListLetters", letterId: id(first), qty: 1, unitPrice: 100_000, at: AT });
    reducer(listed, { t: "claim", word: WORD, cases: lower5, fee: 0 });
    expect(practiceMyLetters(listed)[0]).toMatchObject({ state: "live", available: 1 });
  });

  it("the selectors read forSale: spend less, show on sale up to what is held", () => {
    const s = { ...ready(), forSale: listedLetters([{ letterId: id(first), unsold: 3 }]) };
    expect(spendLower(s)[id(first)]).toBe(0);
    expect(forSaleLower(s)[id(first)]).toBe(1);
    expect(spendUpper(s)).toEqual(new Array<number>(26).fill(0));
  });

  it("the same counts come back as the same array, so screens' memos hold", () => {
    const plain = ready();
    // nothing listed: the held array itself, as before
    expect(spendLower(plain)).toBe(mineLower(plain));
    const s = { ...plain, forSale: listedLetters([{ letterId: id(first), unsold: 1 }]) };
    expect(spendLower(s)).toBe(spendLower(s));
    // nothing UPPERCASE is listed: the upper counts are untouched
    expect(spendUpper(s)).toBe(s.upper);
  });
});

describe("now you can spell", () => {
  it("a letter on sale finishes no word, and one that lands on a paused listing finishes none either", () => {
    const pool = ["UNBOX"];
    const none = new Array<number>(26).fill(0);
    const x = id("x");
    // the bag already held an x, on sale, and a new x arrives: it is the free one, so UNBOX is new
    const held = bag26("unboxx");
    const listedX = { lower: bag26("x"), upper: none };
    expect(newlySpellableWith(held, none, [{ letterId: x, count: 1, had: 1 }], new Set(), rarestFirst, pool, listedX).map((f) => f.word)).toEqual(["UNBOX"]);
    // a paused listing of an x (the bag held none): the new x goes on sale, so nothing is new
    expect(newlySpellableWith(bag26("unbox"), none, [{ letterId: x, count: 1, had: 0 }], new Set(), rarestFirst, pool, listedX)).toEqual([]);
    // the u is on sale: the new x finishes nothing until it comes off sale
    const listedU = { lower: bag26("u"), upper: none };
    expect(newlySpellableWith(bag26("unbox"), none, [{ letterId: x, count: 1, had: 0 }], new Set(), rarestFirst, pool, listedU)).toEqual([]);
    // with nothing on sale it is as before
    expect(newlySpellableWith(bag26("unbox"), none, [{ letterId: x, count: 1, had: 0 }], new Set(), rarestFirst, pool).map((f) => f.word)).toEqual(["UNBOX"]);
  });
});
