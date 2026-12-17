/**
 * Server-side store and fast live evaluator for the Road to Opening Night (Dec 22, 2026)
 * testnet beta checklist (`beta_campaign_progress`, migration 0028).
 *
 * Design:
 * - Keyed by `(chainId, account)` where `account` is the profile's canonical first wallet
 *   from `wallet_links` (lowercase). Linked wallets automatically share one checklist and earn
 *   one `Holidays 2026` cosmetic on Base Mainnet (minted to the profile's chosen `game_wallets`
 *   address, falling back to `account`).
 * - **Ratchet-only:** once any step flips true, its timestamp is saved in Postgres so later
 *   reads return in ~10 ms with zero RPC calls, and a player never loses credit if they later
 *   dissolve a word or cancel a Market listing.
 * - **Graceful pre-migration fallback:** if migration 0028 hasn't run yet, live evaluation still
 *   succeeds and returns `persisted: false` instead of crashing.
 */
import { and, desc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { getAbiItem } from "viem";
import {
  BETA_REWARD_TOKEN_ID,
  BETA_SNAPSHOT_MS,
  EMPTY_BETA_PROGRESS,
  isBetaCampaignOpen,
  summarizeBetaProgress,
  type BetaProgressRecord,
  type BetaReachVia,
  type BetaRoomVia,
  type BetaShareVia,
  type BetaSummary,
  type BetaVerifyVia,
} from "@/lib/betaCampaign";
import { lookupProfile } from "@/lib/neynar";
import { letterpressAbi, lettersAbi, rollsAbi, stakingAbi, wordsAbi } from "@/lib/onchain/abis";
import {
  addressOf,
  deployBlock,
  isSuiteDeployed,
  letterpressAddress,
  letterpressDeployBlock,
} from "@/lib/onchain/addresses";
import { getLogsAdaptive } from "@/lib/onchain/logs";
import { NETWORK } from "@/lib/onchain/network";
import { getPublicClient } from "@/lib/onchain/reads";
import { coinbaseVerifiedMany } from "@/lib/onchain/verifications";
import { xOldEnough } from "@/lib/profile/rules";
import { getDb, isCampaignConfigured } from "./client";
import { gameWalletOf } from "./gameWallet";
import { isMissingTable } from "./profiles";
import {
  betaCampaignProgress,
  campaignCastProofs,
  gameWallets,
  letterListings,
  marketSales,
  profiles,
  swapOrders,
  telegramLinks,
  users,
  walletLinks,
  wardrobe,
  webPushSubscriptions,
  wordListings,
  type BetaCampaignRow,
} from "./schema";
import { accountOf, linkMapFrom, loadLinkMapStrict, walletsOfAccount } from "./walletLinks";

const EV = {
  committed: getAbiItem({ abi: lettersAbi, name: "Committed" }),
  revealed: getAbiItem({ abi: lettersAbi, name: "Revealed" }),
  rollCommitted: getAbiItem({ abi: rollsAbi, name: "RollCommitted" }),
  claimed: getAbiItem({ abi: wordsAbi, name: "Claimed" }),
  staked: getAbiItem({ abi: stakingAbi, name: "Staked" }),
  fed: getAbiItem({ abi: stakingAbi, name: "Fed" }),
  pressCommitted: getAbiItem({ abi: letterpressAbi, name: "PressCommitted" }),
};

const toIso = (d: Date | string | null | undefined): string | null => {
  if (!d) return null;
  if (typeof d === "string") return d;
  return d.toISOString();
};

const earliestIso = (a: string | null, b: string | null): string | null => {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a) <= Date.parse(b) ? a : b;
};

