/**
 * Server-side Collector & Wordmarks evaluator.
 *
 * Combines the shared 60s `worldNow()` snapshot with Postgres campaign/market/bounty/profile tables
 * and optional LHAW/Griddle Wordmark contract checks. Ratchets any newly unlocked Wordmarks or
 * higher tiers into `player_wordmarks` cleanly in the background.
 */
import { and, eq, inArray, or } from "drizzle-orm";
import { parseAbi } from "viem";
import { getDb } from "@/lib/db/client";
import {
  betaCampaignProgress,
  campaignCastProofs,
  marketSales,
  packGrants,
  profiles,
  rewardLeaves,
  telegramLinks,
  walletSightings,
  wordPicks,
} from "@/lib/db/schema";
import { isMissingTable } from "@/lib/db/profiles";
import { accountOf as dbAccountOf, walletsOfAccount } from "@/lib/db/walletLinks";
import { getPlayerCardPrefs, getPlayerWordmarks, recordWakeDay, upsertWordmarkUnlocks } from "@/lib/db/wordmarks";
import { NETWORK } from "@/lib/onchain/network";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { getPublicClient } from "@/lib/onchain/reads";
import { worldNow } from "@/lib/worldSnapshot";
import { collabNow } from "@/lib/sets/server";
import { NO_COLLAB, tierFn } from "@/lib/rarity";
import { playerFaces } from "@/lib/profile/faces";
import { profilesByAddress } from "@/lib/neynar";
import { isSceneId, type SceneId } from "@/lib/scenes";
import {
  evaluateWordmarks,
  GRAIL_LETTER_INDICES,
  LAUNCH_WEEK_END_MS,
  MAINNET_LAUNCH_MS,
  selectTopWords,
  WORDMARK_DICTIONARY_SIZE,
  type PlayerCollectorResponse,
  type PublicSocialLinks,
  type TopWordCard,
  type WordmarkFacts,
  type WordmarkId,
} from "@/lib/wordmarks";

const BASE_SEPOLIA_CHAIN_ID = 84532;
const ERC721_BALANCE_ABI = parseAbi(["function balanceOf(address owner) view returns (uint256)"]);
const ERC1155_BALANCE_ABI = parseAbi([
  "function balanceOfBatch(address[] accounts, uint256[] ids) view returns (uint256[])",
]);

