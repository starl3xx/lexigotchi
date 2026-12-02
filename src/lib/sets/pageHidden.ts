/**
 * Is a word kept off the game's pages and pictures (decisions.md #111; the owner, 2026-12-02: held
 * words "shouldn't even be viewable")? A word held back for a set that nobody holds: its share page
 * (`/s/<word>`) says only `heldLine`, and its card pictures are a 404.
 *
 * A word somebody holds is never hidden (on a test build a word claimed before it was put in a set
 * is still theirs). Can't tell whether it is held: hidden only when no card number is known for it
 * either, so a sets outage never hides a word people hold and share.
 */
import { isWord } from "@/lib/dictionary";
import { cardNumberSoon } from "@/lib/onchain/cardNumbers";
import { isHeld } from "./server";

export async function hiddenFromPages(word: string): Promise<boolean> {
  const w = word.trim().toUpperCase();
  if (!isWord(w)) return false;
  const held = await isHeld(w);
  if (held === false) return false;
  return (await cardNumberSoon(w)) === null;
}