function rowToRecord(r: BetaCampaignRow): BetaProgressRecord {
  return {
    verifiedAt: toIso(r.verifiedAt),
    verifiedVia: (r.verifiedVia as BetaVerifyVia | null) ?? null,
    openedPackAt: toIso(r.openedPackAt),
    rolledLetterAt: toIso(r.rolledLetterAt),
    spelledWordAt: toIso(r.spelledWordAt),
    wokeWordAt: toIso(r.wokeWordAt),
    triedRoomAt: toIso(r.triedRoomAt),
    triedRoomVia: (r.triedRoomVia as BetaRoomVia | null) ?? null,
    sharedAt: toIso(r.sharedAt),
    sharedVia: (r.sharedVia as BetaShareVia | null) ?? null,
    shareProof: r.shareProof ?? null,
    reachAt: toIso(r.reachAt),
    reachVia: (r.reachVia as BetaReachVia | null) ?? null,
    completedAt: toIso(r.completedAt),
  };
}

const pickEarliest = <T extends string>(
  aAt: string | null,
  aVia: T | null,
  bAt: string | null,
  bVia: T | null,
): [string | null, T | null] => {
  if (!aAt) return [bAt, bVia];
  if (!bAt) return [aAt, aVia];
  return Date.parse(aAt) <= Date.parse(bAt) ? [aAt, aVia] : [bAt, bVia];
};

/** Merge two progress records using ratchet semantics (earliest non-null timestamp wins). */
export function mergeBetaProgress(a: BetaProgressRecord, b: BetaProgressRecord): BetaProgressRecord {
  const [verifiedAt, verifiedVia] = pickEarliest(a.verifiedAt, a.verifiedVia, b.verifiedAt, b.verifiedVia);
  const [triedRoomAt, triedRoomVia] = pickEarliest(a.triedRoomAt, a.triedRoomVia, b.triedRoomAt, b.triedRoomVia);
  const [sharedAt, sharedVia] = pickEarliest(a.sharedAt, a.sharedVia, b.sharedAt, b.sharedVia);
  const [reachAt, reachVia] = pickEarliest(a.reachAt, a.reachVia, b.reachAt, b.reachVia);
  const shareProof =
    sharedAt && sharedAt === b.sharedAt && (!a.sharedAt || Date.parse(b.sharedAt) < Date.parse(a.sharedAt))
      ? (b.shareProof ?? a.shareProof)
      : (a.shareProof ?? b.shareProof);

  const merged: BetaProgressRecord = {
    verifiedAt,
    verifiedVia,
    openedPackAt: earliestIso(a.openedPackAt, b.openedPackAt),
    rolledLetterAt: earliestIso(a.rolledLetterAt, b.rolledLetterAt),
    spelledWordAt: earliestIso(a.spelledWordAt, b.spelledWordAt),
    wokeWordAt: earliestIso(a.wokeWordAt, b.wokeWordAt),
    triedRoomAt,
    triedRoomVia,
    sharedAt,
    sharedVia,
    shareProof,
    reachAt,
    reachVia,
    completedAt: earliestIso(a.completedAt, b.completedAt),
  };

  if (!merged.completedAt && summarizeBetaProgress(merged).complete) {
    // Derive completion time deterministically from the latest required step timestamp so merging
    // two partial pre-cutoff rows after Dec 21 preserves their true pre-cutoff completion time.
    const stepTimes = [
      merged.verifiedAt,
      merged.openedPackAt,
      merged.rolledLetterAt,
      merged.spelledWordAt,
      merged.wokeWordAt,
      merged.triedRoomAt,
      merged.sharedAt,
      merged.reachAt,
    ]
      .filter((t): t is string => Boolean(t))
      .map((t) => Date.parse(t))
      .filter((ms) => Number.isFinite(ms));
    merged.completedAt = stepTimes.length > 0 ? new Date(Math.max(...stepTimes)).toISOString() : new Date().toISOString();
  }
  return merged;
}

async function readExistingProgress(chainId: number, wallets: string[]): Promise<{ record: BetaProgressRecord; tableReady: boolean }> {
  if (!isCampaignConfigured() || wallets.length === 0) {
    return { record: { ...EMPTY_BETA_PROGRESS }, tableReady: false };
  }
  try {
    const rows = await getDb()
      .select()
      .from(betaCampaignProgress)
      .where(and(eq(betaCampaignProgress.chainId, chainId), inArray(betaCampaignProgress.account, wallets)));
    let acc: BetaProgressRecord = { ...EMPTY_BETA_PROGRESS };
    for (const r of rows) acc = mergeBetaProgress(acc, rowToRecord(r));
    return { record: acc, tableReady: true };
  } catch (err) {
    if (isMissingTable(err)) return { record: { ...EMPTY_BETA_PROGRESS }, tableReady: false };
    throw err;
  }
}

