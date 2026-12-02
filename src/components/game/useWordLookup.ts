"use client";
/**
 * One word, asked of the server (GET /api/dictionary/word): on offer with its rank, held back for a
 * set, or no word. The browser has only the words on offer (decisions.md #111), so this is how it
 * tells "not a word" from "held back" for a typed word, and how the word view gets "the Nth rarest".
 * Plain React (no query client): the landing and collab pages use it too.
 *
 * An answer is kept for the page's life, by word, but for "held", which a release changes (it is
 * asked again by the next view). The words on offer stay the judge of what is offered: a caller
 * asks here only of a word it doesn't find among them, or for a rank.
 *
 * Unknown is not "no": null while the answer is on its way, or after a failed read (which tries
 * again by itself).
 */
import { useEffect, useState } from "react";
import type { WordLookup, WordLookupPayload } from "@/app/api/dictionary/word/route";

export type { WordLookup };

const RETRY_MS = 15_000;
const kept = new Map<string, WordLookup>();
const inFlight = new Map<string, Promise<WordLookup | null>>();

const keyOf = (word: string | null | undefined): string | null => (word && /^[A-Za-z]{5}$/.test(word) ? word.toUpperCase() : null);

function lookUp(word: string): Promise<WordLookup | null> {
  const known = kept.get(word);
  if (known) return Promise.resolve(known);
  let p = inFlight.get(word);
  if (!p) {
    p = fetch(`/api/dictionary/word?w=${word}`)
      .then(async (res) => {
        const body = res.ok ? ((await res.json()) as WordLookupPayload) : null;
        if (body?.ok !== true || body.word !== word) return null;
        const answer: WordLookup =
          body.status === "offered" ? { status: "offered", rank: body.rank } : body.status === "held" ? { status: "held", ...(body.rank ? { rank: body.rank } : {}) } : { status: "none" };
        if (answer.status !== "held") kept.set(word, answer);
        return answer;
      })
      .catch(() => null)
      .finally(() => inFlight.delete(word));
    inFlight.set(word, p);
  }
  return p;
}

/** The server's answer for `word` (five letters A to Z, any case), or null while it isn't known. Null asks nothing. */
export function useWordLookup(word: string | null | undefined): WordLookup | null {
  const key = keyOf(word);
  const [answer, setAnswer] = useState<{ key: string; value: WordLookup } | null>(null);
  useEffect(() => {
    if (!key || kept.has(key)) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = () =>
      void lookUp(key).then((value) => {
        if (!live) return;
        if (value) setAnswer({ key, value });
        else timer = setTimeout(attempt, RETRY_MS);
      });
    attempt();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [key]);
  if (!key) return null;
  return kept.get(key) ?? (answer?.key === key ? answer.value : null);
}

/** A word's rank across the whole dictionary (1 is the rarest), when the server gave one. */
export const rankBy = (answer: WordLookup | null): number | null => (answer && answer.status !== "none" && answer.rank ? answer.rank : null);

/** Is it a word? True, false, or null while unknown: from a lookup's answer. */
export const isWordBy = (answer: WordLookup | null): boolean | null => (answer ? answer.status !== "none" : null);
