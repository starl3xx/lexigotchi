"use client";
/**
 * One word as the Dictionary shows it (decisions.md #31), for its list and for its Sets section
 * (decisions.md, "A set's moments in the game"): the SAME entry in both, so a word never says one
 * thing in a set's box and another in the list under it.
 *
 * - **Its tiles are the word as it would be claimed:** a letter the player doesn't hold is an empty
 *   dashed slot, and one in another of their wallets keeps its finish under a dashed edge
 *   (lib/wordNeed, MiniTiles). In its owner's case when it is the player's or for sale, and stepped
 *   back when someone else has it and isn't selling.
 * - **The line under its name says where the player stands:** "You can spell it", what it needs,
 *   whose it is, that it is for sale, or that it is theirs.
 * - **`ahead`** is a word of a REVEALED set: it can't be claimed yet (its status is "held"), but
 *   the player's letters are counted against it all the same, so they can get ready. It never
 *   says "You can spell it": it says they have its letters.
 * - **It calls no hook.** The list draws 80 of these on a phone, so the rarity and the fee are
 *   handed in by the screen, which asks for each once.
 * - **`compact`** is the entry inside a set's box, where a card is narrower than in the list: the
 *   small tiles and less padding, so five tiles always fit their card (measured: the list's
 *   24 px tiles were up to 26 px wider than a set's card on a small phone).
 */
import { memo } from "react";
import { cardNumber } from "@/lib/cardFacts";
import type { EntryStatus } from "@/lib/dictionaryList";
import type { Tier } from "@/lib/economy";
import { needTokens, wordNeed } from "@/lib/wordNeed";
import { MiniTiles } from "./MiniTiles";
import { NeedText } from "./NeedText";
import { PlayerChip } from "./PlayerChip";
import { TierBadge } from "./primitives";
import { fmtWord } from "./state";
import { Check } from "./ui/icons";
import { GameIcon } from "./GameIcon";
import type { useDictionary } from "./useDictionary";

/** What the Dictionary knows about every word (useDictionary), handed to each entry. */
export type Dict = ReturnType<typeof useDictionary>;

const LOWER = [false, false, false, false, false];

