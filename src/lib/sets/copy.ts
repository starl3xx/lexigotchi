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
