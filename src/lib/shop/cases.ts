/**
 * The plastic case (decisions.md #42, #90): a clear slab around a word's card, as graded cards are
 * kept, sold in the Shop (starl3xx, 2026-11-25: "a plastic case (like PSA-rated cards)... should be
 * able to rotate like the card does now"; then "the plastic case is SO COOL").
 *
 * **Bought once, then $1 in $WORD a word** (decisions.md #90; the owner, 2026-11-30: "a player buys
 * the slab from the shop for $5 USDC, then in order to equip it on one of their words, they pay a
 * one-time $1 fee in $WORD ... and they can do that on as many words as they want"). A word can go
 * in a case once two things are true: the profile HOLDS a case (the Cosmetics token, in any of its
 * wallets), and one of its wallets has paid that word's fee (ItemFees, read from the chain: never
 * stored here). After that the word goes in and out for free. A case is the player's, never the
 * word's: it comes off a word that leaves the profile, like its face, and shows only while the
 * profile still holds a case (`casesShown`).
 *
 * Pure, so the money rule is tested.
 */
import { availability, type ItemMeta, type RegistryItem } from "./rules";

/** What the status pill says while a case's fee is being paid (the action gate's label). */
export const CASE_FEE_LABEL = "Paying for a case";

/** The one style of case there is. A word's stored case names its style, so another can follow. */
export const CASE_STYLE = "slab";

/** Whether a Shop item is a case: its `shop_items` row says so. Nothing else is. */
export function isCaseItem(meta: ItemMeta | null | undefined): boolean {
  return !!meta && meta.kind === "case";
}

/** How many cases a wardrobe holds: `owned` is item id → how many the profile has bought. */
export function casesBought(owned: ReadonlyMap<number, number>, metaOf: (itemId: number) => ItemMeta | null | undefined): number {
  let n = 0;
  for (const [itemId, count] of owned) if (count > 0 && isCaseItem(metaOf(itemId))) n += count;
  return n;
}

/**
 * Whether the Shop sells this player a case (pure, tested): a case is bought ONCE (decisions.md #90;
 * the owner: "yes, one-time $5 per player"), since one case goes on any number of words and a
 * second gets the player nothing. "have" once the profile holds one; never sold on a guess while
 * what it holds isn't known (the same answers as a face's, lib/shop/scenes `sceneSale`). With no
 * wallet at all (`wallets`: the profile's, connected or linked) nothing is read and nothing is
 * held: that is an answer, so the visitor is asked to connect.
 */
export function caseSale(a: { held: number | null; checking: boolean; wallets: number }): "have" | "sell" | "checking" | "unknown" {
  if (a.wallets === 0) return "sell";
  if (a.held !== null && a.held > 0) return "have";
  if (a.held !== null) return "sell";
  return a.checking ? "checking" : "unknown";
}

/** The case that can be bought right now (the cheapest, when two items sell one), or null. */
export function caseOnSale<T extends RegistryItem>(items: readonly T[], metaOf: (itemId: number) => ItemMeta | null | undefined, nowSec: number): T | null {
  let best: T | null = null;
  for (const item of items) {
    if (!isCaseItem(metaOf(item.id)) || availability(item, nowSec) !== "on_sale") continue;
    if (!best || item.priceUsdc < best.priceUsdc) best = item;
  }
  return best;
}

/**
 * The words that SHOW a case, of the words the server lists (`held`: word → when it went in): all
 * of them while the profile holds a case, and all of them while that isn't known (unknown is not
 * "no": a failed read must not take a case off a card). None once the profile holds no case: the
 * case is the Cosmetics token, so a player who sold or sent theirs shows none (their words keep
 * their rows and their paid fees, and show again if a case comes back).
 */
export function casesShown(held: ReadonlyMap<string, number>, bought: number | null): Map<string, number> {
  return bought === 0 ? new Map() : new Map(held);
}

/** What the game knows about one player's cases, from three reads that may each be missing. */
export interface CasesState<T> {
  /** Every word the server lists in a case and when it went in, or null while that isn't known. */
  held: ReadonlyMap<string, number> | null;
  /** The words that show a case (`casesShown`). Empty while the list isn't known. */
  shown: ReadonlyMap<string, number>;
  /** How many cases the profile holds, or null while that isn't known. */
  bought: number | null;
  /** A case that can be bought now, or null. */
  onSale: T | null;
}

/**
 * Put the three reads together (pure, tested):
 * - `list`: the server's list of cased words. Undefined while loading, null when it failed.
 * - `shop`: the Shop's items. Missing, or `metaKnown` false (it couldn't say what its items are),
 *   means no case is known of: nothing is counted or offered.
 * - `wardrobe`: item id → how many the profile holds. Missing means the count isn't known.
 * **A read that is missing is never read as zero.** An unknown list is not "no words in cases"
 * (the game would offer to put in a word the server then refuses), and an unknown count is not
 * "no cases".
 */
export function casesState<T extends RegistryItem & { meta: ItemMeta | null }>(a: {
  list: ReadonlyMap<string, number> | null | undefined;
  shop: { paused: boolean; metaKnown: boolean; items: readonly T[] } | null | undefined;
  wardrobe: ReadonlyMap<number, number> | null | undefined;
  nowSec: number;
}): CasesState<T> {
  const shop = a.shop && a.shop.metaKnown ? a.shop : null;
  const metaOf = (id: number) => shop?.items.find((it) => it.id === id)?.meta ?? null;
  const bought = shop && a.wardrobe ? casesBought(a.wardrobe, metaOf) : null;
  const held = a.list ?? null;
  return {
    held,
    shown: held ? casesShown(held, bought) : new Map(),
    bought,
    onSale: shop && !shop.paused ? caseOnSale(shop.items, metaOf, a.nowSec) : null,
  };
}

/**
 * One word's case fee (ItemFees), read from the chain across every wallet of the profile. `paid`:
 * one of them paid it, so the word goes in and out for free. Otherwise the fee to pay: the case item
 * it is set on, its dollar price, and its $WORD at the peg now. Null while unknown, or where there is
 * no fee to pay (no ItemFees on this network, or no fee set on a case): nothing is offered then.
 */
export type CaseFee = { paid: true } | { paid: false; itemId: number; priceUsdc: bigint; quote: bigint };

/** What the Case button under an opened word offers. "none": there is no button. */
export type CaseOffer =
  | { kind: "none" }
  /** This word shows a case: it can be taken out, for free. */
  | { kind: "cased" }
  /** This word's fee is paid: it goes in for free. */
  | { kind: "put" }
  /** The profile holds a case, and this word's fee isn't paid yet: pay it, once, and it goes in. */
  | { kind: "pay"; itemId: number; priceUsdc: bigint; quote: bigint }
  /** The profile holds no case, and one can be bought now. */
  | { kind: "buy" };

/**
 * What to offer for one word (pure, tested). **Nothing on a guess:** while the list, the count, or
 * the word's fee isn't known there is no offer to put a word in, and nothing is sold. A word that
 * shows a case can always be taken out (that needs neither the count nor the fee).
 */
export function caseOffer(word: string, s: CasesState<unknown>, fee: CaseFee | null): CaseOffer {
  if (!s.held) return { kind: "none" };
  if (s.shown.has(word)) return { kind: "cased" };
  if (s.bought === null) return { kind: "none" };
  if (s.bought === 0) return s.onSale !== null ? { kind: "buy" } : { kind: "none" };
  if (!fee) return { kind: "none" };
  if (fee.paid) return { kind: "put" };
  return { kind: "pay", itemId: fee.itemId, priceUsdc: fee.priceUsdc, quote: fee.quote };
}
