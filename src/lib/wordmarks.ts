/**
 * Lexigotchi Wordmarks — catalog, pure evaluation, monotonic ratchet, and Top Words selection.
 *
 * Pure module (zero runtime dependencies, safe on server, client, and in Vitest).
 * All 21 Wordmarks live here in canonical display order.
 */
import type { Tier } from "./economy";
import type { SceneId } from "./scenes";

export type WordmarkCategory =
  | "Era & Origin"
  | "Collection"
  | "Rarity"
  | "Ascension & Care"
  | "Winning & Market"
  | "$WORD Universe";

export type WordmarkId =
  | "opening-night"
  | "proofreader"
  | "lexi-og"
  | "spellbound"
  | "archivist"
  | "lexicographer"
  | "grail-chaser"
  | "pangram"
  | "mythicmaxxer"
  | "full-spectrum"
  | "collab-club"
  | "glow-up"
  | "gilder"
  | "holograph"
  | "clockwork"
  | "slabbed"
  | "jackpot-winner"
  | "bounty-hunter"
  | "market-maker"
  | "word-nerd"
  | "town-crier";

export type WordmarkIcon =
  | "curtains"
  | "flask"
  | "passport"
  | "quill"
  | "scroll"
  | "ribbon"
  | "gem"
  | "grid"
  | "mythic"
  | "prism"
  | "handshake"
  | "up"
  | "gilded"
  | "holo"
  | "flipclock"
  | "case"
  | "pot"
  | "target"
  | "stall"
  | "venn"
  | "horn";

/** 0 = unearned, 1 = Silver (or one-off unlocked), 2 = Gold (II), 3 = Prismatic (III). */
export type WordmarkTier = 0 | 1 | 2 | 3;

export interface WordmarkDef {
  readonly id: WordmarkId;
  readonly name: string;
  readonly category: WordmarkCategory;
  readonly icon: WordmarkIcon;
  readonly color: string;
  readonly description: string;
  /** Tier thresholds [I, II, III] for leveled Wordmarks; omitted for one-off Wordmarks. */
  readonly tiers?: readonly [number, number, number];
  /** Short unit label for progress display, e.g. "words" or "days". */
  readonly progressUnit?: string;
}

/** Dictionary size used for Collector Dictionary % (v3 pool). */
export const WORDMARK_DICTIONARY_SIZE = 4_382;
/** Distinct starting-letter thresholds for Lexicographer I / II / III. */
export const LEXICOGRAPHER_THRESHOLDS: readonly [number, number, number] = [5, 10, 18];
/** Active referred-friend thresholds for Town Crier I / II / III. */
export const TOWN_CRIER_THRESHOLDS: readonly [number, number, number] = [1, 5, 15];

/** Five rarest letters (0-indexed A=0..Z=25): q=16, x=23, z=25, j=9, k=10. */
export const GRAIL_LETTER_INDICES: ReadonlySet<number> = new Set([9, 10, 16, 23, 25]);

/** Mainnet launch window for Opening Night / Proofreader / Lexi OG (Base mainnet Dec 22, 2026). */
export const MAINNET_LAUNCH_MS = Date.UTC(2026, 11, 22, 0, 0, 0);
export const LAUNCH_WEEK_END_MS = Date.UTC(2026, 11, 29, 23, 59, 59);

