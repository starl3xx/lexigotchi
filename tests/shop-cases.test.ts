/**
 * The plastic case (lib/shop/cases, decisions.md #42, #90): bought once in the Shop, then each word
 * it goes on costs a one-time fee in $WORD (ItemFees), after which the word goes in and out for free.
 * Money rides on both, so the rules are held here, and so is the route that checks them
 * (`/api/cases`), and the rule that reads a word's fee from the chain (lib/shop/caseFee).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CASE_STYLE, caseOffer, caseOnSale, caseSale, casesBought, casesShown, casesState, isCaseItem, type CaseFee } from "@/lib/shop/cases";
import { caseFeeOf } from "@/lib/shop/caseFee";
import { buyOffer } from "@/lib/shop/offer";
import type { ItemMeta, RegistryItem } from "@/lib/shop/rules";

const meta = (kind: string, art: string | null = null): ItemMeta => ({ name: "x", kind: kind as ItemMeta["kind"], art });
const item = (id: number, more: Partial<RegistryItem> = {}): RegistryItem => ({ id, priceUsdc: 3_000_000n, start: 0, end: 0, maxSupply: 0, sold: 0, active: true, ...more });
const NOW = 1_800_000_000;

describe("what a case is", () => {
  it("is an item whose row says so, and nothing else", () => {
    expect(isCaseItem(meta("case"))).toBe(true);
    expect(isCaseItem(meta("scene", "space"))).toBe(false);
    expect(isCaseItem(meta("costume"))).toBe(false);
    expect(isCaseItem(null)).toBe(false); // the test network's placeholder item has no row
    expect(isCaseItem(undefined)).toBe(false);
  });

  it("counts every case bought, across the items that sell one", () => {
    const rows = new Map<number, ItemMeta>([[1, meta("case")], [2, meta("case")], [3, meta("scene", "space")]]);
    const metaOf = (id: number) => rows.get(id) ?? null;
    expect(casesBought(new Map([[1, 2]]), metaOf)).toBe(2);
    expect(casesBought(new Map([[1, 2], [2, 1], [3, 4]]), metaOf)).toBe(3);
    expect(casesBought(new Map([[3, 1], [9, 5]]), metaOf)).toBe(0); // a scene, and an item with no row
    expect(casesBought(new Map([[1, 0]]), metaOf)).toBe(0);
    expect(casesBought(new Map(), metaOf)).toBe(0);
  });
});

describe("a word's case fee, from the chain", () => {
  const fee = (itemId: number, more: Partial<{ priceUsdc: bigint; active: boolean; quote: bigint | null }> = {}) => ({
    itemId,
    priceUsdc: 1_000_000n,
    active: true,
    quote: 4_220_000n * 10n ** 18n,
    ...more,
  });

  it("is paid when any of the profile's wallets paid it, for any case item", () => {
    expect(caseFeeOf({ fees: [fee(4)], paid: [false, true] })).toEqual({ paid: true });
    // even with no fee set any more: a payment is for good
    expect(caseFeeOf({ fees: [fee(4, { active: false, quote: null })], paid: [true] })).toEqual({ paid: true });
  });

  it("is the fee to pay otherwise: the lowest case item with an active fee the contract quotes", () => {
    expect(caseFeeOf({ fees: [fee(9), fee(4)], paid: [false, false] })).toEqual({ paid: false, itemId: 4, priceUsdc: 1_000_000n, quote: 4_220_000n * 10n ** 18n });
    expect(caseFeeOf({ fees: [fee(4, { active: false }), fee(9)], paid: [false] })).toMatchObject({ paid: false, itemId: 9 });
  });

  it("is nothing to pay when no case item has a fee that can be paid: nothing is offered then", () => {
    expect(caseFeeOf({ fees: [], paid: [] })).toBeNull();
    expect(caseFeeOf({ fees: [fee(4, { active: false })], paid: [false] })).toBeNull();
    expect(caseFeeOf({ fees: [fee(4, { quote: null })], paid: [false] })).toBeNull(); // the contract wouldn't quote it
    expect(caseFeeOf({ fees: [fee(4, { quote: 0n })], paid: [false] })).toBeNull();
    expect(caseFeeOf({ fees: [fee(4, { priceUsdc: 0n })], paid: [false] })).toBeNull();
  });
});

describe("a case is bought once", () => {
  it("is had once the profile holds one: a second gets the player nothing", () => {
    expect(caseSale({ held: 1, checking: false, wallet: true })).toBe("have");
    expect(caseSale({ held: 3, checking: true, wallet: true })).toBe("have");
  });

  it("is sold only on a positive \"you hold none\", never on a guess", () => {
    expect(caseSale({ held: 0, checking: false, wallet: true })).toBe("sell");
    expect(caseSale({ held: null, checking: true, wallet: true })).toBe("checking");
    expect(caseSale({ held: null, checking: false, wallet: true })).toBe("unknown");
  });

  it("asks a visitor with no wallet to connect, not to come back", () => {
    const sale = caseSale({ held: null, checking: false, wallet: false });
    expect(buyOffer({ sale, status: "on_sale", wallet: false, paused: false, short: false })).toEqual({ kind: "connect" });
  });
});

describe("the case on sale", () => {
  const rows = new Map<number, ItemMeta>([[1, meta("case")], [2, meta("case")], [3, meta("scene", "space")]]);
  const metaOf = (id: number) => rows.get(id) ?? null;

  it("is the cheapest case that can be bought right now", () => {
    expect(caseOnSale([item(1, { priceUsdc: 5_000_000n }), item(2), item(3, { priceUsdc: 1n })], metaOf, NOW)?.id).toBe(2);
  });

  it("is none when every case is off, not started, ended, or sold out", () => {
    expect(caseOnSale([item(1, { active: false }), item(2, { start: NOW + 60 })], metaOf, NOW)).toBeNull();
    expect(caseOnSale([item(1, { end: NOW - 1 }), item(2, { maxSupply: 4, sold: 4 })], metaOf, NOW)).toBeNull();
    expect(caseOnSale([item(3), item(7)], metaOf, NOW)).toBeNull();
  });
});

describe("which words show a case", () => {
  const held = new Map([["CRANE", 300], ["VIVID", 100], ["MOTEL", 200]]);

  it("is every listed word while the count isn't known: unknown is not \"no\"", () => {
    expect([...casesShown(held, null).keys()].sort()).toEqual(["CRANE", "MOTEL", "VIVID"]);
  });

  it("is every listed word while the profile holds a case, however many words: one case goes on any number", () => {
    expect(casesShown(held, 1).size).toBe(3);
    expect(casesShown(held, 9).size).toBe(3);
  });

  it("is none once the profile holds no case: the case is the player's token, and it has gone", () => {
    expect(casesShown(held, 0).size).toBe(0);
  });
});

describe("what the game knows about a player's cases, from three reads", () => {
  const shopItem = (id: number, m: ItemMeta | null, more: Partial<RegistryItem> = {}) => ({ ...item(id, more), meta: m });
  const shop = (more: { paused?: boolean; metaKnown?: boolean } = {}) => ({ paused: false, metaKnown: true, items: [shopItem(1, meta("case")), shopItem(2, meta("scene", "space"))], ...more });
  const list = new Map([["VIVID", 100]]);
  const two = new Map([[1, 2]]);
  const know = (a: Partial<Parameters<typeof casesState>[0]>) => casesState({ list, shop: shop(), wardrobe: two, nowSec: NOW, ...a });

  it("counts, with all three in", () => {
    const s = know({});
    expect([s.bought, s.onSale?.id]).toEqual([2, 1]);
    expect([...s.shown.keys()]).toEqual(["VIVID"]);
    expect(s.held).toBe(list);
  });

  it("never reads a missing list as \"no words in cases\": nothing shown", () => {
    for (const missing of [undefined, null]) {
      const s = know({ list: missing });
      expect(s.held).toBeNull();
      expect(s.shown.size).toBe(0);
      expect(s.bought).toBe(2); // what was bought is still known
    }
  });

  it("never reads a missing wardrobe as \"no cases\": the listed words keep their cases", () => {
    for (const missing of [undefined, null]) {
      const s = know({ wardrobe: missing });
      expect(s.bought).toBeNull();
      expect([...s.shown.keys()]).toEqual(["VIVID"]);
    }
  });

  it("knows of no case when the Shop is missing or couldn't say what its items are", () => {
    for (const s of [know({ shop: undefined }), know({ shop: null }), know({ shop: shop({ metaKnown: false }) })]) {
      expect([s.bought, s.onSale]).toEqual([null, null]);
      expect([...s.shown.keys()]).toEqual(["VIVID"]);
    }
  });

  it("sells nothing while the Shop is paused, and still counts what was bought", () => {
    const s = know({ shop: shop({ paused: true }) });
    expect([s.bought, s.onSale]).toEqual([2, null]);
  });

  it("shows every listed word on one case, and none once the case has gone", () => {
    const two = new Map([["VIVID", 100], ["CRANE", 300]]);
    expect([...know({ list: two, wardrobe: new Map([[1, 1]]) }).shown.keys()]).toEqual(["VIVID", "CRANE"]);
    expect(know({ list: two, wardrobe: new Map() }).shown.size).toBe(0);
  });
});

describe("what the Case button offers", () => {
  const base = { held: new Map<string, number>(), shown: new Map<string, number>(), bought: 0 as number | null, onSale: null as unknown };
  const vivid = new Map([["VIVID", 100]]);
  const toPay: CaseFee = { paid: false, itemId: 4, priceUsdc: 1_000_000n, quote: 7n };
  const paid: CaseFee = { paid: true };

  it("is nothing while the list of cased words isn't known, whatever was bought or paid", () => {
    expect(caseOffer("CRANE", { ...base, held: null, bought: 2, onSale: {} }, paid)).toEqual({ kind: "none" });
  });

  it("is nothing while the count isn't known, for a word not in a case", () => {
    expect(caseOffer("CRANE", { ...base, held: vivid, shown: vivid, bought: null, onSale: {} }, paid)).toEqual({ kind: "none" });
  });

  it("lets a word that shows a case be taken out, whatever is known of the count or the fee", () => {
    expect(caseOffer("VIVID", { ...base, held: vivid, shown: vivid, bought: null }, null)).toEqual({ kind: "cased" });
    expect(caseOffer("VIVID", { ...base, held: vivid, shown: vivid, bought: 1 }, toPay)).toEqual({ kind: "cased" });
  });

  it("puts a word in for free once its fee is paid, however many words the case holds", () => {
    expect(caseOffer("CRANE", { ...base, held: vivid, shown: vivid, bought: 1 }, paid)).toEqual({ kind: "put" });
  });

  it("asks for the word's fee, once, when the profile holds a case and the fee isn't paid", () => {
    expect(caseOffer("CRANE", { ...base, held: vivid, shown: vivid, bought: 1 }, toPay)).toEqual({ kind: "pay", itemId: 4, priceUsdc: 1_000_000n, quote: 7n });
  });

  it("offers nothing on a guess: a fee that isn't known, or that can't be paid, is no offer", () => {
    expect(caseOffer("CRANE", { ...base, held: vivid, shown: vivid, bought: 1 }, null)).toEqual({ kind: "none" });
  });

  it("offers the Shop's case to a player who holds none, only while one is on sale, and never a fee", () => {
    expect(caseOffer("CRANE", { ...base, onSale: {} }, toPay)).toEqual({ kind: "buy" });
    expect(caseOffer("CRANE", { ...base, onSale: {} }, paid)).toEqual({ kind: "buy" }); // paid, but the case has gone
    expect(caseOffer("CRANE", { ...base }, null)).toEqual({ kind: "none" });
  });
});

// ── the route ────────────────────────────────────────────────────────────────────────────────────
const A = "0x00000000000000000000000000000000000000a1";
const B = "0x00000000000000000000000000000000000000b2";
let session: string | null = A;
let account: string | null = A;
let accountWallets = [A];
let bought: number | "down" = 0;
/** The word's fee as the chain answers it, or "down" when the read fails. */
let fee: CaseFee | null | "down" = { paid: true };
const feeAsked: { caseItemIds: readonly number[]; word: string; wallets: readonly string[] }[] = [];
let missingTable = false;
const askedFor: string[][] = [];
/** The store: profile → its cased words. */
const store = new Map<string, Map<string, Date>>();
const setCalls: { profile: string; word: string; on: boolean }[] = [];

