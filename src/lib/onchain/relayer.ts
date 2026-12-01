/**
 * The server finishes a roll or an ascension attempt: it sends the reveal itself, so the player
 * confirms ONE transaction (the paid commit) and learns the result from the game, not from a wallet
 * prompt in the middle of it.
 *
 * Why (decisions.md #14): a roll's reveal was the player's second transaction, and the wallet's
 * simulation showed "+NFT" for a hit and nothing for a miss before the game's animation played.
 * Ascension had the same second prompt, landing while the word's letters stood with their eyes shut
 * (decisions.md #36 named this as its follow-up). `Rolls.reveal` and `Prestige.reveal` are both
 * permissionless (the signature binds the commit's owner and outcome, and the outcome is fixed per
 * commitId), so anyone may relay them; this is the game doing so.
 *
 * A pack's reveal is relayed the same way (decisions.md #49): `Letters.reveal` checks the signer's
 * signature and mints to the commit's stored buyer, whoever calls it. A pack was the last purchase
 * with a second wallet prompt, and that prompt's data named the five letters before the game had
 * shown them. The free daily letter is NOT relayed when its commit and reveal ride one send
 * (the bundle in /api/mint/free-daily): that is one confirmation already.
 *
 * Every relayed write carries the builder code (ERC-8021 `dataSuffix`), like the keeper's: it is
 * an app write (tests/no-write-bypass.test.ts holds this file to that).
 *
 * The key is its OWN hot key (RELAYER_PRIVATE_KEY), never the keeper's: the keeper cron assumes
 * one key, one nonce. Serverless instances share nothing in memory, so two reveals at once can
 * race for a nonce; a nonce error is retried with a fresh pending nonce. A repeat request for the
 * same commit on the same instance reuses the first send (`inflight`); across instances a rare
 * duplicate reverts on chain (AlreadyRevealed) and costs a fraction of a cent.
 */
import { createWalletClient, decodeEventLog, encodeFunctionData, publicActions, type Hash, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ACTIVE_CHAIN } from "./chain";
import { rpcTransport } from "./transport";
import { BUILDER_DATA_SUFFIX } from "./builderCode";
import { lettersAbi, prestigeAbi, rollsAbi, wordsAbi } from "./abis";
import { addressOf } from "./addresses";
import { lettersRevealOutcome, prestigeRevealOutcome, rollRevealOutcomes } from "./relayOutcome";
import { MULTICALL3, multicall3Abi } from "@/lib/keeper/payout";

/**
 * What happened to a relayed reveal.
 * - `mined`: on chain. The outcome is read from the reveal's own event, so it is exact even when a
 *   signed success no longer applied (that reveal emits the "failed" event with pity unchanged).
 * - `pending`: broadcast, not mined within the wait. Never fall back to the player's wallet here:
 *   that reveal would revert once ours lands.
 * - `reverted`: mined but reverted (another reveal of this commit won a race). The chain has it.
 * - `unavailable`: nothing was broadcast (no key, no funds, the send was refused). The caller hands
 *   the player the signature and their wallet sends it, as before relaying existed.
 */
type Unmined = { kind: "pending"; txHash: Hash } | { kind: "reverted"; txHash: Hash } | { kind: "unavailable"; reason: string };

export type RollRelay = { kind: "mined"; txHash: Hash; success: boolean; pity: number } | Unmined;

/**
 * A round's relayed reveals (decisions.md #94), all in one transaction. `mined` carries each
 * commit's outcome from its own event, keyed by commit id; a commit with NO outcome there had its
 * call fail inside the batch (another request revealed it first), so the chain holds its result
 * and nobody may send it again.
 */
export type RollsRelay = { kind: "mined"; txHash: Hash; outcomes: Map<string, { success: boolean; pity: number }> } | Unmined;

/** One reveal of a round, as the route signed it. */
export interface RollRevealItem {
  commitId: bigint;
  success: boolean;
  signature: Hex;
}

/**
 * An ascension's relayed reveal. `mined` carries where the reveal left the word: its stage and its
 * misses in a row. `level` is null when the one thing the event doesn't say (the level after a
 * "failed" reveal) couldn't be read at the reveal's block; the game then reads it itself.
 */
export type PrestigeRelay = { kind: "mined"; txHash: Hash; success: boolean; level: number | null; pity: number } | Unmined;

/**
 * A pack's (or a daily letter's) relayed reveal. `mined` carries the letters the reveal MINTED, from
 * its own `Revealed` event: each one's alphabet index, never the draw that was signed.
 */
export type LettersRelay = { kind: "mined"; txHash: Hash; letterIndexes: number[] } | Unmined;

/** How long the route waits for the reveal to be mined. Base makes a block every 2 s. */
export const RELAY_WAIT_MS = 20_000;

const NONCE_RACE = /nonce too low|nonce has already been used|replacement transaction underpriced|already known/i;
/**
 * Sends in flight, by contract AND commit: "roll:7", "prestige:7", and "letters:7" are different
 * commits (each contract counts its own), and one key for all would answer one with another's result.
 */
const inflight = new Map<string, Promise<RollRelay | RollsRelay | PrestigeRelay | LettersRelay>>();

