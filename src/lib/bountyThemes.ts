/**
 * Pure helpers for player-voted / operator-scheduled weekly bounty theme overrides.
 *
 * Stored per network in `app_values` under `bounty.theme.overrides:<chainId>` as a map of
 * `String(period) -> themeIdx` (index into `THEMES`).
 *
 * Integrity rules:
 * - Only FUTURE periods (`period > currentBountyPeriod(now)`) may be edited or cleared.
 *   Once a bounty week starts (Thursday 00:00 UTC), its theme is locked so players who staked
 *   words for that week can never have the theme changed mid-flight.
 * - 6-week cooldown (`BOUNTY_THEME_COOLDOWN_WEEKS = 6`): once a theme runs in period `P`, it
 *   cannot be polled or locked again until `P + 7` (6 full weeks in between). If an un-overridden
 *   week's default rotation (`period % 20`) would collide with a theme from the prior 6 weeks,
 *   `resolveThemeForPeriod` deterministically shifts that week to a cooldown-safe theme outside
 *   both the prior 6 and next 6 default weeks so it never repeats or cascades.
 */
import { DEFAULT_PARAMS } from "./params";
import { THEMES, themeForPeriod } from "./themes";

const DAY_MS = 86_400_000;
const MAX_FUTURE_PERIODS = 52;

/** Minimum full weeks before a bounty theme may repeat (`P` -> earliest next run is `P + 7`). */
export const BOUNTY_THEME_COOLDOWN_WEEKS = 6;

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export type BountyThemeOverrides = Record<string, number>;

/**
 * Offsets tried when an un-overridden week's default rotation collides with a theme that ran
 * in the last `BOUNTY_THEME_COOLDOWN_WEEKS` weeks. Tries `7..19` before `1..6` so the shifted
 * theme stays outside the next 6 default weeks too and never triggers a cascade.
 */
const COOLDOWN_SHIFT_OFFSETS: readonly number[] = (() => {
  const n = THEMES.length;
  const out: number[] = [];
  for (let d = BOUNTY_THEME_COOLDOWN_WEEKS + 1; d < n; d++) out.push(d);
  for (let d = 1; d <= BOUNTY_THEME_COOLDOWN_WEEKS; d++) out.push(d);
  return out;
})();

/**
 * Near-duplicate theme pairs we avoid putting on the same 4-option ballot when suggesting a
 * fresh slate (still distinct themes in `THEMES`, just too similar to occupy two slots together).
 */
const SIMILAR_THEME_PAIRS: readonly (readonly [number, number])[] = [
  [1, 5],  // Has a repeated letter / Has adjacent double letters
  [3, 12], // Starts with a vowel / Ends in a vowel
  [6, 13], // Has three or more vowels / Has two vowels in a row
];

function validThemeIdx(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < THEMES.length;
}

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

/**
 * Next editable bounty week after a poll closes: if a poll closes during period `P`,
 * its winner can first take effect on period `P + 1` (since `P` is already active and locked).
 */
export function bountyPollTargetPeriod(
  closesAtMs: number,
  periodDays: number = DEFAULT_PARAMS.bounty.periodDays,
): number {
  return currentBountyPeriod(closesAtMs, periodDays) + 1;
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
    if (!validThemeIdx(v)) continue;
    out[String(period)] = v;
  }
  return out;
}

/**
 * Resolve the effective `THEMES` index for `period`:
 * - Uses the explicit override for `period` if valid.
 * - Otherwise falls back to `themeForPeriod(period)`, automatically shifting forward by a
 *   cooldown-safe offset if that default theme already ran in the prior 6 weeks (e.g. via an
 *   earlier player-voted override). Pure, causal (future overrides never alter past/active weeks),
 *   and `O(overrides)` even for large period numbers.
 */
