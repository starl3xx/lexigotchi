/**
 * The pool the example words are picked from (decisions.md #111; `lib/examples` says how the slots
 * use them). SERVER ONLY: it names words that may be held back for a set, so no browser code
 * imports it (`tests/browser-word-list.test.ts`); the playground gets its picks from the page, or
 * from `GET /api/dictionary/examples`.
 */
import { EXAMPLE_COUNT } from "./examples";

/** In order of preference. Longer than `EXAMPLE_COUNT`, so a word the game doesn't offer is passed over. */
export const EXAMPLE_POOL: readonly string[] = Object.freeze([
  "CRANE", "QUILL", "CLOWN", "GHOST", "JAZZY", "MAGIC",
  "BRAVE", "PIXEL", "FROST", "MANGO", "LUCKY", "OCEAN", "TIGER", "PLUME", "QUEST",
  "BLOOM", "SPARK", "OLIVE", "HONEY", "RIVER", "LEMON", "TULIP", "ROBIN", "CHAIR", "PIANO",
]);

/** The first `EXAMPLE_COUNT` words of the pool the game offers (fewer if the pool runs out). */
export function offeredExamples(offered: ReadonlySet<string>): string[] {
  return EXAMPLE_POOL.filter((w) => offered.has(w)).slice(0, EXAMPLE_COUNT);
}
