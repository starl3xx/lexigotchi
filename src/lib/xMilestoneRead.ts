/**
 * Onchain snapshot reader for automated @lexigotchi milestone posts (`/api/cron/x-posts`).
 *
 * Reads live activity from public contract events (`Letters.Revealed`, `Words.Claimed`,
 * `FeeRouter.Routed`, `Prestige.PrestigeSucceeded`) plus `FeeRouter.jackpotBalance` at one
 * consistent block tip via `getLogsAdaptive`, bounded by a timeout so a slow RPC never stalls
 * the X cron job. Returns `null` when undeployed or when core activity logs cannot be read.
 */
import { getAbiItem } from "viem";
import { WORDS } from "./dictionary";
import { feeRouterAbi, lettersAbi, prestigeAbi, wordsAbi } from "./onchain/abis";
import { addressOf, deployBlock, isSuiteDeployed } from "./onchain/addresses";
import { tallyLandingActivity } from "./onchain/landingStats";
import { getLogsAdaptive } from "./onchain/logs";
import { getPublicClient, readFeeBuckets } from "./onchain/reads";
import { orThrowAfter } from "./onchain/traceSend";
import { heldNow } from "./sets/server";
import type { MilestoneSnapshot } from "./xMilestones";

const LETTERS_REVEALED = getAbiItem({ abi: lettersAbi, name: "Revealed" });
const WORD_CLAIMED = getAbiItem({ abi: wordsAbi, name: "Claimed" });
const FEE_ROUTED = getAbiItem({ abi: feeRouterAbi, name: "Routed" });
const PRESTIGE_SUCCEEDED = getAbiItem({ abi: prestigeAbi, name: "PrestigeSucceeded" });

const READ_TIMEOUT_MS = 18_000;
const WORD_UNIT = 10n ** 18n;

async function readSnapshotNow(): Promise<MilestoneSnapshot | null> {
  if (!isSuiteDeployed()) return null;
  const client = getPublicClient();
  const fromBlock = deployBlock();
  const latest = await client.getBlockNumber();
  if (latest < fromBlock) return null;

  // Core counts (packs, letters, words) must succeed together at the same tip.
  const [revealedLogs, claimedLogs] = await Promise.all([
    getLogsAdaptive(client, {
      address: addressOf("letters"),
      event: LETTERS_REVEALED,
      fromBlock,
      toBlock: latest,
    }),
    getLogsAdaptive(client, {
      address: addressOf("words"),
      event: WORD_CLAIMED,
      fromBlock,
      toBlock: latest,
    }),
  ]);

  const counts = tallyLandingActivity(
    revealedLogs.map((l) => ({ letterIds: l.args.letterIds })),
    claimedLogs.length,
  );

  // Map tokenId -> UPPERCASE word so PrestigeSucceeded events resolve cleanly to their word.
  const tokenWords = new Map<bigint, string>();
  const uniqueWords = new Set<string>();
  for (const log of claimedLogs) {
    const id = log.args.tokenId;
    const raw = log.args.word;
    if (typeof raw === "string" && raw.length > 0) {
      const upper = raw.toUpperCase();
      uniqueWords.add(upper);
      if (typeof id === "bigint") tokenWords.set(id, upper);
    }
  }

  // Optional secondary tracks: if any single read fails, leave only that field null rather than
  // blocking core pack/word milestones.
  const [routedRes, bucketsRes, prestigeRes, heldRes] = await Promise.allSettled([
    getLogsAdaptive(client, {
      address: addressOf("feeRouter"),
      event: FEE_ROUTED,
      fromBlock,
      toBlock: latest,
    }),
    readFeeBuckets(),
    getLogsAdaptive(client, {
      address: addressOf("prestige"),
      event: PRESTIGE_SUCCEEDED,
      fromBlock,
      toBlock: latest,
    }),
    heldNow(),
  ]);

  let wordBurned: number | null = null;
  if (routedRes.status === "fulfilled") {
    let totalBurnWei = 0n;
    for (const log of routedRes.value) {
      if (typeof log.args.toBurn === "bigint") totalBurnWei += log.args.toBurn;
    }
    wordBurned = Number(totalBurnWei / WORD_UNIT);
  }

  const jackpotPot = bucketsRes.status === "fulfilled" ? bucketsRes.value.jackpot : null;

  let firstGildedWord: string | null = null;
  let firstHoloWord: string | null = null;
  if (prestigeRes.status === "fulfilled") {
    const ordered = [...prestigeRes.value].sort((a, b) => {
      const ba = a.blockNumber ?? 0n;
      const bb = b.blockNumber ?? 0n;
      if (ba !== bb) return ba < bb ? -1 : 1;
      return (a.logIndex ?? 0) - (b.logIndex ?? 0);
    });
    for (const log of ordered) {
      const id = log.args.tokenId;
      const lvl = Number(log.args.newLevel ?? 0);
      if (typeof id !== "bigint") continue;
      const w = tokenWords.get(id);
      if (!w) continue;
      if (!firstGildedWord && lvl >= 1) firstGildedWord = w;
      if (!firstHoloWord && lvl >= 5) firstHoloWord = w;
      if (firstGildedWord && firstHoloWord) break;
    }
  }

  const held = heldRes.status === "fulfilled" ? heldRes.value : null;
  const openWords = held ? Math.max(0, WORDS.length - held.size) : null;

  return {
    packsOpened: counts.packsOpened,
    lettersMinted: counts.lettersMinted,
    wordsClaimed: uniqueWords.size > 0 ? uniqueWords.size : counts.wordsClaimed,
    openWords,
    wordBurned,
    jackpotPot,
    firstGildedWord,
    firstHoloWord,
  };
}

export async function readMilestoneSnapshot(): Promise<MilestoneSnapshot | null> {
  try {
    return await orThrowAfter(readSnapshotNow(), READ_TIMEOUT_MS);
  } catch (err) {
    console.warn("[cron/x-posts] milestone snapshot unread:", String(err instanceof Error ? err.message : err).slice(0, 160));
    return null;
  }
}