export function relayerConfigured(): boolean {
  return !!process.env.RELAYER_PRIVATE_KEY;
}

/** One send per (contract, commit) at a time on this instance; repeats get the first one's answer. */
function once<T extends RollRelay | RollsRelay | PrestigeRelay | LettersRelay>(key: string, send: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;
  const p = send().finally(() => {
    // Keep answering repeats for a minute, then forget: by then the chain says `revealed`.
    setTimeout(() => inflight.delete(key), 60_000);
  });
  inflight.set(key, p);
  return p;
}

/** Send `Rolls.reveal(commitId, success, signature)` from the relayer key and wait for it. */
export function relayRollReveal(commitId: bigint, success: boolean, signature: Hex): Promise<RollRelay> {
  return once(`roll:${commitId}`, () => sendRollReveal(commitId, success, signature));
}

/**
 * Send a round's reveals (decisions.md #94) from the relayer key in ONE transaction, and wait for
 * it: Multicall3's aggregate3 with `allowFailure`, so a reveal that can't land never stops the
 * rest. One transaction, not one per letter: the route holds the request while it waits, and
 * several sends from one key at once would race for its nonce. `Rolls.reveal` is permissionless,
 * so Multicall3 calling it is the same as the relayer calling it.
 */
export function relayRollReveals(items: readonly RollRevealItem[]): Promise<RollsRelay> {
  return once(`rolls:${items.map((i) => String(i.commitId)).join(",")}`, () => sendRollReveals(items));
}

/** Send `Prestige.reveal(commitId, success, signature)` from the relayer key and wait for it. */
export function relayPrestigeReveal(commitId: bigint, success: boolean, signature: Hex): Promise<PrestigeRelay> {
  return once(`prestige:${commitId}`, () => sendPrestigeReveal(commitId, success, signature));
}

/** Send `Letters.reveal(commitId, letterIndexes, signature)` from the relayer key and wait for it. */
export function relayLettersReveal(commitId: bigint, letterIndexes: readonly number[], signature: Hex): Promise<LettersRelay> {
  return once(`letters:${commitId}`, () => sendLettersReveal(commitId, letterIndexes, signature));
}

function relayerClient(pk: string) {
  return createWalletClient({
    account: privateKeyToAccount(pk as Hex),
    chain: ACTIVE_CHAIN,
    // rpcTransport, never bare http(): the Alchemy key's domain allowlist rejects originless calls.
    transport: rpcTransport(process.env.NEXT_PUBLIC_RPC_URL || undefined),
  }).extend(publicActions);
}

/**
 * Broadcast one reveal (a nonce race is retried with a fresh pending nonce), then wait for its
 * receipt. `write` is the contract call; it is passed in so each write stays in the function that
 * names its contract, with its builder suffix beside it (the test that counts them reads this file
 * as text, so the call is not spelled out here).
 */
async function broadcast(
  w: ReturnType<typeof relayerClient>,
  write: () => Promise<Hash>,
): Promise<Unmined | { kind: "landed"; txHash: Hash; receipt: Awaited<ReturnType<typeof w.waitForTransactionReceipt>> }> {
  let hash: Hash | undefined;
  for (let attempt = 0; !hash; attempt++) {
    try {
      hash = await write();
    } catch (err) {
      const msg = String((err as Error)?.message ?? err);
      if (attempt < 2 && NONCE_RACE.test(msg)) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
        continue;
      }
      // Never the raw error: it can quote the RPC URL, and that URL carries the provider key.
      return { kind: "unavailable", reason: /insufficient funds/i.test(msg) ? "relayer_unfunded" : "send_failed" };
    }
  }
  let receipt;
  try {
    receipt = await w.waitForTransactionReceipt({ hash, timeout: RELAY_WAIT_MS });
  } catch {
    return { kind: "pending", txHash: hash };
  }
  if (receipt.status !== "success") return { kind: "reverted", txHash: hash };
  return { kind: "landed", txHash: hash, receipt };
}

async function sendRollReveal(commitId: bigint, success: boolean, signature: Hex): Promise<RollRelay> {
  const pk = process.env.RELAYER_PRIVATE_KEY;
  if (!pk) return { kind: "unavailable", reason: "no_relayer" };
  const rolls = addressOf("rolls");
  const w = relayerClient(pk);
  const sent = await broadcast(w, () =>
    w.writeContract({
      dataSuffix: BUILDER_DATA_SUFFIX, // ERC-8021: the relayer's writes are app writes too
      address: rolls,
      abi: rollsAbi,
      functionName: "reveal",
      args: [commitId, success, signature],
    }),
  );
  if (sent.kind !== "landed") return sent;

  for (const log of sent.receipt.logs) {
    if (log.address.toLowerCase() !== rolls.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: rollsAbi, data: log.data, topics: log.topics });
      if (ev.eventName === "RollSucceeded") return { kind: "mined", txHash: sent.txHash, success: true, pity: 0 };
      if (ev.eventName === "RollFailed") {
        const args = ev.args as { pity: number | bigint };
        return { kind: "mined", txHash: sent.txHash, success: false, pity: Number(args.pity) };
      }
    } catch {
      /* another event of this contract; keep looking */
    }
  }
  // Mined and successful, but no outcome event: impossible for Rolls.reveal. Say only what we know.
  return { kind: "pending", txHash: sent.txHash };
}

