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
 *
 * A reveal that can't land is never paid for twice (the fourteenth audit pass, `relayer-gas-drain`).
 * A roll's or a pack's reveal mints to the player, which calls a holder contract's ERC-1155 hook,
 * and a contract can refuse its letter (every reveal of that commit then reverts) or burn gas. So
 * each reveal is estimated ALONE from the relayer key before it is sent: one that would revert is
 * not broadcast (a round's goes back to the player's wallet, `screenRollReveals`), and one that
 * would cost more than its ceiling isn't either. Every roll and pack reveal carries a gas limit (an
 * ascension's reveal mints nothing to the player, so it calls no player code). A reveal that was
 * broadcast and failed while its commit stayed open comes back `failed`, and the route strikes the
 * commit (lib/onchain/relaySkip) so the relayer never sends it again.
 */
import { BaseError, ContractFunctionRevertedError, createWalletClient, decodeEventLog, encodeFunctionData, publicActions, type Hash, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ACTIVE_CHAIN } from "./chain";
import { NETWORK } from "./network";
import { rpcTransport } from "./transport";
import { BUILDER_DATA_SUFFIX } from "./builderCode";
import { letterpressAbi, lettersAbi, prestigeAbi, rollsAbi, wordsAbi } from "./abis";
import { addressOf, letterpressAddress } from "./addresses";
import { lettersRevealOutcome, prestigeRevealOutcome, rollRevealOutcomes } from "./relayOutcome";
import { MULTICALL3, multicall3Abi } from "@/lib/keeper/payout";

/**
 * What happened to a relayed reveal.
 * - `mined`: on chain. The outcome is read from the reveal's own event, so it is exact even when a
 *   signed success no longer applied (that reveal emits the "failed" event with pity unchanged).
 * - `pending`: broadcast, not mined within the wait. Never fall back to the player's wallet here:
 *   that reveal would revert once ours lands.
 * - `reverted`: mined but reverted (another reveal of this commit won a race). The chain has it.
 * - `failed` (rolls and packs): mined, reverted, and the commit is STILL open at that block, so the
 *   reveal failed for a reason of its own (a holder contract refused its letter, or burned the gas).
 *   The route strikes the commit and hands the player the signature.
 * - `unavailable`: nothing was broadcast (no key, no funds, the send was refused, the reveal would
 *   revert or cost more than its ceiling). The caller hands the player the signature and their
 *   wallet sends it, as before relaying existed. `already_revealed` is the one reason that must not
 *   reach the wallet: another request revealed it first.
 */
type Unmined = { kind: "pending"; txHash: Hash } | { kind: "reverted"; txHash: Hash } | { kind: "unavailable"; reason: string };
type Failed = { kind: "failed"; txHash: Hash };

export type RollRelay = { kind: "mined"; txHash: Hash; success: boolean; pity: number } | Failed | Unmined;

/**
 * A round's relayed reveals (decisions.md #94), all in one transaction. `mined` carries each
 * commit's outcome from its own event, keyed by commit id. A commit with NO outcome there had its
 * call fail inside the batch: in `failed` when the commit was still open at that block (it failed
 * for a reason of its own), otherwise another request revealed it first and the chain holds its
 * result, so nobody may send it again. `reverted`: the WHOLE transaction reverted. Multicall3 caps
 * no single call, so a hook that is cheap in the estimate can burn the batch's gas limit on chain;
 * every commit still open at that block is in `failed` (a round has one owner, the route's
 * `mixed_owners`, so no other player's reveal is struck with it).
 */
export type RollsRelay =
  | { kind: "mined"; txHash: Hash; outcomes: Map<string, { success: boolean; pity: number }>; failed: Set<string> }
  | { kind: "reverted"; txHash: Hash; failed: Set<string> }
  | Exclude<Unmined, { kind: "reverted" }>;

/**
 * What the relayer's screen says of one reveal of a round: `send` it, it is revealed `already` (a
 * lost race), or hand it to the player's `wallet` (it would revert, or cost more than its ceiling).
 */
export type RevealScreen = "send" | "already" | "wallet";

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
export type LettersRelay = { kind: "mined"; txHash: Hash; letterIndexes: number[] } | Failed | Unmined;

