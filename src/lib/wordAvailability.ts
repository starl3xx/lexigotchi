/**
 * Pure types and display helpers for live word availability on `/` (LandingCardPlayground)
 * and `/s/[text]` share pages. Imports zero server or wallet code.
 */
import { GRAILS, LETTER_SUPPLY_CAP } from "./economy";

export type WordAvailability =
  | { state: "unclaimed" }
  | {
      state: "owned";
      /** Public handle ("@name") when known, else short wallet ("0x1234…abcd"). */
      ownerLabel: string;
      /** Canonical lowercase collector address for `/c/[slug]`. */
      collectorSlug: string;
      /** Card number (#1, #2, …) when known. */
      number: number | null;
      /** Active Market listing price in whole $WORD when currently for sale, else null. */
      salePriceWord: number | null;
    };

/** Abbreviated 0x address when a collector has no public handle. */
export function shortWallet(addr: string): string {
  if (addr.length < 12) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

const GRAIL_SET = new Set<string>(GRAILS);

/**
 * Distinct Grail letters (v, z, x, j, q) present in `word`, ordered rarest first, with each
 * letter's derived pack supply cap from `economy.ts`.
 */
export function rareLettersIn(word: string): { char: string; supply: number }[] {
  const seen = new Set<string>();
  const out: { char: string; supply: number }[] = [];
  for (const raw of word.toUpperCase()) {
    if (!GRAIL_SET.has(raw) || seen.has(raw)) continue;
    seen.add(raw);
    const supply = LETTER_SUPPLY_CAP[raw];
    if (typeof supply === "number" && supply > 0) {
      out.push({ char: raw.toLowerCase(), supply });
    }
  }
  return out.sort((a, b) => a.supply - b.supply);
}
