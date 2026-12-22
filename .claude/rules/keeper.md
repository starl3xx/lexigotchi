---
paths:
  - "src/lib/keeper/**/*"
  - "src/app/api/cron/keeper/**/*"
  - "src/app/api/cron/repeg/**/*"
  - "src/lib/oracle/**/*"
  - "src/lib/rewards/**/*"
  - "src/app/api/rewards/**/*"
  - "src/lib/answerChain.ts"
  - "src/lib/answerPool.ts"
  - "scripts/keeper.ts"
  - "scripts/repeg-fork-check.ts"
  - "scripts/generate-answer-chain.ts"
  - "contracts/src/AnswerChain.sol"
  - "contracts/src/YieldDistributor.sol"
  - "contracts/src/Bounty.sol"
  - "contracts/src/RepegKeeper.sol"
  - "vercel.json"
  - "src/components/game/earnings.ts"
  - "src/components/game/sheets/EarningsSheet.tsx"
  - "tests/keeper*"
  - "tests/repeg*"
  - "tests/answer-chain*"
  - "tests/rewards*"
---

# The keeper, the price keeper, and the answer chain

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- `npm run keeper -- [--resolve] [--fees] [--yield] [--bounty] [--payout] [--achievements] [--notify] [--dry]` — the
  daily operator pass, by hand. **Scheduled** by `/api/cron/keeper` (vercel.json, 00:05 UTC): same
  jobs (`src/lib/keeper/jobs.ts`, `createKeeper({ dry })`), the ones listed in `KEEPER_JOBS` (default
  `resolve,fees,yield,bounty,payout,notify`; `fees` flushes SaleFees into the pool just before
  `yield`; a KEEPER_JOBS that lists jobs must name `payout` and `fees` too;
  achievements opt-in; the bounty settles each week on the first
  day of the next, `bountyPeriodToSettle`), strictly one at a time (one key, one
  nonce), and a failed job doesn't skip the rest. It needs `KEEPER_PRIVATE_KEY` and
  `ANSWER_CHAIN_SEED`/`ANSWER_CHAIN_DAYS` in Vercel; without a deployment or a key it does nothing.
  **All three are set in production since 2026-11-25** (the Sepolia keeper key; a seeded answer list
  committed with `AnswerChain.setHead` at block 63,341,138, before any reveal, and re-committed at the
  full pool's 4,584 days at block 63,523,610, still before any reveal, so `ANSWER_CHAIN_DAYS=4584`; the seed is in the
  gitignored `contracts/answer-chain.sepolia-seed.secret.json`, so a local `--resolve` needs
  `ANSWER_CHAIN_SEED` from it). The rehearsal schedule FILE no longer matches the Sepolia chain, and
  the keeper refuses it.
  **`repeg` is the price keeper, and it runs EVERY FIVE MINUTES on its own cron** (`/api/cron/repeg`,
  `src/lib/keeper/repegRun.ts` the run, `src/lib/keeper/repeg.ts` the rules; decisions.md #78; its
  own key `PRICE_KEEPER_PRIVATE_KEY`, Production only, never the keeper's: two runners would race
  one nonce, so it is NOT in the keeper's default jobs). Five minutes is the contracts' own floor
  (`REPEG_COOLDOWN`). It moves each onchain price toward its USD target when it drifts more than
  1%, one bps inside the contract's `maxMoveBps` per move, and at most 25% a day. **Where the
  registry says `"repegDayCaps": true`** (decisions.md #118; mainnet's suite, not Sepolia's) the 25%
  is the contract's own band and the keeper plans inside its window exactly (`bandRefsFrom`: each
  price's `repegDay` `ref` while `since` + 1 day is ahead, else the current price, read in one
  multicall); its own rolling day would disagree after a window restarts or an owner sets a price,
  and the contract would refuse every run for up to a day (`tests/repeg-band.test.ts` holds the
  plan to a copy of `_clampRepeg`). Elsewhere the keeper keeps the 25% itself, from the price 24
  hours before (the oldest `Repegged` of the day, read in ONE log query for every contract about to
  move). **A $WORD move bigger than 25% in a day is followed a day late** (the second window): the
  owner's price setters (`setPrices`, `setRollPrice`, …) catch the prices up at once and clear the
  window. `packPrice` is also the dollar peg the Shop's floor and `ItemFees` read, so they lag with
  it (the fourteenth audit pass);
  only on a CHECKED price (`lib/oracle/repegPrice`: the WORD/WETH v4 pool's own price times
  Chainlink's ETH/USD, read on Base mainnet by `lib/oracle/onchainWordPrice`, agreeing with
  GeckoTerminal within 5%: GeckoTerminal alone lags ETH between $WORD trades); never below $5K of
  $WORD in the pool (the oracle's `reserveUsd` is the $WORD side, about half the pool: so a ~$10K
  pool), never a zero price. A cooldown that ends within 40 s is WAITED for in the same run
  (`cooldownWait`: a move lands seconds after its run starts, so without it each contract moved
  every other run); one further off is skipped. Just before sending it reads the contract's
  prices again and moves nothing if any changed since the run began (`pricesUnchanged`, result
  `price_changed`): a repeg call passes an unmoved price through as read, so it would undo an owner
  price set mid-run (the fourteenth audit pass). It simulates before sending. GeckoTerminal counts
  as the cross-check only when its answer is under two minutes old (its reader keeps a stale one
  on a 429), else DexScreener is asked.
  The same read also feeds the beta group's $WORD move post (`.claude/rules/telegram.md`), which
  passes a past block and THAT block's time to `readOnchainWordPrice`; the keeper passes neither,
  and its call is held unchanged by `tests/telegram-word.test.ts`.
  A no-op until its key is each contract's `priceKeeper`. `scripts/repeg-fork-check.ts` proves it
  on an Anvil fork of either network (rerun it after touching the run or the rules). The game re-reads the prices
  every minute (`useOnchain`), and the dollar figures' live price every minute (`useWordPrice`). Loads `.env.local` itself (`--env-file-if-exists`); without it the chain
  defaults to mainnet and dies on a missing deployment. `--notify` sends the hunger warning (Farcaster,
  then browser push for wallets Farcaster can't reach) and rides the same world scan as
  `--yield`/`--bounty`.
  `--yield`/`--bounty` store each epoch's claim proofs in the `reward_leaves` table (so they need
  `DATABASE_URL`, and never open an epoch without them) BEFORE `openEpoch`; `/api/rewards/claimable`
  serves a stored leaf only while the chain says its epoch is open with that same root. Rows are
  never deleted: a rerun's rebuilt tree is stored BESIDE the first (the root is in the key), because
  an openEpoch sent but unconfirmed may still land. The rows can't be rebuilt later (the scan reads
  the latest state), so back them up like operational data.
  **`payout`** pays every opened, unpaid share itself (decisions.md #16; `src/lib/keeper/payout.ts`):
  `claim` is permissionless and pays the leaf's account, so the keeper batches claims through
  Multicall3 (150 a transaction, per-call failure allowed, 90 s budget; the rest wait a run). Players
  never collect; earnings are SHOWN instead (`/api/rewards/earnings`, `src/lib/rewards/`, the
  Earnings sheet, `components/game/earnings.ts`). "Collect" (never "Claim") is the fallback for a
  share the keeper missed. Test it on an Anvil fork with a throwaway database, never on the real
  chain: run `scripts/keeper.ts` with `tsx` directly and explicit env, so `.env.local` stays out.
- `npm run answerchain:generate` — the pre-committed jackpot answer schedule + `ANSWERCHAIN_HEAD`.
  Output is SECRET + irreplaceable (gitignored `*.secret.json`) — back it up offline; the keeper reads it daily.
  **Mainnet uses `--new-seed`**: the whole schedule re-derives from one 64-hex secret
  (`src/lib/answerChain.ts`), which the hosted keeper holds as `ANSWER_CHAIN_SEED` (+
  `ANSWER_CHAIN_DAYS`). **Every list covers the whole frozen pool by default** (`fullScheduleDays`:
  4,382 days for the v3 pool every new chain uses, mainnet first, about 12 years; 4,379 for v2, the Sepolia chain of 2026-12-02; 4,584 for v1): each word is drawn exactly once, so a drawn word is never drawn again
  (starl3xx, 2026-11-25). A shorter list would run out and need a new chain, which could repeat an old
  answer. The same seed lengthened keeps its first days' answers (a partial shuffle), which is how
  Sepolia went from 730 to the full pool before its first reveal. **The contract enforces it too**
  (every AnswerChain since Sepolia's reset of 2026-12-02): `wasRevealed` remembers every revealed word, and
  `reveal` reverts `AlreadyRevealed` on a repeat, so a list rotated in after exhaustion must leave
  out every revealed word or the jackpot stalls at the repeat (decisions.md #20). The keeper checks each derived link against the onchain `currentCommit`
  before revealing (`src/lib/keeper/answerSchedule.ts`), so a wrong seed or a re-vendored dictionary
  stops the run. The seed is printed nowhere; it is in the file's `seed` field.

- **The contracts cap the keeper's epochs** (decisions.md #95, on every suite since 2026-12-02): the
  YieldDistributor opens only TODAY's UTC day (`epochId` = unix day) for at most 1% of the pool
  (`DAILY_CAP_BPS` = 100, the same as `params.staking.dailyDistributionRate`), and the Bounty only
  the week that just ended (`epochId` = day / 7 - 1, `bountyPeriodToSettle`). A missed day can't be
  opened later; its 1% simply stays in the pool. Changing how `openStream` numbers or sizes an
  epoch, or the daily rate or the bounty week in `params.ts`, must keep inside these, or every
  opening reverts (`NotToday`, `OverDailyCap`, `NotLastWeek`): `tests/owner-key-limits.test.ts`
  holds the two sides together. The payers and the letter roles are set once too (`FeeRouter`,
  `Letters`), and Words' raisers and Rolls' Staking take contracts only and lock when the owner
  calls `lockRaisers` / `lockStaking` (the deploy doesn't): see `contracts/README.md`.
