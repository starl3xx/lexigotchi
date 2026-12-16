/**
 * Safe-return re-entry logic (Forever Loops #2):
 * When a player returns after 3+ days away (or arrives on a fresh browser with staked words
 * asleep 3+ days), summarize what happened and highlight today's real free daily wake on their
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
  /** Whole days since the previous visit on this browser (0 when unknown on a fresh browser). */
  awayDays: number;
  /** True when the player's last recorded visit was 3+ days ago (not just a fresh browser with asleep words). */
  returnedAfterAbsence: boolean;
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

  const hasVisitStamp = lastSeenAt !== null && lastSeenAt > 0 && now >= lastSeenAt;
  const awayDays = hasVisitStamp ? Math.floor((now - lastSeenAt) / DAY_MS) : 0;
  const returnedAfterAbsence = hasVisitStamp && awayDays >= WELCOME_BACK_DAYS;

  const asleep = words
    .filter((w) => w.mine && w.staked && !forSale?.has(w.word) && w.daysUnfed >= WELCOME_BACK_DAYS)
    .sort((a, b) => rarestFirstBy(tierOf)(a.word, b.word));

  // If this browser already has a recent visit (<3 days ago), don't show a "Welcome back" card
  // even if some words are asleep — the Today stage already handles normal daily care.
  if (hasVisitStamp && !returnedAfterAbsence) return null;
  // On a fresh browser (no visit stamp yet), only greet if they have asleep words waiting.
  if (!hasVisitStamp && asleep.length === 0) return null;

  const windowDays = returnedAfterAbsence
    ? awayDays
    : Math.max(WELCOME_BACK_DAYS, ...asleep.map((w) => Math.floor(w.daysUnfed)));
  const sinceMs = now - windowDays * DAY_MS;
  const todayUtc = Math.floor(now / DAY_MS);
  const sinceDay = todayUtc - windowDays;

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
    awayDays,
    returnedAfterAbsence,
    drawsWhileAway,
    rolledWhileAway,
    newSets,
    asleepWords: asleep.map((w) => w.word),
    leadWord: asleep[0]?.word ?? null,
  };
}
