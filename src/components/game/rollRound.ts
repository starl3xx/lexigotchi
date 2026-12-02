/**
 * A round of rolls (decisions.md #94; starl3xx, 2026-11-30: "I would only consider it possible if it
 * retained the same relative odds"). The player picks several loose lowercase letters and rolls them
 * in one transaction (Rolls.commitLooseRolls). Each letter is an ordinary roll: its own fee, its own
 * odds from its own misses, its own reveal. Two or three raised at once is only the product of their
 * separate chances, so nothing here changes an odd or a price.
 *
 * Pure, so the sheet and both stores share one set of rules (tests/roll-round.test.ts).
 */
import { DEFAULT_PARAMS, rollSuccessProbability } from "@/lib/params";

/** The most letters one round rolls (params.ts `roll.roundMax`; the contract's own limit is 26). */
export const ROUND_MAX = DEFAULT_PARAMS.roll.roundMax;

/** One letter's result: raised, not raised, or paid and still finishing (unknown, never a miss). */
export interface RoundResult {
  idx: number;
  success: boolean | null;
}

/**
 * How a round ended. "not-started": nothing was spent (cancelled, refused, nothing to roll), so the
 * sheet may offer it again. "rolled": the fees are paid, and each letter says how it went; a `null`
 * result is a roll still finishing, which must never be offered again until it is finished.
 */
export type RoundOutcome = { status: "not-started" } | { status: "rolled"; results: RoundResult[]; note?: string };

export const ROUND_NOT_STARTED: RoundOutcome = { status: "not-started" };

/**
 * The letters a round may hold: one of each lowercase letter the CONNECTED wallet holds, a to z.
 * Its own wallet only, because the contract checks `msg.sender`'s balance (a linked wallet's letters
 * can't be rolled from here). One of each, because a letter can have one open roll at a time.
 */
export function roundLetters(mineLower: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < 26; i++) if ((mineLower[i] ?? 0) > 0) out.push(i);
  return out;
}

/** "Pick for me": the best odds first (the most misses behind them), then a to z, up to `max`. */
export function pickForMe(candidates: readonly number[], pity: readonly number[], max = ROUND_MAX): number[] {
  return [...candidates]
    .sort((a, b) => rollSuccessProbability(pity[b] ?? 0) - rollSuccessProbability(pity[a] ?? 0) || a - b)
    .slice(0, max);
}

/** Add or remove a letter from the pick; past the limit, the pick stays as it was. */
export function togglePick(picked: readonly number[], idx: number, max = ROUND_MAX): number[] {
  if (picked.includes(idx)) return picked.filter((i) => i !== idx);
  if (picked.length >= max) return [...picked];
  return [...picked, idx];
}

/**
 * The chance that exactly k of the letters are raised, for k = 0 to n, each letter on its own odds
 * (`probs`). With three letters at 40%: 21.6%, 43.2%, 28.8%, and 6.4% for all three.
 */
export function raisedChances(probs: readonly number[]): number[] {
  let dist = [1];
  for (const p of probs) {
    const next = new Array(dist.length + 1).fill(0);
    dist.forEach((q, k) => {
      next[k] += q * (1 - p);
      next[k + 1] += q * p;
    });
    dist = next;
  }
  return dist;
}

/** The chance every letter of the pick is raised, as a whole percent for the sheet (at least 1). */
export function allRaisedPercent(pity: readonly number[], picked: readonly number[]): number {
  const all = picked.reduce((acc, i) => acc * rollSuccessProbability(pity[i] ?? 0), 1);
  return Math.max(1, Math.round(all * 100));
}

/** The round's results, counted. */
export function tally(results: readonly RoundResult[]): { raised: number; missed: number; finishing: number } {
  let raised = 0;
  let missed = 0;
  let finishing = 0;
  for (const r of results) {
    if (r.success === true) raised++;
    else if (r.success === false) missed++;
    else finishing++;
  }
  return { raised, missed, finishing };
}

/** The result's headline. A roll still finishing is never counted as a miss. */
export function roundHeadline(results: readonly RoundResult[]): string {
  const { raised, finishing } = tally(results);
  const n = results.length;
  if (raised > 0 && raised === n) return n === 1 ? "Raised!" : `All ${n} raised!`;
  if (raised > 0) return `${raised} of ${n} raised!`;
  if (finishing > 0) return "Still rolling";
  return "No luck this time";
}