export const DictionaryEntry = memo(function DictionaryEntry({
  word: w,
  d,
  counting,
  tierOf,
  claimFee,
  onOpen,
  ahead = false,
  wished = false,
  compact = false,
  usd,
  unit = "$WORD",
  deferred = false,
}: {
  word: string;
  d: Dict;
  /** The player has letters and the owners are known: entries count the letters against a word. */
  counting: boolean;
  /** The rarity the game treats a word as (useTierOf), and what it costs to claim (the game's claimFee). */
  tierOf: (word: string) => Tier;
  claimFee: (word: string) => number;
  onOpen: (word: string, status: EntryStatus) => void;
  ahead?: boolean;
  /** On the player's wishlist (decisions.md #92): a small filled heart beside the name. Handed in: the entry calls no hook. */
  wished?: boolean;
  compact?: boolean;
  /**
   * "≈$0.50" for an amount (the game's usdApprox), handed in like the fee; the screen shows the words
   * it is read with (UsdNote). Left out of a `compact` entry: five small tiles must fit its card.
   */
  usd?: (word: number) => string | null;
  /**
   * "test $WORD" in the test game (the game's wordUnit), handed in with `usd`: a dollar figure is
   * never drawn beside a bare "$WORD" in the test game (Bugbot on #386).
   */
  unit?: string;
  /** Below-the-fold list entries defer off-screen layout/paint with content-visibility: auto. */
  deferred?: boolean;
}) {
  const usdOf = (n: number) => (!compact && usd ? usd(n) : null);
  const status = d.statusOf(w);
  const wTier = tierOf(w);
  const holder = d.holderOf(w);
  const number = d.numbers?.[w];
  const listing = d.listings.get(w);
  // A revealed set's word that nobody has: held back, and counted against all the same. It is
  // `ahead` that says so, never the status alone: the list of held words can be missing (it is
  // its own read), and such a word then reads as "open". It still can't be claimed, so it must
  // not lose its dashed edge or say "You can spell it" (Bugbot on #348).
  const waiting = ahead && (status === "held" || status === "open");
  // the player's letters are counted only against a word nobody has
  const need = (status === "open" || waiting) && counting ? wordNeed(w, d.here, d.all) : null;
  const spellable = !!need && need.missing.length === 0 && need.away.length === 0;
  const yours = status === "mine" || status === "mineAway";
  const unclaimed = status === "open" || waiting;
  return (
    <button
      type="button"
      onClick={() => onOpen(w, status)}
      // A word that isn't unlocked yet is a faint dashed outline, not a cel: it answers the pointer
      // with a tint, never `press`, whose block shadow stood out under it as a solid black slab
      // (the same fault as Today's Sets rows: starl3xx, 2026-11-28).
      className={`flex min-w-0 flex-col items-start rounded-xl text-left ${compact ? "gap-1.5 p-2" : "gap-2 p-3"} ${
        yours
          ? "press cel bg-teal/10"
          : waiting
            ? "border-2 border-dashed border-ink/25 transition-colors duration-150 hover:border-ink/40 hover:bg-ink/[0.06] active:bg-ink/10"
            : "press cel-sm bg-card"
      } ${deferred ? "cv-entry" : ""}`}
    >
      {/* the word in flat tiles, still: as it would be claimed (a dashed slot for a letter
          the player lacks), in its owner's case when it's the player's or for sale, and
          stepped back when someone else has it and isn't selling */}
      <MiniTiles
        large={!compact}
        word={w}
        upper={need ? need.upper : (d.caseOf.get(w) ?? listing?.upper ?? LOWER)}
        letters={need?.letters}
        tier={status === "unknown" ? undefined : wTier}
        className={status === "taken" ? "opacity-50" : ""}
      />
      <span className="flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <span className="font-display text-[15px] font-extrabold leading-tight">{w}</span>
        {wished && (
          <span role="img" aria-label="On your wishlist" className="inline-flex shrink-0">
            <GameIcon name="wishOn" size={13} />
          </span>
        )}
        <TierBadge tier={wTier} />
        {/* A word nobody has says what it costs to claim, whatever the player holds: its
            tier's fee (decisions.md #60). */}
        {unclaimed && (
          <span className="text-xs tabular-nums text-ink/70">
            {fmtWord(claimFee(w))} to claim{usdOf(claimFee(w)) ? ` · ${usdOf(claimFee(w))}` : ""}
          </span>
        )}
      </span>
      <span className="flex w-full min-w-0 items-center gap-1.5 text-[13px] leading-snug">
        {status === "mine" || status === "mineAway" ? (
          <span className="font-medium text-teal-ink">{status === "mine" ? "Yours" : "Yours, in another wallet"}</span>
        ) : status === "sale" && listing ? (
          <span className="font-medium text-gold-ink">
            For sale · {fmtWord(listing.price)} {unit}{usdOf(listing.price) ? ` · ${usdOf(listing.price)}` : ""}
          </span>
        ) : (status === "taken" || status === "sale") && holder ? (
          // a flex box, so a long name is cut short before it reaches the card number
          <span className="flex min-w-0 text-ink/70">
            <PlayerChip address={holder.address} profile={holder.profile} size={16} />
          </span>
        ) : status === "unknown" ? (
          <span className="text-ink/70">{d.checkFailed ? "Can’t check the owner yet" : "Checking who owns it…"}</span>
        ) : !need ? (
          <span className="text-ink/70">{waiting ? "Not unlocked yet" : "Unclaimed"}</span>
        ) : spellable ? (
          <span className="inline-flex items-center gap-1 font-medium text-teal-ink">
            <Check weight="bold" size={13} /> {waiting ? "You have its letters" : "You can spell it"}
          </span>
        ) : (
          <span className="min-w-0 text-ink">
            <NeedText tokens={needTokens(need, w, "line")} />
          </span>
        )}
        {number && status !== "open" && status !== "unknown" && !waiting ? <span className="fact shrink-0 text-ink/70">{cardNumber(number)}</span> : null}
      </span>
    </button>
  );
});
