"use client";
/**
 * What the Dictionary knows about a word, for its list and its word view (decisions.md #31): who
 * has it, and the player's letters to count against it (lib/wordNeed). The Market reads the same
 * (decisions.md #32), so a word is never "one letter away" on one screen and for sale on the other.
 *
 * - **Owners are known only once the world read succeeds** (always, in the practice game, which has
 *   no other players). Until then a word's status is `unknown`: never "unclaimed", and never a
 *   promise that the player can spell it. Telling a player to spell a word someone owns sends them
 *   into an AlreadyClaimed revert (Bugbot on #120).
 * - **A word on the Market's board has an owner, whatever the world read says:** its seller
 *   (lib/dictionaryList `entryStatus`, pure, tested). The board is read live and the world is a
 *   minute old, so a word claimed and listed since then is for sale before the world knows it has
 *   an owner; and the practice stall's sellers are in no world read at all (JAZZY read as
 *   unclaimed there, with a price tag on it). Spell asks the same question here (`statusOf`), so
 *   the Dictionary's "Can spell" stays exactly Spell's list.
 * - **`here` is the connected wallet's letters,** the only ones a claim can spend; `all` is every
 *   wallet of the player. Spell counts the same way.
 */
import { useCallback, useMemo } from "react";
import type { LetterBag } from "@/lib/wordNeed";
import { entryStatus, type EntryStatus } from "@/lib/dictionaryList";
import { mineLower, mineUpper, spendLower, spendUpper, useGame, type WordListing } from "./state";
import { freeAcrossWallets } from "@/lib/market/forSale";
import { useMyWallets, useWorld } from "./useWorld";
import { useSets } from "./useSets";

