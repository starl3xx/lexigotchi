# The next redeploy: Base Sepolia rehearsal #5, Tuesday 2026-12-01

**This is the one list.** Everything the next whole-suite redeploy ships, needs, or changes lives
here: the contract changes, the decisions still open, the steps before, on, and after the day, and
what the registry PR must change. Nowhere else holds a copy. (`docs/web3-runtime-plan.md` keeps a
pointer under its "rehearsal #5" heading, because decisions.md and CLAUDE.md cite that heading.)

**How it stays complete**

- **The rule (CLAUDE.md):** a pull request that adds something that waits for the next redeploy
  adds its line here, in the same PR. That covers a contract change, a registry flag, copy that
  changes on the day, a held PR, and a step agreed with the owner in chat.
- **The test (`tests/next-redeploy.test.ts`) fails** when:
  1. anything under `contracts/src`, `contracts/script`, or `contracts/config/economy.json`
     changes and the fingerprint below doesn't;
  2. a registry flag is `false` in `config/deployments.base-sepolia.json` and isn't named here;
  3. a file says something waits for the redeploy (for example "until the redeploy", "held
     redeploy", "rehearsal #5", or "Sepolia keeps 2.5×") and isn't listed in section 6;
  4. an address in `docs-site/contracts.mdx` isn't in the registry.
- **What the test can't see:** held PRs, steps agreed in chat, database state, and settings
  outside the repository (Vercel, the CDP console). Those rest on the rule alone.
- **What this file never holds:** set names or words, and where any key is kept. The repository
  is public. They are in the console's Sets tab and the owner's own notes.
- **Who:** **Owner** is starl3xx: anything that signs with the owner key, writes to the production
  database, or changes Vercel or the CDP console. **PR** is a pull request. **Bot** is the
  Telegram workflow.
- **After the redeploy:** the registry PR moves the ticked list into one dated paragraph in
  `docs/web3-runtime-plan.md`, empties sections 1 to 5 here for the next redeploy (mainnet),
  keeps the fingerprint, and updates section 6 to the files that still name a future redeploy.

## What it is

The whole suite is redeployed on Base Sepolia on **Tuesday 2026-12-01, right after the 00:05 UTC
keeper run** (the owner, 2026-11-27: "let's do it this coming tuesday... and send a note to the TG
group via the bot, with upgrades that will be included"). Words can't change after deploy, and
Staking, Rolls, Prestige, and the Jackpot hold its address, so everything goes together.

- **It resets testers:** letters, words, stakes, Market listings, Shop purchases, and earnings.
- **It keeps their test $WORD:** `WORD_TOKEN` stays the registry's `wordToken`.
- **The bounty:** a Thursday was proposed (bounty weeks start on Thursdays), and the owner chose
  Tuesday. So the old suite's week, from Thursday 2026-11-26, ends early and is never settled
  (test $WORD only). The new suite's first week starts Thursday 2026-12-03.

## 1. Decisions needed before the day

1. **Open: the jackpot answers would repeat.** (Found 2026-11-28.) The keeper reveals
   `links[revealedDay]`, and `revealedDay` is counted on the contract (`lib/keeper/answerSchedule.ts`).
   A new AnswerChain starts at 0, so a head from the same seeded list makes the new suite reveal
   the old suite's answers again, in the same order. The old AnswerChain had revealed 3 by
   2026-11-28 (`revealedDay()`, read on chain), and it will have revealed 6 by Tuesday's run. Those
   words are public (its `WordRevealed` events, and the Telegram recap), so for six days anyone
   could know the jackpot word in advance.
   - **(a) A new seed (recommended).** Run `npm run answerchain:generate -- --new-seed`, take its
     head as `ANSWERCHAIN_HEAD`, and set the new seed in Vercel `ANSWER_CHAIN_SEED` (sensitive).
     Set it after Tuesday's 00:05 run (that run still reveals on the old suite) and before the
     registry PR merges (a setting takes effect at the next build). `ANSWER_CHAIN_DAYS` stays 4584.
   - **(b) The same seed, with the revealed days skipped.** This needs a code change: an offset
     for the keeper.
   - **The deadline is later than the deploy.** `setHead` works on the new AnswerChain until its
     first reveal, so the head can still change until Wednesday 2026-12-02 00:05 UTC.
   - Owner.
2. **Open: the Market's sales history would carry over.** (Found 2026-11-28.) `market_sales` is
   keyed by chain only, and so are the reads built on it (`recentSales`, `letterSaleStats`, and
   `tierSaleStats` in `lib/db/market.ts`). After the reset, "Just sold", Sold, and the suggested
   prices would show the old suite's sales. The options: keep them as history, or count only sales
   from the registry's `deployBlock` on (a small code change, before the registry PR; recommended).
   Owner decides; then a PR.
3. **Open: seed the new Rewards Pool?** The old pools stay in the old FeeRouter, so the new suite's
   first payouts are near zero until fees come in. No past rehearsal seeded one. If yes:
   `FeeRouter.seed(0, amount)`. Owner.

## 2. What the contracts ship

These are the changes since rehearsal #4 (block 63,309,448; registry PR #182). Three contracts
were deployed on their own since then, and are redeployed now only because the suite is: SaleFees
(#185), Prestige (#191), and the Shop (#204, by its own script).

| Change | Contract | Decision, PR | Check on the chain after the deploy |
| --- | --- | --- | --- |
| The first-day gate: `gatedUntil`, `setGate`, `claimSigner`, the claim with a voucher | Words | #51, #278 | `claimSigner()` is the registry's signer |
| The metadata refresh (ERC-4906): `refreshMetadata`, `refreshAllMetadata` | Words | #53, #297 | the functions are in the deployed ABI |
| The claim fee by rarity: (word, tier) leaves, `tierMultiplierBps`, `ClaimFeePaid` | Words | #60, #326 | `tierMultiplierBps(0…4)` reads 10000, 20000, 30000, 50000, 80000; `claimFee(4)` is 8 × `claimPrice` |
| Letter caps at 3.0× (constructor arguments from `economy.json`) | Letters | #21, #198 | the 26 caps sum to 68,760 |
| No answer revealed twice (`wasRevealed`, `AlreadyRevealed`) | AnswerChain | #20, #197 | `wasRevealed` is in the deployed ABI |
| Comments only | Words, YieldDistributor, Bounty, Rolls, Letters, IFeeRouter | #67 (#341), #19 (#191), #21, #18 | nothing to check |

The earning weights (1 / 1.25 / 1.75 / 2.5 / 4, decisions.md #67) are applied off chain by the
keeper. They have been live since 2026-11-28 and are not part of the deploy.

Contracts fingerprint: `7e94b6137d47323a`

## 3. Before the day

| Step | Who | State |
| --- | --- | --- |
| The gate merged (#278); migrations 0021, 0022, and 0023 run in production | Owner | Done (per notes of 2026-11-27: a read-only query saw the six tables) |
| The sets in the Sets tab: a released set, and a spare draft set for the first-day test (placeholders are fine: a draft stays editable) | Owner | Done (per notes of 2026-11-27; not re-checked: it needs the Sets tab) |
| The heads-up tester note (the reset and its upgrades) | Bot | Done (#326, labelled `beta-posted`; checked 2026-11-28) |
| The tester note for the earning weights | Bot | Done (#341, posted 2026-11-28 20:02 UTC) |
| #327 (the claim fee's player docs) updated for decisions.md #67 | PR | Done (42b28f29; Bugbot green 2026-11-28) |
| Decision 1 (the jackpot answers) | Owner | Open |
| Decision 2 (the Market's sales history) | Owner | Open |
| Decision 3 (a pool seed) | Owner | Open |

## 4. On the day

About half an hour. The game shows the old suite until the registry PR deploys.

1. **The reserve root.** On the registry PR's branch, with `"claimTiers": true` already set in
   `config/deployments.base-sepolia.json` (the old addresses still in place), run
   `npm run sets -- reserve` and take its root as `DICTIONARY_ROOT`. The run stores the root's row
   in the production database. The root is built in the format the registry names, so on main's
   registry it is word-only, and the new Words refuses every claim. With no sets at all, leave
   `DICTIONARY_ROOT` unset: `contracts/config/economy.json`'s root is the tiered full dictionary.
   Owner.
2. **The deploy.** A dry run, then `forge script script/Deploy.s.sol:Deploy --rpc-url
   https://sepolia.base.org --broadcast`, with this environment:
   - the registry's roles (`SIGNER`, `KEEPER`, `TREASURY`, `PRICE_KEEPER`), and `WORD_TOKEN` as the
     registry's `wordToken`;
   - `ANSWERCHAIN_HEAD` (see decision 1), `PRESTIGE_MAX_LEVEL=5`, `BOUNTY_CARVE_BPS=1500`, and
     `DICTIONARY_ROOT`;
   - **`WORDS_URI=https://lexigotchi.fun/api/word/`** (found 2026-11-28; it was missing from the
     old list). `Deploy.s.sol` defaults it to empty, and the new Words would have no token
     metadata. The value is the console's own (`lib/admin/contracts.ts`, "Set base token URI").
   - Leave everything else at `Deploy.s.sol`'s defaults, as rehearsal #4 did. `LETTERS_URI` is
     empty on the live Letters too (`uri(0)`, read 2026-11-28).
   - Owner.
3. **The Shop.** Run `DeployShopTestnet` against the new FeeRouter and Letters (the Shop's route
   and peg name the old ones). Then list Outer Space again, in three steps: `addItem` with
   `active` false, then the `shop_items` row with the new Shop's address in lowercase, then
   `setActive`. It is a limited edition of 5 (`maxSupply` 5). The placeholder Test item has been
   switched off since 2026-11-27 (#307): list it only if you want it back. Purchases on the old
   Shop don't carry over. Owner.
4. **Check on the chain:** `Words.claimSigner()` is the signer; `Words.dictionaryRoot()` is the
   reserve root; `Letters.cap` sums to 68,760; `Words.tierMultiplierBps(0…4)` reads 10000, 20000,
   30000, 50000, and 80000; `AnswerChain.currentCommit()` is the head chosen in decision 1. Anyone
   can read these.
5. **The registry PR.** Its merge deploys the app onto the new suite and switches on the gate's and
   the ladder's code paths. It carries:
   - `config/deployments.base-sepolia.json`: every address, `deployBlock`, the Shop's block (`shop`,
     `usdc`, `adapter`, `deployBlock`), `"wordsGate": true`, and `"claimTiers": true`;
   - `docs-site/contracts.mdx`: every address in its table (the test holds them to the registry);
   - the copy and notes in section 6;
   - `npm run derive:abis`: no diff expected (none on 2026-11-28);
   - a `## Tester note (heads-up)`: the test build is reset and runs on the new contracts.
   - PR.
6. **Merge #327** (the claim fee's player docs, with its own tester note). PR.
7. **Clear the free-letter ledger** right after the registry PR deploys: `delete from free_claims
   where chain_id = 84532;` in the production database (decided "Clear them", 2026-11-27). Its
   rows are per profile, not per deployment, so without this a tester who took the free pack and
   dailies would have none left. A deletion, so it is the owner's to run, never the app's or an
   agent's. Owner.

The other tables that name the old contracts go quiet by themselves (checked 2026-11-28): the
Market's boards drop orders signed for other contracts (`ours` in `/api/swap/words`, `foreign` in
`lib/market/letterBoard.ts`), earnings count a stored share only while the current contract has
its epoch open with the same root (`lib/rewards/load.ts`), and the Shop's tables are keyed by the
Shop's address. The sales history is the exception: decision 2.

## 5. After

1. **The paymaster:** add the new Letters and Words addresses to the CDP paymaster's allowlist.
   Owner.
2. **The Sets tab:** Check the chain. The chain holds the reserve root from its first block. Owner.
3. **The gate, end to end,** with the spare draft set: reveal it, release it (the gate first, then
   the root), claim one word with a verified profile, see a second word refused and another
   profile succeed, and see the set open to everyone after the gate. In the Dictionary, the
   set's box says "You have your one word of the first day. The rest open to everyone in …"
   once that word is held (#348; no network has had a first day to see it on). Then the second
   tester note (the first-day rule). Owner, then a PR.
4. **The ladder, end to end:** claim a Common and a Rare word, and see each pay its tier's fee
   (Spell says "Rare word: … to claim"; the console's Treasury tab lists the fees by tier). Owner.
5. **The first keeper run on the new suite** (Wednesday 2026-12-02, 00:05 UTC): read its log with
   `npx vercel logs -e production --since <ISO> --until <ISO> --json`. PR side (Claude).
6. **A collab word's metadata:** a release doesn't emit the refresh. When a card's look changes for
   words somebody holds, refresh them from the console (the Sets tab copies the token ids). Owner,
   as needed.
7. **The collab docs (#347, which took #300's place):** they still owe a line that a collab word pays the Legendary claim fee
   ($2.50). PR.

## 6. Copy and notes that change on the day

Each file below says something that stops being true once the new suite is live. The registry PR
changes each one, then this list is emptied as the redeploy's history is written. The test fails
for any file that names the redeploy and isn't here.

- `docs-site/letters.mdx`: "(The testnet game keeps its original supply, 57,294.)" goes.
- `docs-site/sets.mdx`: "On the test build, the first-day limit starts with the next test reset…"
  goes.
- `src/components/admin/tabs/SupplyTab.tsx`: "(mainnet; Sepolia keeps 2.5×)" goes.
- `CLAUDE.md`: the notes that Sepolia's Words predates the gate and the ladder, that Sepolia's
  AnswerChain predates `wasRevealed`, and that Sepolia's Letters keeps 2.5×.
- `GAME_DOCUMENTATION.md`: the same three notes (supply, the claim fee, the parameter reference).
- `docs/messaging.md`: "deployed Letters keeps 2.5×".
- `src/lib/economy.ts`: "Sepolia keeps 2.5×" in two comments.
- `src/lib/claimFee.ts`, `src/lib/onchain/actions.ts`, `src/lib/onchain/dictionaryTree.ts`,
  `tests/dictionary-tree.test.ts`, `tests/actions.test.ts`: comments that say Base Sepolia runs
  the older Words "until the held redeploy". The older Words' code paths stay (a network without the ladder still works);
  only the words about Sepolia change.
- `src/lib/sets/server.ts`, `scripts/sets.ts`, `src/components/admin/tabs/SetsTab.tsx`: "(next
  redeploy)" in the no-gate messages. They stay true for a network without the gate, so they can
  keep their meaning with "a later redeploy", or name no redeploy at all.

- `docs/web3-runtime-plan.md` (not scanned: it is the runbook): "Base Sepolia's Words (rehearsal
  #4) predates it" under Reserved word sets, and the dated "Where things stand" summary.

## 7. Not Tuesday: found in this audit, before mainnet

- `contracts/erc7730/calldata-Words.json` (the clear-signing draft) still describes the old claim
  without a tier. It is a mainnet-only draft with placeholder addresses, so it waits for the
  mainnet steps in `contracts/erc7730/README.md`.
