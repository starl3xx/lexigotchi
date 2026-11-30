/**
 * Lexigotchi letter economy + word rarity — derived programmatically from the
 * canonical dictionary so the published tables can never silently drift from the data.
 *
 * Reproduces spec Appendix A (letter economy) and Appendix B (rarity tiers) exactly.
 * The derivation formulas were reverse-engineered and confirmed against the spec:
 *
 *   - Eligible set: the DEDUPED dictionary (4,584 words / 22,920 letter slots).
 *   - Mint odds:    a letter's share of the 22,920 slots.
 *   - Supply cap:   floor(slots × DEMAND_MULTIPLE), DEMAND_MULTIPLE = 3.0  → 68,760 total
 *                   (2.5× and 57,294 until decisions.md #21; Sepolia's deployed Letters keeps those).
 *   - Rarity score: −Σ log₁₀(letterFrequency) over a word's 5 letters (higher = rarer).
 *   - Tiers:        rank words by score asc; cut at floor(N×p) for p = .50/.80/.95/.99.
 *                   Ties broken alphabetically (stable, deterministic). This gives
 *                   Common=2292, Uncommon=1375, Rare=687, Legendary=184, Mythic=46 and the exact
 *                   46-Mythic list, all pinned by tests (re-derived for 4,584 words; the
 *                   spec's 4,438-word figures were 2219/1330/667/177/45).
 */
import { WORDS } from "./dictionary";

export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
export type Letter = (typeof ALPHABET)[number];

/**
 * Multiple of total dictionary demand minted as the global supply cap (spec §5.2). 3.0 since
 * decisions.md #21 (starl3xx, 2026-11-25: "okay yeah let's do 3.0x"), was 2.5. The ONE place to change
 * it: params.supply.demandMultiple, the sim, docs/economy.md, and contracts/config/economy.json (the
 * Letters constructor's caps) all follow it. Caps are constructor args, so a change takes effect at the
 * next Letters deploy: Sepolia keeps 2.5×, mainnet launches at 3.0×.
 */
export const DEMAND_MULTIPLE = 3.0;

// ---------------------------------------------------------------------------
// Letter economy (Appendix A)
// ---------------------------------------------------------------------------

function computeSlots(): Record<string, number> {
  const slots: Record<string, number> = {};
  for (const L of ALPHABET) slots[L] = 0;
  for (const word of WORDS) {
    for (const ch of word) slots[ch] = (slots[ch] ?? 0) + 1;
  }
  return slots;
}

/** Letter → number of slots it occupies across the whole dictionary. */
export const LETTER_SLOTS: Readonly<Record<string, number>> = Object.freeze(computeSlots());

/** Total letter slots across the dictionary (= 5 × word count = 22,920). */
export const TOTAL_SLOTS = Object.values(LETTER_SLOTS).reduce((a, b) => a + b, 0);

/** Letter → mint probability (share of total slots). Publishable, provable, sums to 1. */
export const LETTER_ODDS: Readonly<Record<string, number>> = Object.freeze(
  Object.fromEntries(ALPHABET.map((L) => [L, LETTER_SLOTS[L] / TOTAL_SLOTS])),
);

/** Global supply cap for a letter id = floor(slots × demand multiple). */
export function supplyCap(letter: string, multiple = DEMAND_MULTIPLE): number {
  return Math.floor(LETTER_SLOTS[letter.toUpperCase()] * multiple);
}

/** Letter → supply cap at the default demand multiple. */
export const LETTER_SUPPLY_CAP: Readonly<Record<string, number>> = Object.freeze(
  Object.fromEntries(ALPHABET.map((L) => [L, supplyCap(L)])),
);

/** Total minted-letter supply cap across all 26 ids (Σ floor(slots × 3.0) = 68,760). */
export const TOTAL_SUPPLY_CAP = Object.values(LETTER_SUPPLY_CAP).reduce((a, b) => a + b, 0);

/** Letters ordered most-common → rarest (S, E, A, … J, Q). */
export const LETTERS_BY_FREQUENCY: readonly string[] = Object.freeze(
  [...ALPHABET].sort((a, b) => LETTER_SLOTS[b] - LETTER_SLOTS[a]),
);

/** The grails: the five rarest letters (V, Z, X, J, Q), as the Mint screen and the docs name them. */
export const GRAILS: readonly string[] = Object.freeze(LETTERS_BY_FREQUENCY.slice(-5));

/**
 * Multiple of dictionary slots minted into the separate post-launch rare-letter Forge pool
 * (`Letters.forgeCap`) for the five GRAILS. Every non-grail letter has a forge cap of 0.
 * Never overlaps the primary `cap` / `unreservedSupply`.
 */
export const FORGE_MULTIPLE = 1.5;

/** Separate Forge supply cap for a letter id: floor(slots × FORGE_MULTIPLE) for GRAILS, else 0. */
export function forgeCap(letter: string, multiple = FORGE_MULTIPLE): number {
  const L = letter.toUpperCase();
  return GRAILS.includes(L) ? Math.floor(LETTER_SLOTS[L] * multiple) : 0;
}