export const WORDMARKS: readonly WordmarkDef[] = [
  // Era & Origin
  {
    id: "opening-night",
    name: "Opening Night",
    category: "Era & Origin",
    icon: "curtains",
    color: "#d8463f",
    description: "Completed the pre-launch splash before Base mainnet opened",
  },
  {
    id: "proofreader",
    name: "Proofreader",
    category: "Era & Origin",
    icon: "flask",
    color: "#1f8f7a",
    description: "Connected a wallet during Base Sepolia testing",
  },
  {
    id: "lexi-og",
    name: "Lexi OG",
    category: "Era & Origin",
    icon: "passport",
    color: "#d8463f",
    description: "Took an onchain action on Base mainnet during launch week",
  },

  // Collection
  {
    id: "spellbound",
    name: "Spellbound",
    category: "Collection",
    icon: "quill",
    color: "#1f8f7a",
    description: "Spelled and claimed your first 5-letter word on Base",
  },
  {
    id: "archivist",
    name: "Archivist",
    category: "Collection",
    icon: "scroll",
    color: "#7b654c",
    description: "Own 5 / 15 / 50 words at once",
    tiers: [5, 15, 50],
    progressUnit: "words",
  },
  {
    id: "lexicographer",
    name: "Lexicographer",
    category: "Collection",
    icon: "ribbon",
    color: "#2f6fe0",
    description: "Own words starting with 5 / 10 / 18 different letters",
    tiers: LEXICOGRAPHER_THRESHOLDS,
    progressUnit: "letters",
  },
  {
    id: "grail-chaser",
    name: "Grail Chaser",
    category: "Collection",
    icon: "gem",
    color: "#8455d6",
    description: "Hold any of the 5 rarest letters (q, x, z, j, k)",
  },
  {
    id: "pangram",
    name: "Pangram",
    category: "Collection",
    icon: "grid",
    color: "#2f6fe0",
    description: "Hold all 26 letters of the alphabet at once",
    progressUnit: "letters",
  },

  // Rarity
  {
    id: "mythicmaxxer",
    name: "Mythicmaxxer",
    category: "Rarity",
    icon: "mythic",
    color: "#8455d6",
    description: "Own one of the game’s Mythic words",
  },
  {
    id: "full-spectrum",
    name: "Full Spectrum",
    category: "Rarity",
    icon: "prism",
    color: "#1f8f7a",
    description: "Own at least one word in every rarity (Common through Mythic)",
    progressUnit: "rarities",
  },
  {
    id: "collab-club",
    name: "Collab Club",
    category: "Rarity",
    icon: "handshake",
    color: "#2f6fe0",
    description: "Claim or hold a word from a partner set",
  },

  // Ascension & Care
  {
    id: "glow-up",
    name: "Glow Up",
    category: "Ascension & Care",
    icon: "up",
    color: "#b07d20",
    description: "Raise a letter to UPPERCASE for the first time",
  },
  {
    id: "gilder",
    name: "Gilder",
    category: "Ascension & Care",
    icon: "gilded",
    color: "#b07d20",
    description: "Ascend a word to Gilded 1–4",
  },
  {
    id: "holograph",
    name: "Holograph",
    category: "Ascension & Care",
    icon: "holo",
    color: "#8455d6",
    description: "Ascend a word all the way to Holographic (stage 5)",
  },
  {
    id: "clockwork",
    name: "Clockwork",
    category: "Ascension & Care",
    icon: "flipclock",
    color: "#1f8f7a",
    description: "Wake a staked word 7 / 30 / 100 days in a row",
    tiers: [7, 30, 100],
    progressUnit: "d",
  },
  {
    id: "slabbed",
    name: "Slabbed",
    category: "Ascension & Care",
    icon: "case",
    color: "#7b654c",
    description: "Authenticate a word in a Collector’s Case",
  },

  // Winning & Market
  {
    id: "jackpot-winner",
    name: "Jackpot Winner",
    category: "Winning & Market",
    icon: "pot",
    color: "#b07d20",
    description: "Hold the winning daily secret word staked and awake",
  },
  {
    id: "bounty-hunter",
    name: "Bounty Hunter",
    category: "Winning & Market",
    icon: "target",
    color: "#1f8f7a",
    description: "Earn a payout from a weekly theme bounty",
  },
  {
    id: "market-maker",
    name: "Market Maker",
    category: "Winning & Market",
    icon: "stall",
    color: "#d8463f",
    description: "Complete a trade on the Lexigotchi Market",
  },

  // $WORD Universe
  {
    id: "word-nerd",
    name: "$WORD Nerd",
    category: "$WORD Universe",
    icon: "venn",
    color: "#2f6fe0",
    description: "Hold an LHAW Wordmark on Base (or linked $WORD sibling game)",
  },
  {
    id: "town-crier",
    name: "Town Crier",
    category: "$WORD Universe",
    icon: "horn",
    color: "#d8463f",
    description: "Invite 1 / 5 / 15 friends who play Lexigotchi on Base",
    tiers: TOWN_CRIER_THRESHOLDS,
    progressUnit: "friends",
  },
] as const;

