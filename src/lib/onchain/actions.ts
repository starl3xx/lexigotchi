/**
 * Game actions as calldata.
 *
 * Every function here returns a `Call[]` for `sendCallsAttributed` — nothing in this file talks to a
 * wallet. That split is deliberate: the builders stay pure and testable, and the single place that
 * touches a provider stays the one that injects the ERC-8021 builder suffix, so attribution can't be
 * skipped by adding an action. `tests/no-write-bypass.test.ts` enforces it.
 *
 * Batches put approvals FIRST and are otherwise ordered. Note that `sendCallsAttributed` sets
 * `atomicRequired: false`, so a partial batch is possible — the approval lands and the action fails.
 * That's safe here (the worst case is an orphaned allowance) but it means the UI must re-read state
 * after a send rather than assume every call in the batch succeeded.
 */
import { encodeFunctionData, maxUint256 } from "viem";
import type { Call } from "./sendCalls";
import { addressOf, rollsHaveWordRounds, wordTokenAddress } from "./addresses";
import { lettersAbi, wordsAbi, rollsAbi, stakingAbi, prestigeAbi, erc20Abi, merkleEpochsAbi, itemFeesAbi } from "./abis";
import { stageFeeMultiple } from "@/lib/ascension";
import { claimFeeWei } from "@/lib/claimFee";
import { TIER_INDEX, type Tier } from "@/lib/economy";
import { erc20ApprovalCalls, operatorApprovalCalls, prestigeTotalNeeded, feedManyNeeded } from "./allowances";
import { NETWORK } from "./network";
import type { GameParams, PlayerState } from "./reads";

// --- minting ------------------------------------------------------------------------------------

export interface FreePackVoucher {
  fid: bigint;
  nonce: bigint;
  deadline: bigint;
  signature: `0x${string}`;
}

/** The campaign free pack. No approvals and no balance — the reason it's the first loop to wire. */
export function commitFreePackCalls(v: FreePackVoucher): Call[] {
  return [
    {
      to: addressOf("letters"),
      data: encodeFunctionData({
        abi: lettersAbi,
        functionName: "commitPackFree",
        args: [v.fid, v.nonce, v.deadline, v.signature],
      }),
    },
  ];
}

/** The FID-gated free daily. Also approval-free. */
export function commitFreeDailyCalls(v: { fid: bigint; deadline: bigint; signature: `0x${string}` }): Call[] {
  return [
    {
      to: addressOf("letters"),
      data: encodeFunctionData({
        abi: lettersAbi,
        functionName: "commitDailyFree",
        args: [v.fid, v.deadline, v.signature],
      }),
    },
  ];
}

/** A paid pack of five: approve $WORD to LETTERS (the collector, never FeeRouter), then commit. */
export function commitPackCalls(params: GameParams, player: PlayerState): Call[] {
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: addressOf("letters"),
      current: player.allowance.letters,
      needed: params.wei.pack,
    }),
    { to: addressOf("letters"), data: encodeFunctionData({ abi: lettersAbi, functionName: "commitPack" }) },
  ];
}

/**
 * Resolve a draw. The signature binds `commits[commitId].buyer`, not the caller, so this can be
 * relayed by anyone — which is what lets the backend push a losing reveal rather than leaving a paid
 * commit stranded forever (the contracts deliberately have no reveal expiry).
 */
export function revealCalls(commitId: bigint, letterIndexes: readonly number[], signature: `0x${string}`): Call[] {
  return [
    {
      to: addressOf("letters"),
      data: encodeFunctionData({
        abi: lettersAbi,
        functionName: "reveal",
        args: [commitId, letterIndexes as number[], signature],
      }),
    },
  ];
}

// --- words --------------------------------------------------------------------------------------

/**
 * Words.claim as the contracts deployed before the claim fee by rarity have it (decisions.md #60):
 * no tier argument. Kept by hand because `npm run derive:abis` only knows the current contract, and
 * Base Sepolia ran the older Words until its reset of 2026-12-02. Its selectors are pinned by
 * tests/claim-calls.test.ts (0x527c5082 and 0x67a6f93d), so a typo here can't pass for the real thing.
 */