export function resolveThemeForPeriod(
  period: number,
  overrides?: Readonly<BountyThemeOverrides> | null,
): number {
  if (!overrides) return themeForPeriod(period);
  const direct = overrides[String(period)];
  if (validThemeIdx(direct)) return direct;
  if (!Number.isInteger(period) || period < 0) return themeForPeriod(period);

  const ovPeriods: number[] = [];
  for (const [k, v] of Object.entries(overrides)) {
    if (!/^\d+$/.test(k) || !validThemeIdx(v)) continue;
    const p = Number(k);
    if (Number.isSafeInteger(p) && p >= 0 && p < period) ovPeriods.push(p);
  }
  if (ovPeriods.length === 0) return themeForPeriod(period);
  ovPeriods.sort((a, b) => a - b);

  const fillDefaultWindow = (startPeriod: number): number[] => {
    const win: number[] = [];
    const from = Math.max(0, startPeriod - BOUNTY_THEME_COOLDOWN_WEEKS);
    for (let j = from; j < startPeriod; j++) win.push(themeForPeriod(j));
    return win;
  };

  let p = ovPeriods[0];
  let ovIdx = 0;
  let recent = fillDefaultWindow(p);
  let cleanRun = 0;

  while (p <= period) {
    while (ovIdx < ovPeriods.length && ovPeriods[ovIdx] < p) ovIdx++;

    if (cleanRun >= BOUNTY_THEME_COOLDOWN_WEEKS) {
      const nextOv = ovIdx < ovPeriods.length ? ovPeriods[ovIdx] : period;
      const jumpTo = Math.min(period, nextOv);
      if (jumpTo === period) return themeForPeriod(period);
      p = jumpTo;
      recent = fillDefaultWindow(p);
      cleanRun = 0;
      continue;
    }

    const ov = overrides[String(p)];
    let chosen: number;
    if (validThemeIdx(ov)) {
      chosen = ov;
      cleanRun = 0;
    } else {
      const base = themeForPeriod(p);
      if (!recent.includes(base)) {
        chosen = base;
        cleanRun++;
      } else {
        chosen = base;
        for (const offset of COOLDOWN_SHIFT_OFFSETS) {
          const candidate = (base + offset) % THEMES.length;
          if (!recent.includes(candidate)) {
            chosen = candidate;
            break;
          }
        }
        cleanRun = 0;
      }
    }

    if (p === period) return chosen;
    recent.push(chosen);
    if (recent.length > BOUNTY_THEME_COOLDOWN_WEEKS) recent.shift();
    p++;
  }

  return themeForPeriod(period);
}

/** True when an un-overridden `period` shifted off `themeForPeriod(period)` to honor the 6-week cooldown. */
export function wasDefaultThemeShifted(
  period: number,
  overrides?: Readonly<BountyThemeOverrides> | null,
): boolean {
  if (!overrides || validThemeIdx(overrides[String(period)])) return false;
  return resolveThemeForPeriod(period, overrides) !== themeForPeriod(period);
}

export interface ThemeCooldownInfo {
  themeIdx: number;
  /** The period whose run or locked override blocks `themeIdx` for the target week. */
  conflictPeriod: number;
  /** Positive = ran N weeks before target; negative = already locked |N| weeks after target. */
  weeksAgo: number;
  /** Earliest period after `conflictPeriod` when `themeIdx` is eligible again. */
  eligiblePeriod: number;
}

/**
 * Compute every `THEMES` index currently on 6-week cooldown for `targetPeriod`:
 * - Themes that ran (override or resolved default) in `[targetPeriod - 6 .. targetPeriod - 1]`.
 * - Themes already explicitly overridden in `[targetPeriod + 1 .. targetPeriod + 6]`.
 */
export function getBountyThemeCooldowns(
  targetPeriod: number,
  overrides?: Readonly<BountyThemeOverrides> | null,
): Map<number, ThemeCooldownInfo> {
  const map = new Map<number, ThemeCooldownInfo>();
  if (!Number.isInteger(targetPeriod) || targetPeriod < 0) return map;

  // Walk backward from most recent prior week so `weeksAgo` always reflects the nearest run.
  const minPrior = Math.max(0, targetPeriod - BOUNTY_THEME_COOLDOWN_WEEKS);
  for (let p = targetPeriod - 1; p >= minPrior; p--) {
    const idx = resolveThemeForPeriod(p, overrides);
    if (!map.has(idx)) {
      map.set(idx, {
        themeIdx: idx,
        conflictPeriod: p,
        weeksAgo: targetPeriod - p,
        eligiblePeriod: p + BOUNTY_THEME_COOLDOWN_WEEKS + 1,
      });
    }
  }

  // Also block themes already locked in the next 6 weeks so locking an earlier week cannot create a repeat.
  if (overrides) {
    for (let d = 1; d <= BOUNTY_THEME_COOLDOWN_WEEKS; d++) {
      const p = targetPeriod + d;
      const ov = overrides[String(p)];
      if (validThemeIdx(ov) && !map.has(ov)) {
        map.set(ov, {
          themeIdx: ov,
          conflictPeriod: p,
          weeksAgo: -d,
          eligiblePeriod: p + BOUNTY_THEME_COOLDOWN_WEEKS + 1,
        });
      }
    }
  }

  return map;
}

/** Concise human-readable cooldown summary for tooltips / disabled dropdown options. */
export function formatThemeCooldownShort(info: ThemeCooldownInfo): string {
  const eligibleStart = periodDateRange(info.eligiblePeriod).label.split(" to ")[0];
  if (info.weeksAgo > 0) {
    return `cooldown · ran ${info.weeksAgo}w ago, eligible ${eligibleStart}`;
  }
  const ahead = -info.weeksAgo;
  return `cooldown · locked ${ahead}w later`;
}

