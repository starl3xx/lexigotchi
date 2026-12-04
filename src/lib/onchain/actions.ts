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
import { encodeFunctionData, maxUint256, parseAbi } from "viem";
import type { Call } from "./sendCalls";
import { addressOf, feeCapsOn, rollsHaveWordRounds, wordTokenAddress } from "./addresses";
import { lettersAbi, wordsAbi, rollsAbi, stakingAbi, prestigeAbi, erc20Abi, merkleEpochsAbi, itemFeesAbi, letterpressAbi } from "./abis";
import { stageFeeMultiple } from "@/lib/ascension";
import { claimFeeWei } from "@/lib/claimFee";
import { TIER_INDEX, type Tier } from "@/lib/economy";
import { erc20ApprovalCalls, operatorApprovalCalls, prestigeTotalNeeded, feedManyNeeded } from "./allowances";
import { NETWORK } from "./network";
import type { GameParams, PlayerState } from "./reads";

// --- the fee caps -------------------------------------------------------------------------------

/**
 * Every paid builder takes these. `capped`: send the call that names the most it may charge
 * (decisions.md #116). It defaults to the registry's `feeCaps` (`feeCapsOn`); a fork check that
 * puts new code at an old address passes it by hand.
 *
 * The most is the price the player was SHOWN: the same `params.wei` figure the button priced and
 * the approval sized. The approvals are unlimited (`erc20ApprovalCalls`), so without this a repeg
 * between the read and the send would charge more than the player agreed to; with it, the contract
 * reverts `PriceAboveMax` and the game re-reads the price (`priceMoved`).
 */
export interface PaidOpts {
  capped?: boolean;
}

/**
 * The paid calls as a suite from before the fee caps has them (decisions.md #116): no most-price
 * argument. Kept by hand, like `LEGACY_CLAIM_ABI`, because `npm run derive:abis` knows only the
 * current contracts, and Base Sepolia's suite of 2026-12-02 predates the caps. Its selectors are
 * pinned by tests/fee-caps.test.ts, so a typo here can't pass for the real thing.
 */
export const UNCAPPED_ABI = {
  letters: parseAbi(["function commitPack() returns (uint256 commitId)"]),
  words: parseAbi([
    "function claim(string word_, uint8 tier, bytes32 salt, uint8 upperMask, bytes32[] proof) returns (uint256 tokenId)",
    "function claim(string word_, uint8 tier, bytes32 salt, uint8 upperMask, bytes32[] proof, uint256 deadline, bytes sig) returns (uint256 tokenId)",
  ]),
  rolls: parseAbi([
    "function commitLooseRoll(uint8 letterIndex) returns (uint256 commitId)",
    "function commitLooseRolls(uint8[] letterIndexes) returns (uint256 firstCommitId)",
    "function commitWordRoll(uint256 tokenId, uint8 pos) returns (uint256 commitId)",
    "function commitWordRolls(uint256 tokenId, uint8[] positions) returns (uint256 firstCommitId)",
  ]),
  staking: parseAbi([
    "function feed(uint256 tokenId)",
    "function feedMany(uint256[] tokenIds)",
    "function feedWithSnack(uint256[] tokenIds, address staker, address profile, uint256 deadline, bytes sig)",
  ]),
  prestige: parseAbi(["function commitPrestige(uint256 tokenId) returns (uint256 commitId)"]),
} as const;

