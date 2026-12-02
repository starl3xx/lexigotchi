/**
 * The Bag's filters and sorts (starl3xx: "Bag should also have sort/filter ability for words and
 * maybe letters"). Pure, so every rule is tested (tests/bag-view.test.ts).
 */
import { ALPHABET, LETTER_ODDS } from "@/lib/economy";
import { byBest } from "./stagePick";
import { wordCase, type Hunger, type OwnedWord } from "./state";

export type WordFilter = "all" | "staked" | "unstaked" | "earning" | "needsFood" | "forSale" | "cased";
// No "rarest" any more: Best first leads with rarity, so it sorted the same (a stored "rarest" reads as
// the default through validChoice).
export type WordSort = "best" | "hungriest" | "az";
export type LetterSort = "az" | "most" | "rare";

export const WORD_FILTERS: readonly WordFilter[] = ["all", "staked", "unstaked", "earning", "needsFood", "forSale", "cased"];
export const WORD_SORTS: readonly WordSort[] = ["best", "hungriest", "az"];
export const LETTER_SORTS: readonly LetterSort[] = ["az", "most", "rare"];

export const WORD_FILTER_LABEL: Record<WordFilter, string> = {
  all: "All",
  staked: "Staked",
  unstaked: "Not staked",
  earning: "Earning",
  needsFood: "Needs waking",
  forSale: "For sale",
  cased: "Cased",
};
export const WORD_SORT_LABEL: Record<WordSort, string> = {
  best: "Best first",
  hungriest: "Sleepiest first",
  az: "A to Z",
};

interface Ctx {
  hungerOf: (w: OwnedWord) => Hunger;
  forSale: ReadonlySet<string>;
  cased?: ReadonlySet<string>;
}

/** Does `w` belong under filter `f`? "Not staked" leaves out listed words: they have their own chip. */
export function matchesWord(w: OwnedWord, f: WordFilter, { hungerOf, forSale, cased }: Ctx): boolean {
  switch (f) {
    case "all":
      return true;
    case "staked":
      return w.staked;
    case "unstaked":
      return !w.staked && !forSale.has(w.word);
    case "earning":
      return w.staked && wordCase(w) === "UPPERCASE" && hungerOf(w) !== "hungry";
    case "needsFood":
      return w.staked && hungerOf(w) !== "fed";
    case "forSale":
      return forSale.has(w.word);
    case "cased":
      return Boolean(cased?.has(w.word));
  }
}

/** How many words each filter would show, for the chip labels (a chip with none is hidden). */
export function wordFilterCounts(words: readonly OwnedWord[], ctx: Ctx): Record<WordFilter, number> {
  return Object.fromEntries(WORD_FILTERS.map((f) => [f, words.filter((w) => matchesWord(w, f, ctx)).length])) as Record<WordFilter, number>;
}

const NEED: Record<Hunger, number> = { hungry: 2, peckish: 1, fed: 0 };

export function sortWords(words: readonly OwnedWord[], s: WordSort, hungerOf: (w: OwnedWord) => Hunger): OwnedWord[] {
  const out = [...words];
  switch (s) {
    case "best":
      return out.sort(byBest);
    case "hungriest":
      // Staked words first (only they go hungry), neediest and longest unfed first.
      return out.sort(
        (a, b) =>
          Number(b.staked) - Number(a.staked) ||
          (b.staked ? NEED[hungerOf(b)] : 0) - (a.staked ? NEED[hungerOf(a)] : 0) ||
          b.daysUnfed - a.daysUnfed ||
          byBest(a, b),
      );
    case "az":
      return out.sort((a, b) => a.word.localeCompare(b.word));
  }
}

/** Loose letters by letter (A to Z), by how many the bag holds (most first), or rarest first (matching Mint). */
export function sortLetters<T extends { i: number; c: number }>(xs: readonly T[], s: LetterSort): T[] {
  return xs.toSorted((a, b) => {
    if (s === "most") return b.c - a.c || a.i - b.i;
    if (s === "rare") return (LETTER_ODDS[ALPHABET[a.i]] ?? 1) - (LETTER_ODDS[ALPHABET[b.i]] ?? 1) || a.i - b.i;
    return a.i - b.i;
  });
}

/** Narrow owned words by a typed search substring (case-insensitive, letters only). */
export function filterWordsByQuery(words: readonly OwnedWord[], query: string): OwnedWord[] {
  const q = query.trim().toUpperCase();
  if (!q) return [...words];
  return words.filter((w) => w.word.includes(q));
}

/** A stored choice is used only if it's still one of the allowed values. */
export function validChoice<T extends string>(raw: string | null | undefined, allowed: readonly T[], fallback: T): T {
  return allowed.includes(raw as T) ? (raw as T) : fallback;
}
