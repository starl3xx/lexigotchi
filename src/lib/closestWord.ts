/**
 * A player's closest word to the day's revealed word: the word of theirs that shares the most
 * letters with it (starl3xx, 2026-12-05). The Jackpot page's day entry and Today's jackpot tile
 * say it once the word is out: "Your CRANK shares 4 letters with it, each in the same place."
 *
 * - **Word play, never a near win** (the owner's note: showing how close someone came to a prize
 *   is a gambling pattern). It says which letters are shared and nothing about the pot: never
 *   "so close", "almost", or "one letter away". It is the player's alone, never in a public post.
 * - **The order**: letters in the same place, then letters shared anywhere (a letter both words
 *   have twice counts twice), then the rarer tier, then A to Z. CRANK (4 in place) beats TRACE
 *   (3 in place, 4 shared), which beats REACT (1 in place, 4 shared).
 * - **A floor**: a word that shares fewer than `CLOSEST_MIN_SHARED` letters is no answer, so a
 *   player whose words share nothing sees no line at all.
 * - **Never on a held day** (decisions.md #97): the caller has no word then, and must not ask.
 *   "You hold CRANK" would give away four letters of a word held back in a set.
 * - The day's word itself is left out: holding it is the win, or the care line when it sat out.
 *
 * Pure, so the rule is tested (tests/closest-word.test.ts). The tier is the game's (`useTierOf`,
 * `tierFn`), never the bare derived tier.
 */
import { TIERS, type Tier } from "./economy";

/** Fewer shared letters than this and a word is no one's closest. */
export const CLOSEST_MIN_SHARED = 2;

export interface Closest {
  /** The player's word, UPPERCASE. */
  word: string;
  /** Letters in the same place in both words. */
  place: number;
  /** Letters the two words share anywhere, each match counted once (so `place <= shared`). */
  shared: number;
}

const RARITY: Readonly<Record<Tier, number>> = Object.fromEntries(TIERS.map((t, i) => [t.name, i])) as Record<Tier, number>;

/** How two words of the same length line up: letters in the same place, and letters shared anywhere. */
export function lettersShared(a: string, b: string): { place: number; shared: number } {
  const x = a.toUpperCase();
  const y = b.toUpperCase();
  let place = 0;
  const left = new Map<string, number>();
  for (let i = 0; i < x.length; i++) {
    if (x[i] === y[i]) place++;
    left.set(x[i], (left.get(x[i]) ?? 0) + 1);
  }
  let shared = 0;
  for (const ch of y) {
    const n = left.get(ch) ?? 0;
    if (n > 0) {
      shared++;
      left.set(ch, n - 1);
    }
  }
  return { place, shared };
}

/**
 * The player's closest word to `revealed`, or null when none shares at least `CLOSEST_MIN_SHARED`
 * letters (or they hold no other word). `words` may repeat or mix case; `revealed` itself is skipped.
 */
export function closestWord(revealed: string, words: readonly string[], tierOf: (word: string) => Tier): Closest | null {
  const day = revealed.toUpperCase();
  let best: (Closest & { rarity: number }) | null = null;
  for (const raw of new Set(words.map((w) => w.toUpperCase()))) {
    if (raw === day || raw.length !== day.length) continue;
    const { place, shared } = lettersShared(raw, day);
    if (shared < CLOSEST_MIN_SHARED) continue;
    const c = { word: raw, place, shared, rarity: RARITY[tierOf(raw)] ?? 0 };
    if (!best || ahead(c, best) < 0) best = c;
  }
  return best && { word: best.word, place: best.place, shared: best.shared };
}

/** Negative when `a` comes first: more in place, more shared, rarer, then A to Z. */
function ahead(a: Closest & { rarity: number }, b: Closest & { rarity: number }): number {
  return b.place - a.place || b.shared - a.shared || b.rarity - a.rarity || (a.word < b.word ? -1 : a.word > b.word ? 1 : 0);
}

/** "4 letters", "all 5 letters" (a word's length is the dictionary's five). */
function count(c: Closest): string {
  return c.shared === c.word.length ? `all ${c.shared} letters` : `${c.shared} letters`;
}

/** The Jackpot page's line, under the day's word: "Your CRANK shares 4 letters with it, each in the same place." */
export function closestLine(c: Closest): string {
  const head = `Your ${c.word} shares ${count(c)} with it`;
  if (c.place === c.shared) return `${head}, each in the same place.`;
  if (c.place > 0) return `${head}, ${c.place} in the same place.`;
  return `${head}.`;
}

/** Today's tile, where there is less room: "Your CRANK shares 4 letters." */
export function closestShort(c: Closest): string {
  return `Your ${c.word} shares ${count(c)}.`;
}
