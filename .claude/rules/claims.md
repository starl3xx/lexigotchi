---
paths:
  - "src/lib/claimFee.ts"
  - "src/lib/onchain/dictionaryTree.ts"
  - "src/lib/onchain/claimRevenue.ts"
  - "src/lib/onchain/reads.ts"
  - "src/lib/keeper/scan.ts"
  - "src/components/game/screens/ClaimScreen.tsx"
  - "src/components/game/state.tsx"
  - "contracts/src/Words.sol"
  - "tests/claim-fee*"
  - "tests/tier-weights-docs*"
  - "tests/dictionary-tree*"
---

# Claiming a word: the claim fee by rarity, and mixed cases

Moved word for word from the root CLAUDE.md on 2026-12-01, when the root was trimmed to what
every change needs. Claude Code loads this file only when a session reads or edits a file that
matches `paths` above, so the root's index names it too. **Add new notes about this area here, not
to the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in another
rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- **The claim fee follows the word's rarity** (decisions.md #60, the "gentle ladder"): the base
  (`Words.claimPrice`, a Common word's $0.50, moved by the price keeper) × the tier's multiplier
  (`Words.tierMultiplierBps`: 1×, 2×, 3×, 5×, 8×; owner-set within 1× to 20×). **The claim ladder
  is NOT the earning weights** (decisions.md #67): `TIERS[].claimMultiple` (1, 2, 3, 5, 8) and
  `TIERS[].weight` (1, 1.25, 1.75, 2.5, 4, which the keeper applies off chain to the yield and the
  bounty) are two fields, and a change to one never moves the other (`tests/claim-fee.test.ts` pins
  both ladders; `tests/tier-weights-docs.test.ts` holds the player docs to the weights). Derived
  from `claimMultiple`: `CLAIM_MULTIPLE` / `CLAIM_MULTIPLE_BPS` (`lib/economy.ts`) feed
  params (`claimMultiple`, `claimFeeUsd`), `config/economy.json` (`claimTierMultiplierBps`, which
  `Deploy.s.sol` reads), and the sim (`--claim-flat` reruns the old flat fee). **Each dictionary leaf
  is (word, tier, salt)** (decisions.md #106; `lib/onchain/dictionaryTree`, format `"salted"`, OZ types
  `["string","uint8","bytes32"]`, tier = `TIER_INDEX`, salt = `lib/onchain/dictionarySalt`, an HMAC
  under `DICTIONARY_SALT_SECRET`), and `Words.claim(word, tier, salt, upperMask, proof)` names both,
  so the proof checks them; the proof route returns `salt` beside `tierName`. The unsalted
  `"tiered"` format is only `derive:contracts`' reference root: no Words verifies it. The leaf's tier is the GAME's (`tierWith`: a collab word is Legendary), because every tree the
  server serves or plans is built by `lib/sets/server` `treeFor` with the revealed collab words; the
  plan builders read the sets strictly. **The claim names the tier the proof route returned**
  (`tierName`), never the client's lookup. The app prices a word with `g.claimFee(word)` /
  `g.tierClaimFee(tier)`, never `price("claim")` (the base). Copy about the ladder in general asks
  `claimLadderLive()` (true in the practice game). Each claim emits `ClaimFeePaid` beside the
  unchanged `Claimed`; the console's Treasury tab sums it by tier (`lib/onchain/claimRevenue`). A
  network whose Words has no ladder yet (the registry's `"claimTiers"` false) is in the root's
  claim fee bullet.
- **A claim may mix cases** (decisions.md #17): `Words.claim(word, tier, salt, upperMask, proof)` names
  each letter's case (bit k ⇒ position k UPPERCASE); in the app, `claim(word, cases)` with
  `claimCase` / `canSpellAs` / `caseMask` (`state.tsx`). Spell has one tray and no case switch: the
  rack claims exactly the tiles picked, and the word list and Today's next steps claim UPPERCASE
  first. The `Claimed` event that the bag (`onchain/reads.ts`) and the keeper (`keeper/scan.ts`)
  scan comes from the generated ABI (`getAbiItem`), never a hand copy: a copy kept the old `bool`
  shape, and a log filter on a changed signature silently matches nothing.
