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
export const REFERRAL_SEEN_PREFIX = "referral:seen:";
const REFERRAL_SEEN_PREFIX_END = "referral:seen;";

export interface ReferralRecord {
  referrer: string;
  invitee: string;
  via: string;
  claimedAt: string;
}

export interface ReferralSightingRecord {
  referrer: string;
  invitee: string;
  via: string;
  seenAt: string;
}

export function referralKey(inviteeAccount: string): string {
  return `${REFERRAL_PREFIX}${inviteeAccount.toLowerCase()}`;
}

export function referralSeenKey(inviteeAccount: string): string {
  return `${REFERRAL_SEEN_PREFIX}${inviteeAccount.toLowerCase()}`;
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
 * Record an unsigned, first-touch `?ref=` wallet-connect sighting (`referral:seen:<account>`).
 * Never overwrites an existing sighting or verified referral, and never counts toward Town Crier.
 */
export async function recordReferralSighting(
  inviteeAccount: string,
  referrerAccount: string,
  via: string,
  now = new Date(),
): Promise<ClaimReferralResult> {
  const invitee = inviteeAccount.toLowerCase();
  const referrer = referrerAccount.toLowerCase();
  if (!invitee || !referrer || invitee === referrer) return "self";

  const [existing, reverseVerified, reverseSeen] = await Promise.all([
    readValue(referralKey(invitee)),
    readValue(referralKey(referrer)),
    readValue(referralSeenKey(referrer)),
  ]);
  if (!existing.ok || !reverseVerified.ok || !reverseSeen.ok) return "unavailable";
  if (existing.value !== null) return "already_claimed";
  // A verified referral on `referrer` supersedes any earlier connect-only sighting, so only check
  // the effective reverse referrer for an A <-> B cycle.
  const activeReverse = reverseVerified.value ?? reverseSeen.value;
  if (activeReverse && typeof activeReverse === "object") {
    const rev = activeReverse as Partial<ReferralRecord>;
    if (typeof rev.referrer === "string" && rev.referrer.toLowerCase() === invitee) {
      return "cycle";
    }
  }

  const record: ReferralSightingRecord = {
    referrer,
    invitee,
    via,
    seenAt: now.toISOString(),
  };
  const swapped = await swapValue(referralSeenKey(invitee), 0, record, null);
  if (swapped === "swapped") return "claimed";
  if (swapped === "lost") return "already_claimed";
  return "unavailable";
}

/** Return true if any wallet in `accounts` already has a verified referral or a referral sighting. */
export async function hasAnyReferralRecord(accounts: string | readonly string[]): Promise<boolean | null> {
  const list = [...new Set((typeof accounts === "string" ? [accounts] : accounts).map((a) => a.toLowerCase()))];
  if (list.length === 0) return false;
  const reads = await Promise.all(
    list.flatMap((acct) => [readValue(referralKey(acct)), readValue(referralSeenKey(acct))]),
  );
  if (reads.some((r) => !r.ok)) return null;
  return reads.some((r) => r.ok && r.value !== null);
}

/** Read every verified referral row (`referral:by:*`) for the operator console. */
export async function allVerifiedReferrals(): Promise<ReferralRecord[]> {
  try {
    const rows = await getDb()
      .select({ value: appValues.value })
      .from(appValues)
      .where(and(gte(appValues.key, REFERRAL_PREFIX), lt(appValues.key, REFERRAL_PREFIX_END)));
    const out: ReferralRecord[] = [];
    for (const r of rows) {
      if (!r.value || typeof r.value !== "object") continue;
      const rec = r.value as Partial<ReferralRecord>;
      if (
        typeof rec.referrer === "string" &&
        typeof rec.invitee === "string" &&
        typeof rec.via === "string" &&
        typeof rec.claimedAt === "string"
      ) {
        out.push({
          referrer: rec.referrer.toLowerCase(),
          invitee: rec.invitee.toLowerCase(),
          via: rec.via,
          claimedAt: rec.claimedAt,
        });
      }
    }
    return out;
  } catch (err) {
    if (isMissingTable(err)) return [];
    throw err;
  }
}

/** Read every unverified connect-time referral sighting (`referral:seen:*`) for the operator console. */
export async function allReferralSightings(): Promise<ReferralSightingRecord[]> {
  try {
    const rows = await getDb()
      .select({ value: appValues.value })
      .from(appValues)
      .where(and(gte(appValues.key, REFERRAL_SEEN_PREFIX), lt(appValues.key, REFERRAL_SEEN_PREFIX_END)));
    const out: ReferralSightingRecord[] = [];
    for (const r of rows) {
      if (!r.value || typeof r.value !== "object") continue;
      const rec = r.value as Partial<ReferralSightingRecord>;
      if (
        typeof rec.referrer === "string" &&
        typeof rec.invitee === "string" &&
        typeof rec.via === "string" &&
        typeof rec.seenAt === "string"
      ) {
        out.push({
          referrer: rec.referrer.toLowerCase(),
          invitee: rec.invitee.toLowerCase(),
          via: rec.via,
          seenAt: rec.seenAt,
        });
      }
    }
    return out;
  } catch (err) {
    if (isMissingTable(err)) return [];
    throw err;
  }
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
