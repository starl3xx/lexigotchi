/**
 * The price keeper's plan: which onchain prices to move, and to what, so each stays near its USD
 * target as the $WORD price moves (decisions.md "Launch decisions" #7, `RepegKeeper` on chain).
 * Since decisions.md #77 it runs every five minutes (`/api/cron/repeg`, the contracts' own
 * `REPEG_COOLDOWN`), so prices follow $WORD within about 1% and five minutes.
 *
 * Pure: it takes the live price and the contracts' current prices and returns the calls to make,
 * so every guard below is tested without a chain (tests/repeg.test.ts). The guards, in order:
 *   - A CHECKED price only (`source: "onchain"`: the pool's own price times Chainlink's ETH, which
 *     GeckoTerminal agrees with; lib/oracle/repegPrice.ts). One source alone, or the oracle's
 *     fallback constant, never moves money.
 *   - A liquidity floor. A thin pool's price is cheap to push; below the floor nothing moves.
 *   - Drift threshold (1%): smaller wiggles are not worth a transaction or a price change.
 *   - Never touch a zero price (the FREE daily). The contract refuses it anyway; we don't ask.
 *   - A ROLLING 24-HOUR CAP (25%): a price may move at most 25% away from what it was a day ago (the
 *     price before the window's first `Repegged` event, `dayRefs`). At one move every five minutes
 *     the contract's 20% band alone would let a pushed or broken price compound about 9× in an hour.
 *   - Clamp each move to the contract's own `maxMoveBps` (and the per-run policy cap), one bps
 *     inside the band, so the call can't revert `RepegTooLarge` on rounding. A big gap closes over
 *     several runs instead of in one jump.
 */
/** The priced items, as the game names them (state.tsx PriceItem). */
export type RepegItem = "pack" | "daily" | "roll" | "claim" | "snack" | "prestige" | "prestigeSnack";

export interface RepegPolicy {
  /** Minimum relative drift before a price moves, in bps. */
  driftBps: number;
  /** The off-chain cap per run, in bps (the onchain maxMoveBps also applies; the tighter wins). */
  policyCapBps: number;
  /** How far a price may be from its price 24 hours ago, in bps (`dayRefs`). */
  dayCapBps: number;
  /** Below this much $WORD in the pool (USD, the $WORD side: about half the pool's depth), the price
   *  is too easy to push: move nothing. $5K here is about a $10K pool. */
  minReserveUsd: number;
}

export const DEFAULT_POLICY: RepegPolicy = { driftBps: 100, policyCapBps: 2_500, dayCapBps: 2_500, minReserveUsd: 5_000 };

export interface LivePrice {
  priceUsd: number;
  reserveUsd: number | null;
  /**
   * "onchain": the pool × Chainlink price, which GeckoTerminal agreed with (lib/oracle/repegPrice).
   * Anything else (one source alone, or the fallback constant) moves nothing.
   */
  source: "onchain" | "geckoterminal" | "fallback";
}

/** One price as the chain holds it, plus its USD target. */
export interface PricePoint {
  item: RepegItem;
  currentWei: bigint;
  targetUsd: number;
}

export interface PriceMove {
  item: RepegItem;
  fromWei: bigint;
  toWei: bigint;
  /** True when the clamp stopped short of the target (the next run continues). */
  clamped: boolean;
}

export type RepegPlan =
  | { ok: true; moves: PriceMove[] }
  | { ok: false; reason: "fallback_price" | "unchecked_price" | "thin_liquidity" | "bad_price" };

/** Each price as it stood 24 hours ago, where it has moved since (the oldest `Repegged` in the window). */
export type DayRefs = Partial<Record<RepegItem, bigint>>;

const WEI = 10n ** 18n;
const BPS = 10_000n;

/** The $WORD amount (wei, whole tokens) that is `usd` at `priceUsd`. */
export function targetWei(usd: number, priceUsd: number): bigint {
  return BigInt(Math.round(usd / priceUsd)) * WEI;
}

export function planRepeg(
  live: LivePrice,
  points: readonly PricePoint[],
  maxMoveBps: number,
  policy: RepegPolicy = DEFAULT_POLICY,
  dayRefs: DayRefs = {},
): RepegPlan {
  if (live.source === "fallback") return { ok: false, reason: "fallback_price" };
  if (live.source !== "onchain") return { ok: false, reason: "unchecked_price" };
  if (!Number.isFinite(live.priceUsd) || live.priceUsd <= 0) return { ok: false, reason: "bad_price" };
  if (live.reserveUsd == null || live.reserveUsd < policy.minReserveUsd) return { ok: false, reason: "thin_liquidity" };

  // One bps inside the band: the contract reverts when delta * 10000 > current * maxMoveBps.
  const capBps = BigInt(Math.max(0, Math.min(maxMoveBps, policy.policyCapBps) - 1));
  const moves: PriceMove[] = [];
  for (const p of points) {
    if (p.currentWei === 0n || p.targetUsd <= 0) continue; // free stays free; on/off zero is owner-only
    if (capBps === 0n) continue; // repeg disabled onchain (maxMoveBps 0 or 1)
    const want = targetWei(p.targetUsd, live.priceUsd);
    if (want === 0n) continue;
    // The rolling day cap: a move toward the target stops dayCapBps from the price 24 hours ago. It
    // only ever LIMITS a move: a price already past the band (the window slid, or the owner set it)
    // is never moved away from its target toward the band.
    const ref = dayRefs[p.item] ?? p.currentWei;
    const dayRoom = (ref * BigInt(policy.dayCapBps)) / BPS;
    const top = ref + dayRoom > p.currentWei ? ref + dayRoom : p.currentWei;
    const bottom = ref - dayRoom < p.currentWei ? ref - dayRoom : p.currentWei;
    const target = want > p.currentWei ? (want < top ? want : top) : (want > bottom ? want : bottom);
    const delta = target > p.currentWei ? target - p.currentWei : p.currentWei - target;
    if (delta * BPS < p.currentWei * BigInt(policy.driftBps)) continue; // within the drift threshold
    const room = (p.currentWei * capBps) / BPS;
    const toWei = target > p.currentWei
      ? (target - p.currentWei > room ? p.currentWei + room : target)
      : (p.currentWei - target > room ? p.currentWei - room : target);
    if (toWei === p.currentWei) continue;
    moves.push({ item: p.item, fromWei: p.currentWei, toWei, clamped: toWei !== want });
  }
  return { ok: true, moves };
}
