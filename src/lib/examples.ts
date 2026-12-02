/**
 * The example words the pages outside the game show (decisions.md #111): every one is a word the
 * game offers. The owner, 2026-12-02: held words "shouldn't even be viewable".
 *
 * The pool they are picked from is `lib/examplePool`, on the server only: the pages name the first
 * `EXAMPLE_COUNT` words of it that the game offers, and every slot (the hero's faces, the fanned
 * deck, the step's tiles, the playground's picks, a sentence) takes its word from those, so no slot
 * is special. The hero leads with the rarest word on offer (`lib/sets/landingExamples`). While the
 * words on offer can't be read, no dictionary word is shown: the house card (`HOUSE_CARDS`) stands
 * in, and the playground asks the server for its picks (`GET /api/dictionary/examples`).
 *
 * Pure, and NO dictionary word in it: the playground imports it in the browser (the owner chose to
 * send it its picks from the server, 2026-12-02, so no example word is in the page's code).
 */
import { HOUSE_CARDS } from "./houseCards";

/** How many example words the pages use. */
export const EXAMPLE_COUNT = 6;

/** The house card: not a dictionary word, so never one held back. */
export const HOUSE_WORD = HOUSE_CARDS[0];

/** Every slot's word on the landing page. */
export interface ExampleSlots {
  /** The hero's first card: the rarest word on offer. */
  rarest: string;
  /** The word a sentence or a single tile names, and the playground's first card. */
  lead: string;
  /** The hero's other four faces, in order. */
  hero: readonly string[];
  /** The fanned deck's three cards, left to right. */
  deck: readonly string[];
  /** The playground's quick picks. Empty while the words on offer can't be read: the playground asks the server then. */
  quick: readonly string[];
}

/** The slots, from the rarest word on offer and `offeredExamples`. Null when there aren't enough words. */
export function exampleSlots(rarest: string, words: readonly string[]): ExampleSlots | null {
  if (words.length < EXAMPLE_COUNT) return null;
  const [a, b, c, d, e, f] = words;
  return { rarest, lead: a, hero: [b, c, d, a], deck: [b, a, e], quick: [a, e, b, c, d, f] };
}

/** While the words on offer can't be read: the house card everywhere, and no pick. */
export const HOUSE_SLOTS: ExampleSlots = Object.freeze({
  rarest: HOUSE_WORD,
  lead: HOUSE_WORD,
  hero: [HOUSE_WORD, HOUSE_WORD, HOUSE_WORD, HOUSE_WORD],
  deck: [HOUSE_WORD, HOUSE_WORD, HOUSE_WORD],
  quick: [],
});
