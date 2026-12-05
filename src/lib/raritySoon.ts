/**
 * The collab words for a server render that only SHOWS a rarity (a share picture, a card's back, a
 * Telegram answer): quick, and never a failure. If the sets can't be read in time, the derived
 * tiers are drawn, which is what every word had before collab sets existed.
 *
 * Never for a path that PAYS by rarity: the keeper asks `collabNow` and refuses on "unknown"
 * (lib/keeper/jobs.ts). The sets module is loaded only when asked, so a picture route's first load
 * doesn't carry the database client it may never use.
 */
import { NO_COLLAB } from "./rarity";
import type { CollabLooks } from "./collabLook";

export async function collabSoon(ms = 1200): Promise<CollabLooks> {
  return (await collabSoonRead(ms)).looks;
}

/**
 * How long a reader that must not guess waits for the sets (decisions.md #130, #132): the X job's
 * reveal picture and the X post's video pictures (`x=1`). Neither has a crawler waiting on it.
 */
export const SETS_WHOLE_MS = 8000;

/**
 * The same, saying whether the sets were READ. A picture that is kept for a week must know: drawn
 * while the sets couldn't be read, a collab word's card comes out in its rarity's look, and that
 * picture must be asked for again soon (app/s/[text]/card), never kept as if it were right.
 */
export async function collabSoonRead(ms = 1200): Promise<{ looks: CollabLooks; known: boolean }> {
  try {
    const { collabNow } = await import("@/lib/sets/server");
    const got = await Promise.race([collabNow(), new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
    return got?.known ? { looks: got.words, known: true } : { looks: NO_COLLAB, known: false };
  } catch {
    return { looks: NO_COLLAB, known: false };
  }
}

/**
 * The words the game offers now (decisions.md #111), for a server answer that names a word or
 * counts a tier (a Telegram post, a reply): quick, and null when they can't be worked out in
 * time. Null is "can't tell": never count the whole dictionary then, and never show a word as
 * one on offer.
 */
export async function offeredSoon(ms = 1200): Promise<ReadonlySet<string> | null> {
  try {
    const { releasedWords } = await import("@/lib/sets/server");
    const got = await Promise.race([releasedWords(), new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
    return got ? new Set(got) : null;
  } catch {
    return null;
  }
}