/**
 * Build the ratchet-only upsert query for `beta_campaign_progress`.
 * Uses `excluded.*` in `ON CONFLICT DO UPDATE` so every timestamp/text value goes through Drizzle's
 * typed `.values()` serializer once (binding raw JS `Date` instances inside `sql` templates crashes
 * `postgres-js` `unsafe()` with `ERR_INVALID_ARG_TYPE`).
 */
export function buildBetaProgressUpsert(
  db: Pick<ReturnType<typeof getDb>, "insert">,
  chainId: number,
  account: string,
  next: BetaProgressRecord,
) {
  const acct = account.toLowerCase();
  const toDate = (iso: string | null) => (iso ? new Date(iso) : null);
  return db
    .insert(betaCampaignProgress)
    .values({
      chainId,
      account: acct,
      verifiedAt: toDate(next.verifiedAt),
      verifiedVia: next.verifiedVia,
      openedPackAt: toDate(next.openedPackAt),
      rolledLetterAt: toDate(next.rolledLetterAt),
      spelledWordAt: toDate(next.spelledWordAt),
      wokeWordAt: toDate(next.wokeWordAt),
      triedRoomAt: toDate(next.triedRoomAt),
      triedRoomVia: next.triedRoomVia,
      sharedAt: toDate(next.sharedAt),
      sharedVia: next.sharedVia,
      shareProof: next.shareProof,
      reachAt: toDate(next.reachAt),
      reachVia: next.reachVia,
      completedAt: toDate(next.completedAt),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [betaCampaignProgress.chainId, betaCampaignProgress.account],
      set: {
        verifiedAt: sql`COALESCE(${betaCampaignProgress.verifiedAt}, excluded.verified_at)`,
        verifiedVia: sql`COALESCE(${betaCampaignProgress.verifiedVia}, excluded.verified_via)`,
        openedPackAt: sql`COALESCE(${betaCampaignProgress.openedPackAt}, excluded.opened_pack_at)`,
        rolledLetterAt: sql`COALESCE(${betaCampaignProgress.rolledLetterAt}, excluded.rolled_letter_at)`,
        spelledWordAt: sql`COALESCE(${betaCampaignProgress.spelledWordAt}, excluded.spelled_word_at)`,
        wokeWordAt: sql`COALESCE(${betaCampaignProgress.wokeWordAt}, excluded.woke_word_at)`,
        triedRoomAt: sql`COALESCE(${betaCampaignProgress.triedRoomAt}, excluded.tried_room_at)`,
        triedRoomVia: sql`COALESCE(${betaCampaignProgress.triedRoomVia}, excluded.tried_room_via)`,
        sharedAt: sql`COALESCE(${betaCampaignProgress.sharedAt}, excluded.shared_at)`,
        sharedVia: sql`COALESCE(${betaCampaignProgress.sharedVia}, excluded.shared_via)`,
        shareProof: sql`COALESCE(${betaCampaignProgress.shareProof}, excluded.share_proof)`,
        reachAt: sql`COALESCE(${betaCampaignProgress.reachAt}, excluded.reach_at)`,
        reachVia: sql`COALESCE(${betaCampaignProgress.reachVia}, excluded.reach_via)`,
        completedAt: sql`COALESCE(${betaCampaignProgress.completedAt}, excluded.completed_at)`,
        updatedAt: sql`now()`,
      },
    });
}

async function persistProgress(chainId: number, account: string, next: BetaProgressRecord): Promise<boolean> {
  if (!isCampaignConfigured()) return false;
  try {
    await buildBetaProgressUpsert(getDb(), chainId, account, next);
    return true;
  } catch (err) {
    if (isMissingTable(err)) return false;
    throw err;
  }
}

