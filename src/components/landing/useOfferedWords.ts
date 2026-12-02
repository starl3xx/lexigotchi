"use client";
/**
 * The words the game offers now, for a page outside the game (the landing page's card playground,
 * the collab pitch's search), which has no query client: GET /api/dictionary/words, read once a page
 * and kept (decisions.md #111). A held word is in no list these pages draw from.
 *
 * Unknown is not "every word": while the read is on its way, or after it failed, `words` is null and
 * a page lists nothing. A failed read tries again by itself.
 */
import { useEffect, useMemo, useState } from "react";
import type { OfferedPayload } from "@/app/api/dictionary/words/route";

const RETRY_MS = 15_000;

let kept: readonly string[] | null = null;
let inFlight: Promise<readonly string[] | null> | null = null;

function load(): Promise<readonly string[] | null> {
  if (kept) return Promise.resolve(kept);
  inFlight ??= fetch("/api/dictionary/words")
    .then(async (res) => {
      const body = res.ok ? ((await res.json()) as OfferedPayload) : null;
      if (body?.ok === true) kept = body.words;
      return kept;
    })
    .catch(() => null)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export function useOfferedWords(): { words: readonly string[] | null; offered: ReadonlySet<string> | null; failed: boolean } {
  const [words, setWords] = useState<readonly string[] | null>(kept);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (words) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = () =>
      void load().then((w) => {
        if (!live) return;
        if (w) {
          setWords(w);
          setFailed(false);
        } else {
          setFailed(true);
          timer = setTimeout(attempt, RETRY_MS);
        }
      });
    attempt();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [words]);
  const offered = useMemo(() => (words ? new Set(words) : null), [words]);
  return { words, offered, failed };
}