vi.mock("@/lib/profile/session", async (orig) => ({
  ...(await orig<typeof import("@/lib/profile/session")>()),
  profilesEnabled: () => true,
  sessionAddress: () => session,
}));
vi.mock("@/lib/profile/account", () => ({ sessionAccountOf: async () => account }));
vi.mock("@/lib/db/walletLinks", () => ({ walletsOfAccount: async () => accountWallets }));
vi.mock("@/lib/ratelimit", () => ({ allow: async () => true }));
vi.mock("@/lib/shop/owned", () => ({
  casesBoughtBy: async (wallets: string[]) => {
    askedFor.push(wallets);
    if (bought === "down") throw new Error("db down");
    return bought;
  },
  caseItemIds: async () => [4],
}));
vi.mock("@/lib/shop/caseFee", async (orig) => ({
  ...(await orig<typeof import("@/lib/shop/caseFee")>()),
  readCaseFee: async (a: { caseItemIds: readonly number[]; word: string; wallets: readonly string[] }) => {
    feeAsked.push(a);
    if (fee === "down") throw new Error("rpc down");
    return fee;
  },
}));
// The database is stood in for by a map.
vi.mock("@/lib/db/wordCases", async () => {
  return {
    casesFor: async (wallets: string[]) => {
      if (missingTable) throw Object.assign(new Error("relation does not exist"), { code: "42P01" });
      return wallets.flatMap((w) => [...(store.get(w) ?? [])].map(([word, since]) => ({ wallet: w, word, since })));
    },
    setCase: async (profile: string, word: string, on: boolean) => {
      if (missingTable) throw Object.assign(new Error("relation does not exist"), { code: "42P01" });
      setCalls.push({ profile, word, on });
      const mine = store.get(profile) ?? new Map<string, Date>();
      store.set(profile, mine);
      if (!on) return mine.delete(word), "ok";
      if (!mine.has(word)) mine.set(word, new Date(NOW * 1000));
      return "ok";
    },
  };
});

