"use client";
/**
 * Client hook for anonymous per-letter demand counts (`GET /api/market/demand`).
 * Returns a 26-element array (a..z) where entries < 2 are always 0.
 * Uses a lightweight module-level 5-minute cache so screens rendered without a QueryClient
 * (e.g. unit tests) stay safe and multiple mounts share one request.
 */
import { useEffect, useState } from "react";
import { useGame } from "./state";

const EMPTY: number[] = Array.from({ length: 26 }, () => 0);
const TTL_MS = 5 * 60_000;

let cached: { counts: number[]; at: number } | null = null;
let inflight: Promise<number[]> | null = null;

async function fetchDemand(): Promise<number[]> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.counts;
  inflight ??= fetch("/api/market/demand")
    .then(async (res) => {
      if (!res.ok) return EMPTY;
      const body = (await res.json().catch(() => null)) as { ok?: boolean; counts?: unknown } | null;
      if (!body?.ok || !Array.isArray(body.counts) || body.counts.length !== 26) return EMPTY;
      const counts = body.counts.map((n) => (typeof n === "number" && Number.isFinite(n) ? n : 0));
      cached = { counts, at: Date.now() };
      return counts;
    })
    .catch(() => cached?.counts ?? EMPTY)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useLetterDemand(): number[] {
  const { state } = useGame();
  const [counts, setCounts] = useState<number[]>(() =>
    state.chainBacked && cached && Date.now() - cached.at < TTL_MS ? cached.counts : EMPTY,
  );

  useEffect(() => {
    if (!state.chainBacked) return;
    let alive = true;
    void fetchDemand().then((next) => {
      if (alive) setCounts(next);
    });
    return () => {
      alive = false;
    };
  }, [state.chainBacked]);

  return state.chainBacked ? counts : EMPTY;
}
