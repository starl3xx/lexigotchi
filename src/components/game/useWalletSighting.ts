"use client";
/**
 * Tell the server, once per wallet per UTC day, that this wallet is connected to the game
 * (lib/sightings.ts). It's how the operator console counts wallets that connect and then do nothing
 * onchain: a connect alone leaves no trace anywhere else.
 *
 * Fire-and-forget: it never blocks, retries, or shows anything. It waits for the viewer to resolve
 * so the "web" / "farcaster" label is right, and attaches a Quick Auth token when one exists, so the
 * server can store a VERIFIED FID beside the wallet. The day is marked only when the server stored
 * it, so a server without the table yet (migration 0012) hears again on the next visit.
 *
 * A tab left open across UTC midnight reports the new day too (useUtcDay), or "days seen" would miss
 * every return visit that never reloads the page (Bugbot on #166).
 */
import { useEffect, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { useViewer } from "./useViewer";
import { maybeAuthedPostJson } from "./campaignClient";
import { readPendingRef, REF_STORAGE_KEY, refSeenStorageKey } from "@/lib/referrals";
import { sightingStorageKey, utcDay } from "@/lib/sightings";

const MAX_REF_ATTEMPTS = 3;
const REF_RETRY_DELAY_MS = 15_000;

/**
 * Today's UTC day number, updated at midnight and whenever the tab comes back into view (a sleeping
 * laptop or a background tab can hold a timer far past its time).
 */
function useUtcDay(): number {
  const [day, setDay] = useState(() => utcDay());
  useEffect(() => {
    const refresh = () => setDay(utcDay());
    // A second past midnight, so the new day has surely begun.
    const t = setTimeout(refresh, (day + 1) * 86_400_000 - Date.now() + 1_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [day]);
  return day;
}

export function useWalletSighting() {
  const { address } = useAccount();
  const { environment } = useViewer();
  const day = useUtcDay();
  const [pendingRef, setPendingRef] = useState<string | null>(() => readPendingRef());
  const [refRetryTick, setRefRetryTick] = useState(0);
  const refRetriesRef = useRef<{ key: string; count: number }>({ key: "", count: 0 });

  useEffect(() => {
    const sync = () => setPendingRef(readPendingRef());
    sync();
    window.addEventListener(REF_STORAGE_KEY, sync);
    return () => window.removeEventListener(REF_STORAGE_KEY, sync);
  }, []);

  useEffect(() => {
    if (!address || environment === "loading") return;
    const key = sightingStorageKey(address);
    const today = String(day);
    const refKey = refSeenStorageKey(address);
    let alreadySeenToday = false;
    let refAlreadySent = !pendingRef;
    try {
      alreadySeenToday = localStorage.getItem(key) === today;
    } catch {
      /* storage blocked: send anyway, the server counts a day once */
    }
    if (pendingRef) {
      try {
        refAlreadySent = sessionStorage.getItem(refKey) === pendingRef;
      } catch {
        refAlreadySent = false;
      }
    }
    const retryKey = pendingRef ? `${address.toLowerCase()}:${pendingRef}` : "";
    if (refRetriesRef.current.key !== retryKey) {
      refRetriesRef.current = { key: retryKey, count: 0 };
    }
    if (alreadySeenToday && (refAlreadySent || refRetriesRef.current.count >= MAX_REF_ATTEMPTS)) return;

    const sendRef = Boolean(pendingRef && !refAlreadySent && refRetriesRef.current.count < MAX_REF_ATTEMPTS);
    const payload: { address: string; via: "web" | "farcaster"; ref?: string } = {
      address,
      via: environment,
    };
    if (sendRef && pendingRef) payload.ref = pendingRef;

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefRetry = () => {
      if (!sendRef || !pendingRef) return;
      refRetriesRef.current = { key: retryKey, count: refRetriesRef.current.count + 1 };
      if (refRetriesRef.current.count < MAX_REF_ATTEMPTS) {
        retryTimer = setTimeout(() => {
          if (!cancelled) setRefRetryTick((n) => n + 1);
        }, REF_RETRY_DELAY_MS);
      }
    };

    void maybeAuthedPostJson<{ refRetry?: boolean }>("/api/players/seen", payload).then((r) => {
      if (cancelled) return;
      if (!r.ok) {
        if (r.error !== "not_configured" && r.error !== "bad_body") {
          scheduleRefRetry();
        }
        return;
      }
      try {
        localStorage.setItem(key, today);
      } catch {
        /* storage blocked */
      }
      if (!sendRef || !pendingRef) return;
      if (r.refRetry) {
        scheduleRefRetry();
        return;
      }
      try {
        sessionStorage.setItem(refKey, pendingRef);
      } catch {
        /* storage blocked */
      }
    });

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [address, environment, day, pendingRef, refRetryTick]);
}
