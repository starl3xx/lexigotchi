/**
 * The daily jackpot's past days, read from the jackpot's own events: which word was revealed, and
 * whether someone held it (JackpotWon) or the pot rolled over (JackpotRolledOver). The Telegram
 * bot's /jackpot and daily recap say the latest one; the Jackpot page lists them (lib/world
 * `scanDraws`, served in /api/world's `draws`).
 *
 * Pure, so the rules are tested (tests/jackpot-draws.test.ts), and free of server modules, so the
 * game's screens can import it.
 *
 * Two rules keep a day's word and its result together:
 * - **The word comes from the reveal in the result's OWN transaction** (Jackpot.resolve calls
 *   AnswerChain.reveal, so both events are in one transaction), and only if it hashes to the
 *   result's tokenId. A reveal that doesn't match both is not named, so a day's word can never be
 *   paired with another day's result.
 * - **A day is the jackpot event's `day`**, the UTC day (block.timestamp / 1 days) that
 *   `Jackpot.lastResolvedDay` stores. AnswerChain's `WordRevealed` has a `day` too, and it is a
 *   COUNTER (1 = the first reveal): never shown as a date. (Checked on the Sepolia build on
 *   2026-11-30: `lastResolvedDay` was 20,787, that UTC day, after 5 reveals.)
 */
import { tokenIdOf } from "./onchain/tokenId";

const DAY = 86_400;

/** One result as the jackpot logged it: JackpotWon carries a winner and an amount, JackpotRolledOver the pot it left. */
export interface DrawLog {
  blockNumber: bigint;
  logIndex: number;
  transactionHash: string;
  /** The UTC day it was resolved on (the event's `day`). The bot's read leaves it out: it names no day. */
  day?: number;
  tokenId: bigint;
  /** JackpotWon: who was paid, and how much (wei). */
  winner?: string;
  amount?: bigint;
  /** JackpotRolledOver: the pot after it rolled over (wei). */
  potBalance?: bigint;
}

/** One revealed word, as AnswerChain logged it. */
export interface RevealLog {
  transactionHash: string;
  word: string;
}

/** One past day, newest first in a list. Amounts are wei. */
export interface PastDraw {
  /** The UTC day it was revealed on, or null when the read didn't carry it (never shown as a date then). */
  day: number | null;
  /** The word, UPPERCASE, or null when its reveal couldn't be matched to the result. */
  word: string | null;
  /** Who held it, staked and awake (the address as logged), or null when the pot rolled over. */
  winner: string | null;
  /** What the winner was paid, or null when the pot rolled over. */
  amount: bigint | null;
  /** The pot it rolled over into the next day, or null when someone won. */
  rolled: bigint | null;
}

const byChainOrder = (x: DrawLog, y: DrawLog) =>
  x.blockNumber === y.blockNumber ? x.logIndex - y.logIndex : x.blockNumber < y.blockNumber ? -1 : 1;

/** Every past day, newest first, each with its own word where the reveal matches it. */
export function drawsOf(draws: readonly DrawLog[], reveals: readonly RevealLog[]): PastDraw[] {
  const said = new Map<string, string>();
  for (const r of reveals) said.set(r.transactionHash.toLowerCase(), r.word);
  return [...draws]
    .sort(byChainOrder)
    .reverse()
    .map((d) => {
      const w = said.get(d.transactionHash.toLowerCase());
      const word = w && tokenIdOf(w) === d.tokenId ? w.toUpperCase() : null;
      const won = d.winner !== undefined;
      return {
        day: d.day ?? null,
        word,
        winner: won ? d.winner! : null,
        amount: won ? (d.amount ?? 0n) : null,
        rolled: won ? null : (d.potBalance ?? 0n),
      };
    });
}

/** How long after midnight UTC the daily run (00:05) may take before "due any minute" becomes "behind". */
export const DRAW_GRACE_S = 20 * 60;

/**
 * Where today's reveal stands, from a clock (seconds) and the jackpot's last resolved day (a
 * reveal can only happen for the current UTC day, so "done" is the two being equal; 0 is "never").
 * One rule for the bot's /status and /jackpot and the Jackpot page, so they can't disagree in the
 * minutes after midnight.
 */
export function drawState(nowSeconds: number, lastDrawDay: number): { state: "never" | "done" | "due" | "behind"; behind: number } {
  const behind = Math.floor(nowSeconds / DAY) - lastDrawDay;
  if (lastDrawDay === 0) return { state: "never", behind: 0 };
  if (behind <= 0) return { state: "done", behind: 0 };
  return { state: behind === 1 && nowSeconds % DAY < DRAW_GRACE_S ? "due" : "behind", behind };
}
