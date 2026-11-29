"use client";
/**
 * Dictionary: every claimable word (WORD_COUNT), who has it, and how close the player is to
 * spelling it (decisions.md #31).
 *
 * - **An entry shows what the player holds.** Its tiles are the word as it would be claimed: a
 *   letter the player doesn't hold is an empty dashed slot, and the line under the name says where
 *   they stand ("You can spell it", "Needs a q", lib/wordNeed). A word someone else has steps back
 *   (faded tiles); one that is for sale, or the player's own, stays at full strength.
 * - **A tap opens the word** (sheets/LookupSheet): what's needed and how to get it. The player's
 *   own words open their card, as before.
 * - **Closest first** and the quick filters find the near misses (lib/dictionaryList). Spell
 *   already lists what the letters spell; this screen's new ground is one letter away.
 * - **Nothing is promised before the owners are known** (useDictionary): until the world read
 *   answers, entries say "Checking who owns it…", and the distance sort and filters wait.
 * - **The Market links in** (decisions.md #32): its "A q finishes QUINT, and 45 more words" lands
 *   here on those words (`nav("dictionary", "needs:q")`), under a chip that says "Only needs a q".
 *   The count is the Market's own, because both read lib/wordNeed's `finishingLetter`.
 * - **A set** (../SetChips, under the rarities): only that set's words, under every other filter.
 *   A revealed set is offered too, and its words are drawn as its box above draws them
 *   (lib/dictionaryList says why that is the one way a held-back word reaches this list).
 */
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { WORDS, WORD_COUNT } from "@/lib/dictionary";
import { ALPHABET, type Tier } from "@/lib/economy";
import { DICT_SORTS, listDictionary, type DictFilter, type DictSort, type EntryStatus } from "@/lib/dictionaryList";
import { article, bagTotals, distanceOf, elsewhereTotals, wordNeed } from "@/lib/wordNeed";
import { Button, Pill, Segmented } from "../primitives";
import { TierMark } from "../TierMark";
import { sectionLetter, usdApprox, useGame, wordUnit } from "../state";
import { UsdNote } from "../UsdNote";
import { useDictionary } from "../useDictionary";
import { SetsSection } from "../SetsSection";
import { DictionaryEntry } from "../DictionaryEntry";
import { useStoredChoice } from "../useStoredChoice";
import { useTierCounts, useTierOf } from "../useRarity";
import { useMinuteClock, useSets } from "../useSets";
import { SetChips } from "../SetChips";
import { chosenSet, filterSets, setPick } from "../sets";

/** Rarest first, as Spell and the Market list them. */
const TIERS: (Tier | "All")[] = ["All", "Mythic", "Legendary", "Rare", "Uncommon", "Common"];
/** A page of the list: 80 words is 400 tiles, the most a slow phone draws without lagging the search. */
const PAGE = 80;

