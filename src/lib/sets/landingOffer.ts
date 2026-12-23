/**
 * The homepage's live word counts: how many words the game offers, how many of them are of the
 * rarest tier, and how many of those nobody holds yet ("22, of 44"; the owner, 2026-12-23). A held
 * word is never counted (decisions.md #111). Kept a minute, never throws, and null when the sets, the
 * chain's dictionary root, or the claims couldn't be read: the page then gives the launch's own
 * counts, and says so. Counts only: this is a server module, and no word leaves it.
 */
import { unstable_cache } from "next/cache";
import { WORDS } from "@/lib/dictionary";
import { TOP_TIER } from "@/lib/howItWorks";
import { deployBlock, isSuiteDeployed } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { orThrowAfter } from "@/lib/onchain/traceSend";
import { tierWith } from "@/lib/rarity";
import { claimedAmong, collabNow, serving } from "./server";

export interface LandingOffer {
  words: number;
  top: number;
  topLeft: number;
}

const READ_TIMEOUT_MS = 6_000;

async function read(): Promise<LandingOffer | null> {
  const [now, collab] = await Promise.all([serving(), collabNow()]);
  // With no root from the chain, or no sets, what is held back is this server's best guess
  // (`serving`), and a guess is never shown as live (Bugbot on #664).
  if (!now.ok || !now.chainRoot || !now.book.known || !collab.known) return null;
  const offered = WORDS.filter((w) => !now.held.has(w));
  const top = offered.filter((w) => tierWith(w, collab.words) === TOP_TIER.name);
  const claimed = await claimedAmong(top);
  return claimed && { words: offered.length, top: top.length, topLeft: top.length - claimed.length };
}

export async function readLandingOffer(): Promise<LandingOffer | null> {
  if (!isSuiteDeployed()) return null;
  try {
    return await orThrowAfter(read(), READ_TIMEOUT_MS);
  } catch {
    return null;
  }
}

export const landingOffer = unstable_cache(readLandingOffer, ["landing-offer-v1", NETWORK.key, isSuiteDeployed() ? String(deployBlock()) : "undeployed"], { revalidate: 60 });
