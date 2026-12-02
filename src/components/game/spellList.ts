/**
 * Spell's word list (screens/ClaimScreen): which of the words the player's letters spell show, in
 * what order, and what to say when a search finds none. Pure, so the screen and the tests agree.
 *
 * The owner, 2026-11-28: "Spell tab needs: search / typing ability; ability to filter by Sets".
 *
 * - **The search matches anywhere in the word**, as the Dictionary's does, and narrows the list
 *   only. The chips' counts are taken before it, so typing never empties a chip and never drops the
 *   chosen rarity or set back to All (that fallback is for a chip whose last word was claimed).
 * - **A set** narrows the list to one released set's words (sets.ts `filterSets`).
 * - **This week's bounty** narrows it to the words that fit the bounty's theme (lib/themes, the
 *   keeper's own test; starl3xx, 2026-11-29: "there should probably be a filter in the 'Spell' tab
 *   for matching the weekly bounty, too"). The Jackpot page's bounty half links here with it on.
 * - **A search that finds nothing says why** (`typedWhy`): a whole five-letter word that isn't a
 *   word, or that the chips are hiding, says so; any other word is shown as the Dictionary shows it,
 *   so it says where the player stands in the Dictionary's own words.
 */
import type { Tier } from "@/lib/economy";
import { rarestByScore } from "@/lib/rarity";
import { wishedFirst } from "@/lib/wishlist";
import type { EntryStatus } from "@/lib/dictionaryList";

export type SpellOrder = "rarest" | "az";

export interface SpellQuery {
  /** What the player typed. */
  query: string;
  tier: Tier | "All";
  /** One set's words, or null for every word. */
  set: ReadonlySet<string> | null;
  /** This week's bounty theme's test, or null (or absent) for every word. */
  bounty?: ((word: string) => boolean) | null;
  order: SpellOrder;
  /** The player's wishlist: under "Rarest first", a wished word comes first (decisions.md #92). */
  wished?: ReadonlySet<string> | null;
}

/** The search as the list reads it: upper case, no spaces. */
export const needleOf = (query: string): string => query.trim().toUpperCase();

/**
 * The words to list, in order. `spellable` is what the letters spell under the case switch, with
 * the words nobody can claim already taken out; `tierOf` the game's rarity (a collab word is
 * Legendary).
 */
export function spellList(spellable: readonly string[], q: SpellQuery, tierOf: (word: string) => Tier): string[] {
  const needle = needleOf(q.query);
  const list = spellable.filter(
    (w) => (!needle || w.includes(needle)) && (q.tier === "All" || tierOf(w) === q.tier) && (!q.set || q.set.has(w)) && (!q.bounty || q.bounty(w)),
  );
  // The dictionary is alphabetical already; rarest first ranks by the same score that sets tiers,
  // under the game's tier (lib/rarity.ts): a collab word sorts with the Legendary words.
  // A wished word leads "Rarest first" (lib/wishlist); "A–Z" stays the plain order the player asked for.
  return q.order === "rarest" ? list.sort(wishedFirst(q.wished, rarestByScore(tierOf))) : list;
}

/**
 * How many words the search finds that the switch and the chips hide: `everything` is what the
 * letters spell in any case, with no rarity or set chosen.
 */
export function hiddenBySearch(everything: readonly string[], listed: readonly string[], query: string): number {
  const needle = needleOf(query);
  if (!needle) return 0;
  const shown = new Set(listed);
  return everything.filter((w) => w.includes(needle) && !shown.has(w)).length;
}

/**
 * Why a whole word the player typed isn't in the list, when the list is empty:
 * - `notWord`: five letters, and not a dictionary word.
 * - `hidden`: the letters spell it, but the case switch, the rarity, the set, or the bounty hides it.
 * - `notYet`: held back in a set nobody has seen. Said plainly, naming no set (as the rack says it).
 * - `entry`: anything else (theirs, someone's, for sale, a revealed set's, or letters missing):
 *   shown as the Dictionary's own entry, which says it.
 * Null while the search isn't a whole word, or the list has something to show.
 */
export type TypedWhy = "notWord" | "hidden" | "notYet" | "entry";

export function typedWhy(
  query: string,
  listed: readonly string[],
  everything: ReadonlySet<string>,
  statusOf: (word: string) => EntryStatus,
  inRevealedSet: (word: string) => boolean,
  /** Are the words the game offers known (decisions.md #111)? Until they are, nothing is said of a typed word. */
  known: boolean,
  /**
   * Is it a word at all: true, false, or null while unknown. The browser has no word list
   * (decisions.md #111), so Spell asks the server (`useWordLookup`) of a typed word it can't spell.
   */
  isWordNow: (word: string) => boolean | null,
): TypedWhy | null {
  const w = needleOf(query);
  if (!known || listed.length > 0 || w.length !== 5 || !/^[A-Z]{5}$/.test(w)) return null;
  // spelled with the player's letters: a word, which the switch or a chip hides
  if (everything.has(w)) return "hidden";
  const word = isWordNow(w);
  if (word === null) return null;
  if (!word) return "notWord";
  if (statusOf(w) === "held" && !inRevealedSet(w)) return "notYet";
  return "entry";
}
