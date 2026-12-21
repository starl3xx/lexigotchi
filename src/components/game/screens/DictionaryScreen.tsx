"use client";
/**
 * Dictionary: every claimable word (DICTIONARY_SIZE), who has it, and how close the player is to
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
 * - **This week's bounty** (starl3xx, 2026-11-30: "There should be an ability to search for words
 *   that meet the weekly bounty"): one chip, as on Spell, that keeps only the words that fit the
 *   theme, under every other filter, so "Can spell" or "Unclaimed" with it on finds the bounty
 *   words worth going after. The theme's test is the keeper's own (lib/themes). The Jackpot page's
 *   bounty half links here with it on (`nav("dictionary", "bounty")`).
 * - **The chips** (starl3xx, 2026-11-30): each row has a label (Show, Rarity, Bounty, Sets), and
 *   on a phone each row is one line that scrolls sideways (`ChipRow`; it wraps from sm), so the words start near
 *   the top. **Every chip counts what tapping it would show**, under everything else that is on:
 *   the quick filters, the rarities, the bounty, and the sets alike.
 * - **The search** finds letters anywhere in a word, or letters in place with `?` as any letter
 *   ("?a??e"), and says under the box what a pattern asks for. A search the chips leave empty
 *   offers "Clear filters", which keeps the search.
 */
