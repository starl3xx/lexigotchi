/**
 * The wishlist (decisions.md #92; starl3xx, 2026-11-30: "I wish I could 'wishlist' words in the
 * Dictionary... adding NIGHT to my wishlist would help the game promote that word first if it
 * became available to spell (instead of other random words)"). Pure, so the server, the hook, and
 * the tests agree.
 *
 * - **At most `WISH_LIMIT` words** ("Limit of 12 is fine by me"), so "first" still means something.
 * - **Private** ("Private"): a wish is read and written only under the player's own session, and
 *   nothing a player sees counts other players' wishes.
 * - **It changes what the game points to, never luck:** packs draw by fixed odds, wished or not.
 * - **Wished first, then the game's own order:** `wishedFirst` wraps any order so a wished word
 *   comes before every other word, and wished words keep that order among themselves. Every list
 *   that names "the word" for the player takes it (lib/market/deals `rarestFirstBy`), so one wish
 *   leads everywhere at once.
 * - **A wish ends when the player holds the word** (the hook takes it off), or it would keep a
 *   place for good.
 */

export const WISH_LIMIT = 12;

/** An order with the wished words first; the order given decides within each group. */
export function wishedFirst(wished: ReadonlySet<string> | null | undefined, order: (a: string, b: string) => number): (a: string, b: string) => number {
  if (!wished || wished.size === 0) return order;
  return (a, b) => Number(wished.has(b)) - Number(wished.has(a)) || order(a, b);
}

/** One change to a wishlist, as the browser queues it until the profile has it. */
export interface WishOp {
  word: string;
  on: boolean;
}

/**
 * The list after these changes, newest wish first, a word at most once. A wish past the limit is
 * left out (the server refuses it the same way).
 */
export function applyWishOps(words: readonly string[], ops: readonly WishOp[]): string[] {
  let out = words.map((w) => w.toUpperCase());
  for (const op of ops) {
    const w = op.word.toUpperCase();
    out = out.filter((x) => x !== w);
    if (op.on && out.length < WISH_LIMIT) out = [w, ...out];
  }
  return [...new Set(out)];
}

/** What tapping the heart on a word would do: add it, take it off, or nothing, because the list is full. */
export function wishToggle(words: readonly string[], word: string): "add" | "remove" | "full" {
  const w = word.toUpperCase();
  if (words.includes(w)) return "remove";
  return words.length >= WISH_LIMIT ? "full" : "add";
}
