"use client";
/**
 * Client hook for live word availability on `/` (LandingCardPlayground) and `/s/[text]`
 * (WordAvailabilityChecker). Zero wallet or query-client imports.
 *
 * Returns server-provided initial availability immediately with zero network request; fetches
 * `/api/dictionary/word?w=<WORD>&live=1` on demand only when `enabled` is true and the word is
 * not already cached. Unknown / error always stays `null` ("Unknown is not 'no'").
 */
import { useEffect, useState } from "react";
import type { WordLookupPayload } from "@/app/api/dictionary/word/route";
import type { WordAvailability } from "@/lib/wordAvailability";

const cache = new Map<string, WordAvailability>();
const inflight = new Map<string, Promise<WordAvailability | null>>();

/** Clear cached availability entries (used by tests between runs). */
export function clearWordAvailabilityCache(): void {
  cache.clear();
  inflight.clear();
}

function fetchAvailability(word: string): Promise<WordAvailability | null> {
  const hit = cache.get(word);
  if (hit) return Promise.resolve(hit);
  let p = inflight.get(word);
  if (!p) {
    p = fetch(`/api/dictionary/word?w=${word}&live=1`)
      .then(async (res) => {
        if (!res.ok) return null;
        const body = (await res.json()) as WordLookupPayload;
        if (body.ok !== true || body.word !== word || body.status !== "offered" || !body.availability) {
          return null;
        }
        cache.set(word, body.availability);
        return body.availability;
      })
      .catch(() => null)
      .finally(() => inflight.delete(word));
    inflight.set(word, p);
  }
  return p;
}

export function useWordAvailability(
  word: string | null | undefined,
  opts: {
    initial?: Readonly<Record<string, WordAvailability>> | null;
    enabled?: boolean;
  } = {},
): { availability: WordAvailability | null; loading: boolean } {
  const key = word && /^[A-Za-z]{5}$/.test(word) ? word.toUpperCase() : null;
  const seeded = key ? (opts.initial?.[key] ?? cache.get(key) ?? null) : null;
  const shouldFetch = Boolean(opts.enabled && key && !seeded);
  const [fetched, setFetched] = useState<{ key: string; value: WordAvailability | null } | null>(null);

  useEffect(() => {
    if (!shouldFetch || !key) return;
    let alive = true;
    void fetchAvailability(key).then((value) => {
      if (alive) setFetched({ key, value });
    });
    return () => {
      alive = false;
    };
  }, [shouldFetch, key]);

  if (!key) return { availability: null, loading: false };
  if (seeded) return { availability: seeded, loading: false };
  if (!shouldFetch) return { availability: null, loading: false };
  if (fetched?.key === key) return { availability: fetched.value, loading: false };
  return { availability: null, loading: true };
}