export const WORDMARK_BY_ID: Readonly<Record<WordmarkId, WordmarkDef>> = Object.fromEntries(
  WORDMARKS.map((w) => [w.id, w]),
) as Record<WordmarkId, WordmarkDef>;

export function isWordmarkId(v: unknown): v is WordmarkId {
  return typeof v === "string" && v in WORDMARK_BY_ID;
}

export function tierRoman(tier: WordmarkTier): "I" | "II" | "III" | null {
  if (tier === 1) return "I";
  if (tier === 2) return "II";
  if (tier === 3) return "III";
  return null;
}

export function tierMetal(tier: WordmarkTier): "silver" | "gold" | "prism" {
  if (tier === 2) return "gold";
  if (tier >= 3) return "prism";
  return "silver";
}

export function wordmarkLabel(id: WordmarkId, tier: WordmarkTier): string {
  const def = WORDMARK_BY_ID[id];
  if (!def) return id;
  if (def.tiers && tier > 0) {
    const r = tierRoman(tier);
    return r ? `${def.name} ${r}` : def.name;
  }
  return def.name;
}

export interface WordmarkProgress {
  current: number;
  target: number;
  /** Compact fraction label, e.g. "3/5" or "18/26" or "5/7d". */
  label: string;
}

export interface WordmarkState {
  id: WordmarkId;
  unlocked: boolean;
  tier: WordmarkTier;
  /** Progress toward next unlock (or next tier for leveled Wordmarks). Omitted when maxed or non-countable. */
  progress?: WordmarkProgress;
  unlockedAt?: string;
}

export interface PinnedWordmarkSummary {
  id: WordmarkId;
  tier: 1 | 2 | 3;
}

export interface WordmarkFacts {
  openingNight: boolean;
  proofreader: boolean;
  lexiOg: boolean;
  wordsOwned: number;
  distinctStartLetters: number;
  hasClaimedWord: boolean;
  distinctLettersHeld: number;
  hasGrailLetter: boolean;
  raritiesOwned: number;
  hasMythic: boolean;
  hasCollabWord: boolean;
  hasUppercaseLetter: boolean;
  maxPrestige: number;
  bestWakeStreak: number;
  hasCasedWord: boolean;
  jackpotWins: number;
  bountyWins: number;
  marketTrades: number;
  hasWordUniverseSibling: boolean;
  /** Distinct referred canonical accounts that have taken an onchain action on Base. */
  friendsInvited?: number;
}

export interface PersistedWordmark {
  tier: 1 | 2 | 3;
  unlockedAt?: string;
}

function tierForCount(count: number, thresholds: readonly [number, number, number]): WordmarkTier {
  if (count >= thresholds[2]) return 3;
  if (count >= thresholds[1]) return 2;
  if (count >= thresholds[0]) return 1;
  return 0;
}

function progressForLeveled(
  count: number,
  currentTier: WordmarkTier,
  thresholds: readonly [number, number, number],
  unit?: string,
): WordmarkProgress | undefined {
  if (currentTier === 3) return undefined;
  const target = thresholds[currentTier];
  const clamped = Math.min(count, target);
  const suffix = unit === "d" ? "d" : "";
  return { current: clamped, target, label: `${clamped}/${target}${suffix}` };
}

function progressForOneOff(
  count: number,
  unlocked: boolean,
  target: number,
): WordmarkProgress | undefined {
  if (unlocked) return undefined;
  const clamped = Math.min(count, target);
  return { current: clamped, target, label: `${clamped}/${target}` };
}

