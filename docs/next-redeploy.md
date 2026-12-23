# Redeploy log & post-launch tracker (Base mainnet live 2026-12-22)

> **Status, Tuesday 2026-12-22 (Base mainnet live):** Base mainnet (`base.v1`, chain ID `8453`,
> `config/deployments.json`) launched at 9:00 PM CST (2026-12-23 03:00 UTC) with the full 11-contract
> suite, Shop + Cosmetics + ItemFees (Collector’s case, item 6), and Letterpress deployed and live.
> The historical Base Sepolia rehearsal #5 record below is preserved for reference and contract
> fingerprint / registry-flag verification (`tests/next-redeploy.test.ts`).

> **Historical status, Wednesday 2026-12-02 (Sepolia rehearsal #5):** stages 1 to 4 are done.
> #365, #492, and #489 merged (14:26 to 14:38 UTC). The suite deployed from the old deployer in
> blocks 66,508,217 to 66,508,232 and the Shop in 66,508,678 to 66,508,679, with the V2 head
> `0xfe23…ffae8` and the salted reserve root `0x9aff…2e4a`: 308 words held back, 14 themed sets and
> 2 reserves, imported on Sepolia after the two placeholder sets released in November were deleted.
> The Rewards Pool holds 1B test $WORD, every owned contract belongs to the Ledger, and all 81
> onchain checks of section 4, step 5 pass. The registry PR (#513) went live at 15:35 UTC. Section
> 4, steps 8 and 9 are done (the free-letter ledger cleared, the paymaster's Letters and Words
> swapped), and the **first salted claims passed** (section 5, step 4): a Common and a Rare word on
> the new Words, paying 1× and 3× `claimPrice`, which the price keeper had already moved to
> 1,925,159 test $WORD. **The tester note went out with the PR after those claims**, not with the
> registry PR: the beta workflow posts a merged PR's note the moment its deploy is live. Then #327,
> #473, and #482 merged, each note posted in that order (15:55 to 16:06 UTC). **The Gondola is
> switched off** (`setActive(6, false)` from the Ledger, the owner's word), so the Shop lists five
> faces. The launch counts follow the sets as imported (308 held: 280 themed, 28 reserved; 4,071
> claimable). The case (section 5, step 13): #436 merged, ItemFees deployed from the Ledger
> (`0x91C9…C964`, a FeeRouter collector), the Collector’s case added as item 7 switched off with its
> row, its fee set ($1, PACK_MINT; `quote(7)` equals `packPrice`), and the registry PR names
> `itemFees` (#517, live 17:14 UTC); the owner switched the case on (`setActive(7, true)` from
> the Ledger), and its tester note went out with the PR after the first purchase. Still open:
> section 5, steps 0 to 3 and the rest (Holidays 2026, the gate test).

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
  Telegram workflow. **The owner key changes on the day** (section "The wallets"): it is the old
  deployer until section 4, step 4b, and the owner's Ledger from then on.
- **For an agent walking the owner through it:** go in the order of section 0, one step at a time.
  Before each step, say what it does and which wallet signs it. After it, run its check and show
  the result. Never read a private key, a seed phrase, or the answer seed; the owner runs every
  command that needs one, in his own terminal (`! <command>`).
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

## The wallets (the owner, 2026-12-01)

The owner made one new wallet for each role and funded each with Sepolia ETH on 2026-12-01 (every
balance read on chain that day). The addresses are public. Where each key is kept is in the
owner's notes, never here.

| Role | Address | Sends transactions? | Where the address goes |
| --- | --- | --- | --- |
| **Owner and treasury:** the owner's Ledger (a hardware wallet) | `0x4DDEAFa84a536b8518e2af462Af09c4dB428352e` | Yes, rarely: owner calls | `TREASURY` at deploy; the owner of every contract from section 4, step 4b; the registry's `roles.owner` and `roles.treasury`; Vercel `NEXT_PUBLIC_ADMIN_WALLETS` |
| **Signer** | `0xc9cb11BFD8252d1B8FBdFaB67943d5D95473BCf4` | No: it only signs messages | `SIGNER` at deploy (Letters, Rolls, Staking, Prestige, and Words' `claimSigner`); `FAUCET_SIGNER` for the Shop's script; the registry's `roles.signer`; Vercel `SIGNER_PRIVATE_KEY` |
| **Keeper** | `0xfbA6289cF19CB836fdC42C08017d88859465E4D7` | Yes: the daily keeper run | `KEEPER` at deploy (Jackpot, YieldDistributor, Bounty); the registry's `roles.keeper`; Vercel `KEEPER_PRIVATE_KEY` |
| **Price keeper** (unchanged since 2026-11-28) | `0xF2f49296651756EaB9d6F99c8308125F2a7a1043` | Yes: every five minutes | `PRICE_KEEPER` at deploy; the registry's `roles.priceKeeper`; Vercel `PRICE_KEEPER_PRIVATE_KEY` (already set) |
| **Relayer** | `0x00e145A1D3Fd538266Fdc8bd0162446FE76e1238` | Yes: roll, prestige, and pack reveals | Vercel `RELAYER_PRIVATE_KEY` only: no contract names it |
| **Revenue** | `0xf606145AF72DDb5D2cad146aC0a9c05D32367F1a` | No: it only receives (80% of each Shop sale, in USDC, and the 2.5% cosmetics royalty) | `REVENUE_WALLET` for `DeployShopTestnet` |
| **The old deployer** (the owner key until step 4b) | `0x51E29Ba3Ff9ebdb5e6d32f6AB52F2FD3b21Ae1E3` | Yes: the deploy and the day's owner setup | It sends section 4, steps 2 to 4b, and owns nothing after step 4b |

- **Why the old deployer sends the deploy and the Ledger takes over after** (the owner's choice,
  2026-12-01: "send and transfer ownership"). Every contract makes the wallet that sends the deploy
  its first owner, and `Deploy.s.sol` and `DeployShopTestnet` make owner-only calls in the same
  run. Sent from the old deployer, the deploy and the day's owner setup (the six Shop faces, the
  pool seed) need no confirmation on the device. The Ledger then signs 12 `acceptOwnership` calls.
  It is also the order the contracts README gives for mainnet (deploy, then `transferOwnership` →
  `acceptOwnership` to the hardware wallet), so the day rehearses it. The old deployer held
  0.037 Sepolia ETH and 752.6M test $WORD on 2026-12-01.
- **The old roles:** the registry of rehearsal #4 names the old deployer as owner, treasury,
  keeper, and price keeper, and `0xc600…5490` as signer. Vercel Production holds the old signer's
  and the old keeper's keys until section 4, step 6.
- **After step 4b, every "Owner" call signs with the Ledger:** in `cast`, `--ledger` (the console
  prints it by default since the audit of 2026-12-02; its Deployments tab sets the Ledger account
  path, or a keystore account, for this browser); in the console, "Execute in wallet" with the Ledger
  connected through a browser wallet. The Ledger's Ethereum app must be open, with "Blind signing"
  on in its settings, for any contract call. `cast` uses the Ledger Live path
  (`m/44'/60'/0'/0/0`) by default: first check `cast wallet address --ledger` prints
  `0x4DDE…352e`. If it prints another address, the account is another Ledger Live account `n`:
  pass `--mnemonic-derivation-path "m/44'/60'/<n>'/0/0"` on every `--ledger` command (it works with
  hardware wallets, `cast wallet address --help`).

## The letters (with #365 and Letterpress / Forge hook)

Every letter number in this file is for #365's 4,379-word dictionary, which merges in section 0,
stage 2. **Mainnet's numbers differ:** with DEYSI, MELLO, and PAXOS (decisions.md #136, the held PR in
section 7) the caps sum to 65,730, the Letterpress grail caps to 877, and at most 66,607 letters can
ever exist.

- **Letter caps: 65,685 in all.** Each letter's cap is floor(3 × its slots in the dictionary), and
  4,379 words have 21,895 letter slots. `Letters.cap` holds the 26 caps; no letter is minted past
  its cap (`CapExceeded`).
- **Letterpress (internal Forge hook) caps: up to 875 more, for the five grails only.** #433
  (2026-11-30) gave Letters a separate, fixed pool (`forgeCap`, player-facing name **Letterpress**
  since #500): floor(1.5 × slots) for each grail (v 387, z 160, x 148, j 111, and q 69) and 0 for
  every other letter. A pressed letter counts against `forgeMinted` and `forgeCap`, never against
  the 65,685 (`Letters.forge`).
- **So at most 66,560 letters can ever exist** (65,685 + 875). Until Letterpress is named, the most
  is 65,685: `forger()` is `address(0)` at deploy, and `setForger` names a contract only once
  (decisions.md #95). **On Sepolia it is named:** the Letterpress (`0xC9C2…C295`, block 67,380,380)
  was deployed from the Ledger on 2026-12-04, then made a FeeRouter collector and named with
  `Letters.setForger` from the Ledger (the registry's `letterpress` block). On mainnet, the suite
  deploys with `forger()` at `address(0)`, and the Letterpress follows it the same way.
- **Main's `contracts/config/economy.json` still says 68,760 and 890** (the old 4,584-word
  dictionary) until #365 merges. Never run `Deploy.s.sol` from a checkout without #365: the caps
  and the `forgeCaps` are constructor arguments, and they can't change after the deploy.

## 0. Exact merge and deploy order (every open PR it waits on)

Nothing in the open PRs (`#365`, `#492`, the salted leaves, `#489`, the launch count's docs,
`#327`, `#435`, `#436`, `#473`, the round's player docs, `#482`, the Terms of Service and the
Privacy Policy, and `#512` and `#515`, the Telegram packs and the bot's icons) is dropped as long
as Tuesday runs in this exact sequence:

| Stage | Action | Guardrail |
| --- | --- | --- |
| **1. Wait** | Let Tuesday’s **00:05 UTC** keeper run finish on the old Sepolia suite. | Do **not** merge `#365` before this run, or claims on the old Words contract break with `dictionary_mismatch`. |
| **2. Merge `#365`** | Merge **#365** (4,379-word dictionary, fixed top tiers, Answer Pool V2). **First check that it is still up to date with main:** `gh pr view 365 --json mergeStateStatus` must say `CLEAN`. Its conflicts were resolved on 2026-12-01 and 2026-12-02 (four times: its decisions are now #104–#107, after main's #100–#103). If main has moved since and it conflicts again, merge main into its branch (never a force-push) and resolve: in this file, keep main's text (it already carries #365's lines); in `docs/decisions.md`, renumber #365's four decisions to follow main's last number, and their citations on #365's own lines with them; then `npm run derive:contracts`, and set the fingerprint the test prints. Section 4, step 0. | Confirm `contracts/config/economy.json` carries **both** the 4,379-word `caps` (65,685) and `forgeCaps` (875), and that `tests/next-redeploy.test.ts` passes. The section "The letters" explains both numbers. |
| **2b. Merge `#492`, then `#489`** | **#492, salted dictionary leaves (decisions.md #108): decided 2026-12-01, yes** (the owner: "salted sounds good... can we do for redeploy on Sepolia?"; and, in the redeploy session, "I'm good with salted leaves as long as it doesn't affect anything negatively in terms of player experience"). A player notices nothing: the salt comes in the proof route's same answer, the claim is still one transaction, and its token id, fee, and who may claim are unchanged (about 500 more gas). Its only new failure is operational: a missing or wrong `DICTIONARY_SALT_SECRET` makes every claim say "Couldn't check that word just now", mended by the right secret or a new root, never a redeploy. No claim has gone through the game with salted leaves yet: section 5, step 4's first claim is its real test, before testers are told. Merge it right after #365, resolving the overlap its session found on 2026-12-01 (`src/lib/onchain/dictionaryTree.ts`'s header keeps #492's salted-format paragraph with #365's "4,379 leaves"; `docs/decisions.md` keeps main's decisions through #103, then #365's #104–#107, then #492's #108 (if another decision lands first, #365 and then #492 take the next free numbers); set the fingerprint `tests/next-redeploy.test.ts` prints), and set `DICTIONARY_SALT_SECRET` in Vercel Production and `.env.local` before the reserve root (its own section 3 row). **Then #489** (the docs and landing say 4,072 claimable of 4,379, decisions.md #97): its base is #365's branch, so point it at main once #365 merges (`gh pr edit 489 --base main`) if GitHub hasn't. | With #492 in, `Deploy.s.sol` refuses to run without `DICTIONARY_ROOT`, and only the salted reserve root works (section 4, steps 1 and 2). |
| **3. New v2 seed** | Generate a fresh **v2 (4,379-day)** answer chain seed (`npm run answerchain:generate -- --new-seed --out contracts/answer-chain.sepolia-v2-seed.secret.json`) and back it up offline. | Do **not** reuse the old v1 (4,584-day) head `0x54a1bf…` once `#365` is merged. Confirm output prints `answerPool: "v2"` and `4,379 days`. |
| **4. Core deploy** | Run section 4, steps 1 to 5, in order: reserve root -> `Deploy.s.sol` (sent from the old deployer, with the new roles and the new v2 `ANSWERCHAIN_HEAD`) -> `DeployShopTestnet.s.sol` (the old deployer; list all 6 Shop faces at $5 unlimited) -> seed the 1B Rewards Pool (the old deployer) -> **4b: give ownership of all 14 owned contracts to the Ledger** -> verify the chain. | `Letters.cap` sums to 65,685; `Letters.forgeCaps()` sums to 875; `Letters.forger()` is `address(0)`; `FeeRouter.splits(7)` is 10000/0/0/0 and `splits(8)` is 7500/1000/1000/500; every owned contract's `owner()` is the Ledger, `0x4DDE…352e`, and no `pendingOwner()` is left. |
| **5. Registry PR + `#327` + `#473` + `#482`** | **First, section 4, step 6, in Vercel:** the v2 `ANSWER_CHAIN_SEED` and `ANSWER_CHAIN_DAYS=4379`; the new signer's, keeper's, and relayer's keys; and the Ledger in `NEXT_PUBLIC_ADMIN_WALLETS`. **Then, with no other merge in between,** merge the **registry PR** (`"answerPool": "v2"`, `"wordsGate": true`, `"claimTiers": true`, `"rollRounds": true`, all new addresses + `cosmetics`, and the five new `roles` from "The wallets") and undraft/merge **#327** (claim fee player docs), **#473** (the round's player docs and tester note, decisions.md #94), and **#482** (the legal pages, decisions.md #96: their Terms describe the owner key's limits of #95; set `TERMS_UPDATED` and `PRIVACY_UPDATED` in `src/lib/legal.ts` to the day it merges). | A Vercel change goes live with the next build. If anything else merges after step 6 and before the registry PR, the live game runs the new signer against the old contracts, and every reveal fails. Right after deploy: run `delete from free_claims where chain_id = 84532;`, swap the old Letters and Words for the new ones in the CDP paymaster's allowlist (section 5, step 1), then send Holidays 2026 via Broadcast (section 5, step 10). |
| **6. Slab case rollout (`#435` -> `#436`)** | **#435** (`ItemFees.sol`) is merged (2026-11-30, on the owner's word: `ebb7b27`; the contract is in the repository, not deployed). After the registry PR is live, merge **#436** (case fee app). Then run section 5, step 13: `DeployItemFees.s.sol` against the **new** `FeeRouter` and `Letters` -> `Shop.addItem` switched OFF -> `ItemFees.setFee(<id>, 1000000, 0, true)` -> registry PR adding `itemFees` -> `Shop.setActive(<id>, true)` last. | Never run `DeployItemFees.s.sol` before the core deploy (it points at the new `FeeRouter` and `Letters`), and never flip `setActive` on before `itemFees` is live in the registry. |
| **7. Telegram: `#512`, then `#515`** | Done 2026-12-02, once the redeploy session lifted the hold on main: **#512** (the packs' record) squash-merged at 16:10 UTC, then **#515** (the bot's messages wear the game's icons, decisions.md #109) was brought up to main by a merge, never a force-push, and squash-merged. Neither changes a contract, a registry flag, a setting, or the database. #515's tester note (qol) posts when its deploy is live. | Nothing was uploaded on the day: the icons were already in the live pack, and their ids in `config/telegram-emoji.json`. |

## 1. Decisions (three decided 2026-11-28, one 2026-12-01)

The owner's answers, 2026-11-28: "yes, new answer seed", "don't keep old sales", and "yes, seed
the rewards pool (1B)".

1. **A new answer seed, so the jackpot answers don't repeat.** Why: the keeper reveals
   `links[revealedDay]`, and `revealedDay` is counted on the contract
   (`lib/keeper/answerSchedule.ts`). A new AnswerChain starts at 0, so a head from the old seed
   would make the new suite reveal the old suite's answers again, in the same order. The old
   AnswerChain had revealed 3 by 2026-11-28 (`revealedDay()`, read on chain), and it will have
   revealed 6 by Tuesday's run. Those words are public.
   - **The seed generated earlier on 2026-11-28 is SUPERSEDED: never use it.** It shuffles answer
     pool v1 (4,584 days), which still holds words #365's dictionary cleanup removed. Its head,
     `0x54a1bf02…c2f`, is NOT the deploy's head.
   - **To do, before the deploy:** a new V2 schedule, from a checkout that HAS #365 (an older
     checkout makes another v1 seed):
     `npm run answerchain:generate -- --new-seed --out contracts/answer-chain.sepolia-v2-seed.secret.json`
     (a new file name: never `--force` over the live Sepolia seed file). It must print
     `answerPool: "v2"` and 4,379 days; if it prints 4,584, stop. The file records `"pool": "v2"`
     and `"scheme": "seeded-v2"`. Owner, in the owner's checkout. Back the file up offline: it is
     the only copy of the schedule. Record its head (public) here; it is the deploy's
     `ANSWERCHAIN_HEAD` (section 4, step 2).
   - **Vercel `ANSWER_CHAIN_SEED`** takes the new file's `seed` field, and **`ANSWER_CHAIN_DAYS`
     becomes 4379**. Set both after Tuesday's 00:05 UTC run, which still reveals on the old suite
     with the old seed (v1, 4584), and right before the registry PR merges (a setting takes effect
     at the next build). Pass the seed on standard input so it is never printed. Section 4, step 6.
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
   ($0.50 = 2.11M $WORD), close to the launch plan's $240 pool seed (`params.seed.pool`). The old
   deployer seeds it, before ownership moves (section 4, step 4): it held 752.6M test $WORD on
   2026-12-01 (read on chain), so it mints the rest first. Sepolia's test $WORD has a
   permissionless `mint`, and a 1B mint to the owner simulated cleanly. Section 4, step 4.
4. **Words' raisers and Rolls' Staking: contracts only, and a lock the owner calls later.**
   (Decided 2026-12-01: "Add a lock, use it later".) `Words.setRolls`, `Words.setPrestige`, and
   `Rolls.setStaking` had still taken any nonzero address at any time, the owner key's own
   included: decisions.md #95 locked only FeeRouter's payers and Letters' roles. Whoever is
   `Words.rolls` can raise any word's letters to UPPERCASE with no fee and no roll (`applyUpgrade`;
   Words stays a Letters upgrader after the lock), and whoever is `Words.prestige` can add stages
   past `Prestige.maxLevel` (`bumpPrestige` has no cap, and the keeper weights 1.10 to the level),
   so either could steer a day's 1% and a week's bounty. Found by Bugbot on #482. Now each takes
   only an address with code that isn't the owner key (a contract, or a wallet with an EIP-7702
   delegation; Rolls' Staking may also be unset), until the
   owner's one-way `Words.lockRaisers()` / `Rolls.lockStaking()`. **The deploy does not lock**, so
   Prestige can still be replaced on this rehearsal (`DeployPrestigeLadder.s.sol` does that). The
   locks are a mainnet step (section 7). A contract the owner deploys could still be named before
   the lock, so /terms calls it a lock, never a limit until then.

## 2. What the contracts ship

These are the changes since rehearsal #4 (block 63,309,448; registry PR #182). Three contracts
were deployed on their own since then, and are redeployed now only because the suite is: SaleFees
(#185), Prestige (#191), and the Shop (#204, by its own script).

| Change | Contract | Decision, PR | Check on the chain after the deploy |
| --- | --- | --- | --- |
| The first-day gate: `gatedUntil`, `setGate`, `claimSigner`, the claim with a voucher | Words | #51, #278 | `claimSigner()` is the registry's signer |
| The metadata refresh (ERC-4906): `refreshMetadata`, `refreshAllMetadata` | Words | #53, #297 | the functions are in the deployed ABI |
| The claim fee by rarity: (word, tier) leaves, `tierMultiplierBps`, `ClaimFeePaid` | Words | #60, #326 | `tierMultiplierBps(0…4)` reads 10000, 20000, 30000, 50000, 80000; `claimFee(4)` is 8 × `claimPrice` |
| Letter caps at 3.0× (constructor arguments from `economy.json`) | Letters | #21, #198 | the 26 caps sum to 65,685 (4,379 words, #365; section "The letters") |
| The 4,379-word dictionary and its tiers (50 Mythic, 200 Legendary): the leaves of the salted root `npm run sets -- reserve` builds from it (decisions.md #108; `economy.json`'s root is the unsalted reference, never deployed) | Words | #365 | `dictionaryRoot()` is the reserve root built from it (section 4, step 1) |
| **Mainnet only:** the 4,382-word dictionary with DEYSI, MELLO, and PAXOS (`economy.json`: `wordCount` 4382, `caps` 65,730, `forgeCaps` 877; PAXOS Rare, DEYSI and MELLO Common, MODAL one tier down, SCARF one tier up) and answer pool V3 (`"answerPool": "v3"`). Held PR, merged in the mainnet deploy's window; Sepolia gets none of it (section 7) | Letters, Words, AnswerChain | #136, held PR | `Letters.cap` sums to 65,730; the reserve root is built from a checkout with it; the seed file says `"pool": "v3"` and 4,382 days |
| No answer revealed twice (`wasRevealed`, `AlreadyRevealed`) | AnswerChain | #20, #197 | `wasRevealed` is in the deployed ABI |
| Collection names: Words is "Lexigotchi Words" (LEXIWORD, was "Lexigotchi Word" / WORD-NFT); Letters gets `name` "Lexigotchi Letters" and `symbol` LEXILETTER | Words, Letters | #73 | `name()` and `symbol()` on each |
| ERC-7572 collection metadata: `contractURI()`, `setContractURI` (owner), `ContractURIUpdated()` | Words, Letters | #73 | `contractURI()` on each reads what the deploy set (or empty) |
| Letters' refresh: `setURI` emits ERC-1155's `URI` event for all 52 ids; `refreshMetadata(ids)` (owner) emits it for the ids named; `LETTER_IDS` = 52 | Letters | #73 | the functions are in the deployed ABI |
| Shop cosmetics as ERC-1155 NFTs: `Cosmetics` (`Lexigotchi Cosmetics` / `LEXICOSMETIC`, `ERC1155Supply`, `ERC2981`, ERC-7572 `contractURI`, multi-minter `isMinter` / `setMinter(account, allowed)`, owner `mintGift` for gift-only drops); `Shop._buy` mints `itemId` 1:1 to `recipient` | Cosmetics, Shop | owner (2026-11-29, 2026-11-30) | `Cosmetics.name()`, `Cosmetics.isMinter(shop)` is true, `Shop.cosmetics()` is the new Cosmetics |
| Decoupled fee sources: `FeeSource.SHOP` (7) and `FeeSource.FORGE` (8), `COUNT = 9`; `Shop` routes through `SHOP` (still 0% jackpot) so `ROYALTY` (Market fees) can later route independently; `FORGE` defaults to 75/10/10/5 | IFeeRouter, FeeRouter, Shop, Deploy, DeployShop, DeployShopTestnet | owner (2026-11-30) | `FeeRouter.splits(7)` is 10000/0/0/0, `FeeRouter.splits(8)` is 7500/1000/1000/500 |
| Bounded rare-letter Forge hook on `Letters` (player-facing: **Letterpress**, #500): immutable `forgeCap[26]` (1.5× slots on the 5 Grails from `economy.json`), `forgeMinted[26]`, owner `setForger` (starts `address(0)`), and `forge(holder, burnIndexes[5], mintIndex)` | Letters, ILetters, Deploy | owner (2026-11-30), #433 | `Letters.forger()` is `address(0)`, `Letters.forgeCaps()` sums to 875, `economy.json`'s `totalForgeCap` with #365 (v 387, z 160, x 148, j 111, q 69; every other letter 0) |
| **New, and not deployed by the day's scripts:** `ItemFees`, a Shop item's one-time $WORD fee (the case's $1 a word), set in dollars and paid at Letters' peg, split through the FeeRouter by a source the owner sets per item, recorded per (item, target, payer) for good; its router and peg are owner-set, so the record outlives a redeploy. Deployed after the day by `DeployItemFees.s.sol` (section 5, step 13) | ItemFees | #90 | `ItemFees.feeRouter()` is the new FeeRouter, `FeeRouter.isCollector(ItemFees)` is true, `ItemFees.quote(<case item id>)` equals `Letters.packPrice()` |
| **New, and not deployed by the day's scripts:** `Letterpress`, the weekend press (decisions.md #121, PR #569). A commit takes a signer voucher per profile (at most `maxPerProfile`, 2, presses a window, shared across linked wallets), a fee of 2× `Letters.packPrice()` (`priceMultipleBps` 20000) routed as `FeeSource.FORGE` (8), and 5 lowercase letters into escrow; one open commit a wallet (`pendingCommitOf`, `PendingCommitExists`). The server's signed reveal burns the 5 and mints one grail through `Letters.forge`, drawn by what is left of each grail's `forgeCap`; after 1 hour `recoverUnrevealed` returns the letters, not the fee. The window recurs from Saturday 00:00 UTC for 48 hours (`WEEKEND_EPOCH`, `setSchedule`), the owner can add one with `setOverrideWindow`, and `pause` stops new commits (reveals still land). Deployed beside the suite by `DeployLetterpress.s.sol` from the Ledger (`LETTERPRESS_OWNER` the Ledger, `WIRE=false`), then from the Ledger `FeeRouter.setCollector(<letterpress>, true)` and `Letters.setForger(<letterpress>)`, which names a forger once only | Letterpress | #121, #569 | `Letterpress.owner()` is the Ledger, `Letterpress.signer()` is the registry's signer, `Letters.forger()` is the Letterpress, `FeeRouter.isCollector(<letterpress>)` is true, `Letterpress.remainingPool()` is 875 less the letters pressed |
| Several letters rolled in one transaction (a "round"): `commitLooseRolls(uint8[])` is one ordinary roll per letter, each paying the full `rollPrice` (one transfer, routed as ROLL), with its own commit id, its own pity snapshot, and its own reveal, so no odds change; a repeated letter or one with an open roll reverts `RollOpen`, an empty list `NoRolls`. Rounds are finished by the relayer through Multicall3, which needs no contract. The game offers a round only when the registry says `"rollRounds": true` (section 4, step 7) | Rolls | #94 (the owner, 2026-11-30: "make it part of tomorrow's redeploy") | `commitLooseRolls` is in the deployed ABI |
| Several letters inside one Word rolled in one transaction: `commitWordRolls(uint256 tokenId, uint8[] positions, uint256 maxPrice)` (the `maxPrice` came with decisions.md #118) is one ordinary `commitWordRoll` per position (including caretaker support on staked words), one ERC-20 transfer of `rollPrice * n`, consecutive commit ids, individual pity snapshots, and independent reveals (`AlreadyRaised` on uppercase slots, `RollOpen` on repeated positions or two slots holding the same letter). Gated by `"wordRollRounds": true` in the registry; before then the app batches `commitWordRoll` calls through `sendCallsAttributed` | Rolls | #94 (the owner, 2026-12-02: "Both: batch commitWordRoll now on Sepolia AND add native commitWordRolls to Rolls.sol for mainnet") | `commitWordRolls` is in the deployed ABI; set `"wordRollRounds": true` in the mainnet registry |
| **Salted dictionary leaves**: a leaf is (word, tier, salt) and both `claim` overloads take `bytes32 salt` after `tier` (selectors `0x1128fa09` and `0x4d4ac725`). Every claim's proof is public calldata, and unsalted, its neighbouring hashes told which dictionary words the root leaves out (a simulation found 162 of a 307-word held set from 60 proofs). The salt is an HMAC of the word under `DICTIONARY_SALT_SECRET` (`lib/onchain/dictionarySalt`); the proof route hands it out with the proof. The voucher check moves to `_checkVoucher` (stack depth; same checks, same order). `Deploy.s.sol` now REQUIRES `DICTIONARY_ROOT`: `economy.json`'s root is unsalted and would refuse every claim | Words, Deploy | #108 (the owner, 2026-12-01: "salted sounds good... can we do for redeploy on Sepolia?") | a claim through the game succeeds (its salt came from the proof route); `Words.dictionaryRoot()` is the root `npm run sets -- reserve` printed |
| **The owner key can't name itself to the pots or the letter roles, and the keeper is capped** (the owner, 2026-12-01: "we should make it so the owner key can't set itself as those things... esp. before today's redeploy"; "contracts only, set once"; "cap it"). `FeeRouter.setPayers` works ONCE, and each payer must be a deployed contract that isn't the owner (`PayersAlreadySet`, `PayerNotAContract`). `Letters.setUpgrader` adds only a contract that isn't the owner and only until `lockUpgraders()`, which `Deploy.s.sol` calls after Rolls and Words; removing always works (`RoleLocked`, `RoleNotAContract`, `upgradersLocked`, `UpgradersLocked`). `Letters.setForger` names a Forge once (a contract, not the owner), then takes only `address(0)` (`forgerNamed`). `MerkleEpochs.openEpoch` asks each stream's `_checkOpen`: `YieldDistributor` opens only TODAY's UTC day, for at most 1% of the pool (`DAILY_CAP_BPS` = 100, `NotToday`, `OverDailyCap`); `Bounty` opens only the week that just ended (`PERIOD_DAYS` = 7, `NotLastWeek`). The keeper already numbers and sizes epochs this way (`tests/owner-key-limits.test.ts`) | FeeRouter, Letters, MerkleEpochs, YieldDistributor, Bounty, Deploy | #95 | `Letters.upgradersLocked()` is true; `Letters.isUpgrader(Rolls)` and `(Words)` are true; `FeeRouter.poolPayer()`, `jackpotPayer()`, `bountyPayer()` are the new YieldDistributor, Jackpot, Bounty; `YieldDistributor.DAILY_CAP_BPS()` is 100; `Bounty.PERIOD_DAYS()` is 7; after the next 00:05 UTC run, the keeper's log shows `yield: openEpoch success` |
| **Words' raisers and Rolls' Staking take contracts only, and lock when the owner says** (the owner, 2026-12-01: "Add a lock, use it later"; found by Bugbot on #482). `Words.setRolls` / `setPrestige` and `Rolls.setStaking` take only an address with code that isn't the owner (`RoleNotAContract`; `setStaking` may also unset), and revert `RoleLocked` after the owner's one-way `Words.lockRaisers()` (both must be set; `raisersLocked`, `RaisersLocked`) or `Rolls.lockStaking()` (`stakingLocked`, `StakingLocked`). `Deploy.s.sol` names each once and locks NEITHER (`tests/owner-key-limits.test.ts`); the console has both locks (Wiring) | Words, Rolls, Deploy | #95 (section 1, decision 4) | `Words.rolls()` is the new Rolls, `Words.prestige()` the new Prestige, `Rolls.staking()` the new Staking; `Words.raisersLocked()` and `Rolls.stakingLocked()` are false |
| **Mainnet, not Sepolia: three guards** (decisions.md #118; the owner, 2026-12-02, on the thirteenth audit pass's three findings). (1) A daily band on the price keeper: `RepegKeeper` keeps `repegDay(priceId)` (`ref`, `since`) and refuses a keeper move more than `REPEG_DAY_CAP_BPS` (25%) from `ref` within a day (`RepegPastDayCap`); an owner price setter clears the window. It takes slot 3, so Rolls' later slots move up one (a fresh deploy never meets it). (2) A most-you'll-pay on every $WORD payment: `commitPack(maxPrice)`, `commitDaily(…, maxPrice)`, both `claim` overloads end in `maxFee`, `commitLooseRoll(s)` / `commitWordRoll(s)` end in `maxPrice` (one letter's price), `feed` / `feedMany` / `feedWithSnack` end in `maxPrice`, `commitPrestige(tokenId, maxFee)` (stage fee plus snack); each reverts `PriceAboveMax(price, maxPrice)`. The ETH paths are unchanged. (3) A word roll stores the word's `claimedAt` and its reveal raises nothing after a dissolve and a new claim. The app sends these calls only where the registry says `"feeCaps": true`, and the keeper reads the band only where it says `"repegDayCaps": true` (section 7) | RepegKeeper, Letters, Words, Rolls, Staking, Prestige, FeeCollector | #118 | `npm run registry:check -- --network base` passes with both flags true; `Rolls.repegDay(stringToHex("rollPrice", 32))` reads (0, 0) before the first keeper move |
| **Mainnet, not Sepolia: the Shop's fifteenth audit pass** (decisions.md #139). A purchase reverts `NotEnoughGas` with under `MIN_SWAP_GAS` (1,500,000) left when its swap starts, so a wallet's estimate can't defer the swap. A sweep swaps at most once every `SWEEP_INTERVAL` (1 hour; `lastSweepAt` replaces `lastSweepBlock`), at most `MAX_SWEEP_USDC` ($100, was $1,000), and never under `MIN_SWAP_USDC` (1,000 units). `DeployShop.s.sol` refuses a `LETTERS` with no pack price | Shop, DeployShop | #139 | `MIN_SWAP_GAS()` reads 1500000 and `SWEEP_INTERVAL()` 3600; a first purchase from a plain wallet leaves `pendingUsdc()` at 0 |
| Comments only | Words, YieldDistributor, Bounty, Rolls, Letters, IFeeRouter, Cosmetics (what a case is now: #90); RepegKeeper, Rolls, Letters (the fourteenth audit pass: the band's real bound, a bad leg reverts the whole `repegPrices`, a plain transfer keeps a word roll's claim) | #67 (#341), #19 (#191), #21, #18, #118 | nothing to check |

The earning weights (1 / 1.25 / 1.75 / 2.5 / 4, decisions.md #67) are applied off chain by the
keeper. They have been live since 2026-11-28 and are not part of the deploy.

Contracts fingerprint: `3a4f88cc8fdb7c79`

## 3. Before the day

| Step | Who | State |
| --- | --- | --- |
| The gate merged (#278); migrations 0021, 0022, and 0023 run in production | Owner | Done (per notes of 2026-11-27: a read-only query saw the six tables) |
| The sets in the Sets tab: a released set, and a spare draft set for the first-day test (placeholders are fine: a draft stays editable) | Owner | Done (per notes of 2026-11-27; not re-checked: it needs the Sets tab) |
| The heads-up tester note (the reset and its upgrades) | Bot | Done (#326, labelled `beta-posted`; checked 2026-11-28) |
| The tester note for the earning weights | Bot | Done (#341, posted 2026-11-28 20:02 UTC) |
| #327 (the claim fee's player docs) updated for decisions.md #67 | PR | Done (42b28f29; Bugbot green 2026-11-28) |
| Decision 1: the new answer seed generated, its head recorded above | Claude | Superseded 2026-11-28 (a v1 seed; #365) |
| Decision 1: a new V2 seed generated (`--new-seed`, 4,379 days), its head recorded above | Owner | Open (after #365 merges) |
| Decision 1: the V2 seed file backed up offline | Owner | Open |
| #365's four decisions: the dictionary cleanup (#104), fixed top tiers (#105), the tier freeze built (#106), and answer pool V2 (#107) | PR | #365, merged in the day's window (section 4, step 0) |
| The new role wallets (section "The wallets"): made, and each funded with Sepolia ETH | Owner | Done 2026-12-01 (read on chain that day: Ledger 0.02, signer 0.05, keeper 0.025, relayer 0.05, revenue 0.015 ETH) |
| The CDP paymaster (Base Sepolia): the first rehearsal's 8 dead entries deleted (rolls, staking, prestige, jackpot, yieldDistributor, bounty, feeRouter, answerChain) | Owner | Done 2026-12-01 |
| The Ledger ready for `cast`: the Ethereum app open, "Blind signing" on, and `cast wallet address --ledger` prints `0x4DDE…352e` (section "The wallets") | Owner | Open (before section 4, step 4b) |
| Decision 2: old sales filtered out (`sinceDeploy()`) | PR | Done (this PR; takes effect with the registry PR) |
| Decision 3: the pool seed planned (section 4, step 4) | Owner | Planned for the day |
| The dictionary's salt secret (decisions.md #108): `openssl rand -hex 32`, kept offline with the answer seed. In Vercel `DICTIONARY_SALT_SECRET`, Production only (`printf %s "$v" \| npx vercel env add DICTIONARY_SALT_SECRET production`), and the same value in `.env.local` BEFORE section 4, step 1 (the reserve root is built from it). Set once: a different secret needs a new root. Without it on Vercel, the proof route answers "try again" for every word, and nothing can be claimed | Owner | Vercel: Done (Production only, as a Secret, 2026-12-01 about 18:50 UTC; the redeploy session read the name only). It takes effect with the NEXT build, which #492's own merge makes. `.env.local`: Done (2026-12-01, one line of 64 hex characters, checked without printing it). That the two values match is proven only by the first claim after the deploy (section 5, step 4) |
| The price keeper's own key (decisions.md #78): a new hot key, never the owner's or the keeper's (its cron runs every five minutes); a little Sepolia ETH on it; its key in Vercel `PRICE_KEEPER_PRIVATE_KEY`, Production only. The registry's `roles.priceKeeper` is the owner's address today, so the deploy takes the NEW address as `PRICE_KEEPER` (section 4, step 2) | Owner | Done: `0xF2f4…1043`, its key in Vercel since 2026-11-28, named on the old contracts by `setPriceKeeper` on 2026-11-29 |
| NFT metadata, the contracts (#73): names, `contractURI`, Letters' refresh | PR | This PR (tested; audit pass in `contracts/AUDIT.md`) |
| NFT metadata, the server (#73), part 1: `/api/letter/{id}`, `/api/collection/{words,letters}`, the square pictures (`/s/<word>/card?square=1`, `/l/{id}/card`), the lasting word traits | PR | The PR after #359; once it is live, all three URIs can be set at deploy (check each answers 200 first) |
| NFT metadata, part 2a: the collection art (#73, part 2): each collection's picture and banner (`public/brand/collection/`, named by `/api/collection/{name}` as `image` and `banner_image`), and a letter's picture on paper (`/l/{id}/card?look=2`) | PR | Done before the deploy, so the first read of each URI gets the final art and nothing needs a refresh on the day |
| The new card faces (decisions.md #81): nine faces, the ribbon in one piece, faces that open as a player spells | PR | Done (#392). No contract change, no migration, no setting. It must be live before section 5, step 10: the console can't give Holidays 2026 without it. What it owes the day: section 4, steps 3 and 7, and section 5, steps 10 to 12 |
| Seven more card faces (decisions.md #86): the Writer's Desk, Bedtime, Winter Hill, the Telephone Wire, the Zen Garden, Synthwave, and the Gondola; a ground that lifts letters; no shadow under a letter that perches | PR | Done (#410). No contract change, no migration, no setting. Right after its deploy, on 2026-11-29, the Sea Floor and Synthwave were listed on the OLD Shop as its items 3 and 4, by hand, on the owner's word of that day (5 test USDC each, no supply limit). What it owes the day: section 4, steps 3 and 7, and section 5, steps 11 and 12 |
| NFT metadata, part 2b (#73, part 3): the live card, `animation_url` in each token's metadata (`/w/{tokenId}` for a word, `/l/{id}` for a letter), and a word's still picture on Stock (light) | PR | Done before the deploy, so the first read of each token gets it and nothing needs a refresh on the day. It adds no setting and no owner step |
| Shop cosmetics as ERC-1155 NFTs (owner, 2026-11-29): thin `Cosmetics.sol` (ERC-1155 + ERC-1155Supply + ERC-2981 royalties to `REVENUE_WALLET` at 2.5% + ERC-7572 `contractURI`, minted by `Shop._buy()` on `itemId` 1:1, plus owner `mintGift` for gift-only faces like Holidays 2026); `wardrobeOf` reads live onchain `balanceOfBatch` across linked wallets (equipping stays offchain); metadata routes `/api/cosmetic/{id}` and `/api/collection/cosmetics` | PR | Done (this PR: `Cosmetics.sol`, `Shop.sol`, deploy scripts, Foundry + Vitest suites, metadata routes) |
| PR #365 dictionary refresh (4,379 words) + re-derived contract config (`caps` 65,685, `forgeCaps` 875, `Contracts fingerprint` updated) | PR | Up to date with main since 2026-12-01 (its 6 conflicts resolved, its decisions renumbered #104–#107, the files it left at 4,584 fixed). Open: merge it in the day's window (section 4, step 0) |

## 4. On the day

About half an hour. The game shows the old suite until the registry PR deploys.

0. **Merge #365 (the 4,379-word dictionary) in this window: after the 00:05 UTC keeper run, before
   step 1.** Merged earlier, it would make the live Words refuse every claim (its root is the old
   dictionary's: `dictionary_mismatch`) and weigh the old suite's last yield by the new tiers. Its
   merge deploys the app on the old addresses until the
   registry PR; the keeper does not run in between. Steps 1 and 2 run from a checkout that has it.
   PR.
   - **Done 2026-12-01: #365 is up to date with main.** Redo this only if main moves again before
     #365 merges (`gh pr view 365 --json mergeable`). On 2026-12-01 it was 47 commits behind, and a test
     merge stopped on 6 files: `CLAUDE.md`, `config/deployments.base-sepolia.json`,
     `config/deployments.json`, `docs/decisions.md`, this file, and `src/lib/onchain/addresses.ts`.
     Merge main into its branch (a merge commit, never a force-push), and resolve each file. In this
     file, keep main's text: it already carries #365's lines (then read #365's side once more for
     anything new since 2026-12-01). In `CLAUDE.md`, much of the text #365 changed now lives in
     `.claude/rules/` (main's #477 moved it word for word): make #365's change in the rule file
     instead. In `docs/decisions.md`, give #365's
     four decisions the numbers after main's last one, and change every place that cites them. Then
     run `npm run derive:contracts`, set the fingerprint in section 2 to the one
     `tests/next-redeploy.test.ts` prints, and run the whole test suite.
   - **Files #365 never touched still say 4,584** and merge without a conflict, so fix them in the
     same merge: `.claude/rules/economy.md` (the canonical count), `.claude/rules/admin.md` and
     `src/components/admin/tabs/DictionaryTab.tsx` ("full 4,584-word catalog"),
     `src/components/game/QuickJump.tsx` (a player sees "Browse all 4,584 words"), and
     `.claude/rules/keeper.md` (the pool's day count; its block-63,523,610 line is the old chain's
     history and stays). Then search the whole tree:
     `git grep -n -E '4,584|4584|22,920|68,760|68760|\b890\b|46 Mythic|46 of them Mythic'`, and fix
     every hit that isn't history (decisions.md, dated notes, and the v1 answer pool stay).
   - **Check before merging:** `contracts/config/economy.json` sums to 65,685 in `caps` and 875 in
     `forgeCaps`, and `wordCount` is 4379 (section "The letters"). If it says 68,760 or 890, the
     branch still has main's old dictionary: stop.
0b. **The real sets, before the reserve root** (decisions.md #97, the owner, 2026-12-01: 14 themed
   sets and 2 sponsor reserves). Only with the salted Words of decisions.md #108 in this deploy (its
   PR merged, `DICTIONARY_SALT_SECRET` set: section 3): unsalted, every claim's public proof let
   anyone work out which words the root leaves out (a simulation found 162 of a 307-word held set
   from 60 proofs). Without #108, hold only made-up placeholder sets here. #487 is live (2026-12-01;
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
   registry it is word-only, and the new Words refuses every claim. **The leaves are salted
   (decisions.md #108):** `DICTIONARY_SALT_SECRET` must be in `.env.local` first (section 3, the same
   value as Vercel's), and the root is ALWAYS this command's, sets or no sets (with none it holds
   back nothing). `Deploy.s.sol` refuses to run without `DICTIONARY_ROOT`, and
   `contracts/config/economy.json`'s root is the unsalted reference: never the one to deploy.
   Owner.
2. **The deploy, sent from the old deployer** (section "The wallets"). In `contracts/`, a dry run,
   then the same command with `--broadcast`:
   `forge script script/Deploy.s.sol:Deploy --rpc-url https://sepolia.base.org <KEY>`.
   - **`<KEY>` in steps 2 to 4b is the old deployer's key option,** in the owner's own terminal:
     `--private-key "$(jq -r '.[0].private_key' <its key file>)"` (the file's name is in the
     owner's notes), or `--account <keystore name>` if he imported it with `cast wallet import`.
     First, `cast wallet address <KEY>` must print `0x51E2…E1E3`. The contracts make the wallet
     that sends the deploy their first owner, so a wrong key here makes the wrong owner. The dry
     run's "Estimated amount required" must be under the old deployer's ETH (`cast balance --ether
     0x51E29Ba3Ff9ebdb5e6d32f6AB52F2FD3b21Ae1E3 --rpc-url https://sepolia.base.org`; 0.037 on
     2026-12-01), with room left for steps 3, 4, and 4b.
   - **The roles: the new wallets, never the registry's** (the registry still names rehearsal #4's):
     `TREASURY=0x4DDEAFa84a536b8518e2af462Af09c4dB428352e` (the Ledger),
     `SIGNER=0xc9cb11BFD8252d1B8FBdFaB67943d5D95473BCf4`,
     `KEEPER=0xfbA6289cF19CB836fdC42C08017d88859465E4D7`, and
     `PRICE_KEEPER=0xF2f49296651756EaB9d6F99c8308125F2a7a1043`; and `WORD_TOKEN` as the registry's
     `wordToken` (it doesn't change);
   - `ANSWERCHAIN_HEAD=<the V2 seed's head>` (decision 1: never the superseded `0x54a1…c2f`; if the
     deploy goes out with a wrong head, `AnswerChain.setHead(<V2 head>)` from the owner fixes it
     before the first reveal);
   - `PRESTIGE_MAX_LEVEL=5`, `BOUNTY_CARVE_BPS=1500`, and `DICTIONARY_ROOT` (REQUIRED: step 1's
     salted root, decisions.md #108; the script stops without it);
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
3. **The Shop, sent from the old deployer** (`<KEY>`, step 2). Run `DeployShopTestnet` against the
   new FeeRouter and Letters (the Shop's route and peg name the old ones):
   `forge script script/DeployShopTestnet.s.sol:DeployShopTestnet --rpc-url https://sepolia.base.org <KEY>`,
   a dry run first, then `--broadcast`, with `FEE_ROUTER` and `LETTERS` from step 2's output,
   `FAUCET_SIGNER=0xc9cb11BFD8252d1B8FBdFaB67943d5D95473BCf4` (required: the signer vouches for the
   test USDC faucet), and `REVENUE_WALLET=0xf606145AF72DDb5D2cad146aC0a9c05D32367F1a`. The wallet
   that owns the FeeRouter must send it: the script registers the Shop with the FeeRouter
   (`setCollector`), which only the owner can do. Leave `SHOP_OWNER` unset (the sender), so the
   Shop, Cosmetics, the test USDC, and its adapter start with the old deployer and move to the
   Ledger in step 4b. Then list the six faces, also from the old deployer. `DeployShopTestnet` deploys `Cosmetics` alongside `Shop` (setting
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
   Wednesday's 00:05 UTC run so its first payout has it. Three calls, all from the old deployer
   (`<KEY>`, step 2), before step 4b: `seed` pulls the $WORD from the owner, and the old deployer
   holds it.
   - `WORD.mint(0x51E29Ba3Ff9ebdb5e6d32f6AB52F2FD3b21Ae1E3, 400000000000000000000000000)` (400M: it
     held 752.6M on 2026-12-01, so this makes about 1.15B; mint more if the balance has dropped);
   - `WORD.approve(<new FeeRouter>, 1000000000000000000000000000)`;
   - `FeeRouter.seed(0, 1000000000000000000000000000)` (bucket 0 is the Rewards Pool; the
     console's "Seed a reward pool" builds it).
   - Check: `FeeRouter.poolBalance()` reads 1,000,000,000 × 10^18. Owner.
4b. **Give ownership of every contract to the Ledger** (the owner's choice, 2026-12-01). After steps
   3 and 4, and before step 5 and the registry PR. Anything else the old deployer must do as owner
   goes before this step; every owner call after it signs with the Ledger.
   - **The 14 owned contracts:** the 10 that `Deploy.s.sol` prints (FeeRouter, Letters, Words, Rolls,
     Staking, Prestige, AnswerChain, Jackpot, YieldDistributor, and Bounty; SaleFees has no owner) and
     the 4 that `DeployShopTestnet` prints (Shop, Cosmetics, MockUSDC, and MockUsdcWordAdapter).
   - **Two kinds of ownership.** The first 12 are `Ownable2Step`: `transferOwnership` only proposes
     the Ledger, and the old deployer stays the owner until the Ledger calls `acceptOwnership`. The
     two test mocks (MockUSDC, MockUsdcWordAdapter) are plain `Ownable`: their `transferOwnership`
     is final at once, so check the Ledger's address before sending (a wrong address loses them for
     good; they are test mocks, but MockUSDC's owner mints test USDC and sets its faucet signer).
   - **In the owner's terminal**, with step 2's and step 3's addresses in place of the `<…>` (the
     arrays work the same in zsh and bash):

     ```sh
     RPC=https://sepolia.base.org
     LEDGER=0x4DDEAFa84a536b8518e2af462Af09c4dB428352e
     TWO_STEP=(<FeeRouter> <Letters> <Words> <Rolls> <Staking> <Prestige> <AnswerChain> <Jackpot> <YieldDistributor> <Bounty> <Shop> <Cosmetics>)
     ONE_STEP=(<MockUSDC> <MockUsdcWordAdapter>)
     # 1. From the old deployer: propose the Ledger on all 14.
     for c in "${TWO_STEP[@]}" "${ONE_STEP[@]}"; do cast send "$c" 'transferOwnership(address)' "$LEDGER" --rpc-url "$RPC" <KEY>; done
     # 2. The Ledger, unlocked, Ethereum app open, "Blind signing" on: this must print the Ledger's address.
     cast wallet address --ledger
     # 3. From the Ledger: accept on the 12 (one confirmation on the device each).
     for c in "${TWO_STEP[@]}"; do cast send "$c" 'acceptOwnership()' --rpc-url "$RPC" --ledger; done
     # 4. Check: all 14 print the Ledger, and all 12 print 0x0000000000000000000000000000000000000000.
     for c in "${TWO_STEP[@]}" "${ONE_STEP[@]}"; do echo "$c owner $(cast call "$c" 'owner()(address)' --rpc-url "$RPC")"; done
     for c in "${TWO_STEP[@]}"; do echo "$c pending $(cast call "$c" 'pendingOwner()(address)' --rpc-url "$RPC")"; done
     ```

   - **If a step stops halfway,** run it again: `transferOwnership` from the old deployer works
     while it is still the owner, and `acceptOwnership` works on any contract that still names the
     Ledger as `pendingOwner()`. If the Ledger prints another address in part 2, see "The wallets"
     (the derivation path) before part 3. Owner.
5. **Check on the chain.** First the wallets (section "The wallets"): every `owner()` is the Ledger
   and no `pendingOwner()` is left (step 4b, part 4); `FeeRouter.treasury()` is the Ledger;
   `signer()` on Letters, Rolls, Staking, Prestige, and MockUSDC, and `Words.claimSigner()`, are
   `0xc9cb…BCf4`; `keeper()` on Jackpot, YieldDistributor, and Bounty is `0xfbA6…E4D7`, and
   `AnswerChain.keeper()` is the Jackpot's address (the deploy sets it); `Shop.revenueWallet()` is
   `0xf606…7F1a`, and `Cosmetics.royaltyInfo(1, 10000)` returns it and 250. Then:
   `priceKeeper()` on Letters, Rolls, Words, Staking, and Prestige is the
   price keeper's own key's address; `Words.dictionaryRoot()` is the
   reserve root; `Letters.cap` sums to 65,685; `Words.tierMultiplierBps(0…4)` reads 10000, 20000,
   30000, 50000, and 80000; `AnswerChain.currentCommit()` is the V2 seed's head (decision 1); `FeeRouter.poolBalance()`
   is 1B × 10^18; `Words.name()` is "Lexigotchi Words" and `Letters.name()` "Lexigotchi Letters";
   each `contractURI()` and `Letters.uri(0)` reads what step 2 set; `Letters.forger()` is `address(0)`
   and `Letters.forgeCaps()` sums to 875 (v 387, z 160, x 148, j 111, q 69: section "The letters");
   `FeeRouter.splits(7)` is 10000/0/0/0 and
   `FeeRouter.splits(8)` is 7500/1000/1000/500; and (once `Cosmetics` is in) `Cosmetics.name()`,
   `Cosmetics.isMinter(<new Shop>)` is true, and `Cosmetics.contractURI()` match step 3; and
   `commitLooseRolls` is in the new Rolls' deployed code (decisions.md #94: `cast code` on Rolls
   contains its selector, `cast sig "commitLooseRolls(uint8[])"`), before the registry PR sets
   `"rollRounds": true`. Anyone can read these.
6. **Vercel, the last thing before the registry PR merges.** A setting takes effect at the next
   build, and the registry PR's merge is that build. Nothing else may merge between this step and
   the registry PR: a build with the new signer's key and the old registry fails every reveal on
   the old contracts. All in Production, by the owner, each value on standard input or at the
   CLI's prompt (`npx vercel env update <NAME> --environment production`, `--help` documents both),
   never on a command line, in a file in the repository, or in chat:
   - **`ANSWER_CHAIN_SEED`:** the V2 file's `seed` (decision 1):
     `jq -j .seed <the V2 file> | npx vercel env update ANSWER_CHAIN_SEED --environment production --yes`
     (`-j`: no trailing newline). **`ANSWER_CHAIN_DAYS`:** `4379`.
   - **`SIGNER_PRIVATE_KEY`:** the new signer's key (`0xc9cb…BCf4`). Keep `SIGNER_DRAW_SECRET` as it
     is: it seeds the draws and belongs to no wallet.
   - **`KEEPER_PRIVATE_KEY`:** the new keeper's key (`0xfbA6…E4D7`).
   - **`RELAYER_PRIVATE_KEY`:** the new relayer's key (`0x00e1…1238`).
   - **`NEXT_PUBLIC_ADMIN_WALLETS`:** add the Ledger, `0x4DDEAFa84a536b8518e2af462Af09c4dB428352e`, so
     the console shows its owner actions. The update replaces the whole list, so keep the wallets
     already in it.
   - `PRICE_KEEPER_PRIVATE_KEY` stays: the price keeper didn't change.
   - **Order:** `SIGNER_PRIVATE_KEY` last. It is the only one of these that breaks the live game on
     a build before the registry PR (the keeper doesn't run until 00:05 UTC, and the relayer is no
     contract's role). Just before it, check that no other pull request is about to merge
     (`gh pr list --state open`, and ask the owner), and that the registry PR's checks are green.
   - **Check:** `npx vercel env ls production` lists each name with a new "updated" time. Then
     merge the registry PR (step 7) at once. Owner.
   - **If another merge lands in between anyway:** don't put the old keys back. Merge the registry
     PR at once: its build pairs the new keys with the new contracts, and reveals fail only until
     it is live.
7. **The registry PR.** Its merge deploys the app onto the new suite and switches on the gate's and
   the ladder's code paths. It carries:
   - `config/deployments.base-sepolia.json`: all five `roles` from "The wallets" (`owner` and
     `treasury` the Ledger, `signer`, `keeper`, and `priceKeeper` the new wallets; the console shows
     them and reads the treasury's balance from them, the Players tab leaves them out of player
     counts, and achievements name the keeper as their attester); `"answerPool": "v2"` (the keeper derives the
     schedule from it: with "v1" left in, it refuses every reveal, safely); every address, `deployBlock`, the Shop's block (`shop`, `cosmetics` once shipped,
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

1. **The paymaster** (the CDP console, Base Testnet (Sepolia), Configuration, Contract allowlist).
   Add the new Letters and Words ("All functions"), then delete "LXletters" (`0xb6e3…00CC`) and
   "LXwords" (`0xc1b4…0F91`), the old ones. Keep "wordToken mock" (`0x4abE…22Ea`: the same test
   $WORD, and "Move here" sends it) and "LHAW Wordmarks" (another game's). Add nothing else: only
   "Move here" asks for sponsorship (Letters' `safeBatchTransferFrom`, Words' `safeTransferFrom`, and
   $WORD's `transfer`, `src/lib/onchain/move.ts`). Shop buys never ask, and the keeper, the relayer,
   and the price keeper pay their own gas. The first rehearsal's 8 dead entries were deleted on
   2026-12-01.
   - **Owner's choice, open:** with "Coinbase verified user" on, the policy refuses a wallet with no
     Coinbase verification, and Coinbase Wallet then fails the whole send instead of paying its own
     gas (`docs/web3-runtime-plan.md`). On the testnet, sponsorship costs nothing, so turning it off
     loses nothing.
   - **Check:** "Move here" from a Coinbase Wallet on lexigotchi.fun goes through with no gas paid.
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
       registry, broadcast by the FeeRouter's owner so it registers itself as a collector. That is
       the Ledger since section 4, step 4b: `--ledger --sender 0x4DDEAFa84a536b8518e2af462Af09c4dB428352e`
       (one confirmation on the device for each transaction), with `ITEM_FEES_OWNER` unset so the
       Ledger owns ItemFees too.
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

**The game is closed until launch (2026-12-22, decisions.md #138).** To open it:
1. Remove `NEXT_PUBLIC_PRELAUNCH` from Vercel Production just before the build that opens the game
   (the run sheet's Vercel step). That one setting reopens `/play`, puts every play link back, and
   starts the automatic posts and reminders again.
2. In the same PR, take the "The beta is closed" warning out of `docs-site/index.mdx` and
   `docs-site/quickstart.mdx`: the docs can't read the setting.
3. The three "How It Works" posts on X (4, 5, and 6 of 6) were taken off the schedule and wait as
   drafts in Typefully. The owner gives them new dates.

**Done 2026-12-02 in the registry PR:** every file below now says what is true of the new suite.
Only the heading of the standing rule in `CLAUDE.md` ("The next redeploy has one list") still names
a redeploy, and it means mainnet's. This list moves into the redeploy's history with sections 1 to 5.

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

- **The operator console on mainnet** (its audit, 2026-12-02). A mainnet build has every tab, empty
  until the registry PR names the suite. On the day: the Launch tab's `DICTIONARY_ROOT` is the
  reserve root `npm run sets -- reserve` prints against the mainnet database (the tab refuses to
  build the command without it), and `WORD_TOKEN` fills from the registry. With no suite there,
  the command and `/admin/sets` build that root from the sets alone, and both refuse until
  `config/deployments.json` says `"claimTiers": true` (the root's format follows the flag; the
  command used to fail on a network with no Words). After the registry PR,
  `/admin/access` must read every wiring check "ok", and its handover builds the transfer and the
  accept for every owned contract that is deployed, read from the chain. A browser's saved
  registry fields are per network and per suite, so none from Sepolia apply.

- **A run sheet before the mainnet deploy** (the owner, 2026-12-02: "I'll want to do a similar
  process before mainnet launch"). Build the owner a step-by-step page like rehearsal #5's from this
  file as it stands then: who signs each step, commands that carry the day's values, the result each
  should print, and one script for every on-chain check. Rehearse every command on a fork of the
  network before handing it over. Never put where a key is kept in it. Two of its checks exist
  already: the word-round fork test and `npm run registry:check` (the word multi-roll item below).
  **Started 2026-12-07 in `docs/mainnet-run-sheet/`:** `run-sheet.md` holds the steps (each cites
  the item here it comes from, and says how ready it is: open, decided, draft, checked, or
  rehearsed), and its README says how any agent finds the owner's page, reads the owner's
  ticks, and updates it. When an item here changes, the step that cites it changes in the same PR.

- **Lock Words' raisers and Rolls' Staking** (section 1, decision 4): once Rolls, Prestige, and
  Staking are final, the owner calls `Words.lockRaisers()` and `Rolls.lockStaking()` (the console's
  Wiring group). After that a bug in Rolls or Prestige needs a whole-suite redeploy, which on
  mainnet means new words, so lock only when sure. The same day, /terms stops saying the key can
  change them (its "until it locks them" item and closing paragraph, and
  `tests/legal-pages.test.tsx`).
- **Word multi-roll (`Rolls.commitWordRolls` + `"wordRollRounds": true`, #524):** Inline multi-roll
  inside a word card is already live on Base Sepolia by batching individual `commitWordRoll` calls
  (`"wordRollRounds": false` in `config/deployments.base-sepolia.json`). Mainnet deploys the updated
  `Rolls.sol` with native `commitWordRolls(uint256 tokenId, uint8[] positions, uint256 maxPrice)`
  (one transaction and one ERC-20 transfer on every wallet, including legacy EOAs; `maxPrice` is
  the most-you'll-pay of decisions.md #118). Base Sepolia's Rolls can't be
  replaced in place (its Letters has locked its upgraders, so a new Rolls could never raise a loose
  letter there), so the fork test below is where it runs before mainnet. Reviewed in `contracts/AUDIT.md`, thirteenth pass (2026-12-02): nothing at
  its threshold, and three findings below it, which the owner decided the same day (decisions.md
  #118, the item below; the fourteenth pass reviewed the fixes). The mainnet
  deploy and registry PR must (the owner, 2026-12-02, asked for the fork test and the flag check):
  1. **Rehearse on a fork, before the deploy:** with the final `Rolls.sol` built, run
     `scripts/word-round-relay-fork-check.ts` against a fork of Base Sepolia (its header has the
     commands). It swaps the new Rolls code in at the deployed address, rolls two letters of a word
     the way Sepolia does today and two the way mainnet will (one `commitWordRolls`, one $WORD
     transfer, a repeated letter's second slot), finishes each round through the real route, and
     checks the guards. It must end "all N passed" (34 checks since the fee caps of decisions.md #118, or 33 on a run
     where no letter is raised, which skips the `AlreadyRaised` check). First run 2026-12-02: all
     passed; the native call used 269,788 gas for two letters, the separate calls 381,044. With the
     caps (the same day): all 34 passed; the native call 271,931 gas, the separate calls 384,456.
  2. **Flip the registry flag:** set `"wordRollRounds": true` (alongside `"rollRounds": true`) in
     `config/deployments.json` so `commitWordRollsCalls` switches from batched `commitWordRoll`
     calls to single-tx `commitWordRolls`.
  3. **Check every flag against the deployed code, before the registry PR merges:** on that PR's
     branch, `npm run registry:check -- --network base --rpc <a Base mainnet RPC>` must print "all
     passed". It reads Words' and Rolls' code and fails a flag that is true where the function is
     missing (every such call reverts) or false where it is there (for this flag, a plain wallet
     keeps one transaction per letter). It replaces the old `cast code` step and covers
     `wordsGate`, `claimTiers`, `rollRounds`, `feeCaps`, and `repegDayCaps` too.
  4. **Verify live onchain:** from both a smart wallet and a plain EOA, roll 2+ distinct lowercase
     letters on a word (confirming 1 approval + 1 `commitWordRolls` tx, one relayed Multicall3
     reveal, updated per-letter pity, and duplicate-letter slot swapping on a word with a repeated
     letter).
  5. **ERC-7730 clear-signing:** the drafts in `contracts/erc7730/` describe mainnet's calls,
     with the most-you'll-pay of #118 shown as "Most you’ll pay" (`commitLooseRolls(uint8[],uint256)`,
     `commitWordRolls(uint256,uint8[],uint256)`, both tiered `claim` forms, and the rest); fill in
     the mainnet addresses before submitting them (`contracts/erc7730/README.md`).
- **The three guards of decisions.md #118 (`"feeCaps"` and `"repegDayCaps"`, false on Base
  Sepolia, whose suite predates them):** mainnet deploys them with the final contracts, and its
  registry PR sets both true in `config/deployments.json`. With `"feeCaps"` false the app sends the
  older paid calls (`UNCAPPED_ABI` in `lib/onchain/actions.ts`), which mainnet's contracts don't
  have, so every pack, claim, roll, wake, and ascension would revert; with `"repegDayCaps"` false
  the price keeper plans from its own rolling day and the contract refuses its moves for up to a
  day at a time. So:
  1. **Before the deploy:** rerun `scripts/round-relay-fork-check.ts` and
     `scripts/word-round-relay-fork-check.ts` against the final `Rolls.sol` (each swaps the new code
     in at Sepolia's Rolls through `scripts/fork-rolls-swap.ts`, which moves the storage the band
     shifted; each now also checks that a cap one wei under the price reverts `PriceAboveMax`).
     `scripts/repeg-fork-check.ts` runs the price keeper on either network's fork. On 2026-12-22 it
     ran against the new suite on a fork of Base mainnet (the run sheet's rehearsal,
     `docs/mainnet-run-sheet/rehearse.mjs --keep`) and held the day band: with $WORD 30% down at
     once, the pack stopped at exactly 25% over the day's start.
  2. **The registry PR:** `"feeCaps": true` and `"repegDayCaps": true`, then `npm run registry:check
     -- --network base --rpc <a Base mainnet RPC>` must print "all passed" (it reads all five priced
     contracts for both flags).
  3. **After it is live:** one pack, one claim, one roll, one wake, and one ascension from the game
     (each wallet prompt shows the capped call), and the first price keeper run after the deploy
     logs `moved` or `in_band`, never `RepegPastDayCap`.
  4. **Copy that changes the same day:** `docs-site/contracts.mdx` names both claim forms without
     `maxFee` (its Words section) and says nothing of the band; add both. `/terms` stays true (the
     owner still sets the costs and how far one move may go; the 25% binds the keeper, not the
     owner), and so does the fee copy in the game.
- **Open from the fourteenth audit pass (`contracts/AUDIT.md`, 2026-12-02), before mainnet:**
  1. **The price keeper reads the pool's spot price.** In a pool about $20K deep, about $1.9K of
     buying lifts $WORD 25%, and the next keeper run cuts every fee about 20%. Before mainnet the
     keeper needs a time-averaged price (the June notes said 30 minutes) or a rule that holds a
     move until the price stays there.
     **The owner, 2026-12-22: launch on the spot price**, with the contracts' 25% daily band as the
     limit. Either fix is server code only, so it follows after launch.
  2. **After a $WORD move of more than 25% in a day**, the keeper follows in two windows. To follow
     at once, the owner sets the price with the contract's own setter, which clears the window
     (`Letters.setPrices`, `Words.setClaimPrice`, `Rolls.setRollPrice`, `Staking.setCareParams`,
     `Prestige.setParams`; the console's Pricing, Care, and Economics groups).
- **Letterpress launch (`setForger`):** With #365, the player docs say "65,685 letters in all"
  (`docs-site/letters.mdx`, `docs-site/faq.mdx`), and `/play` shows a **Coming soon** preview tab
  (`src/components/game/screens/LetterpressScreen.tsx`, #500) whose reserved Grail pool follows
  `src/lib/economy.ts` automatically (875 once #365 merges). That stays true while `forger()` is
  `address(0)`. The PR that deploys `Letterpress.sol` and calls `Letters.setForger` must also:
  1. Update `docs-site/letters.mdx` and `docs-site/faq.mdx` to note that the five grails can grow by
     up to 875 Letterpress letters, to at most 66,560 letters in all (section "The letters").
  2. Flip `src/components/game/screens/LetterpressScreen.tsx` from Coming soon to the live press
     workbench and remove the `Soon` / `Coming soon` badges in `GameApp.tsx`, `MoreScreen.tsx`, and
     `QuickJump.tsx`.
  **Sepolia, 2026-12-04:** both are done. #569 made the screen live (it shows the press once the
  registry names a `letterpress` address, and Coming soon only where it names none), and the
  registry PR that added the address wrote the docs (the Letterpress section in `letters.mdx`, the
  66,560 in `letters.mdx` and `faq.mdx`). On mainnet, the same rule holds: the docs' 66,560 is
  true only once mainnet's Letters names its Letterpress. With DEYSI, MELLO, and PAXOS (decisions.md
  #136, the item below) the docs say 65,730 and 66,607, the same rule applying.

- **DEYSI, MELLO, and PAXOS join the Dictionary at the mainnet deploy, with answer pool V3**
  (decisions.md #136; the owner, 2026-12-14: "Mainnet only" and "Build a V3 pool"; DEYSI and MELLO
  added to the same PR on 2026-12-16). **Its PR (#613) merged on 2026-12-23 (UTC), on the owner's word**, so
  steps 1 and 2 are done. The test build's Words on Base Sepolia holds the 4,379-word root and answers every
  claim with `dictionary_mismatch` from then on; the game is closed until the switch. Its tester note was
  held back: post it when the game opens. Its Let's Have A Word half
  (starl3xx/lets-have-a-word#343) merges the same day: that game's round 42 waits in dead day mode
  for a manual start on launch day (the owner, 2026-12-17), so both games gain the three words
  together and LHAW's docs, which say the two games share the list, stay true. On the day, in this
  order:
  1. Merge the PR first in the mainnet window, after rebasing it on main. If decisions.md #136 was
     taken meanwhile, renumber it and every "#136" the PR writes. Re-run `npm run derive:stats`,
     `npm run derive`, and `npm run derive:contracts`, then the full suite.
  2. Check `contracts/config/economy.json`: `wordCount` 4382, `caps` sum 65,730, `forgeCaps` sum 877.
     The launch counts are 322 held (280 themed, 42 in the 4 sponsor reserves; `src/lib/launchCounts.ts`,
     the owner, 2026-12-22), so the Sets tab's summary must show 42 reserved words, by tier as
     `LAUNCH_HELD_BY_TIER` says, before `npm run sets -- reserve`. The database has held them for mainnet
     since 2026-12-22 (18 sets); Sepolia's 16 sets still show 28.
  3. Every later step that reads the dictionary runs from a checkout with it: the mainnet answer seed
     (`npm run answerchain:generate -- --new-seed`, which must print `answerPool: "v3"` and 4,382
     days; a seed made before it is v2 and must not be used), the tier freeze
     (`npm run tiers:freeze -- --network base`), the reserve root (`npm run sets -- reserve`), and
     `Deploy.s.sol` (the caps). Vercel's `ANSWER_CHAIN_DAYS` is 4382 or empty.
  4. The mainnet run sheet (PR #599) expects this PR's numbers since 2026-12-17: `65730`, `877`, and
     `4382` in `economy.json`, and a seed that prints `answerPool: "v3"` and 4,382 days. Its step 3.5
     merges this PR, then the tier freeze stacked on it, after the beta snapshot closes.
  5. Let's Have A Word (#343's description has the same steps): date its README changelog heading,
     merge #343, and wait until its `/api/wheel` says 4,382 words. Round 42 draws its answer, bonus,
     and burn words from the list when it starts, so the list must be live first. Then, in its admin
     dashboard under Operations, press Start New Round, then Disable Dead Day: Start New Round skips
     the dead day check, and a dead day left on stops round 43 from starting by itself. If round 41
     is still live on the day, all of this waits until it ends, because #343 has no round gate.

- **The Farcaster mini app on mainnet** (its audit, 2026-12-07). What already holds, checked
  against the live site: the manifest (`/.well-known/farcaster.json`) and the `fc:miniapp` and
  `fc:frame` tags on `/`, `/play`, `/s/…`, and `/e/…` pass the SDK's own schemas
  (`@farcaster/miniapp-core`'s `domainManifestSchema` and `miniAppEmbedNextSchema`); the domain
  proof is signed for lexigotchi.fun; the icon is a 1024 px square PNG with no transparency, and the
  link picture 1200 by 800 (3:2). Neither the manifest nor a tag names a chain, so neither changes at
  the switch. Quick Auth checks a token against `NEXT_PUBLIC_URL`'s host, notifications go through
  Neynar by FID (no chain in them), and the host's Buy (`swapToken`) names the real $WORD on Base
  whatever the network is. The game is closed since 2026-12-22 (decisions.md #138): `NEXT_PUBLIC_PRELAUNCH` is `1`
  in Production, so `/play` says "Coming soon" until it is removed (section 6).
  Still to do:
  1. **The builder code from the Farcaster wallet** (#600). The Farcaster wallet drops the optional
     `dataSuffix` capability: 149 game transactions on Base Sepolia from 7 wallets seen inside a
     Farcaster host carried no builder code. Since #600 every call's calldata carries the code too.
     Prove it on the test build, before the day: one free daily letter or pack sent from the
     Farcaster app, then its calldata on Base Sepolia's explorer ends with `…0b0080218021…8021`.
     The owner sends it; Claude reads it.
  2. **The paymaster settings follow the network.** Production has `NEXT_PUBLIC_PAYMASTER_ENABLED`
     and `PAYMASTER_URL`, and a CDP paymaster endpoint serves one network: today's is the test
     build's for as long as sponsored moves work there. At the switch (the run sheet's Vercel step),
     either set `PAYMASTER_URL` to the Base mainnet endpoint, with the mainnet allowlist ready
     (sponsor = yes), or remove `NEXT_PUBLIC_PAYMASTER_ENABLED` (sponsor = no). Left as it is,
     "Move here" asks the test network's paymaster to pay for a mainnet call, and Coinbase Wallet
     fails the whole send when a paymaster refuses (section 5, step 1). The Farcaster wallet is a
     plain wallet and pays its own gas either way. Owner.
  3. **One pass inside a Farcaster client, after the registry PR is live.** The run sheet's smoke
     test is from a web wallet only. In the Farcaster app on a phone: a cast with a `/play` link
     shows the card and its button launches the game, and the splash screen drops; the wallet
     connects by itself on Base; the free daily letter (the FID gate, through Quick Auth); one paid
     pack (the approval and the commit in one confirmation); save the app, turn on notifications,
     and see one arrive; a word's Cast opens the composer with its card, and that card launches the
     game; Buy $WORD opens the host's swap. With a Farcaster wallet that holds no ETH on Base, see
     what the player is told: the game shows the wallet's own error, cut to 80 characters, and a
     plainer line may be owed. Then one of the session's sends on Basescan ends with the builder
     code. Claude, with the owner.
  4. **Coinbase Wallet, the former Base App, opens `/play` as a web page.** Base retired its mini
     apps (docs.base.org, "Migrated and Deprecated Products": "Status: Sunset"): the Base App is now
     Coinbase Wallet, which opens any web app in its own browser and lists the apps registered on
     the Base Dashboard (`base:app_id` in `/play`'s head, `BASE_APP_ID` in `lib/site.ts`). So there
     the game plays as the web, with Coinbase Wallet's own connector. Open `/play` in Coinbase
     Wallet on a phone on the day: it connects, a pack goes through, and "Move here" follows item 2.
     Claude, with the owner.
  5. **The listing's own fields (the owner's choice; not needed to launch).** The manifest has no
     `screenshotUrls` (at most 3), `heroImageUrl`, `tagline`, `ogTitle`, `ogDescription`, or
     `ogImageUrl`, which a Farcaster client's page for the app can show, and the SDK marks the
     manifest's `imageUrl` and `buttonTitle` deprecated (each page's `fc:miniapp` tag carries them
     already). `requiredChains: ["eip155:8453"]` can follow the network once mainnet is live, never
     before (today it would name Base Sepolia). New pictures in a public listing wait for the
     owner's word. Owner.

- **Dec 22 Opening Night target and Road to Opening Night beta reward (`Holidays 2026`, #597):**
  `MAINNET_LAUNCH_DATE` (`src/lib/betaCampaign.ts`) is **Tuesday 2026-12-22**, and the Base Sepolia
  7-step beta checklist closes on **Monday 2026-12-21 at 23:59:59 UTC** (`BETA_SNAPSHOT_ISO`).
  1. **Snapshot qualifying wallets:** right after `2026-12-21T23:59:59Z`, export every profile
     wallet with `beta_campaign_progress.completed_at IS NOT NULL` on Base Sepolia (resolving each
     profile's primary/active Base wallet) and save the list offline.
  2. **Mint `Holidays 2026` on Base mainnet on Opening Night:** once mainnet's `Cosmetics` contract
     is deployed and live in `config/deployments.json`, mint the gift-only `Holidays 2026` card face
     (`Cosmetics` token ID `1001`, `GIFT_COSMETIC_ID_START`) to qualifying wallets via
     `Cosmetics.mintGift` from the Ledger (never listed for sale in the Shop).
  3. **Verify & update docs:** confirm the face appears in a qualifying wallet's picker and in
     `/api/cosmetic/1001`, remove `Holidays 2026` from `NOT_OUT_YET` (`tests/faces-not-out-yet.test.ts`),
     and document the gift-only face in the player docs. Owner, then a PR.

- **The Shop opens with the game** (decisions.md #139; the owner, 2026-12-22): deployed after the suite
  and before the handover, its faces listed by the Ledger before the registry PR names it (the run
  sheet, `docs/mainnet-run-sheet/`, "List the Shop's faces"). Each needs its `shop_items` row first.
  The faces, on the owner's word (2026-12-22): the five on sale in the test build (Outer Space, the
  Sea Floor, Night Rooftop, the Zen Garden, Synthwave), 5 USDC each, no limit. The Gondola was held back; it and Harbor Sunset were approved on 2026-12-23 (decisions.md #144). The sales-tax check with an accountant is the owner's.

- **Pre-mainnet dictionary additions (before contract deploy):** any new 5-letter words approved for
  mainnet launch (including partner-requested words) **must** land in `data/guess_words_clean.ts`
  before building the mainnet reserve root, `contracts/config/economy.json`, or the answer seed. The
  held dictionary PR of decisions.md #136 (section 7) already re-vendors the list and rebuilds answer
  pool V3, mainnet's pool: a word added before it merges goes into that PR, and V3 is rebuilt to match.
  1. Add the new words to `data/guess_words_clean.ts` (never naming any partner or set in the
     dictionary commit), run `npm run derive:contracts`, update the `Contracts fingerprint` in
     section 2, and update any word-count / letter-cap tests and copy that pin exact totals.
  2. Re-generate the mainnet v3 answer seed from that updated checkout so `ANSWER_CHAIN_DAYS`
     matches the final dictionary length, and build the mainnet salted reserve root
     (`npm run sets -- reserve`) after all themed and founding sets are imported in the mainnet
     database. Owner, then a PR.

- **Staggered Founding Partner collab rollout (up to three launch sets):** `FOUNDING_SETS = 3`
  (two committed, one free founding slot open). Stagger releases so each partner gets its own headline
  and the letter Market has liquidity for the second drop:
  1. **Founding Partner #1 (shortly after launch, 48h countdown):** reveal shortly after
     **Opening Night (Tue 2026-12-22)** with a **48-hour countdown** so players have two days to
     rip packs and trade letters before the 24-hour Day-1 gate opens, then opening to all 24 hours
     later.
  2. **Founding Partner #2 (~1 week after Founding Partner #1):** keep its slot locked in the
     Dictionary on Opening Night; target **Tue–Wed Dec 29–30** or **early Jan (Jan 5–6)** based on
     the partner's social calendar, with a ~48h reveal countdown ahead of its 24h Day-1 gate.
  3. **Day-1 gate for non-Base collections:** live `token` gating (`src/lib/sets/firstDay.ts`) reads
     `balanceOf` on **Base mainnet only**. If a partner wants Day-1 access gated to holders of an
     Ethereum mainnet NFT collection, either snapshot holder addresses right before reveal and
     import them into the set's built-in `allowlist` gate in `/admin` (zero contract/code change),
     or add optional Ethereum mainnet `balanceOf` support in `src/lib/sets/firstDay.ts` before
     reveal.
  4. **Public surfaces & `/admin` pitch slots:** Clanker and Doodles are live on `LandingPage.tsx`
     and `/collab/doodles` has been removed; `/admin → Dictionary` holds `foundingTaken: 2`
     (`foundingPartners: ["Clanker", "Doodles"]`, `showFoundingPartners: true`) so remaining
     `/collab/*` pitch pages show 1 of 3 free founding slots left alongside Clanker and Doodles.
     Keep all reserved five-word sets private in Postgres (`/admin` dictionary plan + Sets tab,
     never in this repo). Owner.

- **Mainnet's word tiers are frozen** (decisions.md #106): `src/lib/tierTables/base.v1.ts` and
  `base.v1.words.ts`, written on 2026-12-21 from the 4,382-word dictionary (Common 2,191, Uncommon
  1,314, Rare 627, Legendary 200, Mythic 50). Its PR (#629) merged right after the dictionary PR
  on 2026-12-23 (UTC). It switches on
  for mainnet builds only (chain 8453); Base Sepolia derives its tiers. The frozen tiers are today's
  derived tiers, so `economy.json`, the dictionary root, and the contracts fingerprint do not move.
  Never run the freeze again: it refuses to overwrite a table, and a new table is a new version.

- **HOLD: the mainnet switch PR (branch `chore/mainnet-switch`), merged with the registry PR.** It
  moves the player docs from the test build to mainnet: `index.mdx`, `quickstart.mdx`, `faq.mdx`,
  `contracts.mdx`, `shop.mdx`, `showcase-and-swap.mdx`, `earning.mdx`, and `sets.mdx`. The closed-beta
  and test-network notes go, and Words' two claim forms gain `maxFee` and the 25% daily band. Before
  it merges:
  1. Replace each `TODO_<key>` in `contracts.mdx` with the registry's address, and delete the row of a
     contract that did not deploy. `tests/next-redeploy.test.ts` fails until the table and
     `config/deployments.json` name the same contracts, so the PR can't pass with a placeholder.
  2. Keep the copy on the owner's choices of 2026-12-22 (run sheet section 0): Letterpress is on the
     day, and "Move here" is not sponsored. If one changes, change the page. The Collector's case
     followed the same evening (item 6, `itemFees`), in a PR of its own.
