/**
 * Letters on sale are out of play (decisions.md #115). Client and server safe: no imports but types.
 *
 * A letter listing is a signed Seaport order: nothing moves until a buyer fills it, so the listed
 * letters stay in the seller's wallet, and the contracts let a claim or a roll take them like any
 * other letter. The listing then pauses with nothing to sell. The owner: "letters that are for sale
 * shouldn't be allowed for the user to use to make words (until/unless they're removed from sale)".
 * So the game holds them back from every word and roll until the player takes them off sale.
 */
import type { MyLetterListing } from "./types";

/** Letter ids: 0-25 lowercase a-z, 26-51 UPPERCASE A-Z. */
const LETTER_IDS = 52;

/**
 * What one wallet's own listings have unsold, per letter id, 52 counts (0-25 lowercase, 26-51
 * UPPERCASE). Pass only that wallet's listings. It can be MORE than the wallet holds: a paused
 * listing (the wallet holds none now) still claims the next one it gets, because the signed order
 * fills again by itself. So `unsold`, not `available` (which is capped by the balance, and 0 when
 * paused). `freeAcrossWallets` is the one place that reads `available`, for the other wallets.
 */
export function listedLetters(listings: readonly Pick<MyLetterListing, "letterId" | "unsold">[]): number[] {
  const listed = new Array<number>(LETTER_IDS).fill(0);
  for (const l of listings) {
    if (Number.isInteger(l.letterId) && l.letterId >= 0 && l.letterId < LETTER_IDS && l.unsold > 0) listed[l.letterId] += l.unsold;
  }
  return listed;
}

/** How many of what the wallet holds are on sale: `listed`, never more than `held`. For display ("1 on sale"). */
export function onSaleOf(held: readonly number[], listed: readonly number[] | undefined): number[] {
  return held.map((n, i) => Math.min(Math.max(0, n), listed?.[i] ?? 0));
}

/**
 * What the wallet can play with: `held` less what its listings have unsold, letter by letter,
 * never below 0. Counts of one case (26) or of all 52, the same shape for both.
 */
export function lessForSale(held: readonly number[], listed: readonly number[] | undefined): number[] {
  if (!listed) return held.slice();
  return held.map((n, i) => Math.max(0, n - (listed[i] ?? 0)));
}

/**
 * The player's letters across all their wallets that the game lets them play (the Dictionary's
 * `all`), 52 counts: the connected wallet's (`here`) less its listings' unsold (`hereListed`), plus
 * the other wallets' (`union` − `here`) less what their listings can sell now. For the other
 * wallets that is `available`, which the server caps by that wallet's own balance, so a paused
 * listing in one wallet never hides another wallet's copies (Bugbot on #553). Subtracting every
 * wallet's unsold from the union would: `lessForSale` floors per letter, not per wallet.
 */
export function freeAcrossWallets(
  union: readonly number[],
  here: readonly number[],
  hereListed: readonly number[] | undefined,
  otherListings: readonly Pick<MyLetterListing, "letterId" | "available">[],
): number[] {
  const others = union.map((n, i) => Math.max(0, n - (here[i] ?? 0)));
  const otherSale = new Array<number>(LETTER_IDS).fill(0);
  for (const l of otherListings) {
    if (Number.isInteger(l.letterId) && l.letterId >= 0 && l.letterId < LETTER_IDS && l.available > 0) otherSale[l.letterId] += l.available;
  }
  const hereFree = lessForSale(here, hereListed);
  const othersFree = lessForSale(others, otherSale);
  return union.map((_, i) => (hereFree[i] ?? 0) + (othersFree[i] ?? 0));
}

/**
 * The letters `word` needs, in the cases named (true = UPPERCASE), that the wallet holds but has on
 * sale: what the player would take off sale to spell it. Letter ids, each once, in word order.
 * Empty when the word is short of letters the wallet doesn't hold at all (nothing on sale to blame).
 * `held` and `listed` (listedLetters) are 52 counts.
 */
export function onSaleBlocking(word: string, cases: readonly boolean[], held: readonly number[], listed: readonly number[]): number[] {
  const need = new Map<number, number>();
  const order: number[] = [];
  [...word.toUpperCase()].forEach((ch, k) => {
    const id = ch.charCodeAt(0) - 65 + (cases[k] ? 26 : 0);
    if (!need.has(id)) order.push(id);
    need.set(id, (need.get(id) ?? 0) + 1);
  });
  const short = order.filter((id) => (need.get(id) ?? 0) > (held[id] ?? 0) - (listed[id] ?? 0));
  if (short.some((id) => (need.get(id) ?? 0) > (held[id] ?? 0))) return [];
  return short;
}

/** A letter as the game writes it: lowercase a-z for 0-25, UPPERCASE A-Z for 26-51. */
const label = (id: number) => (id >= 26 ? String.fromCharCode(65 + id - 26) : String.fromCharCode(97 + id));
/** "w", "w and N", "w, N, and E" (the Oxford comma, the house style). */
export const letterNames = (ids: readonly number[]) => {
  const l = ids.map(label);
  return l.length < 3 ? l.join(" and ") : `${l.slice(0, -1).join(", ")}, and ${l[l.length - 1]}`;
};

/**
 * Why a word or a roll can't use these letters, and what to do: "Your z is for sale. Take it off
 * sale on the Market to spell BLAZE." `doing`: "spell BLAZE", "roll it", "roll them".
 */
export function onSaleLine(ids: readonly number[], doing: string): string {
  if (ids.length === 0) return "";
  const one = ids.length === 1;
  return `Your ${letterNames(ids)} ${one ? "is" : "are"} for sale. Take ${one ? "it" : "them"} off sale on the Market to ${doing}.`;
}

/** The letter ids on sale, UPPERCASE first then lowercase, A to Z: from 26 counts per case (forSaleLower / forSaleUpper). */
export function onSaleIds(lower: readonly number[], upper: readonly number[]): number[] {
  return [...upper.flatMap((c, i) => (c > 0 ? [i + 26] : [])), ...lower.flatMap((c, i) => (c > 0 ? [i] : []))];
}
