/**
 * Who may get test ETH for gas, and when (decisions.md #134): once a week per Farcaster account,
 * and at most `GAS_DRIP_DAILY_CAP` a day in all, so the relayer's ETH (which also pays every
 * relayed reveal) can't be drained by a burst.
 *
 * Held in Upstash Redis. The hold is taken BEFORE the send (SET NX), so two requests at once can't
 * both send; it is given back only when nothing was broadcast. Unknown is not no: with Redis unset,
 * or a read or write that fails, the answer is "unavailable" and the route refuses. The rate limits
 * (lib/ratelimit) fail open, so they can't be what stops a second drip.
 *
 * Only the Farcaster account's number is kept (the key; its value is a plain 1), for
 * `GAS_DRIP_HOLD_DAYS` days, and the privacy policy imports that period.
 */
import { getRedis } from "@/lib/redis";

/** How long a Farcaster account waits before it can get test ETH again (the privacy policy imports it). */
export const GAS_DRIP_HOLD_DAYS = 7;
/** The most drips in one UTC day, across everyone. */
export const GAS_DRIP_DAILY_CAP = 50;

const HOLD_SECONDS = GAS_DRIP_HOLD_DAYS * 86_400;

export type DripHold = "ok" | "taken" | "full" | "unavailable";

export const dripFidKey = (chainId: number, fid: number) => `gasdrip:fid:${chainId}:${fid}`;
export const dripDayKey = (chainId: number, now = new Date()) => `gasdrip:day:${chainId}:${now.toISOString().slice(0, 10)}`;

/**
 * Take this Farcaster account's hold and one of today's drips. "ok": send now, and call
 * `releaseGasDrip` if nothing is broadcast. "taken": this account had one within the week. "full":
 * today's drips are gone (nothing is held then).
 */
export async function holdGasDrip(chainId: number, fid: number, now = new Date()): Promise<DripHold> {
  const redis = getRedis();
  if (!redis) return "unavailable";
  const fidKey = dripFidKey(chainId, fid);
  try {
    if ((await redis.set(fidKey, 1, { nx: true, ex: HOLD_SECONDS })) === null) return "taken";
  } catch (err) {
    console.error("[faucet/gas] couldn't hold the drip:", String((err as Error)?.message ?? err).slice(0, 120));
    return "unavailable";
  }
  const dayKey = dripDayKey(chainId, now);
  try {
    const n = await redis.incr(dayKey);
    if (n === 1) await redis.expire(dayKey, 2 * 86_400);
    if (n > GAS_DRIP_DAILY_CAP) {
      await releaseGasDrip(chainId, fid, now);
      return "full";
    }
    return "ok";
  } catch (err) {
    console.error("[faucet/gas] couldn't count today's drips:", String((err as Error)?.message ?? err).slice(0, 120));
    await redis.del(fidKey).catch(() => {});
    return "unavailable";
  }
}

/** Give back a hold whose drip was never broadcast: the account may ask again, and the day's count drops. */
export async function releaseGasDrip(chainId: number, fid: number, now = new Date()): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  await Promise.all([
    redis.del(dripFidKey(chainId, fid)).catch(() => {}),
    redis.decr(dripDayKey(chainId, now)).catch(() => {}),
  ]);
}
