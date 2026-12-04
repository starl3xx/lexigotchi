/**
 * Chain reads — the adapter between on-chain state and the game's view of the world.
 *
 * Everything here is a Multicall3 `aggregate3`, for a reason beyond round-trip count: the game's
 * economics are internally consistent only if the values are read from the same block. Prices,
 * allowances, and balances fetched across three blocks can disagree in ways that produce an
 * "affordable" button which reverts.
 *
 * NOTHING may seed a price from a constant. Every default in `Deploy.s.sol` is already stale
 * against the live deployment — the deploy used env overrides, so e.g. packPrice is 4_242_861e18
 * on-chain versus the script's 4_220_000e18. Read prices live, always.
 *
 * Amounts cross into the app as WHOLE $WORD (numbers), converted once, here. The UI thinks in whole
 * $WORD; only calldata thinks in wei.
 */
import { createPublicClient, formatUnits, getAbiItem, type PublicClient } from "viem";
import { rpcTransport } from "./transport";
import { ACTIVE_CHAIN } from "./chain";
import { addressOf, wordTokenAddress, deployBlock, wordsHaveClaimTiers } from "./addresses";
import { lettersAbi, wordsAbi, rollsAbi, stakingAbi, prestigeAbi, feeRouterAbi, erc20Abi, erc1155ApprovalAbi } from "./abis";
import { spellCountsBy, spelledBy } from "./unionBag";

const ZERO = "0x0000000000000000000000000000000000000000";
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || undefined;

let client: PublicClient | undefined;

/** Shared read client for the active chain. Safe on server and client. */
export function getPublicClient(): PublicClient {
  if (!client) {
    client = createPublicClient({ chain: ACTIVE_CHAIN, transport: rpcTransport(RPC_URL) }) as PublicClient;
  }
  return client;
}

/** $WORD is 18-decimal; the UI works in whole tokens. */
export const WORD_DECIMALS = 18;
export function toWholeWord(wei: bigint): number {
  return Number(formatUnits(wei, WORD_DECIMALS));
}
export function toWordWei(whole: number): bigint {
  return BigInt(Math.ceil(whole)) * 10n ** BigInt(WORD_DECIMALS);
}

export interface GameParams {
  /** Prices in WEI — use these to build calldata and approvals. */
  wei: {
    pack: bigint;
    daily: bigint;
    roll: bigint;
    claim: bigint;
    snack: bigint;
    prestigeFee: bigint;
    prestigeSnackCost: bigint;
  };
  /** The same prices in whole $WORD — use these for display and affordability. */
  word: {
    pack: number;
    daily: number;
    roll: number;
    claim: number;
    snack: number;
    prestigeFee: number;
    prestigeSnackCost: number;
  };
  /**
   * Words.tierMultiplierBps, Common to Mythic: each tier's claim fee in basis points of `claim` (the
   * base). Null on a Words without the ladder (the registry's `claimTiers`), which charges every
   * word the base. Use `claimFeeWei` / `claimFeeWord` (lib/claimFee.ts), never `wei.claim` alone,
   * for what a particular word costs (decisions.md #60).
   */
  claimTierBps: readonly number[] | null;
  maxPrestigeLevel: number;
  peckishAfterSeconds: number;
  hungryAfterSeconds: number;
  freeDailySnack: boolean;
  freePackOpen: boolean;
  /**
   * Letters.unreservedSupply: lowercase letters still for sale after every pending commit's share.
   * A commit asking for more reverts SoldOut. Null on a deployment that predates the reservation.
   */
  unreservedSupply: number | null;
}

/**
 * The whole economic configuration, from one block.
 *
 * Prestige's snackCost is read SEPARATELY from Staking's snackPrice even though they're seeded from
 * the same deploy value and are identical today. They diverge the moment either is repegged
 * independently, and a helper that reuses one for the other passes every test now and silently
 * under-approves later.
 */
export async function readGameParams(): Promise<GameParams> {
  const letters = addressOf("letters");
  const words = addressOf("words");
  const rolls = addressOf("rolls");
  const staking = addressOf("staking");
  const prestige = addressOf("prestige");

  const r = await getPublicClient().multicall({
    allowFailure: false,
    contracts: [
      { address: letters, abi: lettersAbi, functionName: "packPrice" },
      { address: letters, abi: lettersAbi, functionName: "dailyPrice" },
      { address: rolls, abi: rollsAbi, functionName: "rollPrice" },
      { address: words, abi: wordsAbi, functionName: "claimPrice" },
      { address: staking, abi: stakingAbi, functionName: "snackPrice" },
      { address: prestige, abi: prestigeAbi, functionName: "prestigeFee" },
      { address: prestige, abi: prestigeAbi, functionName: "snackCost" },
      { address: prestige, abi: prestigeAbi, functionName: "maxLevel" },
      { address: staking, abi: stakingAbi, functionName: "peckishAfter" },
      { address: staking, abi: stakingAbi, functionName: "hungryAfter" },
      { address: staking, abi: stakingAbi, functionName: "freeDailySnack" },
      { address: letters, abi: lettersAbi, functionName: "freePackOpen" },
    ] as const,
  });

  const [pack, daily, roll, claim, snack, prestigeFee, prestigeSnackCost, maxLevel, peckish, hungry, freeSnack, freePack] = r as unknown as [
    bigint, bigint, bigint, bigint, bigint, bigint, bigint, number, bigint, bigint, boolean, boolean,
  ];

  return {
    wei: { pack, daily, roll, claim, snack, prestigeFee, prestigeSnackCost },
    word: {
      pack: toWholeWord(pack),
      daily: toWholeWord(daily),
      roll: toWholeWord(roll),
      claim: toWholeWord(claim),
      snack: toWholeWord(snack),
      prestigeFee: toWholeWord(prestigeFee),
      prestigeSnackCost: toWholeWord(prestigeSnackCost),
    },
    claimTierBps: await readClaimTierBps(words),
    maxPrestigeLevel: Number(maxLevel),
    peckishAfterSeconds: Number(peckish),
    hungryAfterSeconds: Number(hungry),
    freeDailySnack: freeSnack,
    freePackOpen: freePack,
    unreservedSupply: await readUnreservedSupply(letters),
  };
}

