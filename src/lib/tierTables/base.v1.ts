/**
 * FROZEN tier table for base (chain 8453), version 1: decisions.md #106.
 * Written by `npm run tiers:freeze` on 2026-12-21. NEVER EDIT: a word's tier is in its claim
 * proof (the (word, tier) leaf), its claim fee, and its earnings. A new table is a new version.
 *
 * The dictionary at the freeze: 4382 words, sha256 03ef05098a62880547c15d408fd6b2ef31afe603738dccc0ee3c727174692abc.
 * Common 2191, Uncommon 1314, Rare 627, Legendary 200, Mythic 50. Its words are in base.v1.words.ts (server only, decisions.md #111).
 */
import type { FrozenTiers } from "../economy";

export const TIER_TABLE_V1: FrozenTiers = {
  "version": 1,
  "chainId": 8453,
  "network": "base",
  "frozenAt": "2026-12-21",
  "dictionarySha256": "03ef05098a62880547c15d408fd6b2ef31afe603738dccc0ee3c727174692abc",
  "letterFrequency": {
    "A": 0.08261068005476951,
    "B": 0.02423550890004564,
    "C": 0.03464171611136467,
    "D": 0.04103149246919215,
    "E": 0.10561387494294842,
    "F": 0.018804198995892286,
    "G": 0.02345960748516659,
    "H": 0.02738475581926061,
    "I": 0.055773619351894115,
    "J": 0.0033774532177088088,
    "K": 0.020858055682336833,
    "L": 0.05673208580556823,
    "M": 0.02902784116841625,
    "N": 0.04591510725696029,
    "O": 0.06677316293929712,
    "P": 0.03272478320401643,
    "Q": 0.0020994979461433135,
    "R": 0.06636239160200821,
    "S": 0.10419899589228662,
    "T": 0.056549520766773165,
    "U": 0.03623916020082154,
    "V": 0.011775445002282062,
    "W": 0.016613418530351438,
    "X": 0.004564125969876769,
    "Y": 0.027749885896850752,
    "Z": 0.004883614787768142
  },
  "dictionarySize": 4382,
  "thresholds": {
    "Common": 4.99979478072241,
    "Uncommon": 6.428856908433497,
    "Rare": 6.889362122073967,
    "Legendary": 7.3961425845063316,
    "Mythic": 7.956120419226644
  },
  "counts": {
    "Common": 2191,
    "Uncommon": 1314,
    "Rare": 627,
    "Legendary": 200,
    "Mythic": 50
  }
};