/** Check whether `themeIdx` (or clearing with `null`) respects the 6-week cooldown for `targetPeriod`. */
export function checkBountyThemeCooldown(
  targetPeriod: number,
  themeIdx: number | null,
  overrides?: Readonly<BountyThemeOverrides> | null,
): { ok: true } | { ok: false; info?: ThemeCooldownInfo; error: string } {
  const beforeOverrides: BountyThemeOverrides = { ...(overrides ?? {}) };
  const baseOverrides: BountyThemeOverrides = { ...beforeOverrides };

  if (themeIdx === null) {
    // Clearing an override exposes the default (or shifted default) for `targetPeriod`; ensure that
    // doesn't newly introduce a direct or shifted collision with an already-locked future override.
    const prevResolved = resolveThemeForPeriod(targetPeriod, beforeOverrides);
    delete baseOverrides[String(targetPeriod)];
    const fallbackIdx = resolveThemeForPeriod(targetPeriod, baseOverrides);
    if (fallbackIdx !== prevResolved) {
      for (let d = 1; d <= BOUNTY_THEME_COOLDOWN_WEEKS; d++) {
        const p = targetPeriod + d;
        const ov = baseOverrides[String(p)];
        if (validThemeIdx(ov) && ov === fallbackIdx) {
          const range = periodDateRange(p).label;
          return {
            ok: false,
            error: `Resetting ${periodDateRange(targetPeriod).label} would revert it to “${THEMES[fallbackIdx].name}”, which is already locked for ${range} (${BOUNTY_THEME_COOLDOWN_WEEKS}-week cooldown). Clear or change that week first.`,
          };
        }
      }
    }
    for (let d = 1; d <= BOUNTY_THEME_COOLDOWN_WEEKS * 2; d++) {
      const lockedPeriod = targetPeriod + d;
      const lockedIdx = baseOverrides[String(lockedPeriod)];
      if (!validThemeIdx(lockedIdx)) continue;
      const minCheck = Math.max(0, lockedPeriod - BOUNTY_THEME_COOLDOWN_WEEKS);
      for (let p = lockedPeriod - 1; p >= minCheck; p--) {
        if (
          resolveThemeForPeriod(p, baseOverrides) === lockedIdx &&
          resolveThemeForPeriod(p, beforeOverrides) !== lockedIdx
        ) {
          return {
            ok: false,
            error: `Resetting ${periodDateRange(targetPeriod).label} shifts ${periodDateRange(p).label} onto “${THEMES[lockedIdx].name}”, which is already locked for ${periodDateRange(lockedPeriod).label}.`,
          };
        }
      }
    }
    return { ok: true };
  }

  const cooldowns = getBountyThemeCooldowns(targetPeriod, baseOverrides);
  const hit = cooldowns.get(themeIdx);
  if (hit) {
    const name = THEMES[themeIdx].name;
    const range = periodDateRange(hit.conflictPeriod).label;
    const eligibleStart = periodDateRange(hit.eligiblePeriod).label.split(" to ")[0];
    if (hit.weeksAgo > 0) {
      const agoLabel = hit.weeksAgo === 1 ? "1 week earlier" : `${hit.weeksAgo} weeks earlier`;
      return {
        ok: false,
        info: hit,
        error: `“${name}” ran ${agoLabel} (${range}). Themes have a ${BOUNTY_THEME_COOLDOWN_WEEKS}-week cooldown (eligible ${eligibleStart}).`,
      };
    }
    const laterLabel = -hit.weeksAgo === 1 ? "1 week later" : `${-hit.weeksAgo} weeks later`;
    return {
      ok: false,
      info: hit,
      error: `“${name}” is already locked ${laterLabel} (${range}). Themes need ${BOUNTY_THEME_COOLDOWN_WEEKS} weeks between runs.`,
    };
  }

  // Also guard the rare out-of-order case where locking `targetPeriod` newly causes an un-overridden
  // week in `[targetPeriod + 1 .. targetPeriod + 6]` to auto-shift onto an already-locked future override.
  const simulated: BountyThemeOverrides = { ...baseOverrides, [String(targetPeriod)]: themeIdx };
  for (let d = 1; d <= BOUNTY_THEME_COOLDOWN_WEEKS * 2; d++) {
    const lockedPeriod = targetPeriod + d;
    const lockedIdx = baseOverrides[String(lockedPeriod)];
    if (!validThemeIdx(lockedIdx)) continue;
    const minCheck = Math.max(0, lockedPeriod - BOUNTY_THEME_COOLDOWN_WEEKS);
    for (let p = lockedPeriod - 1; p >= minCheck; p--) {
      if (
        resolveThemeForPeriod(p, simulated) === lockedIdx &&
        resolveThemeForPeriod(p, beforeOverrides) !== lockedIdx
      ) {
        return {
          ok: false,
          error: `Locking “${THEMES[themeIdx].name}” shifts ${periodDateRange(p).label} onto “${THEMES[lockedIdx].name}”, which is already locked for ${periodDateRange(lockedPeriod).label}.`,
        };
      }
    }
  }

  return { ok: true };
}

