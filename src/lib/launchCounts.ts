/**
 * The words held back at launch, as COUNTS ONLY (decisions.md #97). The lists themselves live only
 * in the database (the repository is public): never a word here, never a set's name.
 *
 * These are the static numbers for the docs and the landing page, which can't read the database.
 * Everything in the game counts live instead (`releasedWordCount`, the sets route's `released`),
 * so it grows by itself as each themed set releases. Change these only when the launch's sets
 * change, and only by count.
 *
 * Tiers come from the FULL dictionary's ranking (lib/economy): a held word keeps its tier, and a
 * release never moves anyone's.
 */
import { DICTIONARY_SIZE } from "@/lib/dictionaryStats";
import { TIERS, TIER_COUNTS, type Tier } from "@/lib/economy";

/** The themed sets that release over time, and the sponsor reserves kept for partner collabs. */
export const LAUNCH_SETS = { themedSets: 14, themedWords: 280, reserveGroups: 2, reserveWords: 28 } as const;

/** The held words by tier, in the full dictionary's ranking. */
export const LAUNCH_HELD_BY_TIER: Readonly<Record<Tier, number>> = Object.freeze({ Common: 113, Uncommon: 108, Rare: 51, Legendary: 30, Mythic: 6 });

/** How many words are held back at launch: the themed sets' and the reserves'. */
export const LAUNCH_HELD = LAUNCH_SETS.themedWords + LAUNCH_SETS.reserveWords;

/** How many words can be claimed at launch. */
export const LAUNCH_CLAIMABLE = DICTIONARY_SIZE - LAUNCH_HELD;

/** The words claimable at launch, by tier. */
export const LAUNCH_CLAIMABLE_BY_TIER: Readonly<Record<Tier, number>> = Object.freeze(
  Object.fromEntries(TIERS.map((t) => [t.name, TIER_COUNTS[t.name] - LAUNCH_HELD_BY_TIER[t.name]])) as Record<Tier, number>,
);