/**
 * Pure evaluator for all Wordmarks. Combines live onchain/DB facts with persisted unlocks
 * monotonically so earned Wordmarks and achieved tiers never downgrade.
 */
export function evaluateWordmarks(
  facts: WordmarkFacts,
  persisted: Readonly<Partial<Record<WordmarkId, PersistedWordmark>>> = {},
): WordmarkState[] {
  const friendsInvited = facts.friendsInvited ?? 0;
  const liveTiers: Record<WordmarkId, WordmarkTier> = {
    "opening-night": facts.openingNight ? 1 : 0,
    proofreader: facts.proofreader ? 1 : 0,
    "lexi-og": facts.lexiOg ? 1 : 0,
    spellbound: facts.hasClaimedWord || facts.wordsOwned > 0 ? 1 : 0,
    archivist: tierForCount(facts.wordsOwned, [5, 15, 50]),
    lexicographer: tierForCount(facts.distinctStartLetters, LEXICOGRAPHER_THRESHOLDS),
    "grail-chaser": facts.hasGrailLetter ? 1 : 0,
    pangram: facts.distinctLettersHeld >= 26 ? 1 : 0,
    mythicmaxxer: facts.hasMythic ? 1 : 0,
    "full-spectrum": facts.raritiesOwned >= 5 ? 1 : 0,
    "collab-club": facts.hasCollabWord ? 1 : 0,
    "glow-up": facts.hasUppercaseLetter ? 1 : 0,
    gilder: facts.maxPrestige >= 1 ? 1 : 0,
    holograph: facts.maxPrestige >= 5 ? 1 : 0,
    clockwork: tierForCount(facts.bestWakeStreak, [7, 30, 100]),
    slabbed: facts.hasCasedWord ? 1 : 0,
    "jackpot-winner": facts.jackpotWins > 0 ? 1 : 0,
    "bounty-hunter": facts.bountyWins > 0 ? 1 : 0,
    "market-maker": facts.marketTrades > 0 ? 1 : 0,
    "word-nerd": facts.hasWordUniverseSibling ? 1 : 0,
    "town-crier": tierForCount(friendsInvited, TOWN_CRIER_THRESHOLDS),
  };

  return WORDMARKS.map((def) => {
    const saved = persisted[def.id];
    const maxTier = def.tiers ? 3 : 1;
    const rawTier = Math.max(liveTiers[def.id], saved?.tier ?? 0);
    const tier = Math.min(maxTier, rawTier) as WordmarkTier;
    const unlocked = tier > 0;

    let progress: WordmarkProgress | undefined;
    if (def.id === "archivist" && def.tiers) {
      progress = progressForLeveled(facts.wordsOwned, tier, def.tiers, def.progressUnit);
    } else if (def.id === "lexicographer" && def.tiers) {
      progress = progressForLeveled(facts.distinctStartLetters, tier, def.tiers, def.progressUnit);
    } else if (def.id === "clockwork" && def.tiers) {
      progress = progressForLeveled(facts.bestWakeStreak, tier, def.tiers, def.progressUnit);
    } else if (def.id === "town-crier" && def.tiers) {
      progress = progressForLeveled(friendsInvited, tier, def.tiers, def.progressUnit);
    } else if (def.id === "pangram") {
      progress = progressForOneOff(facts.distinctLettersHeld, unlocked, 26);
    } else if (def.id === "full-spectrum") {
      progress = progressForOneOff(facts.raritiesOwned, unlocked, 5);
    }

    return {
      id: def.id,
      unlocked,
      tier,
      ...(progress ? { progress } : {}),
      ...(saved?.unlockedAt ? { unlockedAt: saved.unlockedAt } : {}),
    };
  });
}

const TIER_RANK: Record<Tier, number> = {
  Mythic: 5,
  Legendary: 4,
  Rare: 3,
  Uncommon: 2,
  Common: 1,
};