export interface EvaluatedBetaStatus {
  account: string;
  payoutWallet: string;
  progress: BetaProgressRecord;
  summary: BetaSummary;
  persisted: boolean;
}

/**
 * Verify that `fid` cryptographically owns at least one wallet in `wallets` (either via Farcaster's
 * custody/verified addresses from Neynar, or via a verified `wallet_links` row). Never trusts
 * unsigned `wallet_sightings` rows.
 */
export async function fidOwnsAnyWallet(fid: number, wallets: readonly string[]): Promise<boolean> {
  if (!fid || fid <= 0 || wallets.length === 0) return false;
  const set = new Set(wallets.map((w) => w.toLowerCase()));
  const profile = await lookupProfile(fid).catch(() => null);
  if (profile?.linkedWallets.some((w) => set.has(w.toLowerCase()))) return true;
  if (!isCampaignConfigured()) return false;
  const db = getDb();
  const list = [...set];
  const link = await db
    .select({ fid: walletLinks.fid })
    .from(walletLinks)
    .where(and(inArray(walletLinks.address, list), eq(walletLinks.fid, fid)))
    .limit(1)
    .catch(() => []);
  return link.length > 0;
}

/**
 * Evaluate and ratchet the 7-step beta checklist for a single wallet's profile.
 * Fast path: if `completedAt` is already stored in Postgres — or if the Dec 21 cutoff has passed —
 * returns the frozen persisted state with zero RPC calls and zero post-cutoff writes.
 */