export const LEGACY_CLAIM_ABI = [
  {
    type: "function",
    name: "claim",
    inputs: [
      { name: "word_", type: "string", internalType: "string" },
      { name: "upperMask", type: "uint8", internalType: "uint8" },
      { name: "proof", type: "bytes32[]", internalType: "bytes32[]" },
    ],
    outputs: [{ name: "tokenId", type: "uint256", internalType: "uint256" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "claim",
    inputs: [
      { name: "word_", type: "string", internalType: "string" },
      { name: "upperMask", type: "uint8", internalType: "uint8" },
      { name: "proof", type: "bytes32[]", internalType: "bytes32[]" },
      { name: "deadline", type: "uint256", internalType: "uint256" },
      { name: "sig", type: "bytes", internalType: "bytes" },
    ],
    outputs: [{ name: "tokenId", type: "uint256", internalType: "uint256" }],
    stateMutability: "nonpayable",
  },
] as const;

/**
 * Claim a word. Three calls: the 1155 operator approval, the $WORD allowance for the claim fee, then
 * the claim. `word` must be UPPERCASE — the contract requires 'A'..'Z' (Words.sol:108), the merkle
 * leaf is over that same string, and tokenId is keccak256 of it. `upperMask` names each letter's
 * case (bit k ⇒ position k UPPERCASE; any mix, decisions.md #17): `caseMask` in the game state.
 *
 * `tier` is the tier the PROOF ROUTE returned with the proof (its leaf's tier, decisions.md #60),
 * never the caller's own lookup: the claim must name the leaf's tier or the proof fails. On a Words
 * with the ladder it is required (the claim names it, and the allowance covers that tier's fee);
 * null means a Words without the ladder, and the call is the older three-argument claim, byte for
 * byte, at the flat price.
 *
 * `salt` is the leaf's salt, also from the proof route (decisions.md #108): a Words with the ladder
 * checks (word, tier, salt) leaves, so the claim names it beside the tier. Required with a tier;
 * ignored by the older call.
 */
export function claimCalls(
  word: string,
  proof: readonly `0x${string}`[],
  tier: Tier | null,
  salt: `0x${string}` | null,
  upperMask: number,
  params: GameParams,
  player: PlayerState,
  /**
   * The server's voucher, for a word still inside its set's first day (POST /api/sets/voucher;
   * Words.claim's voucher form). Without one this is the plain claim: only a Words deployed with the
   * gate has the other form, and only the server says a word is gated. The voucher names no tier.
   */
  voucher?: { deadline: bigint; sig: `0x${string}` },
): Call[] {
  const words = addressOf("words");
  const W = word.toUpperCase();
  const p = proof as `0x${string}`[];
  let data: `0x${string}`;
  if (tier === null) {
    if (params.claimTierBps) throw new Error("This Words charges by rarity: the claim needs the proof's tier.");
    data = voucher
      ? encodeFunctionData({ abi: LEGACY_CLAIM_ABI, functionName: "claim", args: [W, upperMask, p, voucher.deadline, voucher.sig] })
      : encodeFunctionData({ abi: LEGACY_CLAIM_ABI, functionName: "claim", args: [W, upperMask, p] });
  } else {
    if (!salt) throw new Error("This Words checks salted leaves: the claim needs the proof's salt.");
    const t = TIER_INDEX[tier];
    data = voucher
      ? encodeFunctionData({ abi: wordsAbi, functionName: "claim", args: [W, t, salt, upperMask, p, voucher.deadline, voucher.sig] })
      : encodeFunctionData({ abi: wordsAbi, functionName: "claim", args: [W, t, salt, upperMask, p] });
  }
  return [
    ...operatorApprovalCalls({
      collection: addressOf("letters"),
      operator: words,
      approved: player.operator.lettersToWords,
    }),
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: words,
      current: player.allowance.words,
      // The fee the contract takes for THIS word: the base times the tier's multiplier.
      needed: tier === null ? params.wei.claim : claimFeeWei(params.wei.claim, params.claimTierBps, tier),
    }),
    { to: words, data },
  ];
}

