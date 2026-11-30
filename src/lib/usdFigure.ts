/**
 * A dollar figure beside a $WORD amount: "≈$1.00", always with "at current $WORD price" somewhere a
 * player can see it (starl3xx, 2026-11-29). It shows on the test network too: test $WORD is worth
 * nothing, but the price keeper holds every game price to its USD target at the real $WORD price
 * (decisions.md #78), so a pack's 3.9M test $WORD is what $1 of real $WORD buys. The figure says
 * what an amount is at that price, never that test $WORD has a value.
 *
 * Pure. Null, never a guess: no figure for an amount that isn't known, or without a LIVE price
 * (the peg cell starts at a constant from June), or with one older than `USD_STALE_MS` (the label
 * says "current").
 */
import { fmtUsdShort } from "./wordAmount";

/** The words every dollar figure in the game is read with. */
export const USD_NOTE = "at current $WORD price";

/** A live price older than this shows no figure: the oracle is read each minute, so this is several misses. */
export const USD_STALE_MS = 10 * 60_000;

export interface LivePrice {
  /** One $WORD in US dollars. */
  usd: number;
  /** When the oracle read it (ms). */
  fetchedAt: number;
}

/**
 * "≈$1.00" for a whole-$WORD amount at a live price, or null. Under a cent is "<$0.01" (a snack,
 * a cheap letter), never "≈$0.00"; nothing at all is "≈$0.00" (an empty pot is a real answer).
 */
export function approxUsd(word: number | null | undefined, price: LivePrice | null, now = Date.now()): string | null {
  if (word == null || !Number.isFinite(word) || word < 0) return null;
  if (!price || !(price.usd > 0) || !Number.isFinite(price.fetchedAt) || now - price.fetchedAt > USD_STALE_MS) return null;
  const usd = word * price.usd;
  if (usd > 0 && usd < 0.005) return "<$0.01";
  return `≈${fmtUsdShort(usd)}`;
}
