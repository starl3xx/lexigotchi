"use client";
/**
 * The collab pitch's search of the dictionary (./CollabPage): a partner types a few letters and
 * sees every word that has them, to find the five that say who they are.
 *
 * It answers one question only: is this a word of the game? It says nothing of who owns a word or
 * whether a set holds it. On the test build that is test data, and a held word of a set that is
 * not revealed must never be told apart here.
 */
import { useMemo, useState } from "react";
import { WORDS } from "@/lib/dictionary";

/** Words listed before "and N more": a short query matches hundreds. */
export const SEARCH_SHOWN = 60;

/** The letters of a query, as the dictionary writes them: capitals, five at most. */
export const cleanQuery = (raw: string) => raw.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5);

/** Every word that has `q` in it: the ones that begin with it first, then by the alphabet. */
export function searchWords(q: string, words: readonly string[] = WORDS): string[] {
  if (!q) return [];
  const hits = words.filter((w) => w.includes(q));
  return [...hits.filter((w) => w.startsWith(q)), ...hits.filter((w) => !w.startsWith(q))];
}

/** What the search says of its result, in one line. */
export function searchLine(q: string, hits: readonly string[]): string {
  if (!q) return "Type a few letters to see every word that has them.";
  if (q.length === 5) return hits.length > 0 ? `${q} is in the dictionary.` : `${q} is not in the dictionary.`;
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
  const hits = useMemo(() => searchWords(q), [q]);
  const more = hits.length - SEARCH_SHOWN;
  const exactHit = q.length === 5 && hits.length > 0 ? hits[0] : null;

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
        className="mt-4 w-full rounded-xl border-[3px] border-ink bg-card px-4 py-3 text-lg font-medium tracking-wide outline-none placeholder:font-normal placeholder:tracking-normal placeholder:text-ink/40 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-candy"
      />
      <p className="mt-3 text-sm text-ink/70" aria-live="polite">
        {searchLine(q, hits)}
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
      {!q && onPick && suggestions && suggestions.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-ink/70">Try:</span>
          {suggestions.map((w) => {
            const active = selected === w;
            return (
              <button
                key={w}
                type="button"
                aria-pressed={active}
                onClick={() => onPick(w)}
                className={`rounded-lg border-2 border-ink px-2.5 py-0.5 text-sm font-medium tracking-wide transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-candy ${
                  active ? "bg-ink text-paper" : "bg-card text-ink hover:bg-tileFace"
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
                className={
                  onPick
                    ? undefined
                    : "rounded-lg border-2 border-ink bg-card px-2 py-0.5 text-sm font-medium tracking-wide"
                }
              >
                {onPick ? (
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onPick(w)}
                    className={`rounded-lg border-2 border-ink px-2 py-0.5 text-sm font-medium tracking-wide transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-candy ${
                      active ? "bg-ink text-paper" : "bg-card text-ink hover:bg-tileFace"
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