const put = (body: unknown) =>
  new Request("http://localhost/api/cases", { method: "PUT", headers: { "content-type": "application/json", "x-lexigotchi-session": "t" }, body: JSON.stringify(body) });

beforeEach(() => {
  session = A;
  account = A;
  accountWallets = [A];
  bought = 0;
  fee = { paid: true };
  feeAsked.length = 0;
  missingTable = false;
  askedFor.length = 0;
  setCalls.length = 0;
  store.clear();
});

describe("/api/cases", () => {
  it("reads any wallets' cased words, no session needed", async () => {
    const { GET } = await import("@/app/api/cases/route");
    store.set(A, new Map([["CRANE", new Date(NOW * 1000)]]));
    const res = await GET(new Request(`http://localhost/api/cases?wallets=${A},${B}`));
    expect(res.status).toBe(200);
    expect((await res.json()).cases).toEqual([{ wallet: A, word: "CRANE", since: NOW * 1000 }]);
    expect((await GET(new Request("http://localhost/api/cases?wallets=nope"))).status).toBe(400);
  });

  it("changes nothing without a session", async () => {
    const { PUT } = await import("@/app/api/cases/route");
    session = null;
    account = null;
    expect((await PUT(put({ word: "CRANE", on: true }))).status).toBe(401);
    expect(setCalls).toEqual([]);
  });

  it("puts a word in only for a profile that holds a case", async () => {
    const { PUT } = await import("@/app/api/cases/route");
    const res = await PUT(put({ word: "CRANE", on: true }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ ok: false, error: "no_case" });
    expect(setCalls).toEqual([]);
  });

  it("puts a word in only once one of the profile's wallets has paid its fee, and then any number of words", async () => {
    const { PUT } = await import("@/app/api/cases/route");
    bought = 1;
    fee = { paid: false, itemId: 4, priceUsdc: 1_000_000n, quote: 7n };
    let res = await PUT(put({ word: "CRANE", on: true }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ ok: false, error: "not_paid" });
    expect(feeAsked[0]).toEqual({ caseItemIds: [4], word: "CRANE", wallets: [A] });
    // no fee to pay at all (none set) is not "paid" either
    fee = null;
    expect((await PUT(put({ word: "CRANE", on: true }))).status).toBe(409);
    // paid: in it goes, and so does a second word on the same one case
    fee = { paid: true };
    expect((await PUT(put({ word: "CRANE", on: true }))).status).toBe(200);
    expect((await PUT(put({ word: "VIVID", on: true }))).status).toBe(200);
    expect([...store.get(A)!.keys()]).toEqual(["CRANE", "VIVID"]);
    // asking again for the word already in one is fine, and changes nothing
    expect((await PUT(put({ word: "CRANE", on: true }))).status).toBe(200);
    expect([...store.get(A)!.keys()]).toEqual(["CRANE", "VIVID"]);
  });

  it("takes a word out without asking about the case or the fee", async () => {
    const { PUT } = await import("@/app/api/cases/route");
    bought = 1;
    await PUT(put({ word: "CRANE", on: true }));
    askedFor.length = 0;
    feeAsked.length = 0;
    bought = 0;
    fee = "down";
    expect((await PUT(put({ word: "CRANE", on: false }))).status).toBe(200);
    expect([askedFor, feeAsked]).toEqual([[], []]);
    expect(store.get(A)!.size).toBe(0);
  });

  it("asks of the whole profile, and saves under the profile", async () => {
    const { PUT } = await import("@/app/api/cases/route");
    session = B; // a second wallet of the profile A heads
    accountWallets = [A, B];
    bought = 1;
    expect((await PUT(put({ word: "crane", on: true }))).status).toBe(200);
    expect(askedFor[0].slice().sort()).toEqual([A, B].sort());
    expect(feeAsked[0].wallets.slice().sort()).toEqual([A, B].sort());
    expect(feeAsked[0].word).toBe("CRANE");
    expect(setCalls[0]).toEqual({ profile: A, word: "CRANE", on: true });
  });

  it("gives no case on a guess: a wardrobe or a fee that can't be read refuses", async () => {
    const { PUT } = await import("@/app/api/cases/route");
    bought = "down";
    let res = await PUT(put({ word: "CRANE", on: true }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: "try_again" });
    bought = 1;
    fee = "down";
    res = await PUT(put({ word: "CRANE", on: true }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: "try_again" });
    expect(setCalls).toEqual([]);
  });

  it("refuses free text, a missing choice, and anything that isn't a dictionary word", async () => {
    const { PUT } = await import("@/app/api/cases/route");
    bought = 5;
    for (const body of [{ word: "NOTAWORDX", on: true }, { word: "CRANE" }, { word: "CRANE", on: "yes" }, { on: true }, null, { word: 7, on: true }]) {
      expect((await PUT(put(body))).status, JSON.stringify(body)).toBe(400);
    }
    expect(setCalls).toEqual([]);
  });

  it("answers not_configured before the table exists", async () => {
    const { GET, PUT } = await import("@/app/api/cases/route");
    missingTable = true;
    bought = 1;
    expect((await GET(new Request(`http://localhost/api/cases?wallets=${A}`))).status).toBe(503);
    expect((await PUT(put({ word: "CRANE", on: true }))).status).toBe(503);
  });

  it("stores the one style of case there is", () => {
    expect(CASE_STYLE).toBe("slab");
  });
});
