"use client";
/**
 * Compact interactive 5-letter word availability checker for `/s/[text]` share pages.
 * Lets visitors who arrive from a friend's shared word immediately check whether their own
 * favorite 5-letter word is still unclaimed and jump straight into `/play?word=<WORD>`.
 *
 * Zero wallet imports. Only searches offered words (`useOfferedWords`); held-back words return
 * the single `heldLine` sentence with zero set or rarity leaks.
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import { TierMark } from "@/components/game/TierMark";
import { ArrowRight } from "@/components/game/ui/icons";
import { useWordLookup } from "@/components/game/useWordLookup";
import { wordPlayPath } from "@/lib/gameLinks";
import { NETWORK } from "@/lib/onchain/network";
import { NO_COLLAB, tierWith } from "@/lib/rarity";
import { heldLine } from "@/lib/sets/copy";
import { PRELAUNCH } from "@/lib/site";
import { fmtWord } from "@/lib/wordAmount";
import { cleanQuery, searchWords } from "./WordSearch";
import { useOfferedWords } from "./useOfferedWords";
import { useWordAvailability } from "./useWordAvailability";

export function WordAvailabilityChecker({ live = false, exclude }: { live?: boolean; exclude?: string }) {
  const [query, setQuery] = useState("");
  const { words: pool, offered } = useOfferedWords();

  const matches = useMemo(() => {
    if (!pool || query.length === 0 || query.length >= 5) return [];
    return searchWords(query, pool)
      .filter((w) => w !== exclude)
      .slice(0, 6);
  }, [pool, query, exclude]);

  const offeredMatch = query.length === 5 && offered?.has(query) ? query : null;
  const typed = useWordLookup(offered !== null && query.length === 5 && !offered.has(query) ? query : null);
  const notInDict = query.length === 5 && typed?.status === "none";
  const held = query.length === 5 && offered !== null && !offered.has(query) && typed !== null && typed.status !== "none";

  const { availability, loading } = useWordAvailability(offeredMatch, { enabled: live && offeredMatch !== null });
  const tier = offeredMatch ? tierWith(offeredMatch, NO_COLLAB) : null;
  const unit = NETWORK.isTestnet ? "test $WORD" : "$WORD";

  return (
    <section
      aria-label="Check if your word is unclaimed"
      className="cel-sm w-full max-w-lg rounded-2xl bg-card p-4 text-left sm:p-5"
    >
      <h2 className="font-display text-base font-extrabold text-ink">Is your favorite 5-letter word still unclaimed?</h2>
      <p className="mt-1 text-xs leading-snug text-ink/70">
        Every word in Lexigotchi has one owner. Type any 5-letter word to check its rarity and live status.
      </p>
      <div className="mt-3">
        <label htmlFor="share-word-check" className="sr-only">
          Check any 5-letter word
        </label>
        <input
          id="share-word-check"
          type="search"
          value={query}
          onChange={(e) => setQuery(cleanQuery(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches.length > 0) {
              e.preventDefault();
              setQuery(matches[0]);
            }
          }}
          placeholder="Type 5 letters…"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={5}
          className="w-full rounded-xl border-2 border-ink bg-paper px-3.5 py-2 font-display text-base font-medium tracking-wide text-ink placeholder:font-body placeholder:font-normal placeholder:tracking-normal placeholder:text-ink/40"
        />
      </div>

      {matches.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Matching words">
          {matches.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setQuery(m)}
              className="chip-bounce rounded-lg border-2 border-ink bg-paper px-2.5 py-0.5 text-xs font-medium text-ink"
            >
              {m}
            </button>
          ))}
        </div>
      )}

      {notInDict && (
        <p className="mt-2.5 text-xs text-candy-ink" aria-live="polite">
          {query} isn’t in the dictionary. Try another 5-letter word.
        </p>
      )}

      {held && (
        <p className="mt-2.5 text-xs text-ink/70" aria-live="polite">
          {heldLine(query)}
        </p>
      )}

      {offeredMatch && tier && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t-2 border-ink/10 pt-3" aria-live="polite">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <TierMark tier={tier} size={15} />
              <span className="font-display text-sm font-extrabold text-ink">{offeredMatch}</span>
              <span className="text-xs text-ink/70">· {tier}</span>
            </div>
            <div className="text-xs leading-snug text-ink/70">
              {availability?.state === "unclaimed" ? (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border-[1.25px] border-teal-ink/40 bg-wash-teal px-2 py-0.5 font-medium text-teal-ink">
                    Unclaimed
                  </span>
                  <span>Nobody owns {offeredMatch} yet.</span>
                </span>
              ) : availability?.state === "owned" && availability.salePriceWord !== null ? (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border-[1.25px] border-gold-deep/40 bg-wash-gold px-2 py-0.5 font-medium text-gold-ink">
                    For sale
                  </span>
                  <span>
                    Listed by{" "}
                    <Link href={`/c/${encodeURIComponent(availability.collectorSlug)}`} className="font-medium text-ink underline hover:text-candy">
                      {availability.ownerLabel}
                    </Link>{" "}
                    for <span className="fact text-ink">{fmtWord(availability.salePriceWord)}</span> {unit}.
                  </span>
                </span>
              ) : availability?.state === "owned" ? (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border-[1.25px] border-ink/25 bg-card px-2 py-0.5 font-medium text-ink/70">
                    Owned
                  </span>
                  <span>
                    Held by{" "}
                    <Link href={`/c/${encodeURIComponent(availability.collectorSlug)}`} className="font-medium text-ink underline hover:text-candy">
                      {availability.ownerLabel}
                    </Link>
                  </span>
                </span>
              ) : loading ? (
                <span>Checking live status…</span>
              ) : (
                <span>One of one on Base.</span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={`/s/${offeredMatch}`}
              className="text-xs font-medium text-teal-ink underline hover:text-candy"
            >
              View card
            </Link>
            {!PRELAUNCH && (
              <Link
                href={wordPlayPath(offeredMatch)}
                prefetch={false}
                className="press inline-flex select-none items-center justify-center gap-1.5 rounded-xl border-2 border-ink bg-candy-deep px-3 py-1.5 font-display text-xs font-extrabold text-paper [--sh:2px] [box-shadow:2px_2px_0_#1b1714]"
              >
                {availability?.state === "unclaimed"
                  ? `Claim ${offeredMatch}`
                  : availability?.state === "owned" && availability.salePriceWord !== null
                    ? "See on Market"
                    : "Open in game"}
                <ArrowRight weight="bold" size={13} aria-hidden />
              </Link>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
