"use client";
/**
 * The words this browser has LEARNED are held back (decisions.md #97), one at a time.
 *
 * Since #111 the game is sent the words on offer, and a word not among them is held, so this is a
 * backstop only: a claim whose proof answers `not_released` (a list a moment old) marks the word
 * held at once (`useSets().held`, `entryStatus`), until its set is released.
 *
 * Kept for the page's life only. A word of a released set is dropped by `useSets`, which reads the
 * released sets' words.
 */
import { useSyncExternalStore } from "react";

let learned: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const EMPTY: ReadonlySet<string> = new Set();

/** Remember that `word` is held back (UPPERCASE). */
export function learnHeld(word: string): void {
  const w = word.trim().toUpperCase();
  if (learned.has(w)) return;
  learned = new Set([...learned, w]);
  for (const l of listeners) l();
}

/** Forget everything learned (tests). */
export function forgetLearnedHeld(): void {
  learned = new Set();
  for (const l of listeners) l();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The words learned so far. A new object only when one is added, so it can key a memo. */
export function useLearnedHeld(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, () => learned, () => EMPTY);
}

/**
 * The held words a screen may know: the public words of revealed sets (a teaser's headliners, a
 * collab set's five) and the words learned one at a time, less any word of a released set. Pure.
 */
export function knownHeld(learnedWords: ReadonlySet<string>, revealedWords: Iterable<string>, releasedWords: ReadonlySet<string>): ReadonlySet<string> {
  const out = new Set<string>(revealedWords);
  for (const w of learnedWords) if (!releasedWords.has(w)) out.add(w);
  return out;
}