/** A Letterpress relayed reveal: carries the minted Grail index read from `PressRevealed`. */
export type LetterpressRelay = { kind: "mined"; txHash: Hash; mintIndex: number } | Failed | Unmined;

/** How long the route waits for the reveal to be mined. Base makes a block every 2 s. */
export const RELAY_WAIT_MS = 20_000;

/**
 * The most gas the relayer spends on one reveal (the fourteenth audit pass). On Base Sepolia a
 * raised word-roll reveal used about 90,000 gas and a five-letter pack reveal 126,983; the room
 * above that is for a fresh smart wallet behind a proxy (five new balances, five hook calls). A
 * reveal estimated above its ceiling is not sent: the player's wallet sends it.
 */
export const ROLL_REVEAL_GAS_CEILING = 250_000n;
export const LETTERS_REVEAL_GAS_CEILING = 500_000n;

/** Half again on top of an estimate, never past the ceiling. */
const gasLimit = (estimate: bigint, ceiling: bigint) => {
  const padded = (estimate * 3n) / 2n;
  return padded < ceiling ? padded : ceiling;
};

/** The revert inside a failed call, with its error's name when the ABI knows it; null for any other failure. */
function revertOf(err: unknown): { name?: string } | null {
  if (!(err instanceof BaseError)) return null;
  const reverted = err.walk((e) => e instanceof ContractFunctionRevertedError);
  return reverted instanceof ContractFunctionRevertedError ? { name: reverted.data?.errorName } : null;
}

type Screened = { kind: "send"; gas: bigint } | { kind: "already" } | { kind: "wallet"; reason: string };

/**
 * Estimate one reveal alone, from the relayer key. A revert is not broadcast (`AlreadyRevealed` is a
 * lost race, anything else goes to the wallet), and neither is a reveal that costs more than its
 * ceiling. Never the raw error in a reason: it can quote the RPC URL, which carries the key.
 */
async function screenOne(estimate: () => Promise<bigint>, ceiling: bigint): Promise<Screened> {
  let gas: bigint;
  try {
    gas = await estimate();
  } catch (err) {
    const reverted = revertOf(err);
    if (reverted?.name === "AlreadyRevealed" || reverted?.name === "AlreadySettled") return { kind: "already" };
    return { kind: "wallet", reason: reverted ? "reverts" : "send_failed" };
  }
  return gas > ceiling ? { kind: "wallet", reason: "gas_ceiling" } : { kind: "send", gas };
}

/** A screen's answer as a single relay's: anything but `send` is nothing broadcast. */
const unsent = (s: Exclude<Screened, { kind: "send" }>): Unmined => ({
  kind: "unavailable",
  reason: s.kind === "already" ? "already_revealed" : s.reason,
});

const NONCE_RACE = /nonce too low|nonce has already been used|replacement transaction underpriced|already known/i;
/**
 * Sends in flight, by contract AND commit: "roll:7", "prestige:7", and "letters:7" are different
 * commits (each contract counts its own), and one key for all would answer one with another's result.
 */
const inflight = new Map<string, Promise<RollRelay | RollsRelay | PrestigeRelay | LettersRelay | LetterpressRelay>>();

export function relayerConfigured(): boolean {
  return !!process.env.RELAYER_PRIVATE_KEY;
}

/** One send per (contract, commit) at a time on this instance; repeats get the first one's answer. */
function once<T extends RollRelay | RollsRelay | PrestigeRelay | LettersRelay | LetterpressRelay>(key: string, send: () => Promise<T>): Promise<T> {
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
  // The ids in order, so the same round asked in another order shares one send.
  const ids = items.map((i) => i.commitId).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return once(`rolls:${ids.join(",")}`, () => sendRollReveals(items));
}

/**
 * Screen a round's reveals before `relayRollReveals` (the fourteenth audit pass): each estimated
 * alone from the relayer key, by commit id. Send only those that say `send`. In one batch a reveal
 * that reverts fails alone and the batch is still mined and paid, so without this a holder contract
 * that refuses its letter had the relayer pay again on every request.
 */
