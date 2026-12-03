"use client";
/**
 * The Dictionary's Sets view (decisions.md, "Reserved word sets"): themed groups of words that
 * unlock later, shown in the Dictionary's Sets tab once at least one set is public.
 *
 * - Forthcoming LOCKED sets never render one card per draft: when public sets exist, all remaining
 *   locked sets collapse into a single compact "More coming" footer bar with the held-back word
 *   count and a link to Profile reminders. When only locked sets exist, this section renders
 *   nothing and DictionaryScreen notes them quietly in its top stats line.
 * - A REVEALED set shows its name and its words, and counts down to its unlock. A word can't be
 *   claimed yet, but its entry already counts the player's letters against it, and a tap opens
 *   its view, so they can get ready (decisions.md, "A set's moments in the game").
 * - A RELEASED set's words are words like any others: a tap opens the word. For its first day it
 *   says "First day: one word per player" and counts down to when it opens to everyone. For a day
 *   after its unlock it still shows its words (sets.ts setPhase); once it is old news it folds to
 *   its name in the Unlocked sets group below live drops.
 * - **A word here is the Dictionary's own entry** (./DictionaryEntry; the owner, 2026-11-28: "this
 *   needs to show the letters in terms of what I have and what I'm missing", "also needs to show
 *   words that have been claimed, let me know that I've already claimed my limit"): the letters
 *   the player holds and the ones they miss, "You can spell it", whose it is, "Yours". Under the
 *   set's name it says how many of its words are claimed, and, in a first day, that the player
 *   has the words the day allows them (sets.ts setStanding).
 *
 * - A COLLAB set (one made with a partner; decisions.md, "Collab sets") says so under its name,
 *   with the partner's name and link. A set whose first day has a rule of its own (an allowlist, or
 *   a token's holders) says who that day is open to, before the unlock and during the day.
 *
 * Nothing shows until the sets are known, and nothing shows when no set is public yet.
 */
import { useState } from "react";
import { DICTIONARY_SIZE } from "@/lib/dictionaryStats";
import type { Tier } from "@/lib/economy";
import { DictionaryEntry, type Dict } from "./DictionaryEntry";
import { Pill } from "./primitives";
import { Lock } from "./ui/icons";
import { byNews, firstDayAhead, firstDayNote, setLines, setPhase, setStanding, upcomingSetsNote, type ShownSet } from "./sets";
import { useOpenWord } from "./useDictionary";
import { useMinuteClock, useSets } from "./useSets";
import { TEASER_NOTE } from "@/lib/sets/copy";

/** Words shown before "Show all": a set may hold dozens. */
const PREVIEW = 8;

/** What the Dictionary screen hands the section, and the section hands each entry (./DictionaryEntry says what each is). */
interface Entries {
  dict: Dict;
  counting: boolean;
  tierOf: (word: string) => Tier;
  claimFee: (word: string) => number;
  /** The player's wishlist (decisions.md #92), handed in like the rest: a wished word wears its heart here as in the list below. */
  wished?: ReadonlySet<string>;
  /** Jump to the Dictionary's Words tab filtered to this set. */
  onFilterSet?: (id: number) => void;
  /** Open Profile reminders from the upcoming-sets footer. */
  onOpenReminders?: () => void;
}

