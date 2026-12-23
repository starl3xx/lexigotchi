/**
 * Typed, per-network contract addresses — the only place the app resolves a contract address.
 *
 * Switched on `NETWORK.key` exactly as the admin registry is, so the game and the operator console
 * can never disagree about which deployment they're talking to. Accessors THROW on a null address
 * rather than returning `undefined`: encoding a call to `0x0` produces a transaction that fails with
 * no useful reason, and mainnet is still all-null.
 *
 * The $WORD token is resolved here too, and that matters more than it looks — on Base Sepolia it's
 * the MockERC20 stand-in (0x4abE…22Ea), not the mainnet token. Approving the mainnet address on
 * Sepolia approves an account with no code, and the later transferFrom reverts opaquely.
 */
import baseMainnet from "../../../config/deployments.json";
import baseSepolia from "../../../config/deployments.base-sepolia.json";
import { parseAnswerPool, type AnswerPoolVersion } from "../answerPoolVersion";
import { NETWORK } from "./network";

export type ContractKey =
  | "feeRouter"
  | "letters"
  | "words"
  | "rolls"
  | "staking"
  | "prestige"
  | "answerChain"
  | "jackpot"
  | "yieldDistributor"
  | "bounty"
  | "saleFees";

type Registry = {
  network: string;
  chainId: number;
  /** Block the suite was deployed in — the floor for event queries. */
  deployBlock: number | null;
  wordToken: string;
  roles: Record<string, string | null>;
  contracts: Record<ContractKey, string | null>;
  /** The EAS schema the keeper attests achievements under, registered per network. */
  easAchievementsSchema?: string | null;
  /**
   * Was this network's Words deployed WITH the first-day gate (decisions.md, "Reserved word sets")?
   * A fact about the deployment, so it is written here with the addresses, by the same PR that
   * records a redeploy. Absent or false: no gate.
   */
  wordsGate?: boolean;
  /**
   * Was this network's Words deployed WITH the claim fee by rarity (decisions.md #60)? Its leaves are
   * then (word, tier), `claim` names the tier, and a claim pays `claimFee(tier)`. Written here by the
   * PR that records the redeploy, like `wordsGate`. Absent or false: the older Words (word-only
   * leaves, a flat `claimPrice`, the three-argument `claim`).
   */
  claimTiers?: boolean;
  /**
   * Which frozen answer pool this network's AnswerChain was committed from (decisions.md #107): "v1"
   * for the Sepolia chain of 2026-11-25, "v2" for the Sepolia chain of 2026-12-02, "v3" for every chain
   * since (mainnet; decisions.md #136). A fact about the deployment,
   * written with the addresses by the PR that records a redeploy. Required, never defaulted: the
   * keeper derives the schedule from it, and a wrong pool can only fail the onchain check.
   */
  answerPool?: string;
  /**
   * Was this network's Rolls deployed WITH `commitLooseRolls` (decisions.md #94: several loose
   * letters rolled in one transaction, one ordinary roll each)? Written here by the PR that records
   * the redeploy, like `claimTiers`. Absent or false: the older Rolls, one letter per transaction,
   * and the game doesn't offer a round.
   */
  rollRounds?: boolean;
  /**
   * Was this network's Rolls deployed WITH `commitWordRolls(uint256,uint8[])` (several letters
   * inside one Word rolled in one native transaction)? Absent or false: word multi-roll batches
   * individual `commitWordRoll` calls through `sendCallsAttributed` (1 confirmation on ERC-5792
   * smart wallets, sequential fallback on legacy EOAs). True: one native `commitWordRolls` call
   * on every wallet.
   */
  wordRollRounds?: boolean;
  /**
   * Was this network's suite deployed WITH the fee caps (decisions.md #116)? Then every paid call
   * names the most it may charge (`commitPack(maxPrice)`, `claim(..., maxFee)`, `feed(id, maxPrice)`,
   * `commitLooseRoll(i, maxPrice)`, `commitPrestige(id, maxFee)`, ...), and the contract reverts
   * `PriceAboveMax` when its price has moved above the price the player was shown. Absent or false:
   * the older suite (Base Sepolia's of 2026-12-02), whose calls take no such argument.
   */
  feeCaps?: boolean;
  /**
   * Was this network's suite deployed WITH the price keeper's daily band (decisions.md #116)? Then
   * each priced contract holds every repeg within 25% of the price its day's window opened at
   * (`repegDay(bytes32)`), and the keeper clamps its plan to that band. Absent or false: the older
   * suite, whose only limit is `maxMoveBps` a move; the keeper keeps its own rolling day.
   */
  repegDayCaps?: boolean;
  /** The Shop beside the suite (decisions.md #22): never part of isSuiteDeployed. */
  shop?: { shop: string | null; cosmetics?: string | null; itemFees?: string | null; usdc: string | null; adapter: string | null; deployBlock: number | null };
  /** The weekend Letterpress beside the suite (wires into Letters.setForger once deployed). */
  letterpress?: { address: string | null; deployBlock?: number | null };
};

