/**
 * Frozen tier tables, by chain id. decisions.md #103; see `TierTable` in src/lib/economy.ts for what
 * a table holds and why.
 *
 * `npm run tiers:freeze -- --network base` writes `base.v1.ts` here (its export is `TIER_TABLE_V1`,
 * never edited) and rewrites this file to register it. A network with no entry derives its tiers.
 *
 * NONE IS FROZEN YET: every network derives its tiers. Base mainnet is frozen at its own deploy.
 */
import type { TierTable } from "../economy";

export const FROZEN_TIER_TABLES: Readonly<Partial<Record<TierTable["chainId"], TierTable>>> = Object.freeze({});

/** The frozen table for a NEXT_PUBLIC_CHAIN_ID value (Base mainnet, 8453, when unset), or undefined. */
export function frozenTierTableFor(chainId: string | undefined): TierTable | undefined {
  const id = Number(chainId?.trim() || 8453);
  return (FROZEN_TIER_TABLES as Record<number, TierTable | undefined>)[id];
}
