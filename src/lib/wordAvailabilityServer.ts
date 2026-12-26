/**
 * Server-side live word availability reader for `/`, `/s/[text]`, and `/api/dictionary/word?live=1`.
 *
 * Uses live `Words.exists(tokenId)` so an RPC error or timeout always returns `null` (unknown)
 * rather than falsely reporting an owned word as unclaimed ("Unknown is not 'no'"). Never runs on
 * undeployed/practice environments, and callers must check held-back sets before invoking this.
 */
import { addressOf, isSuiteDeployed } from "@/lib/onchain/addresses";
import { wordsAbi } from "@/lib/onchain/abis";
import { getPublicClient } from "@/lib/onchain/reads";
import { tokenIdOf } from "@/lib/onchain/tokenId";
import { orThrowAfter } from "@/lib/onchain/traceSend";
import { worldSoon, type WorldNow } from "@/lib/worldSnapshot";
import { readWordBoard, type BoardListing } from "@/lib/market/wordBoard";
import { shortWallet, type WordAvailability } from "./wordAvailability";

const ZERO_ADDR = "0x0000000000000000000000000000000000000000";
const WEI = 10n ** 18n;

function buildOwned(
  word: string,
  ownerAddr: string,
  world: WorldNow | null,
  listing: BoardListing | undefined,
): WordAvailability {
  const raw = ownerAddr.toLowerCase();
  const account = world ? world.accountOf(raw) : raw;
  const face = world?.body.profiles?.[raw] ?? world?.body.profiles?.[account];
  const ownerLabel = face?.username ? `@${face.username}` : shortWallet(account);
  const number = world?.body.numbers?.[word] ?? null;
  let salePriceWord: number | null = null;
  if (listing) {
    try {
      salePriceWord = Number(BigInt(listing.priceWei) / WEI);
    } catch {
      salePriceWord = null;
    }
  }
  return {
    state: "owned",
    ownerLabel,
    collectorSlug: account,
    number,
    salePriceWord,
  };
}

/**
 * Live ownership + Market status for one offered dictionary word, or `null` when undeployed or
 * unreadable within `timeoutMs`.
 */
export async function readWordAvailability(word: string, timeoutMs = 1_500): Promise<WordAvailability | null> {
  if (!isSuiteDeployed()) return null;
  const W = word.trim().toUpperCase();
  if (!/^[A-Z]{5}$/.test(W)) return null;

  const client = getPublicClient();
  const wordsAddr = addressOf("words");
  const tokenId = tokenIdOf(W);

  let exists: boolean;
  try {
    exists = await orThrowAfter(
      client.readContract({
        address: wordsAddr,
        abi: wordsAbi,
        functionName: "exists",
        args: [tokenId],
      }) as Promise<boolean>,
      timeoutMs,
    );
  } catch {
    return null;
  }

  if (!exists) return { state: "unclaimed" };

  const [world, board] = await Promise.all([
    worldSoon(timeoutMs).catch(() => null),
    orThrowAfter(readWordBoard(Math.floor(Date.now() / 1000)), timeoutMs).catch(() => null),
  ]);

  const listing = board?.listings.find((l) => l.word === W);
  let ownerAddr = listing?.maker ?? world?.body.owners?.[W] ?? null;

  if (!ownerAddr) {
    try {
      const liveOwner = await orThrowAfter(
        client.readContract({
          address: wordsAddr,
          abi: wordsAbi,
          functionName: "ownerOf",
          args: [tokenId],
        }) as Promise<string>,
        timeoutMs,
      );
      if (typeof liveOwner === "string" && liveOwner.toLowerCase() !== ZERO_ADDR) {
        ownerAddr = liveOwner;
      }
    } catch {
      return null;
    }
  }

  if (!ownerAddr) return null;
  return buildOwned(W, ownerAddr, world, listing);
}

/**
 * Live ownership + Market status for a small batch of offered words (e.g., landing page examples).
 * Uses one multicall for `Words.exists` plus warm world & Market snapshots. Returns `null` when
 * undeployed or the live check fails; omits any single word whose read failed.
 */
export async function readWordAvailabilityBatch(
  words: readonly string[],
  timeoutMs = 2_000,
): Promise<Record<string, WordAvailability> | null> {
  if (!isSuiteDeployed()) return null;
  const unique = [...new Set(words.map((w) => w.trim().toUpperCase()).filter((w) => /^[A-Z]{5}$/.test(w)))];
  if (unique.length === 0) return {};

  const client = getPublicClient();
  const wordsAddr = addressOf("words");

  let existsResults: readonly { status: string; result?: unknown }[];
  try {
    existsResults = await orThrowAfter(
      client.multicall({
        allowFailure: true,
        contracts: unique.map((w) => ({
          address: wordsAddr,
          abi: wordsAbi,
          functionName: "exists" as const,
          args: [tokenIdOf(w)],
        })),
      }),
      timeoutMs,
    );
  } catch {
    return null;
  }

  const anyClaimed = existsResults.some((r) => r.status === "success" && r.result === true);
  const [world, board] = anyClaimed
    ? await Promise.all([
        worldSoon(timeoutMs).catch(() => null),
        orThrowAfter(readWordBoard(Math.floor(Date.now() / 1000)), timeoutMs).catch(() => null),
      ])
    : [null, null];

  const listingByWord = new Map((board?.listings ?? []).map((l) => [l.word, l]));
  const out: Record<string, WordAvailability> = {};
  for (let i = 0; i < unique.length; i++) {
    const res = existsResults[i];
    if (res?.status !== "success" || typeof res.result !== "boolean") continue;
    const w = unique[i];
    if (!res.result) {
      out[w] = { state: "unclaimed" };
      continue;
    }
    const listing = listingByWord.get(w);
    const ownerAddr = listing?.maker ?? world?.body.owners?.[w] ?? null;
    if (!ownerAddr) continue; // live snapshot missed a brand-new claim: leave unknown rather than guess
    out[w] = buildOwned(w, ownerAddr, world, listing);
  }
  return out;
}
