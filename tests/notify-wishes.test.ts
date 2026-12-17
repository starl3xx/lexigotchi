/**
 * The wishlist alert (lib/notify/wishes.ts; decisions.md #92; starl3xx, 2026-11-30: the first two
 * alerts, "Own reminder, on"): a word on the player's wishlist is for sale on the Market, or the
 * one letter that finishes it is. TRUE when it arrives (the Market's own board and letter rule),
 * no nagging (one a day, each pick once a week, a letter's mark shared with the deal alert), and
 * private (never a mailbox note).
 */
import { describe, expect, it } from "vitest";
import { WISH_AGAIN_SECONDS, WISH_DAILY_SECONDS, tellWishes, wishMark, wishNotes, wishPicks, type WishDeps, type WishListing } from "@/lib/notify/wishes";
import { DEAL_AGAIN_SECONDS, dealMark, rankedDeals } from "@/lib/notify/deals";
import { DIGESTED_KINDS, KIND_INFO, REMINDER_KINDS } from "@/lib/notify/kinds";
import { KEPT_KINDS } from "@/lib/inbox/notes";
import { wishLetterAlert, wishWordAlert } from "@/lib/notify/templates";
import type { LetterBook } from "@/lib/market/types";
import type { PlayerNote } from "@/lib/notify/players";
import { WORDS } from "@/lib/dictionary";

const A = "0x00000000000000000000000000000000000000aa";
const A2 = "0x00000000000000000000000000000000000000a2";
const SELLER = "0x00000000000000000000000000000000000000cc";
const id = (ch: string, upper = false) => ch.toUpperCase().charCodeAt(0) - 65 + (upper ? 26 : 0);
const bag = (letters: string) => {
  const n = new Array<number>(52).fill(0);
  for (const ch of letters) n[id(ch, ch === ch.toUpperCase())]++;
  return n;
};
const ask = (letterId: number, unitPrice: number, maker = SELLER) => ({ orderHash: `0x${letterId}${unitPrice}`, maker, letterId, unitPrice, available: 1, listedAt: "" });
const book = (...asks: ReturnType<typeof ask>[]): Record<number, LetterBook> => {
  const b: Record<number, LetterBook> = {};
  for (const a of asks) (b[a.letterId] ??= { asks: [], more: false }).asks.push(a);
  return b;
};
const listing = (word: string, price: number, maker = SELLER): WishListing => ({ word, price, maker });
const notMine = (maker: string) => maker === A || maker === A2;
const ALL_OPEN = new Set(WORDS);

describe("the reminder", () => {
  it("is its own kind, on by default, digested by a weekly email, and never kept as a public mailbox note", () => {
    expect(REMINDER_KINDS).toContain("wish");
    expect(KIND_INFO.wish).toMatchObject({ label: "A word on my wishlist", on: true });
    expect(DIGESTED_KINDS).toContain("wish");
    expect(KEPT_KINDS).not.toContain("wish");
  });

  it("says it in the house words, with titles that fit", () => {
    for (let day = 0; day < 6; day++) {
      const w = wishWordAlert({ word: "night", price: 12_500_000 }, day);
      const l = wishLetterAlert({ letter: "G", word: "night", from: 1_200_000 }, day);
      for (const n of [w, l]) expect(n.title.length, n.title).toBeLessThanOrEqual(32);
      expect(w.body).toBe("NIGHT is for sale on the Market, for 12.50M $WORD. It’s on your wishlist.");
      expect(l.body).toBe("A g is for sale on the Market, from 1.20M $WORD. It finishes NIGHT, a word on your wishlist.");
    }
    expect(wishLetterAlert({ letter: "x", word: "unbox", from: 1 }).body).toMatch(/^An x /);
  });
});

