"use client";
/**
 * The collab pitch's search of the dictionary (./CollabPage): a partner types a few letters and
 * sees every word that has them, to find the five that say who they are.
 */
import { useMemo, useState } from "react";
import { heldLine } from "@/lib/sets/copy";
import { useWordLookup, type WordLookup } from "@/components/game/useWordLookup";
import { useOfferedWords } from "./useOfferedWords";

/** Words listed before "and N more": a short query matches hundreds. */
export const SEARCH_SHOWN = 60;

/** The letters of a query, as the dictionary writes them: capitals, five at most. */
export const cleanQuery = (raw: string) => raw.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5);

/** Every word that has `q` in it: the ones that begin with it first, then by the alphabet. */
export function searchWords(q: string, words: readonly string[]): string[] {
  if (!q) return [];
  const hits = words.filter((w) => w.includes(q));
  return [...hits.filter((w) => w.startsWith(q)), ...hits.filter((w) => !w.startsWith(q))];
}

/**
 * What the search says of its result, in one line. `offered` is the words the game offers
 * (decisions.md #111): a dictionary word it doesn't offer is held back for a set, and says so in
 * the game's one sentence. Null while it isn't known. `typed` is the server's answer for a whole
 * word the search didn't find (`useWordLookup`: the browser has no word list), null while unknown.
 */
export function searchLine(q: string, hits: readonly string[], offered: ReadonlySet<string> | null, typed: WordLookup | null): string {
  if (!q) return "Type a few letters to see every word that has them.";
  if (offered === null) return "Opening the dictionary…";
  if (q.length === 5) {
    if (hits.length > 0) return `${q} is in the dictionary.`;
    if (typed === null) return `Looking up ${q}…`;
    // a word, and not among the words on offer: held back (the words on offer are the judge)
    return typed.status === "none" ? `${q} is not in the dictionary.` : heldLine(q);
  }
  if (hits.length === 0) return `No word has “${q}” in it.`;
  return hits.length === 1 ? `1 word has “${q}” in it.` : `${hits.length.toLocaleString("en-US")} words have “${q}” in them.`;
}

export function WordSearch({
  onPick,
  selected,
  suggestions,
}: {
  /** Optional handler: tapping a matched word previews it on the live card. */
  onPick?: (word: string) => void;
  /** Currently previewed word, highlighted without shifting layout. */
  selected?: string;
  /** Optional dictionary words shown as quick-try buttons when the query is empty. */
  suggestions?: readonly string[];
} = {}) {
  const [q, setQ] = useState("");
  // Only the words the game offers (decisions.md #111): a word held back for a set is never found here.
  const { words: pool, offered } = useOfferedWords();
  const hits = useMemo(() => (pool ? searchWords(q, pool) : []), [q, pool]);
  // the quick-try words too: only those the game offers, and none until that is known
  const shownSuggestions = useMemo(() => (offered && suggestions ? suggestions.filter((w) => offered.has(w)) : []), [offered, suggestions]);
  const more = hits.length - SEARCH_SHOWN;
  const exactHit = q.length === 5 && hits.length > 0 ? hits[0] : null;
  // a whole word the list doesn't have: a word held back, or no word? The server says (#111)
  const typed = useWordLookup(pool && q.length === 5 && hits.length === 0 ? q : null);

  return (
    <div className="cel rounded-2xl bg-paper p-6">
      <label htmlFor="collab-word-search" className="font-display text-xl font-extrabold">
        Search the dictionary
      </label>
      <input
        id="collab-word-search"
        value={q}
        onChange={(e) => setQ(cleanQuery(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onPick && hits.length > 0) {
            e.preventDefault();
            onPick(hits[0]);
          }
        }}
        placeholder="A few letters"
        inputMode="text"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={5}
        className="mt-4 w-full rounded-xl border-2 border-ink bg-card px-4 py-3 text-lg font-medium tracking-wide text-ink placeholder:font-normal placeholder:tracking-normal placeholder:text-ink/40"
      />
      <p className="mt-3 text-sm text-ink/70" aria-live="polite">
        {searchLine(q, hits, offered, typed)}
      </p>
      {onPick && exactHit && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => onPick(exactHit)}
            className="press rounded-xl border-2 border-ink bg-gold px-3.5 py-1.5 text-sm font-medium text-ink shadow-[2px_2px_0_#1b1714] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-candy"
          >
            Preview {exactHit} on the card
          </button>
        </div>
      )}
      {!q && onPick && shownSuggestions.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-ink/70">Try:</span>
          {shownSuggestions.map((w) => {
            const active = selected === w;
            return (
              <button
                key={w}
                type="button"
                aria-pressed={active}
                onClick={() => onPick(w)}
                className={`chip-bounce rounded-lg border-2 border-ink px-2.5 py-0.5 text-sm font-medium tracking-wide focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-candy ${
                  active ? "bg-ink text-paper" : "bg-card text-ink"
                }`}
              >
                {w}
              </button>
            );
          })}
        </div>
      )}
      {hits.length > 0 && q.length < 5 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Words found">
          {hits.slice(0, SEARCH_SHOWN).map((w) => {
            const active = selected === w;
            return (
              <li
                key={w}
                className={onPick ? undefined : "rounded-lg border-[1.25px] border-ink/25 bg-card px-2 py-0.5 text-sm font-medium tracking-wide"}
              >
                {onPick ? (
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onPick(w)}
                    className={`chip-bounce rounded-lg border-2 border-ink px-2 py-0.5 text-sm font-medium tracking-wide focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-candy ${
                      active ? "bg-ink text-paper" : "bg-card text-ink"
                    }`}
                  >
                    {w}
                  </button>
                ) : (
                  w
                )}
              </li>
            );
          })}
          {more > 0 && <li className="px-1 py-0.5 text-sm text-ink/70">and {more.toLocaleString("en-US")} more</li>}
        </ul>
      )}
    </div>
  );
}