const capsOn = (opts: PaidOpts) => opts.capped ?? feeCapsOn();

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
export function commitPackCalls(params: GameParams, player: PlayerState, opts: PaidOpts = {}): Call[] {
  const data = capsOn(opts)
    ? encodeFunctionData({ abi: lettersAbi, functionName: "commitPack", args: [params.wei.pack] })
    : encodeFunctionData({ abi: UNCAPPED_ABI.letters, functionName: "commitPack" });
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: addressOf("letters"),
      current: player.allowance.letters,
      needed: params.wei.pack,
    }),
    { to: addressOf("letters"), data },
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
  opts: PaidOpts = {},
): Call[] {
  const words = addressOf("words");
  const W = word.toUpperCase();
  const p = proof as `0x${string}`[];
  // The fee the contract takes for THIS word: the base times the tier's multiplier. With the caps,
  // the claim names it as the most it may take (a Words without the ladder predates the caps).
  const fee = tier === null ? params.wei.claim : claimFeeWei(params.wei.claim, params.claimTierBps, tier);
  let data: `0x${string}`;
  if (tier === null) {
    if (params.claimTierBps) throw new Error("This Words charges by rarity: the claim needs the proof's tier.");
    data = voucher
      ? encodeFunctionData({ abi: LEGACY_CLAIM_ABI, functionName: "claim", args: [W, upperMask, p, voucher.deadline, voucher.sig] })
      : encodeFunctionData({ abi: LEGACY_CLAIM_ABI, functionName: "claim", args: [W, upperMask, p] });
  } else {
    if (!salt) throw new Error("This Words checks salted leaves: the claim needs the proof's salt.");
    const t = TIER_INDEX[tier];
    if (capsOn(opts)) {
      data = voucher
        ? encodeFunctionData({ abi: wordsAbi, functionName: "claim", args: [W, t, salt, upperMask, p, voucher.deadline, voucher.sig, fee] })
        : encodeFunctionData({ abi: wordsAbi, functionName: "claim", args: [W, t, salt, upperMask, p, fee] });
    } else {
      data = voucher
        ? encodeFunctionData({ abi: UNCAPPED_ABI.words, functionName: "claim", args: [W, t, salt, upperMask, p, voucher.deadline, voucher.sig] })
        : encodeFunctionData({ abi: UNCAPPED_ABI.words, functionName: "claim", args: [W, t, salt, upperMask, p] });
    }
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
      needed: fee,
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
export function feedWithSnackCalls(
  tokenIds: readonly bigint[],
  voucher: SnackVoucher,
  params: GameParams,
  player: PlayerState,
  opts: PaidOpts = {},
): Call[] {
  const staking = addressOf("staking");
  const ids = tokenIds as bigint[];
  const data = capsOn(opts)
    ? encodeFunctionData({
        abi: stakingAbi,
        functionName: "feedWithSnack",
        args: [ids, voucher.staker, voucher.profile, BigInt(voucher.deadline), voucher.sig, params.wei.snack],
      })
    : encodeFunctionData({
        abi: UNCAPPED_ABI.staking,
        functionName: "feedWithSnack",
        args: [ids, voucher.staker, voucher.profile, BigInt(voucher.deadline), voucher.sig],
      });
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: staking,
      current: player.allowance.staking,
      needed: feedManyNeeded(tokenIds.length, params.wei.snack, false),
    }),
    { to: staking, data },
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
export function feedCalls(tokenId: bigint, params: GameParams, player: PlayerState, opts: PaidOpts = {}): Call[] {
  const staking = addressOf("staking");
  const data = capsOn(opts)
    ? encodeFunctionData({ abi: stakingAbi, functionName: "feed", args: [tokenId, params.wei.snack] })
    : encodeFunctionData({ abi: UNCAPPED_ABI.staking, functionName: "feed", args: [tokenId] });
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: staking,
      current: player.allowance.staking,
      needed: params.wei.snack,
    }),
    { to: staking, data },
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
  opts: PaidOpts = {},
): Call[] {
  const staking = addressOf("staking");
  const ids = tokenIds as bigint[];
  // The most is each word's snack: feedMany checks it once a word.
  const data = capsOn(opts)
    ? encodeFunctionData({ abi: stakingAbi, functionName: "feedMany", args: [ids, params.wei.snack] })
    : encodeFunctionData({ abi: UNCAPPED_ABI.staking, functionName: "feedMany", args: [ids] });
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: staking,
      current: player.allowance.staking,
      needed: feedManyNeeded(tokenIds.length, params.wei.snack, false),
    }),
    { to: staking, data },
  ];
}

// --- rolls & prestige ---------------------------------------------------------------------------

export function commitLooseRollCalls(letterIndex: number, params: GameParams, player: PlayerState, opts: PaidOpts = {}): Call[] {
  const rolls = addressOf("rolls");
  const data = capsOn(opts)
    ? encodeFunctionData({ abi: rollsAbi, functionName: "commitLooseRoll", args: [letterIndex, params.wei.roll] })
    : encodeFunctionData({ abi: UNCAPPED_ABI.rolls, functionName: "commitLooseRoll", args: [letterIndex] });
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: rolls,
      current: player.allowance.rolls,
      needed: params.wei.roll,
    }),
    { to: rolls, data },
  ];
}

/**
 * A round (decisions.md #94): one roll per letter in ONE transaction (Rolls.commitLooseRolls). The
 * approval covers every letter's full fee: under-approving reverts the whole round. Only on a Rolls
 * the registry says has it (`rollsHaveRounds`). The most is ONE letter's fee: the contract checks
 * the roll price once a letter, as each letter pays the full fee.
 */
export function commitLooseRollsCalls(
  letterIndexes: readonly number[],
  params: GameParams,
  player: PlayerState,
  opts: PaidOpts = {},
): Call[] {
  const rolls = addressOf("rolls");
  const idx = letterIndexes as number[];
  const data = capsOn(opts)
    ? encodeFunctionData({ abi: rollsAbi, functionName: "commitLooseRolls", args: [idx, params.wei.roll] })
    : encodeFunctionData({ abi: UNCAPPED_ABI.rolls, functionName: "commitLooseRolls", args: [idx] });
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: rolls,
      current: player.allowance.rolls,
      needed: params.wei.roll * BigInt(letterIndexes.length),
    }),
    { to: rolls, data },
  ];
}