export async function evaluateBetaProfile(
  wallet: string,
  opts: {
    authedFid?: number | null;
    /** The wallet whose profile session (`x-lexigotchi-session`) came with the request, if any. */
    sessionWallet?: string | null;
    forceRefresh?: boolean;
  } = {},
): Promise<EvaluatedBetaStatus> {
  const chainId = NETWORK.id;
  const addr = wallet.toLowerCase();
  const account = await accountOf(addr).catch(() => addr);
  const walletsRaw = await walletsOfAccount(account).catch(() => [account]);
  const wallets = [...new Set([account, addr, ...walletsRaw.map((w) => w.toLowerCase())])];
  const chosen = await gameWalletOf(account).catch(() => null);
  const payoutWallet = chosen && wallets.includes(chosen.toLowerCase()) ? chosen.toLowerCase() : account;

  const { record: existing, tableReady } = await readExistingProgress(chainId, wallets);

  // Frozen after the Dec 21 cutoff (or once already complete in Postgres): never credit new play.
  if (!isBetaCampaignOpen() || (existing.completedAt && !opts.forceRefresh)) {
    return {
      account,
      payoutWallet,
      progress: existing,
      summary: summarizeBetaProgress(existing),
      persisted: tableReady,
    };
  }

  const nowIso = new Date().toISOString();
  const next: BetaProgressRecord = { ...existing };
  const dbReady = isCampaignConfigured();
  const db = dbReady ? getDb() : null;

  // Gather FIDs cryptographically linked to any wallet in this profile (`wallet_links` + verified
  // Quick Auth via Neynar). Unsigned `wallet_sightings` are never trusted for identity or credit.
  const fids = new Set<number>();
  if (db) {
    const linkRows = await db
      .select({ fid: walletLinks.fid })
      .from(walletLinks)
      .where(and(inArray(walletLinks.address, wallets), isNotNull(walletLinks.fid)))
      .catch(() => []);
    for (const r of linkRows) if (r.fid) fids.add(r.fid);
  }
  if (opts.authedFid && opts.authedFid > 0 && !fids.has(opts.authedFid)) {
    // The free letters' rule (lib/onchain/freeIdentity `resolveFreeIdentity`): a Farcaster sign-in
    // counts for this profile when it verified one of its wallets, OR when the same request carries
    // a profile session signed by one of them (the player proved both at once). The owner chose this
    // on 2026-12-11, knowing one Farcaster account can then verify several profiles.
    const sessionWallet = opts.sessionWallet?.toLowerCase() ?? null;
    if ((sessionWallet !== null && wallets.includes(sessionWallet)) || (await fidOwnsAnyWallet(opts.authedFid, wallets))) {
      fids.add(opts.authedFid);
    }
  }
  const fidList = [...fids];

  // 1. Database-backed checks (profiles, users, cast proofs, telegram, push, market, shop)
  if (db) {
    const [profileRows, userRows, castRows, tgRows, pushRows, letterListRows, wordListRows, swapRows, saleRows, shopRows] =
      await Promise.all([
        !next.verifiedAt || !next.reachAt
          ? db.select().from(profiles).where(inArray(profiles.address, wallets)).catch(() => [])
          : Promise.resolve([]),
        !next.reachAt && fidList.length > 0
          ? db.select().from(users).where(inArray(users.fid, fidList)).catch(() => [])
          : Promise.resolve([]),
        !next.sharedAt && fidList.length > 0
          ? db.select().from(campaignCastProofs).where(inArray(campaignCastProofs.fid, fidList)).limit(1).catch(() => [])
          : Promise.resolve([]),
        !next.reachAt
          ? db.select().from(telegramLinks).where(inArray(telegramLinks.account, wallets)).limit(1).catch(() => [])
          : Promise.resolve([]),
        !next.reachAt
          ? db.select().from(webPushSubscriptions).where(inArray(webPushSubscriptions.address, wallets)).limit(1).catch(() => [])
          : Promise.resolve([]),
        !next.triedRoomAt
          ? db.select({ id: letterListings.id, createdAt: letterListings.createdAt }).from(letterListings).where(inArray(letterListings.maker, wallets)).limit(1).catch(() => [])
          : Promise.resolve([]),
        !next.triedRoomAt
          ? db.select({ id: wordListings.id, createdAt: wordListings.createdAt }).from(wordListings).where(inArray(wordListings.maker, wallets)).limit(1).catch(() => [])
          : Promise.resolve([]),
        !next.triedRoomAt
          ? db.select({ id: swapOrders.id, createdAt: swapOrders.createdAt }).from(swapOrders).where(inArray(swapOrders.maker, wallets)).limit(1).catch(() => [])
          : Promise.resolve([]),
        !next.triedRoomAt
          ? db
              .select({ soldAt: marketSales.soldAt })
              .from(marketSales)
              .where(and(eq(marketSales.chainId, chainId), or(inArray(marketSales.seller, wallets), inArray(marketSales.buyer, wallets))))
              .limit(1)
              .catch(() => [])
          : Promise.resolve([]),
        !next.triedRoomAt
          ? db
              .select({ createdAt: wardrobe.createdAt })
              .from(wardrobe)
              .where(
                and(
                  eq(wardrobe.chainId, chainId),
                  or(inArray(wardrobe.buyer, wallets), inArray(wardrobe.recipient, wallets), inArray(wardrobe.profile, wallets)),
                ),
              )
              .limit(1)
              .catch(() => [])
          : Promise.resolve([]),
      ]);

    // Step 1: Verified identity (Farcaster > X >90d > Coinbase checked below)
    if (!next.verifiedAt) {
      if (fidList.length > 0) {
        next.verifiedAt = nowIso;
        next.verifiedVia = "farcaster";
      } else {
        const xOk = profileRows.find((p) => p.xUserId && xOldEnough(p.xCreatedAt));
        if (xOk) {
          next.verifiedAt = toIso(xOk.xLinkedAt) ?? nowIso;
          next.verifiedVia = "x";
        }
      }
    }

    // Step 5 (DB half): Market or Shop
    if (!next.triedRoomAt) {
      if (saleRows[0]) {
        next.triedRoomAt = toIso(saleRows[0].soldAt) ?? nowIso;
        next.triedRoomVia = "market";
      } else if (letterListRows[0]) {
        next.triedRoomAt = toIso(letterListRows[0].createdAt) ?? nowIso;
        next.triedRoomVia = "market";
      } else if (wordListRows[0]) {
        next.triedRoomAt = toIso(wordListRows[0].createdAt) ?? nowIso;
        next.triedRoomVia = "market";
      } else if (swapRows[0]) {
        next.triedRoomAt = toIso(swapRows[0].createdAt) ?? nowIso;
        next.triedRoomVia = "market";
      } else if (shopRows[0]) {
        next.triedRoomAt = toIso(shopRows[0].createdAt) ?? nowIso;
        next.triedRoomVia = "shop";
      }
    }

    // Step 6: Farcaster cast proof
    if (!next.sharedAt && castRows[0]) {
      next.sharedAt = toIso(castRows[0].verifiedAt) ?? nowIso;
      next.sharedVia = "farcaster";
      next.shareProof = castRows[0].castHash;
    }

    // Step 7: Reminders (Farcaster Mini App add, Telegram bot, Email reminders, Web Push)
    if (!next.reachAt) {
      const addedUser = userRows.find((u) => u.addedMiniAppAt);
      const emailOk = profileRows.find((p) => p.emailVerifiedAt && p.emailReminders);
      if (addedUser?.addedMiniAppAt) {
        next.reachAt = toIso(addedUser.addedMiniAppAt) ?? nowIso;
        next.reachVia = "farcaster";
      } else if (tgRows[0]) {
        next.reachAt = toIso(tgRows[0].linkedAt) ?? nowIso;
        next.reachVia = "telegram";
      } else if (emailOk) {
        next.reachAt = toIso(emailOk.emailVerifiedAt) ?? nowIso;
        next.reachVia = "email";
      } else if (pushRows[0]) {
        next.reachAt = toIso(pushRows[0].createdAt) ?? nowIso;
        next.reachVia = "push";
      }
    }
  } else if (!next.verifiedAt && fidList.length > 0) {
    next.verifiedAt = nowIso;
    next.verifiedVia = "farcaster";
  }

  // Coinbase Verified fallback (only if neither Farcaster nor X verified yet)
  if (!next.verifiedAt) {
    const cbMap = await coinbaseVerifiedMany(wallets).catch(() => new Map<string, boolean>());
    if (wallets.some((w) => cbMap.get(w))) {
      next.verifiedAt = nowIso;
      next.verifiedVia = "coinbase";
    }
  }

  // 2. Targeted onchain log checks (ONLY for still-null gameplay steps, topic-filtered by wallet)
  const needChain =
    isSuiteDeployed() &&
    (!next.openedPackAt || !next.rolledLetterAt || !next.spelledWordAt || !next.wokeWordAt || (!next.triedRoomAt && Boolean(letterpressAddress())));

  if (needChain) {
    const client = getPublicClient();
    const fromBlock = deployBlock();
    const addrs = wallets as `0x${string}`[];
    const lpAddr = letterpressAddress();

    const toBlock = await client.getBlockNumber().catch(() => undefined);
    const [committedLogs, rollLogs, claimLogs, stakeLogs, fedLogs, lpLogs] = await Promise.all([
      !next.openedPackAt
        ? getLogsAdaptive(client, { address: addressOf("letters"), event: EV.committed, fromBlock, toBlock, args: { buyer: addrs } }).catch(() => [])
        : Promise.resolve([]),
      !next.rolledLetterAt
        ? getLogsAdaptive(client, { address: addressOf("rolls"), event: EV.rollCommitted, fromBlock, toBlock, args: { owner: addrs } }).catch(() => [])
        : Promise.resolve([]),
      !next.spelledWordAt
        ? getLogsAdaptive(client, { address: addressOf("words"), event: EV.claimed, fromBlock, toBlock, args: { owner: addrs } }).catch(() => [])
        : Promise.resolve([]),
      !next.wokeWordAt
        ? getLogsAdaptive(client, { address: addressOf("staking"), event: EV.staked, fromBlock, toBlock, args: { staker: addrs } }).catch(() => [])
        : Promise.resolve([]),
      !next.wokeWordAt
        ? getLogsAdaptive(client, { address: addressOf("staking"), event: EV.fed, fromBlock, toBlock, args: { staker: addrs } }).catch(() => [])
        : Promise.resolve([]),
      !next.triedRoomAt && lpAddr
        ? getLogsAdaptive(client, { address: lpAddr, event: EV.pressCommitted, fromBlock: letterpressDeployBlock(), toBlock, args: { buyer: addrs } }).catch(() => [])
        : Promise.resolve([]),
    ]);

    // Pack commit has count > 1 (5 letters); dailies have count === 1.
    if (!next.openedPackAt && committedLogs.some((l) => Number(l.args.count ?? 0) > 1)) {
      next.openedPackAt = nowIso;
    }
    if (!next.rolledLetterAt && rollLogs.length > 0) {
      next.rolledLetterAt = nowIso;
    }
    if (!next.spelledWordAt && claimLogs.length > 0) {
      next.spelledWordAt = nowIso;
    }
    if (!next.wokeWordAt && (stakeLogs.length > 0 || fedLogs.length > 0)) {
      next.wokeWordAt = nowIso;
    }
    if (!next.triedRoomAt && lpLogs.length > 0) {
      next.triedRoomAt = nowIso;
      next.triedRoomVia = "letterpress";
    }
  }

  const finalRec = mergeBetaProgress(existing, next);
  const changed = JSON.stringify(finalRec) !== JSON.stringify(existing);
  const persisted = tableReady && changed ? await persistProgress(chainId, account, finalRec) : tableReady;

  return {
    account,
    payoutWallet,
    progress: finalRec,
    summary: summarizeBetaProgress(finalRec),
    persisted,
  };
}

