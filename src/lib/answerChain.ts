/**
 * The AnswerChain's off-chain half: building, verifying, and (from a seed) re-deriving the
 * pre-committed daily jackpot schedule that `AnswerChain.sol` checks one link per day.
 *
 *   head = keccak256(abi.encode(word_1, salt_1, H_2))
 *   H_i  = keccak256(abi.encode(word_i, salt_i, H_{i+1}))
 *   H_N  = keccak256(abi.encode(word_N, salt_N, TERMINAL))
 *
 * The TERMINAL is bytes32(0) ON PURPOSE: `setHead` works before the first reveal and, after that,
 * only once `currentCommit == 0`, i.e. after the chain is exhausted (`AnswerChain.sol`: it reverts
 * `ChainLive` while `revealedDay != 0 && currentCommit != 0`); any other terminal would brick rotation.
 *
 * Two ways to make a schedule, one chain format:
 *   - `sampleSchedule` (scripts/generate-answer-chain.ts): fresh crypto randomness per word and salt.
 *     The custody object is the whole 200+ KB file.
 *   - `seededSchedule` (here): every word and salt derived from ONE 32-byte secret by HMAC-SHA256.
 *     The custody object is 64 hex characters, small enough for a hosting secret and for paper,
 *     so a scheduled keeper can rebuild the chain in memory each run. Same security as random, as
 *     long as the seed stays secret: HMAC-SHA256 under an unknown 256-bit key is a PRF.
 * A seeded schedule is a shuffle of a word pool, so it shuffles a FROZEN one (src/lib/answerPool.ts),
 * never the live dictionary: re-vendoring the dictionary later must not move a single future answer.
 * The pool is VERSIONED, and a chain names its own (decisions.md #107): `v1` (4,584 words, the
 * Sepolia chain committed on 2026-11-25), `v2` (4,379 words, after the 2026-11-28 cleanup, the
 * Sepolia chain of 2026-12-02), and `v3` (4,382 words, V2 plus DEYSI, MELLO, and PAXOS, decisions.md #136, for every
 * new chain: mainnet first). Each deployment registry says which one its AnswerChain uses (`answerPool`). The
 * keeper still checks every derived link against the onchain `currentCommit` before revealing, so a
 * wrong seed, day count, or pool stops the run instead of submitting a reveal that can't verify.
 */
import { createHmac } from "node:crypto";
import { AbiParameters, Hash } from "ox";
import { isWord } from "./dictionary";
import { ANSWER_POOL_V1, ANSWER_POOL_V2, ANSWER_POOL_V3 } from "./answerPool";
import { CURRENT_ANSWER_POOL, type AnswerPoolVersion } from "./answerPoolVersion";

export { CURRENT_ANSWER_POOL, parseAnswerPool, type AnswerPoolVersion } from "./answerPoolVersion";

export type Hex32 = `0x${string}`;

export interface ChainEntry {
  word: string; // UPPERCASE dictionary word (5 letters A–Z)
  salt: Hex32; // 32 bytes
}

export interface ChainLink extends ChainEntry {
  day: number; // 1-based reveal index (AnswerChain.revealedDay after this reveal)
  next: Hex32; // the `next` argument of reveal(word, salt, next)
  commit: Hex32; // what currentCommit must equal BEFORE this reveal (day 1's commit == head)
}

export interface BuiltChain {
  head: Hex32;
  terminal: Hex32;
  links: ChainLink[];
}

/** bytes32(0) — required so `setHead` rotation works once the chain is exhausted (see header). */
export const TERMINAL: Hex32 = `0x${"00".repeat(32)}`;

export const ANSWER_POOLS: Readonly<Record<AnswerPoolVersion, readonly string[]>> = Object.freeze({
  v1: ANSWER_POOL_V1,
  v2: ANSWER_POOL_V2,
  v3: ANSWER_POOL_V3,
});

/** The scheme name a seeded schedule file records for a pool. */
export function schemeOf(pool: AnswerPoolVersion): `seeded-${AnswerPoolVersion}` {
  return `seeded-${pool}`;
}

/**
 * A full schedule for a pool: every word in it, each drawn exactly once (v1: 4,584 days; v2: 4,379,
 * about 12 years; v3: 4,382). The default everywhere (starl3xx, 2026-11-25: "drawn words should be guaranteed
 * not to be drawn again"). A shorter chain would run out and need a NEW chain, which could draw an
 * old answer again unless it left every revealed word out. Asking for fewer days is still possible.
 */
export function fullScheduleDays(pool: AnswerPoolVersion): number {
  return ANSWER_POOLS[pool].length;
}

/** A full schedule for a NEW chain (the current pool, v3): 4,382 days. */
export const FULL_SCHEDULE_DAYS = fullScheduleDays(CURRENT_ANSWER_POOL);

