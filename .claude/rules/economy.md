---
paths:
  - "src/lib/params.ts"
  - "src/lib/economy.ts"
  - "src/lib/dictionary.ts"
  - "data/guess_words_clean.ts"
  - "src/lib/rng.ts"
  - "src/lib/sim/**/*"
  - "src/lib/usdFigure.ts"
  - "src/components/game/UsdNote.tsx"
  - "src/lib/oracle/wordPrice.ts"
  - "contracts/src/FeeRouter.sol"
  - "contracts/config/economy.json"
  - "contracts/script/Deploy.s.sol"
  - "src/components/admin/tabs/TreasuryTab.tsx"
  - "scripts/run-sim.ts"
  - "scripts/derive-economy.ts"
  - "scripts/derive-contracts-config.ts"
  - "tests/economy*"
  - "tests/usd-figures*"
---

# The economy: the dictionary, derived numbers, params and the live price, dollar figures, the sim, and seeding a pot

Moved word for word from the root CLAUDE.md on 2026-12-01, when the root was trimmed to what
every change needs. Claude Code loads this file only when a session reads or edits a file that
matches `paths` above, so the root's index names it too. **Add new notes about this area here, not
to the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in another
rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- `data/guess_words_clean.ts` — vendored dictionary (source of truth). Do not edit; if it
  updates upstream, re-vendor and re-run tests.
- `src/lib/dictionary.ts` → canonical **4,382** deduped words (Let's Have A Word's list, re-vendored
  2026-11-28 after its round-41 cleanup: 509 out, 304 in, decisions.md #104; then DEYSI, MELLO, and PAXOS,
  which LHAW adds from its round 42, re-vendored for the mainnet deploy, decisions.md #136). A re-vendor moves the
  derived economy (run `npm run derive:stats`; `npm test` pins every number, and the tiers: list every word whose tier moves in
  the PR), the Merkle root (`npm run derive:contracts`), and, after a deploy, needs the owner's
  `Words.setDictionaryRoot`. It does not move an existing jackpot chain, which shuffles its own
  frozen pool (`src/lib/answerPool.ts`), but a pool that has lost words is replaced for NEW chains
  by a new version (V2 after the cleanup, #107). **A re-vendor PR merges only in a redeploy's window**
  (after that day's 00:05 UTC keeper run, before the deploy) while a deployed Words holds the old
  root: before then it refuses claims (`dictionary_mismatch`) and moves the old suite's weights.
- **`lib/economy.ts` carries no word list** (decisions.md #111, step 2): the browser loads it. Its
  dictionary numbers (size, letter slots, each tier's lowest score) are generated into
  `src/lib/dictionaryStats.ts` by `npm run derive:stats`, which a re-vendor runs;
  `tests/dictionary-stats.test.ts` fails while the file is stale, and checks that every word's
  tier there is its tier in the ranking of the whole list. The ranking and its lists
  (`RANKED_WORDS`, `wordsByTier`, `rarityRank`, `MYTHICS`, `Q_WORDS`, `DOUBLED_ULTRA_RARES`) are
  `src/lib/ranking.ts`, for the server and scripts: never import it from a page's browser code. A
  "rarest first" sort uses `rarerFirst` (score, then the later word in A to Z), never an A-to-Z
  tiebreak.
- `src/lib/params.ts` → the **only** place to tune economics (prices/splits/odds/pity/hunger).
  Prices are placeholders; mechanics are v0.2-decided. `WORD_USD_PRICE` is now the **fallback**
  peg only — the live price comes from `src/lib/oracle/wordPrice.ts` (GeckoTerminal token
  endpoint, 60s cache) via `/api/oracle/word`, pushed into params' **call-time peg cell**
  (`currentWordUsd`/`setLiveWordUsd`, mounted via `useWordPrice` in GameApp + AdminConsole).
  USD↔$WORD conversions read the cell at call time; the **sim stays on the constant** for
  determinism. Never let the cell feed the sim.
  **Dollar figures** (decisions.md #80; starl3xx, 2026-11-29): "≈$1.00" beside a $WORD amount, in
  the test game too, ALWAYS read "at current $WORD price" on the same screen (`lib/usdFigure`:
  `approxUsd`, `USD_NOTE`; the game's `usdApprox`, `wordAndUsd`, and `UsdNote` / `UsdLine` /
  `UsdFig` in `components/game/UsdNote.tsx`). No figure without the oracle's LIVE price
  (`liveWordPrice`: the cell starts at June's constant) or with one over ten minutes old. The words
  are drawn, never a title (phones show none): a figure says them itself (`UsdLine`) or its view
  shows `UsdNote` once. The UNIT is a separate question (`isTestWord`, `wordUnit`: "test $WORD"
  in the test game); `showsUsd` answered both and is gone. A new screen that shows a $WORD amount
  uses these, and the real-token screens (the $WORD page, the swap, Buy real $WORD) and everything
  outside the game (share pictures, posts, Telegram, email) keep docs/messaging.md's rule.
- **The browser carries no word list** (decisions.md #111). `lib/economy.ts` reads the dictionary's
  numbers from `lib/dictionaryStats.ts` (`npm run derive:stats`), the ranking and its lists are
  `lib/ranking.ts` (server), and a frozen tier table's words are `lib/tierTables/words.ts` (server).
  `tests/browser-word-list.test.ts` fails on any path from a "use client" file into a module that
  holds or reads the list, and `npm run check:bundle` runs after every build (`postbuild`) and fails
  a build whose chunks or prerendered pages carry it. A new server module that loads the list goes
  in the test's `SERVER_ONLY`.
- `src/lib/rng.ts` → seeded mulberry32 (determinism).
- `src/lib/sim/` → `ledger.ts` (4-bucket solvency core), `simulate.ts` (agents + day loop),
  `types.ts`. `runSim(config)` returns daily metrics + ROI + findings.
- **`FeeRouter.seed(uint8 bucket, uint256 amount)`** (owner-only) was added so the admin can fund the
  Rewards Pool (bucket 0) / Bounty (bucket 2) — pulls $WORD from the owner, credits the bucket, solvency
  invariant intact. Jackpot (bucket 1) reverts (`JackpotNotSeedable`) — it self-funds (lottery
  compliance, `params.ts`). The only non-`route` way $WORD enters a bucket.
- The sim's **absolute** numbers depend on placeholder budgets — trust the **relative**
  dynamics (see `docs/decisions.md` findings). Key insight: the mint sink is finite; the
  durable economy runs on rolls + snacks.
- The sim now models secondary letter trading as a **default-off lever** (enable it to study
  low-budget players' options); a rarity-tiered letter floor is still owed (`docs/decisions.md`).
  Don't draw casual-retention conclusions with the lever left off.
- Match the surrounding style; keep the economy derivation pure + tested. If you touch
  `economy.ts`, run `npm test` — the spec assertions are the guardrail.
