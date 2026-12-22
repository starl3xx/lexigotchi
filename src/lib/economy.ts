/**
 * Lexigotchi letter economy + word rarity — derived programmatically from the
 * canonical dictionary so the published tables can never silently drift from the data.
 *
 * Reproduces spec Appendix A (letter economy) and Appendix B (rarity tiers) exactly.
 * The derivation formulas were reverse-engineered and confirmed against the spec:
 *
 *   - Eligible set: the DEDUPED dictionary (4,382 words / 21,910 letter slots).
 *   - Mint odds:    a letter's share of the 21,910 slots.
 *   - Supply cap:   floor(slots × DEMAND_MULTIPLE), DEMAND_MULTIPLE = 3.0  → 65,730 total
 *                   (2.5× and 57,294 until decisions.md #21; Sepolia's Letters kept those until 2026-12-02).
 *   - Rarity score: −Σ log₁₀(letterFrequency) over a word's 5 letters (higher = rarer).
 *   - Tiers:        rank words by score asc, ties broken alphabetically (stable, deterministic).
 *                   Common is the least rare floor(N×0.5), Uncommon runs to floor(N×0.8), the 50
 *                   rarest words are Mythic, the next 200 Legendary, and Rare is everything
 *                   between (decisions.md #105). For 4,382 words: Common=2191, Uncommon=1314, Rare=627,
 *                   Legendary=200, Mythic=50 and the exact 50-Mythic list, all pinned by tests.
 *                   (Percentile cuts .50/.80/.95/.99 until #105: 2292/1375/687/184/46 for 4,584
 *                   words; the spec's 4,438-word figures were 2219/1330/667/177/45.)
 *   - Frozen tiers: once a network's tiers are frozen (`npm run tiers:freeze`, src/lib/tierTables/,
 *                   decisions.md #106), `wordTier` answers from that table, and a word added later
 *                   takes its tier from the table's score thresholds. Base mainnet's is frozen
 *                   (`base.v1`, 4,382 words, 2026-12-21); Base Sepolia derives its tiers.
 *
 * NO WORD LIST HERE (decisions.md #111): the browser loads this module, and the browser gets only the
 * words the game offers. What the derivation needs from the dictionary (its size, the 26 letters'
 * slots, and each tier's lowest score) is generated into src/lib/dictionaryStats.ts, and
 * tests/dictionary-stats.test.ts holds it to the dictionary: every word's tier here is its tier in
 * the ranking of the whole list. The ranking itself, and the lists drawn from it (`RANKED_WORDS`,
 * `MYTHICS`, ...), are in src/lib/ranking.ts, for the server, the scripts, and the tests.
 */
import { DERIVED_TIER_THRESHOLDS, DICTIONARY_LETTER_SLOTS, DICTIONARY_SIZE } from "./dictionaryStats";
import { HOUSE_CARDS } from "./houseCards";
import { frozenTierTableFor } from "./tierTables";

export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
export type Letter = (typeof ALPHABET)[number];

/**
 * Multiple of total dictionary demand minted as the global supply cap (spec §5.2). 3.0 since
 * decisions.md #21 (starl3xx, 2026-11-25: "okay yeah let's do 3.0x"), was 2.5. The ONE place to change
 * it: params.supply.demandMultiple, the sim, docs/economy.md, and contracts/config/economy.json (the
 * Letters constructor's caps) all follow it. Caps are constructor args, so a change takes effect at the
 * next Letters deploy: Sepolia has 3.0× since its reset of 2026-12-02, and mainnet launches at it.
 */
export const DEMAND_MULTIPLE = 3.0;

// ---------------------------------------------------------------------------
// Letter economy (Appendix A)
// ---------------------------------------------------------------------------

/** Letter → number of slots it occupies across the whole dictionary (counted by `npm run derive:stats`). */
export const LETTER_SLOTS: Readonly<Record<string, number>> = Object.freeze(
  Object.fromEntries(ALPHABET.map((L) => [L, DICTIONARY_LETTER_SLOTS[L] ?? 0])),
);

/** Total letter slots across the dictionary (= 5 × word count = 21,910). */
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

/** Total minted-letter supply cap across all 26 ids (Σ floor(slots × 3.0) = 65,730). */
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
}

