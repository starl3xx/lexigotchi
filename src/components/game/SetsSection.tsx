"use client";
/**
 * The Dictionary's Sets section (decisions.md, "Reserved word sets"): themed groups of words that
 * unlock later.
 *
 * - A set nobody has seen yet is a LOCKED slot: "A new set is coming", and nothing else. The game
 *   itself knows nothing more (the server tells it only that a slot exists).
 * - A REVEALED set shows its name and its words, and counts down to its unlock. A word can't be
 *   claimed yet, but its entry already counts the player's letters against it, and a tap opens
 *   its view, so they can get ready (decisions.md, "A set's moments in the game").
 * - A RELEASED set's words are words like any others: a tap opens the word. For its first day it
 *   says "First day: one word per player" and counts down to when it opens to everyone. For a day
 *   after its unlock it still shows its words (sets.ts setPhase); once it is old news it folds to
 *   its name (its words are in the list below like any others).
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
 * Nothing shows until the sets are known, and nothing shows when there are none.
 */
import { useState } from "react";
import type { Tier } from "@/lib/economy";
import { DictionaryEntry, type Dict } from "./DictionaryEntry";
import { Pill } from "./primitives";
import { Lock } from "./ui/icons";
import { byNews, firstDayAhead, firstDayNote, setLines, setPhase, setStanding, type ShownSet } from "./sets";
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
}

function SetCard({ set, now, gate, dict, counting, tierOf, claimFee, wished }: { set: ShownSet; now: number; gate: boolean } & Entries) {
  const [all, setAll] = useState(false);
  const openWord = useOpenWord();
  const lines = setLines(set, now, gate);
  const released = set.kind === "released";
  // How many of its words have owners, and whether the player has their words of its first day:
  // from every word of the set, shown or not.
  const standing = set.kind === "released" ? setStanding(set, set.words.map((w) => dict.statusOf(w.word)), now, gate) : null;
  // A set unlocked more than a day ago, with no first day running, is old news: it stays folded to
  // its name, so the Dictionary's top doesn't fill with every set there has ever been.
  const folded = setPhase(set, now) === "old";
  const words = all ? set.words : folded ? [] : set.words.slice(0, PREVIEW);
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
      {/* Each word is the Dictionary's own entry (./DictionaryEntry). A revealed set's (`ahead`) can't
          be claimed yet: its dashed edge says so, and its letters are counted all the same. */}
      {/* Each word is the Dictionary's own entry (./DictionaryEntry), in its compact form. A revealed
          set's (`ahead`) can't be claimed yet: its dashed edge says so, and its letters are counted
          all the same. As many columns as fit a card that holds five small tiles (112 px of
          tiles, its padding, and its edge): two on a phone, more in a wide box. */}
      <div data-set-words className={words.length > 0 ? "mt-2 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2" : "hidden"}>
        {words.map((w) => (
          <DictionaryEntry key={w.word} word={w.word} d={dict} counting={counting} tierOf={tierOf} claimFee={claimFee} onOpen={(word) => openWord(word)} ahead={!released} wished={!!wished?.has(w.word)} compact />
        ))}
      </div>
      {(folded || set.words.length > PREVIEW) && (
        <button onClick={() => setAll((v) => !v)} className="round-btn mt-2 rounded-full text-xs font-medium text-ink/70 underline underline-offset-2">
          {all ? (folded ? "Hide its words" : "Show fewer") : folded ? `Show its ${set.words.length} ${set.words.length === 1 ? "word" : "words"}` : `Show all ${set.words.length} ${set.kind === "revealed" && set.more ? "headliners" : "words"}`}
        </button>
      )}
    </div>
  );
}

/**
 * `dict` is what the Dictionary knows of every word (useDictionary), `counting` whether the
 * player's letters are counted against a word, and `tierOf` / `claimFee` a word's rarity and fee:
 * the screen's own, so a set's words and the list under them are worked out once and say the same.
 */
export function SetsSection({ dict, counting, tierOf, claimFee, wished }: Entries) {
  const { known, sets, gate } = useSets();
  const now = useMinuteClock();
  if (!known || sets.length === 0) return null;
  const locked = sets.filter((s) => s.kind === "locked").length;
  // What is open to claim comes first, then what is revealed, then old news (sets.ts byNews).
  const shown = byNews(sets, now);
  return (
    // `data-section`: where a link to the sets lands (Today's card, a notice; lib/gameLinks.ts).
    <section className="space-y-2" aria-label="Sets" data-section="sets">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg font-extrabold">Sets</h2>
        <span className="text-xs text-ink/70">groups of words that unlock later</span>
      </div>
      <div className="grid gap-2 lg:grid-cols-2">
        {shown.map((s) => (
          <SetCard key={s.id} set={s} now={now} gate={gate} dict={dict} counting={counting} tierOf={tierOf} claimFee={claimFee} wished={wished} />
        ))}
        {Array.from({ length: locked }, (_, i) => (
          <div key={`locked-${i}`} className="flex items-center gap-3 rounded-xl border-2 border-dashed border-ink/30 p-3">
            <Pill className="bg-paper-dark">
              <Lock weight="bold" size={12} /> Locked
            </Pill>
            <span className="font-display text-[15px] font-extrabold text-ink/70">A new set is coming</span>
          </div>
        ))}
      </div>
    </section>
  );
}
