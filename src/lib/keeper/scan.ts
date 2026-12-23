import { getAbiItem } from "viem";
import { getPublicClient, readChainTime } from "@/lib/onchain/reads";
import { addressOf, deployBlock } from "@/lib/onchain/addresses";
import { wordsAbi, stakingAbi } from "@/lib/onchain/abis";
import { madeOrder } from "@/lib/cardFacts";
import type { KeeperWord } from "./shares";

/**
 * The keeper's world-scan: EVERY claimed word's reward-relevant state, not one player's.
 *
 * Same derivations as reads.ts's per-player readOwnedWords — beneficial owner is the staker for
 * staked words else the holder, lastFed 0 means freshly-claimed not infinitely-starving, escrow
 * case read letter by letter because the struct has no getter — but keyed off the global Claimed
 * event stream. Dissolved words drop out via the allowFailure ownerOf (it reverts for burned
 * tokens), exactly like the player scan.
 */

const ZERO = "0x0000000000000000000000000000000000000000";

// From the generated ABI, never a hand copy: a copy kept `bool uppercase` after Claimed changed to
// `uint8 upperMask` (decisions.md #17), and a log filter on the old signature matches nothing.
const CLAIMED_EVENT = getAbiItem({ abi: wordsAbi, name: "Claimed" });

/** Every `Claimed` event since deploy (a word claimed again after a dissolve has more than one). */
function readClaimed() {
  return getPublicClient().getLogs({ address: addressOf("words"), event: CLAIMED_EVENT, fromBlock: deployBlock(), toBlock: "latest" });
}

/** Every word's card number from its claims (lib/cardFacts `madeOrder`): #1 is the first word made. */
function numbersOf(claimed: Awaited<ReturnType<typeof readClaimed>>): Record<string, number> {
  return madeOrder(claimed.map((l) => ({ word: String(l.args.word), block: l.blockNumber, index: l.logIndex })));
}

/** Every word's card number, read on its own (the back picture needs no more than this). */
export async function readMadeOrder(): Promise<Record<string, number>> {
  return numbersOf(await readClaimed());
}

export interface AllWordsScan {
  words: KeeperWord[];
  /** Every distinct UPPERCASE word ever claimed by each lowercase wallet (even if later sold/dissolved). */
  claimedEver: Record<string, string[]>;
  /** Earliest block number each lowercase wallet claimed a word at (for launch-week Lexi OG). */
  firstClaimBlock: Record<string, bigint>;
}

export async function scanAllWordsWithHistory(): Promise<AllWordsScan> {
  const words = addressOf("words");
  const staking = addressOf("staking");
  const client = getPublicClient();

  const [claimed, now] = await Promise.all([readClaimed(), readChainTime()]);
  const numbers = numbersOf(claimed);

  const wordById = new Map<string, string>();
  const claimedSetByOwner = new Map<string, Set<string>>();
  const firstClaimBlock: Record<string, bigint> = {};
  for (const l of claimed) {
    const word = String(l.args.word).toUpperCase();
    wordById.set(String(l.args.tokenId), word);
    const owner = String(l.args.owner ?? "").toLowerCase();
    if (owner && owner !== ZERO) {
      let s = claimedSetByOwner.get(owner);
      if (!s) {
        s = new Set();
        claimedSetByOwner.set(owner, s);
      }
      s.add(word);
      if (l.blockNumber != null) {
        const prev = firstClaimBlock[owner];
        if (prev === undefined || l.blockNumber < prev) firstClaimBlock[owner] = l.blockNumber;
      }
    }
  }
  const claimedEver: Record<string, string[]> = {};
  for (const [owner, set] of claimedSetByOwner) claimedEver[owner] = [...set];

  const ids = [...wordById.keys()].map(BigInt);
  if (ids.length === 0) return { words: [], claimedEver, firstClaimBlock };

  const ownership = await client.multicall({
    allowFailure: true, // ownerOf REVERTS for dissolved words — they simply drop out
    contracts: ids.flatMap((id) => [
      { address: staking, abi: stakingAbi, functionName: "stakerOf" as const, args: [id] },
      { address: words, abi: wordsAbi, functionName: "ownerOf" as const, args: [id] },
    ]),
  });

  const live: { id: bigint; owner: `0x${string}`; staked: boolean }[] = [];
  ids.forEach((id, i) => {
    const staker = ownership[i * 2];
    const owner = ownership[i * 2 + 1];
    const stakerAddr = staker.status === "success" ? String(staker.result) : ZERO;
    const ownerAddr = owner.status === "success" ? String(owner.result) : ZERO;
    if (stakerAddr !== ZERO) live.push({ id, owner: stakerAddr.toLowerCase() as `0x${string}`, staked: true });
    else if (ownerAddr !== ZERO) live.push({ id, owner: ownerAddr.toLowerCase() as `0x${string}`, staked: false });
  });
  if (live.length === 0) return { words: [], claimedEver, firstClaimBlock };

  const detail = await client.multicall({
    allowFailure: false,
    contracts: live.flatMap(({ id }) => [
      { address: words, abi: wordsAbi, functionName: "prestigeLevel" as const, args: [id] },
      { address: staking, abi: stakingAbi, functionName: "lastFed" as const, args: [id] },
      ...Array.from({ length: 5 }, (_, pos) => ({
        address: words,
        abi: wordsAbi,
        functionName: "escrowLetter" as const,
        args: [id, pos],
      })),
    ]),
  });

  const PER = 7;
  const mapped: KeeperWord[] = live.map(({ id, owner, staked }, i) => {
    const base = i * PER;
    const lastFed = Number(detail[base + 1]);
    const upper = Array.from({ length: 5 }, (_, pos) => {
      const r = detail[base + 2 + pos] as unknown as readonly [number, boolean];
      return Boolean(r[1]);
    });
    // One quantity, two resolutions: days for the share math (what the contracts count), seconds
    // for the hunger warning (which needs the remainder flooring discards). Derived from the same
    // number so they cannot drift.
    const secondsUnfed = lastFed === 0 ? 0 : Math.max(0, now - lastFed);
    const word = wordById.get(String(id)) ?? "?????";
    return {
      tokenId: id,
      word,
      number: numbers[word],
      owner,
      staked,
      secondsUnfed,
      daysUnfed: Math.floor(secondsUnfed / 86_400),
      prestigeLevel: Number(detail[base]),
      upperAll: upper.every(Boolean),
      upper,
      raised: upper.filter(Boolean).length,
    };
  });

  return { words: mapped, claimedEver, firstClaimBlock };
}

export async function scanAllWords(): Promise<KeeperWord[]> {
  return (await scanAllWordsWithHistory()).words;
}
