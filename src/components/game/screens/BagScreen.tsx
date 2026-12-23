"use client";
/**
 * Bag (Collection): your words, as cards (components/cards), and your loose letters (tap a
 * lowercase one to raise it). It opens on Words while you have words, or while they are still on
 * their way (starl3xx, 2026-11-25: "bag should default to words first"); a player with none lands
 * on Letters.
 *
 * Polished (decisions.md #102, C1-C4): unified top bar with contextual actions, ruled open-tabletop
 * earnings ribbon, engraved Part headers & compact footer strip on Letters, Rarest letter sort,
 * and inline word search when holding 12+ words.
 */
import { useEffect, useMemo, useState } from "react";
import { Button, EmptyState, Segmented } from "../primitives";
import { ChipCount, FilterChip, INPUT_CLS, Select } from "../controls";
import { Part } from "../market/bits";
import { LetterTile } from "../LetterTile";
import { BagWordCard } from "../../cards/BagWordCard";
import { feedAllLabel, wordsToFeed } from "../feedAll";
import { useWakeCost } from "../useWakeCost";
import { usePrefersReducedMotion } from "../motionPrefs";
import { useWake } from "../wake/wakeRun";
import { forSaleLower, forSaleUpper, hunger, idxToChar, useGame, mineLower, mineUpper, spendLower, type OwnedWord } from "../state";
import { letterNames, onSaleIds } from "@/lib/market/forSale";
import { demandLabel } from "@/lib/market/demand";
import { GameWalletNotice } from "../GameWalletNotice";
import { WordsPending, wordsUnknown } from "../WordsPending";
import { EarningsLine } from "../EarningsLine";
import { roundLetters } from "../rollRound";
import {
  LETTER_SORTS,
  WORD_FILTERS,
  WORD_FILTER_LABEL,
  WORD_SORTS,
  WORD_SORT_LABEL,
  filterWordsByQuery,
  matchesWord,
  sortLetters,
  sortWords,
  wordFilterCounts,
  type LetterSort,
  type WordFilter,
  type WordSort,
} from "../bagView";
import { useForSale } from "../useForSale";
import { useWordCases } from "../useShop";
import { useWordSceneLookup } from "../../scenes/useWordScene";
import { useStoredChoice } from "../useStoredChoice";
import { useLetterDemand } from "../useLetterDemand";

const BAG_PAGE = 24;