export interface TopWordCard {
  word: string;
  tier: Tier;
  upper: boolean[];
  staked: boolean;
  daysUnfed: number;
  prestigeLevel: number;
  scene: SceneId;
  cased: boolean;
  number?: number;
}

/**
 * Pick a player's top showcase words (default 2) for Profile & Leaderboard Player Peek:
 * Mythic > Legendary > Rare > Uncommon > Common, then Holographic/Gilded stage, then UPPERCASE count,
 * then lowest card number (earliest minted).
 */
export function selectTopWords(words: readonly TopWordCard[], limit = 2): TopWordCard[] {
  return [...words]
    .sort((a, b) => {
      const tr = (TIER_RANK[b.tier] ?? 0) - (TIER_RANK[a.tier] ?? 0);
      if (tr !== 0) return tr;
      if (b.prestigeLevel !== a.prestigeLevel) return b.prestigeLevel - a.prestigeLevel;
      const bUp = b.upper.filter(Boolean).length;
      const aUp = a.upper.filter(Boolean).length;
      if (bUp !== aUp) return bUp - aUp;
      const aNum = a.number ?? Number.MAX_SAFE_INTEGER;
      const bNum = b.number ?? Number.MAX_SAFE_INTEGER;
      if (aNum !== bNum) return aNum - bNum;
      return a.word.localeCompare(b.word);
    })
    .slice(0, limit);
}

/**
 * Pure Clockwork wake-streak calculator from distinct onchain UTC wake days (`Math.floor(at / 86400)`).
 * Both `days` and `todayDay` use the chain's own UTC day clock so server/chain skew can never split
 * or double-credit a day. `current` stays active through `todayDay - 1` and drops to 0 after a missed day.
 */
export function computeWakeStreak(
  days: Iterable<number>,
  todayDay: number,
): { current: number; best: number } {
  const unique = [...new Set([...days].filter((d) => Number.isInteger(d) && d > 0))].sort((a, b) => a - b);
  if (unique.length === 0) return { current: 0, best: 0 };
  let best = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i++) {
    if (unique[i] === unique[i - 1] + 1) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }
  const lastDay = unique[unique.length - 1];
  const current = lastDay >= todayDay - 1 ? run : 0;
  return { current, best };
}

export interface PublicSocialLinks {
  x?: string;
  farcaster?: string;
  telegram?: string;
}

export type ShowcaseSlots = [string | null, string | null, string | null];

export const SHOWCASE_SLOT_COUNT = 3;

const SHOWCASE_WORD_RE = /^[A-Za-z]{5}$/;

/**
 * Normalize a 3-slot player Showcase array: uppercase 5-letter strings or `null`, deduplicated
 * while preserving the first occurrence's slot position. Returns `null` if the input is invalid.
 */
export function normalizeShowcaseSlots(raw: unknown): ShowcaseSlots | null {
  if (!Array.isArray(raw) || raw.length > SHOWCASE_SLOT_COUNT) return null;
  const seen = new Set<string>();
  const out: ShowcaseSlots = [null, null, null];
  for (let i = 0; i < SHOWCASE_SLOT_COUNT; i++) {
    const entry = i < raw.length ? raw[i] : null;
    if (entry === null || entry === undefined || entry === "") {
      out[i] = null;
      continue;
    }
    if (typeof entry !== "string" || !SHOWCASE_WORD_RE.test(entry.trim())) return null;
    const upper = entry.trim().toUpperCase();
    if (seen.has(upper)) {
      out[i] = null;
    } else {
      seen.add(upper);
      out[i] = upper;
    }
  }
  return out;
}

export const SHARE_CARD_LAYOUTS = ["showcase", "hero", "ledger", "folio"] as const;
export type ShareCardLayout = (typeof SHARE_CARD_LAYOUTS)[number];

export const SHARE_CARD_FINISHES = ["daylight", "night", "rarity"] as const;
export type ShareCardFinish = (typeof SHARE_CARD_FINISHES)[number];