export async function screenRollReveals(items: readonly RollRevealItem[]): Promise<Map<string, RevealScreen>> {
  const out = new Map<string, RevealScreen>();
  const pk = process.env.RELAYER_PRIVATE_KEY;
  if (!pk) {
    for (const i of items) out.set(String(i.commitId), "wallet");
    return out;
  }
  const rolls = addressOf("rolls");
  const w = relayerClient(pk);
  const verdicts = await Promise.all(
    items.map((i) =>
      screenOne(
        () => w.estimateContractGas({ account: w.account, dataSuffix: BUILDER_DATA_SUFFIX, address: rolls, abi: rollsAbi, functionName: "reveal", args: [i.commitId, i.success, i.signature] }),
        ROLL_REVEAL_GAS_CEILING,
      ),
    ),
  );
  items.forEach((i, k) => out.set(String(i.commitId), verdicts[k].kind));
  return out;
}

/** Send `Prestige.reveal(commitId, success, signature)` from the relayer key and wait for it. */
export function relayPrestigeReveal(commitId: bigint, success: boolean, signature: Hex): Promise<PrestigeRelay> {
  return once(`prestige:${commitId}`, () => sendPrestigeReveal(commitId, success, signature));
}

/** Send `Letterpress.revealPress(commitId, mintIndex, signature)` from the relayer key and wait for it. */
export function relayLetterpressReveal(commitId: bigint, mintIndex: number, signature: Hex): Promise<LetterpressRelay> {
  return once(`letterpress:${commitId}:${mintIndex}`, () => sendLetterpressReveal(commitId, mintIndex, signature));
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
): Promise<
  | Exclude<Unmined, { kind: "reverted" }>
  | { kind: "reverted"; txHash: Hash; blockNumber: bigint }
  | { kind: "landed"; txHash: Hash; receipt: Awaited<ReturnType<typeof w.waitForTransactionReceipt>> }
> {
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
  if (receipt.status !== "success") return { kind: "reverted", txHash: hash, blockNumber: receipt.blockNumber };
  return { kind: "landed", txHash: hash, receipt };
}

/**
 * After a reveal mined and failed: was its commit still open at that block? Then it failed for a
 * reason of its own, not a lost race. A read that fails says no (`reverted`, as before): it is
 * never struck on a guess.
 */
async function stillOpen(read: () => Promise<unknown>, revealedAt: (c: unknown) => unknown): Promise<boolean> {
  try {
    return revealedAt(await read()) === false;
  } catch {
    return false;
  }
}