export function useDictionary() {
  const g = useGame();
  const { state } = g;
  const world = useWorld();
  const mine = useMyWallets();
  const owners = world.data?.owners;
  const ownersKnown = !state.chainBacked || world.data?.live === true;
  /** A failed read is not a check in progress: say so (the read retries on its own). */
  const checkFailed = !ownersKnown && (world.isError || (!!world.data && !world.data.live));

  const ownedSet = useMemo(() => new Set(state.words.map((w) => w.word)), [state.words]);
  const caseOf = useMemo(() => new Map(state.words.map((w) => [w.word, w.upper])), [state.words]);
  const listings = useMemo(() => new Map<string, WordListing>(g.wordBoard.map((l) => [l.word, l])), [g.wordBoard]);

  // Letters for sale are out of play (decisions.md #115): `here` is what the connected wallet can
  // spend, and `all` leaves out every wallet's letters for sale too, wallet by wallet, so a listed
  // letter is never "in another wallet, move it here" either (wordNeed: away = all − here).
  const lowerHere = spendLower(state);
  const upperHere = spendUpper(state);
  const all52 = freeAcrossWallets(
    [...state.lower, ...state.upper],
    [...mineLower(state), ...mineUpper(state)],
    state.forSale,
    g.market.myLetters.filter((l) => !g.market.isHere(l.maker)),
  );
  const lowerAll = all52.slice(0, 26);
  const upperAll = all52.slice(26, 52);
  // The stores rebuild these arrays (and the practice store its board) whenever any UI state
  // changes (a sheet opening), so the bags and the listed words are kept by their CONTENTS: the
  // list and its distances recompute when a letter or a listing changes, not when a sheet opens.
  const hereKey = `${lowerHere.join()}|${upperHere.join()}`;
  const allKey = `${lowerAll.join()}|${upperAll.join()}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const here: LetterBag = useMemo(() => ({ lower: lowerHere, upper: upperHere }), [hereKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all: LetterBag = useMemo(() => ({ lower: lowerAll, upper: upperAll }), [allKey]);
  /**
   * With no letters at all (a visitor, a brand-new player) there is nothing to count: entries say who
   * has a word, not what it needs. Letters for sale still count as letters here: a player whose
   * letters are all for sale is told what each word needs.
   */
  const heldKey = `${state.lower.join()}|${state.upper.join()}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hasLetters = useMemo(() => state.lower.some((n) => n > 0) || state.upper.some((n) => n > 0), [heldKey]);

  /** Every word on the Market's board, and whether its seller is the player (any wallet of theirs). */
  const isMine = g.market.isMine;
  const listedKey = g.wordBoard.map((l) => `${l.word}:${l.maker}`).join();
  const listed = useMemo(
    () => new Map(g.wordBoard.map((l) => [l.word, isMine(l.maker)])),
    // `isMine` is rebuilt with the store; it answers from the player's wallets, which `mine` follows
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listedKey, mine],
  );

  // The words held back in sets that haven't unlocked (useSets; null while not known). One rule
  // for every screen: a held word's status is "held", never "open", so Spell, this list, the
  // word view, and the Market's picks all leave it out without each asking.
  // The words the game offers (decisions.md #111) are the other half: a word nobody holds that
  // isn't offered is held, and while they aren't known no such word is open.
  const { held, released, offered, offeredWords, offeredFailed, sets } = useSets();
  const statusOf = useCallback(
    (word: string): EntryStatus => entryStatus(word, { owned: ownedSet, owners, wallets: mine, listed, ownersKnown, held, offered }),
    [ownedSet, owners, mine, listed, ownersKnown, held, offered],
  );
  /**
   * The words every list draws from, A to Z (decisions.md #111): the words the game offers, a
   * revealed set's public words (shown only under that set's own chip), and the player's own (a
   * word held before it was put in a set is still theirs). Never the whole dictionary: a held word
   * is in no list. Empty while the offered words aren't known (`wordsKnown`).
   */
  const words = useMemo(() => {
    if (!offeredWords) return [] as readonly string[];
    const extra = new Set<string>();
    for (const s of sets) if (s.kind === "revealed") for (const x of s.words) extra.add(x.word);
    for (const w of ownedSet) extra.add(w);
    for (const w of offeredWords) extra.delete(w);
    return extra.size === 0 ? offeredWords : [...offeredWords, ...extra].sort();
  }, [offeredWords, sets, ownedSet]);

  /**
   * Who has a word, and their face: the seller of a word on the board (the live read, with the
   * face its listing carries), else the world's owner. Never one's address with the other's face.
   */
  const profiles = world.data?.profiles;
  const holderOf = useCallback(
    (word: string) => {
      const listing = listings.get(word);
      if (listing) return { address: listing.maker, profile: listing.face ?? profiles?.[listing.maker] };
      const owner = owners?.[word];
      return owner ? { address: owner, profile: profiles?.[owner] } : undefined;
    },
    [listings, owners, profiles],
  );

  return {
    ownersKnown,
    checkFailed,
    owners,
    holderOf,
    profiles,
    numbers: world.data?.live ? world.data.numbers : undefined,
    claimedCount: owners ? Object.keys(owners).length : 0,
    ownedSet,
    caseOf,
    listings,
    here,
    all,
    hasLetters,
    statusOf,
    /** How many words the game offers now (the dictionary less the held-back ones), once known. */
    offered: released,
    /** The words every list draws from (see above): empty until the offered words are known. */
    words,
    /** Are the offered words known? Until then a list says it is opening, never "no words". */
    wordsKnown: offeredWords != null,
    /** The offered words couldn't be read (and none is kept): the read tries again by itself. */
    wordsFailed: offeredFailed === true,
  };
}

/**
 * Open a word, from any list (decisions.md #32): the player's own, in the bag, opens its card;
 * any other opens the word view (sheets/LookupSheet), which says who has it, what it needs, and,
 * when it is for sale, what it costs.
 */
export function useOpenWord(): (word: string, cases?: boolean[]) => void {
  const g = useGame();
  const { openSheet } = g;
  const words = g.state.words;
  return useCallback(
    (word: string, cases?: boolean[]) => openSheet(words.some((w) => w.word === word) ? { kind: "word", word } : { kind: "lookup", word, cases }),
    [openSheet, words],
  );
}