/** Letter → Forge supply cap at the default multiple (non-zero for the five GRAILS only). */
export const LETTER_FORGE_CAP: Readonly<Record<string, number>> = Object.freeze(
  Object.fromEntries(ALPHABET.map((L) => [L, forgeCap(L)])),
);

/** Total Forge supply cap across all 26 ids. */
export const TOTAL_FORGE_CAP = Object.values(LETTER_FORGE_CAP).reduce((a, b) => a + b, 0);

/**
 * Standard Scrabble letter point values — printed on LOWERCASE tiles only (the "kid"
 * is the raw collectible; the UPPERCASE glow-up hides the value, it's a game piece now).
 * Not part of the economy derivation; purely cosmetic flavor on the tile face.
 */
export const SCRABBLE_VALUES: Readonly<Record<string, number>> = Object.freeze({
  A: 1, E: 1, I: 1, O: 1, U: 1, L: 1, N: 1, S: 1, T: 1, R: 1,
  D: 2, G: 2,
  B: 3, C: 3, M: 3, P: 3,
  F: 4, H: 4, V: 4, W: 4, Y: 4,
  K: 5,
  J: 8, X: 8,
  Q: 10, Z: 10,
});

/** Scrabble point value for a letter (0 for non-letters). */
export const scrabbleValue = (ch: string): number => SCRABBLE_VALUES[ch.toUpperCase()] ?? 0;

// ---------------------------------------------------------------------------
// Word rarity + tiers (Appendix B)
// ---------------------------------------------------------------------------

export type Tier = "Common" | "Uncommon" | "Rare" | "Legendary" | "Mythic";

export interface TierMeta {
  name: Tier;
  /**
   * The tier's earning weight: its share of the daily staking yield and the weekly bounty against a
   * Common word's (spec §5.5; the keeper's `yieldWeight` and `bountyLeaves`). 1, 1.25, 1.75, 2.5, 4
   * since decisions.md #67 (was 1, 2, 3, 5, 8).
   */
  weight: number;
  /**
   * The tier's claim fee as a multiple of the base fee, a Common word's (decisions.md #60, the
   * "gentle ladder"): 1, 2, 3, 5, 8. Its own number, NOT derived from `weight`: until decisions.md
   * #67 the ladder was the weights over Common's, and moving a weight would have moved every claim
   * fee and the deploy's `tierMultiplierBps` with it.
   */
  claimMultiple: number;
  /** Cumulative percentile upper bound used to cut the tier. */
  percentile: number;
}

/**
 * Tier metadata in ascending rarity. Two independent ladders: `weight` drives earnings (Common 1 …
 * Mythic 4, decisions.md #67) and `claimMultiple` drives the claim fee (Common 1× … Mythic 8×,
 * decisions.md #60). Change one and the other stays put (tests/claim-fee.test.ts pins both).
 */
export const TIERS: readonly TierMeta[] = Object.freeze([
  { name: "Common", weight: 1, claimMultiple: 1, percentile: 0.5 },
  { name: "Uncommon", weight: 1.25, claimMultiple: 2, percentile: 0.8 },
  { name: "Rare", weight: 1.75, claimMultiple: 3, percentile: 0.95 },
  { name: "Legendary", weight: 2.5, claimMultiple: 5, percentile: 0.99 },
  { name: "Mythic", weight: 4, claimMultiple: 8, percentile: 1.0 },
]);

export const TIER_WEIGHT: Readonly<Record<Tier, number>> = Object.freeze(
  Object.fromEntries(TIERS.map((t) => [t.name, t.weight])) as Record<Tier, number>,
);

/**
 * A multiple as copy writes it: "1×", "1.25×", "2.5×", never "1.3×" or "1.250×". Up to two decimals,
 * trailing zeros dropped. For both ladders (the earning weights and the claim multiples).
 */
export function timesLabel(n: number): string {
  return `${Number(n.toFixed(2))}×`;
}

/**
 * A tier's number in a dictionary leaf and in `Words.sol` (0 Common … 4 Mythic): its place in
 * TIERS. The leaf is (word, tier), so this order is part of the deployed contract: never reorder.
 */
export const TIER_INDEX: Readonly<Record<Tier, number>> = Object.freeze(
  Object.fromEntries(TIERS.map((t, i) => [t.name, i])) as Record<Tier, number>,
);

/**
 * The claim fee's multiple of the base fee, per tier (decisions.md #60, the "gentle ladder"):
 * Common 1×, Uncommon 2×, Rare 3×, Legendary 5×, Mythic 8×, from `TIERS[].claimMultiple`. It is
 * independent of the earning weights since decisions.md #67: change a weight and the ladder, the
 * contract config, and the fee copy stay where they are. Change `claimMultiple` and they all follow.
 */
export const CLAIM_MULTIPLE: Readonly<Record<Tier, number>> = Object.freeze(
  Object.fromEntries(TIERS.map((t) => [t.name, t.claimMultiple / TIERS[0].claimMultiple])) as Record<Tier, number>,
);

