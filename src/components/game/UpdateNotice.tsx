"use client";
/**
 * Subtle "New update ready" refresh pill for long-lived `/play` tabs and Farcaster mini-app
 * sessions.
 *
 * - Silent in local dev (`NEXT_PUBLIC_BUILD_ID` is empty) and never fires right after page load.
 * - Checks `GET /api/version` when the tab returns to focus (throttled to 2 min) and every 10 min
 *   while visible.
 * - Hides while onboarding or a modal sheet is open so it never interrupts a transaction or dialog.
 * - Dismissing a build remembers that build ID in `sessionStorage` so it stays quiet until a
 *   subsequent version ships.
 */
import { useEffect, useRef, useState } from "react";
import {
  detectNewerBuild,
  normalizeBuildId,
  VERSION_FOCUS_THROTTLE_MS,
  VERSION_POLL_INTERVAL_MS,
} from "@/lib/appVersion";
import { ArrowClockwise, X } from "./ui/icons";

const LOCAL_BUILD_ID = normalizeBuildId(process.env.NEXT_PUBLIC_BUILD_ID ?? "");
const DISMISSED_KEY = "lexigotchi:dismissedBuildId";

function readDismissed(): string | null {
  try {
    return sessionStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

function writeDismissed(buildId: string): void {
  try {
    sessionStorage.setItem(DISMISSED_KEY, buildId);
  } catch {
    /* ignore private-mode storage restrictions */
  }
}

export function UpdateNotice({ hidden = false }: { hidden?: boolean }) {
  const [availableBuild, setAvailableBuild] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const lastCheckAtRef = useRef<number>(Date.now());
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!LOCAL_BUILD_ID) return;
    let alive = true;

    const check = async (force = false) => {
      if (!alive || inFlightRef.current) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      const now = Date.now();
      if (!force && now - lastCheckAtRef.current < VERSION_FOCUS_THROTTLE_MS) return;
      lastCheckAtRef.current = now;
      inFlightRef.current = true;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok || !alive) return;
        const data = (await res.json().catch(() => null)) as { buildId?: unknown } | null;
        if (!alive) return;
        const newer = detectNewerBuild(LOCAL_BUILD_ID, data?.buildId, readDismissed());
        if (newer) setAvailableBuild(newer);
      } catch {
        /* offline or transient network error — stay quiet */
      } finally {
        inFlightRef.current = false;
      }
    };

    const onWake = () => void check(false);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void check(false);
    };

    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => void check(true), VERSION_POLL_INTERVAL_MS);

    return () => {
      alive = false;
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, []);

  if (!availableBuild || hidden) return null;

  const dismiss = () => {
    writeDismissed(availableBuild);
    setAvailableBuild(null);
  };

  const refresh = () => {
    setReloading(true);
    window.location.reload();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-[55] flex justify-center px-3 md:bottom-5"
    >
      <div className="cel-sm pointer-events-auto inline-flex items-center gap-2 rounded-full bg-card py-1.5 pl-3 pr-1.5 text-xs text-ink">
        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-teal-ink" />
        <span className="font-medium">New update ready</span>
        <button
          type="button"
          onClick={refresh}
          disabled={reloading}
          className="press inline-flex items-center gap-1 rounded-full bg-teal px-2.5 py-1 font-display text-xs font-extrabold text-ink transition-opacity disabled:opacity-60"
        >
          <ArrowClockwise
            size={12}
            weight="bold"
            aria-hidden
            className={reloading ? "animate-spin" : undefined}
          />
          {reloading ? "Refreshing…" : "Refresh"}
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss update notice"
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-ink/70 transition-colors hover:bg-ink/5 hover:text-ink"
        >
          <X size={13} weight="bold" aria-hidden />
        </button>
      </div>
    </div>
  );
}