async function sendRollReveal(commitId: bigint, success: boolean, signature: Hex): Promise<RollRelay> {
  const pk = process.env.RELAYER_PRIVATE_KEY;
  if (!pk) return { kind: "unavailable", reason: "no_relayer" };
  const rolls = addressOf("rolls");
  const w = relayerClient(pk);
  // Estimated here, not left to writeContract: a send with its own gas limit skips viem's estimate,
  // and that estimate is what keeps a reveal that would revert from being broadcast at all.
  const screened = await screenOne(
    () => w.estimateContractGas({ account: w.account, dataSuffix: BUILDER_DATA_SUFFIX, address: rolls, abi: rollsAbi, functionName: "reveal", args: [commitId, success, signature] }),
    ROLL_REVEAL_GAS_CEILING,
  );
  if (screened.kind !== "send") return unsent(screened);
  const sent = await broadcast(w, () =>
    w.writeContract({
      dataSuffix: BUILDER_DATA_SUFFIX, // ERC-8021: the relayer's writes are app writes too
      address: rolls,
      abi: rollsAbi,
      functionName: "reveal",
      args: [commitId, success, signature],
      gas: gasLimit(screened.gas, ROLL_REVEAL_GAS_CEILING),
    }),
  );
  if (sent.kind === "reverted") {
    const open = await stillOpen(
      () => w.readContract({ address: rolls, abi: rollsAbi, functionName: "commits", args: [commitId], blockNumber: sent.blockNumber }),
      (c) => (c as readonly unknown[])[4],
    );
    return open ? { kind: "failed", txHash: sent.txHash } : { kind: "reverted", txHash: sent.txHash };
  }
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
  // Every item passed `screenRollReveals`, each alone, so this batch holds no reveal known to fail.
  const ceiling = ROLL_REVEAL_GAS_CEILING * BigInt(items.length);
  const sent = await broadcast(w, async () => {
    // With `allowFailure`, a reveal that runs out of gas fails ALONE and the batch still succeeds,
    // so a node's estimate can settle where the last reveal starves (the 63/64 rule, and the refunds
    // a reveal earns). Half again on top costs nothing unless used: Base charges the gas a
    // transaction uses. Measured on a fork (scripts/round-relay-fork-check.ts): five reveals used
    // 258,400 gas of Anvil's own 302,129 estimate. Never more than each reveal's ceiling: Multicall3
    // can't cap one call, so the limit of the whole send is what bounds a hook that burns gas.
    const estimate = await w
      .estimateContractGas({ account: w.account, dataSuffix: BUILDER_DATA_SUFFIX, address: MULTICALL3, abi: multicall3Abi, functionName: "aggregate3", args: [calls] })
      .catch(() => null);
    return w.writeContract({
      dataSuffix: BUILDER_DATA_SUFFIX, // ERC-8021: the relayer's writes are app writes too
      address: MULTICALL3,
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [calls],
      gas: estimate ? gasLimit(estimate, ceiling) : ceiling,
    });
  });
  /** The commits among `some` still open at `block`: each failed for a reason of its own. */
  const openAt = async (some: readonly RollRevealItem[], block: bigint) => {
    const open = await Promise.all(
      some.map((i) =>
        stillOpen(
          () => w.readContract({ address: rolls, abi: rollsAbi, functionName: "commits", args: [i.commitId], blockNumber: block }),
          (c) => (c as readonly unknown[])[4],
        ),
      ),
    );
    return new Set(some.filter((_, k) => open[k]).map((i) => String(i.commitId)));
  };
  // The whole send reverted: no reveal landed, so each commit still open is struck by the route.
  if (sent.kind === "reverted") return { kind: "reverted", txHash: sent.txHash, failed: await openAt(items, sent.blockNumber) };
  if (sent.kind !== "landed") return sent;
  // What the chain did to each commit, from each reveal's own event (lib/onchain/relayOutcome).
  const outcomes = rollRevealOutcomes(sent.receipt.logs, rolls);
  // A reveal with no event failed inside the batch. Still open at that block: its own failure.
  const failed = await openAt(
    items.filter((i) => !outcomes.has(String(i.commitId))),
    sent.receipt.blockNumber,
  );
  return { kind: "mined", txHash: sent.txHash, outcomes, failed };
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
  // No hook here (an ascension mints nothing to the player), so a reverted reveal is a lost race.
  if (sent.kind === "reverted") return { kind: "reverted", txHash: sent.txHash };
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
  // Estimated here, as a roll's is: the send's own gas limit would skip viem's estimate.
  const screened = await screenOne(
    () => w.estimateContractGas({ account: w.account, dataSuffix: BUILDER_DATA_SUFFIX, address: letters, abi: lettersAbi, functionName: "reveal", args: [commitId, letterIndexes as number[], signature] }),
    LETTERS_REVEAL_GAS_CEILING,
  );
  if (screened.kind !== "send") return unsent(screened);
  const sent = await broadcast(w, () =>
    w.writeContract({
      dataSuffix: BUILDER_DATA_SUFFIX, // ERC-8021: the relayer's writes are app writes too
      address: letters,
      abi: lettersAbi,
      functionName: "reveal",
      args: [commitId, letterIndexes as number[], signature],
      gas: gasLimit(screened.gas, LETTERS_REVEAL_GAS_CEILING),
    }),
  );
  if (sent.kind === "reverted") {
    // Letters.commits: (buyer, count, revealed)
    const open = await stillOpen(
      () => w.readContract({ address: letters, abi: lettersAbi, functionName: "commits", args: [commitId], blockNumber: sent.blockNumber }),
      (c) => (c as readonly unknown[])[2],
    );
    return open ? { kind: "failed", txHash: sent.txHash } : { kind: "reverted", txHash: sent.txHash };
  }
  if (sent.kind !== "landed") return sent;

  // What the chain minted, from the reveal's own event (lib/onchain/relayOutcome says why).
  const outcome = lettersRevealOutcome(sent.receipt.logs, letters);
  // Mined and successful, but no `Revealed` event: impossible for Letters.reveal. Say only what we know.
  if (!outcome) return { kind: "pending", txHash: sent.txHash };
  return { kind: "mined", txHash: sent.txHash, letterIndexes: outcome.letterIndexes };
}

