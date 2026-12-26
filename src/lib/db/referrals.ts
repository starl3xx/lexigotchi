/**
 * Database persistence for player referrals (`app_values`, zero migration required).
 *
 * Each invitee gets at most one immutable row under `referral:by:<inviteeAccount>` written via
 * `swapValue(key, 0, ...)` so first-touch attribution can never be overwritten and concurrent
 * requests stay atomic.
 */
import { and, gte, lt } from "drizzle-orm";
import { getDb } from "./client";
import { appValues } from "./schema";
import { isMissingTable } from "./profiles";
import { readValue, swapValue } from "./appValues";

export const REFERRAL_PREFIX = "referral:by:";
const REFERRAL_PREFIX_END = "referral:by;"; // ';' is ASCII 59, right after ':' (58)

export interface ReferralRecord {
  referrer: string;
  invitee: string;
  via: string;
  claimedAt: string;
}

export function referralKey(inviteeAccount: string): string {
  return `${REFERRAL_PREFIX}${inviteeAccount.toLowerCase()}`;
}

export type ClaimReferralResult = "claimed" | "already_claimed" | "self" | "cycle" | "unavailable";

/**
 * Attribute `inviteeAccount` to `referrerAccount`, once and immutably.
 * Guards against self-referrals (caller must pass canonical accounts) and direct 2-account cycles.
 */
export async function claimReferral(
  inviteeAccount: string,
  referrerAccount: string,
  via: string,
  now = new Date(),
): Promise<ClaimReferralResult> {
  const invitee = inviteeAccount.toLowerCase();
  const referrer = referrerAccount.toLowerCase();
  if (!invitee || !referrer || invitee === referrer) return "self";

  // Reject direct A <-> B mutual ping-pong referrals
  const reverse = await readValue(referralKey(referrer));
  if (!reverse.ok) return "unavailable";
  if (reverse.value && typeof reverse.value === "object") {
    const rev = reverse.value as Partial<ReferralRecord>;
    if (typeof rev.referrer === "string" && rev.referrer.toLowerCase() === invitee) {
      return "cycle";
    }
  }

  const record: ReferralRecord = {
    referrer,
    invitee,
    via,
    claimedAt: now.toISOString(),
  };
  const swapped = await swapValue(referralKey(invitee), 0, record, null);
  if (swapped === "swapped") return "claimed";
  if (swapped === "lost") return "already_claimed";
  return "unavailable";
}

/** Return the referrer canonical account for `inviteeAccount`, or null if none / unavailable. */
export async function referrerOf(inviteeAccount: string): Promise<string | null> {
  const res = await readValue(referralKey(inviteeAccount));
  if (!res.ok || !res.value || typeof res.value !== "object") return null;
  const rec = res.value as Partial<ReferralRecord>;
  return typeof rec.referrer === "string" ? rec.referrer.toLowerCase() : null;
}

/**
 * Return every distinct invitee canonical account attributed to any of `referrerWallets`
 * (handles wallet-link consolidation cleanly while excluding any wallet belonging to the referrer).
 */
export async function listReferredAccounts(referrerWallets: readonly string[]): Promise<string[]> {
  const mine = new Set(referrerWallets.map((w) => w.toLowerCase()));
  if (mine.size === 0) return [];
  try {
    const rows = await getDb()
      .select({ value: appValues.value })
      .from(appValues)
      .where(and(gte(appValues.key, REFERRAL_PREFIX), lt(appValues.key, REFERRAL_PREFIX_END)));
    const invitees = new Set<string>();
    for (const r of rows) {
      if (!r.value || typeof r.value !== "object") continue;
      const rec = r.value as Partial<ReferralRecord>;
      if (typeof rec.referrer !== "string" || typeof rec.invitee !== "string") continue;
      const ref = rec.referrer.toLowerCase();
      const inv = rec.invitee.toLowerCase();
      if (mine.has(ref) && !mine.has(inv)) {
        invitees.add(inv);
      }
    }
    return [...invitees];
  } catch (err) {
    if (isMissingTable(err)) return [];
    throw err;
  }
}