/**
 * The claim fee's tier multipliers, on a network whose Words has them (the REGISTRY says, never a
 * failed read: a Words with the ladder whose read failed must not show the base as every fee). A
 * failed read on such a network throws, as the batch above does.
 */
async function readClaimTierBps(words: `0x${string}`): Promise<readonly number[] | null> {
  if (!wordsHaveClaimTiers()) return null;
  const r = await getPublicClient().multicall({
    allowFailure: false,
    contracts: [0, 1, 2, 3, 4].map((t) => ({ address: words, abi: wordsAbi, functionName: "tierMultiplierBps" as const, args: [BigInt(t)] as const })),
  });
  return (r as unknown as number[]).map((n) => Number(n));
}

/** Separate from the batch above so an older deployment (no such view) degrades to null. */
async function readUnreservedSupply(letters: `0x${string}`): Promise<number | null> {
  try {
    const n = await getPublicClient().readContract({ address: letters, abi: lettersAbi, functionName: "unreservedSupply" });
    return Number(n);
  } catch {
    return null;
  }
}

export interface PlayerState {
  /** $WORD balance, whole tokens and wei. */
  balanceWei: bigint;
  balance: number;
  /** Per-spender $WORD allowances, in wei. */
  allowance: { letters: bigint; words: bigint; staking: bigint; rolls: bigint; prestige: bigint };
  /** Operator approvals for the two token transfers the game performs. */
  operator: { lettersToWords: boolean; wordsToStaking: boolean };
  /** Letter inventory by id: 0-25 lowercase, 26-51 UPPERCASE. */
  letters: number[];
}

/** All 52 letter ids — lowercase 0-25, uppercase 26-51. */
const LETTER_IDS = Array.from({ length: 52 }, (_, i) => BigInt(i));

/**
 * Just the 52 letter balances for one wallet — the light read the union bag runs per LINKED
 * wallet. readPlayerState carries allowances/approvals/snack state too, which only make sense for
 * the CONNECTED wallet (they gate its transactions); fetching all that per linked wallet would be
 * waste with a misleading shape.
 */
export async function readLetterCounts(player: `0x${string}`): Promise<number[]> {
  const batch = (await getPublicClient().readContract({
    address: addressOf("letters"),
    abi: lettersAbi,
    functionName: "balanceOfBatch",
    args: [LETTER_IDS.map(() => player), LETTER_IDS],
  })) as unknown as bigint[];
  return batch.map(Number);
}

/**
 * Caretakers (Staking.setCaretaker): pairs (staker, wallet) → did the staker name the wallet? One
 * multicall. A staker's caretaker may feed, roll, and ascend its staked Words; it pays, and it can
 * never unstake or receive a Word. False everywhere on a suite without caretakers (reads revert).
 */
export async function readCaretakers(pairs: readonly { staker: string; wallet: string }[]): Promise<boolean[]> {
  if (pairs.length === 0) return [];
  const staking = addressOf("staking");
  const r = await getPublicClient().multicall({
    allowFailure: true,
    contracts: pairs.map((p) => ({
      address: staking,
      abi: stakingAbi,
      functionName: "isCaretaker" as const,
      args: [p.staker as `0x${string}`, p.wallet as `0x${string}`],
    })),
  });
  return r.map((x) => x.status === "success" && x.result === true);
}

/**
 * Each wallet's loose letters (52 counts) and $WORD (raw, 18 decimals), in one multicall: the game
 * wallet's view of where a player's things are (Move here, the game wallet notices).
 */
export async function readWalletBalances(
  wallets: readonly `0x${string}`[],
): Promise<Record<string, { letters: number[]; word: bigint }>> {
  if (wallets.length === 0) return {};
  const letters = addressOf("letters");
  const token = wordTokenAddress();
  const r = (await getPublicClient().multicall({
    allowFailure: false,
    contracts: wallets.flatMap((w) => [
      { address: letters, abi: lettersAbi, functionName: "balanceOfBatch" as const, args: [LETTER_IDS.map(() => w), LETTER_IDS] },
      { address: token, abi: erc20Abi, functionName: "balanceOf" as const, args: [w] },
    ]),
  })) as unknown[];
  const out: Record<string, { letters: number[]; word: bigint }> = {};
  wallets.forEach((w, i) => {
    out[w.toLowerCase()] = { letters: (r[2 * i] as bigint[]).map(Number), word: r[2 * i + 1] as bigint };
  });
  return out;
}

/**
 * The lowercase letters among `letterIndexes` with an unrevealed roll for `owner`. A loose roll
 * re-checks at reveal that its owner still holds the letter, so moving it away first would turn a
 * signed success into a no-op (the fee spent, no upgrade): Move waits for these.
 */
