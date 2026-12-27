/**
 * Pure referral link & attribution helpers (`?ref=<slug>`).
 *
 * Stored in `sessionStorage` on `/play` (zero cookies) until the new player authenticates, then
 * recorded once per canonical account via `POST /api/referrals`. Friends who take an onchain action
 * unlock the leveled **Town Crier** Wordmark (1 / 5 / 15 friends).
 */
import { SITE_URL, X_HANDLE } from "./site";

export const REF_STORAGE_KEY = "lexigotchi:ref:v1";
const REF_SEEN_PREFIX = "lexigotchi:ref-seen:";

const ADDR_RE = /^0[xX][0-9a-fA-F]{40}$/;
const HANDLE_RE = /^[a-zA-Z0-9._-]{1,40}$/;

/** Per-wallet sessionStorage key tracking which `?ref=` slug was already reported via `/api/players/seen`. */
export function refSeenStorageKey(address: string): string {
  return `${REF_SEEN_PREFIX}${address.toLowerCase()}`;
}

/** Parse and normalize a `?ref=` slug (wallet address or X/Farcaster handle). Null if invalid. */
export function parseRefSlug(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^@+/, "");
  if (!trimmed) return null;
  if (ADDR_RE.test(trimmed)) return trimmed.toLowerCase();
  if (HANDLE_RE.test(trimmed)) return trimmed.toLowerCase();
  return null;
}

/**
 * Store a validated first-touch `?ref=` slug in `sessionStorage` and notify listeners.
 * Does nothing if another slug is already stored in this tab.
 */
export function storePendingRef(raw: string | null | undefined): string | null {
  const clean = parseRefSlug(raw);
  if (typeof window === "undefined") return clean;
  try {
    const existing = parseRefSlug(sessionStorage.getItem(REF_STORAGE_KEY));
    if (existing) return existing;
    if (!clean) return null;
    sessionStorage.setItem(REF_STORAGE_KEY, clean);
    window.dispatchEvent(new Event(REF_STORAGE_KEY));
    return clean;
  } catch {
    return clean;
  }
}

/**
 * Read the tab's pending `?ref=` slug, preferring first-touch `sessionStorage` and falling back
 * to the live URL query string so hooks that run before `RefCapture` / `GoHost` never miss it.
 */
export function readPendingRef(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = parseRefSlug(sessionStorage.getItem(REF_STORAGE_KEY));
    if (stored) return stored;
  } catch {
    /* storage blocked */
  }
  try {
    return parseRefSlug(new URLSearchParams(window.location.search).get("ref"));
  } catch {
    return null;
  }
}

/**
 * Capture `?ref=<slug>` from the current page URL into `sessionStorage` (first-touch) and strip
 * only `ref` from the address bar while leaving `go`, `word`, `utm_*`, and hashes untouched.
 */
export function captureRefFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("ref")) return readPendingRef();
    const raw = url.searchParams.get("ref");
    url.searchParams.delete("ref");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    return storePendingRef(raw);
  } catch {
    return readPendingRef();
  }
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
