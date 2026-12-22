/**
 * Frozen tier tables, by chain id, WITHOUT their words. decisions.md #106; see `TierTable` in
 * src/lib/economy.ts for what a table holds and why. The browser loads this file, so it holds no word
 * list (decisions.md #111): a table's words are the server's record, in `words.ts`.
 *
 * `npm run tiers:freeze -- --network base` writes `base.v1.ts` here (its export is `TIER_TABLE_V1`,
 * never edited) and `base.v1.words.ts`, and rewrites this file and `words.ts` to register them. A
 * network with no entry derives its tiers.
 *
 * FROZEN: base (8453). Every other network derives its tiers.
 */
import type { FrozenTiers } from "../economy";
import { TIER_TABLE_V1 as baseV1 } from "./base.v1";

export const FROZEN_TIER_TABLES: Readonly<Partial<Record<FrozenTiers["chainId"], FrozenTiers>>> = Object.freeze({
  8453: baseV1,
});

/** The frozen table for a NEXT_PUBLIC_CHAIN_ID value (Base mainnet, 8453, when unset), or undefined. */
export function frozenTierTableFor(chainId: string | undefined): FrozenTiers | undefined {
  const id = Number(chainId?.trim() || 8453);
  return (FROZEN_TIER_TABLES as Record<number, FrozenTiers | undefined>)[id];
}