/** Optional cross-game contract checks for $WORD Nerd (LHAW Wordmarks / Griddle). */
async function checkWordUniverseSibling(wallets: readonly string[]): Promise<boolean> {
  if (wallets.length === 0) return false;
  const lhawAddr = process.env.LHAW_WORDMARKS_ADDRESS?.trim();
  const griddleAddr = process.env.GRIDDLE_WORDMARKS_ADDRESS?.trim();
  const addrs = [lhawAddr, griddleAddr].filter((a): a is `0x${string}` => Boolean(a && /^0x[0-9a-f]{40}$/i.test(a)));
  if (addrs.length === 0) return false;

  try {
    const client = getPublicClient();
    const check = async () => {
      for (const contract of addrs) {
        for (const wallet of wallets) {
          // Try ERC-721 balanceOf first; fall back to ERC-1155 token ids 1..20 batch.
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
    };
    return await Promise.race([
      check(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2_200)),
    ]);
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

export async function loadPlayerCollector(rawAddress: string): Promise<PlayerCollectorResponse> {
  const lower = rawAddress.toLowerCase();
  const canonical = (await safeDb(() => dbAccountOf(lower), lower)).toLowerCase();
  const wallets = await safeDb(() => walletsOfAccount(canonical), [canonical]);
  const walletSet = new Set(wallets.map((w) => w.toLowerCase()));
  walletSet.add(canonical);
  walletSet.add(lower);
  const allWallets = [...walletSet];

  if (!isSuiteDeployed()) {
    return {
      ok: true,
      live: false,
      account: canonical,
      pinnedWordmark: null,
      socials: {},
      stats: { words: 0, dictionaryPct: 0, rank: null, awake: 0, staked: 0, wins: 0, streak: 0 },
      topWords: [],
      wordmarks: [],
    };
  }

  const db = getDb();
  const [world, collab, persisted, prefs, faceRes, fcMap, dbFacts] = await Promise.all([
    worldNow(),
    collabNow().catch(() => null),
    getPlayerWordmarks(NETWORK.id, canonical),
    getPlayerCardPrefs(canonical),
    playerFaces([canonical]).catch(() => ({ profiles: {} as Record<string, { username: string; pfpUrl: string | null; source?: "x" | "farcaster" }> })),
    profilesByAddress(allWallets).catch(() => ({} as Record<string, { username: string; pfpUrl: string | null }>)),
    safeDb(async () => {
      if (!db) {
        return {
          profileRow: null,
          telegramRow: null,
          sightings: [] as { firstSeenAt: Date; fid: number | null }[],
          betaRows: [] as { account: string }[],
          bountyCount: 0,
          marketCount: 0,
          picks: [] as { word: string; kind: string; value: string }[],
        };
      }
      const [profileRows, tgRows, sightingRows, betaRows, bountyRows, marketRows, pickRows] = await Promise.all([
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
          .select({ id: rewardLeaves.id })
          .from(rewardLeaves)
          .where(
            and(
              eq(rewardLeaves.chainId, NETWORK.id),
              eq(rewardLeaves.stream, "bounty"),
              inArray(rewardLeaves.account, allWallets),
            ),
          )
          .limit(100)
          .catch(() => []),
        db
          .select({ txHash: marketSales.txHash })
          .from(marketSales)
          .where(
            and(
              eq(marketSales.chainId, NETWORK.id),
              or(inArray(marketSales.buyer, allWallets), inArray(marketSales.seller, allWallets)),
            ),
          )
          .limit(1)
          .catch(() => []),
        db
          .select({ word: wordPicks.word, kind: wordPicks.kind, value: wordPicks.value })
          .from(wordPicks)
          .where(inArray(wordPicks.profile, allWallets))
          .catch(() => []),
      ]);
      return {
        profileRow: profileRows[0] ?? null,
        telegramRow: tgRows[0] ?? null,
        sightings: sightingRows,
        betaRows,
        bountyCount: bountyRows.length,
        marketCount: marketRows.length,
        picks: pickRows,
      };
    }, {
      profileRow: null,
      telegramRow: null,
      sightings: [],
      betaRows: [],
      bountyCount: 0,
      marketCount: 0,
      picks: [],
    }),
  ]);

  // Check Opening Night pre-launch splash via Farcaster FID (campaign_cast_proofs / pack_grants)
  const fids = new Set<number>();
  for (const s of dbFacts.sightings) if (s.fid) fids.add(s.fid);
  const fidList = [...fids];

  const [openingNightViaCampaign, siblingWordmark] = await Promise.all([
    fidList.length > 0 && db
      ? safeDb(async () => {
          const [proofs, grants] = await Promise.all([
            db.select({ fid: campaignCastProofs.fid }).from(campaignCastProofs).where(inArray(campaignCastProofs.fid, fidList)).limit(1),
            db
              .select({ id: packGrants.id })
              .from(packGrants)
              .where(and(inArray(packGrants.fid, fidList), eq(packGrants.kind, "prelaunch_5pack")))
              .limit(1),
          ]);
          return proofs.length > 0 || grants.length > 0;
        }, false)
      : Promise.resolve(false),
    persisted["word-nerd"] ? Promise.resolve(true) : checkWordUniverseSibling(allWallets),
  ]);

  const collabWords = collab?.words ?? NO_COLLAB;
  const tierOf = tierFn(collabWords);

  const sceneByWord = new Map<string, SceneId>();
  const casedWords = new Set<string>();
  for (const pick of dbFacts.picks) {
    const w = pick.word.toUpperCase();
    if (pick.kind === "scene" && isSceneId(pick.value)) sceneByWord.set(w, pick.value);
    if (pick.kind === "case") casedWords.add(w);
  }

  // Gather this account's live words, loose letters, and jackpot wins from worldNow()
  const ownedWords = world.allWords.filter((w) => walletSet.has(w.owner.toLowerCase()));
  const raritiesSet = new Set<string>();
  let maxPrestige = 0;
  let hasMythic = false;
  let hasCollabWord = false;
  let hasUppercase = false;
  let stakedCount = 0;
  let awakeCount = 0;

  const distinctLetters = new Set<number>();
  const cardCandidates: TopWordCard[] = [];

  for (const w of ownedWords) {
    const tier = tierOf(w.word);
    raritiesSet.add(tier);
    if (tier === "Mythic") hasMythic = true;
    if (collabWords.has(w.word)) hasCollabWord = true;
    const prestige = w.prestigeLevel ?? 0;
    if (prestige > maxPrestige) maxPrestige = prestige;
    if (w.raised > 0) hasUppercase = true;
    if (w.staked) {
      stakedCount += 1;
      if ((w.daysUnfed ?? 0) < 3) awakeCount += 1;
    }
    for (const ch of w.word) {
      const idx = ch.charCodeAt(0) - 65;
      if (idx >= 0 && idx < 26) distinctLetters.add(idx);
    }
    const upper =
      w.upper && w.upper.length === 5
        ? w.upper
        : Array.from({ length: 5 }, (_, i) => i < w.raised);
    cardCandidates.push({
      word: w.word,
      tier,
      upper,
      staked: w.staked,
      daysUnfed: w.daysUnfed ?? 0,
      prestigeLevel: prestige,
      scene: sceneByWord.get(w.word) ?? "stock",
      cased: casedWords.has(w.word),
      number: w.number,
    });
  }

  let hasAnyLetters = false;
  for (const w of allWallets) {
    const lt = world.letters[w];
    if (lt) {
      if (lt.lower > 0 || lt.upper > 0) hasAnyLetters = true;
      if (lt.upper > 0) hasUppercase = true;
    }
    for (const idx of world.letterIds[w] ?? []) {
      distinctLetters.add(idx);
    }
  }

  let hasGrailLetter = false;
  for (const idx of distinctLetters) {
    if (GRAIL_LETTER_INDICES.has(idx)) {
      hasGrailLetter = true;
      break;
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
  const hasAnyOnchainAction = ownedWords.length > 0 || hasAnyLetters || dbFacts.marketCount > 0 || jackpotWins > 0;
  const nowMs = Date.now();
  const inLaunchWeek = nowMs >= MAINNET_LAUNCH_MS && nowMs <= LAUNCH_WEEK_END_MS;

  // Record today's Clockwork wake day when every staked word is awake and at least one was woken today.
  const wokeToday = stakedCount > 0 && awakeCount === stakedCount && ownedWords.some((w) => w.staked && (w.daysUnfed ?? 0) === 0);
  let wakeStreak = prefs.wakeStreak;
  let bestWakeStreak = prefs.bestWakeStreak;
  if (wokeToday) {
    const todayUtc = Math.floor(Date.now() / 86_400_000);
    if ((prefs.lastWakeDay ?? -1) < todayUtc) {
      const updated = await safeDb(() => recordWakeDay(canonical, todayUtc), {
        streak: wakeStreak,
        best: bestWakeStreak,
      });
      wakeStreak = updated.streak;
      bestWakeStreak = updated.best;
    }
  }

  const facts: WordmarkFacts = {
    openingNight: openingNightViaCampaign,
    proofreader: dbFacts.betaRows.length > 0 || seenBeforeLaunch,
    lexiOg: inLaunchWeek && hasAnyOnchainAction,
    wordsOwned: ownedWords.length,
    hasClaimedWord: ownedWords.length > 0,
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
    bountyWins: dbFacts.bountyCount,
    marketTrades: dbFacts.marketCount,
    hasWordUniverseSibling: siblingWordmark,
  };

  const wordmarks = evaluateWordmarks(facts, persisted);

  // Ratchet any newly unlocked Wordmarks or higher tiers into Postgres (non-blocking)
  const toPersist: { id: WordmarkId; tier: 1 | 2 | 3 }[] = [];
  for (const wm of wordmarks) {
    if (!wm.unlocked || wm.tier === 0) continue;
    const prev = persisted[wm.id]?.tier ?? 0;
    if (wm.tier > prev) toPersist.push({ id: wm.id, tier: wm.tier as 1 | 2 | 3 });
  }
  if (toPersist.length > 0) {
    void upsertWordmarkUnlocks(NETWORK.id, canonical, toPersist).catch(() => {});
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

  // Build opt-in public social links (respecting showX / showFarcaster / showTelegram)
  const socials: PublicSocialLinks = {};
  if (prefs.showX && dbFacts.profileRow?.xUsername) {
    socials.x = dbFacts.profileRow.xUsername;
  }
  const fcFace = Object.values(fcMap).find((f) => f?.username);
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

  return {
    ok: true,
    live: true,
    account: canonical,
    face: faceRes.profiles[canonical],
    pinnedWordmark,
    socials,
    ...(memberSince ? { memberSince } : {}),
    stats: {
      words: ownedWords.length,
      dictionaryPct: Number(((ownedWords.length / WORDMARK_DICTIONARY_SIZE) * 100).toFixed(2)),
      rank,
      awake: awakeCount,
      staked: stakedCount,
      wins: jackpotWins + dbFacts.bountyCount,
      streak: Math.max(wakeStreak, bestWakeStreak),
    },
    topWords: selectTopWords(cardCandidates, 2),
    wordmarks,
  };
}
