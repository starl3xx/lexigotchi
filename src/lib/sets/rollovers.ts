/**
 * The admin's counter of jackpot days that rolled over on a held word (decisions.md #97): read from
 * the jackpot's own events, paired with their words as everywhere else (lib/jackpotDraws `drawsOf`),
 * and weighed against the sets (`heldRollovers`, pure). Server only, and admin only: the count is a
 * number, never a word.
 */
import { getAbiItem } from "viem";
import { addressOf, deployBlock, isSuiteDeployed } from "@/lib/onchain/addresses";
import { getPublicClient } from "@/lib/onchain/reads";
import { answerChainAbi, jackpotAbi } from "@/lib/onchain/abis";
import { drawsOf } from "@/lib/jackpotDraws";
import { heldRollovers } from "./sealed";
import type { WordSet } from "./rules";

const JACKPOT_WON = getAbiItem({ abi: jackpotAbi, name: "JackpotWon" });
const JACKPOT_ROLLED_OVER = getAbiItem({ abi: jackpotAbi, name: "JackpotRolledOver" });
const WORD_REVEALED = getAbiItem({ abi: answerChainAbi, name: "WordRevealed" });

/** Days rolled over on a word held on its day, all time on this network. Null when the chain can't be read. 0 with no suite. */
export async function heldRolloverCount(sets: readonly WordSet[]): Promise<number | null> {
  if (!isSuiteDeployed()) return 0;
  try {
    const client = getPublicClient();
    const range = { fromBlock: deployBlock(), toBlock: "latest" as const };
    const [won, rolled, revealed] = await Promise.all([
      client.getLogs({ address: addressOf("jackpot"), event: JACKPOT_WON, ...range }),
      client.getLogs({ address: addressOf("jackpot"), event: JACKPOT_ROLLED_OVER, ...range }),
      client.getLogs({ address: addressOf("answerChain"), event: WORD_REVEALED, ...range }),
    ]);
    const at = (l: { blockNumber: bigint; logIndex: number; transactionHash: string }) => ({ blockNumber: l.blockNumber, logIndex: l.logIndex, transactionHash: l.transactionHash });
    const days = drawsOf(
      [
        ...won.map((l) => ({ ...at(l), day: Number(l.args.day ?? 0), tokenId: l.args.tokenId ?? 0n, winner: String(l.args.winner), amount: l.args.amount ?? 0n })),
        ...rolled.map((l) => ({ ...at(l), day: Number(l.args.day ?? 0), tokenId: l.args.tokenId ?? 0n, potBalance: l.args.potBalance ?? 0n })),
      ],
      revealed.map((l) => ({ transactionHash: l.transactionHash, word: String(l.args.word ?? "") })),
    );
    return heldRollovers(
      days.map((d) => ({ day: d.day ?? 0, word: d.word, won: d.winner !== null })),
      sets,
    );
  } catch {
    return null;
  }
}