/** Burn a word back into its five letters. No approval — it moves nothing the player must permit. */
export function dissolveCalls(tokenId: bigint, word: string): Call[] {
  return [
    {
      to: addressOf("words"),
      data: encodeFunctionData({ abi: wordsAbi, functionName: "dissolve", args: [tokenId, word.toUpperCase()] }),
    },
  ];
}

// --- staking ------------------------------------------------------------------------------------

/** Stake a word. Needs the 721 operator approval — setApprovalForAll, never a per-token approve. */
export function stakeCalls(tokenId: bigint, player: PlayerState): Call[] {
  const staking = addressOf("staking");
  return [
    ...operatorApprovalCalls({
      collection: addressOf("words"),
      operator: staking,
      approved: player.operator.wordsToStaking,
    }),
    { to: staking, data: encodeFunctionData({ abi: stakingAbi, functionName: "stake", args: [tokenId] }) },
  ];
}

/**
 * Let `wallet` (another of the player's wallets) feed, roll, and ascend the Words the CONNECTED wallet
 * stakes, or stop it. Sent by the staker itself; it moves nothing (Staking.setCaretaker).
 */
export function setCaretakerCalls(wallet: `0x${string}`, allowed: boolean): Call[] {
  return [
    {
      to: addressOf("staking"),
      data: encodeFunctionData({ abi: stakingAbi, functionName: "setCaretaker", args: [wallet, allowed] }),
    },
  ];
}

/** Today's free snack voucher for a staker's profile, from POST /api/care/free-snack. */
export interface SnackVoucher {
  staker: `0x${string}`;
  profile: `0x${string}`;
  /** Decimal seconds (JSON has no bigint). */
  deadline: string;
  sig: `0x${string}`;
}

/**
 * Feed `tokenIds`, the first with the profile's free snack for today (Staking.feedWithSnack); the
 * rest are paid. `tokenIds[0]` must be the voucher's staker's Word. Sized as if nothing were free:
 * another wallet of the profile may spend the snack first, and then the contract charges the first
 * feed too (no revert), so a (n-1) allowance would revert the batch.
 */
export function feedWithSnackCalls(tokenIds: readonly bigint[], voucher: SnackVoucher, params: GameParams, player: PlayerState): Call[] {
  const staking = addressOf("staking");
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: staking,
      current: player.allowance.staking,
      needed: feedManyNeeded(tokenIds.length, params.wei.snack, false),
    }),
    {
      to: staking,
      data: encodeFunctionData({
        abi: stakingAbi,
        functionName: "feedWithSnack",
        args: [tokenIds as bigint[], voucher.staker, voucher.profile, BigInt(voucher.deadline), voucher.sig],
      }),
    },
  ];
}

export function unstakeCalls(tokenId: bigint): Call[] {
  return [
    { to: addressOf("staking"), data: encodeFunctionData({ abi: stakingAbi, functionName: "unstake", args: [tokenId] }) },
  ];
}

/**
 * Feed one word, paid. The day's free snack comes only through `feedWithSnackCalls` (a server voucher
 * for the profile). There is no onchain guard against feeding an already-fed word, so the caller must
 * gate on hunger or it will happily burn a snack for nothing.
 */
export function feedCalls(tokenId: bigint, params: GameParams, player: PlayerState): Call[] {
  const staking = addressOf("staking");
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: staking,
      current: player.allowance.staking,
      needed: params.wei.snack,
    }),
    { to: staking, data: encodeFunctionData({ abi: stakingAbi, functionName: "feed", args: [tokenId] }) },
  ];
}

/**
 * Feed several, all paid (plain feedMany never frees one). Sized with feedManyNeeded: under-approving
 * reverts the ENTIRE batch, unlike the mock reducer which silently skips.
 */