const REGISTRY: Registry =
  NETWORK.key === "base-sepolia" ? (baseSepolia as Registry) : (baseMainnet as Registry);

/** Sanity: the committed registry must describe the network we think we're on. */
if (REGISTRY.chainId !== NETWORK.id) {
  throw new Error(
    `Deployment registry chainId ${REGISTRY.chainId} does not match active network ${NETWORK.id}`,
  );
}

export class MissingDeploymentError extends Error {
  constructor(what: string) {
    super(
      `${what} is not deployed on ${NETWORK.name} (${NETWORK.id}). ` +
        `Populate config/deployments${NETWORK.key === "base-sepolia" ? ".base-sepolia" : ""}.json.`,
    );
    this.name = "MissingDeploymentError";
  }
}

/** Address of a suite contract on the active network. Throws if it isn't deployed. */
export function addressOf(key: ContractKey): `0x${string}` {
  const addr = REGISTRY.contracts[key];
  if (!addr) throw new MissingDeploymentError(key);
  return addr as `0x${string}`;
}

/** Address of a suite contract, or null when it isn't deployed — for UI gating, not for calls. */
export function maybeAddressOf(key: ContractKey): `0x${string}` | null {
  return (REGISTRY.contracts[key] as `0x${string}` | null) ?? null;
}

/** The $WORD ERC-20 for the active network (MockERC20 on Sepolia). */
export function wordTokenAddress(): `0x${string}` {
  if (!REGISTRY.wordToken) throw new MissingDeploymentError("wordToken");
  return REGISTRY.wordToken as `0x${string}`;
}

/**
 * Block the suite was deployed in — the `fromBlock` floor for event queries.
 * Scanning from genesis is both slow and rejected outright by most RPCs.
 */
export function deployBlock(): bigint {
  return BigInt(REGISTRY.deployBlock ?? 0);
}

/** This network's EAS achievements schema, or null when none is registered yet. */
export function achievementsSchema(): `0x${string}` | null {
  return (REGISTRY.easAchievementsSchema as `0x${string}` | null | undefined) ?? null;
}

/** The backend signer role — the key that must sign every commit→reveal voucher. */
export function signerAddress(): `0x${string}` | null {
  return (REGISTRY.roles.signer as `0x${string}` | null) ?? null;
}

/** The registry's role addresses (owner, treasury, keeper, signer, priceKeeper), lowercase, set ones only. */
export function roleAddresses(): Record<string, `0x${string}`> {
  const out: Record<string, `0x${string}`> = {};
  for (const [role, addr] of Object.entries(REGISTRY.roles)) if (addr) out[role] = addr.toLowerCase() as `0x${string}`;
  return out;
}

/** The Shop on the active network, or null where it isn't deployed (decisions.md #22). */
export function shopAddress(): `0x${string}` | null {
  return (REGISTRY.shop?.shop as `0x${string}` | null | undefined) ?? null;
}

/** The Cosmetics ERC-1155 collection minted by the Shop, or null on older deployments without it. */
export function cosmeticsAddress(): `0x${string}` | null {
  return (REGISTRY.shop?.cosmetics as `0x${string}` | null | undefined) ?? null;
}

/**
 * ItemFees (decisions.md #90): a Shop item's one-time $WORD fee, the case's $1 a word. Null until
 * the registry names it: nothing offers the fee then.
 */
export function itemFeesAddress(): `0x${string}` | null {
  return (REGISTRY.shop?.itemFees as `0x${string}` | null | undefined) ?? null;
}

/**
 * USDC on the active network: Circle's on Base mainnet (from Circle's docs, never from memory),
 * MockUSDC on Base Sepolia. Null where the registry names none.
 */
export function usdcAddress(): `0x${string}` | null {
  return (REGISTRY.shop?.usdc as `0x${string}` | null | undefined) ?? null;
}