describe("what it tells of", () => {
  it("a wished word somebody else has listed, at its cheapest listing", () => {
    const picks = wishPicks({ wished: ["NIGHT"], wallets: [], unclaimed: ALL_OPEN, book: {}, board: [listing("NIGHT", 9e6), listing("NIGHT", 5e6), listing("CRANE", 1e6)], isMine: notMine });
    expect(picks).toEqual([{ kind: "word", word: "NIGHT", price: 5e6 }]);
  });

  it("a word for sale is told even when the letters can't be read (Bugbot on #456)", () => {
    // the keeper's run with no letter half: nothing unclaimed, no letter for sale
    const picks = wishPicks({ wished: ["NIGHT"], wallets: [{ wallet: A, letters: bag("niht") }], unclaimed: new Set(), book: {}, board: [listing("NIGHT", 5e6)], isMine: notMine });
    expect(picks).toEqual([{ kind: "word", word: "NIGHT", price: 5e6 }]);
  });

  it("never the player's own listing", () => {
    expect(wishPicks({ wished: ["NIGHT"], wallets: [], unclaimed: ALL_OPEN, book: {}, board: [listing("NIGHT", 5e6, A2)], isMine: notMine })).toEqual([]);
  });

  it("the letter that finishes a wished word nobody owns, for the wallet that holds the other four", () => {
    const picks = wishPicks({ wished: ["NIGHT"], wallets: [{ wallet: A, letters: bag("niht") }], unclaimed: ALL_OPEN, book: book(ask(id("g"), 1_200_000)), board: [], isMine: notMine });
    expect(picks).toEqual([expect.objectContaining({ kind: "letter", wallet: A, letter: "g", word: "NIGHT", from: 1_200_000 })]);
  });

  it("no letter for a wished word somebody owns, or one held back", () => {
    const owned = new Set(WORDS.filter((w) => w !== "NIGHT"));
    expect(wishPicks({ wished: ["NIGHT"], wallets: [{ wallet: A, letters: bag("niht") }], unclaimed: owned, book: book(ask(id("g"), 1_200_000)), board: [], isMine: notMine })).toEqual([]);
  });

  it("only wished words: a letter that finishes some other word is the deal alert's", () => {
    const picks = wishPicks({ wished: ["NIGHT"], wallets: [{ wallet: A, letters: bag("unbo") }], unclaimed: ALL_OPEN, book: book(ask(id("x"), 1e6)), board: [], isMine: notMine });
    expect(picks).toEqual([]);
  });

  it("a word for sale before a letter, and the newest wish first", () => {
    const picks = wishPicks({
      wished: ["CRANE", "NIGHT"],
      wallets: [{ wallet: A, letters: bag("niht") }],
      unclaimed: ALL_OPEN,
      book: book(ask(id("g"), 1e6)),
      board: [listing("NIGHT", 9e6), listing("CRANE", 9e6)],
      isMine: notMine,
    });
    expect(picks.map((p) => `${p.kind}:${p.word}`)).toEqual(["word:CRANE", "word:NIGHT", "letter:NIGHT"]);
  });

  it("the deal alert names the wished word for a letter too, so the two agree", () => {
    const wallets = [{ wallet: A, letters: bag("niht") }];
    const g = book(ask(id("g"), 1e6));
    // A g finishes NIGHT and THING; unwished, THING ranks first (both Rare anagrams, ordered by a
    // rounding difference in their scores since PAXOS joined, decisions.md #105 and #136)
    const plain = rankedDeals(wallets, WORDS, g, notMine);
    expect(plain.find((p) => p.letter === "g")?.word).not.toBe("NIGHT");
    expect(rankedDeals(wallets, WORDS, g, notMine, undefined, new Set(["NIGHT"]))[0]).toMatchObject({ letter: "g", word: "NIGHT" });
  });
});

