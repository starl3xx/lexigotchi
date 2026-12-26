/**
 * Spoiler-free Daily Wake check-in share copy (Sprint D).
 *
 * Lets players flex their daily habit (awake words + streak) on X and Farcaster without ever
 * revealing or mentioning any secret jackpot word. Links directly to the player's live Collector
 * card (`/c/<slug>`) when known so social posts unfurl their real cards & Wordmarks, falling back
 * to `/play?ref=<slug>` or `/play`.
 */
import { SITE_URL, X_HANDLE } from "./site";
import { parseRefSlug } from "./referrals";

export interface WakeCheckInInput {
  awakeCount: number;
  streak?: number;
}

function streakClause(streak?: number): string {
  return streak && streak >= 2 ? ` (${Math.floor(streak)}-day streak)` : "";
}

/** Spoiler-free Farcaster cast copy (never names `@lexigotchi` or any secret word). */
export function wakeCheckInPostText({ awakeCount, streak }: WakeCheckInInput): string {
  const n = Math.max(1, Math.floor(awakeCount));
  const run = streakClause(streak);
  return n === 1
    ? `Woke my Lexigotchi word on Base today${run}. Awake and in tonight’s jackpot draw.`
    : `Woke my ${n} Lexigotchi words on Base today${run}. All awake and in tonight’s jackpot draw.`;
}

/** Spoiler-free X post copy (always tags `@lexigotchi`, never names any secret word). */
export function wakeCheckInXText({ awakeCount, streak }: WakeCheckInInput): string {
  const n = Math.max(1, Math.floor(awakeCount));
  const run = streakClause(streak);
  return n === 1
    ? `Woke my @${X_HANDLE} word on Base today${run}. Awake and in tonight’s jackpot draw.`
    : `Woke my ${n} @${X_HANDLE} words on Base today${run}. All awake and in tonight’s jackpot draw.`;
}

/** Destination URL for a Daily Wake check-in post: public Collector card when available, else `/play`. */
export function wakeCheckInUrl(slug?: string | null): string {
  const clean = parseRefSlug(slug);
  if (clean) return `${SITE_URL}/c/${encodeURIComponent(clean)}`;
  return `${SITE_URL}/play`;
}