/** Ratchet a verified share or Telegram group join onto the profile's progress row. */
export async function recordBetaAction(
  account: string,
  action:
    | { kind: "share_farcaster"; proof: string }
    | { kind: "share_x" }
    | { kind: "telegram_group" },
): Promise<EvaluatedBetaStatus> {
  const chainId = NETWORK.id;
  const acct = (await accountOf(account.toLowerCase()).catch(() => account.toLowerCase())).toLowerCase();
  const walletsRaw = await walletsOfAccount(acct).catch(() => [acct]);
  const wallets = [...new Set([acct, ...walletsRaw.map((w) => w.toLowerCase())])];
  const { record: existing } = await readExistingProgress(chainId, wallets);
  const nowIso = new Date().toISOString();
  const patch: BetaProgressRecord = { ...existing };

  if (action.kind === "share_farcaster") {
    patch.sharedAt ??= nowIso;
    patch.sharedVia ??= "farcaster";
    patch.shareProof ??= action.proof;
  } else if (action.kind === "share_x") {
    patch.sharedAt ??= nowIso;
    patch.sharedVia ??= "x";
  } else if (action.kind === "telegram_group") {
    patch.reachAt ??= nowIso;
    patch.reachVia ??= "telegram_group";
  }

  const merged = mergeBetaProgress(existing, patch);
  await persistProgress(chainId, acct, merged);
  return evaluateBetaProfile(acct, { forceRefresh: false });
}

