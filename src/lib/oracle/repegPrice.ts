/**
 * The one price the price keeper may move money on (decisions.md #78): the pool's own price times
 * Chainlink's ETH (lib/oracle/onchainWordPrice), CHECKED against a second source: GeckoTerminal
 * (lib/oracle/wordPrice), or DexScreener (lib/oracle/dexScreener) when GeckoTerminal can't answer.
 *
 * The onchain read is the price: it is current, where GeckoTerminal's follows ETH only at the next
 * $WORD trade. The second source is the second opinion and the pool's depth: a wrong pool, a broken
 * feed, or a bad decimal shows as a disagreement, and then nothing moves. The tolerance is loose on
 * purpose (5%): GeckoTerminal lags ETH between trades, and a tight check would stop the keeper
 * whenever ETH moves between two $WORD trades. A real push of the pool moves every source, which is
 * why the plan also caps how far a price may move in a day (lib/keeper/repeg `dayCapBps`).
 */
import { fetchWordPrice } from "./wordPrice";
import { fetchDexScreener, type CrossCheck } from "./dexScreener";
import { readOnchainWordPrice, type OnchainWordPrice } from "./onchainWordPrice";
import type { LivePrice } from "@/lib/keeper/repeg";

/** How far apart the onchain price and the cross-check may be, in bps of the cross-check's price. */
export const AGREE_BPS = 500;

export type CheckedPrice =
  | { ok: true; live: LivePrice; onchainUsd: number; checkUsd: number; checkedBy: CrossCheck["source"] }
  | { ok: false; reason: "no_onchain_price" | "no_crosscheck" | "sources_disagree"; onchainUsd: number | null; checkUsd: number | null };

/** Pure: the checked price from the onchain read and a cross-check. */
export function checkedPrice(onchain: OnchainWordPrice | null, check: CrossCheck | null, agreeBps = AGREE_BPS): CheckedPrice {
  const checkUsd = check?.priceUsd ?? null;
  if (!onchain) return { ok: false, reason: "no_onchain_price", onchainUsd: null, checkUsd };
  if (!check || checkUsd == null) return { ok: false, reason: "no_crosscheck", onchainUsd: onchain.priceUsd, checkUsd: null };
  if (Math.abs(onchain.priceUsd - checkUsd) * 10_000 > checkUsd * agreeBps) {
    return { ok: false, reason: "sources_disagree", onchainUsd: onchain.priceUsd, checkUsd };
  }
  return {
    ok: true,
    live: { priceUsd: onchain.priceUsd, reserveUsd: check.reserveUsd, source: "onchain" },
    onchainUsd: onchain.priceUsd,
    checkUsd,
    checkedBy: check.source,
  };
}

/**
 * How old GeckoTerminal's answer may be and still count as a cross-check. Its reader keeps the last
 * good answer however old when a refresh fails (a 429, say), still labelled "geckoterminal": right
 * for a price on a page, wrong for a check that moves money (Bugbot on #368). Its cache lives a
 * minute, so two minutes is a fresh answer or one refresh missed.
 */
export const CROSS_CHECK_MAX_AGE_MS = 2 * 60_000;

/** GeckoTerminal first, if its answer is fresh; DexScreener when GeckoTerminal has no fresh, live answer. */
export async function readCrossCheck(
  deps: { gecko?: typeof fetchWordPrice; dex?: typeof fetchDexScreener; now?: () => number } = {},
): Promise<CrossCheck | null> {
  const gecko = await (deps.gecko ?? fetchWordPrice)();
  const age = gecko.fetchedAt === null ? Infinity : (deps.now ?? Date.now)() - gecko.fetchedAt;
  if (gecko.source === "geckoterminal" && age <= CROSS_CHECK_MAX_AGE_MS) {
    return { priceUsd: gecko.priceUsd, reserveUsd: gecko.reserveUsd, source: "geckoterminal" };
  }
  return (deps.dex ?? fetchDexScreener)();
}

/** Read the pool, the feed, and a cross-check now, and check them. */
export async function readRepegPrice(): Promise<CheckedPrice> {
  const [onchain, check] = await Promise.all([readOnchainWordPrice(), readCrossCheck()]);
  return checkedPrice(onchain, check);
}
