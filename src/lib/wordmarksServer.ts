/**
 * Server-side Collector & Wordmarks evaluator.
 *
 * Combines the shared 60s `worldNow()` snapshot with Postgres campaign/market/bounty/profile tables
 * and optional LHAW/Griddle Wordmark contract checks. Ratchets any newly unlocked Wordmarks or
 * higher tiers into `player_wordmarks` cleanly in the background.
 */
import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import { parseAbi } from "viem";
import { getDb } from "@/lib/db/client";
import {
  betaCampaignProgress,
  campaignCastProofs,
  freeClaims,
  marketSales,
  packGrants,
  profiles,
  rewardLeaves,
  telegramLinks,
  walletLinks,
  walletSightings,
  wordPicks,
} from "@/lib/db/schema";
import { isMissingTable } from "@/lib/db/profiles";
import { accountOf, MAX_ACCOUNT_WALLETS } from "@/lib/db/walletLinks";
import {
  getPlayerCardPrefs,
  getPlayerWordmarks,
  ratchetWakeStreak,
  SHARE_CARD_PICK_KIND,
  upsertWordmarkUnlocks,
} from "@/lib/db/wordmarks";
import { listReferredAccounts } from "@/lib/db/referrals";
import { NETWORK } from "@/lib/onchain/network";
import { addressOf, isSuiteDeployed } from "@/lib/onchain/addresses";
import { merkleEpochsAbi } from "@/lib/onchain/abis";
import { getPublicClient } from "@/lib/onchain/reads";
import { worldNow, worldSoon } from "@/lib/worldSnapshot";
import { collabNow } from "@/lib/sets/server";
import { NO_COLLAB, tierFn } from "@/lib/rarity";
import { mergePublicFaces } from "@/lib/profile/rules";
import { profilesEnabled } from "@/lib/profile/session";
import { farcasterByAddresses } from "@/lib/neynar";
import { isSceneId, type SceneId } from "@/lib/scenes";
import {
  computeWakeStreak,
  DEFAULT_SHARE_CARD_CONFIG,
  evaluateWordmarks,
  GRAIL_LETTER_INDICES,
  LAUNCH_WEEK_END_MS,
  MAINNET_LAUNCH_MS,
  parseShareCardConfig,
  selectTopWords,
  SHOWCASE_SLOT_COUNT,
  WORDMARK_DICTIONARY_SIZE,
  type AlphabetCoverage,
  type OwnedWordSummary,
  type PlayerCollectorResponse,
  type PublicSocialLinks,
  type RarityMix,
  type ShareCardConfig,
  type TopWordCard,
  type WordmarkFacts,
  type WordmarkId,
} from "@/lib/wordmarks";

const BASE_SEPOLIA_CHAIN_ID = 84532;
const ERC721_BALANCE_ABI = parseAbi(["function balanceOf(address owner) view returns (uint256)"]);
const ERC1155_BALANCE_ABI = parseAbi([
  "function balanceOfBatch(address[] accounts, uint256[] ids) view returns (uint256[])",
]);

const SIBLING_MISS_TTL_MS = 5 * 60 * 1000;
const siblingNegativeCache = new Map<string, number>();

function isNegativeCached(key: string): boolean {
  const exp = siblingNegativeCache.get(key);
  if (!exp) return false;
  if (Date.now() < exp) return true;
  siblingNegativeCache.delete(key);
  return false;
}

function setNegativeCache(key: string): void {
  if (siblingNegativeCache.size > 500) siblingNegativeCache.clear();
  siblingNegativeCache.set(key, Date.now() + SIBLING_MISS_TTL_MS);
}

