/**
 * Safe-return re-entry logic (Forever Loops #2):
 * When a player returns after 3+ days away (or with staked words that fell asleep 3+ days ago),
 * summarize what happened while they were gone and highlight today's real free daily wake on their
 * rarest asleep word so coming back feels welcoming instead of punitive.
 */
import type { Tier } from "./economy";
import { rarestFirstBy } from "./market/deals";
import type { PublicSet } from "./sets/rules";
import type { WorldDraw } from "./world";

const DAY_MS = 86_400_000;

/** Locked threshold: 3+ days away (matches when staked words fall asleep). */
export const WELCOME_BACK_DAYS = 3;

export interface WelcomeBackWord {
  word: string;
  mine: boolean;
  staked: boolean;
  daysUnfed: number;
}

export interface WelcomeBackSummary {
  daysAway: number;
  drawsWhileAway: number;
  rolledWhileAway: number;
  newSets: readonly string[];
  /** Connected-wallet staked words that are asleep (3+ days unwoken), rarest first. */
  asleepWords: readonly string[];
  /** Rarest asleep word for a 1-tap free daily wake, or null when none are asleep. */
  leadWord: string | null;
}

/** Pure computation of the "Welcome back" catch-up card, or null when the player wasn't away. */
export function computeWelcomeBack({
  lastSeenAt,
  now,
  hasActivity,
  words,
  forSale,
  days,
  sets,
  tierOf,
}: {
  /** Previous visit timestamp (ms) from localStorage, or null on first recorded visit on this browser. */
  lastSeenAt: number | null;
  now: number;
  /** True when the player holds at least 1 word or 1 loose letter (never greet empty brand-new accounts). */
  hasActivity: boolean;
  words: readonly WelcomeBackWord[];
  forSale?: ReadonlySet<string> | null;
  days?: readonly WorldDraw[] | null;
  sets?: readonly PublicSet[] | null;
  tierOf: (word: string) => Tier;
}): WelcomeBackSummary | null {
  if (!hasActivity) return null;

  const awayDaysByVisit =
    lastSeenAt !== null && lastSeenAt > 0 && now > lastSeenAt
      ? Math.floor((now - lastSeenAt) / DAY_MS)
      : 0;

  const asleep = words
    .filter((w) => w.mine && w.staked && !forSale?.has(w.word) && w.daysUnfed >= WELCOME_BACK_DAYS)
    .sort((a, b) => rarestFirstBy(tierOf)(a.word, b.word));

  const oldestAsleepDays = asleep.reduce((max, w) => Math.max(max, Math.floor(w.daysUnfed)), 0);

  if (awayDaysByVisit < WELCOME_BACK_DAYS && asleep.length === 0) return null;

  const daysAway = Math.max(WELCOME_BACK_DAYS, awayDaysByVisit, oldestAsleepDays);
  const sinceMs = now - daysAway * DAY_MS;
  const todayUtc = Math.floor(now / DAY_MS);
  const sinceDay = todayUtc - daysAway;

  let drawsWhileAway = 0;
  let rolledWhileAway = 0;
  for (const d of days ?? []) {
    if (d.day > sinceDay && d.day <= todayUtc && !d.held) {
      drawsWhileAway++;
      if (!d.winner) rolledWhileAway++;
    }
  }

  const newSets: string[] = [];
  for (const s of sets ?? []) {
    if (s.kind !== "released") continue;
    const at = s.releasedAt ? Date.parse(s.releasedAt) : NaN;
    if (Number.isFinite(at) && at >= sinceMs && at <= now) {
      newSets.push(s.name);
      if (newSets.length >= 2) break;
    }
  }

  return {
    daysAway,
    drawsWhileAway,
    rolledWhileAway,
    newSets,
    asleepWords: asleep.map((w) => w.word),
    leadWord: asleep[0]?.word ?? null,
  };
}