export async function readOpenRolls(owner: `0x${string}`, letterIndexes: readonly number[]): Promise<number[]> {
  if (letterIndexes.length === 0) return [];
  const rolls = addressOf("rolls");
  const open = (await getPublicClient().multicall({
    allowFailure: false,
    contracts: letterIndexes.map((i) => ({ address: rolls, abi: rollsAbi, functionName: "hasOpenRoll" as const, args: [owner, i] })),
  })) as boolean[];
  return letterIndexes.filter((_, k) => open[k]);
}

/**
 * Everything about one player, from one block.
 *
 * Letter balances come from a single `balanceOfBatch`, which also happens to be the only correct
 * way to check a word with a doubled letter (ALLOY needs two L's — a per-id balanceOf would say
 * "you have an L" and the claim would still revert).
 */
export async function readPlayerState(player: `0x${string}`): Promise<PlayerState> {
  const token = wordTokenAddress();
  const letters = addressOf("letters");
  const words = addressOf("words");
  const staking = addressOf("staking");
  const rolls = addressOf("rolls");
  const prestige = addressOf("prestige");

  const r = await getPublicClient().multicall({
    allowFailure: false,
    contracts: [
      { address: token, abi: erc20Abi, functionName: "balanceOf", args: [player] },
      { address: token, abi: erc20Abi, functionName: "allowance", args: [player, letters] },
      { address: token, abi: erc20Abi, functionName: "allowance", args: [player, words] },
      { address: token, abi: erc20Abi, functionName: "allowance", args: [player, staking] },
      { address: token, abi: erc20Abi, functionName: "allowance", args: [player, rolls] },
      { address: token, abi: erc20Abi, functionName: "allowance", args: [player, prestige] },
      { address: letters, abi: erc1155ApprovalAbi, functionName: "isApprovedForAll", args: [player, words] },
      { address: words, abi: erc1155ApprovalAbi, functionName: "isApprovedForAll", args: [player, staking] },
      {
        address: letters,
        abi: lettersAbi,
        functionName: "balanceOfBatch",
        args: [LETTER_IDS.map(() => player), LETTER_IDS],
      },
    ] as const,
  });

  // The day's free snack isn't read here: it's the PROFILE's (Staking.freeSnackDayPlusOne[profile]),
  // and only the server knows a wallet's profile, so POST /api/care/free-snack answers it per feed.
  const [bal, aLetters, aWords, aStaking, aRolls, aPrestige, opLW, opWS, batch] = r as unknown as [
    bigint, bigint, bigint, bigint, bigint, bigint, boolean, boolean, bigint[],
  ];

  return {
    balanceWei: bal,
    balance: toWholeWord(bal),
    allowance: { letters: aLetters, words: aWords, staking: aStaking, rolls: aRolls, prestige: aPrestige },
    operator: { lettersToWords: opLW, wordsToStaking: opWS },
    letters: batch.map(Number),
  };
}

/**
 * Remaining primary supply per letter, indexed 0..25 — what the draw sampler must respect.
 *
 * `Letters.reveal` reverts CapExceeded if the signer draws a letter whose mintedEver has reached its
 * cap (Letters.sol:263), which would strand a paid commit with no way to resolve it.
 *
 * Note the asymmetry in the contract's getters: `caps()` returns the whole uint32[26] in one call
 * (Letters.sol:286), but `mintedEver` is a bare public array, so it needs 26 — hence one aggregate3
 * rather than two round-trips.
 */
export async function readLetterSupply(): Promise<{ caps: number[]; minted: number[]; available: number[] }> {
  const letters = addressOf("letters");
  const client = getPublicClient();

  const [capsResult, mintedResults] = await Promise.all([
    client.readContract({ address: letters, abi: lettersAbi, functionName: "caps" }),
    client.multicall({
      allowFailure: false,
      contracts: Array.from({ length: 26 }, (_, i) => ({
        address: letters,
        abi: lettersAbi,
        functionName: "mintedEver" as const,
        args: [BigInt(i)],
      })),
    }),
  ]);

  const caps = (capsResult as unknown as readonly number[]).map(Number);
  const minted = (mintedResults as unknown as number[]).map(Number);
  return { caps, minted, available: caps.map((c, i) => Math.max(0, c - (minted[i] ?? 0))) };
}

export interface PendingCommit {
  commitId: bigint;
  /** 1 for a daily, 5 for a pack — the reveal must supply exactly this many letters. */
  count: number;
  buyer: `0x${string}`;
  blockNumber: bigint;
}

/**
 * Unrevealed letter commits belonging to a player — the discovery step every commit→reveal flow
 * needs, and the resume path for stranded ones.
 *
 * `commitPack` and friends return `commitId` as a Solidity return value, which is UNREACHABLE
 * through `wallet_sendCalls` — the wallet hands back a batch id, not a decoded return. The only way
 * to learn it is the indexed `Committed(commitId, buyer, count)` log, emitted by `_newCommit` for
 * all four commit paths.
 *
 * This doubles as the stranded-commit recovery path, which matters more than it sounds: the
 * contracts deliberately have NO reveal expiry, so an unrevealed paid commit stays open forever and
 * the player's money stays spent. Anything that lands here and never clears is money owed.
 */
export async function readPendingCommits(player: `0x${string}`): Promise<PendingCommit[]> {
  return (await readLetterCommits(player)).filter((c) => !c.revealed).map(({ commitId, count, buyer, blockNumber }) => ({ commitId, count, buyer, blockNumber }));
}