/** Is `word` in a pool? The answer check for a seeded chain, which must not depend on the live dictionary. */
export function inAnswerPool(pool: AnswerPoolVersion): (word: string) => boolean {
  const set = new Set(ANSWER_POOLS[pool]);
  return (word) => set.has(word);
}

const REVEAL_PARAMS = AbiParameters.from(["string", "bytes32", "bytes32"]);

/** Mirrors `AnswerChain.reveal`'s check: `keccak256(abi.encode(word, salt, next))`. */
export function commitFor(word: string, salt: Hex32, next: Hex32): Hex32 {
  return Hash.keccak256(AbiParameters.encode(REVEAL_PARAMS, [word, salt, next]));
}

function assertAnswerWord(word: string, day: number, accepts: (word: string) => boolean): void {
  if (!/^[A-Z]{5}$/.test(word)) {
    throw new Error(`day ${day}: "${word}" must be 5 UPPERCASE letters A–Z (the on-chain convention)`);
  }
  if (!accepts(word)) {
    throw new Error(
      `day ${day}: "${word}" is not in the canonical dictionary — it could never be claimed, ` +
        `making that day a guaranteed rollover`,
    );
  }
}

/**
 * Build the reverse hash-chain for `entries` (day 1 first). Validates every word: against the live
 * dictionary by default (a new random or hand-written list), or against its own frozen pool for a
 * seeded chain (`inAnswerPool`), so a v1 chain still builds after a re-vendor removes words from the
 * dictionary.
 */
export function buildAnswerChain(entries: readonly ChainEntry[], accepts: (word: string) => boolean = isWord): BuiltChain {
  if (entries.length === 0) throw new Error("empty schedule");
  const links: ChainLink[] = new Array(entries.length);
  let next: Hex32 = TERMINAL;
  for (let i = entries.length - 1; i >= 0; i--) {
    const { word, salt } = entries[i];
    assertAnswerWord(word, i + 1, accepts);
    const commit = commitFor(word, salt, next);
    links[i] = { day: i + 1, word, salt, next, commit };
    next = commit;
  }
  return { head: links[0].commit, terminal: TERMINAL, links };
}

/** Walk the chain forward exactly as the contract would; throws if any link fails to verify. */
export function verifyAnswerChain(built: BuiltChain): void {
  let current = built.head;
  for (const link of built.links) {
    if (link.commit !== current) throw new Error(`day ${link.day}: commit does not chain`);
    if (commitFor(link.word, link.salt, link.next) !== current) {
      throw new Error(`day ${link.day}: reveal would fail BadReveal`);
    }
    current = link.next;
  }
  if (current !== built.terminal) throw new Error("chain does not end at the terminal");
}

/** A 32-byte seed as 64 hex characters (an optional 0x is accepted). */
export function parseSeed(seed: string): Buffer {
  const hex = seed.trim().replace(/^0x/i, "");
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error("the answer-chain seed must be 32 bytes as 64 hex characters");
  return Buffer.from(hex, "hex");
}

function prf(seed: Buffer, label: string): Buffer {
  return createHmac("sha256", seed).update(label).digest();
}

/** A uniform integer in [0, n) from the seed, by rejection sampling (no modulo bias). */
function uniformInt(seed: Buffer, label: string, n: number): number {
  const RANGE = 2 ** 48;
  const limit = RANGE - (RANGE % n);
  for (let attempt = 0; ; attempt++) {
    const r = prf(seed, `${label}:${attempt}`).readUIntBE(0, 6);
    if (r < limit) return r % n;
  }
}

/**
 * The seeded schedule: `days` distinct words of `pool` (a partial Fisher–Yates shuffle driven by the
 * seed) and a salt per day, all re-derivable from the seed alone. The pool is REQUIRED: a chain names
 * its own, and no default can silently pick another. Labels carry the pool's version, so v1 derives
 * exactly as it always has, and the same seed under v2 gives an unrelated schedule. `words`
 * overrides the pool's list (tests only).
 */
export function seededSchedule(
  seed: string,
  days: number,
  pool: AnswerPoolVersion,
  words: readonly string[] = ANSWER_POOLS[pool],
): ChainEntry[] {
  if (!Number.isInteger(days) || days < 1 || days > words.length) {
    throw new Error(`days must be 1..${words.length} (distinct dictionary words, no repeats)`);
  }
  const key = parseSeed(seed);
  const shuffled = [...words];
  const entries: ChainEntry[] = [];
  for (let i = 0; i < days; i++) {
    const j = i + uniformInt(key, `lexigotchi/answer-chain/${pool}/pick/${i}`, shuffled.length - i);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    entries.push({ word: shuffled[i], salt: `0x${prf(key, `lexigotchi/answer-chain/${pool}/salt/${i}`).toString("hex")}` });
  }
  return entries;
}
