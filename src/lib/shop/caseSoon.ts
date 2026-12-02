/**
 * Whether a word shows a case, for a server picture of its card that a crawler is waiting for
 * (decisions.md #110; app/s/[text]/card and the share page's preview tags): quick, and never a
 * failure. `known` false means the read failed or took too long: the picture is drawn out of its
 * case and kept for minutes only (lib/showcase, `cardPictureCache`), never a wrong one for a week.
 *
 * The database module is loaded only when asked, as lib/raritySoon's is, so a picture route's first
 * load doesn't carry a client it may never use.
 */
import { caseDayOf } from "@/lib/showcase";

/** How long a picture waits for the case before it is drawn without one: as long as it waits for the number and the stage. */
export const CASE_WAIT_MS = 1500;
/**
 * How long the share video's pictures wait for it (`case=1`, decisions.md #110): the player's own
 * browser asks, and is waiting for the video anyway, so they wait longer than a crawler's. A read
 * that still fails draws the bare card, and the video is made of the bare card's pictures.
 */
export const CASE_VIDEO_WAIT_MS = 6000;

export interface CaseRead {
  /** The read answered in time. */
  known: boolean;
  /** When the word went in its case, or null when it shows none (or isn't known). */
  since: Date | null;
  /** The day an address names it by (`k`), or null. */
  day: string | null;
}

/** The answer for a card that never asks: a house card, the NFT's picture, and the video's pictures unless their address asks (`case=1`). */
export const NOT_CASED: CaseRead = { known: true, since: null, day: null };

export async function caseSoon(word: string, ms = CASE_WAIT_MS): Promise<CaseRead> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { caseOfWord } = await import("@/lib/db/wordCases");
    const late = new Promise<"late">((resolve) => {
      timer = setTimeout(() => resolve("late"), ms);
    });
    const got = await Promise.race([caseOfWord(word), late]);
    if (got === "late") return { known: false, since: null, day: null };
    return { known: true, since: got, day: got ? caseDayOf(got) : null };
  } catch {
    return { known: false, since: null, day: null };
  } finally {
    clearTimeout(timer);
  }
}