/** A Letters commit of a player's, opened or not. */
export interface LetterCommit extends PendingCommit {
  revealed: boolean;
}

/**
 * EVERY Letters commit a player made, with whether it is revealed: the same scan as
 * `readPendingCommits`, which keeps the unrevealed ones. A daily letter's commit and reveal ride one
 * send, so its commit is never "pending": finding it needs the whole list.
 */
export async function readLetterCommits(player: `0x${string}`): Promise<LetterCommit[]> {
  const letters = addressOf("letters");
  const client = getPublicClient();

  const logs = await client.getLogs({
    address: letters,
    event: {
      type: "event",
      name: "Committed",
      inputs: [
        { name: "commitId", type: "uint256", indexed: true },
        { name: "buyer", type: "address", indexed: true },
        { name: "count", type: "uint8", indexed: false },
      ],
    },
    args: { buyer: player },
    fromBlock: deployBlock(),
    toBlock: "latest",
  });

  if (logs.length === 0) return [];

  // A log proves the commit happened, not that it's still open — check revealed state on-chain.
  const states = await client.multicall({
    allowFailure: false,
    contracts: logs.map((l) => ({
      address: letters,
      abi: lettersAbi,
      functionName: "commits" as const,
      args: [l.args.commitId as bigint],
    })),
  });

  return logs
    .map((l, i) => {
      const s = states[i] as unknown as readonly [string, number, boolean];
      return {
        commitId: l.args.commitId as bigint,
        count: Number(l.args.count),
        buyer: l.args.buyer as `0x${string}`,
        blockNumber: l.blockNumber ?? 0n,
        revealed: Boolean(s[2]),
      };
    });
}

/**
 * Has this Letters commit been revealed? One read of `commits(commitId)`, for the moment after the
 * server has broadcast a pack's reveal (or its answer was lost): the game waits on this before it
 * asks what the pack held. It throws on a failed read, so the caller can tell "not yet" from
 * "couldn't ask".
 */
export async function readLetterCommitRevealed(commitId: bigint): Promise<boolean> {
  const raw = (await getPublicClient().readContract({
    address: addressOf("letters"),
    abi: lettersAbi,
    functionName: "commits",
    args: [commitId],
  })) as unknown as readonly [string, number, boolean];
  return Boolean(raw[2]);
}

/**
 * One Letters commit as the chain has it, or null when no commit has that id yet (the read
 * reverts past the end of the list). For a commit whose id was PREDICTED (the daily letter's
 * bundle): the id means nothing until this says whose commit it is.
 */
export async function readLetterCommit(commitId: bigint): Promise<{ buyer: `0x${string}`; count: number; revealed: boolean } | null> {
  try {
    const raw = (await getPublicClient().readContract({
      address: addressOf("letters"),
      abi: lettersAbi,
      functionName: "commits",
      args: [commitId],
    })) as unknown as readonly [`0x${string}`, number, boolean];
    if (!raw[0] || /^0x0+$/.test(raw[0])) return null;
    return { buyer: raw[0], count: Number(raw[1]), revealed: Boolean(raw[2]) };
  } catch (err) {
    // A revert is "no such commit yet"; anything else (the node didn't answer) is not an answer.
    if (/revert|out of bounds|0x32|Panic/i.test(String((err as Error)?.message ?? err))) return null;
    throw err;
  }
}

/**
 * Poll until a commit appears that wasn't in `knownIds`.
 *
 * Callers discovering a commit they JUST created cannot use `readPendingCommits` directly: logs are
 * not queryable the instant a transaction mines, and a single read returns an empty list that is
 * indistinguishable from "the commit failed". Verified against Sepolia — the same query returned 0
 * immediately after mining and 1 a moment later.
 *
 * Returns null on timeout, which the caller must treat as "unknown", never as "failed": the commit
 * may well exist, and the money is already spent.
 */
export async function waitForNewCommit(
  player: `0x${string}`,
  knownIds: readonly bigint[],
  { timeoutMs = 60_000, intervalMs = 2_000 }: { timeoutMs?: number; intervalMs?: number } = {},
): Promise<PendingCommit | null> {
  const known = new Set(knownIds.map(String));
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const pending = await readPendingCommits(player);
    const fresh = pending.find((c) => !known.has(String(c.commitId)));
    if (fresh) return fresh;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return null;
}

/**
 * Discover a freshly-created Rolls or Prestige commit.
 *
 * Same problem as Letters: `commitLooseRoll` / `commitWordRoll` / `commitPrestige` return the
 * commitId as a Solidity return value, unreachable through `wallet_sendCalls`. The indexed
 * `RollCommitted` / `PrestigeCommitted` events are the only way to learn it.
 *
 * Polls, because logs are not queryable the instant a transaction mines — a single empty query is
 * indistinguishable from "the commit never happened", and here the player has already paid the fee.
 * Returns null on timeout, meaning UNKNOWN, never failed.
 */
async function waitForCommitVia(
  fetchIds: () => Promise<bigint[]>,
  isRevealed: (id: bigint) => Promise<boolean>,
  knownIds: readonly bigint[],
  { timeoutMs = 60_000, intervalMs = 2_000 }: { timeoutMs?: number; intervalMs?: number } = {},
): Promise<bigint | null> {
  const known = new Set(knownIds.map(String));
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const id of await fetchIds()) {
      if (known.has(String(id))) continue;
      if (!(await isRevealed(id))) return id;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return null;
}