export interface BetaSnapshotEntry {
  account: string;
  payoutWallet: string;
  doneCount: number;
  complete: boolean;
  completedAt: string | null;
  verifiedVia: BetaVerifyVia | null;
  triedRoomVia: BetaRoomVia | null;
  sharedVia: BetaShareVia | null;
  reachVia: BetaReachVia | null;
  operator: boolean;
}

export interface BetaSnapshotPayload {
  ok: true;
  at: number;
  chainId: number;
  tokenId: number;
  tableReady: boolean;
  totals: {
    started: number;
    completed: number;
    byStep: Record<"verify" | "pack" | "roll" | "word" | "room" | "share" | "reach", number>;
  };
  /** Deduplicated qualifying mainnet payout wallets (team excluded), 1 per completed profile. */
  recipients: string[];
  /** Ready-to-run batches of <= 100 addresses for `Cosmetics.mintGift(address[], 1001)`. */
  batches: string[][];
  rows: BetaSnapshotEntry[];
}

/** Build the admin snapshot & funnel breakdown from `beta_campaign_progress`, deduplicated by canonical profile. */
export async function loadBetaSnapshot(teamWallets: ReadonlySet<string>): Promise<BetaSnapshotPayload> {
  const chainId = NETWORK.id;
  const emptyTotals = {
    started: 0,
    completed: 0,
    byStep: { verify: 0, pack: 0, roll: 0, word: 0, room: 0, share: 0, reach: 0 },
  };
  if (!isCampaignConfigured()) {
    return { ok: true, at: Date.now(), chainId, tokenId: BETA_REWARD_TOKEN_ID, tableReady: false, totals: emptyTotals, recipients: [], batches: [], rows: [] };
  }

  let dbRows: BetaCampaignRow[];
  try {
    dbRows = await getDb()
      .select()
      .from(betaCampaignProgress)
      .where(eq(betaCampaignProgress.chainId, chainId))
      .orderBy(desc(betaCampaignProgress.completedAt), desc(betaCampaignProgress.updatedAt));
  } catch (err) {
    if (isMissingTable(err)) {
      return { ok: true, at: Date.now(), chainId, tokenId: BETA_REWARD_TOKEN_ID, tableReady: false, totals: emptyTotals, recipients: [], batches: [], rows: [] };
    }
    throw err;
  }

  const [linkMap, gwRows] = await Promise.all([
    loadLinkMapStrict().catch(() => linkMapFrom([])),
    getDb().select().from(gameWallets).catch(() => []),
  ]);
  const gwByAccount = new Map(gwRows.map((r) => [r.account.toLowerCase(), r.wallet.toLowerCase()]));

  // Merge any rows whose wallets later linked into one canonical profile.
  const byProfile = new Map<string, { rec: BetaProgressRecord; wallets: Set<string> }>();
  for (const row of dbRows) {
    const raw = row.account.toLowerCase();
    const canon = linkMap.accountOf(raw);
    const linked = linkMap.walletsOf(canon);
    const prev = byProfile.get(canon);
    const rec = rowToRecord(row);
    if (!prev) {
      byProfile.set(canon, { rec, wallets: new Set([raw, canon, ...linked]) });
    } else {
      prev.rec = mergeBetaProgress(prev.rec, rec);
      prev.wallets.add(raw);
      for (const w of linked) prev.wallets.add(w);
    }
  }

  const rows: BetaSnapshotEntry[] = [];
  const recipientSet = new Set<string>();

  for (const [account, { rec, wallets }] of byProfile) {
    const summary = summarizeBetaProgress(rec);
    const completedBeforeCutoff =
      summary.complete && Boolean(rec.completedAt) && Date.parse(rec.completedAt!) <= BETA_SNAPSHOT_MS;
    const isOp = [...wallets].some((w) => teamWallets.has(w));
    const chosen = gwByAccount.get(account);
    const payoutWallet = chosen && wallets.has(chosen) ? chosen : account;
    rows.push({
      account,
      payoutWallet,
      doneCount: summary.doneCount,
      complete: completedBeforeCutoff,
      completedAt: rec.completedAt,
      verifiedVia: rec.verifiedVia,
      triedRoomVia: rec.triedRoomVia,
      sharedVia: rec.sharedVia,
      reachVia: rec.reachVia,
      operator: isOp,
    });
    if (!isOp) {
      emptyTotals.started += 1;
      for (const s of summary.steps) {
        if (s.done) emptyTotals.byStep[s.id] += 1;
      }
      if (completedBeforeCutoff) {
        emptyTotals.completed += 1;
        recipientSet.add(payoutWallet);
      }
    }
  }

  rows.sort((a, b) => Number(b.complete) - Number(a.complete) || b.doneCount - a.doneCount || a.account.localeCompare(b.account));
  const recipients = [...recipientSet].sort();
  const batches: string[][] = [];
  for (let i = 0; i < recipients.length; i += 100) {
    batches.push(recipients.slice(i, i + 100));
  }

  return {
    ok: true,
    at: Date.now(),
    chainId,
    tokenId: BETA_REWARD_TOKEN_ID,
    tableReady: true,
    totals: emptyTotals,
    recipients,
    batches,
    rows,
  };
}