export function DictionaryScreen() {
  const tierOf = useTierOf();
  const tierCounts = useTierCounts();
  const g = useGame();
  const d = useDictionary();
  const [q, setQ] = useState("");
  const [tier, setTier] = useState<Tier | "All">("All");
  // The Market's link (`needs:q`): the words one more q finishes. The letter's chip stays for the
  // visit, so the player can step out to another filter and back. An effect as well as the first
  // state, because the link can arrive while this screen is already showing; keyed on the
  // navigation too, so the same link followed again lands again.
  const linked = sectionLetter(g.state.section, "needs");
  const { navSeq } = g.state;
  const [letter, setLetter] = useState<number | null>(linked);
  const [filter, setFilter] = useState<DictFilter>(linked === null ? "all" : "letter");
  // The set chosen in the Sets row (../SetChips), by its id.
  const [setId, setSetId] = useState<number | null>(null);
  useEffect(() => {
    if (linked === null) return;
    setLetter(linked);
    setFilter("letter");
    // the link promises a number of cards ("and 45 more words"): a set left chosen would show fewer
    setSetId(null);
  }, [linked, navSeq]);
  const [sort, setSort] = useStoredChoice<DictSort>("lexigotchi:dictionary:sort", DICT_SORTS, "closest");

  // There is something to count once the player holds a letter and the owners are known. Before
  // that an absent owner means "unknown", and a distance would be a promise the game can't keep.
  const counting = d.hasLetters && d.ownersKnown;
  const distances = useMemo(() => {
    if (!counting) return null;
    const here = bagTotals(d.here);
    const elsewhere = elsewhereTotals(d.here, d.all);
    // every word's distance, once per bag: half a millisecond for the whole dictionary
    return WORDS.map((w) => distanceOf(w, here, elsewhere));
  }, [counting, d.here, d.all]);

  // A filter that can't be answered yet shows everything, rather than an empty list.
  const needsCount = filter === "can" || filter === "one" || filter === "two" || filter === "letter";
  const activeFilter: DictFilter =
    (needsCount && !counting) || (!d.ownersKnown && filter !== "all") || (filter === "letter" && letter === null) ? "all" : filter;
  // The list draws each word in its tiles: typing updates the box at once and the list a moment
  // later, so a slow phone never lags behind the keys.
  const query = useDeferredValue(q);
  // The sets the Sets row offers: released and revealed, soonest news first, and none while the
  // sets aren't known. A chosen set that is no longer offered filters nothing.
  const { sets, known } = useSets();
  const now = useMinuteClock();
  const offered = useMemo(() => (known ? filterSets(sets, now, true) : []), [known, sets, now]);
  const picked = chosenSet(offered, setId);
  const pick = useMemo(() => (picked ? setPick(picked) : null), [picked]);
  const list = useMemo(
    () => listDictionary({ query, tier, filter: activeFilter, sort: counting ? sort : "az", letter, set: pick }, d.statusOf, distances, tierOf),
    [query, tier, activeFilter, sort, counting, letter, pick, d.statusOf, distances, tierOf],
  );
  // Each set's chip counts its words under the search, the rarity, and the filter, as the list
  // would show them with that set chosen.
  const setCounts = useMemo(
    () =>
      new Map(
        offered.map((s) => [s.id, listDictionary({ query, tier, filter: activeFilter, sort: "az", letter, set: setPick(s) }, d.statusOf, distances, tierOf).words.length]),
      ),
    [offered, query, tier, activeFilter, letter, d.statusOf, distances, tierOf],
  );
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [query, tier, activeFilter, sort, letter, setId]);
  const linkedLetter = letter === null ? null : ALPHABET[letter].toLowerCase();

  // The words of the sets that are revealed and not yet unlocked: an entry counts the player's
  // letters against one, here as in its set's box, so the two never disagree (./DictionaryEntry,
  // `ahead`). A held word of a set nobody has seen is not in this, and stays as it was.
  const revealed = useMemo(() => new Set(sets.flatMap((s) => (s.kind === "revealed" ? s.words.map((x) => x.word) : []))), [sets]);

  const open = (word: string, status: EntryStatus) =>
    status === "mine" ? g.openSheet({ kind: "word", word }) : g.openSheet({ kind: "lookup", word });

  const chip = (value: DictFilter, label: ReactNode, count?: number, off = false) => (
    <button key={value} type="button" aria-pressed={activeFilter === value} onClick={() => setFilter(value)} disabled={off} className="group round-btn rounded-full disabled:opacity-40">
      <Pill className={activeFilter === value ? "bg-ink text-paper" : "bg-card transition-colors group-hover:bg-paper-dark"}>
        {label}
        {count !== undefined && <span className={activeFilter === value ? "text-paper/70" : "text-ink/70"}>·{count.toLocaleString("en-US")}</span>}
      </Pill>
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between md:justify-end">
        <h1 className="font-display text-2xl font-extrabold md:hidden">Dictionary</h1>
        <span className="text-xs text-ink/70">
          you own {d.ownedSet.size}
          {d.claimedCount > 0 && <> · {d.claimedCount.toLocaleString("en-US")} claimed</>} · {(d.offered ?? WORD_COUNT).toLocaleString("en-US")} words
        </span>
      </div>

      <SetsSection dict={d} counting={counting} tierOf={tierOf} claimFee={g.claimFee} />

      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="search the dictionary…"
        aria-label="Search the dictionary"
        autoComplete="off"
        spellCheck={false}
        className="w-full rounded-xl border-[3px] border-ink bg-card px-3 py-2.5 font-display text-sm font-medium placeholder:font-body placeholder:font-normal placeholder:text-ink/40"
      />

      {counting && (
        <Segmented
          className="w-full sm:w-80"
          value={sort}
          onChange={setSort}
          options={[
            { value: "closest", label: "Closest first" },
            { value: "az", label: "A to Z" },
          ]}
        />
      )}

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter words">
        {chip("all", "All")}
        {counting && chip("can", "Can spell", list.counts.can)}
        {counting && chip("one", "One away", list.counts.one)}
        {counting &&
          linkedLetter &&
          chip(
            "letter",
            <>
              Only needs {article(linkedLetter)} <b className="need-letter">{linkedLetter}</b>
            </>,
            list.counts.letter,
          )}
        {counting && chip("two", "Two away", list.counts.two)}
        {chip("unclaimed", "Unclaimed", undefined, !d.ownersKnown)}
        {chip("claimed", "Claimed", undefined, !d.ownersKnown)}
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Rarity">
        {TIERS.map((t) => (
          <button key={t} type="button" aria-pressed={tier === t} onClick={() => setTier(t)} className="group round-btn rounded-full">
            <Pill className={tier === t ? "bg-ink text-paper" : "bg-card transition-colors group-hover:bg-paper-dark"}>
              {t !== "All" && <TierMark tier={t} size={12} />}
              {t}
              {/* the count stays readable on the selected (ink) chip, as Spell's does */}
              {t !== "All" && <span className={tier === t ? "text-paper/70" : "text-ink/70"}>·{tierCounts[t as Tier]}</span>}
            </Pill>
          </button>
        ))}
      </div>

      <SetChips sets={offered} counts={setCounts} chosen={picked?.id ?? null} onChoose={setSetId} />
      {/* the words the entries' "≈$" figures are read with */}
      <UsdNote />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
        {list.words.slice(0, shown).map((w, idx) => (
          // one entry, shared with the Sets section above (../DictionaryEntry)
          // (a word of a REVEALED set is counted here as in its set's box: `ahead`)
          <DictionaryEntry key={w} word={w} d={d} counting={counting} tierOf={tierOf} claimFee={g.claimFee} onOpen={open} ahead={revealed.has(w)} usd={usdApprox} unit={wordUnit(g.state)} deferred={idx >= 12} />
        ))}
      </div>
      {list.words.length > shown && (
        <Button full variant="ghost" onClick={() => setShown((n) => n + PAGE)}>
          Show {Math.min(PAGE, list.words.length - shown)} more · {(list.words.length - shown).toLocaleString("en-US")} left
        </Button>
      )}
      {list.words.length === 0 && <p className="py-8 text-center text-sm text-ink/70">no words match.</p>}
    </div>
  );
}
