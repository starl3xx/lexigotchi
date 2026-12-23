---
title: Lexigotchi mainnet run sheet
lede: The whole suite on Base mainnet, with real $WORD, then handed to the owner’s Ledger, and the game switched from the test build to the real one. Decide first, then go down the list in order, and tick each step when its check passes.
deadline: 2026-12-23T03:00:00Z
deadline-label: until the game opens on Base mainnet: 9:00pm CST on Tuesday, December 22 (03:00 UTC on December 23, step 0.1).
updated: 2026-12-22
storage: lexi-mainnet-run-sheet
---

# Lexigotchi mainnet run sheet

This file is the source of the owner’s run-sheet page. `README.md` in this folder says how it is
written, how the page is found, and how to update it. Each step cites where it comes from:
`docs/next-redeploy.md` stays the one list of what mainnet ships.

```values
# KEY | kind | source (a value, or the step that fills it) | label | group
RPC | fixed | $BASE_DEPLOY_RPC_URL | Base mainnet RPC (set in your terminal, step 3.1) |
WORD_TOKEN_ADDR | fixed | 0x304e649e69979298bd1aee63e175adf07885fb4b | $WORD on Base (the registry’s wordToken) |
USDC_ADDR | fixed | 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 | USDC on Base (the registry’s shop.usdc) |
LEDGER | fixed | 0x4DDEAFa84a536b8518e2af462Af09c4dB428352e | Owner and treasury (Ledger) |
DEPLOYER | fixed | 0xFCf22230449Cc682d0294aE9Fbce4B8E5ff23f72 | The wallet that sends the deploy |
SIGNER_ADDR | fixed | 0xc9cb11BFD8252d1B8FBdFaB67943d5D95473BCf4 | Signer |
RELAYER_ADDR | fixed | 0x00e145A1D3Fd538266Fdc8bd0162446FE76e1238 | Relayer |
KEEPER_ADDR | fixed | 0xfbA6289cF19CB836fdC42C08017d88859465E4D7 | Keeper |
PRICE_KEEPER_ADDR | fixed | 0xF2f49296651756EaB9d6F99c8308125F2a7a1043 | Price keeper |
REVENUE_ADDR | fixed | 0xf606145AF72DDb5D2cad146aC0a9c05D32367F1a | Revenue |
POOL_SEED_WEI | fixed | 1000000000000000000000000000 | The pool seed, in $WORD’s smallest unit (18 decimals) |
V2_HEAD | hash | seed | The answer chain’s head |
ROOT | hash | root | The reserve root |
PACK_PRICE | uint | prices | Pack price | prices
ROLL_PRICE | uint | prices | Roll price | prices
CLAIM_PRICE | uint | prices | Base claim price (Common) | prices
SNACK_PRICE | uint | prices | Snack price | prices
PRESTIGE_FEE | uint | prices | Prestige base fee (Gilded 1) | prices
FEE_ROUTER_ADDR | addr | go | FeeRouter | suite
LETTERS_ADDR | addr | go | Letters | suite
WORDS_ADDR | addr | go | Words | suite
ROLLS_ADDR | addr | go | Rolls | suite
STAKING_ADDR | addr | go | Staking | suite
PRESTIGE_ADDR | addr | go | Prestige | suite
ANSWER_CHAIN_ADDR | addr | go | AnswerChain | suite
JACKPOT_ADDR | addr | go | Jackpot | suite
YIELD_ADDR | addr | go | YieldDistributor | suite
BOUNTY_ADDR | addr | go | Bounty | suite
SALE_FEES_ADDR | addr | go | SaleFees | suite
ADAPTER_ADDR | addr | shop-go | UniV4UsdcWordAdapter | shop
COSMETICS_ADDR | addr | shop-go | Cosmetics | shop
SHOP_ADDR | addr | shop-go | Shop | shop
LETTERPRESS_ADDR | addr | press-go | Letterpress | press
```

```wallets
Owner and treasury (Ledger) | 0x4DDEAFa84a536b8518e2af462Af09c4dB428352e
The deployer (owns nothing after the handover) | 0xFCf22230449Cc682d0294aE9Fbce4B8E5ff23f72
Signer (signs messages only) | 0xc9cb11BFD8252d1B8FBdFaB67943d5D95473BCf4
Keeper | 0xfbA6289cF19CB836fdC42C08017d88859465E4D7
Price keeper | 0xF2f49296651756EaB9d6F99c8308125F2a7a1043
Relayer (Vercel only) | 0x00e145A1D3Fd538266Fdc8bd0162446FE76e1238
Revenue (receives only) | 0xf606145AF72DDb5D2cad146aC0a9c05D32367F1a
$WORD on Base | 0x304e649e69979298bd1aee63e175adf07885fb4b
USDC on Base | 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913
```

## 0. Decide {#decide}

What the owner settles before anything is built for the day. Each one changes later steps.

