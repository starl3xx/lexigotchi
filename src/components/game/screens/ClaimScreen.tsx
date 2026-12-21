"use client";
/**
 * Spell: build a word from any 5 of your letters, in any mix of lowercase and UPPERCASE, and claim a
 * valid dictionary word (decisions.md #17, #102).
 *
 * Polished (decisions.md #102, S1-S3, S5; S4 skipped so word rows keep the same `.cel-sm` outline
 * as Dictionary entries):
 * - S1: Side-by-side Spelling Desk on desktop (focal cel-bordered Rack card on the left beside the
 *       open-tabletop Unused Letters tray on the right; stacks cleanly on phone).
 * - S2: Single top rule strip + single concise claim-fee ladder above Possible Words.
 * - S3: Instant rarity, bounty, and wishlist preview on the rack + tactile Button.
 * - S5: Compact 2-row filter bar (Search + Rarest/A-Z on row 1; Rarity + Bounty chips on row 2).
 */
import { useCallback, useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { TIERS, type Tier } from "@/lib/economy";
import { claimAction, claimLadderLive } from "@/lib/claimFee";
import { cantClaim } from "@/lib/dictionaryList";
import { heldLine } from "@/lib/sets/copy";
import { Button, Card, EmptyState, Pill, TierBadge, Segmented } from "../primitives";
import { ChipCount, FilterChip, INPUT_CLS } from "../controls";
import { Part } from "../market/bits";
import { TierMark } from "../TierMark";
import { useWorld } from "../useWorld";
import { LetterTile, WordTiles } from "../LetterTile";
import { EngravedMark } from "../EngravedMark";
import { THEMES, anagramsOf, canSpell, charToIdx, claimCase, fmtWord, forSaleLower, forSaleUpper, idxToChar, spendLower, spendUpper, spellableNow, useGame, wordAndUsd } from "../state";
import { letterNames, onSaleIds } from "@/lib/market/forSale";
import { themePill } from "@/lib/themes";
import { GameIcon } from "../GameIcon";
import { CaretRight } from "../ui/icons";
import { useWishlist } from "../useWishlist";
import { takeQueuedSpell } from "../spellHandoff";
import { useDictionary, useOpenWord } from "../useDictionary";
import { useTierOf } from "../useRarity";
import { useMinuteClock, useSets } from "../useSets";
import { SetChips } from "../SetChips";
import { DictionaryEntry } from "../DictionaryEntry";
import { chosenSet, filterSets } from "../sets";
import { hiddenBySearch, needleOf, spellList, typedWhy, type SpellOrder } from "../spellList";
import { isWordBy, useWordLookup } from "../useWordLookup";
import { usePlaceCues } from "../useSound";

/** A tile in the rack or the tray: a letter (0..25) and its case. */
type Tile = { i: number; upper: boolean };

/**
 * The case each letter of `word` takes when claimed from these rack tiles: a letter the rack holds
 * in UPPERCASE uses that tile first. Only the count per case matters, so any order is the same claim.
 */
export function rackCases(word: string, rack: readonly Tile[]): boolean[] {
  const upper = new Map<number, number>();
  for (const t of rack) if (t.upper) upper.set(t.i, (upper.get(t.i) ?? 0) + 1);
  return [...word].map((ch) => {
    const i = charToIdx(ch);
    const left = upper.get(i) ?? 0;
    if (left <= 0) return false;
    upper.set(i, left - 1);
    return true;
  });
}

/** Which letters the tray and the word list show (starl3xx: "show all letters a player has, of
 *  every case, and then let them filter upper- or lower-case"). */
export type CaseFilter = "all" | "lower" | "upper";

const NONE: readonly number[] = new Array(26).fill(0);

/**
 * What a filter does to the bag and to a claim. "all" spells in any mix of cases and claims each
 * letter UPPERCASE where there's one (claimCase); "lower" and "upper" spell from that case alone
 * and claim the whole word in it, so "upper" lists exactly the words born earning.
 */
export function filterBag(show: CaseFilter, lower: readonly number[], upper: readonly number[]) {
  return {
    lower: show === "upper" ? NONE : lower,
    upper: show === "lower" ? NONE : upper,
    casesFor: (word: string): boolean[] =>
      show === "all" ? claimCase(word, upper) : [...word].map(() => show === "upper"),
  };
}

export function ClaimScreen() {
  const tierOf = useTierOf();
  const g = useGame();
  const { state } = g;
  const [rack, setRack] = useState<Tile[]>([]);
  const [handoff, setHandoff] = useState(0);
  const [show, setShow] = useState<CaseFilter>("all");
  usePlaceCues({ count: rack.length, handoff });

  // MINE, not the union: Words.claim consumes letters from msg.sender — spelling with a linked
  // wallet's letters would build a transaction the contract is guaranteed to revert. And less what
  // is on sale (decisions.md #115): a listed letter stays out of every word until it comes off sale.
  const lower = spendLower(state);
  const upper = spendUpper(state);
  const onSale = onSaleIds(forSaleLower(state), forSaleUpper(state));
  const bag = useMemo(() => filterBag(show, lower, upper), [show, lower, upper]);
  const owned = useMemo(() => new Set(state.words.map((w) => w.word)), [state.words]);

  // A word handed over from the Dictionary's word view (../spellHandoff) starts on the rack, in
  // the case a quick claim would use (UPPERCASE first), if these letters still spell it. Once, on
  // arrival: the rack is the player's from then on.
  useEffect(() => {
    const w = takeQueuedSpell();
    if (!w || !canSpell(w, lower, upper)) return;
    const cases = claimCase(w, upper);
    setHandoff((h) => h + 1);
    setRack([...w].map((ch, k) => ({ i: charToIdx(ch), upper: cases[k] })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rackCount = (t: Tile) => rack.filter((x) => x.i === t.i && x.upper === t.upper).length;
  const held = (t: Tile) => (t.upper ? upper : lower)[t.i];
  const lowerCount = lower.reduce((a, b) => a + b, 0);
  const upperCount = upper.reduce((a, b) => a + b, 0);
  // The loose letters the filter shows, UPPERCASE first (as Today lists them). The rack keeps its
  // tiles across filters, so a word can mix cases picked under different filters.
  const trayLetters: (Tile & { c: number })[] = [
    ...bag.upper.map((c, i) => ({ i, c, upper: true })),
    ...bag.lower.map((c, i) => ({ i, c, upper: false })),
  ].filter((x) => x.c > 0);

  // EVERY word these letters spell (it used to stop at the first 8, all early in A), minus words
  // another player already owns: a claim of one reverts (AlreadyClaimed). Until the owners are
  // known, a word stays listed, as the Dictionary does.
  const world = useWorld();
  // Owners are KNOWN only once the world read succeeds (always, in the practice game). Until then
  // a word may belong to someone, so its Claim waits: a claim of an owned word reverts and can
  // still cost gas (Bugbot on #146; the Dictionary does the same).
  const ownersSeen = !state.chainBacked || world.data?.live === true;
  // A failed read is not a check in progress: say so, as the Dictionary does. The read retries on
  // its own (useWorld refetches), so the Claims come back when it lands (Bugbot on #146).
  const ownerWaitOwners = world.isError || (world.data && !world.data.live) ? "Can’t check owner yet" : "Checking owner…";
  // Who has a word is the Dictionary's question (useDictionary `statusOf`): a word on the Market's
  // board has an owner, its seller, even before the minute-old world read knows it (decisions.md
  // #32). So this list is exactly the Dictionary's "Can spell", and neither offers a claim that reverts.
  const dict = useDictionary();
  const { statusOf } = dict;
  // A claim also waits for the words the game offers (decisions.md #111): until they are known, a
  // word the rack spells may be one held back for a set.
  const ownersKnown = ownersSeen && dict.wordsKnown;
  const ownerWait = !ownersSeen ? ownerWaitOwners : dict.wordsFailed ? "Can’t check this word yet" : "Checking this word…";
  // "Taken" here is "a claim can't go through": someone has it, or it is held back in a set that
  // hasn't unlocked (lib/dictionaryList `cantClaim`). Neither is offered.
  const taken = useCallback((w: string) => cantClaim(statusOf(w)), [statusOf]);
  // Drawn from the words the game offers (decisions.md #111), never the whole dictionary: a word
  // held back for a set is in no list. None while they aren't known.
  const pool = dict.words;
  // the rack's words: the words on offer only (decisions.md #111)
  const spelled = useMemo(
    () => (rack.length === 5 ? anagramsOf(rack.map((t) => idxToChar(t.i)), pool).filter((w) => !owned.has(w)) : []),
    [rack, owned, pool],
  );
  const spellable = useMemo(
    () => spellableNow(bag.lower, bag.upper, owned, Infinity, pool).filter((w) => !taken(w)),
    [bag, owned, taken, pool],
  );
  // What the letters spell in ANY case, nobody's: what a search is checked against when the case
  // switch hides a word. The same list as `spellable` under All, so worked out again only otherwise.
  const everything = useMemo(
    () => (show === "all" ? spellable : spellableNow(lower, upper, owned, Infinity, pool).filter((w) => !taken(w))),
    [show, spellable, lower, upper, owned, taken, pool],
  );
  const [order, setOrder] = useState<SpellOrder>("rarest");
  const [tier, setTier] = useState<Tier | "All">("All");
  const tierCounts = useMemo(() => {
    const c: Partial<Record<Tier, number>> = {};
    for (const w of spellable) c[tierOf(w)] = (c[tierOf(w)] ?? 0) + 1;
    return c;
  }, [spellable, tierOf]);
  // A chosen rarity with nothing left in it (its last word claimed, or the case switched) shows
  // All rather than an empty list under a heading that counts words (Bugbot on #146).
  const activeTier: Tier | "All" = tier !== "All" && !tierCounts[tier] ? "All" : tier;
  // The Sets row (../SetChips): released sets only, since nothing else can be claimed. Each chip
  // counts the words the letters spell in it, before the search and the rarity, and a chosen set
  // with none left falls back to every word, as the rarity does. None while the sets aren't known.
  const { sets, known: setsKnown } = useSets();
  const now = useMinuteClock();
  const offered = useMemo(() => (setsKnown ? filterSets(sets, now, false) : []), [setsKnown, sets, now]);
  const setWords = useMemo(() => new Map(offered.map((s) => [s.id, new Set(s.words.map((w) => w.word))])), [offered]);
  const setCounts = useMemo(
    () => new Map(offered.map((s) => [s.id, spellable.filter((w) => setWords.get(s.id)!.has(w)).length])),
    [offered, setWords, spellable],
  );
  const [setId, setSetId] = useState<number | null>(null);
  const picked = chosenSet(offered, setId);
  const activeSet = picked && setCounts.get(picked.id) ? picked : null;
  // This week's bounty (../spellList; starl3xx, 2026-11-29): the words that fit its theme, counted
  // like the other chips, before the search and the rarity. The Jackpot page's bounty half links
  // here with it on (`nav("claim", "bounty")`): an effect as well as the first state, since the link
  // can arrive while Spell is showing, keyed on the navigation so the same link lands twice.
  const themeKnown = state.bountyThemeKnown !== false;
  const theme = THEMES[state.bountyTheme];
  const { section, navSeq } = state;
  const [bountyOn, setBountyOn] = useState(section === "bounty");
  useEffect(() => {
    if (section === "bounty") setBountyOn(true);
  }, [section, navSeq]);
  const bountyCount = useMemo(() => (themeKnown ? spellable.filter(theme.test).length : 0), [spellable, theme, themeKnown]);
  // with none left (its last match claimed, or the case switched) it shows every word, as the rarity does
  const activeBounty = themeKnown && bountyOn && bountyCount > 0;
  // The search: the box answers each key at once and the list a moment later, so a slow phone
  // never lags behind the keys (the list draws each word's letters).
  const [q, setQ] = useState("");
  const query = useDeferredValue(q);
  // the player's wishlist: a wished word leads "Rarest first" (../useWishlist)
  const wishes = useWishlist();
  const quick = useMemo(
    () =>
      spellList(spellable, { query, tier: activeTier, set: activeSet ? setWords.get(activeSet.id)! : null, bounty: activeBounty ? theme.test : null, order, wished: wishes.set }, tierOf),
    [spellable, query, activeTier, activeSet, setWords, activeBounty, theme, order, wishes.set, tierOf],
  );
  // A search that finds nothing says why (../spellList): the words of a revealed set are the only
  // held words it may show, as the Dictionary shows them.
  const revealedWords = useMemo(() => new Set(sets.flatMap((s) => (s.kind === "revealed" ? s.words.map((x) => x.word) : []))), [sets]);
  const everythingSet = useMemo(() => new Set(everything), [everything]);
  // A whole word Spell can't spell: is it a word at all? Asked of the server (decisions.md #111: the
  // browser has only the words on offer), and only of a word that isn't one of them.
  const typed = needleOf(query);
  const offeredSet = useMemo(() => new Set(dict.words), [dict.words]);
  const typedLookup = useWordLookup(quick.length === 0 && typed.length === 5 && !everythingSet.has(typed) && !offeredSet.has(typed) ? typed : null);
  const why = typedWhy(query, quick, everythingSet, statusOf, (w) => revealedWords.has(w), dict.wordsKnown, (w) =>
    offeredSet.has(w) ? true : w === typed ? isWordBy(typedLookup) : null,
  );
  const hidden = quick.length === 0 ? hiddenBySearch(everything, quick, query) : 0;
  const openWord = useOpenWord();
  // "Show all": every case, rarity, set, and word (the bounty's filter off); the search stays.
  const showAll = () => {
    setShow("all");
    setTier("All");
    setSetId(null);
    setBountyOn(false);
  };
  // A full bag spells hundreds of words; render them a page at a time so a phone stays smooth.
  const [shown, setShown] = useState(SPELL_PAGE);
  useEffect(() => setShown(SPELL_PAGE), [activeTier, order, show, query, activeSet, activeBounty]);

  const claim = (word: string, cases: boolean[]) => {
    g.claim(word, cases);
    setRack([]);
  };
  // functional updater so rapid/batched clicks can't push past 5 slots or beyond what you own
  const addLetter = (t: Tile) =>
    setRack((prev) => {
      if (prev.length >= 5) return prev;
      const used = prev.filter((x) => x.i === t.i && x.upper === t.upper).length;
      if (held(t) - used <= 0) return prev;
      return [...prev, { i: t.i, upper: t.upper }];
    });

  // The claim fee by rarity (decisions.md #60): each word's own, by the tier the game shows.
  // "1.94M test $WORD (≈$0.50)": the screen's note (UsdNote, in the top rule strip) says what ≈ means.
  const amountText = (fee: number) => wordAndUsd(state, fee);
  const ladder = claimLadderLive();
  const baseFee = g.tierClaimFee("Common");
  const feeOf = (w: string) => g.claimFee(w);
  const canClaimWord = (w: string) => g.canAfford(feeOf(w));
  const feeSay = (w: string) => (ladder ? `${tierOf(w)} word: ${amountText(feeOf(w))} to claim` : `Claiming costs ${amountText(feeOf(w))}`);
  const getWordFor = (w: string) => g.openSheet({ kind: "balance", need: { amount: feeOf(w), action: claimAction(tierOf(w)) } });

  const claimableOnRack = spelled.filter((w) => !taken(w));

  return (
    <div className="space-y-4">
      {/* S2: Single clean top rule strip (no repeated claim-fee paragraphs) */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-dashed border-ink/15 pb-2.5">
        <div>
          <h1 className="font-display text-2xl font-extrabold md:hidden">Spell a word</h1>
          <p className="text-sm text-ink/70">
            Any five letters, any mix of lowercase and UPPERCASE. Claiming locks all five inside your one-of-one word.
          </p>
        </div>
      </div>

      {/* S1: Side-by-side Spelling Desk on desktop (focal Rack card left + open-tabletop Tray right) */}
      <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr] lg:items-start">
        {/* Rack card */}
        <Card>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-extrabold">Spelling rack</h2>
            {rack.length > 0 && (
              <button type="button" onClick={() => setRack([])} className="text-xs font-medium text-ink/70 underline hover:text-ink">
                Clear rack
              </button>
            )}
          </div>

          <div className="flex items-center justify-center gap-1.5 border-b-[3px] border-ink pb-3">
            {Array.from({ length: 5 }).map((_, slot) => {
              const tile = rack[slot];
              return tile === undefined ? (
                <div key={slot} className="h-12 w-12 rounded-lg border-2 border-dashed border-ink/30 bg-paper-dark/60" />
              ) : (
                <LetterTile
                  key={slot}
                  char={idxToChar(tile.i)}
                  upper={tile.upper}
                  size={48}
                  onClick={() => setRack((prev) => prev.filter((_, s) => s !== slot))}
                  title="remove"
                />
              );
            })}
          </div>

          {/* S3: Rack result with rarity/bounty/wishlist preview + tactile Button */}
          <div className="mt-3 min-h-[2.5rem] text-center">
            {rack.length < 5 ? (
              <span className="text-sm text-ink/70">
                {5 - rack.length} more letter{rack.length === 4 ? "" : "s"}…
              </span>
            ) : spelled.length > 0 ? (
              <div className="space-y-2.5">
                {spelled.map((w) =>
                  // Someone else's word: say so, rather than offer a claim the contract reverts.
                  taken(w) ? (
                    <div key={w}>
                      <button
                        type="button"
                        onClick={() => openWord(w)}
                        className="rounded-lg border-2 border-ink/30 px-2.5 py-1 text-sm font-medium text-ink/70 hover:border-ink hover:text-ink"
                      >
                        {statusOf(w) === "held" ? heldLine(w) : `${w} is already owned`}
                      </button>
                    </div>
                  ) : (
                    <div key={w} className="space-y-2">
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <TierBadge tier={tierOf(w)} />
                        {themeKnown && theme.test(w) && <Pill tone="teal">Bounty match</Pill>}
                        {wishes.set.has(w) && <Pill tone="candy">Wished</Pill>}
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {ownersKnown && !canClaimWord(w) ? (
                          <Button size="sm" variant="ghost" onClick={() => getWordFor(w)} title={feeSay(w)}>
                            Need {fmtWord(feeOf(w))}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="teal"
                            disabled={!ownersKnown}
                            onClick={() => claim(w, rackCases(w, rack))}
                            title={feeSay(w)}
                          >
                            {ownersKnown ? (
                              <>
                                Claim {w} · {fmtWord(feeOf(w))} <EngravedMark kind="twinkle" size={14} />
                              </>
                            ) : (
                              `${w}: ${ownerWait.toLowerCase()}`
                            )}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openWord(w, rackCases(w, rack))}
                          title={`See rarity, cost to make, and earnings for ${w}`}
                        >
                          Details
                        </Button>
                      </div>
                      <FeeLine
                        text={`${feeSay(w)}${ladder && claimableOnRack.length > 1 ? ` ${w}` : ""}.`}
                        canClaim={canClaimWord(w)}
                        onGetWord={() => getWordFor(w)}
                      />
                    </div>
                  ),
                )}
              </div>
            ) : (
              <span className="text-sm font-medium text-candy-ink">Not a dictionary word</span>
            )}
          </div>
        </Card>

        {/* Open-tabletop Unused Letters tray */}
        <div className="border-t-[3px] border-ink pt-2.5">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              {/* Unused: letters already spelled into your words are locked inside them and never show here. */}
              <h2 className="font-display text-base font-extrabold">Your unused letters</h2>
              <p className="text-xs text-ink/70">Letters already in your words stay in them, so they aren’t listed.</p>
            </div>
            <Segmented
              className="w-full text-xs sm:w-auto"
              value={show}
              onChange={setShow}
              options={[
                { value: "all", label: <FilterLabel name="All" count={lowerCount + upperCount} /> },
                { value: "lower", label: <FilterLabel name="lowercase" count={lowerCount} /> },
                { value: "upper", label: <FilterLabel name="UPPERCASE" count={upperCount} /> },
              ]}
            />
          </div>

          {trayLetters.length === 0 ? (
            // Never a filter that empties the tray without saying why (a locked, silent UPPERCASE
            // switch is what a tester hit).
            show === "upper" ? (
              <EmptyState icon="collection" title="No UPPERCASE letters yet" sub="Roll a letter to raise it. A raised letter can go into any word." />
            ) : show === "lower" ? (
              <EmptyState icon="collection" title="No lowercase letters" sub="Mint a pack to fill your collection." />
            ) : (
              <EmptyState icon="collection" title="No letters" sub="Mint a pack to fill your collection." />
            )
          ) : (
            <div className="grid grid-cols-6 gap-2.5 md:grid-cols-[repeat(auto-fill,52px)]">
              {trayLetters.map((t) => {
                const avail = t.c - rackCount(t);
                const ch = t.upper ? idxToChar(t.i) : idxToChar(t.i).toLowerCase();
                return (
                  <LetterTile
                    key={`${t.upper ? "U" : "l"}${t.i}`}
                    char={idxToChar(t.i)}
                    upper={t.upper}
                    count={avail}
                    dim={avail <= 0}
                    onClick={avail > 0 && rack.length < 5 ? () => addLetter(t) : undefined}
                    title={`add ${ch}`}
                  />
                );
              })}
            </div>
          )}

          {/* Letters for sale aren't in the tray: say which, and where to take them off sale. */}
          {onSale.length > 0 && (
            <p className="mt-3 text-sm text-ink/70">
              Your {letterNames(onSale)} {onSale.length === 1 ? "is for sale, so it isn’t" : "are for sale, so they aren’t"} here. To spell with{" "}
              {onSale.length === 1 ? "it" : "them"}, take {onSale.length === 1 ? "it" : "them"} off sale on the{" "}
              <button type="button" onClick={() => g.nav("swap", "sellLetters")} className="font-medium text-ink underline">
                Market
              </button>
              .
            </p>
          )}

          {/* A filtered case that spells nothing on its own: say so, and where the words are. */}
          {spellable.length === 0 && show !== "all" && trayLetters.length > 0 && (
            <p className="mt-3 text-sm text-ink/70">
              Your {show === "upper" ? "UPPERCASE" : "lowercase"} letters don’t spell a word on their own yet. Show{" "}
              <button type="button" onClick={() => setShow("all")} className="font-medium text-ink underline">
                All
              </button>{" "}
              to mix them with your {show === "upper" ? "lowercase" : "UPPERCASE"} ones.
            </p>
          )}
        </div>
      </div>

      {/* Every word you can spell now */}
      {spellable.length > 0 && (
        <Part
          className="pt-1"
          title={
            <>
              {show === "upper" ? "Your UPPERCASE letters" : show === "lower" ? "Your lowercase letters" : "Your letters"} can spell{" "}
              {spellable.length === 1 ? "1 possible word" : `${spellable.length.toLocaleString("en-US")} possible words`}
            </>
          }
          aside={spellable.length > 1 ? "One at a time · each uses 5 letters" : undefined}
        >
          {show === "upper" && <p className="mb-1 text-xs text-ink/70">All five raised: each earns $WORD from day one once staked.</p>}
          {/* S2: Concise single claim-fee ladder */}
          <p className="text-xs text-ink/70">
            {ladder ? (
              <>
                Claim fee by rarity:{" "}
                {TIERS.map((t, i) => {
                  const fee = fmtWord(g.tierClaimFee(t.name));
                  return (
                    <span key={t.name}>
                      {i > 0 ? " · " : ""}
                      {t.name} <span className="fig text-ink">{fee}</span>
                    </span>
                  );
                })}{" "}
                $WORD.
              </>
            ) : (
              <>
                Each claim costs <span className="fig text-ink">{amountText(baseFee)}</span>.
              </>
            )}
          </p>

          {/* S5: Compact 2-row filter bar (Row 1: Search + Order; Row 2: Rarity + Bounty) */}
          <div className="mt-3 flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search the words you can spell…"
              aria-label="Search the words you can spell"
              autoComplete="off"
              spellCheck={false}
              className={`${INPUT_CLS} min-w-0 flex-1 font-display placeholder:font-body placeholder:font-normal`}
            />
            <Segmented
              className="w-full shrink-0 sm:w-56"
              value={order}
              onChange={setOrder}
              options={[
                { value: "rarest", label: "Rarest first" },
                { value: "az", label: "A–Z" },
              ]}
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Rarity">
              {SPELL_TIERS.filter((t) => t === "All" || tierCounts[t]).map((t) => (
                <FilterChip key={t} active={activeTier === t} onClick={() => setTier(t)}>
                  {t !== "All" && <TierMark tier={t} size={12} />}
                  {t}
                  <ChipCount n={t === "All" ? spellable.length : (tierCounts[t] ?? 0)} active={activeTier === t} />
                </FilterChip>
              ))}
            </div>
            {themeKnown && bountyCount > 0 && (
              <>
                <span aria-hidden className="mx-0.5 hidden h-5 w-px bg-ink/15 sm:inline-block" />
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="This week’s bounty">
                  <FilterChip active={activeBounty} onClick={() => setBountyOn((on) => !on)} title={`This week’s bounty: ${theme.name}`}>
                    <GameIcon name="bounty" size={14} surface={activeBounty ? "dark" : "light"} />
                    Bounty: {themePill(theme.short)}
                    <ChipCount n={bountyCount} active={activeBounty} />
                  </FilterChip>
                </div>
              </>
            )}
          </div>

          <div className="mt-2 empty:hidden">
            <SetChips sets={offered} counts={setCounts} chosen={activeSet?.id ?? null} onChoose={setSetId} />
          </div>

          {/* Word rows keep `.cel-sm` outline matching DictionaryEntry (S4 skipped per starl3xx) */}
          <div className="mt-2.5 space-y-2 lg:grid lg:grid-cols-2 lg:gap-2.5 lg:space-y-0">
            {quick.slice(0, shown).map((w) => {
              // The case the filter claims in (filterBag): under All, each letter UPPERCASE where the
              // bag has one ("UPPERCASE first"). The tiles show exactly that.
              const cases = bag.casesFor(w);
              return (
                <div key={w} className="cel-sm flex items-center gap-3 rounded-2xl bg-card p-2.5">
                  <button
                    type="button"
                    onClick={() => openWord(w, cases)}
                    title={`See rarity, cost to make, and earnings for ${w}`}
                    className="group flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left"
                  >
                    <WordTiles word={w} upper={cases} size={26} tier={tierOf(w)} still />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 font-display text-sm font-extrabold text-ink group-hover:underline">
                        <span>{w}</span>
                        <CaretRight size={13} weight="bold" className="text-ink/40 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                      </div>
                      <TierBadge tier={tierOf(w)} />
                    </div>
                  </button>
                  {ownersKnown && !canClaimWord(w) ? (
                    // Short of THIS word's fee: the way to get exactly that, never a dead button.
                    <Button size="sm" variant="ghost" onClick={() => getWordFor(w)} title={feeSay(w)}>
                      Need {fmtWord(feeOf(w))}
                    </Button>
                  ) : (
                    <Button size="sm" variant="teal" disabled={!ownersKnown} onClick={() => claim(w, cases)} title={feeSay(w)}>
                      {ownersKnown ? `Claim · ${fmtWord(feeOf(w))}` : ownerWait}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
          {quick.length === 0 && (
            <NoMatch
              why={why}
              word={needleOf(query)}
              typed={query.trim()}
              hidden={hidden}
              onShowAll={showAll}
              entry={
                <DictionaryEntry
                  word={needleOf(query)}
                  d={dict}
                  counting={dict.hasLetters && dict.ownersKnown}
                  tierOf={tierOf}
                  claimFee={g.claimFee}
                  onOpen={(w) => openWord(w)}
                  ahead={revealedWords.has(needleOf(query))}
                />
              }
            />
          )}
          {quick.length > shown && (
            <Button full variant="ghost" className="mt-3" onClick={() => setShown((n) => n + SPELL_PAGE)}>
              Show {Math.min(SPELL_PAGE, quick.length - shown)} more · {(quick.length - shown).toLocaleString("en-US")} left
            </Button>
          )}
        </Part>
      )}
    </div>
  );
}

/** A filter's name and how many loose letters it holds, in brackets as a chip's count is (../controls `ChipCount`). */
function FilterLabel({ name, count }: { name: string; count: number }) {
  return (
    <>
      {name} <span className="font-normal opacity-60">({count.toLocaleString("en-US")})</span>
    </>
  );
}

const SPELL_TIERS: (Tier | "All")[] = ["All", "Mythic", "Legendary", "Rare", "Uncommon", "Common"];

/**
 * What the list says when the search and the chips leave it empty (../spellList `typedWhy`): a
 * whole word says why it isn't listed, and anything else how many words the chips hide. "Show
 * all" lets go of the case switch, the rarity, and the set, and keeps the search.
 */
function NoMatch({
  why,
  word,
  typed,
  hidden,
  onShowAll,
  entry,
}: {
  why: ReturnType<typeof typedWhy>;
  word: string;
  typed: string;
  hidden: number;
  onShowAll: () => void;
  entry: ReactNode;
}) {
  const showAll = (
    <button type="button" onClick={onShowAll} className="font-medium text-ink underline">
      Show all
    </button>
  );
  if (why === "entry")
    return (
      <div className="mt-2 space-y-2 lg:max-w-sm">
        <p className="text-sm text-ink/70">You can’t claim {word} now.</p>
        {entry}
      </div>
    );
  return (
    <p className="mt-2 text-sm text-ink/70">
      {why === "notWord" ? (
        <>{word} isn’t a dictionary word.</>
      ) : why === "hidden" ? (
        <>
          {word} is hidden by your filters. {showAll}
        </>
      ) : why === "notYet" ? (
        <>{heldLine(word)}</>
      ) : typed && hidden > 0 ? (
        // the words are there, only filtered out: never lead with "No word" (Bugbot on #352)
        <>
          {hidden === 1
            ? `One word you can spell has “${typed}” in it, but your filters hide it.`
            : `${hidden.toLocaleString("en-US")} words you can spell have “${typed}” in it, but your filters hide them.`}{" "}
          {showAll}
        </>
      ) : typed ? (
        <>No word you can spell has “{typed}” in it.</>
      ) : (
        <>No word you can spell matches both the rarity and the set you chose. {showAll}</>
      )}
    </p>
  );
}
const SPELL_PAGE = 60;

/** A word's claim fee, said plainly with its tier; when the balance can't cover it, the way to get more. */
function FeeLine({ text, canClaim, onGetWord }: { text: string; canClaim: boolean; onGetWord: () => void }) {
  return (
    <div className="mt-1 text-center text-xs text-ink/70">
      <strong className="font-medium text-ink">{text}</strong>
      {!canClaim && (
        <>
          {" "}You don’t have enough.{" "}
          <button type="button" onClick={onGetWord} className="font-medium text-candy-ink underline">
            Get $WORD
          </button>
        </>
      )}
    </div>
  );
}
