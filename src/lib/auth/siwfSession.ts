"use client";
/**
 * Zero-dependency web session storage for Sign In With Farcaster (./siwfWeb).
 *
 * Kept separate from `beginWebSignIn` so hooks that only read/clear the stored session
 * (`useViewer`, `campaignClient`, `useWebPush`) never pull `@farcaster/auth-client` or
 * `@farcaster/quick-auth` into `/play`'s initial bundle.
 */
const SESSION_KEY = "lexigotchi:webAuth";
/** Treat a token as expired slightly early, mirroring the SDK's own margin. */
const EXPIRY_MARGIN_SECONDS = 15;

export interface WebSession {
  token: string;
  fid: number;
  /** Unix seconds. */
  expiresAt: number;
}

let session: WebSession | null = null;

function readStored(): WebSession | null {
  if (typeof window === "undefined") return null;
  try {
    // sessionStorage, NOT localStorage: this is a bearer credential for routes that mint real
    // assets, so it should not outlive the tab.
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WebSession;
    return parsed?.token && parsed?.fid ? parsed : null;
  } catch {
    return null;
  }
}

export function storeWebSession(next: WebSession | null) {
  session = next;
  if (typeof window === "undefined") return;
  try {
    if (next) window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable — the in-memory copy still works for this page */
  }
}

function isFresh(s: WebSession | null): s is WebSession {
  if (!s) return false;
  return s.expiresAt - EXPIRY_MARGIN_SECONDS > Math.floor(Date.now() / 1000);
}

/** The current web session, or null when absent/expired. */
export function webSession(): WebSession | null {
  if (!session) session = readStored();
  if (!isFresh(session)) {
    if (session) storeWebSession(null); // expired — clear rather than hand out a token that will 401
    return null;
  }
  return session;
}

/** The bearer token for an authed request, or null. */
export function webAuthToken(): string | null {
  return webSession()?.token ?? null;
}

export function hasWebSession(): boolean {
  return webSession() !== null;
}

export function clearWebSession() {
  storeWebSession(null);
}