async function sendRollReveals(items: readonly RollRevealItem[]): Promise<RollsRelay> {
  const pk = process.env.RELAYER_PRIVATE_KEY;
  if (!pk) return { kind: "unavailable", reason: "no_relayer" };
  const rolls = addressOf("rolls");
  const w = relayerClient(pk);
  const calls = items.map((i) => ({
    target: rolls,
    allowFailure: true,
    callData: encodeFunctionData({ abi: rollsAbi, functionName: "reveal", args: [i.commitId, i.success, i.signature] }),
  }));
  const sent = await broadcast(w, async () => {
    // With `allowFailure`, a reveal that runs out of gas fails ALONE and the batch still succeeds,
    // so a node's estimate can settle where the last reveal starves (the 63/64 rule, and the refunds
    // a reveal earns). Half again on top costs nothing unless used: Base charges the gas a
    // transaction uses. Measured on a fork (scripts/round-relay-fork-check.ts): five reveals used
    // 258,400 gas of Anvil's own 302,129 estimate. A failed estimate leaves it to writeContract.
    const estimate = await w
      .estimateContractGas({ account: w.account, dataSuffix: BUILDER_DATA_SUFFIX, address: MULTICALL3, abi: multicall3Abi, functionName: "aggregate3", args: [calls] })
      .catch(() => null);
    return w.writeContract({
      dataSuffix: BUILDER_DATA_SUFFIX, // ERC-8021: the relayer's writes are app writes too
      address: MULTICALL3,
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [calls],
      ...(estimate ? { gas: (estimate * 3n) / 2n } : {}),
    });
  });
  if (sent.kind !== "landed") return sent;
  // What the chain did to each commit, from each reveal's own event (lib/onchain/relayOutcome).
  return { kind: "mined", txHash: sent.txHash, outcomes: rollRevealOutcomes(sent.receipt.logs, rolls) };
}

async function sendPrestigeReveal(commitId: bigint, success: boolean, signature: Hex): Promise<PrestigeRelay> {
  const pk = process.env.RELAYER_PRIVATE_KEY;
  if (!pk) return { kind: "unavailable", reason: "no_relayer" };
  const prestige = addressOf("prestige");
  const w = relayerClient(pk);
  const sent = await broadcast(w, () =>
    w.writeContract({
      dataSuffix: BUILDER_DATA_SUFFIX, // ERC-8021: the relayer's writes are app writes too
      address: prestige,
      abi: prestigeAbi,
      functionName: "reveal",
      args: [commitId, success, signature],
    }),
  );
  if (sent.kind !== "landed") return sent;

  // What the chain did, from the reveal's own event (lib/onchain/relayOutcome says why).
  const outcome = prestigeRevealOutcome(sent.receipt.logs, prestige);
  // Mined and successful, but no outcome event: impossible for Prestige.reveal. Say only what we know.
  if (!outcome) return { kind: "pending", txHash: sent.txHash };
  // A hit resets the pity (Prestige.reveal), and its event names the new level.
  if (outcome.success) return { kind: "mined", txHash: sent.txHash, success: true, level: outcome.level, pity: 0 };
  // A "failed" event names the pity but not the level. Read it AT the reveal's block, so it is the
  // level that reveal left and not one a later block changed. If the read fails the level is null
  // and the game reads it itself; it is never guessed.
  let level: number | null = null;
  try {
    level = Number(
      await w.readContract({
        address: addressOf("words"),
        abi: wordsAbi,
        functionName: "prestigeLevel",
        args: [outcome.tokenId],
        blockNumber: sent.receipt.blockNumber,
      }),
    );
  } catch {
    /* leave it null */
  }
  return { kind: "mined", txHash: sent.txHash, success: false, level, pity: outcome.pity };
}

async function sendLettersReveal(commitId: bigint, letterIndexes: readonly number[], signature: Hex): Promise<LettersRelay> {
  const pk = process.env.RELAYER_PRIVATE_KEY;
  if (!pk) return { kind: "unavailable", reason: "no_relayer" };
  const letters = addressOf("letters");
  const w = relayerClient(pk);
  const sent = await broadcast(w, () =>
    w.writeContract({
      dataSuffix: BUILDER_DATA_SUFFIX, // ERC-8021: the relayer's writes are app writes too
      address: letters,
      abi: lettersAbi,
      functionName: "reveal",
      args: [commitId, letterIndexes as number[], signature],
    }),
  );
  if (sent.kind !== "landed") return sent;

  // What the chain minted, from the reveal's own event (lib/onchain/relayOutcome says why).
  const outcome = lettersRevealOutcome(sent.receipt.logs, letters);
  // Mined and successful, but no `Revealed` event: impossible for Letters.reveal. Say only what we know.
  if (!outcome) return { kind: "pending", txHash: sent.txHash };
  return { kind: "mined", txHash: sent.txHash, letterIndexes: outcome.letterIndexes };
}
