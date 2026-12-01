/**
 * What a player reads about a word that is held back (decisions.md #97), in one place, for the game,
 * the bot, and the pictures. Pure: no database, no chain.
 *
 * - Never "not a word": it is one, and it will be claimable when its set comes out.
 * - Never which set, its kind, or its date. A sponsor reserve reads exactly like a themed set's word,
 *   so the sentence says nothing about which a word is in.
 */

/** The sentence's end, for a line that names the word itself. */
export const HELD_TAIL = "joins the game in an upcoming themed set";

/** "CRANE joins the game in an upcoming themed set." for any word. */
export function heldLine(word: string): string {
  return `${word.trim().toUpperCase()} ${HELD_TAIL}.`;
}

/** The same, for a line that doesn't name the word. */
export const HELD_SENTENCE = `This word ${HELD_TAIL}.`;

/**
 * A jackpot day whose word is held back (lib/sets/sealed): the game never shows the word, the set,
 * or when it comes. Nobody can hold the word, so the jackpot rolls over, in full.
 */
export const HELD_DAY = "That day’s word is part of an upcoming themed set. The jackpot rolls over.";
/** The short form, for a list of past days. */
export const HELD_DAY_SHORT = "in an upcoming set";
/** A held day's word, shown once its set is released: where it came from. */
export const dropNote = (setName: string): string => `revealed at the ${setName} drop`;

/** Under a revealed themed set's headliners: the rest of its words stay a surprise until it unlocks. */
export const TEASER_NOTE = "Its headliners. The rest of its words stay a surprise until it unlocks.";