/** One position's word roll: the encoded call, capped or not (`commitWordRollsCalls` batches several). */
function wordRollData(tokenId: bigint, pos: number, params: GameParams, capped: boolean): `0x${string}` {
  return capped
    ? encodeFunctionData({ abi: rollsAbi, functionName: "commitWordRoll", args: [tokenId, pos, params.wei.roll] })
    : encodeFunctionData({ abi: UNCAPPED_ABI.rolls, functionName: "commitWordRoll", args: [tokenId, pos] });
}

export function commitWordRollCalls(tokenId: bigint, pos: number, params: GameParams, player: PlayerState, opts: PaidOpts = {}): Call[] {
  const rolls = addressOf("rolls");
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: rolls,
      current: player.allowance.rolls,
      needed: params.wei.roll,
    }),
    { to: rolls, data: wordRollData(tokenId, pos, params, capsOn(opts)) },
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
  opts: { native?: boolean } & PaidOpts = {},
): Call[] {
  if (positions.length === 1) return commitWordRollCalls(tokenId, positions[0], params, player, opts);
  const rolls = addressOf("rolls");
  const capped = capsOn(opts);
  const approval = erc20ApprovalCalls({
    token: wordTokenAddress(),
    spender: rolls,
    current: player.allowance.rolls,
    needed: params.wei.roll * BigInt(positions.length),
  });
  if (opts.native ?? rollsHaveWordRounds()) {
    const pos = positions as number[];
    const data = capped
      ? encodeFunctionData({ abi: rollsAbi, functionName: "commitWordRolls", args: [tokenId, pos, params.wei.roll] })
      : encodeFunctionData({ abi: UNCAPPED_ABI.rolls, functionName: "commitWordRolls", args: [tokenId, pos] });
    return [...approval, { to: rolls, data }];
  }
  return [...approval, ...positions.map((pos) => ({ to: rolls, data: wordRollData(tokenId, pos, params, capped) }))];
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
 * `prestigeFee` (Prestige.stageFee), so the approval scales with the stage too. With the caps, the
 * most is that same total: the contract checks the stage's fee plus the snack against it.
 */
export function commitPrestigeCalls(tokenId: bigint, level: number, params: GameParams, player: PlayerState, opts: PaidOpts = {}): Call[] {
  const prestige = addressOf("prestige");
  const stageFee = params.wei.prestigeFee * BigInt(stageFeeMultiple(level));
  const total = prestigeTotalNeeded(stageFee, params.wei.prestigeSnackCost);
  const data = capsOn(opts)
    ? encodeFunctionData({ abi: prestigeAbi, functionName: "commitPrestige", args: [tokenId, total] })
    : encodeFunctionData({ abi: UNCAPPED_ABI.prestige, functionName: "commitPrestige", args: [tokenId] });
  return [
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: prestige,
      current: player.allowance.prestige,
      needed: total,
    }),
    { to: prestige, data },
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

// --- weekend Letterpress --------------------------------------------------------------------------

/**
 * Commit 5 loose lowercase letters + $WORD fee into the weekend Letterpress.
 * Approves Letters (ERC-1155 escrow) and $WORD (exact press fee) first when needed, so ERC-5792
 * smart wallets confirm in 1 tap. `priceWei` is also passed as `maxPrice` (slippage guard).
 */
export function letterpressCommitCalls(a: {
  letterpress: `0x${string}`;
  burnIndexes: readonly [number, number, number, number, number];
  fid: bigint;
  deadline: bigint;
  signature: `0x${string}`;
  priceWei: bigint;
  wordAllowance: bigint;
  lettersApproved: boolean;
}): Call[] {
  return [
    ...operatorApprovalCalls({ collection: addressOf("letters"), operator: a.letterpress, approved: a.lettersApproved }),
    ...erc20ApprovalCalls({
      token: wordTokenAddress(),
      spender: a.letterpress,
      current: a.wordAllowance,
      needed: a.priceWei,
      strategy: "exact",
    }),
    {
      to: a.letterpress,
      data: encodeFunctionData({
        abi: letterpressAbi,
        functionName: "commitPress",
        args: [a.burnIndexes, a.fid, a.deadline, a.signature, a.priceWei],
      }),
    },
  ];
}

/** Fallback wallet reveal when the auto-relayer is unavailable or skipped. */
export function letterpressRevealCalls(
  letterpress: `0x${string}`,
  commitId: bigint,
  mintIndex: number,
  signature: `0x${string}`,
): Call[] {
  return [
    {
      to: letterpress,
      data: encodeFunctionData({
        abi: letterpressAbi,
        functionName: "revealPress",
        args: [commitId, mintIndex, signature],
      }),
    },
  ];
}

/** Safety hatch: recover the 5 escrowed lowercase letters if a commit stays unrevealed past 1 hour. */
export function letterpressRecoverCalls(letterpress: `0x${string}`, commitId: bigint): Call[] {
  return [
    {
      to: letterpress,
      data: encodeFunctionData({
        abi: letterpressAbi,
        functionName: "recoverUnrevealed",
        args: [commitId],
      }),
    },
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
