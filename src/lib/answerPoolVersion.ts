/**
 * A frozen answer pool's VERSION (decisions.md #105), and nothing else, so the browser-side registry
 * (lib/onchain/addresses.ts) can name a chain's pool without pulling in answerChain.ts and its
 * node:crypto. The pools themselves are in answerPool.ts; answerChain.ts maps a version to its pool.
 *
 *   v1: 4,584 words, the Base Sepolia chain committed on 2026-11-25.
 *   v2: 4,379 words, after the 2026-11-28 dictionary cleanup: every new chain.
 */
export type AnswerPoolVersion = "v1" | "v2";

/** The pool every NEW chain uses: the Base Sepolia reset of 2026-12-01, and mainnet. */
export const CURRENT_ANSWER_POOL: AnswerPoolVersion = "v2";

/** A registry's or a file's pool name, checked. Anything else throws: a guess here would derive the wrong chain. */
export function parseAnswerPool(raw: unknown): AnswerPoolVersion {
  if (raw === "v1" || raw === "v2") return raw;
  throw new Error(`answerPool must be "v1" or "v2", got ${JSON.stringify(raw)}`);
}