/**
 * Tier metadata in ascending rarity. Two independent ladders: `weight` drives earnings (Common 1 …
 * Mythic 4, decisions.md #67) and `claimMultiple` drives the claim fee (Common 1× … Mythic 8×,
 * decisions.md #60). Change one and the other stays put (tests/claim-fee.test.ts pins both).
 */
export const TIERS: readonly TierMeta[] = Object.freeze([
  { name: "Common", weight: 1, claimMultiple: 1 },
  { name: "Uncommon", weight: 1.25, claimMultiple: 2 },
  { name: "Rare", weight: 1.75, claimMultiple: 3 },
  { name: "Legendary", weight: 2.5, claimMultiple: 5 },
  { name: "Mythic", weight: 4, claimMultiple: 8 },
]);

/**
 * How the tiers are sized (decisions.md #105). The bottom two are shares of the dictionary, cut at
 * floor(N × share) as they always were; the top two are FIXED COUNTS, so "50 Mythic words" stays
 * true however the dictionary grows; Rare is everything between.
 */
/** Common: the least rare floor(N × 0.5) words. */
export const COMMON_SHARE = 0.5;
/** Uncommon: the next words, up to floor(N × 0.8) from the bottom. */
export const UNCOMMON_CUMULATIVE_SHARE = 0.8;
/** Mythic: exactly the 50 rarest words. */
export const MYTHIC_COUNT = 50;
/** Legendary: exactly the 200 words below the Mythics. */
export const LEGENDARY_COUNT = 200;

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

/** A word's rarity score against a given letter frequency: −Σ log₁₀(frequency). Higher = rarer. */
export function scoreWith(word: string, frequency: Readonly<Record<string, number>>): number {
  let s = 0;
  for (const ch of word.toUpperCase()) s += -Math.log10(frequency[ch]);
  return s;
}

/** Word rarity score = −Σ log₁₀(letterFrequency), with this dictionary's frequencies. Higher = rarer. */
export function rarityScore(word: string): number {
  return scoreWith(word, LETTER_FREQUENCY);
}

export interface Ranked {
  word: string;
  score: number;
  tier: Tier;
  rank: number; // 0-based rank by ascending score
}

/**
 * Where each tier starts, as a rank from the least rare (0) for a dictionary of `n` words: a word
 * of rank r is TIERS[i] for the first i with r < cuts[i], else Mythic. For n ≥ 1,250 the top two
 * tiers are exactly MYTHIC_COUNT and LEGENDARY_COUNT; a smaller dictionary (a test's) gives up the
 * top counts first, so Common and Uncommon always keep their shares.
 */
export function tierCuts(n: number): readonly [number, number, number, number] {
  const common = Math.floor(n * COMMON_SHARE);
  const uncommon = Math.max(common, Math.floor(n * UNCOMMON_CUMULATIVE_SHARE));
  const mythic = Math.max(uncommon, n - MYTHIC_COUNT);
  const legendary = Math.max(uncommon, mythic - LEGENDARY_COUNT);
  return [common, uncommon, legendary, mythic];
}

/**
 * The DERIVED ranking of a word list: ascending score, alphabetical tiebreak, cut by `tierCuts`.
 * Pure, so a test can rank any dictionary.
 */