async function fetchJsonWithTimeout(url: string, ms = 1_500): Promise<unknown | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, {
      headers: { accept: "application/json" },
      signal: ctl.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function hasLhawWordmark(fid: number): Promise<boolean> {
  const key = `lhaw:${fid}`;
  if (isNegativeCached(key)) return false;
  const data = (await fetchJsonWithTimeout(
    `https://letshaveaword.fun/api/user/wordmarks?fid=${encodeURIComponent(String(fid))}`,
  )) as { wordmarks?: Array<{ earned?: boolean }> } | null;
  if (!data || !Array.isArray(data.wordmarks)) return false;
  const earned = data.wordmarks.some((w) => w && w.earned === true);
  if (!earned) setNegativeCache(key);
  return earned;
}

async function hasGriddleWordmark(wallet: string): Promise<boolean> {
  const addr = wallet.toLowerCase();
  const key = `griddle:${addr}`;
  if (isNegativeCached(key)) return false;
  const data = (await fetchJsonWithTimeout(
    `https://www.griddle.fun/api/wordmarks/${encodeURIComponent(addr)}`,
  )) as { entries?: Array<{ earned?: boolean }> } | null;
  if (!data || !Array.isArray(data.entries)) return false;
  const earned = data.entries.some((e) => Boolean(e) && e.earned !== false);
  if (!earned) setNegativeCache(key);
  return earned;
}

/**
 * Cross-game $WORD Nerd detection:
 * Unlocks when the player holds ANY Wordmark in Let's Have A Word (via Farcaster FID)
 * OR ANY Wordmark in Griddle (via linked wallet), plus optional onchain contract fallback.
 * Positive unlocks ratchet permanently into `player_wordmarks`; negative checks cache 5m in memory.
 */
async function checkWordUniverseSibling(
  wallets: readonly string[],
  fids: readonly number[],
): Promise<boolean> {
  if (wallets.length === 0 && fids.length === 0) return false;

  const uniqueFids = [...new Set(fids.filter((f) => Number.isInteger(f) && f > 0))].slice(0, 4);
  const uniqueWallets = [...new Set(wallets.map((w) => w.toLowerCase()).filter((w) => /^0x[0-9a-f]{40}$/.test(w)))].slice(0, 6);

  const checks: Promise<boolean>[] = [
    ...uniqueFids.map((fid) => hasLhawWordmark(fid)),
    ...uniqueWallets.map((w) => hasGriddleWordmark(w)),
  ];

  // Optional contract override fallback when explicit env addresses are configured
  const lhawAddr = process.env.LHAW_WORDMARKS_ADDRESS?.trim();
  const griddleAddr = process.env.GRIDDLE_WORDMARKS_ADDRESS?.trim();
  const addrs = [lhawAddr, griddleAddr].filter((a): a is `0x${string}` => Boolean(a && /^0x[0-9a-f]{40}$/i.test(a)));
  if (addrs.length > 0 && uniqueWallets.length > 0) {
    checks.push(
      (async () => {
        try {
          const client = getPublicClient();
          for (const contract of addrs) {
            for (const wallet of uniqueWallets) {
              try {
                const bal = (await client.readContract({
                  address: contract,
                  abi: ERC721_BALANCE_ABI,
                  functionName: "balanceOf",
                  args: [wallet as `0x${string}`],
                })) as bigint;
                if (bal > 0n) return true;
              } catch {
                try {
                  const ids = Array.from({ length: 20 }, (_, i) => BigInt(i + 1));
                  const holders = ids.map(() => wallet as `0x${string}`);
                  const bals = (await client.readContract({
                    address: contract,
                    abi: ERC1155_BALANCE_ABI,
                    functionName: "balanceOfBatch",
                    args: [holders, ids],
                  })) as readonly bigint[];
                  if (bals.some((b) => b > 0n)) return true;
                } catch {
                  // Ignore non-matching ABI or RPC timeout
                }
              }
            }
          }
          return false;
        } catch {
          return false;
        }
      })(),
    );
  }

  if (checks.length === 0) return false;
  try {
    const results = await Promise.race([
      Promise.all(checks.map((p) => p.catch(() => false))),
      new Promise<boolean[]>((resolve) => setTimeout(() => resolve([]), 1_700)),
    ]);
    return results.some(Boolean);
  } catch {
    return false;
  }
}

async function safeDb<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (isMissingTable(err)) return fallback;
    return fallback;
  }
}

type EpochTuple = readonly [`0x${string}`, bigint, bigint, bigint, boolean, bigint];

/**
 * Opened bounty epoch roots are immutable onchain once `open === true`. Caching them avoids
 * repeating RPC reads on every Collector card load.
 */
const openedBountyRootCache = new Map<string, string>();

/**
 * Count distinct weekly bounty epochs where this account has a leaf matching the epoch's opened
 * onchain root. Deduplicates multiple winning words in the same week and ignores rebuilt/unopened
 * trees stored alongside the opened tree in `reward_leaves`.
 *
 * Uses `allowFailure: false` for uncached epochs so an RPC failure surfaces as 503 instead of
 * returning a false `bountyWins: 0` that hides real prizes in the client cache.
 */
async function countLiveBountyEpochs(
  rows: readonly { epochId: string; root: string }[],
): Promise<number> {
  if (rows.length === 0) return 0;
  const rootsByEpoch = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!/^\d+$/.test(r.epochId)) continue;
    let set = rootsByEpoch.get(r.epochId);
    if (!set) {
      set = new Set();
      rootsByEpoch.set(r.epochId, set);
    }
    set.add(r.root.toLowerCase());
  }
  if (rootsByEpoch.size === 0) return 0;

  const epochIds = [...rootsByEpoch.keys()];
  const uncachedIds = epochIds.filter((id) => !openedBountyRootCache.has(`${NETWORK.id}:${id}`));

  if (uncachedIds.length > 0) {
    const bountyAddr = addressOf("bounty");
    const states = (await getPublicClient().multicall({
      allowFailure: false,
      contracts: uncachedIds.map((id) => ({
        address: bountyAddr,
        abi: merkleEpochsAbi,
        functionName: "epochs" as const,
        args: [BigInt(id)],
      })),
    })) as unknown as EpochTuple[];
    for (let i = 0; i < uncachedIds.length; i++) {
      const tuple = states[i];
      const onchainRoot = String(tuple[0] ?? "").toLowerCase();
      const isOpen = Boolean(tuple[4]);
      if (isOpen && onchainRoot) {
        openedBountyRootCache.set(`${NETWORK.id}:${uncachedIds[i]}`, onchainRoot);
      }
    }
  }

  let wins = 0;
  for (const id of epochIds) {
    const openedRoot = openedBountyRootCache.get(`${NETWORK.id}:${id}`);
    if (openedRoot && rootsByEpoch.get(id)?.has(openedRoot)) {
      wins += 1;
    }
  }
  return wins;
}

