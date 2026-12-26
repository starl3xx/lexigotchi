"use client";
/**
 * Claims a captured `?ref=<slug>` referral once the player connects and has either a wallet
 * profile session (`x-lexigotchi-session`) or Farcaster Quick Auth. Runs silently in the background
 * (no extra wallet popup), retries boundedly on transient failures (401/429/503/network), and
 * clears `sessionStorage` once claimed or definitively resolved.
 */
import { useEffect, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { parseRefSlug, REF_STORAGE_KEY } from "@/lib/referrals";
import { useViewer } from "./useViewer";
import { readProfileToken, useProfile } from "./useProfile";
import { maybeAuthedFetch } from "./campaignClient";

const MAX_TRANSIENT_RETRIES = 3;
const RETRY_DELAY_MS = 15_000;

export function useReferralCapture() {
  const { address } = useAccount();
  const viewer = useViewer();
  const profile = useProfile();
  const [pendingRef, setPendingRef] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return parseRefSlug(sessionStorage.getItem(REF_STORAGE_KEY));
    } catch {
      return null;
    }
  });
  const [retryTick, setRetryTick] = useState(0);
  const retriesRef = useRef<{ key: string; count: number }>({ key: "", count: 0 });

  useEffect(() => {
    const sync = () => {
      try {
        setPendingRef(parseRefSlug(sessionStorage.getItem(REF_STORAGE_KEY)));
      } catch {
        setPendingRef(null);
      }
    };
    sync();
    window.addEventListener(REF_STORAGE_KEY, sync);
    return () => window.removeEventListener(REF_STORAGE_KEY, sync);
  }, []);

  useEffect(() => {
    if (!pendingRef || !address || !profile.enabled || viewer.environment === "loading") return;
    const token = profile.signedIn ? readProfileToken(address) : null;
    const canQuickAuth = viewer.isAuthed;
    if (!token && !canQuickAuth) return;

    const attemptKey = `${address.toLowerCase()}:${pendingRef}:${token ? "siwe" : "fc"}`;
    if (retriesRef.current.key !== attemptKey) {
      retriesRef.current = { key: attemptKey, count: 0 };
    }
    if (retriesRef.current.count >= MAX_TRANSIENT_RETRIES) return;

    const ctrl = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const clearStored = () => {
      try {
        sessionStorage.removeItem(REF_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      if (!ctrl.signal.aborted) setPendingRef(null);
    };

    const scheduleRetry = () => {
      if (ctrl.signal.aborted) return;
      retriesRef.current = { key: attemptKey, count: retriesRef.current.count + 1 };
      if (retriesRef.current.count < MAX_TRANSIENT_RETRIES) {
        retryTimer = setTimeout(() => {
          if (!ctrl.signal.aborted) setRetryTick((n) => n + 1);
        }, RETRY_DELAY_MS);
      }
    };

    const run = async () => {
      try {
        const res = token
          ? await fetch("/api/referrals", {
              method: "POST",
              headers: {
                "content-type": "application/json",
                "x-lexigotchi-session": token,
              },
              body: JSON.stringify({ ref: pendingRef, address }),
              signal: ctrl.signal,
            })
          : await maybeAuthedFetch("/api/referrals", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ ref: pendingRef, address }),
              signal: ctrl.signal,
            });
        if (ctrl.signal.aborted) return;
        if (res.ok || res.status === 400 || res.status === 404 || res.status === 409) {
          clearStored();
        } else {
          scheduleRetry();
        }
      } catch {
        scheduleRetry();
      }
    };
    void run();

    return () => {
      ctrl.abort();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [pendingRef, address, profile.enabled, profile.signedIn, viewer.environment, viewer.isAuthed, retryTick]);
}
