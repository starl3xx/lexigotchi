/**
 * The words on the daily reveal's picture (app/_og/revealPicture draws it; /api/cron/x-posts posts
 * it on X): the day's word as its card, and beside it a paper tag, as on the earnings picture.
 *
 *   Today’s word
 *   Sat, Dec 5
 *   - - - - - - -
 *   Rolled over to
 *   213.40M
 *   test $WORD
 *
 * - **No player is named** (decisions.md #127): a win says "A player won". No player data goes to
 *   Typefully.
 * - **A day whose word is held back in a set names no word** (decisions.md #97): the card lies
 *   face down, and nothing about the word reaches the drawing.
 * - **An unread jackpot says nothing about it:** the tag keeps only the day. Unknown is not "no".
 * - The date is the chain day's, in UTC (the day turns at 00:00 UTC). "test $WORD" on a test
 *   network, and no dollar figure.
 */
import type { LastDraw } from "./telegramCommands";
import { fmtWord } from "./wordAmount";

const DAY_MS = 86_400_000;

export interface RevealTag {
  /** "Today’s word". */
  kicker: string;
  /** The chain day, as "Sat, Dec 5". */
  date: string;
  /** What happened to the jackpot, over its amount: "Rolled over to" or "A player won". Null: the amount is unread. */
  what: string | null;
  /** The amount, as the game writes it ("213.40M"). Null with `what`. */
  amount: string | null;
  /** "$WORD", or "test $WORD" on a test network. */
  unit: string;
}

export interface RevealPictureText {
  /** The word whose card is pictured, or null: the card lies face down (a held-back day). */
  word: string | null;
  tag: RevealTag;
  /** The picture's description, for a screen reader on X: the tag's words in a sentence. */
  alt: string;
}

/** The chain day `day` (days since 1970, UTC) as "Sat, Dec 5". */
export function revealDate(day: number): string {
  return new Date(day * DAY_MS).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

/**
 * The tag's words and the picture's description for the reveal of chain day `day`. `pot` is the
 * jackpot now, in whole $WORD, or null when unread. Null when the day's word couldn't be read (and
 * the day isn't held back): the caller makes no reveal post then.
 */
export function revealPictureText(draw: LastDraw, pot: number | null, day: number, testnet: boolean): RevealPictureText | null {
  if (!draw.held && !draw.word) return null;
  const unit = testnet ? "test $WORD" : "$WORD";
  const date = revealDate(day);
  const won = !draw.held && draw.winner ? draw.winner.amount : null;
  const what = won !== null ? "A player won" : pot !== null ? "Rolled over to" : null;
  const amount = won !== null ? fmtWord(won) : pot !== null ? fmtWord(pot) : null;
  const tag: RevealTag = { kicker: "Today’s word", date, what, amount, unit };
  const money = what && amount ? ` ${what} ${amount} ${unit}.` : "";
  const alt = draw.held
    ? `A Lexigotchi card lying face down beside a tag: today’s word, ${date}, is part of an upcoming themed set.${money}`
    : `The Lexigotchi card for ${draw.word} beside a tag: today’s word, ${date}.${money}`;
  return { word: draw.held ? null : draw.word, tag, alt };
}