/** The Shop's swap adapter, for the admin's view of the route. */
export function shopAdapterAddress(): `0x${string}` | null {
  return (REGISTRY.shop?.adapter as `0x${string}` | null | undefined) ?? null;
}

/** The block the Shop was deployed in: the floor for its event scans. */
export function shopDeployBlock(): bigint {
  return BigInt(REGISTRY.shop?.deployBlock ?? 0);
}

/** The weekend Letterpress contract, or null until deployed on this network. */
export function letterpressAddress(): `0x${string}` | null {
  return (REGISTRY.letterpress?.address as `0x${string}` | null | undefined) ?? null;
}

/** The block the Letterpress was deployed in: the floor for its event scans. */
export function letterpressDeployBlock(): bigint {
  return BigInt(REGISTRY.letterpress?.deployBlock ?? REGISTRY.deployBlock ?? 0);
}

/**
 * Does this network's Words have the first-day gate (`setGate`, `gatedUntil`, `claimSigner`)?
 * Read from the registry, never by asking the contract: "the call failed" can't tell a Words
 * without the gate from an RPC hiccup, and reading a hiccup as "no gate" would plan a release
 * with no gate and send a gated word's claim without its voucher.
 */
export function wordsHaveGate(): boolean {
  return REGISTRY.wordsGate === true && isSuiteDeployed();
}

/**
 * Does this network's Words charge the claim fee by rarity, with (word, tier, salt) leaves (decisions.md
 * #60, salted by #108)? The REGISTRY's
 * answer, for the reason `wordsHaveGate` gives: a failed read must never pick the claim's calldata
 * or the tree a proof comes from. False on a network with no suite (the practice game).
 */
export function wordsHaveClaimTiers(): boolean {
  return registrySaysClaimTiers() && isSuiteDeployed();
}

/**
 * The flag alone, before there is a suite: the Words about to be deployed takes salted (word, tier)
 * leaves, so the first root is built in that format. Only that root asks this (`planReserve`);
 * `wordsHaveClaimTiers` is always false until the deploy.
 */
export function registrySaysClaimTiers(): boolean {
  return REGISTRY.claimTiers === true;
}

/**
 * Can this network's Rolls take several letters in one call (`commitLooseRolls`)? The REGISTRY's
 * answer, for the reason `wordsHaveGate` gives: a failed read must never pick calldata the contract
 * doesn't have. False on a network with no suite (the practice game offers rounds on its own).
 */
export function rollsHaveRounds(): boolean {
  return REGISTRY.rollRounds === true && isSuiteDeployed();
}

/**
 * Can this network's Rolls take several positions of one Word in one native call (`commitWordRolls`)?
 * False on deployments without `commitWordRolls`, where word multi-roll batches individual
 * `commitWordRoll` calls instead. True once a Rolls with `commitWordRolls` is deployed and flagged.
 */
export function rollsHaveWordRounds(): boolean {
  return REGISTRY.wordRollRounds === true && isSuiteDeployed();
}

/**
 * Does every paid call on this network name the most it may charge (decisions.md #116)? The
 * REGISTRY's answer, for the reason `wordsHaveGate` gives: a failed read must never pick calldata
 * the contract doesn't have. False on a network with no suite (the practice game sends nothing).
 */
export function feeCapsOn(): boolean {
  return REGISTRY.feeCaps === true && isSuiteDeployed();
}

/**
 * Does each priced contract on this network hold the keeper to a daily band (`repegDay`,
 * decisions.md #116)? The REGISTRY's answer: the keeper reads the band only where the contracts
 * have it, and never mistakes a failed read for "no band".
 */
export function repegDayCapsOn(): boolean {
  return REGISTRY.repegDayCaps === true && isSuiteDeployed();
}

/** The answer pool this network's AnswerChain commits to (`answerPool` in the registry). Throws when it is missing. */
export function registryAnswerPool(): AnswerPoolVersion {
  return parseAnswerPool(REGISTRY.answerPool);
}

/** True when the whole suite resolves — the gate for showing real on-chain UI at all. */
export function isSuiteDeployed(): boolean {
  return (Object.keys(REGISTRY.contracts) as ContractKey[]).every((k) => !!REGISTRY.contracts[k]);
}

/** Everything at once, for multicall construction. Throws if any is missing. */
export function allAddresses(): Record<ContractKey, `0x${string}`> {
  const keys = Object.keys(REGISTRY.contracts) as ContractKey[];
  return Object.fromEntries(keys.map((k) => [k, addressOf(k)])) as Record<ContractKey, `0x${string}`>;
}