async function sendLetterpressReveal(commitId: bigint, mintIndex: number, signature: Hex): Promise<LetterpressRelay> {
  const pk = process.env.RELAYER_PRIVATE_KEY;
  if (!pk) return { kind: "unavailable", reason: "no_relayer" };
  const press = letterpressAddress();
  if (!press) return { kind: "unavailable", reason: "not_deployed" };
  const w = relayerClient(pk);
  const screened = await screenOne(
    () =>
      w.estimateContractGas({
        account: w.account,
        dataSuffix: BUILDER_DATA_SUFFIX,
        address: press,
        abi: letterpressAbi,
        functionName: "revealPress",
        args: [commitId, mintIndex, signature],
      }),
    LETTERS_REVEAL_GAS_CEILING,
  );
  if (screened.kind !== "send") return unsent(screened);
  const sent = await broadcast(w, () =>
    w.writeContract({
      dataSuffix: BUILDER_DATA_SUFFIX,
      address: press,
      abi: letterpressAbi,
      functionName: "revealPress",
      args: [commitId, mintIndex, signature],
      gas: gasLimit(screened.gas, LETTERS_REVEAL_GAS_CEILING),
    }),
  );
  if (sent.kind === "reverted") {
    const open = await stillOpen(
      () => w.readContract({ address: press, abi: letterpressAbi, functionName: "getCommit", args: [commitId], blockNumber: sent.blockNumber }),
      (c) => (c as { revealed?: boolean; refunded?: boolean })?.revealed || (c as { refunded?: boolean })?.refunded,
    );
    return open ? { kind: "failed", txHash: sent.txHash } : { kind: "reverted", txHash: sent.txHash };
  }
  if (sent.kind !== "landed") return sent;

  for (const log of sent.receipt.logs) {
    if (log.address.toLowerCase() !== press.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: letterpressAbi, data: log.data, topics: log.topics });
      if (ev.eventName === "PressRevealed") {
        const args = ev.args as { mintIndex: number | bigint };
        return { kind: "mined", txHash: sent.txHash, mintIndex: Number(args.mintIndex) };
      }
    } catch {
      /* another event of this contract; keep looking */
    }
  }
  return { kind: "pending", txHash: sent.txHash };
}

/**
 * A little test ETH for gas, sent from the relayer key on the test network only (decisions.md
 * #134; the owner, 2026-12-11: "yes!" to "should the server send a little Base Sepolia ETH to
 * Farcaster-wallet testers?"). The Farcaster app's wallet pays its own gas, the public faucets keep
 * failing testers, and a wallet with no ETH can't even take the free test $WORD. The route
 * (`/api/faucet/gas`) decides who gets it; this only sends.
 *
 * The relayer's ETH also pays every relayed reveal, so a drip never takes it below
 * `GAS_DRIP_RESERVE_WEI`. On Base Sepolia a faucet mint or a reveal costs about 0.0000003 to
 * 0.000002 ETH (2026-12-11), so `GAS_DRIP_WEI` pays for well over fifty transactions. It carries the
 * builder code like every other write; a recipient whose estimate fails (a contract that refuses
 * the data) is never sent to. Never on mainnet: the route answers 404 there, and this refuses too.
 */
export const GAS_DRIP_WEI = 100_000_000_000_000n; // 0.0001 ETH
export const GAS_DRIP_RESERVE_WEI = 10_000_000_000_000_000n; // 0.01 ETH, kept for reveals
/**
 * A drip to a wallet signed in on its own stops here (decisions.md #135): the reveals' reserve plus
 * 0.01 ETH more kept for Farcaster testers, so wallet drips can never use up theirs.
 */