export interface LoadCollectorOptions {
  /** Skip in-flight request coalescing (used on explicit post-mutation refreshes). */
  bypassCoalescing?: boolean;
}

const inflightCollector = new Map<string, Promise<PlayerCollectorResponse>>();
const inflightSlug = new Map<string, Promise<string | null>>();

/**
 * Drop all in-flight coalesced Collector and slug lookups right after a player mutates their
 * preferences or wallet links so no primary or secondary wallet lookup can join pre-mutation data.
 */
export function invalidateCollectorCache(): void {
  inflightCollector.clear();
  inflightSlug.clear();
}

export async function loadPlayerCollector(
  rawAddress: string,
  opts: LoadCollectorOptions = {},
): Promise<PlayerCollectorResponse> {
  const lower = rawAddress.toLowerCase();
  if (opts.bypassCoalescing) {
    return loadPlayerCollectorUncached(lower);
  }
  const existing = inflightCollector.get(lower);
  if (existing) return existing;

  const promise = loadPlayerCollectorUncached(lower).finally(() => {
    if (inflightCollector.get(lower) === promise) {
      inflightCollector.delete(lower);
    }
  });
  inflightCollector.set(lower, promise);
  return promise;
}

async function loadPlayerCollectorUncached(
  lower: string,
): Promise<PlayerCollectorResponse> {
  const db = getDb();
  // Resolve canonical account AND all linked wallets in ONE single Postgres round trip so we know
  // whether wallet-link lookup succeeded; if it fails, never persist unlocks/streaks under a secondary wallet.
  let canonical = lower;
  let linkLookupOk = false;
  const walletSet = new Set<string>([lower]);
  if (db) {
    try {
      const rows = await db
        .select({ address: walletLinks.address, account: walletLinks.account })
        .from(walletLinks)
        .where(
          eq(
            walletLinks.account,
            sql`COALESCE((SELECT ${walletLinks.account} FROM ${walletLinks} WHERE ${walletLinks.address} = ${lower} LIMIT 1), ${lower})`,
          ),
        )
        .orderBy(walletLinks.linkedAt)
        .limit(MAX_ACCOUNT_WALLETS - 1);
      if (rows.length > 0) {
        canonical = rows[0]!.account.toLowerCase();
        walletSet.add(canonical);
        for (const r of rows) walletSet.add(r.address.toLowerCase());
      }
      linkLookupOk = true;
    } catch (err) {
      if (isMissingTable(err)) linkLookupOk = true;
    }
  }
  walletSet.add(canonical);
  const allWallets = [...walletSet];

  if (!isSuiteDeployed()) {
    return {
      ok: true,
      live: false,
      account: canonical,
      pinnedWordmark: null,
      socials: {},
      stats: {
        words: 0,
        dictionaryPct: 0,
        claimedTotal: 0,
        claimedSharePct: 0,
        rank: null,
        totalPlayers: 0,
        awake: 0,
        staked: 0,
        wins: 0,
        jackpotWins: 0,
        bountyWins: 0,
        streak: 0,
        bestStreak: 0,
        dailySharePct: 0,
        earliestCardNumber: null,
        spelledAllTime: 0,
        ascendedWords: 0,
        casedWords: 0,
        trades: 0,
        rarityMix: { Common: 0, Uncommon: 0, Rare: 0, Legendary: 0, Mythic: 0 },
      },
      alphabet: Array.from({ length: 26 }, () => 0 as const),
      showcaseSlots: [null, null, null],
      hasCustomShowcase: false,
      topWords: [],
      ownedCatalog: [],
      wordmarks: [],
    };
  }

  // Wave 1: world snapshot, collab sets, persisted unlocks/prefs, ONE combined Neynar lookup
  // (profiles + FIDs together), referred friends, and all player Postgres reads in parallel.
  const [world, collab, persisted, prefs, fcData, referredAccounts, dbFacts] = await Promise.all([
    worldNow(),
    collabNow().catch(() => null),
    getPlayerWordmarks(NETWORK.id, canonical),
    getPlayerCardPrefs(canonical),
    farcasterByAddresses(allWallets).catch(() => ({
      profiles: {} as Record<string, { username: string; pfpUrl: string | null }>,
      fids: new Map<string, number[]>(),
      answered: false,
      answeredAddresses: new Set<string>(),
    })),
    safeDb(() => listReferredAccounts(allWallets), [] as string[]),
    safeDb(async () => {
      if (!db) {
        return {
          profileRow: null,
          telegramRow: null,
          sightings: [] as { firstSeenAt: Date; fid: number | null }[],
          betaRows: [] as { account: string }[],
          bountyRows: [] as { epochId: string; root: string }[],
          marketRows: [] as { word: string | null; tier: string | null; soldAt: Date }[],
          freeClaimRows: [] as { claimedAt: Date }[],
          picks: [] as { word: string; kind: string; value: string; updatedAt: Date }[],
        };
      }
      const [profileRows, tgRows, sightingRows, betaRows, bountyRows, marketRows, freeClaimRows, pickRows] = await Promise.all([
        db.select().from(profiles).where(eq(profiles.address, canonical)).limit(1).catch(() => []),
        db.select().from(telegramLinks).where(eq(telegramLinks.account, canonical)).limit(1).catch(() => []),
        db
          .select({ firstSeenAt: walletSightings.firstSeenAt, fid: walletSightings.fid })
          .from(walletSightings)
          .where(inArray(walletSightings.address, allWallets))
          .catch(() => []),
        db
          .select({ account: betaCampaignProgress.account })
          .from(betaCampaignProgress)
          .where(and(eq(betaCampaignProgress.chainId, BASE_SEPOLIA_CHAIN_ID), inArray(betaCampaignProgress.account, allWallets)))
          .limit(1)
          .catch(() => []),
        db
          .selectDistinct({ epochId: rewardLeaves.epochId, root: rewardLeaves.root })
          .from(rewardLeaves)
          .where(
            and(
              eq(rewardLeaves.chainId, NETWORK.id),
              eq(rewardLeaves.stream, "bounty"),
              inArray(rewardLeaves.account, allWallets),
            ),
          )
          .catch(() => []),
        db
          .select({ word: marketSales.word, tier: marketSales.tier, soldAt: marketSales.soldAt })
          .from(marketSales)
          .where(
            and(
              eq(marketSales.chainId, NETWORK.id),
              or(inArray(marketSales.buyer, allWallets), inArray(marketSales.seller, allWallets)),
            ),
          )
          .limit(200)
          .catch(() => []),
        db
          .select({ claimedAt: freeClaims.claimedAt })
          .from(freeClaims)
          .where(and(eq(freeClaims.chainId, NETWORK.id), inArray(freeClaims.account, allWallets)))
          .limit(50)
          .catch(() => []),
        db
          .select({ word: wordPicks.word, kind: wordPicks.kind, value: wordPicks.value, updatedAt: wordPicks.updatedAt })
          .from(wordPicks)
          .where(inArray(wordPicks.profile, allWallets))
          .orderBy(asc(wordPicks.updatedAt))
          .catch(() => []),
      ]);
      return {
        profileRow: profileRows[0] ?? null,
        telegramRow: tgRows[0] ?? null,
        sightings: sightingRows,
        betaRows,
        bountyRows,
        marketRows,
        freeClaimRows,
        picks: pickRows,
      };
    }, {
      profileRow: null,
      telegramRow: null,
      sightings: [],
      betaRows: [],
      bountyRows: [] as { epochId: string; root: string }[],
      marketRows: [],
      freeClaimRows: [],
      picks: [],
    }),
  ]);

  const fcMap = fcData.profiles;
  const fcFace = fcMap[canonical];
  const mergedFaces = mergePublicFaces(
    fcFace ? { [canonical]: fcFace } : {},
    dbFacts.profileRow && profilesEnabled()
      ? [
          {
            address: canonical,
            xUsername: dbFacts.profileRow.xUsername,
            xPfpUrl: dbFacts.profileRow.xPfpUrl,
            nameSource: dbFacts.profileRow.nameSource,
          },
        ]
      : [],
  );

  // Check Opening Night pre-launch splash via sighting FIDs (independent of $WORD Nerd state),
  // and reuse the Wave 1 Neynar FIDs directly for $WORD Nerd LHAW checks (zero extra Neynar call).
  const openingNightFids = new Set<number>();
  for (const s of dbFacts.sightings) if (s.fid) openingNightFids.add(s.fid);
  const openingNightFidList = [...openingNightFids];

  const siblingFids = new Set<number>(openingNightFids);
  if (!persisted["word-nerd"]) {
    for (const list of fcData.fids.values()) {
      for (const fid of list) siblingFids.add(fid);
    }
  }
  const siblingFidList = [...siblingFids];

  const [openingNightViaCampaign, siblingWordmark, bountyWins] = await Promise.all([
    openingNightFidList.length > 0 && db
      ? safeDb(async () => {
          const [proofs, grants] = await Promise.all([
            db
              .select({ fid: campaignCastProofs.fid })
              .from(campaignCastProofs)
              .where(inArray(campaignCastProofs.fid, openingNightFidList))
              .limit(1),
            db
              .select({ id: packGrants.id })
              .from(packGrants)
              .where(and(inArray(packGrants.fid, openingNightFidList), eq(packGrants.kind, "prelaunch_5pack")))
              .limit(1),
          ]);
          return proofs.length > 0 || grants.length > 0;
        }, false)
      : Promise.resolve(false),
    persisted["word-nerd"] ? Promise.resolve(true) : checkWordUniverseSibling(allWallets, siblingFidList),
    countLiveBountyEpochs(dbFacts.bountyRows),
  ]);

  const collabWords = collab?.words ?? NO_COLLAB;
  const tierOf = tierFn(collabWords);

  // Gather this account's live words first so stale case rows on sold/dissolved words are ignored.
  const ownedWords = world.allWords.filter((w) => walletSet.has(w.owner.toLowerCase()));
  const ownedWordSet = new Set(ownedWords.map((w) => w.word.toUpperCase()));

  // Picks are ordered by `updatedAt ASC`, so the newest pick for each `(word, kind)` wins even
  // when both an older wallet-keyed row and a newer account-keyed row match after wallet linking.
  const sceneByWord = new Map<string, SceneId>();
  const casedWords = new Set<string>();
  const showcaseWordNames: (string | null)[] = Array.from({ length: SHOWCASE_SLOT_COUNT }, () => null);
  let shareCard: ShareCardConfig = { ...DEFAULT_SHARE_CARD_CONFIG, featuredWordmarks: [] };
  for (const pick of dbFacts.picks) {
    if (pick.kind === SHARE_CARD_PICK_KIND) {
      shareCard = parseShareCardConfig(pick.value);
      continue;
    }
    const w = pick.word.toUpperCase();
    if (pick.kind === "scene" && isSceneId(pick.value)) sceneByWord.set(w, pick.value);
    if (pick.kind === "case" && ownedWordSet.has(w)) {
      if (pick.value) casedWords.add(w);
      else casedWords.delete(w);
    }
    if (pick.kind === "showcase" && ownedWordSet.has(w)) {
      const slot = Number(pick.value);
      if (Number.isInteger(slot) && slot >= 0 && slot < SHOWCASE_SLOT_COUNT) {
        const prevSlot = showcaseWordNames.indexOf(w);
        if (prevSlot !== -1) showcaseWordNames[prevSlot] = null;
        showcaseWordNames[slot] = w;
      }
    }
  }
  const raritiesSet = new Set<string>();
  const rarityMix: RarityMix = { Common: 0, Uncommon: 0, Rare: 0, Legendary: 0, Mythic: 0 };
  const alphabet: AlphabetCoverage = Array.from({ length: 26 }, () => 0);
  let maxPrestige = 0;
  let ascendedWords = 0;
  let hasMythic = false;
  let hasCollabWord = false;
  let hasUppercase = false;
  let stakedCount = 0;
  let awakeCount = 0;
  let myWeight = 0;
  let earliestCardNumber: number | null = null;

  const distinctLetters = new Set<number>();
  const distinctStartLetters = new Set<number>();
  const cardCandidates: TopWordCard[] = [];
  const cardByWord = new Map<string, TopWordCard>();

  for (const w of ownedWords) {
    const tier = tierOf(w.word);
    raritiesSet.add(tier);
    rarityMix[tier] += 1;
    if (tier === "Mythic") hasMythic = true;
    if (collabWords.has(w.word)) hasCollabWord = true;
    const prestige = w.prestigeLevel ?? 0;
    if (prestige > maxPrestige) maxPrestige = prestige;
    if (prestige > 0) ascendedWords += 1;
    if (w.raised > 0) hasUppercase = true;
    if (w.staked) {
      stakedCount += 1;
      if ((w.daysUnfed ?? 0) < 3) awakeCount += 1;
    }
    myWeight += world.weights[w.word] ?? 0;
    if (typeof w.number === "number" && w.number > 0) {
      earliestCardNumber = earliestCardNumber === null ? w.number : Math.min(earliestCardNumber, w.number);
    }
    const upper =
      w.upper && w.upper.length === 5
        ? w.upper
        : Array.from({ length: 5 }, (_, i) => i < w.raised);
    const startIdx = w.word.toUpperCase().charCodeAt(0) - 65;
    if (startIdx >= 0 && startIdx < 26) distinctStartLetters.add(startIdx);
    for (let i = 0; i < w.word.length; i++) {
      const idx = w.word.charCodeAt(i) - 65;
      if (idx >= 0 && idx < 26) {
        distinctLetters.add(idx);
        if (upper[i]) alphabet[idx] = 2;
        else if (alphabet[idx] < 1) alphabet[idx] = 1;
      }
    }
    const card: TopWordCard = {
      word: w.word,
      tier,
      upper,
      staked: w.staked,
      daysUnfed: w.daysUnfed ?? 0,
      prestigeLevel: prestige,
      scene: sceneByWord.get(w.word) ?? "stock",
      cased: casedWords.has(w.word),
      number: w.number,
    };
    cardCandidates.push(card);
    cardByWord.set(w.word.toUpperCase(), card);
  }

  let hasHistoricalGrail = false;
  let hasClaimedWordEver = ownedWords.length > 0;
  let launchWeekOnchainAction = false;
  const spelledEverSet = new Set<string>();

  for (const w of allWallets) {
    const lt = world.letters[w];
    if (lt) {
      if (lt.upper > 0) hasUppercase = true;
    }
    for (const idx of world.letterIds[w] ?? []) {
      distinctLetters.add(idx);
      if (idx >= 0 && idx < 26 && alphabet[idx] < 1) alphabet[idx] = 1;
    }
    for (const idx of world.letterUpperIds[w] ?? []) {
      distinctLetters.add(idx);
      if (idx >= 0 && idx < 26) alphabet[idx] = 2;
    }
    const hist = world.letterEver[w];
    if (hist) {
      if (hist.upper) hasUppercase = true;
      if (hist.grail) hasHistoricalGrail = true;
    }
    const everWords = world.claimedEver[w] ?? [];
    if (everWords.length > 0) {
      hasClaimedWordEver = true;
      for (const word of everWords) {
        spelledEverSet.add(word.toUpperCase());
        const t = tierOf(word);
        if (t === "Mythic") hasMythic = true;
        if (collabWords.has(word)) hasCollabWord = true;
      }
    }
    if (world.launchWeekWallets[w]) {
      launchWeekOnchainAction = true;
    }
  }

  for (const sale of dbFacts.marketRows) {
    if (sale.tier === "Mythic") hasMythic = true;
    if (sale.word && collabWords.has(sale.word.toUpperCase())) hasCollabWord = true;
    const ms = sale.soldAt.getTime();
    if (NETWORK.id === 8453 && ms >= MAINNET_LAUNCH_MS && ms <= LAUNCH_WEEK_END_MS) {
      launchWeekOnchainAction = true;
    }
  }

  for (const fc of dbFacts.freeClaimRows) {
    const ms = fc.claimedAt.getTime();
    if (NETWORK.id === 8453 && ms >= MAINNET_LAUNCH_MS && ms <= LAUNCH_WEEK_END_MS) {
      launchWeekOnchainAction = true;
    }
  }

  let hasGrailLetter = hasHistoricalGrail;
  if (!hasGrailLetter) {
    for (const idx of distinctLetters) {
      if (GRAIL_LETTER_INDICES.has(idx)) {
        hasGrailLetter = true;
        break;
      }
    }
  }

  let jackpotWins = 0;
  for (const w of allWallets) {
    jackpotWins += world.wins[w]?.count ?? 0;
  }

  const earliestSeenMs = dbFacts.sightings.reduce<number | null>(
    (min, s) => (min === null || s.firstSeenAt.getTime() < min ? s.firstSeenAt.getTime() : min),
    null,
  );
  const seenBeforeLaunch = earliestSeenMs !== null && earliestSeenMs < MAINNET_LAUNCH_MS;
  // Compute Clockwork wake streak from the atomic `world.fedSnapshot` (`{ days, chainNowSec }`)
  // so Fed days are always evaluated against their matching chain clock. When the Fed scan was
  // unavailable (e.g. cold instance RPC hiccup), fall back to persisted streak columns cleanly.
  const fallbackTodayDay = Math.floor(world.chainNowSec / 86_400);
  let bestWakeStreak = prefs.bestWakeStreak;
  let currentStreak =
    prefs.lastWakeDay !== null && prefs.lastWakeDay >= fallbackTodayDay - 1 ? prefs.wakeStreak : 0;

  if (world.fedSnapshot) {
    const fedDaySet = new Set<number>();
    for (const w of allWallets) {
      for (const d of world.fedSnapshot.days[w] ?? []) fedDaySet.add(d);
    }
    const todayChainDay = Math.floor(world.fedSnapshot.chainNowSec / 86_400);
    const computedStreak = computeWakeStreak(fedDaySet, todayChainDay);
    bestWakeStreak = Math.max(computedStreak.best, prefs.bestWakeStreak);
    currentStreak = computedStreak.current;
    const latestFedDay = fedDaySet.size > 0 ? Math.max(...fedDaySet) : null;

    if (
      linkLookupOk &&
      (computedStreak.best > prefs.bestWakeStreak ||
        computedStreak.current !== prefs.wakeStreak ||
        (latestFedDay !== null && latestFedDay > (prefs.lastWakeDay ?? -1)))
    ) {
      await safeDb(() => ratchetWakeStreak(canonical, currentStreak, bestWakeStreak, latestFedDay), undefined);
    }
  }

  // Anti-sybil Town Crier count: only count distinct referred canonical accounts (never own linked
  // wallets) that have taken at least one onchain action on Base (hold or held any letter or word).
  let friendsInvited = 0;
  if (referredAccounts.length > 0) {
    const activeCanonical = new Set<string>();
    for (const w of world.allWords) activeCanonical.add(world.accountOf(w.owner).toLowerCase());
    for (const [wallet, lt] of Object.entries(world.letters)) {
      if (lt && (lt.lower > 0 || lt.upper > 0)) activeCanonical.add(world.accountOf(wallet).toLowerCase());
    }
    for (const [wallet, hist] of Object.entries(world.letterEver)) {
      if (hist?.any) activeCanonical.add(world.accountOf(wallet).toLowerCase());
    }
    for (const [wallet, ever] of Object.entries(world.claimedEver)) {
      if (ever && ever.length > 0) activeCanonical.add(world.accountOf(wallet).toLowerCase());
    }
    const counted = new Set<string>();
    for (const acct of referredAccounts) {
      const resolved = world.accountOf(acct).toLowerCase();
      if (resolved !== canonical && activeCanonical.has(resolved)) {
        counted.add(resolved);
      }
    }
    friendsInvited = counted.size;
  }

  const facts: WordmarkFacts = {
    openingNight: openingNightViaCampaign,
    proofreader: dbFacts.betaRows.length > 0 || seenBeforeLaunch,
    lexiOg: launchWeekOnchainAction,
    wordsOwned: ownedWords.length,
    distinctStartLetters: distinctStartLetters.size,
    hasClaimedWord: hasClaimedWordEver,
    distinctLettersHeld: distinctLetters.size,
    hasGrailLetter,
    raritiesOwned: raritiesSet.size,
    hasMythic,
    hasCollabWord,
    hasUppercaseLetter: hasUppercase,
    maxPrestige,
    bestWakeStreak,
    hasCasedWord: casedWords.size > 0,
    jackpotWins,
    bountyWins,
    marketTrades: dbFacts.marketRows.length,
    hasWordUniverseSibling: siblingWordmark,
    friendsInvited,
  };

  const wordmarks = evaluateWordmarks(facts, persisted);

  // Ratchet any newly unlocked Wordmarks or higher tiers into Postgres before returning so
  // Leaderboard batch lookups and immediate pin calls always see the persisted tier.
  // Skip persisting when wallet-link resolution failed so secondary wallets never split progress.
  const toPersist: { id: WordmarkId; tier: 1 | 2 | 3 }[] = [];
  for (const wm of wordmarks) {
    if (!wm.unlocked || wm.tier === 0) continue;
    const prev = persisted[wm.id]?.tier ?? 0;
    if (wm.tier > prev) toPersist.push({ id: wm.id, tier: wm.tier as 1 | 2 | 3 });
  }
  if (toPersist.length > 0 && linkLookupOk) {
    await safeDb(() => upsertWordmarkUnlocks(NETWORK.id, canonical, toPersist), undefined);
  }

  // Leaderboard rank on the Words board
  const wordsBoard = world.allBoards.words ?? [];
  const rankIdx = wordsBoard.findIndex((r) => world.accountOf(r.address).toLowerCase() === canonical);
  const rank = rankIdx >= 0 ? rankIdx + 1 : null;

  // Resolve pinned Wordmark (must be unlocked)
  const pinnedState = prefs.pinnedWordmark
    ? wordmarks.find((w) => w.id === prefs.pinnedWordmark && w.unlocked && w.tier > 0)
    : undefined;
  const pinnedWordmark = pinnedState ? { id: pinnedState.id, tier: pinnedState.tier as 1 | 2 | 3 } : null;

  // Build opt-in public social links (respecting showX / showFarcaster / showTelegram).
  // Match `playerFaces` identity resolution: only read the canonical account's Farcaster face,
  // never an arbitrary secondary wallet's handle.
  const socials: PublicSocialLinks = {};
  if (prefs.showX && dbFacts.profileRow?.xUsername) {
    socials.x = dbFacts.profileRow.xUsername;
  }
  if (prefs.showFarcaster && fcFace?.username) {
    socials.farcaster = fcFace.username;
  }
  if (prefs.showTelegram && dbFacts.telegramRow?.name) {
    // Only link Telegram handles (no spaces); first-name-only users won't expose a broken t.me link
    const tg = dbFacts.telegramRow.name.replace(/^@/, "").trim();
    if (/^[a-zA-Z0-9_]{3,32}$/.test(tg)) socials.telegram = tg;
  }

  // Member since label
  let memberSince: string | undefined;
  if (wordmarks.some((w) => w.id === "opening-night" && w.unlocked)) {
    memberSince = "Opening Night";
  } else if (wordmarks.some((w) => w.id === "lexi-og" && w.unlocked)) {
    memberSince = "Launch Week";
  } else if (earliestSeenMs !== null) {
    memberSince = new Date(earliestSeenMs).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }

  const claimedTotal = world.allWords.length;
  const claimedSharePct = claimedTotal > 0 ? Number(((ownedWords.length / claimedTotal) * 100).toFixed(2)) : 0;
  const totalPlayers = wordsBoard.length;
  const totalPoolWeight =
    world.body.yieldToday?.weight ?? Object.values(world.weights).reduce((a, b) => a + b, 0);
  const dailySharePct = totalPoolWeight > 0 ? Number(((myWeight / totalPoolWeight) * 100).toFixed(2)) : 0;

  const rankedOwned = selectTopWords(cardCandidates, cardCandidates.length);
  const topWords = rankedOwned.slice(0, SHOWCASE_SLOT_COUNT);
  const ownedCatalog: OwnedWordSummary[] = rankedOwned.map((c) => ({
    word: c.word,
    tier: c.tier,
    prestigeLevel: c.prestigeLevel,
    cased: c.cased,
    ...(c.number !== undefined ? { number: c.number } : {}),
  }));
  const showcaseSlots = showcaseWordNames.map((name) => (name ? (cardByWord.get(name) ?? null) : null));
  const hasCustomShowcase = showcaseSlots.some((s) => s !== null);

  return {
    ok: true,
    live: true,
    account: canonical,
    face: mergedFaces[canonical],
    pinnedWordmark,
    socials,
    ...(memberSince ? { memberSince } : {}),
    stats: {
      words: ownedWords.length,
      dictionaryPct: Number(((ownedWords.length / WORDMARK_DICTIONARY_SIZE) * 100).toFixed(2)),
      claimedTotal,
      claimedSharePct,
      rank,
      totalPlayers,
      awake: awakeCount,
      staked: stakedCount,
      wins: jackpotWins + bountyWins,
      jackpotWins,
      bountyWins,
      streak: currentStreak,
      bestStreak: bestWakeStreak,
      dailySharePct,
      earliestCardNumber,
      spelledAllTime: spelledEverSet.size,
      ascendedWords,
      casedWords: casedWords.size,
      trades: dbFacts.marketRows.length,
      rarityMix,
    },
    alphabet,
    showcaseSlots,
    hasCustomShowcase,
    topWords,
    ownedCatalog,
    shareCard,
    wordmarks,
  };
}