export function feedManyCalls(
  tokenIds: readonly bigint[],
  params: GameParams,
  player: PlayerState,
): Call[] {
  const staking = addressOf("staking");
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: staking,
      current: player.allowance.staking,
      needed: feedManyNeeded(tokenIds.length, params.wei.snack, false),
    }),
    {
      to: staking,
      data: encodeFunctionData({ abi: stakingAbi, functionName: "feedMany", args: [tokenIds as bigint[]] }),
    },
  ];
}

// --- rolls & prestige ---------------------------------------------------------------------------

export function commitLooseRollCalls(letterIndex: number, params: GameParams, player: PlayerState): Call[] {
  const rolls = addressOf("rolls");
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: rolls,
      current: player.allowance.rolls,
      needed: params.wei.roll,
    }),
    { to: rolls, data: encodeFunctionData({ abi: rollsAbi, functionName: "commitLooseRoll", args: [letterIndex] }) },
  ];
}

/**
 * A round (decisions.md #94): one roll per letter in ONE transaction (Rolls.commitLooseRolls). The
 * approval covers every letter's full fee: under-approving reverts the whole round. Only on a Rolls
 * the registry says has it (`rollsHaveRounds`).
 */
export function commitLooseRollsCalls(letterIndexes: readonly number[], params: GameParams, player: PlayerState): Call[] {
  const rolls = addressOf("rolls");
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: rolls,
      current: player.allowance.rolls,
      needed: params.wei.roll * BigInt(letterIndexes.length),
    }),
    {
      to: rolls,
      data: encodeFunctionData({ abi: rollsAbi, functionName: "commitLooseRolls", args: [letterIndexes as number[]] }),
    },
  ];
}

export function commitWordRollCalls(tokenId: bigint, pos: number, params: GameParams, player: PlayerState): Call[] {
  const rolls = addressOf("rolls");
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: rolls,
      current: player.allowance.rolls,
      needed: params.wei.roll,
    }),
    { to: rolls, data: encodeFunctionData({ abi: rollsAbi, functionName: "commitWordRoll", args: [tokenId, pos] }) },
  ];
}

/**
 * Roll one or more escrowed lowercase positions of a single Word in one send (decisions.md #94).
 * Uses native `Rolls.commitWordRolls` when the deployed Rolls has it (`wordRollRounds`), and
 * otherwise batches individual `commitWordRoll` calls (one wallet confirmation on ERC-5792 smart
 * wallets, sequential fallback on legacy EOAs). A single position always calls `commitWordRoll`.
 */
export function commitWordRollsCalls(
  tokenId: bigint,
  positions: readonly number[],
  params: GameParams,
  player: PlayerState,
  opts: { native?: boolean } = {},
): Call[] {
  if (positions.length === 1) return commitWordRollCalls(tokenId, positions[0], params, player);
  const rolls = addressOf("rolls");
  const approval = erc20ApprovalCalls({
    token: wordTokenAddress(),
    spender: rolls,
    current: player.allowance.rolls,
    needed: params.wei.roll * BigInt(positions.length),
  });
  if (opts.native ?? rollsHaveWordRounds()) {
    return [
      ...approval,
      {
        to: rolls,
        data: encodeFunctionData({ abi: rollsAbi, functionName: "commitWordRolls", args: [tokenId, positions as number[]] }),
      },
    ];
  }
  return [
    ...approval,
    ...positions.map((pos) => ({
      to: rolls,
      data: encodeFunctionData({ abi: rollsAbi, functionName: "commitWordRoll", args: [tokenId, pos] }),
    })),
  ];
}

export function rollRevealCalls(commitId: bigint, success: boolean, signature: `0x${string}`): Call[] {
  return [
    {
      to: addressOf("rolls"),
      data: encodeFunctionData({ abi: rollsAbi, functionName: "reveal", args: [commitId, success, signature] }),
    },
  ];
}