export const GAS_DRIP_WALLET_FLOOR_WEI = 20_000_000_000_000_000n; // 0.02 ETH
/** A transfer to a plain wallet is 21,000 gas plus the builder code's bytes; a smart wallet's receive costs more. */
const GAS_DRIP_GAS_CEILING = 100_000n;

export type GasDrip = { kind: "sent"; txHash: Hash } | Unmined;

/**
 * Send `GAS_DRIP_WEI` to `to` from the relayer key and wait for it. Test network only. `floor` is
 * what the relayer must still hold after it (never less than `GAS_DRIP_RESERVE_WEI`).
 */
export async function relayGasDrip(to: `0x${string}`, floor: bigint = GAS_DRIP_RESERVE_WEI): Promise<GasDrip> {
  if (!NETWORK.isTestnet) return { kind: "unavailable", reason: "mainnet" };
  const pk = process.env.RELAYER_PRIVATE_KEY;
  if (!pk) return { kind: "unavailable", reason: "no_relayer" };
  const w = relayerClient(pk);
  // The balance is the last block's, so a send still pending (a drip, or a reveal) isn't in it.
  // Each pending send counts as a drip's worth against the reserve (Bugbot on #605): a reveal
  // costs far less, so this only errs toward keeping more back.
  let left: bigint;
  let pendingSends: number;
  try {
    const [balance, mined, pending] = await Promise.all([
      w.getBalance({ address: w.account.address }),
      w.getTransactionCount({ address: w.account.address, blockTag: "latest" }),
      w.getTransactionCount({ address: w.account.address, blockTag: "pending" }),
    ]);
    left = balance;
    pendingSends = Math.max(0, pending - mined);
  } catch {
    return { kind: "unavailable", reason: "send_failed" };
  }
  const keep = floor > GAS_DRIP_RESERVE_WEI ? floor : GAS_DRIP_RESERVE_WEI;
  if (left < keep + GAS_DRIP_WEI * BigInt(1 + pendingSends)) return { kind: "unavailable", reason: "drip_empty" };
  let gas: bigint;
  try {
    gas = await w.estimateGas({ account: w.account, to, value: GAS_DRIP_WEI, data: BUILDER_DATA_SUFFIX });
  } catch {
    return { kind: "unavailable", reason: "wallet_refuses" };
  }
  if (gas > GAS_DRIP_GAS_CEILING) return { kind: "unavailable", reason: "gas_ceiling" };
  // Its own send loop, not `broadcast`'s: a reveal sent twice reverts for a fraction of a cent, but
  // ETH sent twice is paid twice. So only a nonce taken by ANOTHER send is retried (this one was
  // refused); any other error may mean this transfer went out ("already known" is this very
  // transfer, resent by the transport), so it is never sent again (Bugbot on #605).
  let hash: Hash | undefined;
  for (let attempt = 0; !hash; attempt++) {
    try {
      hash = await w.sendTransaction({
        data: BUILDER_DATA_SUFFIX, // ERC-8021: the relayer's writes are app writes too
        account: w.account,
        chain: ACTIVE_CHAIN,
        to,
        value: GAS_DRIP_WEI,
        gas: gasLimit(gas, GAS_DRIP_GAS_CEILING),
      });
    } catch (err) {
      const msg = String((err as Error)?.message ?? err);
      const refused = /nonce too low|nonce has already been used/i.test(msg);
      if (refused && attempt < 2) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
        continue;
      }
      // Never the raw error: it can quote the RPC URL, and that URL carries the provider key.
      if (refused) return { kind: "unavailable", reason: "not_accepted" };
      if (/insufficient funds/i.test(msg)) return { kind: "unavailable", reason: "drip_empty" };
      return { kind: "unavailable", reason: "maybe_sent" };
    }
  }
  let receipt;
  try {
    receipt = await w.waitForTransactionReceipt({ hash, timeout: RELAY_WAIT_MS });
  } catch {
    return { kind: "pending", txHash: hash };
  }
  return receipt.status === "success" ? { kind: "sent", txHash: hash } : { kind: "reverted", txHash: hash };
}
