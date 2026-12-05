"use client";
/**
 * The current player's Farcaster identity, unified across the two ways they can arrive:
 *   - inside a Farcaster client → the Mini App SDK context (auto-authenticated, no prompt)
 *   - on the open web → Sign In With Farcaster, exchanged for a Quick Auth JWT (lib/auth/siwfWeb)
 *
 * The web path replaced Sign In With Neynar, which retires 2026-08-14. It is not merely a
 * like-for-like swap: SIWN gave a display identity and nothing else, whereas the SIWF exchange
 * yields a token the API routes already accept — so a web player can actually mint.
 *
 * Screens use this to greet the player, gate the FID-only daily mint, and decide whether to show a
 * "connect Farcaster" affordance. `environment` is "loading" until the SDK resolves.
 *
 * Both the web session listener and `/api/auth/profile?fid=...` fetches are deduplicated at module
 * scope so mounting dozens of consumers (TopBar, screens, wallet union hooks) registers one window
 * listener and fires one network request per FID instead of N parallel duplicates.
 */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useMiniApp } from "./MiniAppHost";
import { clearWebSession, webSession, type WebSession } from "@/lib/auth/siwfSession";
import type { FarcasterProfile } from "@/lib/neynar";

export type Environment = "loading" | "farcaster" | "web";

/** Fired by `signIn()`; WebSignInHost listens and renders the approval UI. */
export const SIGN_IN_EVENT = "lexi:signin";
/** Fired when a web session is established or cleared, so every useViewer re-reads. */
export const SESSION_EVENT = "lexi:session";

export interface Viewer {
  fid: number | null;
  username: string | null;
  pfpUrl: string | null;
  displayName: string | null;
  isAuthed: boolean;
  environment: Environment;
  /**
   * The wallets Farcaster links to this account (custody + verified, lowercase) — null until the
   * profile resolves. Feeds the union bag on every surface, and lets the web UI warn when letters
   * are about to mint into an unlinked wallet and fork the player's collection across contexts.
   */
  linkedWallets: string[] | null;
  /** Start Sign In With Farcaster (web only; a no-op inside a Farcaster client). */
  signIn: () => void;
  signOut: () => void;
}

// ── Shared web session store (one window listener regardless of caller count) ─────────────────
let cachedSession: WebSession | null | undefined = undefined;
let expiryTimer: number | null = null;
const sessionSubs = new Set<() => void>();

function clearExpiryTimer() {
  if (expiryTimer !== null) {
    window.clearTimeout(expiryTimer);
    expiryTimer = null;
  }
}

function scheduleExpiryTimer(s: WebSession | null) {
  clearExpiryTimer();
  if (!s || typeof window === "undefined" || sessionSubs.size === 0) return;
  // Mirror siwfWeb's 15s expiry margin (+50ms cushion) so webSession() returns null when this fires.
  const delay = Math.max(0, (s.expiresAt - 15) * 1000 - Date.now() + 50);
  // Clamp to max 32-bit signed int (~24.8 days) so setTimeout never overflows.
  expiryTimer = window.setTimeout(handleSessionEvent, Math.min(delay, 2_147_483_647));
}

function readSessionSnapshot(): WebSession | null {
  if (typeof window === "undefined") return null;
  const fresh = webSession();
  const prev = cachedSession;
  if (
    prev === undefined ||
    prev?.fid !== fresh?.fid ||
    prev?.token !== fresh?.token ||
    prev?.expiresAt !== fresh?.expiresAt
  ) {
    cachedSession = fresh;
    scheduleExpiryTimer(fresh);
    // If an already-initialized session expired or changed outside SESSION_EVENT, notify all
    // sibling useSyncExternalStore subscribers in a microtask so none keep a stale Viewer.
    if (prev !== undefined && sessionSubs.size > 0) {
      queueMicrotask(() => sessionSubs.forEach((fn) => fn()));
    }
  }
  return cachedSession ?? null;
}

function handleSessionEvent() {
  cachedSession = undefined;
  readSessionSnapshot();
  sessionSubs.forEach((fn) => fn());
}

