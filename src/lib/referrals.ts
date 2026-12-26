/**
 * Pure referral link & attribution helpers (`?ref=<slug>`).
 *
 * Stored in `sessionStorage` on `/play` (zero cookies) until the new player authenticates, then
 * recorded once per canonical account via `POST /api/referrals`. Friends who take an onchain action
 * unlock the leveled **Town Crier** Wordmark (1 / 5 / 15 friends).
 */
import { SITE_URL, X_HANDLE } from "./site";

export const REF_STORAGE_KEY = "lexigotchi:ref:v1";

const ADDR_RE = /^0[xX][0-9a-fA-F]{40}$/;
const HANDLE_RE = /^[a-zA-Z0-9._-]{1,40}$/;

/** Parse and normalize a `?ref=` slug (wallet address or X/Farcaster handle). Null if invalid. */
export function parseRefSlug(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^@+/, "");
  if (!trimmed) return null;
  if (ADDR_RE.test(trimmed)) return trimmed.toLowerCase();
  if (HANDLE_RE.test(trimmed)) return trimmed.toLowerCase();
  return null;
}

/** Build a personal invite URL pointing straight to `/play?ref=<slug>`. */
export function inviteUrl(slug: string): string {
  const clean = parseRefSlug(slug);
  if (!clean) return `${SITE_URL}/play`;
  return `${SITE_URL}/play?ref=${encodeURIComponent(clean)}`;
}

/** Farcaster cast copy for inviting friends (never names `@lexigotchi`). */
export function inviteCastText(): string {
  return "Come play Lexigotchi with me on Base: collect living letters, spell 1-of-1 words, and wake them for the daily jackpot. Starter pack of 5 letters is free.";
}

/** X post copy for inviting friends (always tags `@lexigotchi`). */
export function inviteXText(): string {
  return `Come play @${X_HANDLE} with me on Base: collect living letters, spell 1-of-1 words, and wake them for the daily jackpot. Starter pack of 5 letters is free.`;
}
