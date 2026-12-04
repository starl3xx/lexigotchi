/**
 * Pure Letterpress schedule, readiness, and formatting helpers — shared by the UI, API routes,
 * cron alerts, and practice mode so everyone agrees on the 48-hour weekend rhythm.
 */
import { GRAILS, LETTER_FORGE_CAP, TOTAL_FORGE_CAP } from "./economy";

/** Saturday 1970-01-03 00:00:00 UTC — exact match for Letterpress.sol `WEEKEND_EPOCH`. */
export const WEEKEND_EPOCH_SEC = 2 * 86_400;
export const WEEK_SECS = 7 * 86_400;
export const DEFAULT_WINDOW_DURATION_SEC = 48 * 3_600;
export const DEFAULT_MAX_PER_PROFILE = 2;
export const LETTERS_PER_PRESS = 5;
export const REFUND_DELAY_SEC = 3_600;

export interface LetterpressPendingCommit {
  commitId: string;
  committedAt: number; // unix seconds
  canRecoverAt: number; // unix seconds (committedAt + REFUND_DELAY_SEC)
}

export interface LetterpressWindow {
  open: boolean;
  windowId: number;
  opensAt: number; // unix seconds
  closesAt: number; // unix seconds
}

export interface LetterpressPoolEntry {
  letter: string; // lowercase v, z, x, j, q
  index: number; // 0..25
  cap: number;
  minted: number;
  left: number;
  oddsPct: number;
}

export interface LetterpressStatus {
  deployed: boolean;
  paused: boolean;
  window: LetterpressWindow;
  maxPerProfile: number;
  used: number;
  windowCap: number;
  windowCount: number;
  priceWei: string;
  priceWord: number;
  pendingPresses: number;
  remainingPool: number;
  pool: LetterpressPoolEntry[];
  /** Unrevealed, unrefunded commit owned by the queried wallet (for resuming reveal or 1h recovery). */
  pendingCommit?: LetterpressPendingCommit | null;
}

/** Pure Saturday 00:00 UTC -> Monday 00:00 UTC schedule math (mirrors Letterpress.sol `windowStateAt`). */
export function computeWeekendWindow(
  nowSec: number,
  durationSec: number = DEFAULT_WINDOW_DURATION_SEC,
): LetterpressWindow {
  if (nowSec < WEEKEND_EPOCH_SEC || durationSec <= 0) {
    return { open: false, windowId: 0, opensAt: 0, closesAt: 0 };
  }
  const since = nowSec - WEEKEND_EPOCH_SEC;
  const weekIdx = Math.floor(since / WEEK_SECS);
  const curOpen = WEEKEND_EPOCH_SEC + weekIdx * WEEK_SECS;
  const curClose = curOpen + durationSec;
  const curId = weekIdx + 1;
  if (nowSec < curClose) {
    return { open: true, windowId: curId, opensAt: curOpen, closesAt: curClose };
  }
  const nextOpen = curOpen + WEEK_SECS;
  return { open: false, windowId: curId + 1, opensAt: nextOpen, closesAt: nextOpen + durationSec };
}

/** Build the five-Grail breakdown from 26-slot forge caps & minted counts. */
export function buildGrailPool(
  caps: readonly number[],
  minted: readonly number[],
): { pool: LetterpressPoolEntry[]; totalLeft: number; totalCap: number } {
  const raw = GRAILS.map((ch) => {
    const idx = ch.charCodeAt(0) - 65;
    const cap = caps[idx] ?? LETTER_FORGE_CAP[ch] ?? 0;
    const m = minted[idx] ?? 0;
    const left = Math.max(0, cap - m);
    return { letter: ch.toLowerCase(), index: idx, cap, minted: m, left };
  });
  const totalLeft = raw.reduce((s, r) => s + r.left, 0);
  const totalCap = raw.reduce((s, r) => s + r.cap, 0) || TOTAL_FORGE_CAP;
  const pool: LetterpressPoolEntry[] = raw.map((r) => ({
    ...r,
    oddsPct: totalLeft > 0 ? (r.left / totalLeft) * 100 : 0,
  }));
  return { pool, totalLeft, totalCap };
}

/** How many loose lowercase letters are free to press (owned by this wallet, minus any listed for sale). */
export function freeLowercaseCounts(
  lowerMine: readonly number[],
  forSale?: readonly number[],
): number[] {
  const out = new Array<number>(26).fill(0);
  for (let i = 0; i < 26; i++) {
    const held = lowerMine[i] ?? 0;
    const listed = forSale?.[i] ?? 0;
    out[i] = Math.max(0, held - listed);
  }
  return out;
}

/** Total free loose lowercase letters available for pressing. */
export function totalFreeLowercase(lowerMine: readonly number[], forSale?: readonly number[]): number {
  return freeLowercaseCounts(lowerMine, forSale).reduce((a, b) => a + b, 0);
}

/** Human countdown string: "1d 6h 22m", "14h 08m", "42m", or "<1m". */
export function formatCountdown(targetSec: number, nowSec: number): string {
  const diff = Math.max(0, Math.floor(targetSec - nowSec));
  if (diff < 60) return "<1m";
  const days = Math.floor(diff / 86_400);
  const hours = Math.floor((diff % 86_400) / 3_600);
  const mins = Math.floor((diff % 3_600) / 60);
  if (days > 0) return `${days}d ${hours}h ${String(mins).padStart(2, "0")}m`;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, "0")}m`;
  return `${mins}m`;
}

/** Short pill countdown: "1d 6h", "14h", or "42m". */
export function formatShortCountdown(targetSec: number, nowSec: number): string {
  const diff = Math.max(0, Math.floor(targetSec - nowSec));
  if (diff < 60) return "<1m";
  const days = Math.floor(diff / 86_400);
  const hours = Math.floor((diff % 86_400) / 3_600);
  const mins = Math.floor((diff % 3_600) / 60);
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}