export function rankWords(words: readonly string[], score: (word: string) => number = rarityScore): Ranked[] {
  const scored = words.map((word) => ({ word, score: score(word) })).sort(
    (a, b) => a.score - b.score || (a.word < b.word ? -1 : 1),
  );
  const cuts = tierCuts(scored.length);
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

// ---------------------------------------------------------------------------
// Frozen tiers (decisions.md #106): built now, switched on at the mainnet deploy
// ---------------------------------------------------------------------------

/**
 * A network's FROZEN tier table. A word's tier is in its claim proof (the (word, tier) leaf), its
 * claim fee, and its earnings, and derived tiers re-sort whenever the dictionary changes (the
 * 2026-11-28 cleanup moved 129 words). Before mainnet that is fine; after it, it would silently
 * change what cards people own are worth. So `npm run tiers:freeze` writes this table once, and it
 * is never edited (a new one is a new version, like the answer pool):
 *  - every word of the dictionary at the freeze, by tier;
 *  - each tier's LOWEST score (`thresholds`), and the letter frequencies the scores were taken with
 *    (`letterFrequency`). A word added later is scored with THOSE frequencies, never the live ones,
 *    so its tier can't move on a later re-vendor either; it never moves a frozen word.
 * The tier counts then drift above 50 Mythic and 200 Legendary as words are added. That is expected.
 *
 * The browser loads a table WITHOUT its words (`FrozenTiers`, decisions.md #111: it carries no word
 * list): the freeze refuses a table in which any word's tier differs from the one its score earns
 * against the thresholds (`tierTableDisagreements`), so the thresholds alone give every frozen
 * word its frozen tier. The words are the server's record (src/lib/tierTables/words.ts).
 */
export interface FrozenTiers {
  version: 1;
  /** The network it is frozen for: its chain id (the key in src/lib/tierTables) and NetworkDef.key. */
  chainId: 8453 | 84532;
  network: "base" | "base-sepolia";
  frozenAt: string;
  /** The dictionary at the freeze: its size and the sha256 of its newline-joined words. A record, never compared to the live one. */
  dictionarySize: number;
  dictionarySha256: string;
  letterFrequency: Readonly<Record<string, number>>;
  thresholds: Readonly<Record<Tier, number>>;
  /** How many words of each tier the table holds. */
  counts: Readonly<Record<Tier, number>>;
}

/** A frozen table whole: with its words, by tier (what the freeze builds; the words are server only). */
export interface TierTable extends FrozenTiers {
  words: Readonly<Record<Tier, readonly string[]>>;
}

/** The tier a score earns against a frozen table's thresholds: score ≥ a tier's lowest score. */
export function tierFromThresholds(score: number, thresholds: Readonly<Record<Tier, number>>): Tier {
  for (let t = TIERS.length - 1; t > 0; t--) {
    if (score >= thresholds[TIERS[t].name]) return TIERS[t].name;
  }
  return TIERS[0].name;
}

/** Freeze a ranking into a table (what `npm run tiers:freeze` writes). */
export function buildTierTable(
  ranked: readonly Ranked[],
  meta: Pick<TierTable, "chainId" | "network" | "frozenAt" | "dictionarySha256" | "letterFrequency">,
): TierTable {
  const words = Object.fromEntries(TIERS.map((t) => [t.name, [] as string[]])) as Record<Tier, string[]>;
  const thresholds = Object.fromEntries(TIERS.map((t) => [t.name, Infinity])) as Record<Tier, number>;
  for (const r of ranked) {
    words[r.tier].push(r.word);
    thresholds[r.tier] = Math.min(thresholds[r.tier], r.score);
  }
  for (const t of TIERS) {
    words[t.name].sort();
    if (!Number.isFinite(thresholds[t.name])) throw new Error(`tier ${t.name} is empty: nothing to freeze`);
  }
  const counts = Object.fromEntries(TIERS.map((t) => [t.name, words[t.name].length])) as Record<Tier, number>;
  return { version: 1, ...meta, dictionarySize: ranked.length, thresholds, counts, words };
}

/** A table without its words: what the browser may load (src/lib/tierTables/index.ts). */
export function frozenTiersOf(table: TierTable): FrozenTiers {
  const { words: _words, ...tiers } = table;
  return tiers;
}

/**
 * How many of a table's words the thresholds would give another tier than the table's, scored with
 * the table's own letter frequencies. The freeze refuses a table with any (a cut between two words of
 * one score): the browser has the thresholds only, and must give every frozen word its frozen tier.
 */
export function tierTableDisagreements(table: TierTable): number {
  let n = 0;
  for (const t of TIERS) {
    for (const w of table.words[t.name]) if (tierFromThresholds(scoreWith(w, table.letterFrequency), table.thresholds) !== t.name) n++;
  }
  return n;
}

/**
 * A frozen table as a lookup: by the thresholds, scored with the table's own letter frequencies.
 * Given the table's words (the server's whole table), a frozen word answers from them; for a table
 * the freeze wrote, that is the same tier (`tierTableDisagreements` is 0).
 */
export function frozenTierOf(table: FrozenTiers | TierTable): (word: string) => Tier {
  const byWord = new Map<string, Tier>();
  if ("words" in table) for (const t of TIERS) for (const w of table.words[t.name]) byWord.set(w, t.name);
  return (word) => {
    const w = word.toUpperCase();
    return byWord.get(w) ?? tierFromThresholds(scoreWith(w, table.letterFrequency), table.thresholds);
  };
}

/** The ranking with a frozen table applied, if there is one: same scores and ranks, the table's tiers. */
export function applyTierTable(ranked: readonly Ranked[], table: FrozenTiers | TierTable | undefined): Ranked[] {
  if (!table) return [...ranked];
  const tierOf = frozenTierOf(table);
  return ranked.map((r) => ({ ...r, tier: tierOf(r.word) }));
}

/**
 * This network's frozen table, or undefined while its tiers are still derived (every network today).
 * Chosen by NEXT_PUBLIC_CHAIN_ID, as lib/onchain/network.ts chooses the network (Base mainnet when
 * unset), but read here directly: importing network.ts would fix its NETWORK the moment this
 * zero-dependency module loads.
 */
export const ACTIVE_TIER_TABLE: FrozenTiers | TierTable | undefined = frozenTierTableFor(process.env.NEXT_PUBLIC_CHAIN_ID);

const FROZEN_TIER_OF = ACTIVE_TIER_TABLE ? frozenTierOf(ACTIVE_TIER_TABLE) : undefined;

/**
 * Rarity tier of a word: THE one function every consumer asks (the dictionary tree and proofs, the
 * claim fee, the keeper's weights, cards, docs, the admin; the collab layer sits on top in
 * rarity.ts `tierWith`). From the network's frozen table when there is one, else derived.
 *
 * Derived, it is the highest tier whose lowest score the word reaches (`DERIVED_TIER_THRESHOLDS`),
 * which IS its tier in the ranking of the whole dictionary (`rankWords`): no cut falls between two
 * words of one score, and tests/dictionary-stats.test.ts checks all 4,382. A string that is no
 * dictionary word gets the tier its letters would earn; the game never asks for one, and the house
 * cards (`HOUSE_CARDS`) are Common, as they were when an unknown word was.
 */
export function wordTier(word: string): Tier {
  const w = word.toUpperCase();
  if (HOUSE_CARDS.includes(w)) return "Common";
  return FROZEN_TIER_OF ? FROZEN_TIER_OF(w) : tierFromThresholds(wordScore(w), DERIVED_TIER_THRESHOLDS);
}

const SCORES = new Map<string, number>();

/** A word's rarity score (`rarityScore`), kept once worked out: a sort asks for it many times. */
export function wordScore(word: string): number {
  const w = word.toUpperCase();
  let s = SCORES.get(w);
  if (s === undefined) {
    s = rarityScore(w);
    SCORES.set(w, s);
  }
  return s;
}

/**
 * Rarest first, word by word: the ranking's own order, read backwards. A higher score is rarer, and
 * of two words with one score the later in A to Z ranks higher (`rankWords` breaks ties A to Z), so
 * it comes first. The order every "rarest first" list of words uses (lib/market/deals `rarestFirst`,
 * the Dictionary's "Closest first"). Never break a tie A to Z here: 599 pairs of words share a score.
 */
export function rarerFirst(a: string, b: string): number {
  const A = a.toUpperCase();
  const B = b.toUpperCase();
  return wordScore(B) - wordScore(A) || (A < B ? 1 : A > B ? -1 : 0);
}

function derivedTierCounts(n: number): Record<Tier, number> {
  const cuts = tierCuts(n);
  const counts = {} as Record<Tier, number>;
  TIERS.forEach((t, i) => {
    counts[t.name] = (i < cuts.length ? cuts[i] : n) - (i === 0 ? 0 : cuts[i - 1]);
  });
  return counts;
}

/**
 * Count of words per tier. Derived, they are the cuts' (2191 / 1314 / 627 / 200 / 50 for 4,382 words). With a frozen
 * table they are the table's own, and Mythic and Legendary may be above 50 and 200; the dictionary
 * still being the table's words is held by tests/dictionary-stats.test.ts for every frozen table.
 */
function frozenCounts(table: FrozenTiers | TierTable): Record<Tier, number> {
  if (!("words" in table)) return { ...table.counts };
  return Object.fromEntries(TIERS.map((t) => [t.name, table.words[t.name].length])) as Record<Tier, number>;
}

export const TIER_COUNTS: Readonly<Record<Tier, number>> = Object.freeze(
  ACTIVE_TIER_TABLE ? frozenCounts(ACTIVE_TIER_TABLE) : derivedTierCounts(DICTIONARY_SIZE),
);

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