const ROLL_COMMITTED = {
  type: "event",
  name: "RollCommitted",
  inputs: [
    { name: "commitId", type: "uint256", indexed: true },
    { name: "owner", type: "address", indexed: true },
    { name: "letterIndex", type: "uint8", indexed: false },
    { name: "kind", type: "uint8", indexed: false },
    { name: "pity", type: "uint32", indexed: false },
  ],
} as const;

const PRESTIGE_COMMITTED = {
  type: "event",
  name: "PrestigeCommitted",
  inputs: [
    { name: "commitId", type: "uint256", indexed: true },
    { name: "tokenId", type: "uint256", indexed: true },
    { name: "owner", type: "address", indexed: true },
    { name: "pity", type: "uint32", indexed: false },
  ],
} as const;

/** Open (unrevealed) roll commit ids for a player — used to snapshot before committing. */
export async function readOpenRollCommits(owner: `0x${string}`): Promise<bigint[]> {
  const rolls = addressOf("rolls");
  const client = getPublicClient();
  const logs = await client.getLogs({ address: rolls, event: ROLL_COMMITTED, args: { owner }, fromBlock: deployBlock(), toBlock: "latest" });
  const out: bigint[] = [];
  for (const l of logs) {
    const id = l.args.commitId as bigint;
    const c = (await client.readContract({ address: rolls, abi: rollsAbi, functionName: "commits", args: [id] })) as unknown as readonly [string, number, number, number, boolean, number, bigint];
    if (!c[4]) out.push(id);
  }
  return out;
}

export async function waitForNewRollCommit(owner: `0x${string}`, knownIds: readonly bigint[]): Promise<bigint | null> {
  const rolls = addressOf("rolls");
  return waitForCommitVia(
    async () => {
      const logs = await getPublicClient().getLogs({ address: rolls, event: ROLL_COMMITTED, args: { owner }, fromBlock: deployBlock(), toBlock: "latest" });
      return logs.map((l) => l.args.commitId as bigint);
    },
    async (id) => {
      const c = (await getPublicClient().readContract({ address: rolls, abi: rollsAbi, functionName: "commits", args: [id] })) as unknown as readonly [string, number, number, number, boolean, number, bigint];
      return Boolean(c[4]);
    },
    knownIds,
  );
}

/**
 * A round's new commits (decisions.md #94): for each letter of `letters`, the newest commit of
 * `owner` on it that is not in `knownIds` and not revealed, from the chain's RollCommitted logs.
 * Waits until every letter has one or the time runs out, and returns what it found. A letter
 * missing from the answer is a PAID roll not seen yet: unknown, never "not rolled".
 */
export async function waitForRoundCommits(
  owner: `0x${string}`,
  knownIds: readonly bigint[],
  letters: readonly number[],
  { timeoutMs = 60_000, intervalMs = 2_000 }: { timeoutMs?: number; intervalMs?: number } = {},
): Promise<{ id: bigint; letterIndex: number }[]> {
  const rolls = addressOf("rolls");
  const client = getPublicClient();
  const known = new Set(knownIds.map(String));
  const want = new Set(letters);
  const found = new Map<number, bigint>();
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const logs = await client.getLogs({ address: rolls, event: ROLL_COMMITTED, args: { owner }, fromBlock: deployBlock(), toBlock: "latest" });
    // Newest first, so a letter's new commit is met before its old ones.
    for (const l of [...logs].reverse()) {
      const id = l.args.commitId as bigint;
      const li = Number(l.args.letterIndex);
      if (known.has(String(id)) || !want.has(li) || found.has(li)) continue;
      const c = (await client.readContract({ address: rolls, abi: rollsAbi, functionName: "commits", args: [id] })) as unknown as readonly [string, number, number, number, boolean, number, bigint];
      if (c[4]) known.add(String(id)); // revealed stays revealed: never read it again
      else found.set(li, id);
    }
    if (found.size === want.size || Date.now() >= deadline) break;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return [...found].map(([letterIndex, id]) => ({ id, letterIndex }));
}

/**
 * The unrevealed roll on (owner, letter), if any. Rolls allows only one at a time per pity key
 * (Rolls.rollOpen), so a new roll on that letter would revert until this one is revealed. Found
 * from the commit events, not `hasOpenRoll`, so it also works against a deployment that predates
 * that view (where it simply finds the stranded roll worth finishing anyway).
 *
 * `skip`: commits the caller KNOWS are revealed. A node behind the chain can still read one as open,
 * so the scan passes over them and keeps looking: stopping there would miss a later roll that
 * really is open (Bugbot on #181).
 */
export interface OpenRollInfo {
  id: bigint;
  letterIndex: number;
  kind: number;
  pos: number;
  tokenId: bigint;
}

/**
 * The unrevealed roll on (owner, letter), with its kind, word tokenId, and escrow position, so a
 * word round can tell whether an unfinished roll belongs to THIS word slot or to a loose letter /
 * another word.
 */
export async function readOpenRollInfoFor(
  owner: `0x${string}`,
  letterIndex: number,
  skip?: ReadonlySet<string>,
): Promise<OpenRollInfo | null> {
  const rolls = addressOf("rolls");
  const client = getPublicClient();
  const logs = await client.getLogs({ address: rolls, event: ROLL_COMMITTED, args: { owner }, fromBlock: deployBlock(), toBlock: "latest" });
  for (const l of logs) {
    if (Number(l.args.letterIndex) !== letterIndex) continue;
    const id = l.args.commitId as bigint;
    if (skip?.has(String(id))) continue;
    const c = (await client.readContract({ address: rolls, abi: rollsAbi, functionName: "commits", args: [id] })) as unknown as readonly [string, number, number, number, boolean, number, bigint];
    if (!c[4]) {
      return { id, letterIndex: Number(c[1]), kind: Number(c[2]), pos: Number(c[3]), tokenId: c[6] };
    }
  }
  return null;
}

