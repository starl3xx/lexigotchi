/**
 * One free snack a day per IDENTITY, on top of the contract's one a day per profile (decisions.md
 * #119; the owner, 2026-12-03, "yes" to "should a free snack need a linked account, as the daily
 * letter does?").
 *
 * The contract caps the snack per profile (`Staking.freeSnackDayPlusOne[profile]`), and a profile is
 * whatever the server names. The daily letter is capped per identity instead (`Letters.dailyUsed[key]`),
 * so one Farcaster account vouching for many profiles still gets one letter. A Farcaster account can
 * vouch for many profiles: it counts for any wallet it verified, and for any wallet whose own profile
 * session rides along (lib/onchain/freeIdentity.ts). So before it signs, the route holds the day's
 * snack for (identity key, day) here: the first profile wins, the same profile asking again is a
 * re-issue, and another profile is refused for the day.
 *
 * Held in Upstash Redis for two days (a day's key is useless after it). Unknown is not no: with Redis
 * unset, or a write or read that fails, the answer is "unavailable" and the route refuses, so the
 * wake is paid ($0.02) rather than a second free one signed.
 */
import { getRedis } from "@/lib/redis";

/** How long a day's hold is kept (the privacy policy imports it). */
export const SNACK_HOLD_DAYS = 2;
const HOLD_SECONDS = SNACK_HOLD_DAYS * 86_400;

export type SnackHold = "ok" | "taken" | "unavailable";

export const snackHoldKey = (a: { chainId: number; staking: string; day: number; key: bigint }) =>
  `snack:who:${a.chainId}:${a.staking.toLowerCase()}:${a.day}:${a.key}`;

/** Hold today's free snack for this identity on this profile: "ok" when it is this profile's. */
export async function holdSnackIdentity(a: { chainId: number; staking: string; day: number; key: bigint; profile: string }): Promise<SnackHold> {
  const redis = getRedis();
  if (!redis) return "unavailable";
  const k = snackHoldKey(a);
  const mine = a.profile.toLowerCase();
  try {
    if ((await redis.set(k, mine, { nx: true, ex: HOLD_SECONDS })) !== null) return "ok";
    const holder = await redis.get<string>(k);
    if (holder === null || holder === undefined) return "unavailable"; // expired between the two calls: ask again
    return String(holder).toLowerCase() === mine ? "ok" : "taken";
  } catch (err) {
    console.error("[care/free] couldn't hold the snack for its identity:", String((err as Error)?.message ?? err).slice(0, 120));
    return "unavailable";
  }
}

/**
 * Read-only mirror of `holdSnackIdentity` for `GET /api/care/free-snack`:
 * - `"unavailable"` when Redis is unset or errors (matches `holdSnackIdentity`, which refuses
 *   so the wake is charged — never tell the UI `"available"` when POST would refuse).
 * - `"taken"` when ANOTHER profile holds today's key for this identity.
 * - `"ok"` when unclaimed or held by `profile` itself (same profile can re-issue until spent
 *   onchain, at which point `Staking.freeSnackDayPlusOne[profile]` already marks it used).
 */
export async function peekSnackIdentity(a: {
  chainId: number;
  staking: string;
  day: number;
  key: bigint;
  profile: string;
}): Promise<SnackHold> {
  const redis = getRedis();
  if (!redis) return "unavailable";
  const mine = a.profile.toLowerCase();
  try {
    const holder = await redis.get<string>(snackHoldKey(a));
    if (holder === null || holder === undefined) return "ok";
    return String(holder).toLowerCase() === mine ? "ok" : "taken";
  } catch (err) {
    console.error("[care/free] couldn't read the snack hold for its identity:", String((err as Error)?.message ?? err).slice(0, 120));
    return "unavailable";
  }
}