import { useCallback, useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { DICTIONARY_SIZE } from "@/lib/dictionaryStats";
import { ALPHABET, type Tier } from "@/lib/economy";
import { DICT_SORTS, isPattern, listDictionary, patternLetters, type DictFilter, type DictSort, type EntryStatus } from "@/lib/dictionaryList";
import { article, bagTotals, distanceOf, elsewhereTotals, wordNeed } from "@/lib/wordNeed";
import { Button, Pill, Segmented } from "../primitives";
import { ChipCount, ChipRow, FilterChip, INPUT_CLS } from "../controls";
import { Lock } from "../ui/icons";
import { TierMark } from "../TierMark";
import { GameIcon } from "../GameIcon";
import { THEMES, sectionLetter, useGame, wordUnit } from "../state";
import { themePill } from "@/lib/themes";
import { useDictionary } from "../useDictionary";
import { SetsSection } from "../SetsSection";
import { DictionaryEntry } from "../DictionaryEntry";
import { useStoredChoice } from "../useStoredChoice";
import { useWishlist } from "../useWishlist";
import { useTierOf } from "../useRarity";
import { useMinuteClock, useSets } from "../useSets";
import { SetChips } from "../SetChips";
import { byNews, chosenSet, filterSets, setLines, setPhase, setPick, todaySets, upcomingSetsNote, upcomingSetsShort } from "../sets";

/** Rarest first, as Spell and the Market list them. */
const TIERS: (Tier | "All")[] = ["All", "Mythic", "Legendary", "Rare", "Uncommon", "Common"];
/** A page of the list: 80 words is 400 tiles, the most a slow phone draws without lagging the search. */
const PAGE = 80;
/** The chip rows' labels, one width, so every row's chips start in one column. */
const LABEL = "w-11";
const PLACE = ["first", "second", "third", "fourth", "fifth"];

export function DictionaryScreen() {
  const tierOf = useTierOf();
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
  // Dictionary view: Words vs Sets (mirrors Collection's Words | Letters). Tabs appear once at
  // least one set is public; deep links to "sets" (Today, reminders) land straight on Sets, while
  // links to "bounty" or "needs:<letter>" always land on Words.
  const [dictTab, setDictTab] = useState<"words" | "sets">(() => (g.state.section === "sets" ? "sets" : "words"));
  const [upcomingOpen, setUpcomingOpen] = useState(false);
  // This week's bounty: on or off, under every other filter. The Jackpot page's link turns it on.
  const themeKnown = g.state.bountyThemeKnown !== false;
  const theme = THEMES[g.state.bountyTheme];
  const [bountyOn, setBountyOn] = useState(g.state.section === "bounty");
  useEffect(() => {
    if (g.state.section === "bounty") setBountyOn(true);
    if (g.state.section === "sets") setDictTab("sets");
    else if (g.state.section === "bounty") setDictTab("words");
  }, [g.state.section, navSeq]);
  useEffect(() => {
    if (linked === null) return;
    setLetter(linked);
    setFilter("letter");
    // the link promises a number of cards ("and 45 more words"): a set or the bounty left on would show fewer
    setSetId(null);
    setBountyOn(false);
    setDictTab("words");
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
    return d.words.map((w) => distanceOf(w, here, elsewhere));
  }, [counting, d.here, d.all, d.words]);

  // The player's wishlist (../useWishlist; decisions.md #92): its own chip, a heart on each wished
  // word, and "Closest first" puts a wished word ahead of every other word as close.
  const wishes = useWishlist();
  const wished = wishes.set;
  // A filter that can't be answered yet shows everything, rather than an empty list. The
  // Wishlist with nothing on it (its last wish taken off) shows everything too.
  const needsCount = filter === "can" || filter === "one" || filter === "two" || filter === "letter";
  const activeFilter: DictFilter =
    (needsCount && !counting) || (!d.ownersKnown && filter !== "all" && filter !== "wished") || (filter === "letter" && letter === null) || (filter === "wished" && wished.size === 0)
      ? "all"
      : filter;
  // The list draws each word in its tiles: typing updates the box at once and the list a moment
  // later, so a slow phone never lags behind the keys.
  const query = useDeferredValue(q);
  // The sets the Sets row and Sets tab offer: released and revealed, soonest news first, and none
  // while the sets aren't known. A chosen set that is no longer offered filters nothing.
  const { sets, known, gate, released, total } = useSets();
  const now = useMinuteClock();
  const offered = useMemo(() => (known ? filterSets(sets, now, true) : []), [known, sets, now]);
  const shownSets = useMemo(() => (known ? byNews(sets, now) : []), [known, sets, now]);
  const liveSets = useMemo(() => (known ? todaySets(sets, now) : []), [known, sets, now]);
  const lockedCount = useMemo(() => (known ? sets.filter((s) => s.kind === "locked").length : 0), [known, sets]);
  const heldWords = known && released !== undefined ? Math.max(0, (total ?? DICTIONARY_SIZE) - released) : null;
  const hasPublicSets = shownSets.length > 0;
  const activeTab = hasPublicSets ? dictTab : "words";
  const leadLive = liveSets[0] ?? null;
  const openReminders = () => g.openSheet({ kind: "profile", focus: "reminders" });
  const picked = chosenSet(offered, setId);
  const pick = useMemo(() => (picked ? setPick(picked) : null), [picked]);
  const bounty = themeKnown && bountyOn ? theme.test : null;
  const isSetsTab = activeTab === "sets";
  const emptyList = useMemo(
    () => ({ words: [] as string[], counts: { can: 0, one: 0, two: 0, letter: 0 }, totals: { all: 0, unclaimed: 0, claimed: 0, wished: 0 } }),
    [],
  );
  const list = useMemo(
    () =>
      isSetsTab
        ? emptyList
        : listDictionary({ query, tier, filter: activeFilter, sort: counting ? sort : "az", letter, set: pick, bounty, wished }, d.statusOf, distances, tierOf, d.words),
    [isSetsTab, emptyList, query, tier, activeFilter, sort, counting, letter, pick, bounty, wished, d.statusOf, distances, tierOf, d.words],
  );
  // Each set's chip counts its words under the search, the rarity, the filter, and the bounty, as
  // the list would show them with that set chosen.
  const setCounts = useMemo(
    () =>
      isSetsTab
        ? new Map<number, number>()
        : new Map(
            offered.map((s) => [s.id, listDictionary({ query, tier, filter: activeFilter, sort: "az", letter, set: setPick(s), bounty, wished }, d.statusOf, distances, tierOf, d.words).words.length]),
          ),
    [isSetsTab, offered, query, tier, activeFilter, letter, bounty, wished, d.statusOf, distances, tierOf, d.words],
  );
  // The bounty's chip counts the same way: the words the list would show with it on.
  const bountyCount = useMemo(
    () =>
      isSetsTab
        ? 0
        : bountyOn
          ? list.words.length
          : !themeKnown
            ? 0
            : listDictionary({ query, tier, filter: activeFilter, sort: "az", letter, set: pick, bounty: theme.test, wished }, d.statusOf, distances, tierOf, d.words).words.length,
    [isSetsTab, bountyOn, list, query, tier, activeFilter, letter, pick, theme, wished, d.statusOf, distances, tierOf, d.words],
  );
  // Each rarity's chip counts the same way too (starl3xx, 2026-11-30: "Follow filters, add all"):
  // the words the list would show with that rarity chosen, so with "Can spell" on, Mythic says how
  // many Mythic words the player can spell. One pass over every rarity, grouped by the game's tier.
  const rarityCounts = useMemo(() => {
    if (isSetsTab) return { all: 0, by: new Map<Tier, number>() };
    const words =
      tier === "All" ? list.words : listDictionary({ query, tier: "All", filter: activeFilter, sort: "az", letter, set: pick, bounty, wished }, d.statusOf, distances, tierOf, d.words).words;
    const by = new Map<Tier, number>();
    for (const w of words) by.set(tierOf(w), (by.get(tierOf(w)) ?? 0) + 1);
    return { all: words.length, by };
  }, [isSetsTab, tier, list, query, activeFilter, letter, pick, bounty, wished, d.statusOf, distances, tierOf, d.words]);
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [query, tier, activeFilter, sort, letter, setId, bountyOn]);
  const linkedLetter = letter === null ? null : ALPHABET[letter].toLowerCase();

  // The words of the sets that are revealed and not yet unlocked: an entry counts the player's
  // letters against one, here as in its set's box, so the two never disagree (./DictionaryEntry,
  // `ahead`). A held word of a set nobody has seen is not in this, and stays as it was.
  const revealed = useMemo(() => new Set(sets.flatMap((s) => (s.kind === "revealed" ? s.words.map((x) => x.word) : []))), [sets]);

  const open = useCallback(
    (word: string, status: EntryStatus) =>
      status === "mine" ? g.openSheet({ kind: "word", word }) : g.openSheet({ kind: "lookup", word }),
    [g],
  );

  // Anything narrowing the list but the search: what "Clear filters" lets go of.
  const filtered = tier !== "All" || activeFilter !== "all" || !!pick || bountyOn;
  const clearFilters = () => {
    setTier("All");
    setFilter("all");
    setSetId(null);
    setBountyOn(false);
  };
  // The search as letters in place ("?a??e"): what it asks for, said under the box as it is typed.
  const typed = q.trim();
  const inPlace = isPattern(typed) ? patternLetters(typed) : null;

  const chip = (value: DictFilter, label: ReactNode, count?: number, off = false) => (
    <FilterChip key={value} active={activeFilter === value} onClick={() => setFilter(value)} disabled={off}>
      {label}
      {count !== undefined && <ChipCount n={count} active={activeFilter === value} />}
    </FilterChip>
  );

  return (
    <div className="space-y-3">
      {hasPublicSets ? (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between md:hidden">
            <h1 className="font-display text-2xl font-extrabold">Dictionary</h1>
            <span className="text-xs text-ink/70">
              You own {d.ownedSet.size}
              {d.claimedCount > 0 && <> · {d.claimedCount.toLocaleString("en-US")} claimed</>}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <Segmented
              className="w-full sm:w-auto sm:min-w-[16rem]"
              value={activeTab}
              onChange={setDictTab}
              options={[
                { value: "words", label: <>Words · {(d.offered ?? DICTIONARY_SIZE).toLocaleString("en-US")}</> },
                {
                  value: "sets",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      Sets · {shownSets.length}
                      {liveSets.length > 0 && <span aria-hidden className="inline-block size-1.5 rounded-full bg-gold" />}
                    </span>
                  ),
                },
              ]}
            />
            <span className="hidden text-xs text-ink/70 md:inline">
              You own {d.ownedSet.size}
              {d.claimedCount > 0 && <> · {d.claimedCount.toLocaleString("en-US")} claimed</>}
            </span>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 md:justify-end">
            <h1 className="font-display text-2xl font-extrabold md:hidden">Dictionary</h1>
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink/70">
              <span>
                You own {d.ownedSet.size}
                {d.claimedCount > 0 && <> · {d.claimedCount.toLocaleString("en-US")} claimed</>} · {(d.offered ?? DICTIONARY_SIZE).toLocaleString("en-US")} words
              </span>
              {lockedCount > 0 && (
                <>
                  <span aria-hidden>·</span>
                  <button
                    type="button"
                    aria-expanded={upcomingOpen}
                    onClick={() => setUpcomingOpen((v) => !v)}
                    className="inline-flex items-center gap-1 font-medium text-ink underline underline-offset-2"
                  >
                    <Lock weight="bold" size={12} aria-hidden />
                    {upcomingSetsShort(heldWords)}
                  </button>
                </>
              )}
            </span>
          </div>
          {lockedCount > 0 && upcomingOpen && (
            <div className="cel-sm flex flex-wrap items-center justify-between gap-2 rounded-xl bg-card px-3 py-2.5 text-xs text-ink/70">
              <span>
                <strong className="text-ink">Upcoming themed sets.</strong> {upcomingSetsNote(heldWords)} Names and words stay secret until a set is revealed.
              </span>
              <button type="button" onClick={openReminders} className="font-medium text-ink underline underline-offset-2">
                Set reminders
              </button>
            </div>
          )}
        </>
      )}

      {activeTab === "sets" ? (
        <SetsSection
          dict={d}
          counting={counting}
          tierOf={tierOf}
          claimFee={g.claimFee}
          wished={wished}
          onFilterSet={(id) => {
            // Drop any hidden Words-tab filters/search so jumping to a set never lands on an empty list.
            setQ("");
            setTier("All");
            setFilter("all");
            setBountyOn(false);
            setSetId(id);
            setDictTab("words");
          }}
          onOpenReminders={openReminders}
        />
      ) : (
        <>
          {leadLive && (
            <button
              type="button"
              onClick={() => setDictTab("sets")}
              className="cel-sm press flex w-full flex-wrap items-center justify-between gap-2 rounded-xl bg-card px-3 py-2 text-left"
            >
              <span className="flex flex-wrap items-center gap-2">
                <Pill className="bg-paper-dark text-gold-ink">{setPhase(leadLive, now) === "revealed" ? "Revealed" : "Live drop"}</Pill>
                <span className="text-sm font-extrabold text-ink">{leadLive.name}</span>
                <span className="text-xs text-ink/70">
                  {setLines(leadLive, now, gate).status}
                  {liveSets.length > 1 && ` · +${liveSets.length - 1} more`}
                </span>
              </span>
              <span className="text-xs font-medium text-ink underline underline-offset-2">Open Sets</span>
            </button>
          )}

          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search the dictionary… (? for any letter)"
            aria-label="Search the dictionary"
            autoComplete="off"
            spellCheck={false}
            className={`${INPUT_CLS} w-full font-display placeholder:font-body placeholder:font-normal`}
          />
          {inPlace && (
            <p className="-mt-1 text-xs text-ink/70">
              {typed.length > 5 ? (
                "A word has five letters."
              ) : inPlace.length === 0 ? (
                "Each ? is any letter. Type the letters you know in their places, as ?a??e."
              ) : (
                <>
                  Words with{" "}
                  {inPlace.map((x, i) => (
                    <span key={x.place}>
                      {i > 0 && (i === inPlace.length - 1 ? (inPlace.length > 2 ? ", and " : " and ") : ", ")}
                      <b className="need-letter">{x.letter}</b> as their {PLACE[x.place - 1]}
                      {i === 0 ? " letter" : ""}
                    </span>
                  ))}
                  .
                </>
              )}
            </p>
          )}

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

          <ChipRow label="Show" name="Filter words" scroll labelClassName={LABEL}>
            {chip("all", "All", list.totals.all)}
            {/* the player's wishlist, once it has a word (a heart in a word's view adds one) */}
            {wished.size > 0 && chip("wished", "Wishlist", list.totals.wished)}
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
            {/* who has a word is unknown until the owners are known: no count then, never a 0 */}
            {chip("unclaimed", "Unclaimed", d.ownersKnown ? list.totals.unclaimed : undefined, !d.ownersKnown)}
            {chip("claimed", "Claimed", d.ownersKnown ? list.totals.claimed : undefined, !d.ownersKnown)}
          </ChipRow>

          <ChipRow label="Rarity" scroll labelClassName={LABEL}>
            {TIERS.map((t) => (
              <FilterChip key={t} active={tier === t} onClick={() => setTier(t)}>
                {t !== "All" && <TierMark tier={t} size={12} />}
                {t}
                <ChipCount n={t === "All" ? rarityCounts.all : (rarityCounts.by.get(t) ?? 0)} active={tier === t} />
              </FilterChip>
            ))}
          </ChipRow>

          {/* the bounty's link lands here (GameApp scrolls to a link's `data-section`) */}
          {themeKnown && (
            <ChipRow label="Bounty" name="This week’s bounty" labelClassName={LABEL} data-section="bounty">
              {/* a chosen chip is never disabled, so the bounty can always be let go of (as a set can) */}
              <FilterChip active={bountyOn} onClick={() => setBountyOn((on) => !on)} disabled={!bountyOn && bountyCount === 0} title={`This week’s bounty: ${theme.name}`}>
                <GameIcon name="bounty" size={14} surface={bountyOn ? "dark" : "light"} />
                {themePill(theme.short)}
                <ChipCount n={bountyCount} active={bountyOn} />
              </FilterChip>
            </ChipRow>
          )}

          <SetChips sets={offered} counts={setCounts} chosen={picked?.id ?? null} onChoose={setSetId} scroll labelClassName={LABEL} />

          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
            {list.words.slice(0, shown).map((w, idx) => (
              // one entry, shared with the Sets view (../DictionaryEntry)
              // (a word of a REVEALED set is counted here as in its set's box: `ahead`)
              <DictionaryEntry key={w} word={w} d={d} counting={counting} tierOf={tierOf} claimFee={g.claimFee} onOpen={open} ahead={revealed.has(w)} wished={wished.has(w)} unit={wordUnit(g.state)} deferred={idx >= 12} />
            ))}
          </div>
          {list.words.length > shown && (
            <Button full variant="ghost" onClick={() => setShown((n) => n + PAGE)}>
              Show {Math.min(PAGE, list.words.length - shown)} more · {(list.words.length - shown).toLocaleString("en-US")} left
            </Button>
          )}
          {!d.wordsKnown && (
            // The words on offer aren't known yet (decisions.md #111): never "no words", and never the
            // whole dictionary, which would show the words held back for sets.
            <p className="py-8 text-center text-sm text-ink/70">{d.wordsFailed ? "Can’t open the dictionary right now. Trying again…" : "Opening the dictionary…"}</p>
          )}
          {d.wordsKnown && list.words.length === 0 && (
            <div className="py-8 text-center">
              <p className="text-sm text-ink/70">No words match.</p>
              {/* the search stays: a word typed is the player's, the chips are what hid it */}
              {filtered && (
                <Button size="sm" variant="ghost" className="mt-3" onClick={clearFilters}>
                  Clear filters
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
