---
paths:
  - "src/components/game/sheets/AscendSheet.tsx"
  - "src/components/game/ascendFlow.ts"
  - "src/lib/ascension.ts"
  - "src/lib/onchain/ascendResult.ts"
  - "src/lib/onchain/relayOutcome.ts"
  - "src/lib/onchain/relayer.ts"
  - "src/lib/onchain/stageOverlay.ts"
  - "src/lib/onchain/actions.ts"
  - "src/app/api/prestige/**/*"
  - "contracts/src/Prestige.sol"
  - "tests/ascend-*"
  - "tests/stage-overlay*"
---

# Ascension tries: the ascend sheet, and the attempt the server finishes

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- **Ascension is the word ladder, ON at launch** (#19): Gilded 1–4, then **Holographic** (stage 5,
  iridescent foil in the tile rig). A stage-N attempt costs N × `prestigeFee` (`Prestige.stageFee`;
  `params.prestigeStageFeeUsd`) and draws at `prestige.baseByLevel[level]` (40/35/30/25/20%) + 10pp
  per miss; each commit records its `level`, which `/api/prestige/reveal` reads. Stage names and the
  fee multiple live in `src/lib/ascension.ts`; never write "Gilded L4"-style copy by hand.
  **A try is made in the ascend sheet** (decisions.md #36; `sheets/AscendSheet.tsx`, sheet kind
  `ascend`, rules in `components/game/ascendFlow.ts`, pure, tested): the word at full size, its
  letters nervous while a try is out (the rig's `rolling` state, out of step), then the result
  passing along the word letter by letter (`TileWord`'s `states` / `gilds`), and "Try again" or
  "Try for" the next stage on the result. **A try in flight is "Attempting ascension", never
  "Ascending"** (starl3xx, 2026-11-25: it may miss), and the act is a "try"; `tests/ascend-sheet.test.tsx`
  holds it. The button's price is the stage's fee plus the snack the try burns: what the wallet pays.
  **The server finishes the attempt** (decisions.md #44, as it does rolls, #14): the game posts
  `{ commitId, relay: true }` to `/api/prestige/reveal`, which sends `Prestige.reveal` from
  `RELAYER_PRIVATE_KEY` (`lib/onchain/relayer.ts`, `relayPrestigeReveal`) and answers with what
  the CHAIN did, read from the reveal's own event (`lib/onchain/relayOutcome.ts`, tested on real
  Sepolia logs): a hit's new level, or a miss's pity plus the level read AT the reveal's block (the
  event doesn't carry it; the same word may stand stages higher later). One wallet confirmation an
  attempt. `revealPlan` (`lib/onchain/ascendResult.ts`) says what the game does with each answer:
  **only an answer with no `relayed` field ever reaches the wallet** (no relayer key, or its send
  was refused); once anything is broadcast (`pending`, `reverted`), or was done already
  (`already`), the game reads the chain and never sends a second reveal. The route without
  `relay: true` answers exactly as before (an old client bundle keeps working through a deploy).
  The relayer's in-flight sends are keyed by contract AND commit (`roll:7`, `prestige:7`): each
  contract counts its own commits. **A lost answer is the usual way to end unfinished now** (the
  route holds the request up to 20 s for the block): on a failed fetch or a 5xx the game asks the
  chain before calling anything unfinished (`answerLost`), the unfinished mark keeps its commit
  id so "Finish your attempt" asks the server about THAT commit and says its result, and a mark
  whose reveal lands later on its own is dropped with its result said in a toast (the words
  effect; a word with an action in flight is left to that action).
  **The result is the chain's, not the signature's:** when the game reads it itself,
  `settleAscension` waits for `commits(id).revealed` and reads the word's stage and pity in the
  same multicall (`readPrestigeAttempt`); `lib/onchain/ascendResult.ts` decides what that is (a
  result, a "foreign" earlier attempt → ready again, or unfinished → stranded, no try offered);
  and `lib/onchain/stageOverlay.ts` shows the new stage over the slower words read (60 s at most).
  Every path that learns a reveal landed ends in `noteAscension` (never open again, stage noted,
  mark cleared, words re-read). Attempts read as revealed are skipped by every later search for an
  open one (`revealedAttempts`), as `revealedRolls` are. The outcome carries the chain's own
  `stage` (level, pity), and the sheet shows that, never one worked out from hit or miss. **How a
  try ends is said once, and always:** by the sheet it was made in, or, if that sheet has gone
  (the same sheet OBJECT, not any ascend sheet), by a toast (`resultToast`, `strandedToast`); a try
  that ended unfinished also marks its word for the session (`unfinishedAscents`, cleared by
  `pruneUnfinished` or the next reveal read back), which the word sheet and the ascend sheet say.
  **A paid, unfinished attempt is finished with no price and no gate:** the ascend sheet's button
  becomes "Finish your attempt" (`prestige(word, { finishOnly: true })`: sends that attempt's
  reveal, never pays for a new one, and says so when none is open), and it never checks the
  balance or the stake; the word sheet's button into the sheet always opens for such a word
  (`ascendDoor`). Any new gate on trying must leave finishing alone.