export function BagScreen() {
  const g = useGame();
  const { state } = g;
  // The tab the player chose; until they choose, Words when there are words (or they are loading).
  const [chosenTab, setTab] = useState<"letters" | "words" | null>(null);
  const tab = chosenTab ?? (state.section === "letters" || !(state.words.length > 0 || wordsUnknown(state)) ? "letters" : "words");

  const [letterSort, setLetterSort] = useStoredChoice<LetterSort>("lexi:bag:letters:sort", LETTER_SORTS, "az");
  const [wordFilter, setWordFilter] = useStoredChoice<WordFilter>("lexi:bag:words:filter", WORD_FILTERS, "all");
  const [wordSort, setWordSort] = useStoredChoice<WordSort>("lexi:bag:words:sort", WORD_SORTS, "best");
  const [wordQuery, setWordQuery] = useState("");
  const forSale = useForSale();
  const cases = useWordCases();
  const sceneOf = useWordSceneLookup();
  const demand = useLetterDemand();
  const ctx = useMemo(
    () => ({
      hungerOf: (w: OwnedWord) => hunger(w),
      forSale: new Set(forSale.keys()),
      cased: new Set(cases.cased.keys()),
    }),
    [forSale, cases.cased],
  );
  const counts = useMemo(() => wordFilterCounts(state.words, ctx), [state.words, ctx]);
  // A filter whose words all left (sold, staked, woken) shows everything rather than an empty list.
  const filter = counts[wordFilter] > 0 ? wordFilter : "all";
  const searchOn = state.words.length >= 12;
  const shown = useMemo(() => {
    const filteredWords = state.words.filter((w) => matchesWord(w, filter, ctx));
    return sortWords(searchOn ? filterWordsByQuery(filteredWords, wordQuery) : filteredWords, wordSort, ctx.hungerOf);
  }, [state.words, filter, ctx, searchOn, wordQuery, wordSort]);
  const [wordLimit, setWordLimit] = useState(BAG_PAGE);
  useEffect(() => {
    setWordLimit(BAG_PAGE);
  }, [filter, wordSort, wordQuery]);
  const visibleWords = useMemo(() => shown.slice(0, wordLimit), [shown, wordLimit]);
  const hiddenByFilter = useMemo(
    () =>
      searchOn && filter !== "all" && shown.length === 0 && wordQuery.trim()
        ? filterWordsByQuery(state.words, wordQuery).length
        : 0,
    [searchOn, filter, shown.length, wordQuery, state.words],
  );
  const toFeed = useMemo(() => wordsToFeed(state.words), [state.words]);
  const wakeCost = useWakeCost(toFeed);
  // Wake all: every card on the screen takes its small part (cards/BagWordCard, game/wake)
  const wake = useWake();
  const reduced = usePrefersReducedMotion();

  const lowerOwned = useMemo(
    () => sortLetters(state.lower.map((c, i) => ({ i, c })).filter((x) => x.c > 0), letterSort),
    [state.lower, letterSort],
  );
  const upperOwned = useMemo(
    () => sortLetters(state.upper.map((c, i) => ({ i, c })).filter((x) => x.c > 0), letterSort),
    [state.upper, letterSort],
  );
  const lowerCount = state.lower.reduce((a, b) => a + b, 0);
  const upperCount = state.upper.reduce((a, b) => a + b, 0);
  // An empty bag points at the free pack only while the server says it's there to take
  // (docs/messaging.md: "No letters yet. Your free pack is waiting."). "No letters yet" is for a bag
  // that has never held anything: letters spelled into words leave the loose counts too, so a player
  // with words (or whose words haven't loaded) reads "No loose letters" (Bugbot on #205).
  const fl = g.freeLetters;
  const packWaiting = !!fl && !fl.packTaken && !fl.packStop;
  const newBag = lowerCount + upperCount === 0 && state.words.length === 0 && !wordsUnknown(state);

  // The union bag counts everything the player's linked wallets hold; the difference from the
  // connected wallet's own counts is what spelling/rolling can't touch from here.
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const elsewhere =
    lowerCount + upperCount - (sum(mineLower(state)) + sum(mineUpper(state)));

  // A round rolls only letters out of the Market: letters on sale are out of play (decisions.md #115).
  const canRollSeveral = Boolean(g.rollRounds && roundLetters(spendLower(state)).length > 1);
  const onSale = onSaleIds(forSaleLower(state), forSaleUpper(state));

  return (
    <div className="space-y-3">
      <GameWalletNotice />

      {/* C1: Unified top bar — Words/Letters switch on the left, contextual actions on the right */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Segmented
          className="w-full sm:w-auto sm:min-w-[16rem]"
          value={tab}
          onChange={setTab}
          options={[
            { value: "words", label: <>Words · {state.words.length}</> },
            { value: "letters", label: <>Letters · {lowerCount + upperCount}</> },
          ]}
        />
        {tab === "words" ? (
          <div className="flex flex-wrap items-center gap-2">
            {/* Wake all (yours and the words you care for): one send, the free first. */}
            {toFeed.length > 0 && (
              <span className="inline-flex flex-wrap items-center gap-2">
                <Button size="sm" variant="teal" onClick={() => wake(toFeed, { all: true, reduced })}>
                  {feedAllLabel(toFeed)}
                </Button>
                {wakeCost.ready && wakeCost.cost.shortText && (
                  <span className={`text-xs tabular-nums ${wakeCost.cost.isFree ? "font-medium text-teal-ink" : "text-ink/70"}`}>
                    {wakeCost.cost.shortText}
                  </span>
                )}
              </span>
            )}
            <Button size="sm" variant={toFeed.length > 0 ? "ghost" : "teal"} onClick={() => g.nav("claim")}>
              + Spell
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => g.nav("mint")}>
            Mint packs
          </Button>
        )}
      </div>

      {tab === "letters" ? (
        <div className="space-y-4">
          {lowerOwned.length + upperOwned.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Segmented
                className="w-full text-xs sm:w-auto sm:min-w-[17rem]"
                value={letterSort}
                onChange={setLetterSort}
                options={[
                  { value: "az", label: "A to Z" },
                  { value: "most", label: "Most first" },
                  { value: "rare", label: "Rarest" },
                ]}
              />
              {lowerOwned.length > 0 && <span className="text-xs text-ink/70">Tap any lowercase tile to raise it</span>}
            </div>
          )}
          {elsewhere > 0 && (
            <p className="text-xs text-ink/70">
              {elsewhere} of these live in your linked wallets. They count in your collection, but
              spelling and rolling use the connected wallet’s letters.
            </p>
          )}

          {/* C3: Engraved tabletop Part header for lowercase letters */}
          <Part
            title={<>lowercase · {lowerCount}</>}
            action={
              canRollSeveral ? (
                <Button variant="gold" size="sm" onClick={() => g.openSheet({ kind: "rollRound" })}>
                  Roll several at once
                </Button>
              ) : undefined
            }
            aside={!canRollSeveral && lowerOwned.length > 0 ? "tap to raise →" : undefined}
          >
            {lowerOwned.length === 0 ? (
              <EmptyState
                icon="collection"
                title={newBag ? "No letters yet" : "No loose letters"}
                sub={packWaiting ? "Your free pack is waiting." : "Mint a pack to fill your collection."}
              />
            ) : (
              <div className={LETTER_GRID}>
                {lowerOwned.map(({ i, c }) => (
                  <BagLetter
                    key={i}
                    char={idxToChar(i)}
                    count={c}
                    looking={demand[i]}
                    title={`Raise ${idxToChar(i).toLowerCase()} → ${idxToChar(i)}`}
                    onClick={() => g.openSheet({ kind: "roll", target: { kind: "loose", idx: i } })}
                  />
                ))}
              </div>
            )}
          </Part>

          {upperCount > 0 && (
            <Part title={<>UPPERCASE · {upperCount}</>} aside={!g.market.lettersClosed ? "tap to list on the Market" : undefined}>
              <div className={LETTER_GRID}>
                {upperOwned.map(({ i, c }) => {
                  const canSellHere = (mineUpper(state)[i] ?? 0) > 0 && !g.market.lettersClosed;
                  return (
                    <BagLetter
                      key={i}
                      char={idxToChar(i)}
                      upper
                      count={c}
                      looking={demand[i]}
                      title={canSellHere ? `${idxToChar(i)} (raised): tap to list on the Market` : `${idxToChar(i)} (raised)`}
                      onClick={canSellHere ? () => g.openSheet({ kind: "sellLetter", letterId: i + 26 }) : undefined}
                    />
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-ink/70">Raised letters go into any word, with lowercase ones or on their own. Spell one in Spell.</p>
            </Part>
          )}

          {/* Letters for sale stay in the Collection, out of play (decisions.md #115): say which. */}
          {onSale.length > 0 && (
            <p className="text-xs text-ink/70">
              For sale: {letterNames(onSale)}. {onSale.length === 1 ? "It stays" : "They stay"} in your Collection, but you can’t spell or roll with{" "}
              {onSale.length === 1 ? "it" : "them"} until you take {onSale.length === 1 ? "it" : "them"} off sale.
            </p>
          )}

          {/* C3: Compact tabletop footer strip (replaces stacked full-width desktop ghost buttons) */}
          <div className="grid grid-cols-1 gap-2 border-t border-dashed border-ink/15 pt-3 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
            <Button size="sm" variant="ghost" onClick={() => g.nav("mint")}>
              Mint more letters
            </Button>
            {lowerCount + upperCount > 0 && (
              <Button size="sm" variant="ghost" onClick={() => g.nav("swap", "sellLetters")}>
                Sell letters on the Market
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* C2: Ruled open-tabletop earnings ribbon + quiet staked/waking summary.
              No intermediate wrapper div so CSS `empty:hidden` hides the band cleanly when both are absent. */}
          {state.words.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-dashed border-ink/15 py-2 empty:hidden">
              <EarningsLine className="min-w-0 flex-1" />
              {counts.staked > 0 && (
                <span className="fact shrink-0 text-xs text-ink/70">
                  {counts.staked} staked{counts.needsFood > 0 ? ` · ${counts.needsFood} need waking` : ""}
                </span>
              )}
            </div>
          )}

          {state.words.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              {/* Room above and below for the chips' hover lift and shadow, and no vertical scrolling: a
                  box that scrolls sideways clips up and down too (the Market's row showed it). */}
              <div className="-my-1 -ml-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto overflow-y-hidden px-1 py-2" role="group" aria-label="Show">
                {WORD_FILTERS.filter((f) => f === "all" || counts[f] > 0).map((f) => (
                  <FilterChip key={f} active={filter === f} onClick={() => setWordFilter(f)}>
                    {WORD_FILTER_LABEL[f]}
                    <ChipCount n={f === "all" ? state.words.length : counts[f]} active={filter === f} />
                  </FilterChip>
                ))}
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                {/* C4: Inline word search for larger collections (12+ words) */}
                {state.words.length >= 12 && (
                  <input
                    type="search"
                    value={wordQuery}
                    onChange={(e) => setWordQuery(e.target.value)}
                    placeholder="Search your words…"
                    aria-label="Search your words"
                    autoComplete="off"
                    spellCheck={false}
                    className={`${INPUT_CLS} min-w-0 flex-1 py-1.5 text-base sm:w-40 sm:flex-none md:text-xs`}
                  />
                )}
                <label className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-ink/70">
                  Sort
                  <Select value={wordSort} onChange={(e) => setWordSort(e.target.value as WordSort)}>
                    {WORD_SORTS.map((s) => (
                      <option key={s} value={s}>
                        {WORD_SORT_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>
            </div>
          )}

          {state.words.length === 0 ? (
            <div>
              {/* the words' read may be on its way, or have failed: "no words" would be wrong then */}
              {wordsUnknown(state) ? (
                <WordsPending />
              ) : (
                <EmptyState icon="spell" title="No words yet" sub="Five letters make one." />
              )}
            </div>
          ) : shown.length === 0 && wordQuery.trim() ? (
            hiddenByFilter > 0 ? (
              <p className="py-4 text-sm text-ink/70">
                {hiddenByFilter === 1 ? "1 word" : `${hiddenByFilter} words`} matching “{wordQuery.trim()}”{" "}
                {hiddenByFilter === 1 ? "is" : "are"} hidden by your “{WORD_FILTER_LABEL[filter]}” filter.{" "}
                <button type="button" onClick={() => setWordFilter("all")} className="font-medium text-ink underline">
                  Show all
                </button>
              </p>
            ) : (
              <p className="py-4 text-sm text-ink/70">
                No word in your collection matches “{wordQuery.trim()}”.{" "}
                <button type="button" onClick={() => setWordQuery("")} className="font-medium text-ink underline">
                  Clear search
                </button>
              </p>
            )
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-x-2.5 gap-y-3.5 lg:grid-cols-3">
                {visibleWords.map((w, idx) => (
                  <BagWordCard key={w.word} word={w} scene={sceneOf(w.word)} price={forSale.get(w.word)} cased={cases.cased.has(w.word)} deferred={idx >= 12} />
                ))}
              </div>
              {shown.length > visibleWords.length && (
                <div className="flex justify-center">
                  <Button size="sm" variant="ghost" onClick={() => setWordLimit((n) => n + BAG_PAGE)}>
                    Show more ({shown.length - visibleWords.length} left)
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}


/** Phones: six flat tiles a row. Desktop: the letters as characters (the rig's bust art), sized to
 *  fill the wider column instead of a thin row of small squares across an empty page. */
const LETTER_GRID = "grid grid-cols-6 gap-2.5 md:grid-cols-[repeat(auto-fill,76px)] md:gap-3";

function BagLetter(props: { char: string; upper?: boolean; count: number; looking?: number; title: string; onClick?: () => void }) {
  const { looking, ...tileProps } = props;
  const label = demandLabel(looking);
  return (
    <div className="flex flex-col items-center">
      <div className="md:hidden">
        <LetterTile {...tileProps} />
      </div>
      <div className="hidden md:block">
        <LetterTile {...tileProps} size={68} />
      </div>
      {label && (
        <span className="mt-1 whitespace-nowrap text-center text-[10px] font-medium leading-none text-teal-ink">
          {label}
        </span>
      )}
    </div>
  );
}