describe("not nagging", () => {
  const DAY = 20_800;
  function setup(over: Partial<WishDeps> = {}) {
    const marks = new Map<string, number>();
    const clock = { day: DAY };
    const every = (key: string, seconds: number) => {
      const at = marks.get(key);
      if (at !== undefined && (clock.day - at) * 86_400 < seconds) return "taken" as const;
      marks.set(key, clock.day);
      return "claimed" as const;
    };
    const d: WishDeps = {
      wishes: new Map([[A, ["NIGHT"]]]),
      walletsOf: (account) => (account === A ? [A, A2] : [account]),
      accountOf: (address) => (address.toLowerCase() === A2 ? A : address.toLowerCase()),
      lettersOf: async () => ({ [A]: bag("niht"), [A2]: bag("") }),
      unclaimed: ALL_OPEN,
      book: book(ask(id("g"), 1_200_000)),
      board: [listing("NIGHT", 9e6)],
      marks: {
        claimDay: async (account) => every(`${account}|wish-day`, WISH_DAILY_SECONDS),
        releaseDay: async (account) => void marks.delete(`${account}|wish-day`),
        claim: async (account, kind, mark) => every(`${account}|${kind}|${mark}`, kind === "deal-seen" ? DEAL_AGAIN_SECONDS : WISH_AGAIN_SECONDS),
        release: async (account, kind, mark) => void marks.delete(`${account}|${kind}|${mark}`),
      },
      ...over,
    };
    return { d, marks, clock };
  }
  const told = async (d: WishDeps, day: number) => (await wishNotes(d, day)).map((n) => n.note.notificationId);
  const everyone = async (notes: readonly PlayerNote[]) => new Set(notes.map((n) => n.account));
  const nobody = async () => new Set<string>();

  it("one a day: the word for sale first, then the letter the next day, then nothing for the week", async () => {
    const { d, clock } = setup();
    expect(await told(d, clock.day)).toEqual([`wish-word-night-${clock.day}`]);
    expect(await told(d, clock.day)).toEqual([]); // the same day: already told
    clock.day++;
    expect(await told(d, clock.day)).toEqual([`wish-letter-g-night-${clock.day}`]);
    clock.day++;
    expect(await told(d, clock.day)).toEqual([]); // both told this week
    clock.day += 6;
    expect(await told(d, clock.day)).toEqual([`wish-word-night-${clock.day}`]); // a week on
  });

  it("a letter's mark is the deal alert's own, so the deal alert won't tell it again this week", async () => {
    const { d, marks, clock } = setup({ board: [] });
    await told(d, clock.day);
    expect(wishMark({ kind: "letter", wallet: A, letter: "g", word: "NIGHT", more: 0, from: 1 })).toEqual({ kind: "deal-seen", mark: dealMark({ letter: "g", word: "NIGHT" }) });
    expect([...marks.keys()]).toContain(`${A}|deal-seen|${dealMark({ letter: "g", word: "NIGHT" })}`);
  });

  it("a player with no wish, or nothing for sale, gets nothing and keeps their day", async () => {
    const { d, marks, clock } = setup({ wishes: new Map([[A, []]]) });
    expect(await told(d, clock.day)).toEqual([]);
    const none = setup({ board: [], book: {} });
    expect(await told(none.d, clock.day)).toEqual([]);
    expect(marks.size + none.marks.size).toBe(0);
  });

  it("gives the marks back when the alert reached nobody, so tomorrow can tell it", async () => {
    const { d, marks, clock } = setup();
    const res = await tellWishes({ ...d, tell: nobody }, clock.day);
    expect(res.told).toBe(0);
    expect(marks.size).toBe(0);
    const again = await tellWishes({ ...d, tell: everyone }, clock.day);
    expect(again.told).toBe(1);
  });

  it("sends nothing when its marks can't be written", async () => {
    const { d, clock } = setup();
    const res = await wishNotes({ ...d, marks: { ...d.marks, claimDay: async () => "unavailable" } }, clock.day);
    expect(res).toEqual([]);
  });

  it("a dry run picks without marking", async () => {
    const { d, marks, clock } = setup();
    expect((await wishNotes(d, clock.day, { dry: true })).length).toBe(1);
    expect(marks.size).toBe(0);
  });
});
