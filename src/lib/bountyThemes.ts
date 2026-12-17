/**
 * Pure helpers for player-voted / operator-scheduled weekly bounty theme overrides.
 *
 * Stored per network in `app_values` under `bounty.theme.overrides:<chainId>` as a map of
 * `String(period) -> themeIdx` (index into `THEMES`).
 *
 * Integrity rule:
 * - Only FUTURE periods (`period > currentBountyPeriod(now)`) may be edited or cleared.
 *   Once a bounty week starts (Thursday 00:00 UTC), its theme is locked so players who staked
 *   words for that week can never have the theme changed mid-flight.
 */
import { DEFAULT_PARAMS } from "./params";
import { THEMES, themeForPeriod } from "./themes";

const DAY_MS = 86_400_000;
const MAX_FUTURE_PERIODS = 52;

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export type BountyThemeOverrides = Record<string, number>;

/** Per-chain `app_values` key so Base Sepolia and Base Mainnet stay isolated. */
export function bountyThemeOverridesKey(chainId: number): string {
  return `bounty.theme.overrides:${chainId}`;
}

/** Current weekly bounty period index (`floor(utcDay / periodDays)`). */
export function currentBountyPeriod(
  nowMs: number = Date.now(),
  periodDays: number = DEFAULT_PARAMS.bounty.periodDays,
): number {
  return Math.floor(Math.floor(nowMs / DAY_MS) / periodDays);
}

/** Whether an operator is allowed to set or clear a theme override for `period`. */
export function canEditBountyPeriod(
  period: number,
  nowMs: number = Date.now(),
  periodDays: number = DEFAULT_PARAMS.bounty.periodDays,
): boolean {
  const cur = currentBountyPeriod(nowMs, periodDays);
  return Number.isInteger(period) && period > cur && period <= cur + MAX_FUTURE_PERIODS;
}

/** Parse and sanitize a stored JSON map of `period -> themeIdx`. */
export function parseBountyThemeOverrides(raw: unknown): BountyThemeOverrides {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: BountyThemeOverrides = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d+$/.test(k)) continue;
    const period = Number(k);
    if (!Number.isSafeInteger(period) || period < 0) continue;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v >= THEMES.length) continue;
    out[String(period)] = v;
  }
  return out;
}

/** Resolve the effective `THEMES` index for `period`, preferring a valid override over the default rotation. */
export function resolveThemeForPeriod(
  period: number,
  overrides?: Readonly<BountyThemeOverrides> | null,
): number {
  const hit = overrides?.[String(period)];
  if (typeof hit === "number" && Number.isInteger(hit) && hit >= 0 && hit < THEMES.length) {
    return hit;
  }
  return themeForPeriod(period);
}

/** Validate an admin edit to set (`themeIdx` = 0..THEMES.length-1) or clear (`themeIdx` = null) a future period. */
export function validateBountyThemeOverride(
  raw: unknown,
  nowMs: number = Date.now(),
): { ok: true; period: number; themeIdx: number | null } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Invalid request payload." };
  const obj = raw as Record<string, unknown>;
  const period = typeof obj.period === "number" ? obj.period : Number(obj.period);
  if (!Number.isInteger(period) || period < 0) return { ok: false, error: "Invalid bounty week." };
  const cur = currentBountyPeriod(nowMs);
  if (period <= cur) {
    return { ok: false, error: "Only future bounty weeks can be changed (the current week is locked)." };
  }
  if (period > cur + MAX_FUTURE_PERIODS) {
    return { ok: false, error: "Bounty week is too far in the future." };
  }
  if (obj.themeIdx === null || obj.themeIdx === undefined || obj.themeIdx === "") {
    return { ok: true, period, themeIdx: null };
  }
  const themeIdx = typeof obj.themeIdx === "number" ? obj.themeIdx : Number(obj.themeIdx);
  if (!Number.isInteger(themeIdx) || themeIdx < 0 || themeIdx >= THEMES.length) {
    return { ok: false, error: "Pick a valid bounty theme." };
  }
  return { ok: true, period, themeIdx };
}

/** Match a poll option label back to a `THEMES` index (exact match on `name` or `short`, case-insensitive). */
export function matchThemeByLabel(label: string): number | null {
  const clean = label.trim().toLowerCase();
  if (!clean) return null;
  const idx = THEMES.findIndex((t) => t.name.toLowerCase() === clean || t.short.toLowerCase() === clean);
  return idx >= 0 ? idx : null;
}

/** Human-readable UTC date range for a weekly bounty period (Thursday 00:00 UTC .. Wednesday 23:59 UTC). */
export function periodDateRange(
  period: number,
  periodDays: number = DEFAULT_PARAMS.bounty.periodDays,
): { startIso: string; endIso: string; label: string } {
  const start = new Date(period * periodDays * DAY_MS);
  const end = new Date((period * periodDays + periodDays - 1) * DAY_MS);
  const fmt = (d: Date) => `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  const startIso = start.toISOString().slice(0, 10);
  const endIso = end.toISOString().slice(0, 10);
  return { startIso, endIso, label: `${fmt(start)} to ${fmt(end)}` };
}

/**
 * Curated 4-week opening-month bounty poll slates (4 distinct, balanced themes per week, zero repeats).
 * Used as 1-tap presets in the operator console's Poll Composer.
 */
export const BOUNTY_POLL_SLATES: readonly { label: string; indices: readonly number[] }[] = [
  { label: "Week 1 slate", indices: [0, 9, 2, 6] },   // Rare letter, Bookends, -ING, 3+ vowels
  { label: "Week 2 slate", indices: [5, 7, 8, 10] },  // Adjacent doubles, One vowel, -ER, Starts with S
  { label: "Week 3 slate", indices: [14, 11, 4, 17] }, // C and H, K or W, Ends in Y, No A or E
  { label: "Week 4 slate", indices: [15, 13, 18, 19] }, // Two consonants, Vowel pair, V or F, -AL/-EL/-LE
];