function SetCard({ set, now, gate, dict, counting, tierOf, claimFee, wished, onFilterSet }: { set: ShownSet; now: number; gate: boolean } & Entries) {
  const [all, setAll] = useState(false);
  const openWord = useOpenWord();
  const lines = setLines(set, now, gate);
  const released = set.kind === "released";
  // How many of its words have owners, and whether the player has their words of its first day:
  // from every word of the set, shown or not.
  const standing = set.kind === "released" ? setStanding(set, set.words.map((w) => dict.statusOf(w.word)), now, gate) : null;
  // A set unlocked more than a day ago, with no first day running, is old news: it stays folded to
  // its name so the Sets catalog stays scannable as sets accumulate.
  const folded = setPhase(set, now) === "old";
  const words = all ? set.words : folded ? [] : set.words.slice(0, PREVIEW);
  const hasExpand = folded || set.words.length > PREVIEW;
  return (
    <div className="cel-sm rounded-xl bg-card p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="font-display text-[15px] font-extrabold leading-tight">{lines.title}</h3>
        <span className={`text-xs font-medium ${released && !lines.gated ? "text-teal-ink" : "text-ink/70"}`}>{lines.status}</span>
      </div>
      {lines.partner && (
        <p className="mt-0.5 text-[13px] leading-snug text-ink/70">
          A collaboration with{" "}
          {lines.partner.url ? (
            // A partner's link is the operator's own entry, checked to be https; it still opens apart from the game.
            <a href={lines.partner.url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-ink underline underline-offset-2">
              {lines.partner.name}
            </a>
          ) : (
            <span className="font-medium text-ink">{lines.partner.name}</span>
          )}
        </p>
      )}
      {lines.rule && (
        <p className="mt-1 text-[13px] leading-snug text-ink/70">
          <span className="font-medium text-gold-ink">{lines.rule}.</span>{" "}
          {set.kind === "released" ? firstDayNote(set.perPlayerLimit, lines.openTo ? set.firstDay : "verified", set.firstDayLabel) : null}
        </p>
      )}
      {!lines.rule && lines.openTo && <p className="mt-1 text-[13px] leading-snug text-ink/70">{firstDayAhead(lines.openTo)}</p>}
      {/* A revealed themed set is a teaser (decisions.md #97): its headliners, and the rest stay a surprise. */}
      {set.kind === "revealed" && set.more && <p className="mt-1 text-[13px] leading-snug text-ink/70">{TEASER_NOTE}</p>}
      {standing && (standing.claimed || standing.limit) && (
        <p className="mt-1 text-[13px] leading-snug text-ink/70">
          {standing.claimed && <span>{standing.claimed}.</span>}
          {standing.claimed && standing.limit && " "}
          {standing.limit && <span className="font-medium text-teal-ink">{standing.limit}</span>}
        </p>
      )}
      {/* Each word is the Dictionary's own entry (./DictionaryEntry), in its compact form. A revealed
          set's (`ahead`) can't be claimed yet: its dashed edge says so, and its letters are counted
          all the same. As many columns as fit a card that holds five small tiles (112 px of
          tiles, its padding, and its edge): two on a phone, more in a wide box. */}
      <div data-set-words className={words.length > 0 ? "mt-2 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2" : "hidden"}>
        {words.map((w) => (
          <DictionaryEntry key={w.word} word={w.word} d={dict} counting={counting} tierOf={tierOf} claimFee={claimFee} onOpen={(word) => openWord(word)} ahead={!released} wished={!!wished?.has(w.word)} compact />
        ))}
      </div>
      {(hasExpand || onFilterSet) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          {hasExpand && (
            <button type="button" onClick={() => setAll((v) => !v)} className="round-btn rounded-full text-xs font-medium text-ink/70 underline underline-offset-2">
              {all ? (folded ? "Hide its words" : "Show fewer") : folded ? `Show its ${set.words.length} ${set.words.length === 1 ? "word" : "words"}` : `Show all ${set.words.length} ${set.kind === "revealed" && set.more ? "headliners" : "words"}`}
            </button>
          )}
          {onFilterSet && (
            <button type="button" onClick={() => onFilterSet(set.id)} className="round-btn rounded-full text-xs font-medium text-ink underline underline-offset-2">
              {folded ? "Filter in Words" : "View in Words"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * `dict` is what the Dictionary knows of every word (useDictionary), `counting` whether the
 * player's letters are counted against a word, and `tierOf` / `claimFee` a word's rarity and fee:
 * the screen's own, so a set's words and the list under them are worked out once and say the same.
 */
export function SetsSection({ dict, counting, tierOf, claimFee, wished, onFilterSet, onOpenReminders }: Entries) {
  const { known, sets, gate, released, total } = useSets();
  const now = useMinuteClock();
  if (!known) return null;
  // What is open to claim comes first, then what is revealed, then old news (sets.ts byNews).
  const shown = byNews(sets, now);
  if (shown.length === 0) return null;
  const locked = sets.filter((s) => s.kind === "locked").length;
  const heldWords = released !== undefined ? Math.max(0, (total ?? DICTIONARY_SIZE) - released) : null;
  const live = shown.filter((s) => setPhase(s, now) !== "old");
  const past = shown.filter((s) => setPhase(s, now) === "old");
  const cardProps = { now, gate, dict, counting, tierOf, claimFee, wished, onFilterSet };

  return (
    // `data-section`: where a link to the sets lands (Today's card, a notice; lib/gameLinks.ts).
    <section className="space-y-4" aria-label="Sets" data-section="sets">
      {live.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="font-display text-lg font-extrabold">{past.length > 0 ? "Live & upcoming" : "Sets"}</h2>
            <span className="text-xs text-ink/70">{past.length > 0 ? "active drops and countdowns" : "groups of words that unlock later"}</span>
          </div>
          <div className={live.length > 1 ? "grid gap-2 lg:grid-cols-2" : "grid gap-2"}>
            {live.map((s) => (
              <SetCard key={s.id} set={s} {...cardProps} />
            ))}
          </div>
        </div>
      )}

      {past.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="font-display text-lg font-extrabold">Unlocked sets</h2>
            <span className="text-xs text-ink/70">
              {past.length} released · words open to claim or trade
            </span>
          </div>
          <div className={past.length > 1 ? "grid gap-2 lg:grid-cols-2" : "grid gap-2"}>
            {past.map((s) => (
              <SetCard key={s.id} set={s} {...cardProps} />
            ))}
          </div>
        </div>
      )}

      {locked > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-dashed border-ink/30 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Pill className="bg-paper-dark">
              <Lock weight="bold" size={12} /> More coming
            </Pill>
            <span className="text-xs text-ink/70">{upcomingSetsNote(heldWords)}</span>
          </div>
          {onOpenReminders && (
            <button
              type="button"
              onClick={onOpenReminders}
              className="text-xs font-medium text-ink underline underline-offset-2"
            >
              Set reminders
            </button>
          )}
        </div>
      )}
    </section>
  );
}
