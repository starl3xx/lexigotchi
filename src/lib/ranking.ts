/**
 * The ranking of the whole dictionary, and the lists drawn from it: for the server, the scripts, and
 * the tests. It loads the word list, so NO page's browser code imports it (decisions.md #111: the
 * browser gets only the words the game offers). lib/economy.ts answers a word's tier and score
 * without the list.
 *
 * Moved from lib/economy.ts as it was (the same ranking, the same order, the same tiers).
 */
import { WORDS } from "./dictionary";
import { ACTIVE_TIER_TABLE, LETTERS_BY_FREQUENCY, applyTierTable, rankWords, type Ranked, type Tier } from "./economy";

const RANKING = applyTierTable(rankWords(WORDS), ACTIVE_TIER_TABLE);

/** The full ranking (rarest last): every word's score, tier, and rank. */
export const RANKED_WORDS: readonly Ranked[] = Object.freeze(RANKING);

/** All words in a tier, rarest first. */
export function wordsByTier(tier: Tier): string[] {
  return RANKING.filter((r) => r.tier === tier)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.word);
}

/**
 * A word's rarity rank across the whole dictionary: 1 is the rarest word (the highest rarity
 * score), WORD_COUNT the most common. From the derived ranking, the letters' own rarity: a collab
 * word keeps its rank (the tier the game treats it as is another matter, decided elsewhere). The
 * NFT's "Rarity rank" trait (decisions.md #73).
 */
const RANK_BY_WORD = new Map<string, number>(RANKING.map((r) => [r.word, RANKING.length - r.rank]));
export function rarityRank(word: string): number | null {
  return RANK_BY_WORD.get(word.toUpperCase()) ?? null;
}

/** The Mythic words (the 50 rarest while tiers are derived), rarest first (spec Appendix B’s derivation; the top tier was called Legendary until decisions.md #23). */
export const MYTHICS: readonly string[] = Object.freeze(wordsByTier("Mythic"));

// ---------------------------------------------------------------------------
// Notable subsets (flavor for the Dictionary screen)
// ---------------------------------------------------------------------------

export const Q_WORDS: readonly string[] = Object.freeze(WORDS.filter((w) => w.includes("Q")));

/**
 * Words that hold a grail letter (the four scarcest: Z, X, J, Q) TWICE — the doubled crowns.
 * Derived, never listed by hand: the 4,438-word dictionary gave exactly the eight the spec named
 * (DIZZY FIZZY FUZZY JAZZY MEZZO PIZZA RAQQA XEROX); the 2026-11-21 re-vendor added ABUZZ, and
 * the 2026-11-28 cleanup removed RAQQA and added BUZZY, FRIZZ, MEZZE, TIZZY, and WHIZZ: thirteen.
 */
export const DOUBLED_ULTRA_RARES: readonly string[] = Object.freeze(
  WORDS.filter((w) => LETTERS_BY_FREQUENCY.slice(-4).some((g) => [...w].filter((c) => c === g).length >= 2)),
);
