/**
 * The example words the pages outside the game show (decisions.md #111): every one is a word the
 * game offers. The owner, 2026-12-02: held words "shouldn't even be viewable".
 *
 * One ordered pool, read in order: the pages name the first `EXAMPLE_COUNT` words of it that the
 * game offers, and every slot (the hero's faces, the fanned deck, the step's tiles, the playground's
 * picks, a sentence) takes its word from those, so no slot is special. The hero leads with the
 * rarest word on offer (`lib/sets/landingExamples`, on the server). While the words on offer can't
 * be read, no dictionary word is shown: the house card (`HOUSE_CARDS`) stands in, and the
 * playground offers no pick until the browser has the list.
 *
 * Pure, and no word list beyond the pool: the playground imports it in the browser.
 */
import { HOUSE_CARDS } from "./houseCards";

/** In order of preference. Longer than `EXAMPLE_COUNT`, so a word the game doesn't offer is passed over. */
export const EXAMPLE_POOL: readonly string[] = Object.freeze([
  "CRANE", "QUILL", "CLOWN", "GHOST", "JAZZY", "MAGIC",
  "BRAVE", "PIXEL", "FROST", "MANGO", "LUCKY", "OCEAN", "TIGER", "PLUME", "QUEST",
  "BLOOM", "SPARK", "OLIVE", "HONEY", "RIVER", "LEMON", "TULIP", "ROBIN", "CHAIR", "PIANO",
]);

/** How many example words the pages use. */
export const EXAMPLE_COUNT = 6;

/** The house card: not a dictionary word, so never one held back. */
export const HOUSE_WORD = HOUSE_CARDS[0];

/** The first `EXAMPLE_COUNT` words of the pool the game offers (fewer if the pool runs out). */
export function offeredExamples(offered: ReadonlySet<string>): string[] {
  return EXAMPLE_POOL.filter((w) => offered.has(w)).slice(0, EXAMPLE_COUNT);
}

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
  /** The playground's quick picks. Empty: none until the browser has the words on offer. */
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