/** Validate an admin edit to set (`themeIdx` = 0..THEMES.length-1) or clear (`themeIdx` = null) a future period. */
export function validateBountyThemeOverride(
  raw: unknown,
  nowMs: number = Date.now(),
  overrides?: Readonly<BountyThemeOverrides> | null,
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
    if (overrides) {
      const cd = checkBountyThemeCooldown(period, null, overrides);
      if (!cd.ok) return { ok: false, error: cd.error };
    }
    return { ok: true, period, themeIdx: null };
  }
  const themeIdx = typeof obj.themeIdx === "number" ? obj.themeIdx : Number(obj.themeIdx);
  if (!validThemeIdx(themeIdx)) {
    return { ok: false, error: "Pick a valid bounty theme." };
  }
  if (overrides) {
    const cd = checkBountyThemeCooldown(period, themeIdx, overrides);
    if (!cd.ok) return { ok: false, error: cd.error };
  }
  return { ok: true, period, themeIdx };
}

/** Validate that no bounty-poll option matching a `THEMES` entry is on 6-week cooldown or duplicated by alias. */
export function validateBountyPollOptions(
  options: readonly string[],
  targetPeriod: number,
  overrides?: Readonly<BountyThemeOverrides> | null,
): { ok: true } | { ok: false; error: string; blockedIndex: number; info?: ThemeCooldownInfo } {
  const seenThemes = new Set<number>();
  for (let i = 0; i < options.length; i++) {
    const idx = matchThemeByLabel(options[i]);
    if (idx === null) continue;
    if (seenThemes.has(idx)) {
      return {
        ok: false,
        blockedIndex: i,
        error: `“${THEMES[idx].name}” appears more than once in the poll options.`,
      };
    }
    seenThemes.add(idx);
    const check = checkBountyThemeCooldown(targetPeriod, idx, overrides);
    if (!check.ok) {
      return {
        ok: false,
        blockedIndex: i,
        info: check.info,
        error: check.error,
      };
    }
  }
  return { ok: true };
}

/**
 * Suggest `count` (default 4) eligible bounty themes for `targetPeriod` that respect the 6-week
 * cooldown, avoid pairing near-duplicate themes on the same ballot, and rotate deterministically
 * by `targetPeriod + seed`.
 */
export function suggestBountyPollSlate(
  targetPeriod: number,
  overrides?: Readonly<BountyThemeOverrides> | null,
  count: number = 4,
  seed: number = 0,
): number[] {
  const nextDefault = themeForPeriod(targetPeriod + 1);
  const eligible: number[] = [];
  for (let i = 0; i < THEMES.length; i++) {
    if (checkBountyThemeCooldown(targetPeriod, i, overrides).ok) eligible.push(i);
  }
  if (eligible.length <= 1 || count <= 0) return eligible.slice(0, Math.max(0, count));

  const conflictsPair = (picked: readonly number[], candidate: number) =>
    SIMILAR_THEME_PAIRS.some(
      ([a, b]) => (candidate === a && picked.includes(b)) || (candidate === b && picked.includes(a)),
    );

  // Prefer themes that won't trigger a shift on `targetPeriod + 1`, keeping `nextDefault` as fallback
  // if excluding it would leave too few non-conflicting candidates.
  const preferred = eligible.filter((i) => i !== nextDefault);
  const pool = preferred.length >= count ? preferred : eligible;
  const start = (((targetPeriod * 3 + seed * 5) % pool.length) + pool.length) % pool.length;
  const rotated = [...pool.slice(start), ...pool.slice(0, start)];

  const chosen: number[] = [];
  const step = Math.max(1, Math.floor(rotated.length / count));
  // Pass 1: spread evenly around the theme list while avoiding near-duplicate pairs.
  for (let pass = 0; pass < rotated.length && chosen.length < count; pass++) {
    const idx = rotated[(pass * step) % rotated.length];
    if (chosen.includes(idx) || conflictsPair(chosen, idx)) continue;
    chosen.push(idx);
  }
  // Pass 2: linear scan across all remaining eligible themes (including `nextDefault` if needed)
  // while still strictly honoring the near-duplicate pair rule.
  const allCandidates = [...rotated, ...eligible.filter((i) => !rotated.includes(i))];
  for (const idx of allCandidates) {
    if (chosen.length >= count) break;
    if (chosen.includes(idx) || conflictsPair(chosen, idx)) continue;
    chosen.push(idx);
  }
  return chosen;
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
