/**
 * Postgres persistence for weekly bounty theme overrides (`app_values`, key `bounty.theme.overrides:<chainId>`).
 *
 * - `readBountyThemeOverridesStrict` returns `{}` when no row exists or before migration 0026,
 *   and THROWS on any real DB failure so the keeper never opens a bounty epoch with the wrong theme.
 * - `setBountyThemeOverride` uses optimistic `swapValue` retries so concurrent admin updates never
 *   overwrite each other.
 */
import {
  bountyThemeOverridesKey,
  checkBountyThemeCooldown,
  parseBountyThemeOverrides,
  type BountyThemeOverrides,
} from "@/lib/bountyThemes";
import { isCampaignConfigured } from "./client";
import { readValue, swapValue } from "./appValues";

export interface BountyThemeStoreRead {
  ready: true | "no_table" | "unread";
  overrides: BountyThemeOverrides;
  saved: { by: string | null; at: string } | null;
}

/** Read overrides for admin display (never throws; distinguishes missing table from transient DB error). */
export async function readBountyThemeStore(chainId: number): Promise<BountyThemeStoreRead> {
  if (!isCampaignConfigured()) {
    return { ready: "no_table", overrides: {}, saved: null };
  }
  const res = await readValue(bountyThemeOverridesKey(chainId));
  if (!res.ok) {
    return { ready: res.missing ? "no_table" : "unread", overrides: {}, saved: null };
  }
  const overrides = parseBountyThemeOverrides(res.value);
  const saved = res.updatedAt ? { by: res.updatedBy, at: res.updatedAt.toISOString() } : null;
  return { ready: true, overrides, saved };
}

/**
 * Strict read for the keeper, `/api/bounty-themes`, and rollover announcements:
 * returns `{}` when unconfigured or no overrides exist, and THROWS on a DB error so callers
 * fail closed rather than silently falling back to the un-overridden rotation.
 */
export async function readBountyThemeOverridesStrict(chainId: number): Promise<BountyThemeOverrides> {
  if (!isCampaignConfigured()) return {};
  const res = await readValue(bountyThemeOverridesKey(chainId));
  if (!res.ok) {
    if (res.missing) return {};
    throw new Error(`bounty theme overrides unavailable (chain ${chainId})`);
  }
  return parseBountyThemeOverrides(res.value);
}

/** Atomically set or clear (`themeIdx === null`) one future period's override using `swapValue`. */
export async function setBountyThemeOverride(
  chainId: number,
  period: number,
  themeIdx: number | null,
  by: string | null,
): Promise<{ ok: true; overrides: BountyThemeOverrides } | { ok: false; error: string; status: number }> {
  if (!isCampaignConfigured()) {
    return { ok: false, error: "Database is not configured.", status: 503 };
  }
  const key = bountyThemeOverridesKey(chainId);
  for (let attempt = 0; attempt < 3; attempt++) {
    const cur = await readValue(key);
    if (!cur.ok) {
      return {
        ok: false,
        error: cur.missing
          ? "The settings table isn’t there yet: migration 0026 is owed."
          : "Couldn’t read the bounty schedule. Try again.",
        status: 503,
      };
    }
    const current = parseBountyThemeOverrides(cur.value);
    const cooldownCheck = checkBountyThemeCooldown(period, themeIdx, current);
    if (!cooldownCheck.ok) {
      return { ok: false, error: cooldownCheck.error, status: 400 };
    }
    const next: BountyThemeOverrides = { ...current };
    if (themeIdx === null) {
      delete next[String(period)];
    } else {
      next[String(period)] = themeIdx;
    }
    const swapped = await swapValue(key, cur.rev, next, by);
    if (swapped === "swapped") return { ok: true, overrides: next };
    if (swapped === "unavailable") {
      return { ok: false, error: "Couldn’t save the bounty schedule. Try again.", status: 503 };
    }
  }
  return { ok: false, error: "Another admin edited the bounty schedule at the same time. Try again.", status: 409 };
}
