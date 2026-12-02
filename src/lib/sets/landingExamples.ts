/**
 * The landing page's example words, picked on the server from the words the game offers
 * (decisions.md #111; `lib/examples` says how). Kept a minute, so the front page stays a static
 * page that is made again at most once a minute, never a read of the sets on every visit.
 * Null while the words on offer can't be read: the page then shows the house card (`HOUSE_SLOTS`).
 */
import { unstable_cache } from "next/cache";
import { MYTHICS } from "@/lib/ranking";
import { exampleSlots, type ExampleSlots } from "@/lib/examples";
import { offeredExamples } from "@/lib/examplePool";
import { releasedWords } from "./server";

/** The slots for one list of words on offer (pure; the cache below feeds it). */
export function slotsFor(offered: ReadonlySet<string>): ExampleSlots | null {
  const rarest = MYTHICS.find((w) => offered.has(w));
  return rarest ? exampleSlots(rarest, offeredExamples(offered)) : null;
}

async function read(): Promise<ExampleSlots | null> {
  const words = await releasedWords().catch(() => null);
  return words ? slotsFor(new Set(words)) : null;
}

/** The landing page's example words, or null when the words on offer can't be read. */
export const landingExamples = unstable_cache(read, ["landing-examples-v1"], { revalidate: 60 });
