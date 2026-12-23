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

/** One word slot's result inside a word round (carries both escrow `pos` and its letter `idx`). */
export interface WordRoundResult extends RoundResult {
  pos: number;
}

/**
 * How a round ended. "not-started": nothing was spent (cancelled, refused, nothing to roll), so the
 * sheet may offer it again. "rolled": the fees are paid, and each letter says how it went; a `null`
 * result is a roll still finishing, which must never be offered again until it is finished.
 */
export type RoundOutcome = { status: "not-started" } | { status: "rolled"; results: RoundResult[]; note?: string };
export type WordRoundOutcome = { status: "not-started" } | { status: "rolled"; results: WordRoundResult[]; note?: string };

export const ROUND_NOT_STARTED: RoundOutcome = { status: "not-started" };
export const WORD_ROUND_NOT_STARTED: WordRoundOutcome = { status: "not-started" };

/**
 * In-flight word rounds launched directly from a button click (e.g. WordSheet's inline Raise card).
 * Starting `rollWordMany` in the click handler and handing the sheet a `launchId` means a React
 * remount of `WordRollRoundSheet` can never fire a second paid roll or drop the first outcome.
 */
export interface WordRoundLaunch {
  outcome: WordRoundOutcome | Promise<WordRoundOutcome>;
  startedAt: number;
  settled?: WordRoundOutcome;
  rejected?: boolean;
}
let nextWordRoundLaunchId = 1;
const wordRoundLaunches = new Map<number, WordRoundLaunch>();

export function registerWordRoundLaunch(outcome: WordRoundOutcome | Promise<WordRoundOutcome>): number {
  const now = Date.now();
  // Prune stale entries (>10 min) in case a sheet was abandoned via navigation without calling close.
  for (const [k, v] of wordRoundLaunches) {
    if (now - v.startedAt > 600_000) wordRoundLaunches.delete(k);
  }
  const id = nextWordRoundLaunchId++;
  const entry: WordRoundLaunch = { outcome, startedAt: now };
  if (outcome instanceof Promise) {
    void outcome
      .then((res) => {
        entry.settled = res;
      })
      .catch(() => {
        entry.rejected = true;
      });
  } else {
    entry.settled = outcome;
  }
  wordRoundLaunches.set(id, entry);
  return id;
}

export function getWordRoundLaunch(id: number): WordRoundLaunch | undefined {
  return wordRoundLaunches.get(id);
}

export function clearWordRoundLaunch(id: number): void {
  wordRoundLaunches.delete(id);
}

/** All lowercase slot positions of a word, in word order (0..4). */
export function wordLowerPositions(word: string, upper: readonly boolean[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < word.length; i++) if (!upper[i]) out.push(i);
  return out;
}

/**
 * The default positions a word round can roll at once: one slot per distinct lowercase letter, in
 * word order (Rolls enforces one open roll per (owner, letter), so a repeated lowercase letter like
 * the second `p` in `APPLE` rolls on the next round).
 */
export function wordRoundPositions(word: string, upper: readonly boolean[]): number[] {
  const seen = new Set<string>();
  const out: number[] = [];
  for (let i = 0; i < word.length; i++) {
    if (upper[i]) continue;
    const ch = word[i].toUpperCase();
    if (seen.has(ch)) continue;
    seen.add(ch);
    out.push(i);
  }
  return out;
}

/** True when 2+ lowercase slots of `word` share the same letter (e.g. `apple`, `A p p L E`). */
export function wordHasDuplicateLower(word: string, upper: readonly boolean[]): boolean {
  return wordLowerPositions(word, upper).length > wordRoundPositions(word, upper).length;
}

/**
 * Toggle a word slot in the current pick. Already-raised slots cannot be picked. If another slot
 * holding the SAME letter is already picked (e.g. the other `p` in `APPLE`), tapping this slot
 * swaps the pick cleanly to this position while keeping the list sorted in word order.
 */
export function toggleWordPosition(word: string, upper: readonly boolean[], picked: readonly number[], pos: number): number[] {
  if (pos < 0 || pos >= word.length || upper[pos]) return [...picked];
  if (picked.includes(pos)) return picked.filter((p) => p !== pos);
  const ch = word[pos].toUpperCase();
  const next = picked.filter((p) => !upper[p] && word[p]?.toUpperCase() !== ch);
  next.push(pos);
  return next.sort((a, b) => a - b);
}

/**
 * Prune a word pick after case changes (e.g. after a roll raises some slots), keeping only still-
 * lowercase positions and at most one per letter, sorted in word order.
 */
export function sanitizeWordPick(word: string, upper: readonly boolean[], picked: readonly number[]): number[] {
  const seen = new Set<string>();
  const out: number[] = [];
  for (const pos of [...picked].sort((a, b) => a - b)) {
    if (pos < 0 || pos >= word.length || upper[pos]) continue;
    const ch = word[pos].toUpperCase();
    if (seen.has(ch)) continue;
    seen.add(ch);
    out.push(pos);
  }
  return out;
}

/** What the result offers to roll next: the misses again, and the next copy of each raised letter. */
export interface NextWordRound {
  positions: number[];
  /** How many of `positions` are another copy of a letter this round raised. */
  copies: number;
}

/**
 * The next round of a word, after `results` (`upper` already counts what they raised). A round rolls
 * one copy of a letter, so when a repeated letter is raised its next lowercase copy joins the misses:
 * the player asked for the letter and could not pick both (starl3xx, 2026-12-23, on sCifi). A letter
 * the player left out stays out while anything they did pick is still to do; when nothing is, the
 * rest of the word is offered. At most one position per letter.
 */
export function nextWordRound(word: string, upper: readonly boolean[], results: readonly WordRoundResult[]): NextWordRound {
  const misses = results.filter((r) => r.success === false).map((r) => r.pos);
  const left = wordRoundPositions(word, upper);
  if (misses.length === 0) return { positions: left, copies: 0 };
  const letterAt = (pos: number) => word[pos].toUpperCase();
  const missed = new Set(misses.map(letterAt));
  const raised = new Set(results.filter((r) => r.success === true).map((r) => letterAt(r.pos)));
  const copies = left.filter((pos) => raised.has(letterAt(pos)) && !missed.has(letterAt(pos)));
  return { positions: [...misses, ...copies].sort((a, b) => a - b), copies: copies.length };
}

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