export async function readOpenRollFor(
  owner: `0x${string}`,
  letterIndex: number,
  skip?: ReadonlySet<string>,
): Promise<bigint | null> {
  const info = await readOpenRollInfoFor(owner, letterIndex, skip);
  return info ? info.id : null;
}

/**
 * The unrevealed ascension on a Word, by anyone (Prestige.attemptOpen is per token).
 *
 * `skip`: commits the caller KNOWS are revealed (it read `revealed` itself). "Try again" commits
 * seconds after a reveal, and a node a block behind can still read that commit as open: taken for
 * "your unfinished ascension", it would ask the server to reveal a finished commit and strand a
 * sheet with nothing stranded. The scan passes over them and keeps looking, as `readOpenRollFor` does.
 */
export async function readOpenPrestigeFor(tokenId: bigint, skip?: ReadonlySet<string>): Promise<bigint | null> {
  const prestige = addressOf("prestige");
  const client = getPublicClient();
  const logs = await client.getLogs({ address: prestige, event: PRESTIGE_COMMITTED, args: { tokenId }, fromBlock: deployBlock(), toBlock: "latest" });
  for (const l of logs) {
    const id = l.args.commitId as bigint;
    if (skip?.has(String(id))) continue;
    const c = (await client.readContract({ address: prestige, abi: prestigeAbi, functionName: "commits", args: [id] })) as unknown as readonly [bigint, string, boolean, number];
    if (!c[2]) return id;
  }
  return null;
}

/** An ascension attempt as the chain has it, with its word's stage and pity from the same block. */
export interface PrestigeAttempt {
  /** The reveal is on chain. Until it is, `level` and `pity` are the word's state before it. */
  revealed: boolean;
  /** The word's stage now (Words.prestigeLevel). */
  level: number;
  /** The word's misses in a row now (Prestige.prestigePity). */
  pity: number;
}

/**
 * Has this attempt been revealed, and where did it leave the word? One multicall, so the three
 * answers are from one block: once `revealed` is true, `level` and `pity` are what that reveal set.
 * That makes this the attempt's result as the chain applied it. The signed outcome isn't: a signed
 * success no longer counts if the word was unstaked or changed hands first (Prestige.reveal).
 */
export async function readPrestigeAttempt(commitId: bigint, tokenId: bigint): Promise<PrestigeAttempt> {
  const prestige = addressOf("prestige");
  const [commit, level, pity] = await getPublicClient().multicall({
    allowFailure: false,
    contracts: [
      { address: prestige, abi: prestigeAbi, functionName: "commits" as const, args: [commitId] },
      { address: addressOf("words"), abi: wordsAbi, functionName: "prestigeLevel" as const, args: [tokenId] },
      { address: prestige, abi: prestigeAbi, functionName: "prestigePity" as const, args: [tokenId] },
    ],
  });
  return { revealed: Boolean((commit as unknown as readonly unknown[])[2]), level: Number(level), pity: Number(pity) };
}

/** Open (unrevealed) prestige commit ids for a player. */
export async function readOpenPrestigeCommits(owner: `0x${string}`): Promise<bigint[]> {
  const prestige = addressOf("prestige");
  const client = getPublicClient();
  const logs = await client.getLogs({ address: prestige, event: PRESTIGE_COMMITTED, args: { owner }, fromBlock: deployBlock(), toBlock: "latest" });
  const out: bigint[] = [];
  for (const l of logs) {
    const id = l.args.commitId as bigint;
    const c = (await client.readContract({ address: prestige, abi: prestigeAbi, functionName: "commits", args: [id] })) as unknown as readonly [bigint, string, boolean, number];
    if (!c[2]) out.push(id);
  }
  return out;
}

export async function waitForNewPrestigeCommit(owner: `0x${string}`, knownIds: readonly bigint[]): Promise<bigint | null> {
  const prestige = addressOf("prestige");
  return waitForCommitVia(
    async () => {
      const logs = await getPublicClient().getLogs({ address: prestige, event: PRESTIGE_COMMITTED, args: { owner }, fromBlock: deployBlock(), toBlock: "latest" });
      return logs.map((l) => l.args.commitId as bigint);
    },
    async (id) => {
      const c = (await getPublicClient().readContract({ address: prestige, abi: prestigeAbi, functionName: "commits", args: [id] })) as unknown as readonly [bigint, string, boolean, number];
      return Boolean(c[2]);
    },
    knownIds,
  );
}

export interface DayState {
  /** The contract's day index: uint32(block.timestamp / 1 days). */
  chainDay: number;
  /** Seconds until the next UTC midnight — the chain's reset, NOT the player's local midnight. */
  secondsUntilReset: number;
  /** True when this FID has already taken today's daily. */
  dailyUsed: boolean;
}

/**
 * Day-boundary state, read from chain time.
 *
 * The daily resets at UTC midnight because the contract computes `block.timestamp / 1 days`. Any
 * countdown driven by a local-midnight calculation is wrong for every player outside UTC, and wrong
 * in the direction that tells them the daily is available when the contract will reject it.
 */
/**
 * Today's daily state for a player, across EVERY key they could claim under (dailyKeysFor): the
 * server refuses a daily when any one was used today, so "claimed" must mean the same here.
 */
