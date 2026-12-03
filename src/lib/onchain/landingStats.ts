/**
 * Live onchain activity counts for the landing page's social-proof strip:
 * letters collected, packs opened, and words spelled.
 *
 * Derived directly from public contract events (`Letters.Revealed` and `Words.Claimed`) at a single
 * block tip via `getLogsAdaptive`, cached for 60 seconds (`unstable_cache`), and guarded by a
 * bounded timeout + stale-while-error fallback so a slow or failing RPC never stalls or breaks `/`.
 *
 * Returns `null` when the contract suite is not deployed on the active network (e.g. practice mode
 * or pre-mainnet). The UI additionally checks `hasEnoughLandingStats` so resets or launch minute 1
 * never render zeros or tiny counts.
 */
import { unstable_cache } from "next/cache";
import { getAbiItem } from "viem";
import { lettersAbi, wordsAbi } from "./abis";
import { addressOf, deployBlock, isSuiteDeployed } from "./addresses";
import { getLogsAdaptive } from "./logs";
import { NETWORK } from "./network";
import { getPublicClient } from "./reads";
import { orThrowAfter } from "./traceSend";

/** Letters in a pack (`Letters.PACK_SIZE`). Single dailies emit 1; packs emit 5. */
export const PACK_SIZE = 5;

/**
 * Minimum counts before the strip renders on `/`. Keeps resets and launch minute 1 clean so the
 * quotes stand on their own until real activity has accumulated.
 */
export const LANDING_STATS_FLOOR = {
  lettersMinted: 25,
  packsOpened: 5,
  wordsClaimed: 5,
} as const;

export interface LandingActivityStats {
  /** Total lowercase letters minted from packs and dailies (`Letters.Revealed`). */
  lettersMinted: number;
  /** Total five-letter packs opened (`Letters.Revealed` with >= PACK_SIZE letters). */
  packsOpened: number;
  /** Total words spelled (`Words.Claimed` events since deploy). */
  wordsClaimed: number;
  /** True on a testnet (e.g. Base Sepolia), false on Base mainnet. */
  isTestnet: boolean;
  /** Human network name ("Base" or "Base Sepolia"). */
  networkName: string;
}

/** Tally letters and packs from `Letters.Revealed` logs alongside total `Words.Claimed` count. Pure. */
export function tallyLandingActivity(
  revealed: readonly { letterIds?: readonly unknown[] }[],
  claimedCount: number,
): Pick<LandingActivityStats, "lettersMinted" | "packsOpened" | "wordsClaimed"> {
  let lettersMinted = 0;
  let packsOpened = 0;
  for (const r of revealed) {
    const n = r.letterIds?.length ?? 0;
    if (n <= 0) continue;
    lettersMinted += n;
    if (n >= PACK_SIZE) packsOpened += 1;
  }
  return {
    lettersMinted,
    packsOpened,
    wordsClaimed: Math.max(0, Math.floor(claimedCount)),
  };
}

/** True only once all three counters clear their display floors. */
export function hasEnoughLandingStats(
  stats: Pick<LandingActivityStats, "lettersMinted" | "packsOpened" | "wordsClaimed"> | null | undefined,
): stats is Pick<LandingActivityStats, "lettersMinted" | "packsOpened" | "wordsClaimed"> {
  if (!stats) return false;
  return (
    stats.lettersMinted >= LANDING_STATS_FLOOR.lettersMinted &&
    stats.packsOpened >= LANDING_STATS_FLOOR.packsOpened &&
    stats.wordsClaimed >= LANDING_STATS_FLOOR.wordsClaimed
  );
}

const LETTERS_REVEALED = getAbiItem({ abi: lettersAbi, name: "Revealed" });
const WORD_CLAIMED = getAbiItem({ abi: wordsAbi, name: "Claimed" });

const READ_TIMEOUT_MS = 6_000;
const STALE_OK_MS = 15 * 60_000;

let lastGood: { at: number; key: string; stats: LandingActivityStats } | null = null;

/** Uncached onchain read of landing activity stats at one consistent block tip. */
export async function readLandingActivityStats(): Promise<LandingActivityStats | null> {
  if (!isSuiteDeployed()) return null;
  const client = getPublicClient();
  const fromBlock = deployBlock();
  const latest = await client.getBlockNumber();
  if (latest < fromBlock) return null;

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

  return {
    ...counts,
    isTestnet: NETWORK.isTestnet,
    networkName: NETWORK.name,
  };
}

const CACHE_KEY_PARTS = [
  "landing-stats-v1",
  NETWORK.key,
  isSuiteDeployed() ? String(deployBlock()) : "undeployed",
];
const CACHE_SCOPE = CACHE_KEY_PARTS.join(":");

async function readSafe(): Promise<LandingActivityStats | null> {
  if (!isSuiteDeployed()) return null;
  try {
    const stats = await orThrowAfter(readLandingActivityStats(), READ_TIMEOUT_MS);
    if (stats) {
      lastGood = { at: Date.now(), key: CACHE_SCOPE, stats };
    }
    return stats;
  } catch (err) {
    console.error("[landing-stats] read failed:", (err as Error).message?.slice(0, 200));
    if (lastGood && lastGood.key === CACHE_SCOPE && Date.now() - lastGood.at < STALE_OK_MS) {
      return lastGood.stats;
    }
    return null;
  }
}

/**
 * Live activity stats for `/`, cached for 60 seconds. Never throws; returns `null` when undeployed
 * or unreachable with no recent cached reading.
 */
export const landingStats = unstable_cache(readSafe, CACHE_KEY_PARTS, { revalidate: 60 });
