/**
 * The frozen tier tables' WORDS, by chain id: the server's record of every word at a freeze, by tier
 * (decisions.md #106). SERVER ONLY: the browser loads `index.ts`, the tables without their words
 * (decisions.md #111), whose thresholds give every frozen word its frozen tier (the freeze refuses a
 * table where they don't). Written by `npm run tiers:freeze`, never by hand.
 */
import type { Tier, TierTable } from "../economy";
import { TIER_WORDS_V1 as baseV1 } from "./base.v1.words";

export const FROZEN_TIER_WORDS: Readonly<Partial<Record<TierTable["chainId"], Readonly<Record<Tier, readonly string[]>>>>> = Object.freeze({
  8453: baseV1,
});