export async function readDayState(keys: bigint | readonly bigint[]): Promise<DayState> {
  const letters = addressOf("letters");
  const list = typeof keys === "bigint" ? [keys] : [...keys];
  const [now, ...used] = await Promise.all([
    readChainTime(),
    ...list.map(
      (k) =>
        getPublicClient().readContract({
          address: letters,
          abi: lettersAbi,
          functionName: "dailyUsed",
          args: [k],
        }) as Promise<number | bigint>,
    ),
  ]);
  const day = Math.floor((now as number) / 86_400);
  return {
    chainDay: day,
    secondsUntilReset: (day + 1) * 86_400 - (now as number),
    // The contract stores day+1 so that 0 means "never" — comparing against the raw day is off by one.
    dailyUsed: used.some((u) => Number(u) === day + 1),
  };
}

/** Whether `profile` has already spent its free daily wake onchain for UTC `day`. */
export async function readFreeSnackUsedOnDay(profile: `0x${string}`, day: number): Promise<boolean> {
  const used = (await getPublicClient().readContract({
    address: addressOf("staking"),
    abi: stakingAbi,
    functionName: "freeSnackDayPlusOne",
    args: [profile],
  })) as number | bigint;
  return Number(used) === day + 1;
}

/** Per-letter pity streaks for a player, indexed 0..25. Drives the roll odds the UI shows. */
export async function readPity(player: `0x${string}`): Promise<number[]> {
  const rolls = addressOf("rolls");
  const r = await getPublicClient().multicall({
    allowFailure: false,
    contracts: Array.from({ length: 26 }, (_, i) => ({
      address: rolls,
      abi: rollsAbi,
      functionName: "pityOf" as const,
      args: [player, i],
    })),
  });
  return (r as unknown as number[]).map(Number);
}

export interface ChainWord {
  /** UPPERCASE dictionary key — the UI's primary key. */
  word: string;
  tokenId: bigint;
  /** Per-position case of the five escrowed letters (true = UPPERCASE). */
  upper: boolean[];
  staked: boolean;
  daysUnfed: number;
  /** Staking.lastFed, unix seconds (0 = never). Lets the word sheet say WHEN it gets peckish. */
  lastFedAt: number;
  prestigeLevel: number;
  /** Prestige.prestigePity: misses since the word's last ascension hit (the word ladder's pity). */
  prestigePity: number;
}

// From the generated ABI, never a hand copy: a copy kept `bool uppercase` after Claimed changed to
// `uint8 upperMask` (decisions.md #17), and a log filter on the old signature matches nothing.
const CLAIMED_EVENT = getAbiItem({ abi: wordsAbi, name: "Claimed" });

const TRANSFER_EVENT = {
  type: "event",
  name: "Transfer",
  inputs: [
    { name: "from", type: "address", indexed: true },
    { name: "to", type: "address", indexed: true },
    { name: "tokenId", type: "uint256", indexed: true },
  ],
} as const;

const STAKED_EVENT = {
  type: "event",
  name: "Staked",
  inputs: [
    { name: "tokenId", type: "uint256", indexed: true },
    { name: "staker", type: "address", indexed: true },
  ],
} as const;

/**
 * Every Word the player beneficially owns.
 *
 * Two things make this harder than `ownerOf`:
 *
 *  1. STAKING TRANSFERS THE NFT. `Words.ownerOf(tokenId)` returns the Staking contract for anything
 *     staked, so filtering on it silently drops exactly the words that earn yield and hold jackpot
 *     tickets. It presents as "my best words vanished" and looks like a claim bug. Ownership is
 *     resolved through `Staking.stakerOf`, falling back to `ownerOf` for unstaked ones.
 *
 *  2. tokenId IS keccak256(word), which is ONE-WAY. There is no on-chain path from an id back to its
 *     word, so the string has to come from the `Claimed` event — hence the unfiltered Claimed scan
 *     building an id→word map. A word acquired by transfer has no Claimed event naming this player,
 *     which is why the map is built from all of them rather than only the player's.
 */
export async function readOwnedWords(player: `0x${string}`): Promise<ChainWord[]> {
  return (await readWordsHeld(player)).words;
}

/**
 * The player's words now (`words`, as readOwnedWords), and the id of every word this wallet has
 * SPELLED (`spelled`): every word a `Claimed` event names it as the claimer of. The card faces that
 * open by words count these (lib/scenes; the owner, 2026-11-28: "bought words shouldn't count").
 *
 * It costs no scan of its own: the unfiltered `Claimed` scan below is already read, for each word's
 * letters (a token id is a one-way hash of its word), and each of its logs names who claimed. A
 * word bought on the Market or sent by another player reaches a wallet by a transfer with no
 * `Claimed` of its own, so it is never in `spelled`. A word that was spelled and then dissolved or
 * sold stays in it: the event is on the chain for good. (Until this rule the count was every word
 * ever HELD, read from the transfers in.)
 */
