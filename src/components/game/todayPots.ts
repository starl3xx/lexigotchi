/**
 * Today's three pots, side by side at the bottom (starl3xx, 2026-11-26): the jackpot, the week's
 * bounty, and the Rewards Pool. Each shows its $WORD amount and about what that is in dollars.
 * Pure, so the dollar rule is tested both ways. The real game says "about $4.20" (decisions.md #46);
 * the test game says "≈$4.20" in "test $WORD", under the words it is read with ("at current $WORD
 * price", the row's UsdNote: starl3xx, 2026-11-29). Neither shows a figure without a live price.
 */
import { DEFAULT_PARAMS } from "@/lib/params";
import { approxUsd, type LivePrice } from "@/lib/usdFigure";
import { fmtUsdShort, fmtWord } from "@/lib/wordAmount";
import { closestShort, type Closest } from "@/lib/closestWord";

/** One pot as a tile shows it. */
export interface PotLine {
  /** "18.50M", or an en dash while the pot is unread (a 0 would read as an empty pot). */
  amount: string;
  /** "$WORD", or "test $WORD" in the test game. */
  unit: string;
  /** "about $4.20", "≈$4.20" in the test game, or null: no live price, or a pot not read yet. */
  usd: string | null;
}

/**
 * `word` is the pot in whole $WORD, null while unread. `test` is the test game (isTestWord);
 * `price` the live price (liveWordPrice), null while the game holds only the fallback.
 */
export function potLine(word: number | null, o: { test: boolean; price: LivePrice | null; now?: number }): PotLine {
  const known = word != null && Number.isFinite(word);
  const approx = known ? approxUsd(word, o.price, o.now) : null;
  return {
    amount: known ? fmtWord(word) : "–",
    unit: o.test ? "test $WORD" : "$WORD",
    usd: !approx || !known ? null : o.test ? approx : `about ${fmtUsdShort(word * o.price!.usd)}`,
  };
}

/** The share of the Rewards Pool paid out each day ("1%"), from the keeper's own rate. */
export const POOL_DAILY_SHARE = `${+(DEFAULT_PARAMS.staking.dailyDistributionRate * 100).toFixed(2)}%`;

/** The player's place in today's jackpot, in a line that fits the tile. */
export interface JackpotStanding {
  text: string;
  tone: "gold" | "candy" | "quiet";
  /** Today's word, once it has been drawn: shown after the text, in the display face. */
  word?: string;
  /** The player may be holding today's word (the eye icon follows). */
  secret?: boolean;
  /** Under today's revealed word: what it was to the player (theirs, or their closest word). */
  note?: string;
}

/**
 * What today's revealed word is to the player: they held it staked and awake ("won"), they hold it
 * and it's asleep now ("asleep": said as it is now, never as why it sat out at the reveal, since a
 * word's sleep clock runs while it's unstaked and goes with it when it's sold), they hold it
 * otherwise ("yours": nothing is said about why: they may have spelled or bought it since), or null.
 */
export type RevealedYours = "won" | "asleep" | "yours" | null;

/** The line under today's word on the tile. The owner's care line is theirs alone; the closest word is word play. */
function revealedNote(yours: RevealedYours | undefined, closest: Closest | null | undefined): string | undefined {
  if (yours === "won") return "You held it, staked and awake.";
  if (yours === "asleep") return "Yours is asleep now.";
  if (yours === "yours") return "It’s yours now.";
  return closest ? closestShort(closest) : undefined;
}

/**
 * The same cases as the old jackpot card, in its order. A returning player must never read the
 * newcomer's line while their words load, so an unread bag says nothing (null). Every "how to get
 * in" line carries "staked and fed" (docs/messaging.md).
 */
export function jackpotStanding(i: {
  /** Today's word once drawn, else null. Never a word held back in a set (it has none to give). */
  revealedWord: string | null;
  /** What today's word was to the player, once it is out. */
  revealedYours?: RevealedYours;
  /** The player's closest word to today's (lib/closestWord), or null: none, or their words unread. */
  closest?: Closest | null;
  /** The player holds today's word: in the running ("in") or not ("out"); null if they don't. */
  holds: "in" | "out" | null;
  /** The player's words are read (not loading, no error). */
  wordsKnown: boolean;
  words: number;
  inTheRunning: number;
}): JackpotStanding | null {
  if (i.revealedWord) {
    const note = revealedNote(i.revealedYours, i.closest);
    return { text: "Today’s word was", word: i.revealedWord, tone: "quiet", ...(note ? { note } : {}) };
  }
  if (i.holds === "in") return { text: "You may be holding today’s word", tone: "candy", secret: true };
  if (i.holds === "out") return { text: "You hold today’s word. Stake it and wake it!", tone: "candy" };
  if (!i.wordsKnown) return null;
  if (i.words === 0) return { text: "Spell a word, stake it, and wake it every day to enter", tone: "quiet" };
  if (i.inTheRunning === 0) return { text: "Stake a word and wake it every day to enter", tone: "quiet" };
  return { text: "You’re in the running", tone: "gold" };
}
