/**
 * Onchain snapshot reader for automated @lexigotchi milestone posts (`/api/cron/x-posts`).
 *
 * Reads live activity from public contract events (`Letters.Revealed`, `Words.Claimed`,
 * `Words.Dissolved`, `FeeRouter.Routed`, `Prestige.PrestigeSucceeded`) plus
 * `FeeRouter.jackpotBalance` at one consistent block tip via `getLogsAdaptive`.
 *
 * Core pack/word reads and each optional secondary read carry independent timeouts so a slow
 * optional read leaves only that field `null` without discarding core pack/word counts.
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
const WORD_DISSOLVED = getAbiItem({ abi: wordsAbi, name: "Dissolved" });
const FEE_ROUTED = getAbiItem({ abi: feeRouterAbi, name: "Routed" });
const PRESTIGE_SUCCEEDED = getAbiItem({ abi: prestigeAbi, name: "PrestigeSucceeded" });

const CORE_TIMEOUT_MS = 10_000;
const SECONDARY_TIMEOUT_MS = 6_000;
const WORD_UNIT = 10n ** 18n;

function compareLogOrder(a: { blockNumber?: bigint | null; logIndex?: number | null }, b: { blockNumber?: bigint | null; logIndex?: number | null }): number {
  const ba = a.blockNumber ?? 0n;
  const bb = b.blockNumber ?? 0n;
  if (ba !== bb) return ba < bb ? -1 : 1;
  return (a.logIndex ?? 0) - (b.logIndex ?? 0);
}

/**
 * Compute currently owned words by replaying `Claimed` and `Dissolved` events in chain order
 * (a dissolved word leaves the live set unless claimed again later). Pure, so tests can pin it.
 */
export function liveClaimedWords(
  claimed: readonly { tokenId?: bigint; word?: string; blockNumber?: bigint | null; logIndex?: number | null }[],
  dissolved: readonly { tokenId?: bigint; word?: string; blockNumber?: bigint | null; logIndex?: number | null }[],
): { liveWords: Set<string>; tokenWords: Map<bigint, string> } {
  const tokenWords = new Map<bigint, string>();
  const events: Array<{ kind: "claim" | "dissolve"; word: string; blockNumber?: bigint | null; logIndex?: number | null }> = [];
  for (const log of claimed) {
    if (typeof log.word === "string" && log.word.length > 0) {
      const upper = log.word.toUpperCase();
      if (typeof log.tokenId === "bigint") tokenWords.set(log.tokenId, upper);
      events.push({ kind: "claim", word: upper, blockNumber: log.blockNumber, logIndex: log.logIndex });
    }
  }
  for (const log of dissolved) {
    if (typeof log.word === "string" && log.word.length > 0) {
      events.push({ kind: "dissolve", word: log.word.toUpperCase(), blockNumber: log.blockNumber, logIndex: log.logIndex });
    } else if (typeof log.tokenId === "bigint") {
      const w = tokenWords.get(log.tokenId);
      if (w) events.push({ kind: "dissolve", word: w, blockNumber: log.blockNumber, logIndex: log.logIndex });
    }
  }
  events.sort(compareLogOrder);
  const liveWords = new Set<string>();
  for (const ev of events) {
    if (ev.kind === "claim") liveWords.add(ev.word);
    else liveWords.delete(ev.word);
  }
  return { liveWords, tokenWords };
}

export async function readMilestoneSnapshot(): Promise<MilestoneSnapshot | null> {
  if (!isSuiteDeployed()) return null;
  const client = getPublicClient();
  const fromBlock = deployBlock();

  let latest: bigint;
  let revealedLogs;
  let claimedLogs;
  let dissolvedLogs;
  try {
    const core = await orThrowAfter(
      (async () => {
        const tip = await client.getBlockNumber();
        if (tip < fromBlock) return null;
        const [revealed, claimed, dissolved] = await Promise.all([
          getLogsAdaptive(client, {
            address: addressOf("letters"),
            event: LETTERS_REVEALED,
            fromBlock,
            toBlock: tip,
          }),
          getLogsAdaptive(client, {
            address: addressOf("words"),
            event: WORD_CLAIMED,
            fromBlock,
            toBlock: tip,
          }),
          getLogsAdaptive(client, {
            address: addressOf("words"),
            event: WORD_DISSOLVED,
            fromBlock,
            toBlock: tip,
          }),
        ]);
        return { tip, revealed, claimed, dissolved };
      })(),
      CORE_TIMEOUT_MS,
    );
    if (!core) return null;
    latest = core.tip;
    revealedLogs = core.revealed;
    claimedLogs = core.claimed;
    dissolvedLogs = core.dissolved;
  } catch (err) {
    console.warn("[cron/x-posts] milestone core reads failed:", String(err instanceof Error ? err.message : err).slice(0, 160));
    return null;
  }

  const counts = tallyLandingActivity(
    revealedLogs.map((l) => ({ letterIds: l.args.letterIds })),
    claimedLogs.length,
  );
  const { liveWords, tokenWords } = liveClaimedWords(
    claimedLogs.map((l) => ({ tokenId: l.args.tokenId, word: l.args.word, blockNumber: l.blockNumber, logIndex: l.logIndex })),
    dissolvedLogs.map((l) => ({ tokenId: l.args.tokenId, word: l.args.word, blockNumber: l.blockNumber, logIndex: l.logIndex })),
  );

  // Each secondary track has its own timeout inside allSettled so a single slow optional read
  // drops only that field and never discards core pack/word counts.
  const [routedRes, bucketsRes, prestigeRes, heldRes] = await Promise.allSettled([
    orThrowAfter(
      getLogsAdaptive(client, {
        address: addressOf("feeRouter"),
        event: FEE_ROUTED,
        fromBlock,
        toBlock: latest,
      }),
      SECONDARY_TIMEOUT_MS,
    ),
    orThrowAfter(readFeeBuckets(), SECONDARY_TIMEOUT_MS),
    orThrowAfter(
      getLogsAdaptive(client, {
        address: addressOf("prestige"),
        event: PRESTIGE_SUCCEEDED,
        fromBlock,
        toBlock: latest,
      }),
      SECONDARY_TIMEOUT_MS,
    ),
    orThrowAfter(heldNow(), SECONDARY_TIMEOUT_MS),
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
    const ordered = [...prestigeRes.value].sort(compareLogOrder);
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
    wordsClaimed: liveWords.size,
    openWords,
    wordBurned,
    jackpotPot,
    firstGildedWord,
    firstHoloWord,
  };
}