export const SHARE_CARD_RATIOS = ["1.91:1", "3:2", "1:1"] as const;
export type ShareCardRatio = (typeof SHARE_CARD_RATIOS)[number];

export const MAX_FEATURED_WORDMARKS = 8;

export interface ShareCardConfig {
  layout: ShareCardLayout;
  finish: ShareCardFinish;
  ratio: ShareCardRatio;
  /** Up to 8 unlocked Wordmarks featured on the card; empty means auto-pick top unlocked. */
  featuredWordmarks: WordmarkId[];
  showLedger: boolean;
  showRarity: boolean;
  showAz: boolean;
  showPin: boolean;
  showWm: boolean;
  showUrl: boolean;
}

export const DEFAULT_SHARE_CARD_CONFIG: ShareCardConfig = {
  layout: "showcase",
  finish: "daylight",
  ratio: "1.91:1",
  featuredWordmarks: [],
  showLedger: true,
  showRarity: true,
  showAz: false,
  showPin: true,
  showWm: true,
  showUrl: true,
};

export function isShareCardLayout(v: unknown): v is ShareCardLayout {
  return typeof v === "string" && (SHARE_CARD_LAYOUTS as readonly string[]).includes(v);
}

export function isShareCardFinish(v: unknown): v is ShareCardFinish {
  return typeof v === "string" && (SHARE_CARD_FINISHES as readonly string[]).includes(v);
}

export function isShareCardRatio(v: unknown): v is ShareCardRatio {
  return typeof v === "string" && (SHARE_CARD_RATIOS as readonly string[]).includes(v);
}

/** Validate & normalize a ShareCardConfig payload sent to PATCH /api/profile/wordmarks. */
export function normalizeShareCardConfig(raw: unknown): ShareCardConfig | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const layout = r.layout === undefined ? DEFAULT_SHARE_CARD_CONFIG.layout : isShareCardLayout(r.layout) ? r.layout : null;
  const finish = r.finish === undefined ? DEFAULT_SHARE_CARD_CONFIG.finish : isShareCardFinish(r.finish) ? r.finish : null;
  const ratio = r.ratio === undefined ? DEFAULT_SHARE_CARD_CONFIG.ratio : isShareCardRatio(r.ratio) ? r.ratio : null;
  if (!layout || !finish || !ratio) return null;

  let featuredWordmarks: WordmarkId[] = [];
  if (r.featuredWordmarks !== undefined) {
    if (!Array.isArray(r.featuredWordmarks)) return null;
    const seen = new Set<WordmarkId>();
    for (const item of r.featuredWordmarks) {
      if (!isWordmarkId(item)) return null;
      if (!seen.has(item)) {
        seen.add(item);
        featuredWordmarks.push(item);
        if (featuredWordmarks.length >= MAX_FEATURED_WORDMARKS) break;
      }
    }
  }

  const bool = (key: keyof ShareCardConfig, fallback: boolean): boolean | null => {
    const v = r[key];
    if (v === undefined) return fallback;
    return typeof v === "boolean" ? v : null;
  };
  const showLedger = bool("showLedger", DEFAULT_SHARE_CARD_CONFIG.showLedger);
  const showRarity = bool("showRarity", DEFAULT_SHARE_CARD_CONFIG.showRarity);
  const showAz = bool("showAz", DEFAULT_SHARE_CARD_CONFIG.showAz);
  const showPin = bool("showPin", DEFAULT_SHARE_CARD_CONFIG.showPin);
  const showWm = bool("showWm", DEFAULT_SHARE_CARD_CONFIG.showWm);
  const showUrl = bool("showUrl", DEFAULT_SHARE_CARD_CONFIG.showUrl);
  if (
    showLedger === null ||
    showRarity === null ||
    showAz === null ||
    showPin === null ||
    showWm === null ||
    showUrl === null
  ) {
    return null;
  }

  return {
    layout,
    finish,
    ratio,
    featuredWordmarks,
    showLedger,
    showRarity,
    showAz,
    showPin,
    showWm,
    showUrl,
  };
}