### The launch hour on December 22 {#hour}
- who: you
- status: decided
- decided: The owner, 2026-12-22: 9:00pm CST, if the work is done by then. That is 03:00 UTC on December 23.
- source: `src/lib/betaCampaign.ts` (MAINNET_LAUNCH_DATE, BETA_SNAPSHOT_ISO); `docs/next-redeploy.md` section 0 (the Sepolia day waited for the 00:05 UTC keeper run)
The game opens when the registry PR’s build is live (step 10.4), so 9:00pm CST is the hour for that, and the deploy starts as soon as the wallets are funded and the seed is backed up. The homepage and `/play` count down to it (`src/lib/opening.ts`, decisions.md #141). If a check fails, the hour moves and the check stays: change `src/lib/opening.ts`, and say the new hour where the old one was posted. Two things fix the order. The gift list is saved before the switch (step 10.1), because after it the snapshot reads mainnet and finds nobody. And the keeper runs at 00:05 UTC, so the first mainnet run is at 00:05 UTC on December 24 (6:05pm CST on December 23), and it starts the jackpot’s chain. Let’s Have A Word’s round 42 starts by hand when round 41 ends (step 10.6), and this hour does not wait for it.

### Wallets for mainnet: new hot keys, the same Ledger? {#wallets}
- who: you
- status: decided
- decided: The owner, 2026-12-22: “I’ll reuse the same ones, it’s fine.”
- source: `docs/web3-runtime-plan.md` section 2 (the signer key); `docs/next-redeploy.md` “The wallets”; `contracts/README.md` “Pre-mainnet checklist” (one hardware-wallet owner, separate hot keys)
- choice: wallets
  - new: New signer, keeper, price keeper, relayer, and revenue wallets — The runbook’s first rule for the signer, applied to every hot key. The Ledger stays the owner and treasury.
  - reuse*: Reuse the Sepolia role wallets — Every voucher names its chain and contract, so one signed for the test build can’t be used on mainnet.
The Ledger stays the owner and treasury. The addresses are fixed in this sheet’s values, so every command below has them. Where each key is kept stays in your own notes, never here.

### Who sends the deploy {#who-deploys}
- who: you
- status: decided
- decided: The owner, 2026-12-22: a fresh deployer wallet, then the handover to the Ledger. Its address is in this sheet’s values.
- source: `docs/next-redeploy.md` “The wallets” (why the old deployer sent it on Sepolia); `contracts/README.md` (deploy, then `transferOwnership` → `acceptOwnership` to the hardware wallet)
- choice: deployer
  - hot*: A fresh deployer wallet, then the handover to the Ledger — As on Sepolia: the deploy and the day’s owner setup need no confirmation on the device, then the Ledger signs one acceptOwnership per contract.
  - ledger: The Ledger sends everything — No handover, but every deploy transaction and owner call is a confirmation on the device.
### How much real $WORD seeds the Rewards Pool, and from which wallet {#pool-seed}
- who: you
- status: decided
- decided: The owner, 2026-12-22: “yes 1B WORD to seed the word pool”.
- source: `src/lib/params.ts` (`seed.pool`: 240, “≈ 1.01B $WORD”); `contracts/src/FeeRouter.sol` (`seed`); `docs/next-redeploy.md` section 1, decision 3 (Sepolia minted 1B test $WORD)
Mainnet has no faucet and no open mint: the seed is real $WORD. `params.ts` plans $240 (about 1.01B $WORD at its constant price). `FeeRouter.seed` is owner only and pulls the $WORD after an approve, so the wallet that owns the FeeRouter at that moment sends it: the deployer before the handover (section 7 as written), or the Ledger after it. The amount is 1B $WORD (1 followed by 27 zeros in its smallest unit), in this sheet’s values. Put it in the deployer before the day (step 1.8).

### Which sets are held back at launch {#sets}
- who: you
- status: decided
- decided: The owner, 2026-12-22: the test game’s sets, copied to mainnet, with the words of two more sponsor reserves. The database holds them for mainnet since that day (step 4.3).
- source: `docs/next-redeploy.md` section 7 (“The operator console on mainnet”, “Pre-mainnet dictionary additions”, and “Staggered Founding Partner collab rollout”); `docs/web3-runtime-plan.md` “Reserved word sets”; `contracts/README.md` (Words deploys with the reserve root if any word is held back); `src/lib/launchCounts.ts`; `src/lib/admin/dictionaryPlan.ts` (`FOUNDING_SETS`)
Words can never change after the deploy. A word left out of the reserve root is claimable from the first block, and a word not in the dictionary can never be claimed. Choose the sets in the console’s Sets tab on the mainnet build; their names stay there and in your notes, never here. With the dictionary PR (step 2.10), 322 words are held at launch, 42 of them in the sponsor reserves (`src/lib/launchCounts.ts`). All three Founding Partner slots are taken (step 0.15). The Sets tab must show those words held before the root.

### The price keeper’s price: spot, or averaged {#twap}
- who: you
- status: decided
- decided: The owner, 2026-12-22: launch on the spot price, with the daily band as the limit. An averaged price or a hold rule is server code only, so it can follow after launch.
- source: `docs/next-redeploy.md` section 7 (“Open from the fourteenth audit pass”, item 1); `contracts/AUDIT.md`
The price keeper reads $WORD’s spot price. In a pool about $20K deep, about $1.9K of buying lifts $WORD 25%, and the next run cuts every fee about 20%. The audit says mainnet needs a time-averaged price or a rule that holds a move until the price stays there. Choose one to build before the day, or accept spot for launch with the contract’s 25% daily band as the only limit.

### A mainnet Shop on the day, open with the game {#shop}
- who: you
- status: decided
- decided: The owner, 2026-12-22: “yes the Shop should be open immediately”.
- source: `src/lib/betaCampaign.ts` (the gift is `Cosmetics` id 1001 on mainnet); `docs/next-redeploy.md` section 7 (“Dec 22 Opening Night target”: the gift is minted on Opening Night); `docs/web3-runtime-plan.md` “The Shop” item 4; `src/lib/shop/rules.ts`; `contracts/script/DeployShop.s.sol`
- choice: shop
  - day*: Deploy the Shop and Cosmetics on the day — The Shop opens with the game, and the Holidays 2026 gift can go out.
  - later: Later — Testers wait for the gift until the Shop deploys. Tell them before the day.
Testers who finish the beta checklist were promised the Holidays 2026 face on mainnet. The face is a `Cosmetics` token, and Cosmetics comes with the Shop’s deploy. The runbook asked four things before a mainnet Shop. Your go-ahead is given. The re-scan of the contract ran on 2026-12-22, and what it found is fixed (`contracts/AUDIT.md`, fifteenth pass). `shopOn` now lets the Shop open wherever the registry names one (decisions.md #139). What is for sale is decided (step 10.2).

### Letterpress at launch, or later {#letterpress}
- who: you
- status: decided
- decided: The owner, 2026-12-22: on the day.
- source: `docs/next-redeploy.md` “The letters” and section 7 (“Letterpress launch”)
- choice: letterpress
  - day*: On the day, after the suite — Deploy it, make it a FeeRouter collector, and name it with `Letters.setForger` (one time only), before the registry names it.
  - later: Later — The game shows Letterpress as Coming soon until the registry names one, and the docs say 65,730 letters until then.
### The Collector’s case at launch, or later {#case}
- who: you
- status: decided
- decided: The owner, 2026-12-22: on the day after all (“can we take care of the collector’s case now?”), right after the registry PR. Nothing offers it until the registry names ItemFees.
- source: `docs/next-redeploy.md` section 5, step 13 (the order the Sepolia case went live in)
- choice: case
  - day*: On the day, after the registry PR — ItemFees, the case item switched off, its fee, the registry naming ItemFees, then the item switched on.
  - later: Later — Nothing offers the case until the registry names ItemFees.
### When to lock Words’ raisers and Rolls’ Staking {#locks}
- who: you
- status: decided
- decided: The owner, 2026-12-22: not on the day.
- source: `docs/next-redeploy.md` section 7 (“Lock Words’ raisers and Rolls’ Staking”); `docs/next-redeploy.md` section 1, decision 4
After `Words.lockRaisers()` and `Rolls.lockStaking()`, a bug in Rolls or Prestige needs a whole-suite redeploy, which on mainnet means new words. The doc says lock only when sure. Choose: not on the day (the default the doc implies), or a date after launch. The same day, /terms drops “until it locks them”.

### Gas sponsorship on mainnet {#paymaster}
- who: you
- status: decided
- decided: The owner, 2026-12-22: no sponsorship. Players pay their own gas for “Move here”.
- source: `docs/next-redeploy.md` section 5, step 1 (the Sepolia paymaster), and section 7 (“The Farcaster mini app on mainnet”, item 2); `docs/web3-runtime-plan.md` section 1, item 1
- choice: sponsor
  - yes: Sponsor “Move here” on mainnet — Only that action asks for sponsorship; each one costs real gas from the CDP account.
  - no*: No sponsorship on mainnet — Players pay their own gas for “Move here”, as for everything else.
On Sepolia, sponsorship cost nothing. On mainnet it is real money from the CDP account. Choose whether “Move here” is sponsored on mainnet, and whether “Coinbase verified user” stays on (it makes Coinbase Wallet fail the whole send for an unverified wallet). Production’s paymaster settings follow this choice at the switch (step 10.3). Left as they are, “Move here” asks the test network’s paymaster to pay for a mainnet call, and Coinbase Wallet fails the whole send.

### The Terms and the Privacy Policy for mainnet {#legal}
- who: you
- status: decided
- decided: The owner, 2026-12-22: closed: no change to the Terms or the Privacy Policy before launch.
- source: `docs/web3-runtime-plan.md` section 6 (“The Terms and the Privacy Policy”); `src/lib/legal.ts`
Decision #96 left two things open for mainnet: counsel on the jackpot (no free way in), and whether to check age, place, or sanctions. The Terms’ beta section goes away by itself at the switch. Decide both before the day.

### The automatic X posts on mainnet {#x-posts}
- who: you
- status: decided
- decided: The owner, 2026-12-22: “auto posts should restart when the game opens”: the X posts and the testers’ Telegram posts. Removing `NEXT_PUBLIC_PRELAUNCH` (step 10.3) does it.
- source: `.claude/rules/shares.md` (the X account; decisions.md #127); `CLAUDE.md` (“The owner’s word first”)
The daily reveal and Mythic word posts go out on their own today, on your word to start on the testnet “as long as it’s clear” they are test $WORD. Decide whether they keep posting on their own once the game is real, and what the first mainnet post says. The testers’ Telegram workflows (`beta-updates.yml` on every production deploy, `beta-pulse.yml` every Friday) name no network and keep running too: keep, change, or stop them.

### New server secrets for mainnet {#secrets}
- who: you
- status: decided
- decided: The owner, 2026-12-22: mainnet keeps both. Each already mixes in the chain’s id, so a draw or a salt from the test build says nothing about mainnet’s.
- source: `docs/web3-runtime-plan.md` section 2 (`SIGNER_DRAW_SECRET`: “Random and permanent”); `docs/next-redeploy.md` section 0, stage 2b (`DICTIONARY_SALT_SECRET`)

Two secrets the server keeps: `SIGNER_DRAW_SECRET` (it decides letter draws) and `DICTIONARY_SALT_SECRET` (it hides which words are held back). Production’s values have served the test build. Decide whether mainnet gets new ones. A new salt must be in `.env.local` before the root (step 4.4) and in Vercel at the switch, never earlier, since the test build still needs the old one.

### A third Founding Partner before the deploy {#third-partner}
- who: you
- status: decided
- decided: The owner, 2026-12-22: the third partner’s 15 words are chosen. All are in the dictionary already, so nothing in the contracts moves; nine more words are held than before.
- source: `src/lib/admin/dictionaryPlan.ts` (`FOUNDING_SETS = 3`); `docs/next-redeploy.md` section 7 (“Staggered Founding Partner collab rollout” and “Pre-mainnet dictionary additions”)
Its name stays in the console and your notes, never here. A set whose words are all in the dictionary already needs only the Sets tab (step 4.3). A new word is different: Words can never take one after the deploy, so it must be in Let’s Have A Word’s list first (Lexigotchi copies that list byte for byte), then in both list PRs (step 2.10), before the seed and the root. That moves the word count, the letter caps, the answer pool, the held counts, and the contracts fingerprint, so settle it well before the day.

## 1. Wallets {#wallets-list}

Each role’s public address, once step 0.2 is decided. Paste each one; the commands below fill in from them. When they are final, Claude writes them into this sheet’s values, so they are fixed for every agent.

### Owner and treasury (the Ledger) {#w-owner}
- who: you
- status: decided
- decided: The owner, 2026-12-22: the same wallet as the test build (step 0.2). Its address is in this sheet’s values.
- source: `docs/next-redeploy.md` “The wallets”

The Ledger’s address (it owns every contract after section 8).

### The deployer {#w-deployer}
- who: you
- status: decided
- decided: The owner, 2026-12-22: a fresh wallet, made that day. Its address is in this sheet’s values.
- source: this sheet, step 0.3
The deployer’s address. It owns nothing after section 8.
### Signer {#w-signer}
- who: you
- status: decided
- decided: The owner, 2026-12-22: the same wallet as the test build (step 0.2). Its address is in this sheet’s values.
- source: `docs/web3-runtime-plan.md` section 2 (`SIGNER_PRIVATE_KEY`, the mint authority)

The signer’s address (it signs messages only and sends nothing).

### Keeper {#w-keeper}
- who: you
- status: decided
- decided: The owner, 2026-12-22: the same wallet as the test build (step 0.2). Its address is in this sheet’s values.
- source: `docs/web3-runtime-plan.md` section 2 (`KEEPER_PRIVATE_KEY`)

The keeper’s address (the daily 00:05 UTC run).

### Price keeper {#w-price}
- who: you
- status: decided
- decided: The owner, 2026-12-22: the same wallet as the test build (step 0.2). Its address is in this sheet’s values.
- source: `docs/web3-runtime-plan.md` section 2 (`PRICE_KEEPER_PRIVATE_KEY`: its own key, never the keeper’s)

The price keeper’s address (a run every five minutes).

### Revenue {#w-revenue}
- who: you
- status: decided
- decided: The owner, 2026-12-22: the same wallet as the test build (step 0.2). Its address is in this sheet’s values.
- source: `docs/next-redeploy.md` “The wallets” (Revenue receives 80% of each Shop sale and the cosmetics royalty)

The revenue wallet’s address (it only receives).

### The relayer {#w-relayer}
- who: you
- status: decided
- decided: The owner, 2026-12-22: the same wallet as the test build (step 0.2). Its address is in this sheet’s values.
- source: `docs/web3-runtime-plan.md` section 2 (`RELAYER_PRIVATE_KEY`: no contract names it)
No contract names the relayer, and its key is in Vercel already. Fund it like the other hot wallets.

### Fund the wallets that send {#w-fund}
- who: you
- status: rehearsed
- source: `docs/web3-runtime-plan.md` section 2 (“Fund it with a little ETH”); `docs/next-redeploy.md` “The wallets” (balances read on chain before the Sepolia day)
**The Ledger, the keeper, the price keeper, and the relayer are all empty on Base** (read on 2026-12-22), so nothing can be sent until this is done. Send Base ETH to five wallets: the deployer, the Ledger, the keeper, the price keeper, and the relayer. Send the pool’s $WORD (step 0.4) to the wallet that seeds it: the deployer. The signer and revenue wallets never send, so they need nothing. In the rehearsal, the suite’s deploy used 21.9M gas, the Shop’s 5.5M, and Letterpress’s 3.1M: well under 0.001 ETH in all at that day’s gas price, so 0.02 ETH is a wide margin for four of them. The relayer gets **0.05 ETH**: it sends every player’s reveal, about 100,000 to 150,000 gas each. Then read the balances. This runs before the day, so the block loads the RPC itself, as step 3.1 does (it needs the key of step 2.14).

```sh label="Read the balances" needs="DEPLOYER LEDGER KEEPER_ADDR PRICE_KEEPER_ADDR RELAYER_ADDR"
export BASE_DEPLOY_RPC_URL="$(grep '^BASE_DEPLOY_RPC_URL=' ~/.paradev/projects/lexigotchi/.env.local | cut -d= -f2-)"
for a in "$DEPLOYER" "$LEDGER" "$KEEPER_ADDR" "$PRICE_KEEPER_ADDR" "$RELAYER_ADDR"; do printf '%s ' "$a"; cast balance --ether "$a" --rpc-url "$BASE_DEPLOY_RPC_URL"; done
```

## 2. Before the day {#prep}

Code and checks that land by PR before the deploy. Claude does them; the owner merges nothing by hand.

### Freeze mainnet’s word tiers {#freeze}
- who: claude
- status: checked
- source: `scripts/freeze-tiers.ts`; `CLAUDE.md` (“Mainnet freezes its tiers at its deploy”, decisions.md #106); PR #629

Done and merged in PR #629: `npm run tiers:freeze -- --network base` on the final 4,382 words, on 2026-12-21. The table holds Common 2,191, Uncommon 1,314, Rare 627, Legendary 200, and Mythic 50. It ran once, before the root is built: the root’s leaves are (word, tier). The frozen tiers are today’s derived tiers, so `npm run derive:contracts` leaves `economy.json` and the root unchanged, and the contracts fingerprint in `docs/next-redeploy.md` does not move. Never run the freeze again: it refuses to overwrite a table. Held words and sets do not touch it. If a word joins the dictionary PR before the deploy, the table is made again from the start (a new run on a fresh branch), never edited: before the merge, the table’s `dictionarySha256` in `src/lib/tierTables/base.v1.ts` must be the dictionary PR’s (step 3.5’s check, after every push to the dictionary PR).

### Run the fork checks against the final contracts {#fork-checks}
- who: claude
- status: draft
- source: `docs/next-redeploy.md` section 7 (word multi-roll, item 1; “The three guards”, item 1); `scripts/word-round-relay-fork-check.ts`; `scripts/round-relay-fork-check.ts`; `scripts/repeg-fork-check.ts`
- expect: Each ends “all N passed”. The word-round check had 34 checks on 2026-12-02 (33 on a run where no letter is raised).

With the final `Rolls.sol` built (`npm run contracts:build`), each script’s header has its commands. They run on a fork of **Base Sepolia**: the two round checks swap the new Rolls code in at Sepolia’s address. `repeg-fork-check.ts` swaps no code, so on that fork it never sees the daily band. On 2026-12-22 it also ran on the rehearsal’s fork of Base mainnet (step 2.9), against the new contracts: with $WORD 30% down at once, the pack’s price stopped at exactly 25% over the day’s start. In the word-round check, “the deployed Rolls had no commitWordRolls before the swap” looks for the two-argument selector, which no Rolls has had since `maxPrice` (decisions.md #118), so it passes whatever the code: the checks after the swap are the ones that prove it.

### The price keeper’s averaged price {#twap-build}
- who: claude
- status: decided
- decided: The owner, 2026-12-22: not before launch (step 0.6).
- source: this sheet, step 0.6; `docs/next-redeploy.md` section 7 (“Open from the fourteenth audit pass”)

Only if step 0.6 chooses an averaged price or a hold rule: build it, with `scripts/repeg-fork-check.ts` run on a fork afterwards.

### Every production migration is applied {#migrations}
- who: you
- status: draft
- source: `CLAUDE.md` (“Jake runs production migrations”); `docs/web3-runtime-plan.md` section 3

Mainnet uses the same production database: its tables keep each network’s rows apart by a `chain_id` column (`src/lib/db/schema.ts`). Run `npm run db:migrate` from an up-to-date main in your checkout; the console’s System tab lists what production has applied.

### The registry branch, with the claim ladder on {#reg-branch}
- who: claude
- status: draft
- source: `docs/next-redeploy.md` section 7 (“The operator console on mainnet”: the root refuses until `config/deployments.json` says `"claimTiers": true`)

Claude makes the registry PR’s branch at `~/.paradev/worktrees/lexigotchi/registry-mainnet`, from main once the dictionary PR and the tier freeze are in (step 3.5), sets `"claimTiers": true` in `config/deployments.json` with no addresses yet, and links `.env.local` and the main checkout’s `node_modules` into it, so `npm run sets` runs there (step 4.4). Never run `npm ci` in it: through the link, npm would empty the main checkout’s `node_modules`. The reserve root takes its leaf format from that file.

### Prepare the switch PR {#switch-pr}
- who: claude
- status: draft
- source: `docs/web3-runtime-plan.md` section 6 and “Player docs at launch”; `docs/next-redeploy.md` section 7 (“The three guards”, item 4)

PR #637 (draft): everything that changes at the switch except the addresses. Its address test fails until the registry’s addresses are in `docs-site/contracts.mdx`. These player-docs pages describe the test build and do not switch by themselves: `docs-site/index.mdx`, `docs-site/earning.mdx`, `docs-site/sets.mdx`, `docs-site/profile.mdx` (“Move here” is not free on mainnet), `docs-site/faq.mdx`, `docs-site/contracts.mdx` (its Base Sepolia table becomes the mainnet one, and its Words section gains both claim forms with `maxFee` and the 25% band), `docs-site/shop.mdx`, `docs-site/quickstart.mdx`, and `docs-site/showcase-and-swap.mdx`. `tests/next-redeploy.test.ts` checks only Sepolia explorer links in `contracts.mdx`, so the PR teaches it the mainnet ones. If Letterpress launches on the day, the docs’ letter total says 66,607 (`docs-site/letters.mdx`, `docs-site/faq.mdx`); if not, 65,730. Both are the dictionary PR’s numbers (step 2.10).

### The achievements route reads mainnet {#achievements}
- who: claude
- status: checked
- source: `src/app/api/achievements/route.ts`; `src/lib/onchain/network.ts` (`easIndexer`); PR #627

It named the Base Sepolia indexer and registry outright, so it would show Sepolia’s badges on mainnet. PR #627 makes it follow the network, like the rest of the app, and it can merge before the day: nothing changes on the test build. On mainnet, badges stay hidden until the achievements schema is registered there and its id is in `config/deployments.json` (optional): until then the route answers “not configured”, never “no badges”.

### Correct the facts the docs have wrong {#stale-docs}
- who: claude
- status: checked
- source: `docs/web3-runtime-plan.md` sections 4, 5, and “Player docs at launch”; `docs/next-redeploy.md` sections 2 and 7; `contracts/script/Deploy.s.sol`; `contracts/src/Rolls.sol`; PRs #628 and #630

Read from the code on 2026-12-07, and wrong in the docs. PR #628 corrects them, each checked against the code on 2026-12-21: the deploy sends 41 transactions at its defaults and 50 with the runbook’s settings (counted, then run on a local chain: 21.35M and 21.86M gas), not 38 and 17.2M; mainnet has up to 14 owned contracts (not ten); the price keeper has its own five-minute cron and key and is not a keeper job, so a price set by hand holds only once that contract’s `setPriceKeeper(address(0))` is sent; seven player-docs pages speak of the test network (five name Base Sepolia); `commitWordRolls` takes a third argument, `maxPrice`; and `repeg-fork-check.ts` refused any chain but Base Sepolia (it takes Base too since 2026-12-22, step 2.2). It also says `Deploy.s.sol` requires `DICTIONARY_ROOT`. PR #630 corrects the one player page that names the Words collection wrongly: it is “Lexigotchi Words” (`LEXIWORD`). Both can merge before the day.

### Rehearse this sheet on a fork of Base mainnet {#rehearse}
- who: claude
- status: rehearsed
- source: `docs/mainnet-run-sheet/rehearse.mjs`; `docs/next-redeploy.md` section 7 (“A run sheet before the mainnet deploy”: “Rehearse every command on a fork of the network before handing it over”)

Done on 2026-12-22, on the dictionary PR’s branch with the tier freeze and the Shop’s fixes: `node docs/mainnet-run-sheet/rehearse.mjs --checkout <a throwaway worktree>`. It takes each block from this file, as the page writes it, and runs it in order against a local fork of Base mainnet, with a throwaway deployer key, a throwaway seed, and the Ledger’s address unlocked. The suite sent 50 transactions and the Shop 5, every step that could send twice sent nothing the second time, and step 9.1 passed 89 of 89 with Letterpress and 86 of 86 without it.

On the same fork, beyond the blocks:

- Three Shop purchases from a plain wallet, each at the node’s own gas estimate, left no USDC waiting: revenue got 80%, and the rest became $WORD for the pool.
- The whole gift list (step 11.11) went out in one `mintGift`, and each wallet on it holds the face.
- The price keeper moved every price, waited out its cooldown, and held the 25% day band.
- The first `resolve` revealed the chain’s first word.

What a fork can’t show: the Ledger’s own screen, the console (the price lines and the held sets), the real root, Vercel, Basescan, and Farcaster. **Run it again if a contract, a deploy script, or a block here changes before the day.**

### The two list PRs are ready {#dict-ready}
- who: claude
- status: checked
- source: `docs/next-redeploy.md` section 7 (“Pre-mainnet dictionary additions”); `data/guess_words_clean.ts`; `contracts/config/economy.json`; `src/lib/launchCounts.ts`
- expect: Each says `CLEAN` (`gh pr view <n> --json mergeStateStatus`), and the full suite fails only as main does.
Two held PRs add three words to the Dictionary (4,379 → 4,382). This repository’s dictionary PR (#613) vendors the list and moves the numbers: answer pool V3, 65,730 letter caps, 877 Letterpress caps, and 322 words held at launch. Let’s Have A Word’s list PR (starl3xx/lets-have-a-word#343) adds the same three words there. This repository’s PR merged on 2026-12-22 (step 3.5). Let’s Have A Word’s waits for round 41 to end (step 10.6). Base Sepolia’s Words holds the 4,379-word root, and Let’s Have A Word has no gate for new words in a live round. Claude keeps both up to date with main and checks them again on the morning of the day.

### The builder code from the Farcaster wallet, proved on the test build {#fc-builder}
- who: you
- status: draft
- source: `docs/next-redeploy.md` section 7 (“The Farcaster mini app on mainnet”, item 1); `src/lib/onchain/builderCode.ts`
- expect: Its input data on Base Sepolia’s explorer ends with `…0b0080218021…8021`.
The Farcaster wallet drops the optional builder-code capability, so every call carries the code in its calldata too. Before the day, send one free daily letter or one pack from the Farcaster app on your phone and tell Claude, who reads it on the explorer.

### The first Founding Partner’s reveal is ready {#fp1-prep}
- who: you
- status: draft
- source: `docs/next-redeploy.md` section 7 (“Staggered Founding Partner collab rollout”, items 1 to 3); `src/lib/sets/firstDay.ts`; `src/components/landing/LandingPage.tsx`
Founding Partner #1 is revealed shortly after Opening Night, not at it, with a 48-hour countdown (step 11.12), so players have two days to open packs and trade letters first. Its 24-hour Day-1 gate opens when the countdown ends, and the set opens to all 24 hours after that. Founding Partner #2 stays locked in the Dictionary on Opening Night and follows about a week later. The landing page already says the set reveals “shortly after launch” (#622). Before the day, the set’s first-day gate is chosen. A `token` gate reads `balanceOf` on Base mainnet only, so a collection on Ethereum needs its holders snapshotted into the set’s `allowlist` gate right before the reveal, or Ethereum support in `firstDay.ts` first.

### Credit late play before the beta snapshot closes {#beta-backfill}
- who: you
- status: checked
- source: `src/lib/db/betaCampaign.ts` (`evaluateBetaProfile` credits a step only when it runs, and credits nothing after the cutoff); `src/app/api/admin/beta-snapshot/route.ts` (the backfill refuses after the cutoff with `campaign_closed`); `src/components/admin/tabs/BetaSnapshotCard.tsx`
- warn: After December 21, 23:59:59 UTC, nothing credits a step, and the backfill refuses.
- expect: “Scanned N profiles. M qualified so far.” If it says “Backfill failed”, press it again: each profile it finished is saved.

A tester’s steps count only when their checklist is evaluated: when they open it in the game, or when this backfill runs. No scheduled job does it. In the console’s Players tab, press “Backfill Sepolia players” once early and again shortly before the cutoff (23:30 UTC, say), so a tester who finished without opening the checklist again still gets the Holidays 2026 face. The request has a 60-second limit. Step 10.1 saves the list after the cutoff.

### An RPC key the terminal can use {#deploy-rpc}
- who: you
- status: decided
- decided: The owner, 2026-12-22: the key is made and answers `8453` from a terminal.
- source: `docs/web3-runtime-plan.md` section 4, step 2; `src/lib/onchain/transport.ts` (the app sends its `Origin` to its key)
- expect: `8453`.
- warn: This key answers anyone who has it. Keep it only in `.env.local`, never in Vercel, and delete it in Alchemy after the day.

The app’s Alchemy key answers only requests from Lexigotchi’s site. A terminal is not the site, and `forge` has no way to say otherwise, so with that key every command of the day fails with a 403 (found in the rehearsal of 2026-12-22). In Alchemy, make a second app on Base mainnet with no allowlist, and add its address to `.env.local` as `BASE_DEPLOY_RPC_URL=…`. Nothing else reads that name. Then check it:

```sh label="Check" needs=""
cast chain-id --rpc-url "$(grep '^BASE_DEPLOY_RPC_URL=' ~/.paradev/projects/lexigotchi/.env.local | cut -d= -f2-)"
```

## 3. Get ready {#ready}

On the day, in your own Terminal window. Run every later step in that same window, not through Claude Code’s `!` (each `!` starts a fresh shell and loses what this section sets).

### The Base RPC in this terminal {#rpc}
- who: you
- status: rehearsed
- source: this sheet, step 2.14 (`BASE_DEPLOY_RPC_URL` in `.env.local`)
- expect: `8453`. The RPC’s address never shows: it holds an API key. “Unspecified origin not on whitelist” means it is the app’s own key: make the one of step 2.14.

It reads the address from your `.env.local` without printing it.

```sh label="Run" needs=""
export BASE_DEPLOY_RPC_URL="$(grep '^BASE_DEPLOY_RPC_URL=' ~/.paradev/projects/lexigotchi/.env.local | cut -d= -f2-)"
cast chain-id --rpc-url "$BASE_DEPLOY_RPC_URL"
```

### The deployer’s key option {#key}
- who: you
- status: draft
- source: the Sepolia run sheet of 2026-12-02 (its step 0.3); `docs/next-redeploy.md` “The wallets”
- expect: The deployer’s address from step 1.2. Any other address would become the first owner of every contract: stop.

Set `DEP` once in this terminal. Every command that sends adds it. For a hot deployer, it is the cast signing option your own notes give for that wallet. Never paste a key in chat.

```sh label="A hot deployer (replace the words in quotes with the option from your notes)" needs=""
DEP=("the cast signing option from your notes")
```

```sh label="Or, if the Ledger sends everything (step 0.3)" needs=""
DEP=(--ledger)
```

```sh label="Check" needs=""
cast wallet address "${DEP[@]}"
```

### The Ledger is ready {#ledger}
- who: you
- status: draft
- source: `docs/next-redeploy.md` “The wallets” (“After step 4b, every Owner call signs with the Ledger”)
- expect: The Ledger’s address from step 1.1. If it prints another, it is Ledger Live account n: run `LEDGER_ARGS=(--ledger --mnemonic-derivation-path "m/44'/60'/n'/0/0")` with your n, and this block again. Every later Ledger command reads `LEDGER_ARGS`. If the Ledger sends everything (step 0.3), also run `DEP=("${LEDGER_ARGS[@]}")`.

Unlock it, open the Ethereum app, and turn on “Blind signing” in the app’s settings.

```sh label="Check" needs=""
[ -n "${LEDGER_ARGS[*]}" ] || LEDGER_ARGS=(--ledger)
cast wallet address "${LEDGER_ARGS[@]}"
```

### Stop here if any of these is still open {#gate}
- who: read
- status: rehearsed
- source: this sheet, steps 0.4, 1.8, 2.14, and 4.3 (the three things the rehearsal of 2026-12-22 found)
- expect: Seven lines, each with ✓. A ✗ means the deploy would stop partway: fix that line first.

The rehearsal found three things that would have stopped the day: an RPC key that refuses a terminal (step 2.14), empty wallets (step 1.8), and no held words for mainnet (step 4.3). This reads the first two. The third has its own stop, at the root: step 4.4 must say 322 words.

```sh label="Check" needs="RPC DEPLOYER LEDGER KEEPER_ADDR PRICE_KEEPER_ADDR RELAYER_ADDR WORD_TOKEN_ADDR POOL_SEED_WEI"
enough() { if [ -n "$2" ] && [ "$(echo "$2 >= $3" | bc)" = 1 ]; then echo "✓ $1"; else echo "✗ $1: has ${2:-an unread balance}, needs $3"; fi; }
if [ "$(cast chain-id --rpc-url "$RPC" 2>/dev/null)" = 8453 ]; then echo "✓ The RPC answers this terminal"; else echo "✗ The RPC refuses this terminal, or is not Base mainnet: step 2.14"; fi
for w in "Deployer:$DEPLOYER" "Ledger:$LEDGER" "Keeper:$KEEPER_ADDR" "Price keeper:$PRICE_KEEPER_ADDR" "Relayer:$RELAYER_ADDR"; do enough "${w%%:*} has at least 0.005 ETH (in wei)" "$(cast balance "${w#*:}" --rpc-url "$RPC" 2>/dev/null)" 5000000000000000; done
enough "The deployer holds the pool’s \$WORD" "$(cast call "$WORD_TOKEN_ADDR" 'balanceOf(address)(uint256)' "$DEPLOYER" --rpc-url "$RPC" 2>/dev/null | awk '{print $1}')" "$POOL_SEED_WEI"
```

### Merge the dictionary PR, then the tier freeze {#dict-merge}
- who: claude
- status: decided
- decided: The owner, 2026-12-22: “yes you can merge those two”. Both merged that day (UTC 2026-12-23): #613, then #629, after the check said the table matches the 4,382 words. The rest of this step is the record of how.
- source: `docs/next-redeploy.md` section 7 (“Pre-mainnet dictionary additions”); this sheet, steps 2.1 and 2.10
- expect: Before #629 merges, the check prints “the table matches the dictionary: 4382 words”. Then both merge, and main’s `contracts/config/economy.json` says 4,382 words.
- warn: Only after the beta snapshot closes (December 21, 23:59 UTC). From this merge until the switch, the test build answers every claim with `dictionary_mismatch`, because its Words holds the 4,379-word root.
On the owner’s word on the day, Claude merges the dictionary PR (#613), then the tier freeze PR (#629, step 2.1). This repository does not delete a merged branch, so #629’s base stays the dictionary PR’s branch: before merging it, Claude runs `gh pr edit 629 --base main` and waits until `gh pr view 629 --json mergeStateStatus` says `CLEAN` (a simulated squash merge of #613, then #629, was clean on 2026-12-21, in either order with #627, #628, and #630). That holds only for #613’s head of that day: after every push to #613, Claude merges `feat/dictionary-paxos` into #629’s branch (never a force-push), runs the simulation again, runs the check below on #629’s branch, and reads Bugbot on both. A clean merge does not prove the table is for the new word list: if the check says “STALE”, the table is made again from the start (step 2.1), never edited. Claude runs the check once more on #629’s head just before merging it. Each is a squash merge with a message written by hand, never GitHub’s default, which pastes in every commit message on the branch (the tier freeze PR’s branch carries the dictionary PR’s commits too). Each merge redeploys production, which still runs the test build. Let’s Have A Word’s list PR waits for its own step (10.6).

```sh label="Is the frozen table for this word list? (from a checkout of #629’s branch)"
npx tsx -e 'import { createHash } from "node:crypto"; import { WORDS } from "./src/lib/dictionary"; import { TIER_TABLE_V1 as t } from "./src/lib/tierTables/base.v1"; const h = createHash("sha256").update(WORDS.join("\n")).digest("hex"); console.log(h === t.dictionarySha256 ? "the table matches the dictionary: " + WORDS.length + " words" : "STALE: the table holds " + t.dictionarySize + " words, the dictionary " + WORDS.length)'
```

### Pull main {#pull}
- who: you
- status: checked
- source: `contracts/config/economy.json` (read on the dictionary PR’s branch 2026-12-17: 65,730 letter caps, 877 Letterpress caps, 4,382 words)
- expect: The last commits include the dictionary PR and the tier freeze (step 3.5), then `65730`, `877`, and `4382`. If it prints `4379`, the dictionary PR is not in: stop. Another session may have left this checkout on its own branch: the command stops if it isn’t on main.

```sh label="Run" needs=""
cd ~/.paradev/projects/lexigotchi && if [ "$(git branch --show-current)" = main ]; then git pull --ff-only && git log --oneline -4 && jq '([.caps[]]|add), ([.forgeCaps[]]|add), .wordCount' contracts/config/economy.json; else echo "Stop: this checkout is on $(git branch --show-current), not main. Switch it to main first."; fi
```

## 4. Seed and root {#seedroot}

The two values the deploy takes and can never change: the answer chain’s head and the dictionary’s root.

### Generate the mainnet answer seed {#seed}
- who: you
- status: rehearsed
- source: `docs/web3-runtime-plan.md` section 2 (“Answer seed”); `scripts/generate-answer-chain.ts`; `CLAUDE.md` (“never print the seed”)
- expect: It prints `answerPool: "v3"` and 4,382 days. If it says `v2` or 4,379, the dictionary PR is not in: stop.
- input: V2_HEAD | Paste the head (the 0x… after ANSWERCHAIN_HEAD=). It’s public.

A new file name: never `--force` over a seed file. Whoever holds the seed wins every future jackpot, and losing it ends the jackpot.

```sh label="Run" needs=""
cd ~/.paradev/projects/lexigotchi
npm run answerchain:generate -- --new-seed --out contracts/answer-chain.base-v3-seed.secret.json
```

### Back up the seed file offline {#backup}
- who: you
- status: draft
- source: `docs/web3-runtime-plan.md` section 2 (“Back up the file offline and the seed on paper”)

`contracts/answer-chain.base-v3-seed.secret.json` is the only copy of the schedule. Copy it to offline storage and the seed to paper now. Never paste the seed in chat.

### The held sets are in the database for mainnet {#import}
- who: claude
- status: checked
- source: `src/lib/db/sets.ts` (`replaceDrafts`); `src/lib/launchCounts.ts`; `docs/next-redeploy.md` section 7 (“The operator console on mainnet”); this sheet, step 0.5
- expect: 18 sets for chain 8453: 14 themed sets with 280 words and 4 sponsor reserves with 42, so 322 held words, by tier as `LAUNCH_HELD_BY_TIER` says.
- warn: A root built while the database holds no set for mainnet holds back nothing, and every held word could be claimed from the first block. That was the state until this step ran.

Done on 2026-12-22, on the owner’s word, through the app’s own import: the test game’s 16 sets were copied from Base Sepolia’s rows to mainnet’s, with two reserves added. Sepolia’s sets are unchanged. Tick this once Claude has read the counts again on the day, right before the root. To change a set before then, open the console as the mainnet build on your own computer (`NEXT_PUBLIC_CHAIN_ID=8453 npm run dev`, then `/admin/sets`), and tell Claude: the counts on this page, in the docs, and on the landing page move with it.

### Build the reserve root {#root}
- who: you
- status: draft
- source: `docs/next-redeploy.md` section 7 (“The operator console on mainnet”); `scripts/sets.ts`
- expect: `status` lists the sets held for chain 8453. With no suite on mainnet yet, `reserve` says `no suite on this network yet`, prints `DICTIONARY_ROOT=0x…`, and says it holds back 322 words in all (step 4.3’s count). **Any other number: stop**, and deploy nothing with that root.
- warn: It writes the root’s row to the production database: that is expected, and it is why the rehearsal never runs it.
- input: ROOT | Paste the root (the 0x… after “DICTIONARY_ROOT=”).

From the registry branch (step 2.5), whose `config/deployments.json` says `"claimTiers": true`: the root takes its leaf format from that file. The tiers must be frozen first (step 2.1).

```sh label="Run" needs=""
cd ~/.paradev/worktrees/lexigotchi/registry-mainnet &&
{ [ -e node_modules ] || ln -s ~/.paradev/projects/lexigotchi/node_modules node_modules; } &&
NEXT_PUBLIC_CHAIN_ID=8453 npm run sets -- status &&
NEXT_PUBLIC_CHAIN_ID=8453 npm run sets -- reserve
```

## 5. Deploy the suite {#deploy}

`Deploy.s.sol` from the deployer: 11 contracts and about 50 transactions.

### The five prices at today’s $WORD price {#prices}
- who: you
- status: draft
- source: `docs/web3-runtime-plan.md` section 4, step 1 (the console’s Launch tab converts the USD ladder at the live price); `contracts/script/Deploy.s.sol` (`PACK_PRICE`, `ROLL_PRICE`, `CLAIM_PRICE`, `SNACK_PRICE`, `PRESTIGE_FEE`)
- paste: prices
- expect: “5 of 5 prices found”. The dry run and the deploy carry them from here, and step 9.1 checks them onchain.
- warn: Without them the script uses its defaults, priced at an old constant. The price keeper can move a price at most 25% a day, so a wrong start takes days to correct.

In the console’s Launch tab, copy the five price lines (`export PACK_PRICE=…` to `export PRESTIGE_FEE=…`) into the box below, not into the terminal: each line ends in a `#` note, which zsh would run as part of the command.

### Dry run {#dry}
- who: deployer
- status: rehearsed
- source: `contracts/script/Deploy.s.sol` (its settings; it makes the deployer the first owner of all 10 owned contracts); `docs/next-redeploy.md` section 4, step 2 (the Sepolia deploy’s settings)
- expect: A simulation with no errors: 11 contracts, then the owner calls. The script counts 41 transactions at its defaults, plus 1 for the bounty carve, 3 for the metadata links, and 5 for the price keeper: 50.

Simulates the deploy; sends nothing.

```sh label="Run" needs="RPC DEPLOYER LEDGER SIGNER_ADDR KEEPER_ADDR PRICE_KEEPER_ADDR WORD_TOKEN_ADDR V2_HEAD ROOT PACK_PRICE ROLL_PRICE CLAIM_PRICE SNACK_PRICE PRESTIGE_FEE"
cd ~/.paradev/projects/lexigotchi/contracts
export TREASURY="$LEDGER" SIGNER="$SIGNER_ADDR" KEEPER="$KEEPER_ADDR" PRICE_KEEPER="$PRICE_KEEPER_ADDR" WORD_TOKEN="$WORD_TOKEN_ADDR"
export ANSWERCHAIN_HEAD="$V2_HEAD" DICTIONARY_ROOT="$ROOT" PRESTIGE_MAX_LEVEL=5 BOUNTY_CARVE_BPS=1500
export PACK_PRICE ROLL_PRICE CLAIM_PRICE SNACK_PRICE PRESTIGE_FEE
export WORDS_URI='https://lexigotchi.fun/api/word/' LETTERS_URI='https://lexigotchi.fun/api/letter/{id}'
export WORDS_CONTRACT_URI='https://lexigotchi.fun/api/collection/words' LETTERS_CONTRACT_URI='https://lexigotchi.fun/api/collection/letters'
if [ -n "${DEP[*]}" ]; then forge script script/Deploy.s.sol:Deploy --rpc-url "$RPC" --sender "$DEPLOYER" "${DEP[@]}"; else echo "Stop: DEP is not set in this terminal. Run step 3.2 here first, then this again."; fi
```

### Deploy {#go}
- who: deployer
- status: rehearsed
- source: `contracts/script/Deploy.s.sol`; `docs/next-redeploy.md` section 4, step 2
- paste: suite
- expect: `== Logs ==` then the 11 addresses, from FeeRouter to SaleFees. Paste the log below: the addresses fill the values panel.

The dry run’s settings and command, with `--broadcast --slow`. The block repeats every setting, so a new terminal sends exactly what the dry run simulated. `--slow` is not optional (the console’s Launch tab): it sends one transaction at a time and waits for each receipt. Without it, `forge` goes on past a rejected transaction, and on the Sepolia rehearsal the rest deployed against a FeeRouter that never existed. The Shop and Letterpress blocks carry it too.

```sh label="Run" needs="RPC DEPLOYER LEDGER SIGNER_ADDR KEEPER_ADDR PRICE_KEEPER_ADDR WORD_TOKEN_ADDR V2_HEAD ROOT PACK_PRICE ROLL_PRICE CLAIM_PRICE SNACK_PRICE PRESTIGE_FEE"
cd ~/.paradev/projects/lexigotchi/contracts
export TREASURY="$LEDGER" SIGNER="$SIGNER_ADDR" KEEPER="$KEEPER_ADDR" PRICE_KEEPER="$PRICE_KEEPER_ADDR" WORD_TOKEN="$WORD_TOKEN_ADDR"
export ANSWERCHAIN_HEAD="$V2_HEAD" DICTIONARY_ROOT="$ROOT" PRESTIGE_MAX_LEVEL=5 BOUNTY_CARVE_BPS=1500
export PACK_PRICE ROLL_PRICE CLAIM_PRICE SNACK_PRICE PRESTIGE_FEE
export WORDS_URI='https://lexigotchi.fun/api/word/' LETTERS_URI='https://lexigotchi.fun/api/letter/{id}'
export WORDS_CONTRACT_URI='https://lexigotchi.fun/api/collection/words' LETTERS_CONTRACT_URI='https://lexigotchi.fun/api/collection/letters'
if [ -n "${DEP[*]}" ]; then forge script script/Deploy.s.sol:Deploy --rpc-url "$RPC" --sender "$DEPLOYER" "${DEP[@]}" --broadcast --slow; else echo "Stop: DEP is not set in this terminal. Run step 3.2 here first, then this again."; fi
```

### Verify the contracts on Basescan {#verify}
- who: claude
- status: draft
- source: `docs/web3-runtime-plan.md` section 4, step 2 (`--verify`)

Claude verifies the 11 contracts from the broadcast’s record, so Basescan shows their source.

## 6. The Shop and Letterpress {#shop-deploy}

Each only if section 0 chose it for the day, and both before the handover: each script makes an owner call on the FeeRouter, which the deployer still owns. Cosmetics comes only with the Shop’s deploy, and the Holidays 2026 gift is a Cosmetics token.

### Dry run the Shop {#shop-dry}
- who: deployer
- status: rehearsed
- source: `contracts/script/DeployShop.s.sol` (it refuses any chain but 8453, deploys the swap adapter, Cosmetics, and the Shop, and with `REGISTER` makes the Shop a FeeRouter collector); `docs/web3-runtime-plan.md` “The Shop”
- only-if: shop=day
- expect: A simulation with no errors and 5 transactions. `REGISTER` needs the sender to own the FeeRouter, so this runs before the handover (section 8).

`SHOP_OWNER` is the Ledger, so the Shop and Cosmetics need no handover later.

```sh label="Run" needs="RPC DEPLOYER LEDGER FEE_ROUTER_ADDR LETTERS_ADDR REVENUE_ADDR"
cd ~/.paradev/projects/lexigotchi/contracts
export FEE_ROUTER="$FEE_ROUTER_ADDR" LETTERS="$LETTERS_ADDR" REVENUE_WALLET="$REVENUE_ADDR" SHOP_OWNER="$LEDGER" REGISTER=true
export COSMETICS_URI='https://lexigotchi.fun/api/cosmetic/{id}' COSMETICS_CONTRACT_URI='https://lexigotchi.fun/api/collection/cosmetics'
if [ -n "${DEP[*]}" ]; then forge script script/DeployShop.s.sol:DeployShop --rpc-url "$RPC" --sender "$DEPLOYER" "${DEP[@]}"; else echo "Stop: DEP is not set in this terminal. Run step 3.2 here first, then this again."; fi
```

### Deploy the Shop {#shop-go}
- who: deployer
- status: rehearsed
- source: `contracts/script/DeployShop.s.sol`
- only-if: shop=day
- paste: shop
- expect: The three addresses: UniV4UsdcWordAdapter, Cosmetics, and Shop. The Shop deploys with no items. The game shows it once the registry names it (step 10.4).

```sh label="Run" needs="RPC DEPLOYER LEDGER FEE_ROUTER_ADDR LETTERS_ADDR REVENUE_ADDR"
cd ~/.paradev/projects/lexigotchi/contracts
export FEE_ROUTER="$FEE_ROUTER_ADDR" LETTERS="$LETTERS_ADDR" REVENUE_WALLET="$REVENUE_ADDR" SHOP_OWNER="$LEDGER" REGISTER=true
export COSMETICS_URI='https://lexigotchi.fun/api/cosmetic/{id}' COSMETICS_CONTRACT_URI='https://lexigotchi.fun/api/collection/cosmetics'
if [ -n "${DEP[*]}" ]; then forge script script/DeployShop.s.sol:DeployShop --rpc-url "$RPC" --sender "$DEPLOYER" "${DEP[@]}" --broadcast --slow; else echo "Stop: DEP is not set in this terminal. Run step 3.2 here first, then this again."; fi
```

### Dry run Letterpress {#press-dry}
- who: deployer
- status: rehearsed
- source: `contracts/script/DeployLetterpress.s.sol` (with `WIRE=true` it also makes Letterpress a FeeRouter collector and calls `Letters.setForger`); `docs/next-redeploy.md` “The letters” and section 7 (“Letterpress launch”)
- only-if: letterpress=day
- expect: A simulation with no errors: the deploy, `setCollector`, and `setForger`. `setForger` names a contract only once, ever: the dry run is where a wrong address would show.

`LETTERPRESS_OWNER` is the Ledger, so Letterpress needs no handover later. It is wired here, before the registry names it (step 10.4): with the address named and no wiring, a player could pay for a press that never reveals.

```sh label="Run" needs="RPC DEPLOYER LEDGER SIGNER_ADDR FEE_ROUTER_ADDR LETTERS_ADDR"
cd ~/.paradev/projects/lexigotchi/contracts
export FEE_ROUTER="$FEE_ROUTER_ADDR" LETTERS="$LETTERS_ADDR" SIGNER="$SIGNER_ADDR" LETTERPRESS_OWNER="$LEDGER" WIRE=true
if [ -n "${DEP[*]}" ]; then forge script script/DeployLetterpress.s.sol:DeployLetterpress --rpc-url "$RPC" --sender "$DEPLOYER" "${DEP[@]}"; else echo "Stop: DEP is not set in this terminal. Run step 3.2 here first, then this again."; fi
```

### Deploy and wire Letterpress {#press-go}
- who: deployer
- status: rehearsed
- source: `contracts/script/DeployLetterpress.s.sol`
- only-if: letterpress=day
- paste: press
- expect: `Letterpress 0x…`, then its owner (the Ledger) and signer. Step 9.1 checks that `Letters.forger()` names it.

```sh label="Run" needs="RPC DEPLOYER LEDGER SIGNER_ADDR FEE_ROUTER_ADDR LETTERS_ADDR"
cd ~/.paradev/projects/lexigotchi/contracts
export FEE_ROUTER="$FEE_ROUTER_ADDR" LETTERS="$LETTERS_ADDR" SIGNER="$SIGNER_ADDR" LETTERPRESS_OWNER="$LEDGER" WIRE=true
if [ -n "${DEP[*]}" ]; then forge script script/DeployLetterpress.s.sol:DeployLetterpress --rpc-url "$RPC" --sender "$DEPLOYER" "${DEP[@]}" --broadcast --slow; else echo "Stop: DEP is not set in this terminal. Run step 3.2 here first, then this again."; fi
```

## 7. Seed the Rewards Pool {#seed-pool}

Real $WORD from the deployer into the pool, while the deployer still owns the FeeRouter.

### Read the pool and the deployer’s $WORD {#pool-read}
- who: read
- status: rehearsed
- source: `contracts/src/FeeRouter.sol` (`poolBalance`); this sheet, step 0.4
- expect: The pool holds `0`, and the deployer holds at least the seed from step 0.4.

```sh label="Read" needs="RPC FEE_ROUTER_ADDR WORD_TOKEN_ADDR DEPLOYER"
cast call "$FEE_ROUTER_ADDR" 'poolBalance()(uint256)' --rpc-url "$RPC"
cast call "$WORD_TOKEN_ADDR" 'balanceOf(address)(uint256)' "$DEPLOYER" --rpc-url "$RPC"
```

### Approve and seed {#pool-go}
- who: deployer
- status: rehearsed
- source: `contracts/src/FeeRouter.sol` (`seed(uint8 bucket, uint256 amount)`: owner only; it pulls the $WORD with `safeTransferFrom`, so the approve comes first; bucket 0 is the Rewards Pool); `docs/next-redeploy.md` section 4, step 4 (the Sepolia seed)
- expect: Two transactions. Then the pool holds the seed exactly.
- warn: It sends nothing if the pool already holds anything, so it can never seed twice.

```sh label="Run" needs="RPC FEE_ROUTER_ADDR WORD_TOKEN_ADDR POOL_SEED_WEI"
if [ -z "${DEP[*]}" ]; then echo "Stop: DEP is not set in this terminal. Run step 3.2 here first."; elif [ "$(cast call "$FEE_ROUTER_ADDR" 'poolBalance()(uint256)' --rpc-url "$RPC" | awk '{print $1}')" != 0 ]; then echo "Stop: the pool already holds \$WORD. It was seeded."; else cast send "$WORD_TOKEN_ADDR" 'approve(address,uint256)' "$FEE_ROUTER_ADDR" "$POOL_SEED_WEI" --rpc-url "$RPC" "${DEP[@]}" && cast send "$FEE_ROUTER_ADDR" 'seed(uint8,uint256)' 0 "$POOL_SEED_WEI" --rpc-url "$RPC" "${DEP[@]}"; fi
```

## 8. Hand over to the Ledger {#handover}

Only if the deployer is a hot wallet (step 0.3). The ten suite contracts move to the Ledger in two steps each.

### Offer each contract to the Ledger {#transfer}
- who: deployer
- status: rehearsed
- source: `contracts/README.md` (`transferOwnership` → `acceptOwnership`); `src/lib/admin/contracts.ts` (the console’s handover list); `docs/next-redeploy.md` section 4, step 4b
- only-if: deployer=hot
- expect: Up to 10 transactions. A contract already offered to the Ledger is skipped, so it is safe to run again.

```sh label="Run" needs="RPC DEPLOYER LEDGER FEE_ROUTER_ADDR LETTERS_ADDR WORDS_ADDR ROLLS_ADDR STAKING_ADDR PRESTIGE_ADDR ANSWER_CHAIN_ADDR JACKPOT_ADDR YIELD_ADDR BOUNTY_ADDR"
if [ -z "${DEP[*]}" ]; then echo "Stop: DEP is not set in this terminal. Run step 3.2 here first."; else for a in "$FEE_ROUTER_ADDR" "$LETTERS_ADDR" "$WORDS_ADDR" "$ROLLS_ADDR" "$STAKING_ADDR" "$PRESTIGE_ADDR" "$ANSWER_CHAIN_ADDR" "$JACKPOT_ADDR" "$YIELD_ADDR" "$BOUNTY_ADDR"; do p=$(cast call "$a" 'pendingOwner()(address)' --rpc-url "$RPC"); if [ "$(printf %s "$p" | tr A-F a-f)" = "$(printf %s "$LEDGER" | tr A-F a-f)" ]; then echo "$a already offered"; else cast send "$a" 'transferOwnership(address)' "$LEDGER" --rpc-url "$RPC" "${DEP[@]}" || break; fi; done; fi
```

### Accept each contract on the Ledger {#accept}
- who: ledger
- status: rehearsed
- source: `contracts/README.md`; `docs/next-redeploy.md` section 4, step 4b (the Ledger signed 12 accepts on Sepolia)
- only-if: deployer=hot
- expect: One confirmation on the device for each of the 10 (the rehearsal unlocked the address instead, so the device’s own screen is new on the day). A contract already accepted is skipped.

The console’s `/admin/access` builds the same calls for “Execute in wallet”, if you prefer the browser.

```sh label="Run" needs="RPC LEDGER FEE_ROUTER_ADDR LETTERS_ADDR WORDS_ADDR ROLLS_ADDR STAKING_ADDR PRESTIGE_ADDR ANSWER_CHAIN_ADDR JACKPOT_ADDR YIELD_ADDR BOUNTY_ADDR"
if [ -n "${LEDGER_ARGS[*]}" ]; then for a in "$FEE_ROUTER_ADDR" "$LETTERS_ADDR" "$WORDS_ADDR" "$ROLLS_ADDR" "$STAKING_ADDR" "$PRESTIGE_ADDR" "$ANSWER_CHAIN_ADDR" "$JACKPOT_ADDR" "$YIELD_ADDR" "$BOUNTY_ADDR"; do p=$(cast call "$a" 'pendingOwner()(address)' --rpc-url "$RPC"); if [ "$(printf %s "$p" | tr A-F a-f)" = "$(printf %s "$LEDGER" | tr A-F a-f)" ]; then cast send "$a" 'acceptOwnership()' "${LEDGER_ARGS[@]}" --rpc-url "$RPC" || break; else echo "$a has nothing to accept"; fi; done; else echo "Stop: LEDGER_ARGS is not set in this terminal. Run step 3.3 here first, then this again."; fi
```

## 9. Check everything onchain {#check}

One read-only script for the whole suite, then the registry’s flags against the deployed code.

### Run the checks {#checks}
- who: read
- status: rehearsed
- source: `docs/mainnet-run-sheet/check.sh`; `docs/next-redeploy.md` section 4, step 5 (81 checks on Sepolia)
- expect: Every line ✓ and “0 failed”. The Shop’s lines are skipped only if step 0.7 left the Shop for later; if step 0.8 did the same for Letterpress, one line checks that `forger()` is still empty. An undecided choice, or a deploy chosen for the day with no address on the page, is a failure, never a skip.

```sh label="Run" include="check.sh" needs="RPC LEDGER SIGNER_ADDR KEEPER_ADDR PRICE_KEEPER_ADDR REVENUE_ADDR WORD_TOKEN_ADDR USDC_ADDR V2_HEAD ROOT POOL_SEED_WEI FEE_ROUTER_ADDR LETTERS_ADDR WORDS_ADDR ROLLS_ADDR STAKING_ADDR PRESTIGE_ADDR ANSWER_CHAIN_ADDR JACKPOT_ADDR YIELD_ADDR BOUNTY_ADDR SALE_FEES_ADDR PACK_PRICE ROLL_PRICE CLAIM_PRICE SNACK_PRICE PRESTIGE_FEE" optional="SHOP_ADDR COSMETICS_ADDR LETTERPRESS_ADDR" choices="shop letterpress"
```

### The registry’s flags match the code {#registry-check}
- who: claude
- status: rehearsed
- source: `docs/next-redeploy.md` section 7 (word multi-roll, item 3; “The three guards”, item 2); `scripts/registry-flag-check.ts`
- expect: “all passed”, with all six flags true: `wordsGate`, `claimTiers`, `rollRounds`, `wordRollRounds`, `feeCaps`, and `repegDayCaps`.

On the registry branch, with the new addresses filled in: `npm run registry:check -- --network base --rpc <the Base mainnet RPC>`. It reads the code of Letters, Words, Rolls, Staking, and Prestige; it checks no roles and no Shop.

## 10. Switch the game {#switch}

Production moves from the test build to mainnet in one build. Nothing else merges between the first step here and the registry PR.

### Save the gift list while production still runs the test build {#gift-list}
- who: you
- status: decided
- decided: The owner gave the list on 2026-12-22, and it matches production’s snapshot. It is saved outside this repository.
- source: `src/lib/db/betaCampaign.ts` (the snapshot reads rows for the network production runs); `src/components/admin/tabs/BetaSnapshotCard.tsx`; `docs/next-redeploy.md` section 7 (“Dec 22 Opening Night target”, item 1)
- warn: After the switch, the snapshot reads mainnet and finds nobody. Save the list first, after the snapshot closes (December 21, 23:59 UTC). The backfill (step 2.13) must have run before it closed.

In the console’s Players tab, the beta snapshot builds the `Cosmetics.mintGift(address[], 1001)` batches. Copy them into your own notes: they are players’ wallets, never for this repository or a public place.

### List the Shop’s faces {#shop-items}
- who: ledger
- status: rehearsed
- source: `docs/next-redeploy.md` section 7 (“The Shop opens with the game”); `contracts/src/Shop.sol` (`addItem`); `src/lib/db/schema.ts` (`shopItems`); `src/lib/scenes.ts` (`SHOP_SCENES`)
- only-if: shop=day
- decided: The owner, 2026-12-22: yes to these five faces, 5 USDC each, no limit.
- warn: Another face, price, or limit needs the owner’s word again.
- expect: `itemCount` prints 5. Nobody sees the Shop until the registry PR (step 10.4).

First Claude writes the five `shop_items` rows for the new Shop’s address on chain 8453 (with your go-ahead: it is the production database): 1 Outer Space, 2 Sea Floor, 3 Night Rooftop, 4 Zen Garden, 5 Synthwave. Then the Ledger adds the five items in that order, already on sale. An item with no row never shows on mainnet, but anyone could buy it onchain, so the rows come first. The block sends nothing if the Shop already has an item. The Gondola stays out until you say otherwise, and the case has its own step (11.8).

```sh label="Run" needs="RPC LEDGER SHOP_ADDR"
n=$(cast call "$SHOP_ADDR" 'itemCount()(uint256)' --rpc-url "$RPC"); if [ -z "${LEDGER_ARGS[*]}" ]; then echo "Stop: LEDGER_ARGS is not set in this terminal. Run step 3.3 here first, then this again."; elif [ "$n" != 0 ]; then echo "Stop: itemCount is '$n', not 0. Read the items before adding any."; else for i in 1 2 3 4 5; do cast send "$SHOP_ADDR" 'addItem(uint128,uint64,uint64,uint32,bool)' 5000000 0 0 0 true "${LEDGER_ARGS[@]}" --rpc-url "$RPC" || break; done; cast call "$SHOP_ADDR" 'itemCount()(uint256)' --rpc-url "$RPC"; fi
```

### Vercel’s mainnet settings {#vercel}
- who: claude
- status: decided
- decided: The owner, 2026-12-22: yes, Claude changes these settings, just before the 9:00pm CST merge.
- source: `docs/web3-runtime-plan.md` section 2 (the keys and secrets) and section 5; `CLAUDE.md` (Vercel: a setting reaches only the next build; add a value on standard input, Production only); `src/lib/onchain/network.ts`
- warn: A Vercel setting reaches only the next build. If anything merges after this step and before the registry PR, the live test game runs with mainnet keys and every reveal fails.

**Nothing here for the owner to do.** Claude changes these at about 8:55pm CST, and the live site stays as it is until the merge (step 10.4).

For each: overwrite the value with `printf %s "$v" | npx vercel env add NAME production --force --yes`. A removal is `npx vercel env rm NAME --environment production --confirm-name NAME`: without `--confirm-name` it stops for an answer, and an agent may use it only because the owner approved these removals. The four keys (signer, keeper, price keeper, relayer) stay as they are: mainnet reuses them (step 0.2). The answer chain: `ANSWER_CHAIN_SEED` and `ANSWER_CHAIN_DAYS=4382`. The network: `NEXT_PUBLIC_CHAIN_ID=8453` (or remove it: unset means mainnet) and `NEXT_PUBLIC_RPC_URL`, the Base mainnet RPC (it serves whichever chain is active, and nothing checks that they match). The console: the Ledger in `NEXT_PUBLIC_ADMIN_WALLETS`. The paymaster: remove `NEXT_PUBLIC_PAYMASTER_ENABLED`, because nothing is sponsored (step 0.11). `SIGNER_DRAW_SECRET` and `DICTIONARY_SALT_SECRET` stay as they are (step 0.14). Last, open the game: `npx vercel env rm NEXT_PUBLIC_PRELAUNCH --environment production --confirm-name NEXT_PUBLIC_PRELAUNCH`. While it is set, `/play` and the homepage say “Coming soon”, and no automatic post or reminder goes out. Without it, the next build opens the game and starts them again (step 0.13).

### Merge the registry PR {#registry-pr}
- who: claude
- status: decided
- decided: The owner, 2026-12-22: “we shouldn’t merge until exactly 9pm CST.”
- source: `docs/web3-runtime-plan.md` section 6 (“Cutover”) and “Player docs at launch”; `config/deployments.json`; `src/lib/onchain/gameMode.ts`
- expect: The deploy goes live within minutes. lexigotchi.fun loses its Testnet badge and its “Coming soon”, and `/play` is the game.

At exactly 9:00pm CST, right after the Vercel step: the registry PR (`config/deployments.json` with the 11 addresses, `deployBlock`, `deployedAt`, all six flags true, the roles with `priceKeeper`, the `shop` block if the Shop deployed, and the `letterpress` block if Letterpress did) together with the switch PR’s copy (step 2.6). `answerPool` stays `"v3"`, as the dictionary PR set it and the seed printed (step 4.1): the keeper draws each day’s word from the registry’s pool, so a `"v2"` registry over the v3 chain would stop the first resolve. `registry:check` passes first. The game becomes the real one only when the network and the registry change in the same build.

### The live game is mainnet {#live}
- who: claude
- status: draft
- source: `src/lib/onchain/network.ts`; `src/lib/onchain/gameMode.ts`
- expect: `/play` shows no Testnet badge and reads the new suite. A wallet on Base mainnet sees its real $WORD balance.

Claude opens lexigotchi.fun, `/play`, and the docs, and reads the first price keeper run (step 11.1).

### Let’s Have A Word’s round 42 {#lhaw-42}
- who: you
- status: decided
- decided: The owner, 2026-12-17: “Round 42 in LHAW shouldn’t start until we manually start it so that it can launch alongside Lexigotchi.” Dead day mode holds it from that day.
- source: `docs/next-redeploy.md` section 7 (“Pre-mainnet dictionary additions”); starl3xx/lets-have-a-word#343’s description
- expect: Its `/api/wheel` says 4,382 words before round 42 starts, then round 42 is live.
Round 41 finishes normally, and dead day mode holds round 42 until it is started by hand. Claude merges Let’s Have A Word’s list PR (#343) and waits until its `/api/wheel` says 4,382 words: round 42 draws its answer from the list when it starts, so the list must be live first. Then, in its admin dashboard under Operations, press Start New Round, then Disable Dead Day. If dead day stays on, round 43 never starts by itself. If round 41 is still live on the day, this whole step waits until it ends.

## 11. The first hours {#first-hours}

Once the game runs on mainnet. Each step reads what the new suite did.

### The price keeper’s first runs {#repeg}
- who: claude
- status: draft
- source: `docs/next-redeploy.md` section 5, step 0; section 7 (“The three guards”, item 3)
- expect: Moves toward the live price, then “within the drift threshold”, and `moved` or `in_band`, never `RepegPastDayCap`. “not its priceKeeper” means `PRICE_KEEPER` at deploy was another address: `setPriceKeeper` on each contract fixes it.
Within five minutes of the switch, `/api/cron/repeg` runs on the new suite. Claude reads its log (`npx vercel logs -e production --since <ISO> --until <ISO> --json`, lines starting “repeg:”).

### One of each paid action, from the game {#smoke}
- who: you
- status: draft
- source: `docs/next-redeploy.md` section 7 (“The three guards”, item 3); `docs/web3-runtime-plan.md` section 6 (“smoke-test with a small wallet”)
- expect: Each goes through and shows its result. A round is one approval and one `commitWordRolls`, then one relayed reveal.
From a small wallet on lexigotchi.fun: one pack, one claim, one roll, one wake, and one ascension. Each wallet prompt shows the capped call. Then a round of two letters on a word from a smart wallet and from a plain wallet.

### The first keeper run {#first-keeper}
- who: claude
- status: draft
- source: `docs/next-redeploy.md` section 5, step 5
- expect: `resolve` reveals the new chain’s first answer (a wrong seed stops it), and `yield` opens an epoch paid from the pool seed.
At 00:05 UTC after the switch, Claude reads the keeper’s log.

### The NFT metadata links {#uris}
- who: ledger
- status: draft
- source: `docs/next-redeploy.md` section 5, step 8
Once each route answers 200: `Letters.setURI("https://lexigotchi.fun/api/letter/{id}")`, `Words.setContractURI(...)`, and `Letters.setContractURI(...)`. The console builds all three.

### Look at the NFTs where people see them {#look}
- who: claude
- status: draft
- source: `docs/next-redeploy.md` section 5, step 9
A word and a letter on Basescan and in a wallet, each collection’s picture and banner on a marketplace, and the live card (`npx tsx scripts/live-card-check.mts https://lexigotchi.fun <a held word’s token id>`).

### The paymaster’s mainnet allowlist {#paymaster-list}
- who: you
- status: draft
- source: `docs/next-redeploy.md` section 5, step 1; this sheet, step 0.11
- only-if: sponsor=yes
In the CDP console, Base mainnet: add the new Letters and Words (“All functions”) and $WORD. Only “Move here” asks for sponsorship.

### Clear signing for wallets (ERC-7730) {#erc7730}
- who: claude
- status: draft
- source: `docs/next-redeploy.md` section 7 (word multi-roll, item 5); `contracts/erc7730/README.md`
Fill the mainnet addresses into the drafts in `contracts/erc7730/` and submit them.

### The Collector’s case {#case-day}
- who: ledger
- status: draft
- source: `docs/next-redeploy.md` section 5, step 13; `contracts/script/DeployItemFees.s.sol` (its `REGISTER` defaults to true, so the FeeRouter’s owner, the Ledger by now, sends it)
- only-if: case=day
In this order, so nobody can buy a case they can’t use: ItemFees from the FeeRouter’s owner, the case item switched off and its `shop_items` row, `ItemFees.setFee(<id>, 1000000, 0, true)`, the registry PR naming `itemFees`, then `setActive(<id>, true)` last.

### One pass inside a Farcaster client {#fc-pass}
- who: claude
- status: draft
- source: `docs/next-redeploy.md` section 7 (“The Farcaster mini app on mainnet”, item 3)
- expect: Each works, and one of the session’s sends on Basescan ends with the builder code.
With the owner, in the Farcaster app on a phone, once the registry PR is live: a cast with a `/play` link shows its card and the button opens the game; the wallet connects by itself on Base; the free daily letter; one paid pack (the approval and the commit in one confirmation); save the app, turn on notifications, and see one arrive; a word’s Cast opens the composer with its card; Buy $WORD opens the host’s swap. With a Farcaster wallet that holds no ETH on Base, note what the player is told.

### Coinbase Wallet opens the game as a web page {#cbw-pass}
- who: claude
- status: draft
- source: `docs/next-redeploy.md` section 7 (“The Farcaster mini app on mainnet”, item 4)
- expect: It connects, a pack goes through, and “Move here” behaves as step 0.11 chose.
With the owner: open `/play` in Coinbase Wallet (the former Base App) on a phone. It opens any web app in its own browser, so the game runs as the web there, with Coinbase Wallet’s own connector.

### Send the Holidays 2026 gift to the testers who finished {#gift}
- who: ledger
- status: draft
- source: `src/lib/betaCampaign.ts`; `src/components/admin/tabs/BetaSnapshotCard.tsx`; `src/app/api/admin/beta-snapshot/route.ts`; `contracts/src/Cosmetics.sol` (`mintGift`); `docs/next-redeploy.md` section 7 (“Dec 22 Opening Night target”, items 2 and 3); `tests/faces-not-out-yet.test.ts`
- only-if: shop=day
On Opening Night, from the batches saved in step 10.1: Cosmetics deploys owned by the Ledger (step 6.2), and the Ledger sends each `Cosmetics.mintGift(address[], 1001)` batch of 100. Two traps, read from `contracts/src/Cosmetics.sol`: `mintGift` has no duplicate check, so read one address of a batch first (`balanceOf(address,1001)`) and never send a batch twice; and a contract wallet that does not accept ERC-1155 tokens reverts its whole batch, so simulate each batch with `cast call` from the Ledger’s address before sending it, and leave out any wallet that fails. Then check that the face shows in a qualifying wallet’s picker and at `/api/cosmetic/1001`; a PR takes Holidays 2026 out of `NOT_OUT_YET` and adds the gift-only face to the player docs.

### Reveal the first Founding Partner {#fp1-reveal}
- who: you
- status: draft
- source: `docs/next-redeploy.md` section 7 (“Staggered Founding Partner collab rollout”, item 1)
Shortly after Opening Night, reveal Founding Partner #1 in the Sets tab with its 48-hour countdown (step 2.12). You choose the hour: the landing page says only “shortly after launch”. Its Day-1 gate opens when the countdown ends, and the set opens to all 24 hours later.

## 12. Later {#later}
- later: yes

Not on the day. Each waits for an earlier step or for the owner.

### Lock Words’ raisers and Rolls’ Staking {#lock}
- who: ledger
- status: draft
- source: `docs/next-redeploy.md` section 7 (“Lock Words’ raisers and Rolls’ Staking”); `tests/legal-pages.test.tsx`
`Words.lockRaisers()` and `Rolls.lockStaking()` from the console’s Wiring group, on the date step 0.10 chose. The same day, /terms drops “until it locks them”.

### Publish the answer chain’s head and the dictionary root {#publish-commitments}
- who: claude
- status: draft
- source: `contracts/README.md` “Pre-mainnet checklist” (independent verification)
Both are public onchain from the deploy. A short page or post lets anyone check them.

### Reveal the second Founding Partner {#fp2-reveal}
- who: you
- status: draft
- source: `docs/next-redeploy.md` section 7 (“Staggered Founding Partner collab rollout”, item 2)
About a week after the first: Tuesday or Wednesday, December 29 or 30, or January 5 or 6, as the partner’s calendar allows, with a 48-hour countdown before its 24-hour Day-1 gate.

### The mini app listing’s own fields {#fc-listing}
- who: you
- status: open
- source: `docs/next-redeploy.md` section 7 (“The Farcaster mini app on mainnet”, item 5)
Not needed to launch. The manifest has no screenshots, hero image, tagline, or `og` fields, which a Farcaster client’s page for the app can show; new pictures in a public listing wait for your word. `requiredChains: ["eip155:8453"]` can be added once mainnet is live, never before.
