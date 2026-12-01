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
  And the count that opens card faces (decisions.md #81, #86): it is the words a player spelled
  on the network's current Words contract, so on the new one everybody has spelled none. Every
  tester is back on Stock (light) and Stock (dark), and the nine faces that open by words open
  again: the Stage, the Bookshelf, and the Writer's Desk at 3 words spelled; Bedtime, Spring,
  and Winter Hill at 5; the Trophy Case, the Marquee, and the Telephone Wire at 10. A face
  bought on the old Shop goes with it (section 4, step 3). Tell them (section 4, step 7).
- **It keeps their test $WORD:** `WORD_TOKEN` stays the registry's `wordToken`.
- **The bounty:** a Thursday was proposed (bounty weeks start on Thursdays), and the owner chose
  Tuesday. So the old suite's week, from Thursday 2026-11-26, ends early and is never settled
  (test $WORD only). The new suite's first week starts Thursday 2026-12-03.

## 0. Exact merge and deploy order (all five open PRs)

Nothing in the open PRs (`#365`, `#327`, `#435`, `#436`, `#473`, the round's player docs, and
`#482`, the Terms of Service and the Privacy Policy) is dropped as long as Tuesday runs in this
exact sequence:

| Stage | Action | Guardrail |
| --- | --- | --- |
| **1. Wait** | Let Tuesday’s **00:05 UTC** keeper run finish on the old Sepolia suite. | Do **not** merge `#365` before this run, or claims on the old Words contract break with `dictionary_mismatch`. |
| **2. Merge `#365`** | Merge **#365** (4,379-word dictionary, fixed top tiers, Answer Pool V2). | Confirm `contracts/config/economy.json` carries **both** the 4,379-word `caps` (65,685) and `forgeCaps` (875) and passes `tests/next-redeploy.test.ts`. |
| **3. New v2 seed** | Generate a fresh **v2 (4,379-day)** answer chain seed (`npm run answerchain:generate -- --new-seed --out contracts/answer-chain.sepolia-v2-seed.secret.json`) and back it up offline. | Do **not** reuse the old v1 (4,584-day) head `0x54a1bf…` once `#365` is merged. Confirm output prints `answerPool: "v2"` and `4,379 days`. |
| **4. Core deploy** | Run section 4 steps 1–6: reserve root -> `Deploy.s.sol` (with the new v2 `ANSWERCHAIN_HEAD`) -> `DeployShopTestnet.s.sol` (list all 6 Shop faces at $5 unlimited) -> seed 1B Rewards Pool -> verify chain -> update Vercel `ANSWER_CHAIN_SEED` and `ANSWER_CHAIN_DAYS=4379`. | `Letters.cap` sums to 65,685; `Letters.forgeCaps()` sums to 875; `Letters.forger()` is `address(0)`; `FeeRouter.splits(7)` is 10000/0/0/0 and `splits(8)` is 7500/1000/1000/500. |
| **5. Registry PR + `#327` + `#473` + `#482`** | Merge the **registry PR** (`"answerPool": "v2"`, `"wordsGate": true`, `"claimTiers": true`, `"rollRounds": true`, all new addresses + `cosmetics`) and undraft/merge **#327** (claim fee player docs), **#473** (the round's player docs and tester note, decisions.md #94), and **#482** (the legal pages, decisions.md #96: their Terms describe the owner key's limits of #95; set `TERMS_UPDATED` and `PRIVACY_UPDATED` in `src/lib/legal.ts` to the day it merges). | Right after deploy: run `delete from free_claims where chain_id = 84532;`, add new Letters/Words to CDP paymaster allowlist, then send Holidays 2026 via Broadcast (section 5, step 10). |
| **6. Slab case rollout (`#435` -> `#436`)** | After the registry PR is live, merge **#435** (`ItemFees.sol`, HELD for owner’s word) and **#436** (case fee app). Then run section 5, step 13: `DeployItemFees.s.sol` against the **new** `FeeRouter` and `Letters` -> `Shop.addItem` switched OFF -> `ItemFees.setFee(<id>, 1000000, 0, true)` -> registry PR adding `itemFees` -> `Shop.setActive(<id>, true)` last. | Never run `DeployItemFees.s.sol` before the core deploy (it points at the new `FeeRouter` and `Letters`), and never flip `setActive` on before `itemFees` is live in the registry. |

## 1. Decisions (all three decided 2026-11-28)

The owner's answers, 2026-11-28: "yes, new answer seed", "don't keep old sales", and "yes, seed
the rewards pool (1B)".

1. **A new answer seed, so the jackpot answers don't repeat.** Why: the keeper reveals
   `links[revealedDay]`, and `revealedDay` is counted on the contract
   (`lib/keeper/answerSchedule.ts`). A new AnswerChain starts at 0, so a head from the old seed
   would make the new suite reveal the old suite's answers again, in the same order. The old
   AnswerChain had revealed 3 by 2026-11-28 (`revealedDay()`, read on chain), and it will have
   revealed 6 by Tuesday's run. Those words are public.
   - **Generated 2026-11-28** with `npm run answerchain:generate -- --new-seed` (4,584 days,
     self-verified). The new file is in the owner's checkout, next to the old one; its name is in
     the owner's notes, not here. Back it up offline: it is the only copy of the schedule.
   - **The head (public): `0x54a1bf02deb0335d874e0bddb3ad709f46d2ab7cf487cb5893227fe5e3f49c2f`.**
     It is the deploy's `ANSWERCHAIN_HEAD` (section 4, step 2).
   - **Vercel `ANSWER_CHAIN_SEED`** takes the new file's `seed` field. Set it after Tuesday's
     00:05 UTC run, which still reveals on the old suite with the old seed, and before the
     registry PR merges (a setting takes effect at the next build). Pass it on standard input so
     it is never printed. `ANSWER_CHAIN_DAYS` stays 4584. Section 4, step 6.
   - **The deadline, if something slips:** `setHead` works on the new AnswerChain until its first
     reveal, so the head can still change until Wednesday 2026-12-02 00:05 UTC.
2. **Old sales are not kept.** `market_sales` is keyed by chain only, so after the reset "Just
   sold", Sold, the suggested prices, a word's last sale, and the weekly email would show the old
   suite's sales. **Built:** every read in `lib/db/market.ts` takes `sinceDeploy()` (blocks from the
   registry's `deployBlock` on), and `tests/market-sales-since-deploy.test.ts` holds it. The rows
   stay in the database as history. It takes effect when the registry PR writes the new
   `deployBlock`. Until then nothing changes, because every sale so far is after rehearsal #4's
   block.
3. **The new Rewards Pool is seeded with 1B test $WORD.** Without it the first payouts are near
   zero, because the old pools stay in the old FeeRouter. 1B test $WORD is about $237 at the peg
   ($0.50 = 2.11M $WORD), close to the launch plan's $240 pool seed (`params.seed.pool`). The owner
   wallet held about 653M test $WORD on 2026-11-28 (read on chain), so it mints the rest first.
   Sepolia's test $WORD has a permissionless `mint`, and a 1B mint to the owner simulated cleanly.
   Section 4, step 4.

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
| Collection names: Words is "Lexigotchi Words" (LEXIWORD, was "Lexigotchi Word" / WORD-NFT); Letters gets `name` "Lexigotchi Letters" and `symbol` LEXILETTER | Words, Letters | #73 | `name()` and `symbol()` on each |
| ERC-7572 collection metadata: `contractURI()`, `setContractURI` (owner), `ContractURIUpdated()` | Words, Letters | #73 | `contractURI()` on each reads what the deploy set (or empty) |
| Letters' refresh: `setURI` emits ERC-1155's `URI` event for all 52 ids; `refreshMetadata(ids)` (owner) emits it for the ids named; `LETTER_IDS` = 52 | Letters | #73 | the functions are in the deployed ABI |
| Shop cosmetics as ERC-1155 NFTs: `Cosmetics` (`Lexigotchi Cosmetics` / `LEXICOSMETIC`, `ERC1155Supply`, `ERC2981`, ERC-7572 `contractURI`, multi-minter `isMinter` / `setMinter(account, allowed)`, owner `mintGift` for gift-only drops); `Shop._buy` mints `itemId` 1:1 to `recipient` | Cosmetics, Shop | owner (2026-11-29, 2026-11-30) | `Cosmetics.name()`, `Cosmetics.isMinter(shop)` is true, `Shop.cosmetics()` is the new Cosmetics |
| Decoupled fee sources: `FeeSource.SHOP` (7) and `FeeSource.FORGE` (8), `COUNT = 9`; `Shop` routes through `SHOP` (still 0% jackpot) so `ROYALTY` (Market fees) can later route independently; `FORGE` defaults to 75/10/10/5 | IFeeRouter, FeeRouter, Shop, Deploy, DeployShop, DeployShopTestnet | owner (2026-11-30) | `FeeRouter.splits(7)` is 10000/0/0/0, `FeeRouter.splits(8)` is 7500/1000/1000/500 |
| Bounded rare-letter Forge hook on `Letters`: immutable `forgeCap[26]` (1.5× slots on the 5 Grails from `economy.json`), `forgeMinted[26]`, owner `setForger` (starts `address(0)`), and `forge(holder, burnIndexes[5], mintIndex)` | Letters, ILetters, Deploy | owner (2026-11-30) | `Letters.forger()` is `address(0)`, `Letters.forgeCaps()` sums to `economy.json`'s `totalForgeCap` |
| **New, and not deployed by the day's scripts:** `ItemFees`, a Shop item's one-time $WORD fee (the case's $1 a word), set in dollars and paid at Letters' peg, split through the FeeRouter by a source the owner sets per item, recorded per (item, target, payer) for good; its router and peg are owner-set, so the record outlives a redeploy. Deployed after the day by `DeployItemFees.s.sol` (section 5, step 13) | ItemFees | #90 | `ItemFees.feeRouter()` is the new FeeRouter, `FeeRouter.isCollector(ItemFees)` is true, `ItemFees.quote(<case item id>)` equals `Letters.packPrice()` |
| Several letters rolled in one transaction (a "round"): `commitLooseRolls(uint8[])` is one ordinary roll per letter, each paying the full `rollPrice` (one transfer, routed as ROLL), with its own commit id, its own pity snapshot, and its own reveal, so no odds change; a repeated letter or one with an open roll reverts `RollOpen`, an empty list `NoRolls`. Rounds are finished by the relayer through Multicall3, which needs no contract. The game offers a round only when the registry says `"rollRounds": true` (section 4, step 7) | Rolls | #94 (the owner, 2026-11-30: "make it part of tomorrow's redeploy") | `commitLooseRolls` is in the deployed ABI |
| **Salted dictionary leaves**: a leaf is (word, tier, salt) and both `claim` overloads take `bytes32 salt` after `tier` (selectors `0x1128fa09` and `0x4d4ac725`). Every claim's proof is public calldata, and unsalted, its neighbouring hashes told which dictionary words the root leaves out (a simulation found 162 of a 307-word held set from 60 proofs). The salt is an HMAC of the word under `DICTIONARY_SALT_SECRET` (`lib/onchain/dictionarySalt`); the proof route hands it out with the proof. The voucher check moves to `_checkVoucher` (stack depth; same checks, same order). `Deploy.s.sol` now REQUIRES `DICTIONARY_ROOT`: `economy.json`'s root is unsalted and would refuse every claim | Words, Deploy | #99 (the owner, 2026-12-01: "salted sounds good... can we do for redeploy on Sepolia?") | a claim through the game succeeds (its salt came from the proof route); `Words.dictionaryRoot()` is the root `npm run sets -- reserve` printed |
| **The owner key can't name itself to the pots or the letter roles, and the keeper is capped** (the owner, 2026-12-01: "we should make it so the owner key can't set itself as those things... esp. before today's redeploy"; "contracts only, set once"; "cap it"). `FeeRouter.setPayers` works ONCE, and each payer must be a deployed contract that isn't the owner (`PayersAlreadySet`, `PayerNotAContract`). `Letters.setUpgrader` adds only a contract that isn't the owner and only until `lockUpgraders()`, which `Deploy.s.sol` calls after Rolls and Words; removing always works (`RoleLocked`, `RoleNotAContract`, `upgradersLocked`, `UpgradersLocked`). `Letters.setForger` names a Forge once (a contract, not the owner), then takes only `address(0)` (`forgerNamed`). `MerkleEpochs.openEpoch` asks each stream's `_checkOpen`: `YieldDistributor` opens only TODAY's UTC day, for at most 1% of the pool (`DAILY_CAP_BPS` = 100, `NotToday`, `OverDailyCap`); `Bounty` opens only the week that just ended (`PERIOD_DAYS` = 7, `NotLastWeek`). The keeper already numbers and sizes epochs this way (`tests/owner-key-limits.test.ts`) | FeeRouter, Letters, MerkleEpochs, YieldDistributor, Bounty, Deploy | #95 | `Letters.upgradersLocked()` is true; `Letters.isUpgrader(Rolls)` and `(Words)` are true; `FeeRouter.poolPayer()`, `jackpotPayer()`, `bountyPayer()` are the new YieldDistributor, Jackpot, Bounty; `YieldDistributor.DAILY_CAP_BPS()` is 100; `Bounty.PERIOD_DAYS()` is 7; after the next 00:05 UTC run, the keeper's log shows `yield: openEpoch success` |
| Comments only | Words, YieldDistributor, Bounty, Rolls, Letters, IFeeRouter, Cosmetics (what a case is now: #90) | #67 (#341), #19 (#191), #21, #18 | nothing to check |

The earning weights (1 / 1.25 / 1.75 / 2.5 / 4, decisions.md #67) are applied off chain by the
keeper. They have been live since 2026-11-28 and are not part of the deploy.

Contracts fingerprint: `569cdb32f39bc20c`

## 3. Before the day

| Step | Who | State |
| --- | --- | --- |
| The gate merged (#278); migrations 0021, 0022, and 0023 run in production | Owner | Done (per notes of 2026-11-27: a read-only query saw the six tables) |
| The sets in the Sets tab: a released set, and a spare draft set for the first-day test (placeholders are fine: a draft stays editable) | Owner | Done (per notes of 2026-11-27; not re-checked: it needs the Sets tab) |
| The heads-up tester note (the reset and its upgrades) | Bot | Done (#326, labelled `beta-posted`; checked 2026-11-28) |
| The tester note for the earning weights | Bot | Done (#341, posted 2026-11-28 20:02 UTC) |
| #327 (the claim fee's player docs) updated for decisions.md #67 | PR | Done (42b28f29; Bugbot green 2026-11-28) |
| Decision 1: the new answer seed generated, its head recorded above | Claude | Done (2026-11-28) |
| Decision 1: the seed file backed up offline | Owner | Open |
| Decision 2: old sales filtered out (`sinceDeploy()`) | PR | Done (this PR; takes effect with the registry PR) |
| Decision 3: the pool seed planned (section 4, step 4) | Owner | Planned for the day |
| The dictionary's salt secret (decisions.md #99): `openssl rand -hex 32`, kept offline with the answer seed. In Vercel `DICTIONARY_SALT_SECRET`, Production only (`printf %s "$v" \| npx vercel env add DICTIONARY_SALT_SECRET production`), and the same value in `.env.local` BEFORE section 4, step 1 (the reserve root is built from it). Set once: a different secret needs a new root. Without it on Vercel, the proof route answers "try again" for every word, and nothing can be claimed | Owner | Open |
| The price keeper's own key (decisions.md #78): a new hot key, never the owner's or the keeper's (its cron runs every five minutes); a little Sepolia ETH on it; its key in Vercel `PRICE_KEEPER_PRIVATE_KEY`, Production only. The registry's `roles.priceKeeper` is the owner's address today, so the deploy takes the NEW address as `PRICE_KEEPER` (section 4, step 2) | Owner | Open |
| NFT metadata, the contracts (#73): names, `contractURI`, Letters' refresh | PR | This PR (tested; audit pass in `contracts/AUDIT.md`) |
| NFT metadata, the server (#73), part 1: `/api/letter/{id}`, `/api/collection/{words,letters}`, the square pictures (`/s/<word>/card?square=1`, `/l/{id}/card`), the lasting word traits | PR | The PR after #359; once it is live, all three URIs can be set at deploy (check each answers 200 first) |
| NFT metadata, part 2a: the collection art (#73, part 2): each collection's picture and banner (`public/brand/collection/`, named by `/api/collection/{name}` as `image` and `banner_image`), and a letter's picture on paper (`/l/{id}/card?look=2`) | PR | Done before the deploy, so the first read of each URI gets the final art and nothing needs a refresh on the day |
| The new card faces (decisions.md #81): nine faces, the ribbon in one piece, faces that open as a player spells | PR | Done (#392). No contract change, no migration, no setting. It must be live before section 5, step 10: the console can't give Holidays 2026 without it. What it owes the day: section 4, steps 3 and 7, and section 5, steps 10 to 12 |
| Seven more card faces (decisions.md #86): the Writer's Desk, Bedtime, Winter Hill, the Telephone Wire, the Zen Garden, Synthwave, and the Gondola; a ground that lifts letters; no shadow under a letter that perches | PR | Done (#410). No contract change, no migration, no setting. Right after its deploy, on 2026-11-29, the Sea Floor and Synthwave were listed on the OLD Shop as its items 3 and 4, by hand, on the owner's word of that day (5 test USDC each, no supply limit). What it owes the day: section 4, steps 3 and 7, and section 5, steps 11 and 12 |
| NFT metadata, part 2b (#73, part 3): the live card, `animation_url` in each token's metadata (`/w/{tokenId}` for a word, `/l/{id}` for a letter), and a word's still picture on Stock (light) | PR | Done before the deploy, so the first read of each token gets it and nothing needs a refresh on the day. It adds no setting and no owner step |
| Shop cosmetics as ERC-1155 NFTs (owner, 2026-11-29): thin `Cosmetics.sol` (ERC-1155 + ERC-1155Supply + ERC-2981 royalties to `REVENUE_WALLET` at 2.5% + ERC-7572 `contractURI`, minted by `Shop._buy()` on `itemId` 1:1, plus owner `mintGift` for gift-only faces like Holidays 2026); `wardrobeOf` reads live onchain `balanceOfBatch` across linked wallets (equipping stays offchain); metadata routes `/api/cosmetic/{id}` and `/api/collection/cosmetics` | PR | Done (this PR: `Cosmetics.sol`, `Shop.sol`, deploy scripts, Foundry + Vitest suites, metadata routes) |
| PR #365 dictionary refresh (4,379 words) + re-derive contract config: after PR #365 merges, run `npm run derive:contracts` and update the `Contracts fingerprint` above so `contracts/config/economy.json` carries the 4,379-word `caps` (65,685) and `forgeCaps` (875) before running `Deploy.s.sol` | Owner / Claude | Open (do right after PR #365 merges, before section 4 step 1) |

## 4. On the day

About half an hour. The game shows the old suite until the registry PR deploys.

0. **After PR #365 merges (4,379-word dictionary):** run `npm run derive:contracts` and update the
   `Contracts fingerprint` in section 2 so `contracts/config/economy.json` carries the 4,379-word
   `caps` (65,685) and `forgeCaps` (875) into `Deploy.s.sol` (and so step 1's reserve root hashes
   the new 4,379-word list). Skip only if deploying without PR #365.
0b. **The real sets, before the reserve root** (decisions.md #97, the owner, 2026-12-01: 14 themed
   sets and 2 sponsor reserves). Only with the salted Words of decisions.md #99 in this deploy (its
   PR merged, `DICTIONARY_SALT_SECRET` set: section 3): unsalted, every claim's public proof let
   anyone work out which words the root leaves out (a simulation found 162 of a 307-word held set
   from 60 proofs). Without #99, hold only made-up placeholder sets here. #487 is live (2026-12-01;
   before it, `GET /api/dictionary/sets` sent every held word to every browser, the import replaced
   every draft, and it ignored `kind`).
   Then, in the Sets tab: delete the placeholder drafts you don't want held back (a draft holds its
   words back like any set); import the themed file, then the reserves file (each updates the sets
   it names and keeps the rest); read the summary (counts by kind and by tier) and the warnings.
   The real sets stay drafts on the test build: never revealed or released there. Owner.
1. **The reserve root.** On the registry PR's branch, with `"claimTiers": true` already set in
   `config/deployments.base-sepolia.json` (the old addresses still in place), run
   `npm run sets -- reserve` and take its root as `DICTIONARY_ROOT`. The run stores the root's row
   in the production database. The root is built in the format the registry names, so on main's
   registry it is word-only, and the new Words refuses every claim. With no sets at all, leave
   `DICTIONARY_ROOT` unset: `contracts/config/economy.json`'s root is the tiered full dictionary.
   **Salted leaves (decisions.md #99) change this:** `DICTIONARY_SALT_SECRET` must be in `.env.local`
   first (section 3), the root is ALWAYS this command's (with no sets it holds back nothing), and
   `Deploy.s.sol` refuses to run without `DICTIONARY_ROOT`. economy.json's root is unsalted.
   Owner.
2. **The deploy.** A dry run, then `forge script script/Deploy.s.sol:Deploy --rpc-url
   https://sepolia.base.org --broadcast`, with this environment:
   - the registry's roles (`SIGNER`, `KEEPER`, `TREASURY`), `PRICE_KEEPER` as the price keeper's OWN
     key's address (section 3; not the registry's `roles.priceKeeper`, the owner's), and `WORD_TOKEN`
     as the registry's `wordToken`;
   - `ANSWERCHAIN_HEAD=0x54a1bf02deb0335d874e0bddb3ad709f46d2ab7cf487cb5893227fe5e3f49c2f` (the
     new seed's head: decision 1), `PRESTIGE_MAX_LEVEL=5`, `BOUNTY_CARVE_BPS=1500`, and
     `DICTIONARY_ROOT`;
   - **`WORDS_URI=https://lexigotchi.fun/api/word/`** (found 2026-11-28; it was missing from the
     old list). `Deploy.s.sol` defaults it to empty, and the new Words would have no token
     metadata. The value is the console's own (`lib/admin/contracts.ts`, "Set base token URI").
   - **The NFT metadata URIs (decisions.md #73), each only if its route answers 200 on production
     before the deploy; otherwise leave it empty and set it after (section 5, step 8):**
     `LETTERS_URI=https://lexigotchi.fun/api/letter/{id}`,
     `WORDS_CONTRACT_URI=https://lexigotchi.fun/api/collection/words`, and
     `LETTERS_CONTRACT_URI=https://lexigotchi.fun/api/collection/letters`. A URI that points at a
     route not built yet gets a 404 cached by marketplaces. (`LETTERS_URI` is empty on the live
     Letters, read 2026-11-28.)
   - Leave everything else at `Deploy.s.sol`'s defaults, as rehearsal #4 did.
   - Owner.
3. **The Shop.** Run `DeployShopTestnet` against the new FeeRouter and Letters (the Shop's route
   and peg name the old ones). `DeployShopTestnet` deploys `Cosmetics` alongside `Shop` (setting
   `Shop` as minter, default 2.5% EIP-2981 royalties to `REVENUE_WALLET` unless `ROYALTY_RECEIVER` /
   `ROYALTY_BPS` override, and `COSMETICS_URI=https://lexigotchi.fun/api/cosmetic/{id}` +
   `COSMETICS_CONTRACT_URI=https://lexigotchi.fun/api/collection/cosmetics` once both routes answer 200). Then
   **list all six Shop faces, 5 USDC each, with NO supply limit** (decisions.md #86; the owner,
   2026-11-29: "Then on Tuesday we'll redeploy with all 6 in the shop ($5, unlimited)"; his
   plan of the same day: "Shop ($5 USDC each): Outer space, Sea floor, Night rooftop, Zen
   garden, Synthwave, Gondola"). He has given his word for all six, with these terms.
   - **Each face in three steps:** `addItem` with `priceUsdc` 5000000, `maxSupply` 0 (in
     `Shop.sol` a `maxSupply` of 0 is unlimited), and `active` false (take the id from
     `ItemAdded`); then its `shop_items` row with the new Shop's address in lowercase, kind
     `scene`, and `art` the face's id; then `setActive`. Check `/api/shop` after each step.
   - **The six `art` ids:** `space` (Outer Space), `seafloor` (the Sea Floor), `rooftop` (Night
     Rooftop), `zengarden` (the Zen Garden), `synthwave` (Synthwave), `gondola` (the Gondola).
   - **This ENDS Outer Space's limited edition of 5.** On the old Shop it has been `maxSupply`
     5 since 2026-11-27 ("keep Outer space in the shop as it is (5 only)"). On the new Shop it
     has no limit, like the other five.
   - **Nothing on the old Shop carries over: no purchase, and no listing.** The Sea Floor and
     Synthwave are the OLD Shop's items 3 and 4 since 2026-11-29, listed right after
     decisions.md #86 deployed (the owner, that day: "only add Sea floor and Synthwave for $5
     USDC but don't cap them at 5 each; they should be unlimited"). Those two listings end
     with the old Shop, and both faces are listed again here with the other four. The new
     Shop numbers its items from 1 again, so an item number from the old Shop means nothing
     there.
   - Each purchase on the new Shop also mints the item's Cosmetics token. A face's token picture
     is the house card HEYOO standing on that face (`lib/cosmeticMetadata`), so look at
     `/api/cosmetic/{id}` and its picture for each of the six once it is listed.
   - Until a face is listed nobody has it and no picker shows it. Never make a row with `art`
     `holidays2026`: that face is only ever given, and such an item would show a Buy that
     grants nothing.
   - The placeholder Test item has been switched off since 2026-11-27 (#307): list it only if
     you want it back.
   - Owner.
4. **Seed the Rewards Pool with 1B test $WORD** (decision 3), on the NEW FeeRouter, before
   Wednesday's 00:05 UTC run so its first payout has it. Three owner calls:
   - `WORD.mint(owner, 400000000000000000000000000)` (400M, to top the wallet's ~653M past 1B;
     mint more if the balance has dropped);
   - `WORD.approve(<new FeeRouter>, 1000000000000000000000000000)`;
   - `FeeRouter.seed(0, 1000000000000000000000000000)` (bucket 0 is the Rewards Pool; the
     console's "Seed a reward pool" builds it).
   - Check: `FeeRouter.poolBalance()` reads 1,000,000,000 × 10^18. Owner.
5. **Check on the chain:** `priceKeeper()` on Letters, Rolls, Words, Staking, and Prestige is the
   price keeper's own key's address; `Words.claimSigner()` is the signer; `Words.dictionaryRoot()` is the
   reserve root; `Letters.cap` sums to 68,760; `Words.tierMultiplierBps(0…4)` reads 10000, 20000,
   30000, 50000, and 80000; `AnswerChain.currentCommit()` is
   `0x54a1bf02deb0335d874e0bddb3ad709f46d2ab7cf487cb5893227fe5e3f49c2f`; `FeeRouter.poolBalance()`
   is 1B × 10^18; `Words.name()` is "Lexigotchi Words" and `Letters.name()` "Lexigotchi Letters";
   each `contractURI()` and `Letters.uri(0)` reads what step 2 set; `Letters.forger()` is `address(0)`
   and `Letters.forgeCaps()` matches `economy.json`; `FeeRouter.splits(7)` is 10000/0/0/0 and
   `FeeRouter.splits(8)` is 7500/1000/1000/500; and (once `Cosmetics` is in) `Cosmetics.name()`,
   `Cosmetics.isMinter(<new Shop>)` is true, and `Cosmetics.contractURI()` match step 3; and
   `commitLooseRolls` is in the new Rolls' deployed code (decisions.md #94: `cast code` on Rolls
   contains its selector, `cast sig "commitLooseRolls(uint8[])"`), before the registry PR sets
   `"rollRounds": true`. Anyone can read these.
6. **Vercel `ANSWER_CHAIN_SEED`:** set it to the new file's `seed` (decision 1), after Tuesday's
   00:05 UTC run and before the registry PR merges. On standard input, never printed:
   `jq -j .seed <the new file> | npx vercel env update ANSWER_CHAIN_SEED production --yes` (`-j`: no trailing newline). Then
   check the name is listed with `npx vercel env ls production`. Owner (or Claude, with his word on
   the day).
7. **The registry PR.** Its merge deploys the app onto the new suite and switches on the gate's and
   the ladder's code paths. It carries:
   - `config/deployments.base-sepolia.json`: `roles.priceKeeper` = the price keeper's own address;
     every address, `deployBlock`, the Shop's block (`shop`, `cosmetics` once shipped,
     `usdc`, `adapter`, `deployBlock`), `"wordsGate": true`, `"claimTiers": true`, and
     `"rollRounds": true` (decisions.md #94: the new Rolls has `commitLooseRolls`, so the game
     offers "Roll several letters"; the old Rolls has not, so it stays `false` until this PR);
   - `docs-site/contracts.mdx`: every address in its table (the test holds them to the registry);
   - the copy and notes in section 6;
   - `npm run derive:abis`: no diff expected (none on 2026-11-28);
   - a `## Tester note (heads-up)`: the test build is reset and runs on the new contracts. It
     says that card faces start over too (decisions.md #81, #86): everyone is back on the two
     stock faces, the others open again as they spell (three faces each at 3, 5, and 10 words),
     and a face bought in the old Shop must be bought again. It names no face that a player
     can't get yet: Night Rooftop, the Zen Garden, and the Gondola only if the same PR adds
     them to the docs and takes them out of `NOT_OUT_YET` (section 5, step 11), and never
     Holidays 2026 before it is sent. It also says, in player words, what decisions.md #95 changed:
     the game's own key can no longer name itself to pay out of the jackpot, the Rewards Pool, or
     the bounty, or to act on anyone's letters, and a day's earnings can never pay out more than
     1% of the Rewards Pool. Never "can't take": it still appoints the keeper.
   - PR.
8. **Merge #327** (the claim fee's player docs, with its own tester note), **and #473** (the
   round's player docs and its tester note, decisions.md #94), after the registry PR, so neither
   the docs nor the note describes a round before the game offers one. PR.
   - **And #482**, the Terms of Service and the Privacy Policy (decisions.md #96): after the
     registry PR too, because its Terms describe the owner key's limits of #95, which only the
     new contracts have. Set `TERMS_UPDATED` and `PRIVACY_UPDATED` in `src/lib/legal.ts` to the
     day it merges. PR.
   - **Then the launch mailbox note**, once `/terms` and `/privacy` answer in production. The
     owner chose a note to every mailbox and approved these words on 2026-12-01 ("works"). Send
     them exactly, as a note to everyone ("news") from the console's Broadcast tab: title "Our
     Terms of Service and Privacy Policy"; body "Lexigotchi now has a Terms of Service and a
     Privacy Policy. They say what things cost, how the jackpot works, what we keep about you,
     and what the game’s own key can and can’t do. Playing means you agree to the Terms."; link
     `https://lexigotchi.fun/terms`. A broadcast reaches every active player at once: send it
     once, never to test. Owner, or Claude with his word for the day.
9. **Clear the free-letter ledger** right after the registry PR deploys: `delete from free_claims
   where chain_id = 84532;` in the production database (decided "Clear them", 2026-11-27). Its
   rows are per profile, not per deployment, so without this a tester who took the free pack and
   dailies would have none left. A deletion, so it is the owner's to run, never the app's or an
   agent's. Owner.

The other tables that name the old contracts go quiet by themselves (checked 2026-11-28): the
Market's boards drop orders signed for other contracts (`ours` in `/api/swap/words`, `foreign` in
`lib/market/letterBoard.ts`), earnings count a stored share only while the current contract has
its epoch open with the same root (`lib/rewards/load.ts`), and the Shop's tables are keyed by the
Shop's address. The sales history was the exception, and decision 2 closes it. The mailbox's notes
(`game_notes`, decisions.md #77, part 3) are kept by the network and the Words contract
(`lib/db/gameNotes` `currentBuild`), so the old build's sales, paydays, and wins stop showing the
moment the registry names the new Words: nothing to delete (they are history, never state). A
card face given as a gift (`gift_faces`, decisions.md #77, part 4) is kept by network, not by
build: unlike the Shop's purchases, which the reset clears, a reset doesn't take a gift back (my
reading). Its note goes quiet with the old build; the face stays in the picker. If the owner wants
gifts reset with everything else, it is one deletion, his to run: `delete from gift_faces where
chain_id = 84532;`. Owner, only if he chooses it.

## 5. After

0. **The price keeper's first runs** (decisions.md #78): within five minutes of the registry PR's
   deploy, `/api/cron/repeg` runs on the new suite. Read its log (`npx vercel logs -e production
   --since <ISO> --until <ISO> --json`, lines starting "repeg:"): expect moves toward the live
   price, then "within the drift threshold". "not its priceKeeper" means `PRICE_KEEPER` at deploy
   was another address: `setPriceKeeper(<its address>)` on each contract fixes it. Claude.

1. **The paymaster:** add the new Letters and Words addresses to the CDP paymaster's allowlist.
   Owner.
2. **The Sets tab:** Check the chain. The chain holds the reserve root from its first block. Owner.
3. **The gate, end to end,** with the spare draft set: reveal it, release it (the gate first, then
   the root), claim one word with a verified profile, see a second word refused and another
   profile succeed, and see the set open to everyone after the gate. In the Dictionary, the
   set's box says "You have your one word of the first day. The rest open to everyone in …"
   once that word is held, and another word of the set says "You hold … from this set. In its
   first day each player can claim one word…" when opened (#348 and the PR after it; no network
   has had a first day to see either on). Then the second
   tester note (the first-day rule). Owner, then a PR.
4. **The ladder, end to end:** claim a Common and a Rare word, and see each pay its tier's fee
   (Spell says "Rare word: … to claim"; the console's Treasury tab lists the fees by tier). Owner.
5. **The first keeper run on the new suite** (Wednesday 2026-12-02, 00:05 UTC): read its log with
   `npx vercel logs -e production --since <ISO> --until <ISO> --json`. Expect `resolve` to reveal
   the new chain's first answer (a wrong seed stops it: the keeper checks each link against
   `currentCommit`), and `yield` to open an epoch paid from the 1B seed. Claude.
6. **A collab word's metadata:** a release doesn't emit the refresh. When a card's look changes for
   words somebody holds, refresh them from the console (the Sets tab copies the token ids). Owner,
   as needed.
7. **The collab docs (#347, which took #300's place):** they still owe a line that a collab word pays the Legendary claim fee
   ($2.50). PR.
8. **The NFT metadata URIs not set at deploy** (section 4, step 2): once each route answers 200,
   `Letters.setURI("https://lexigotchi.fun/api/letter/{id}")` (it also tells marketplaces to read
   all 52 letters), `Words.setContractURI(...)`, and `Letters.setContractURI(...)`. The console
   builds all three. Owner.
9. **Look at the NFTs where people see them:** a word and a letter on Base Sepolia's explorer and
   in a wallet (the name, the picture, the traits), each collection's picture and banner on a
   marketplace's collection page (on a computer and on a phone, which shows the banner's middle),
   and whether the explorer now names the Letters collection. **The live card too:** open a word
   and a letter where a marketplace shows an item, and check the card is alive (its corner button
   turns it; its lettering is the game's type, not a fallback). It was proven in a strictly
   sandboxed frame in three browser engines, locally and on production
   (`npx tsx scripts/live-card-check.mts https://lexigotchi.fun <a held word's token id>`: run it
   again against the new suite), but no marketplace says how its own frame is set up, so this is
   checked by looking. If a marketplace shows no banner or
   an old picture, the owner's `setContractURI` with the same address makes it read again (it
   emits `ContractURIUpdated`); for a letter's picture, `Letters.refreshMetadata(ids)`. Neither OpenSea's nor Etherscan's docs say how an explorer shows an ERC-1155's name,
   so this is checked by looking. Claude.
10. **Send Holidays 2026 to every mailbox** (decisions.md #81; the owner's plan, 2026-11-28:
    "Given to everyone for free (airdrop/airmail)... to be sent after Sepolia redeploy on
    Tuesday"). From the console's Broadcast tab, "Mailbox: send to every player": a title, a
    line, and "A card face: Holidays 2026", typed to confirm. **After the registry PR's deploy,
    never before:** a mailbox note is kept by build (the network and the Words contract), so a
    note sent while the registry still names the old Words goes quiet the moment it names the
    new one, and the face would be left with no note to open it from. If the owner chooses to
    reset the gifts (`delete from gift_faces`, section 4), that deletion comes FIRST: run after
    the send, it takes Holidays 2026 back from everyone. It goes once to every profile
    active in the last 30 days. Never send one to test: it reaches every active player at once.
    Until it is sent, nothing a player reads names the face. Owner.
11. **The player docs for what is newly listed or sent.** `docs-site/showcase-and-swap.mdx`
    (Card faces), `docs-site/shop.mdx`, and the FAQ name only the faces a player can get today.
    - **"Nothing from the Shop can be sold, sent, or traded"** (`shop.mdx`, `faq.mdx`, and
      `showcase-and-swap.mdx` twice) is true of the old Shop's database wardrobe, not of
      rehearsal #5's Shop, which mints each purchase as a Cosmetics token to the buyer. Rewrite
      those lines on the day to say what the game then does with a face whose token moves, and
      have the Terms of Service say the same (its Shop section already holds either way).
    Since decisions.md #86 that is the nine faces that open by words, and Outer Space, the Sea
    Floor, and Synthwave in the Shop.
    - **Night Rooftop, the Zen Garden, and the Gondola:** add them to those three pages once
      the new Shop lists them (section 4, step 3). In the SAME PR, take the three out of
      `NOT_OUT_YET` in `tests/faces-not-out-yet.test.ts`. That test fails on any player-facing
      page that names a face nobody can get, and it holds the list to exactly four names, so
      its "are exactly four" case and its header change with the list.
    - **Holidays 2026 stays on `NOT_OUT_YET` until it has been sent** (step 10). It leaves the
      list in the PR that adds it to the docs.
    - **With them, the notes that say what is listed:** the "not listed" and "limited edition
      of 5" lines in `.claude/rules/faces.md` and `.claude/rules/shop.md`, the card faces'
      paragraph of `GAME_DOCUMENTATION.md`, and the header of `src/lib/scenes.ts`. Each says
      today that Outer Space is a limited edition of 5 and that three Shop faces are not
      listed. The player docs never type the edition's size, so they need no change for it.
    - PR.
12. **The faces with a real wallet:** the face picker at 0, 3, 5, and 10 words spelled (the
    count is the wallet's own claims on the new Words; a bought word must not move it; three
    faces open at each count), a purchase of a face in the new Shop, and the gift arriving in a
    mailbox and going onto a word. None of the three has been seen with a real wallet. On a
    real phone, look at two of the faces of decisions.md #86 as well: one whose ground lifts
    the letters (the Zen Garden or the Gondola, once bought) and the Telephone Wire, where the
    letters have no shadow. Claude, with the owner.
13. **The case's $1 fee** (decisions.md #90; the owner, 2026-11-30: a case is bought once for $5
    USDC, then each word it goes on costs a one-time $1 in $WORD, split like a pack). After the
    registry PR's deploy, never before (it points at the NEW FeeRouter and Letters). In this
    order, so nobody can buy a case they can't use:
    1. `forge script script/DeployItemFees.s.sol` with `FEE_ROUTER` and `LETTERS` from the new
       registry, broadcast by the FeeRouter's owner so it registers itself as a collector.
    2. In the new Shop, `addItem` for the case at $5 USDC, switched OFF (take its id from
       `ItemAdded`), and its `shop_items` row (kind "case").
    3. `ItemFees.setFee(<the case's item id>, 1000000, 0, true)` (source 0 is PACK_MINT: the
       pack's 75/10/10/5), and check `quote(<id>)` equals `Letters.packPrice()`.
    4. The registry PR that adds `itemFees` (PRs #435 and #436 merged by then), live.
    5. `setActive(<id>, true)` last: only now can a case be bought.
    6. **Proof:** buy the case with a test wallet, then put a word in it twice over: once from a
       plain wallet (two transactions, since the approval is exactly the fee each time) and once
       batched (ERC-5792). See each word's `FeePaid`, the FeeRouter's buckets move by the pack's
       split, the word show its case, and take it out and put it back for free. Then the Case
       panel at 390 and 768 px.
    Nothing a player reads offers the fee until the registry names ItemFees. Claude, with the
    owner.
14. **A round, end to end** (decisions.md #94): with a test wallet holding three different
    lowercase letters, roll all three from "Roll several letters" (the Collection, or a letter's
    roll sheet). One wallet confirmation (an ERC-5792 wallet: the approval and the round in one
    send), one relayed reveal (the relayer's Multicall3 transaction, with one `RollSucceeded` or
    `RollFailed` per letter), the fees moved by three times the roll split, and each letter's
    result and new odds in the sheet. Then "Roll it again" on a miss, and a round from a plain
    wallet (two transactions: the approval, then the round). Claude, with the owner.

## 6. Copy and notes that change on the day

Each file below says something that stops being true once the new suite is live. The registry PR
changes each one, then this list is emptied as the redeploy's history is written. The test fails
for any file that names the redeploy and isn't here.

- `docs-site/letters.mdx`: "(The testnet game keeps its original supply, 57,294.)" goes.
- `docs-site/sets.mdx`: "On the test build, the first-day limit starts with the next test reset…"
  goes.
- `src/components/admin/tabs/SupplyTab.tsx`: "(mainnet; Sepolia keeps 2.5×)" goes.
- `CLAUDE.md`: the notes that Sepolia's Words predates the claim ladder and that Sepolia's
  Letters keeps 2.5×. Since 2026-11-29 the other two of these notes are in the area rule files
  (`.claude/rules/`, which `CLAUDE.md` indexes):
- `.claude/rules/sets.md`: the first-day gate "Built, merged, and NOT deployed: Base Sepolia's
  Words predates it", "Until the redeploy the voucher route answers `not_gated`", and the docs
  sentence "the redeploy's PR removes".
- `.claude/rules/keeper.md`: "mainnet's AnswerChain; Sepolia's predates it" (`wasRevealed`).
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