/** Parse a stored JSON ShareCardConfig safely, falling back to DEFAULT_SHARE_CARD_CONFIG. */
export function parseShareCardConfig(raw: string | null | undefined): ShareCardConfig {
  if (!raw) return { ...DEFAULT_SHARE_CARD_CONFIG, featuredWordmarks: [] };
  try {
    const parsed = normalizeShareCardConfig(JSON.parse(raw));
    return parsed ?? { ...DEFAULT_SHARE_CARD_CONFIG, featuredWordmarks: [] };
  } catch {
    return { ...DEFAULT_SHARE_CARD_CONFIG, featuredWordmarks: [] };
  }
}

export interface PlayerCardPrefsView {
  pinnedWordmark: WordmarkId | null;
  showX: boolean;
  showFarcaster: boolean;
  showTelegram: boolean;
  showcaseWords?: ShowcaseSlots;
  shareCard?: ShareCardConfig;
}

export interface RarityMix {
  Common: number;
  Uncommon: number;
  Rare: number;
  Legendary: number;
  Mythic: number;
}

/** 26-entry alphabet coverage (0 = A .. 25 = Z): 0 = not held, 1 = lowercase held, 2 = UPPERCASE held. */
export type AlphabetCoverage = (0 | 1 | 2)[];

export interface OwnedWordSummary {
  word: string;
  tier: Tier;
  prestigeLevel: number;
  cased: boolean;
  number?: number;
}

export interface PlayerCollectorStats {
  words: number;
  dictionaryPct: number;
  /** Total living claimed words across all players on this network. */
  claimedTotal: number;
  /** Share (%) of all currently claimed words held by this collector. */
  claimedSharePct: number;
  rank: number | null;
  /** Total players holding at least 1 word on the Leaderboard. */
  totalPlayers: number;
  awake: number;
  staked: number;
  wins: number;
  jackpotWins: number;
  bountyWins: number;
  streak: number;
  bestStreak: number;
  /** Share (%) of the live daily $WORD pool from awake staked words. */
  dailySharePct: number;
  /** Earliest card serial number (#1..#4382) currently owned, or null if none. */
  earliestCardNumber: number | null;
  /** Distinct 5-letter words spelled by this account on Base all-time. */
  spelledAllTime: number;
  /** Owned words ascended to Gilded 1–4 or Holographic 5. */
  ascendedWords: number;
  /** Owned words currently authenticated in a Collector’s Case. */
  casedWords: number;
  /** Completed Market trades (buys + sells). */
  trades: number;
  rarityMix: RarityMix;
}

export interface PlayerCollectorResponse {
  ok: true;
  live: boolean;
  account: string;
  face?: { username: string; pfpUrl: string | null; source?: "x" | "farcaster" };
  pinnedWordmark: PinnedWordmarkSummary | null;
  socials: PublicSocialLinks;
  memberSince?: string;
  stats: PlayerCollectorStats;
  /** 26-letter coverage across currently held loose letters + owned words (0 = none, 1 = lower, 2 = UPPER). */
  alphabet: AlphabetCoverage;
  /** 3-slot player-curated Showcase (`[slot0, slot1, slot2]`, `null` for blank slots). */
  showcaseSlots: (TopWordCard | null)[];
  /** True when the player has explicitly chosen at least one Showcase word. */
  hasCustomShowcase: boolean;
  /** Up to 3 top words (by rarity, ascension, uppercase, card #) used as auto-fill & public fallback. */
  topWords: TopWordCard[];
  /** Compact picker list of all currently owned words, ranked nicest-first. */
  ownedCatalog?: OwnedWordSummary[];
  /** Saved Share Card Studio preferences (layout, finish, ratio, featured Wordmarks, modules). */
  shareCard?: ShareCardConfig;
  wordmarks: WordmarkState[];
}