function subscribeSession(fn: () => void): () => void {
  const wasEmpty = sessionSubs.size === 0;
  sessionSubs.add(fn);
  if (wasEmpty && typeof window !== "undefined") {
    window.addEventListener(SESSION_EVENT, handleSessionEvent);
    scheduleExpiryTimer(cachedSession ?? null);
  }
  return () => {
    sessionSubs.delete(fn);
    if (sessionSubs.size === 0 && typeof window !== "undefined") {
      window.removeEventListener(SESSION_EVENT, handleSessionEvent);
      clearExpiryTimer();
      cachedSession = undefined;
    }
  };
}

// ── Shared Farcaster profile cache + in-flight deduplication ──────────────────────────────────
const profileCache = new Map<number, FarcasterProfile>();
const profileInflight = new Map<number, Promise<void>>();
const profileSubs = new Set<() => void>();

function subscribeProfile(fn: () => void): () => void {
  profileSubs.add(fn);
  return () => void profileSubs.delete(fn);
}

function ensureProfile(fid: number): void {
  if (profileCache.has(fid) || profileInflight.has(fid)) return;
  const p = fetch(`/api/auth/profile?fid=${fid}`)
    .then((r) => r.json())
    .then((d) => {
      if (d?.ok && d.profile) {
        profileCache.set(fid, d.profile as FarcasterProfile);
        profileSubs.forEach((fn) => fn());
      }
    })
    .catch(() => {
      /* cosmetic — the FID alone is enough to play */
    })
    .finally(() => {
      profileInflight.delete(fid);
    });
  profileInflight.set(fid, p);
}

export function useViewer(): Viewer {
  const mini = useMiniApp();
  const session = useSyncExternalStore(subscribeSession, readSessionSnapshot, () => null);

  // A SIWF credential proves the FID but carries no username or avatar — fetch them once. Inside
  // a host the SDK supplies those two, but NOT the account's linked wallets, and the union bag
  // needs them everywhere — so the profile fetch runs for either provenance.
  const hostFid = mini.isSDKLoaded ? mini.context?.user?.fid : undefined;
  const activeFid = session?.fid ?? hostFid ?? null;

  useEffect(() => {
    if (activeFid) ensureProfile(activeFid);
  }, [activeFid]);

  const profile = useSyncExternalStore(
    subscribeProfile,
    () => (activeFid ? (profileCache.get(activeFid) ?? null) : null),
    () => null,
  );

  const signIn = useCallback(() => {
    window.dispatchEvent(new Event(SIGN_IN_EVENT));
  }, []);

  const signOut = useCallback(() => {
    clearWebSession();
    window.dispatchEvent(new Event(SESSION_EVENT));
  }, []);

  const ctxUser = mini.context?.user;
  const sdkLoaded = mini.isSDKLoaded;
  const ctxFid = ctxUser?.fid ?? null;
  const ctxUsername = ctxUser?.username ?? null;
  const ctxPfpUrl = ctxUser?.pfpUrl ?? null;
  const ctxDisplayName = ctxUser?.displayName ?? ctxUser?.username ?? null;

  return useMemo<Viewer>(() => {
    // In a Farcaster client: the SDK context is the source of truth.
    if (sdkLoaded && ctxFid) {
      return {
        fid: ctxFid,
        username: ctxUsername,
        pfpUrl: ctxPfpUrl,
        displayName: ctxDisplayName,
        isAuthed: true,
        environment: "farcaster",
        linkedWallets: profile?.linkedWallets ?? null, // the union bag wants them in-host too
        signIn,
        signOut,
      };
    }

    // On the web: a SIWF session, if present. The profile fills in a moment later; the FID is what
    // actually gates play, so an unresolved profile never blocks anything.
    if (session) {
      return {
        fid: session.fid,
        username: profile?.username ?? null,
        pfpUrl: profile?.pfpUrl ?? null,
        displayName: profile?.displayName ?? profile?.username ?? `fid ${session.fid}`,
        isAuthed: true,
        environment: "web",
        linkedWallets: profile?.linkedWallets ?? null,
        signIn,
        signOut,
      };
    }

    return {
      fid: null,
      username: null,
      pfpUrl: null,
      displayName: null,
      isAuthed: false,
      environment: sdkLoaded ? "web" : "loading",
      linkedWallets: null,
      signIn,
      signOut,
    };
  }, [sdkLoaded, ctxFid, ctxUsername, ctxPfpUrl, ctxDisplayName, session, profile, signIn, signOut]);
}
