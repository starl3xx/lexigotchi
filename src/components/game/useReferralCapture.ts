"use client";
/**
 * Claims a captured `?ref=<slug>` referral once the player connects and has either a wallet
 * profile session (`x-lexigotchi-session`) or Farcaster Quick Auth. Runs silently in the background
 * (no extra wallet popup) and clears `sessionStorage` once claimed or definitively resolved.
 */
import { useEffect, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { parseRefSlug, REF_STORAGE_KEY } from "@/lib/referrals";
import { useViewer } from "./useViewer";
import { readProfileToken, useProfile } from "./useProfile";
import { maybeAuthedFetch } from "./campaignClient";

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
  const sentKeyRef = useRef<string | null>(null);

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
    if (sentKeyRef.current === attemptKey) return;
    sentKeyRef.current = attemptKey;

    let cancelled = false;
    const clearStored = () => {
      try {
        sessionStorage.removeItem(REF_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      if (!cancelled) setPendingRef(null);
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
            })
          : await maybeAuthedFetch("/api/referrals", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ ref: pendingRef, address }),
            });
        if (res.ok || res.status === 400 || res.status === 404 || res.status === 409) {
          clearStored();
        }
      } catch {
        /* silent: retry on next visit */
      }
    };
    void run();

    return () => {
      cancelled = true;
    };
  }, [pendingRef, address, profile.enabled, profile.signedIn, viewer.environment, viewer.isAuthed]);
}
