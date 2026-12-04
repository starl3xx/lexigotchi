/**
 * Each console target's real ABI (generated from the contracts by scripts/derive-abis.ts), by the
 * key a `TxIntent` names it with. The execute button decodes a dry run's revert with it, and
 * tests/admin-encode.test.ts holds every registry signature to a function these ABIs really have.
 */
import type { Abi } from "viem";
import {
  answerChainAbi,
  bountyAbi,
  cosmeticsAbi,
  erc20Abi,
  feeRouterAbi,
  itemFeesAbi,
  jackpotAbi,
  letterpressAbi,
  lettersAbi,
  prestigeAbi,
  rollsAbi,
  saleFeesAbi,
  shopAbi,
  stakingAbi,
  wordsAbi,
  yieldDistributorAbi,
} from "@/lib/onchain/abis";
import type { ContractKey } from "./deployments";

export const ABI_BY_KEY: Record<ContractKey, Abi> & Record<string, Abi | undefined> = {
  feeRouter: feeRouterAbi,
  letters: lettersAbi,
  words: wordsAbi,
  rolls: rollsAbi,
  staking: stakingAbi,
  prestige: prestigeAbi,
  answerChain: answerChainAbi,
  jackpot: jackpotAbi,
  yieldDistributor: yieldDistributorAbi,
  bounty: bountyAbi,
  saleFees: saleFeesAbi,
  shop: shopAbi,
  cosmetics: cosmeticsAbi,
  itemFees: itemFeesAbi,
  letterpress: letterpressAbi,
  /** The $WORD token (the Treasury tab's approve). */
  word: erc20Abi,
};