export async function readWordsHeld(player: `0x${string}`): Promise<{ words: ChainWord[]; spelled: string[]; spellCounts: Record<string, number> }> {
  const words = addressOf("words");
  const staking = addressOf("staking");
  const prestige = addressOf("prestige");
  const client = getPublicClient();
  const from = deployBlock();

  const [claimedAll, transfersIn, stakedByPlayer, now] = await Promise.all([
    client.getLogs({ address: words, event: CLAIMED_EVENT, fromBlock: from, toBlock: "latest" }),
    client.getLogs({ address: words, event: TRANSFER_EVENT, args: { to: player }, fromBlock: from, toBlock: "latest" }),
    client.getLogs({ address: staking, event: STAKED_EVENT, args: { staker: player }, fromBlock: from, toBlock: "latest" }),
    readChainTime(),
  ]);

  const wordById = new Map<string, string>();
  for (const l of claimedAll) wordById.set(String(l.args.tokenId), String(l.args.word).toUpperCase());
  const spelled = spelledBy(claimedAll.map((l) => ({ tokenId: String(l.args.tokenId), claimer: String(l.args.owner) })), player);
  const spellCounts = spellCountsBy(claimedAll.map((l) => ({ word: String(l.args.word), claimer: String(l.args.owner) })), player);

  const candidates = new Set<string>();
  for (const l of transfersIn) candidates.add(String(l.args.tokenId));
  for (const l of stakedByPlayer) candidates.add(String(l.args.tokenId));
  if (candidates.size === 0) return { words: [], spelled, spellCounts };

  const ids = [...candidates].map((s) => BigInt(s));

  // Resolve current beneficial ownership. allowFailure because ownerOf REVERTS
  // (ERC721NonexistentToken) for a dissolved word, which would otherwise poison the whole aggregate.
  const ownership = await client.multicall({
    allowFailure: true,
    contracts: ids.flatMap((id) => [
      { address: staking, abi: stakingAbi, functionName: "stakerOf" as const, args: [id] },
      { address: words, abi: wordsAbi, functionName: "ownerOf" as const, args: [id] },
    ]),
  });

  const owned: bigint[] = [];
  const stakedFlag = new Map<string, boolean>();
  ids.forEach((id, i) => {
    const staker = ownership[i * 2];
    const owner = ownership[i * 2 + 1];
    const stakerAddr = staker.status === "success" ? String(staker.result) : ZERO;
    const ownerAddr = owner.status === "success" ? String(owner.result) : ZERO;
    const isStaked = stakerAddr.toLowerCase() === player.toLowerCase();
    const isHeld = ownerAddr.toLowerCase() === player.toLowerCase();
    if (isStaked || isHeld) {
      owned.push(id);
      stakedFlag.set(String(id), isStaked);
    }
  });
  if (owned.length === 0) return { words: [], spelled, spellCounts };

  // Per-word detail. escrowLetter is 5 calls each because `escrows` is internal — there is no
  // whole-struct getter (Words.sol:44).
  const detail = await client.multicall({
    allowFailure: false,
    contracts: owned.flatMap((id) => [
      { address: words, abi: wordsAbi, functionName: "prestigeLevel" as const, args: [id] },
      { address: staking, abi: stakingAbi, functionName: "lastFed" as const, args: [id] },
      // A re-claimed word (dissolved, then claimed again) keeps the old lastFed, but Staking.stake
      // resets the clock when lastFed < claimedAt: such a word starts full, not starving.
      { address: words, abi: wordsAbi, functionName: "claimedAt" as const, args: [id] },
      // The ascension pity, so the word sheet shows the next stage's real odds, not the first try's.
      { address: prestige, abi: prestigeAbi, functionName: "prestigePity" as const, args: [id] },
      ...Array.from({ length: 5 }, (_, pos) => ({
        address: words,
        abi: wordsAbi,
        functionName: "escrowLetter" as const,
        args: [id, pos],
      })),
    ]),
  });

  const PER = 9;
  const held = owned.map((id, i) => {
    const base = i * PER;
    const prestigeLevel = Number(detail[base]);
    const claimedAt = Number(detail[base + 2]);
    // The clock that staking will honor: none (0) when the last feed predates the current claim.
    const lastFed = Number(detail[base + 1]) < claimedAt ? 0 : Number(detail[base + 1]);
    const prestigePity = Number(detail[base + 3]);
    const upper = Array.from({ length: 5 }, (_, pos) => {
      const r = detail[base + 4 + pos] as unknown as readonly [number, boolean];
      return Boolean(r[1]);
    });
    return {
      word: wordById.get(String(id)) ?? "?????",
      tokenId: id,
      upper,
      staked: stakedFlag.get(String(id)) ?? false,
      // lastFed 0 means never fed; treat it as freshly claimed rather than infinitely starving.
      daysUnfed: lastFed === 0 ? 0 : Math.max(0, Math.floor((now - lastFed) / 86_400)),
      lastFedAt: lastFed,
      prestigeLevel,
      prestigePity,
    };
  });
  return { words: held, spelled, spellCounts };
}

/** The FeeRouter's three player-facing buckets, in whole $WORD — the real pots the screens show. */
export async function readFeeBuckets(): Promise<{ pool: number; jackpot: number; bounty: number }> {
  const feeRouter = addressOf("feeRouter");
  const r = await getPublicClient().multicall({
    allowFailure: false,
    contracts: (["poolBalance", "jackpotBalance", "bountyBalance"] as const).map((fn) => ({
      address: feeRouter,
      abi: feeRouterAbi,
      functionName: fn,
    })),
  });
  const [pool, jackpot, bounty] = r as unknown as [bigint, bigint, bigint];
  return { pool: toWholeWord(pool), jackpot: toWholeWord(jackpot), bounty: toWholeWord(bounty) };
}

/** The chain's current block timestamp — the only correct source for the UTC day boundary. */
export async function readChainTime(): Promise<number> {
  const block = await getPublicClient().getBlock();
  return Number(block.timestamp);
}