const SLUG_ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
const SLUG_HANDLE_RE = /^@?[a-zA-Z0-9._-]{1,40}$/;

/**
 * Resolve a public `/c/[address]` route parameter (wallet address OR `@handle` / X / Farcaster
 * username) to a canonical lowercased wallet address. Respects social opt-out flags so opting
 * out of X or Farcaster visibility also prevents handle-based resolution.
 */
export async function resolveCollectorSlug(raw: string): Promise<string | null> {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const trimmed = decoded.trim();
  if (!trimmed) return null;
  if (SLUG_ADDR_RE.test(trimmed)) return trimmed.toLowerCase();
  if (!SLUG_HANDLE_RE.test(trimmed)) return null;

  const handle = trimmed.replace(/^@/, "").toLowerCase();
  const pending = inflightSlug.get(handle);
  if (pending) return pending;

  const promise = resolveCollectorHandleUncached(handle).finally(() => {
    if (inflightSlug.get(handle) === promise) {
      inflightSlug.delete(handle);
    }
  });
  inflightSlug.set(handle, promise);
  return promise;
}

async function resolveCollectorHandleUncached(handle: string): Promise<string | null> {
  const db = getDb();

  // 1. Check linked X username in Postgres `profiles` (case-insensitive), resolving through
  // `accountOf` so a linked secondary wallet always checks account-level `showX` prefs.
  // Surface real DB outages as transient errors instead of caching a false 404 via ISR.
  if (db) {
    try {
      const rows = await db
        .select({ address: profiles.address })
        .from(profiles)
        .where(sql`LOWER(${profiles.xUsername}) = ${handle}`)
        .limit(1);
      if (rows[0]?.address) {
        const canonical = (await accountOf(rows[0].address)).toLowerCase();
        const prefs = await getPlayerCardPrefs(canonical);
        if (prefs.showX) return canonical;
      }
    } catch (err) {
      if (!isMissingTable(err)) throw err;
    }
  }

  // 2. Check Farcaster username via Neynar. Only HTTP 404 ("no such user") or explicit
  // `showFarcaster: false` returns `null`; network/timeout/5xx errors throw so ISR never caches
  // a transient failure as a 404 Not Found.
  const neynarKey = process.env.NEYNAR_API_KEY;
  if (!neynarKey) return null;
  const res = await fetch(
    `https://api.neynar.com/v2/farcaster/user/by_username?username=${encodeURIComponent(handle)}`,
    {
      headers: { "x-api-key": neynarKey, accept: "application/json" },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(4_000),
    },
  );
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`neynar_username_lookup_${res.status}`);
  }
  const data = (await res.json()) as {
    user?: {
      custody_address?: string;
      verified_addresses?: { eth_addresses?: string[] };
    };
  };
  const candidates = [
    ...(data?.user?.verified_addresses?.eth_addresses ?? []),
    ...(data?.user?.custody_address ? [data.user.custody_address] : []),
  ]
    .map((a) => String(a).toLowerCase())
    .filter((a) => SLUG_ADDR_RE.test(a));
  if (candidates.length === 0) return null;

  // When a Farcaster user has multiple verified wallets, pick whichever belongs to an active
  // Lexigotchi account (falling back to `worldNow()` on cold start so we never guess the wrong wallet).
  let chosen = candidates[0]!;
  if (candidates.length > 1) {
    const world = (await worldSoon(4_000)) ?? (await worldNow());
    for (const c of candidates) {
      const acct = world.accountOf(c).toLowerCase();
      if (world.allWords.some((w) => world.accountOf(w.owner).toLowerCase() === acct)) {
        chosen = acct;
        break;
      }
    }
  }
  const canonical = (await accountOf(chosen)).toLowerCase();
  const prefs = await getPlayerCardPrefs(canonical);
  if (!prefs.showFarcaster) return null;
  return canonical;
}