/** The same multiples in basis points of the base (10,000 = 1×), in TIER_INDEX order: what
 *  `Words.tierMultiplierBps` holds at deploy (`npm run derive:contracts` writes them). */
export const CLAIM_MULTIPLE_BPS: readonly number[] = Object.freeze(
  TIERS.map((t) => Math.round((t.claimMultiple / TIERS[0].claimMultiple) * 10_000)),
);

/** Letter frequency (slot share) used by the rarity score. */
const LETTER_FREQUENCY = LETTER_ODDS;

/** Word rarity score = −Σ log₁₀(letterFrequency). Higher = rarer. */
export function rarityScore(word: string): number {
  let s = 0;
  for (const ch of word.toUpperCase()) s += -Math.log10(LETTER_FREQUENCY[ch]);
  return s;
}

interface Ranked {
  word: string;
  score: number;
  tier: Tier;
  rank: number; // 0-based rank by ascending score
}

function computeRanking(): Ranked[] {
  // Sort by ascending score; alphabetical tiebreak makes the cut deterministic.
  const scored = WORDS.map((word) => ({ word, score: rarityScore(word) })).sort(
    (a, b) => a.score - b.score || (a.word < b.word ? -1 : 1),
  );
  const N = scored.length;
  const cuts = TIERS.slice(0, -1).map((t) => Math.floor(N * t.percentile)); // [2219, 3550, 4216, 4393]
  return scored.map((o, i) => {
    let tier: Tier = "Mythic";
    for (let t = 0; t < cuts.length; t++) {
      if (i < cuts[t]) {
        tier = TIERS[t].name;
        break;
      }
    }
    return { word: o.word, score: o.score, tier, rank: i };
  });
}

const RANKING = computeRanking();
const TIER_BY_WORD = new Map<string, Tier>(RANKING.map((r) => [r.word, r.tier]));
const SCORE_BY_WORD = new Map<string, number>(RANKING.map((r) => [r.word, r.score]));

/** Rarity tier of a dictionary word (throws-free: unknown words score as Common). */
export function wordTier(word: string): Tier {
  return TIER_BY_WORD.get(word.toUpperCase()) ?? "Common";
}

export function wordScore(word: string): number {
  return SCORE_BY_WORD.get(word.toUpperCase()) ?? rarityScore(word);
}

/** All words in a tier, rarest first. */
export function wordsByTier(tier: Tier): string[] {
  return RANKING.filter((r) => r.tier === tier)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.word);
}

/** Count of words per tier. */
export const TIER_COUNTS: Readonly<Record<Tier, number>> = Object.freeze(
  RANKING.reduce(
    (acc, r) => {
      acc[r.tier] = (acc[r.tier] ?? 0) + 1;
      return acc;
    },
    {} as Record<Tier, number>,
  ),
);

/** The full ranking (rarest last), exposed for the Dictionary screen + tests. */
export const RANKED_WORDS: readonly Ranked[] = Object.freeze(RANKING);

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

/** The Mythic words (46 for 4,584 words), rarest first (spec Appendix B’s derivation; the top tier was called Legendary until decisions.md #23). */
export const MYTHICS: readonly string[] = Object.freeze(wordsByTier("Mythic"));

// ---------------------------------------------------------------------------
// Case state → yield multiplier (spec §5.5)
// ---------------------------------------------------------------------------

export type CaseState = "lowercase" | "Mixed" | "UPPERCASE";

export const CASE_MULTIPLIER: Readonly<Record<CaseState, number>> = Object.freeze({
  lowercase: 1,
  Mixed: 1, // transition words earn at the lowercase rate
  UPPERCASE: 2,
});

/**
 * Stake weight = tier weight × case multiplier: the v0.1 scheme (spec §5.5), where any staked word
 * earned. The game and the keeper use v0.2's rule instead (only full-UPPERCASE words earn, at the
 * tier weight alone: keeper/shares.ts `yieldWeight`); the sim keeps this as the
 * `yieldRequiresUppercase: false` lever.
 */
export function stakeWeight(tier: Tier, caseState: CaseState): number {
  return TIER_WEIGHT[tier] * CASE_MULTIPLIER[caseState];
}

// ---------------------------------------------------------------------------
// Notable subsets (flavor for the Dictionary screen)
// ---------------------------------------------------------------------------

export const Q_WORDS: readonly string[] = Object.freeze(WORDS.filter((w) => w.includes("Q")));

/**
 * Words that hold a grail letter (the four scarcest: Z, X, J, Q) TWICE — the doubled crowns.
 * Derived, never listed by hand: the 4,438-word dictionary gave exactly the eight the spec named
 * (DIZZY FIZZY FUZZY JAZZY MEZZO PIZZA RAQQA XEROX); the 2026-11-21 re-vendor added ABUZZ.
 */
export const DOUBLED_ULTRA_RARES: readonly string[] = Object.freeze(
  WORDS.filter((w) => LETTERS_BY_FREQUENCY.slice(-4).some((g) => [...w].filter((c) => c === g).length >= 2)),
);
