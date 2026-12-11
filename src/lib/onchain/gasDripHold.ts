/**
 * Who may get test ETH for gas, and when (decisions.md #134, #135): once a week per Farcaster
 * account, or per wallet signed in on its own, and at most `GAS_DRIP_DAILY_CAP` Farcaster drips and
 * `GAS_DRIP_WALLET_DAILY_CAP` wallet drips a day, each counted apart, so the relayer's ETH (which
 * also pays every relayed reveal) can't be drained by a burst, and wallets can't use up the
 * Farcaster testers' day.
 *
 * Held in Upstash Redis. The hold is taken BEFORE the send (SET NX), so two requests at once can't
 * both send; it is given back only when nothing was broadcast. Unknown is not no: with Redis unset,
 * or a read or write that fails, the answer is "unavailable" and the route refuses. The rate limits
 * (lib/ratelimit) fail open, so they can't be what stops a second drip.
 *
 * Only the Farcaster account's number or the wallet's address is kept (the key; its value is a
 * plain 1), for `GAS_DRIP_HOLD_DAYS` days, and the privacy policy imports that period.
 */
import { getRedis } from "@/lib/redis";

/** How long a Farcaster account or a wallet waits before it can get test ETH again (the privacy policy imports it). */
export const GAS_DRIP_HOLD_DAYS = 7;
/** The most drips to Farcaster sign-ins in one UTC day, across everyone. */
export const GAS_DRIP_DAILY_CAP = 50;
/**
 * The most drips to wallet sign-ins in one UTC day, across everyone (decisions.md #135). Wallets
 * cost nothing to make, so this count, not the weekly hold, is what bounds that path.
 */
export const GAS_DRIP_WALLET_DAILY_CAP = 25;

const HOLD_SECONDS = GAS_DRIP_HOLD_DAYS * 86_400;
/**
 * Twice the route's `maxDuration` (60 s): the platform ends a request before its lock can expire,
 * so a slow drip never runs without it (Bugbot on #605).
 */
export const GAS_DRIP_LOCK_SECONDS = 120;

export type DripHold = "ok" | "taken" | "full" | "unavailable";

/** Who a drip is held for: a Farcaster account, or a wallet signed in on its own. */
export type DripSubject = { kind: "fid"; fid: number } | { kind: "wallet"; wallet: string };

export const dripHoldKey = (chainId: number, s: DripSubject) =>
  s.kind === "fid" ? `gasdrip:fid:${chainId}:${s.fid}` : `gasdrip:wallet:${chainId}:${s.wallet.toLowerCase()}`;
/** Today's count of drips of one kind (Farcaster's key is the one #134 started with). */
export const dripDayKey = (chainId: number, kind: DripSubject["kind"], now = new Date()) =>
  `gasdrip:${kind === "fid" ? "day" : "wday"}:${chainId}:${now.toISOString().slice(0, 10)}`;
export const dripLockKey = (chainId: number) => `gasdrip:lock:${chainId}`;
const dailyCap = (kind: DripSubject["kind"]) => (kind === "fid" ? GAS_DRIP_DAILY_CAP : GAS_DRIP_WALLET_DAILY_CAP);

/**
 * Take this account's or wallet's hold and one of today's drips of its kind. "ok": send now, and
 * call `releaseGasDrip` if nothing is broadcast. "taken": it had one within the week. "full":
 * today's drips of its kind are gone (nothing is held then).
 */
export async function holdGasDrip(chainId: number, subject: DripSubject, now = new Date()): Promise<DripHold> {
  const redis = getRedis();
  if (!redis) return "unavailable";
  const holdKey = dripHoldKey(chainId, subject);
  try {
    if ((await redis.set(holdKey, 1, { nx: true, ex: HOLD_SECONDS })) === null) return "taken";
  } catch (err) {
    console.error("[faucet/gas] couldn't hold the drip:", String((err as Error)?.message ?? err).slice(0, 120));
    return "unavailable";
  }
  const dayKey = dripDayKey(chainId, subject.kind, now);
  try {
    const n = await redis.incr(dayKey);
    if (n === 1) await redis.expire(dayKey, 2 * 86_400);
    if (n > dailyCap(subject.kind)) {
      await releaseGasDrip(chainId, subject, now);
      return "full";
    }
    return "ok";
  } catch (err) {
    console.error("[faucet/gas] couldn't count today's drips:", String((err as Error)?.message ?? err).slice(0, 120));
    await redis.del(holdKey).catch(() => {});
    return "unavailable";
  }
}

/** Give back a hold whose drip was never broadcast: it may ask again, and the day's count drops. */
export async function releaseGasDrip(chainId: number, subject: DripSubject, now = new Date()): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  await Promise.all([
    redis.del(dripHoldKey(chainId, subject)).catch(() => {}),
    redis.decr(dripDayKey(chainId, subject.kind, now)).catch(() => {}),
  ]);
}

/**
 * One drip at a time across every server (Bugbot on #605): the relayer's balance is read and the
 * reserve checked under this lock, so two drips at once can't both pass the check and take the
 * relayer below the reserve that pays the reveals. The lock holds a token of its own, and only that
 * token releases it, so a request never frees a lock another request took. "busy" when another
 * drip holds it.
 */
export async function lockGasDrip(chainId: number): Promise<{ token: string } | "busy" | "unavailable"> {
  const redis = getRedis();
  if (!redis) return "unavailable";
  const token = crypto.randomUUID();
  try {
    return (await redis.set(dripLockKey(chainId), token, { nx: true, ex: GAS_DRIP_LOCK_SECONDS })) === null ? "busy" : { token };
  } catch (err) {
    console.error("[faucet/gas] couldn't take the drip lock:", String((err as Error)?.message ?? err).slice(0, 120));
    return "unavailable";
  }
}

/** Delete the key only while it still holds this token, in one step on the Redis server. */
const RELEASE_IF_MINE = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

/** Let the next drip go, if this request still holds the lock. Left to expire instead while a drip may still be landing. */
export async function unlockGasDrip(chainId: number, token: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  await redis.eval(RELEASE_IF_MINE, [dripLockKey(chainId)], [token]).catch(() => {});
}