/**
 * Ascend a word from `level` (its CURRENT stage). The allowance must cover the stage's fee + the
 * snack: commitPrestige collects TWICE in one transaction, so a fee-sized approval succeeds on the
 * first pull and reverts on the second. The word ladder prices a stage-N attempt at N × the base
 * `prestigeFee` (Prestige.stageFee), so the approval scales with the stage too.
 */
export function commitPrestigeCalls(tokenId: bigint, level: number, params: GameParams, player: PlayerState): Call[] {
  const prestige = addressOf("prestige");
  const stageFee = params.wei.prestigeFee * BigInt(stageFeeMultiple(level));
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: prestige,
      current: player.allowance.prestige,
      needed: prestigeTotalNeeded(stageFee, params.wei.prestigeSnackCost),
    }),
    { to: prestige, data: encodeFunctionData({ abi: prestigeAbi, functionName: "commitPrestige", args: [tokenId] }) },
  ];
}

export function prestigeRevealCalls(commitId: bigint, success: boolean, signature: `0x${string}`): Call[] {
  return [
    {
      to: addressOf("prestige"),
      data: encodeFunctionData({ abi: prestigeAbi, functionName: "reveal", args: [commitId, success, signature] }),
    },
  ];
}

// --- the Shop's item fees -------------------------------------------------------------------------

/**
 * Pay a Shop item's one-time $WORD fee for a target (ItemFees, decisions.md #90; for a case, a
 * word's token id). Approves exactly the fee when the allowance is short: never a standing
 * allowance. `quote` is the fee read just before, and it is also the cap (`maxWordIn`): a peg
 * that rose since makes the payment revert rather than charge more.
 */
export function payItemFeeCalls(a: { itemFees: `0x${string}`; itemId: number; target: bigint; quote: bigint; allowance: bigint }): Call[] {
  return [
    ...erc20ApprovalCalls({ token: wordTokenAddress(), spender: a.itemFees, current: a.allowance, needed: a.quote, strategy: "exact" }),
    { to: a.itemFees, data: encodeFunctionData({ abi: itemFeesAbi, functionName: "pay", args: [BigInt(a.itemId), a.target, a.quote] }) },
  ];
}

// --- testnet only -------------------------------------------------------------------------------

/**
 * Mint yourself mock $WORD. Exists ONLY because the Sepolia stand-in token has a permissionless
 * mint(); there is no equivalent on mainnet, so callers must gate on NETWORK.isTestnet and this
 * throws if anyone forgets.
 */
export function faucetCalls(to: `0x${string}`, whole: number): Call[] {
  if (!NETWORK.isTestnet) {
    throw new Error("The $WORD faucet exists only on testnet — there is no mint() on the real token.");
  }
  return [
    {
      to: wordTokenAddress(),
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: "mint",
        args: [to, BigInt(Math.max(1, Math.floor(whole))) * 10n ** 18n],
      }),
    },
  ];
}

/** Revoke every $WORD allowance the game holds — a courtesy escape hatch, not used by the game loop. */
export function revokeAllCalls(): Call[] {
  const token = wordTokenAddress();
  return (["letters", "words", "staking", "rolls", "prestige"] as const).map((k) => ({
    to: token,
    data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [addressOf(k), 0n] }),
  }));
}

export { maxUint256 };

export interface RewardClaim {
  stream: "yield" | "bounty";
  epochId: bigint;
  tokenId: bigint;
  /** The leaf's baked-in payee — claim() pays THIS address no matter who sends, which is what lets
   *  the connected wallet collect for every wallet in the union bag. */
  account: `0x${string}`;
  amount: bigint;
  proof: `0x${string}`[];
}

/** One call per claimable leaf; both streams batch into a single send. */
export function claimRewardCalls(claims: readonly RewardClaim[]): Call[] {
  return claims.map((c) => ({
    to: addressOf(c.stream === "yield" ? "yieldDistributor" : "bounty"),
    data: encodeFunctionData({
      abi: merkleEpochsAbi,
      functionName: "claim",
      args: [c.epochId, c.tokenId, c.account, c.amount, c.proof],
    }),
  }));
}
