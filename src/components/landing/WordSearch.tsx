"use client";
/**
 * The collab pitch's search of the dictionary (./CollabPage): a partner types a few letters and
 * sees every word that has them, to find the five that say who they are.
 *
 * When `reservedWords` is passed (sponsor-held words marked unavailable in /admin → Dictionary),
 * those words are flagged as already reserved so a prospective partner doesn't build a shortlist
 * around words another sponsor already locked. Private themed sets are never passed here, and no
 * partner name or ownership data is ever shown.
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
export function searchLine(q: string, hits: readonly string[], reserved?: ReadonlySet<string>): string {
  if (!q) return "Type a few letters to see every word that has them.";
  if (q.length === 5) {
    if (hits.length === 0) return `${q} is not in the dictionary.`;
    if (reserved?.has(hits[0])) return `${q} is in the dictionary, but already reserved for another set.`;
    return `${q} is in the dictionary.`;
  }
  if (hits.length === 0) return `No word has “${q}” in it.`;
  return hits.length === 1 ? `1 word has “${q}” in it.` : `${hits.length.toLocaleString("en-US")} words have “${q}” in them.`;
}

export function WordSearch({
  onPick,
  selected,
  suggestions,
  reservedWords,
}: {
  /** Optional handler: tapping a matched word previews it on the live card. */
  onPick?: (word: string) => void;
  /** Currently previewed word, highlighted without shifting layout. */
  selected?: string;
  /** Optional dictionary words shown as quick-try buttons when the query is empty. */
  suggestions?: readonly string[];
  /** Sponsor-held words marked unavailable on pitch pages (flat list, no partner names). */
  reservedWords?: readonly string[];
} = {}) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => searchWords(q), [q]);
  const reserved = useMemo(
    () => (reservedWords && reservedWords.length > 0 ? new Set(reservedWords.map((w) => w.toUpperCase())) : undefined),
    [reservedWords],
  );
  const more = hits.length - SEARCH_SHOWN;
  const exactHit = q.length === 5 && hits.length > 0 ? hits[0] : null;
  const exactReserved = exactHit ? Boolean(reserved?.has(exactHit)) : false;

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
            const firstOpen = hits.find((w) => !reserved?.has(w));
            if (firstOpen) {
              e.preventDefault();
              onPick(firstOpen);
            }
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
        {searchLine(q, hits, reserved)}
      </p>
      {onPick && exactHit && !exactReserved && (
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
      {exactHit && exactReserved && (
        <p className="mt-2 inline-flex items-center rounded-full border-[1.25px] border-ink/25 bg-card px-2.5 py-0.5 text-xs font-medium text-ink/70">
          Reserved for another set
        </p>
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
            const isReserved = Boolean(reserved?.has(w));
            return (
              <li
                key={w}
                className={
                  onPick && !isReserved
                    ? undefined
                    : isReserved
                      ? "rounded-lg border-[1.25px] border-dashed border-ink/25 bg-card/60 px-2 py-0.5 text-sm font-medium tracking-wide text-ink/70"
                      : "rounded-lg border-[1.25px] border-ink/25 bg-card px-2 py-0.5 text-sm font-medium tracking-wide"
                }
              >
                {isReserved ? (
                  <span title={`${w} is already reserved for another set`}>
                    <span className="line-through">{w}</span>{" "}
                    <span className="text-xs font-normal">(reserved)</span>
                  </span>
                ) : onPick ? (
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
