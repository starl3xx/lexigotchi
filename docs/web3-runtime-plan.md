# Launch runbook: from the Sepolia rehearsal to mainnet (completed 2026-12-22)

> **Completed 2026-12-22:** Lexigotchi is now live on Base mainnet (`config/deployments.json`, chain ID `8453`). This document is preserved as the historical launch runbook.

How Lexigotchi went from rehearsal to real play on Base. Steps marked **(owner)** needed starl3xx:
keys, money, a deploy, or a production database. Everything else landed by PR.

## Historical snapshot (2026-11-21)

- **The game already runs on real contracts** on Base Sepolia (play-money $WORD). Production runs the
  practice game, and flips by itself when the mainnet addresses are committed (`gameMode.ts`).
- **Contracts:** code-complete. No external audit and no legal review (decisions.md #12). The
  second internal audit (`contracts/AUDIT.md`) found four issues, and all are fixed (PRs #96 and #101). 65
  forge tests.
- **App, done:**

  | PR | What |
  |---|---|
  | #94 | Any wallet plays the whole loop: paid packs, and rolls and ascension without Farcaster. |
  | #95 | Reward claims read the database. |
  | #97 | Letter draws are sticky: one valid draw per commit. |
  | #98 | The jackpot schedule comes from one 64-hex seed. |
  | #99 | The keeper runs itself (a daily cron), and the price keeper keeps prices on their USD peg. |
  | Cutover PR | Prototype buttons gone in the chain game; ascension hides while it is off. |

- **Decisions that shape launch:** $WORD only (no ETH swap). Ascension is ON at launch as the word
  ladder (#19, reversing #11); the weekly bounty is on (#11). The owner is one hardware-wallet EOA, with four separate hot keys
  (signer, keeper, price keeper, relayer) and no multisig.

## 1. Rehearse on Sepolia

**Done 2026-11-21** (the second rehearsal, with the owner's go-ahead). The suite was redeployed from
`main` with the throwaway Sepolia keys: 41 transactions from block 61,798,778, carrying the audit fixes
and the 4,584-word dictionary (`config/deployments.base-sepolia.json`). Then a scripted wallet-only
player, with no Farcaster session, ran the loop against it, sending real transactions and calling the
real API routes:

| Step | Result |
|---|---|
| Paid pack | revealed; asking twice gave the same letters (sticky draws) |
| Roll | revealed; a second roll on the same letter was refused (`RollOpen`) |
| Claim a word | ENROL claimed; the proof route's root check passed |
| Unstake and restake | the hunger clock didn't move; then a feed |
| Keeper | revealed jackpot day 1, correctly opened no yield epoch (no UPPERCASE word staked), and the price keeper moved all seven prices about 10% toward their USD targets |

The whole keeper run took 7 seconds, and its writes carry the builder code.

**Browser-wallet test, 2026-11-23.** starl3xx played against this suite from a local server, with
a Coinbase Wallet (formerly Base Account) and a plain wallet. The faucet, packs, claims, staking,
feeding, and rolls all worked. The batched sends carry the builder code, and Coinbase Wallet paid
Sepolia gas itself. The test drove PRs #106–#116: the status pill, Dictionary, the X-first
Showcase, the Coinbase Wallet button, the claim fee shown up front, instant pity, server-finished
rolls, honest stake and feed copy, the bounty on at launch, the cheat sheet, popup scrolling, and
the WalletConnect QR fix. The same day, the Sepolia FeeRouter's bounty carve was set to 1500. The
first week settles Thursday, 2026-11-26, at 00:05 UTC. Sepolia has no cron, so run
`npm run keeper -- --bounty` by hand then.

Still to do on Sepolia:
1. A public test deployment: a Vercel environment with `NEXT_PUBLIC_CHAIN_ID=84532`, the signer key
   and draw secret, the keeper key, the relayer key, and a database with migrations 0003–0005.
   It is the only place gas sponsorship can be tested. A wallet can't reach a `localhost`
   paymaster URL, and Coinbase Wallet then fails the whole send ("Something went wrong") instead of
   paying its own gas. Until it's proven, keep `NEXT_PUBLIC_PAYMASTER_ENABLED` off in production.
   Sponsorship is asked PER CALL (`sendCallsAttributed(…, { sponsored: true })`, default off), so
   turning the flag on sponsors only calls that ask: today, Move here (Letters `safeBatchTransferFrom`,
   Words `safeTransferFrom`, $WORD `transfer`). The CDP policy must allow those before the flag goes
   on; add an action to the policy before it asks.
2. Watch a payout land by itself (decisions.md #16): the keeper's `payout` job pays every share the
   morning its epoch opens. The bounty week that settles on 2026-11-26 gives one; a yield epoch needs a
   fully UPPERCASE staked word (testers had three on 2026-11-25). Proven on a fork of Base Sepolia
   (2026-11-25): three shares in one Multicall3 transaction, 171,089 gas, builder code attached, and a
   rerun paid nothing twice. The scheduled run hadn't opened a single yield epoch on Base Sepolia by
   then, and the jackpot hadn't resolved since 2026-11-21: check `/api/cron/keeper`'s logs and
   `KEEPER_PRIVATE_KEY` / `KEEPER_JOBS` in Vercel first.
3. Time a keeper run once many words exist. The word scan grows with every claim.

## 2. Keys and secrets (owner)

| What | Where it lives | Notes |
|---|---|---|
| Owner and treasury | A hardware wallet | Used rarely: ownership, `setPriceKeeper`, parameter ceilings |
| Signer key | Vercel `SIGNER_PRIVATE_KEY` | The mint authority: it can sign free packs. Mainnet reuses Sepolia's (the owner, 2026-12-22, decisions.md #139). |
| Draw secret | Vercel `SIGNER_DRAW_SECRET` | Random and permanent. Changing it re-rolls every unrevealed commit. |
| Keeper key | Vercel `KEEPER_PRIVATE_KEY` | Fund it with a little ETH for gas |
| Price-keeper key | Vercel `PRICE_KEEPER_PRIVATE_KEY` | A third key, its own (never the keeper's: its cron runs every five minutes and would race the keeper's nonce). Production only. Fund it with a little ETH, and make its address each contract's `priceKeeper` (`PRICE_KEEPER` at deploy). decisions.md #78. |
| Relayer key | Vercel `RELAYER_PRIVATE_KEY` | A fourth key. It sends each roll's and each ascension attempt's result, and opens each pack, so players confirm once per roll, attempt, or pack and the wallet never previews or interrupts the outcome (decisions.md #14, #44, #49). Fund it with a little ETH; a roll's or an attempt's reveal costs it under a cent, and a pack's reveal mints five letters, so it costs a few times that. Never the keeper's key. Without it, or when it is out of gas, all three fall back to the player's wallet sending the reveal. |
| Answer seed | Vercel `ANSWER_CHAIN_SEED`, `ANSWER_CHAIN_DAYS` | From `npm run answerchain:generate -- --new-seed`: every word of answer pool v3 once by default (4,382 days; leave `ANSWER_CHAIN_DAYS` empty or set it to 4382), and the registry's `answerPool` must say `v3` (decisions.md #107 and #136; Sepolia's chain of 2026-12-02 is v2, 4,379). Back up the file offline and the seed on paper. |
| Free-letter budget | Vercel `FREE_LETTER_BUDGET` (optional) | Every free pack (5) and daily (1) letter comes out of it; unset = 30,000 (decisions.md #21). Needs migration 0015 (`free_claims` ledger columns). |

The seed is never printed. It is the `seed` field of the generated file. Whoever holds it wins
every future jackpot, and losing it ends the jackpot (`setHead` reverts once the chain is live).

## 3. Database (owner, from a terminal with production access)

Apply migrations `0003` (browser push), `0004` (reward claims), `0005` (sticky draws), `0006`
(profiles: the X link, name and picture choice, email codes), `0007` (send-once markers for
email reminders), `0008` (linked wallets), `0009` (how a linked wallet joined), `0010` (the game
wallet), `0011` (saved word scenes), and `0012` (wallet sightings, for the console's Players tab) with `npm run db:migrate`. All of them only add tables or columns. Until 0004 exists, the keeper refuses to open a
yield epoch, so the bucket rolls over and nothing is lost. The console's System tab lists which
migrations production has applied.

## 4. Deploy (owner approves: about 21.9M gas over 50 transactions)

`Deploy.s.sol` sends 41 transactions at its own defaults: 11 contracts and 30 wiring calls. Step
1's values add 9 calls, for 50: `PRICE_KEEPER` adds five (`setPriceKeeper` on each of the five
price contracts), `BOUNTY_CARVE_BPS` adds one, and the Launch tab's default `WORDS_URI`,
`WORDS_CONTRACT_URI`, and `LETTERS_CONTRACT_URI` add one each. `LETTERS_URI` goes into Letters'
constructor and adds none; a `SWAP_ROUTER` (blank by default) would add one. Counted from the
script and checked on 2026-12-21 with a dry run and a broadcast of it to a local Anvil chain: 41
and 50 transactions, which used 21.35M and 21.86M gas. Forge prints a higher "estimated total gas"
(about 28.7M) because it pads each transaction's gas limit.

1. `npm run derive:contracts`. Then fill the deploy environment from the admin console's **Launch**
   tab, which converts the USD price ladder to $WORD at the live price. Set `TREASURY`, `SIGNER`,
   `KEEPER`, `PRICE_KEEPER`, `ANSWERCHAIN_HEAD`, and `PRESTIGE_MAX_LEVEL=5` (the word ladder, on at
   launch, decisions.md #19; `PRESTIGE_FEE` is the $0.50 base), and `BOUNTY_CARVE_BPS=1500` (the bounty is on at launch: 15% of the
   pool's cut funds it). The Launch tab fills both by default. The keeper settles each week's bounty
   on the first day of the next week.
2. `cd contracts && forge script script/Deploy.s.sol:Deploy --rpc-url $BASE_RPC --broadcast --verify`.
   `$BASE_RPC` is a key with no origin allowlist (`BASE_DEPLOY_RPC_URL` in `.env.local`; the run sheet,
   step 2.14). The app's own key (`BASE_MAINNET_RPC_URL`) answers only our site's origin, which the
   server sends and `forge` can't, so it refuses the deploy with a 403.
   `--verify` uses the Etherscan key in LHAW's `contracts/.env` (`BASESCAN_API_KEY`). Etherscan's
   free plan refuses raw RPC calls on Base, but its contract endpoints (verification) answer it.
3. Move ownership of every owned contract to the hardware wallet: `transferOwnership` from the
   deployer, then `acceptOwnership` from the hardware wallet (the console's `/admin/access` reads
   each contract's owner and builds both steps, for the Shop's contracts too). Mainnet has up to 14
   owned contracts: the ten `Deploy.s.sol` makes (FeeRouter, Letters, Words, Rolls, Staking,
   Prestige, AnswerChain, Jackpot, YieldDistributor, and Bounty), the Shop and Cosmetics
   (`DeployShop.s.sol`), ItemFees (`DeployItemFees.s.sol`), and Letterpress
   (`DeployLetterpress.s.sol`), each counted once its script has run. Each starts owned by the
   account that sent its script, Rolls and Prestige included (they take no owner argument). A
   script given the hardware wallet as `SHOP_OWNER`, `ITEM_FEES_OWNER`, or `LETTERPRESS_OWNER`
   starts its contracts there instead, and those need no transfer. Two contracts have no owner: `SaleFees` (the word-sale fee) and the
   Shop's swap adapter (`UniV4UsdcWordAdapter`). Check that the FeeRouter lists SaleFees
   (`isCollector(saleFees)` is true) and that `splits(6)` (ROYALTY) is 100% pool before the first
   word sells (decisions.md #18).
4. Optional: register the EAS achievements schema on mainnet and add it to the registry. The
   `achievements` keeper job is opt-in.

## 5. Vercel settings (owner)

Already set in Production (2026-11-23): `NEXT_PUBLIC_RPC_URL` (Lexigotchi's Alchemy app, Base
mainnet) and `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`. Still to add: the keys above, plus the rest of
this list.
- `NEXT_PUBLIC_RPC_URL`: a dedicated Base RPC. Public ones disagree about nonces under load.
- `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`: Reown, for mobile wallets. Lexigotchi shares the Griddle
  Reown project, whose allowlist has `lexigotchi.fun` and `localhost`. Set it for Production only:
  preview domains aren't allowlisted, so WalletConnect would answer 403 there.
- Optional: the paymaster (gas sponsorship) and the VAPID pair (browser push).

`CRON_SECRET` is already used by the other crons. The keeper cron runs at 00:05 UTC; the price
keeper's cron runs every five minutes.

**The price keeper follows `params.ts`.** Every five minutes, on its own cron (`/api/cron/repeg` in
`vercel.json`) and with its own key (`PRICE_KEEPER_PRIVATE_KEY`), it moves every onchain price back
toward the USD ladder in `src/lib/params.ts` (decisions.md #78). It is not one of the daily
keeper's jobs: `KEEPER_JOBS` leaves `repeg` out by default (`src/lib/keeper/jobList.ts`), and
`npm run keeper -- --repeg` runs it once by hand. To change a price for good, change `params.ts`
in a PR. A price the owner wallet sets by hand (`setPrices` and the other price setters) gets
pulled back by the next runs. To hold it, take the price keeper off that contract first: the
owner's `setPriceKeeper(address(0))` on it makes each run skip it. Removing
`PRICE_KEEPER_PRIVATE_KEY` from Vercel stops every run, from the next build.

## 6. Cutover (by PR)

Commit `config/deployments.json` with the addresses and the deploy block. The merge deploys, and
production becomes the real game: the landing page's practice note disappears, and the keeper cron
starts working. Then smoke-test with a small wallet.

**The Terms and the Privacy Policy** (`/terms`, `/privacy`; decisions.md #96): the Terms' beta
section goes away by itself in the same deploy. Before it, read both pages against the mainnet
suite (the owner key's address and powers, the prices, the Shop), raise `TERMS_UPDATED` if
anything changed, and settle what decisions.md #96 left open for mainnet: counsel on the jackpot
(no free way in), and whether to check age, place, or sanctions.

## Updating the word list later

Lexigotchi's dictionary is Let's Have A Word's (`data/guess_words_clean.ts`, byte-for-byte). When
theirs grows:
1. Copy the file over, run `npm test`, and update the pinned numbers in `tests/economy.test.ts` (word
   count, letter caps, tiers, Mythic words). Then run `npm run derive` and `npm run derive:contracts`.
2. Merge, then send `Words.setDictionaryRoot(<new root>)` from the owner wallet right away. Until it
   lands, the claim route answers "the word list was just updated" instead of serving proofs the
   contract would reject. **While any word is held back in a reserved set, the new root is the one
   `npm run sets -- reserve` prints** (or the console's Sets tab builds), never the one
   `derive:contracts` writes: that one holds nothing back, and would release every set at once.
3. The letter supply caps live onchain (`Letters.cap`) and have no setter, so new words don't add
   letters after deploy. Their letters come from the existing supply.
4. The jackpot schedule doesn't move: it shuffles the frozen `src/lib/answerPool.ts`, never the
   live list.

## Reserved word sets (decisions.md #51)

Themed groups of dictionary words held back from the game and released later. A word is held back
by being left out of `Words.dictionaryRoot`; a set is released by a root that includes its words.
**The lists are private and live only in the database.** Never paste one into a PR, an issue, a
commit, or a chat that others read. What can't be hidden is which words are held back: the
dictionary is public, and the game answers "not available yet" for any word asked.

**Switching it on (the owner, in this order):**
1. Run migration `0021_reserved_sets` (`npm run db:migrate`, after pulling main). Before it, there
   are no sets and the game is as it was; the Sets tab says the migration is owed.
2. Open `/admin`, the **Sets** tab, signed in with an operator wallet. Paste the sets as JSON
   (`{ "sets": [ { "name", "words": [...], "headliners": [...], "revealAt", "releaseAt",
   "gateHours", "perPlayerLimit" } ] }`) and import. An import replaces every DRAFT set, all or
   nothing. From this moment the game refuses those words ("not available yet").
3. Press **Build the reserve root** (or `npm run sets -- reserve`) and send the
   `setDictionaryRoot` it prints from the owner wallet. Only this makes it final: until it lands,
   a held-back word can still be claimed by someone who builds the proof by hand. The tab says
   "Root out of date" for as long.
4. Publish the commitment hash if you want to prove later that the lists didn't change. It moves
   with any edit to a name, a word, or a headliner.

**The reserve root comes before any reveal.** A reveal names a set's words to everyone, and a
word the chain doesn't hold back yet can be claimed by hand. So the server reveals a set only once
the chain's root leaves every one of its words out: **Reveal now** is refused until then ("send
the reserve root first, then reveal"), and a set past its `revealAt` stays a draft and is revealed
by itself soon after the root lands. It is refused too while the chain can't be read.

**After any edit to a draft's words:** the tab says "Root out of date" again. Nothing breaks
meanwhile (proofs come from the tree the chain holds). Send the new reserve root when the edits are
done.

**Releasing a set:**
1. The set must be revealed (by its `revealAt`, or **Reveal now**; its name and words then lock). A
   reveal needs every word of the set held back on the chain already (the reserve root, above).
   From its reveal a set shows on Today, and its words open so players can see which letters they
   need (decisions.md #62). Give the set a `releaseAt` if players should see a countdown: without
   one, Today and the Dictionary say "Unlocks soon".
2. Press **Build the release** (or `npm run sets -- release <id>`) near the release time. It shows
   the words added (never any removed) and prints the calls. Where this network's Words has the
   first-day gate, the calls are `setGate` FIRST, then `setDictionaryRoot`: as one Safe batch, or as
   two `cast` commands joined so the root is sent only if the gate succeeded. Never send the root
   alone on a network with the gate.
3. After it confirms, press **Check the chain** (or `npm run sets -- confirm`). The set is marked
   released from the chain's own root; the server also notices by itself within seconds of the next
   claim.

**The jackpot:** the daily answers were committed before launch and may include a held-back word.
Nobody can hold it, so that day's pot rolls over, as for any unowned word. A word is drawn once,
ever, so a set word drawn before its release has had its draw.

**The first-day gate.** For a set's first day (its `gateHours`), claiming one of its words also
needs a voucher from the server: one word of the set per verified profile, across its linked
wallets. It is in `Words.sol` (`setGate`, `gatedUntil`, `claimSigner`, a second `claim` that takes
the voucher) and in the app (`POST /api/sets/voucher`, migration `0022_set_vouchers`). **A network
has it only once its Words is deployed with it**, because Words can't change after deploy. The
registry says which (`"wordsGate": true` in `config/deployments*.json`, written by the PR that
records the redeploy; the app never guesses it from a contract read). Until then a release opens a
set to everyone at once and the release builder says so. Base Sepolia's Words (rehearsal #4)
predates it.

**Mainnet must include (Words can't change afterwards):**
- **The metadata refresh.** Deploy the `Words.sol` that has `refreshMetadata` and
  `refreshAllMetadata` (decisions.md #53). They are how a marketplace is told to read a word again
  after a change the chain can't see (a collab set's card look, a new metadata server).
- **The gate.** Deploy the `Words.sol` that has it, and record `"wordsGate": true` in
  `config/deployments.json` with the addresses. A Words without it can never gate a release.
- **The reserve root.** Set `DICTIONARY_ROOT` for `Deploy.s.sol` to the root `npm run sets -- reserve`
  prints against the mainnet database, so no held-back word is claimable for even one block. Never
  the full dictionary's root while any word is in an unreleased set. The letter caps always come
  from the full dictionary. With no suite on the network the command (and the Sets tab's "Build
  the reserve root") builds it from the sets alone and prints `DICTIONARY_ROOT=…`; it refuses
  until `config/deployments.json` says `"claimTiers": true`, because the root's format follows that
  flag. (Until 2026-12-02 it read the chain's root first and failed on a network with no Words.)
- **The claim signer.** `Deploy.s.sol` gives Words the same `SIGNER` as the other contracts; the
  hosted `SIGNER_PRIVATE_KEY` signs the vouchers.
- **The claim fee by rarity** (decisions.md #60). Deploy the `Words.sol` whose leaves are
  (word, tier) and whose `claim` names the tier: `claimFee(tier)` = `claimPrice` × `tierMultiplierBps`.
  `Deploy.s.sol` reads the multipliers (1×, 2×, 3×, 5×, 8×) and the tiered root from
  `config/economy.json`; the reserve root from `npm run sets -- reserve` is built in the same format
  once the registry says `"claimTiers": true`, so run that command on the branch that records it.
  Record **`"claimTiers": true`** in `config/deployments.json` with the addresses: until then the app
  sends the older three-argument claim and serves word-only proofs, which a Words with the ladder
  refuses.
- Run the `solidity-auditor` skill in DEEP mode on the final `Words.sol` first (`contracts/AUDIT.md`).

### Base Sepolia redeploy for the gate (rehearsal #5): TUESDAY 2026-12-01 (the owner, 2026-11-27: "let's do it this coming tuesday")

**Everything for this redeploy is one list: [`docs/next-redeploy.md`](next-redeploy.md)**: what
the contracts ship, the decisions still open, the steps before, on, and after the day, and what the
registry PR must change. This heading stays because decisions.md and CLAUDE.md cite it; the plan
itself is kept only there (`tests/next-redeploy.test.ts` holds what a test can see).

## Collab sets (decisions.md #53)

A collab set is a reserved set made with a partner: five words, Legendary from its reveal, on its
own card (the set's two colors and its stamp). The code is live; nothing shows until a set exists.
**No real partner, name, logo, or color goes in this repository**: they are typed in the console.

To put the placeholder on the test build (the owner's steps, in this order):
1. Run migration `0023_collab_sets` (with 0021 and 0022 if they haven't run).
2. Console → Sets → **Make the Test collab draft**. It picks five free words, two arbitrary colors,
   and a plain stamp. The button exists on a test network only; the server refuses it on mainnet.
   The card's front and back are drawn live in the tab: look at them there.
3. **Build the reserve root** and send it FIRST (until it lands the five words can be claimed by
   hand, and the console refuses to reveal). Then **Reveal** it (its words turn Legendary and its
   look shows from this moment), then **Build the release** and send it.
4. Merge the two docs drafts (#286 sets, then #300 collabs). Each carries its tester note.

For a real partner later: a draft with type Collab, the partner's name and link, the two colors
(**the brand's primary FIRST**: Color 1 is the card's border and ribbon, Color 2 the wall's bolder
stripes and the ribbon's tails; decisions.md #87), and the stamp (PNG or JPEG, **the mark made for a
light background**: it stands in a seal, on a disc of pale paper).
The first day can be open to every verified player, to a pasted list of wallets, or to holders of a
token on Base; the player claims with the wallet that qualifies. To stop every collab reveal for a
while, set `COLLAB_LIVE` to false in `lib/sets/rules.ts`.

Not automatic: the release doesn't send a metadata refresh. For words somebody already holds, use
the token ids the Sets tab copies with **Refresh words' metadata** (below), on a Words that has it.

## Token metadata (decisions.md #53)

`GET /api/word/{tokenId}` serves a word's metadata: its name in its live case, its card's picture,
and its traits (Rarity as the game treats it, UPPERCASE letters, Ascension, Number, Set once its set
is released, Collab from its set's reveal). `Words.tokenURI` is the base URI plus the decimal token
id, so the owner points Words at it once per network:

1. Console → Contracts → Words → **Set base token URI**: `https://<the site>/api/word/` (with the
   closing slash). Today's Base Sepolia Words has `setBaseURI`; no redeploy is needed for this.
2. Check one held word: `Words.tokenURI(id)` opens in a browser and shows the JSON.
3. After a change the chain can't see (a collab set's reveal for words somebody already holds, a
   new look for every card): **Refresh words' metadata** with the set's token ids (the Sets tab
   copies them), or **Refresh every word's metadata**. These two need a Words deployed with the
   refresh (it rides the next redeploy: `docs/next-redeploy.md`); `applyUpgrade` and ascension already emit the event
   themselves.

## The Shop (decisions.md #22)

Live on Base Sepolia since 2026-11-25 (`config/deployments.base-sepolia.json` `shop`; one placeholder
"Test item" at 1 test USDC, added with the admin's `addItem` builder). Mainnet has none. Owner steps:

1. **Run migration 0016** in production (`npm run db:migrate` from an updated main): the wardrobe,
   `shop_items`, `shop_index`, and `word_picks` (it copies `word_scenes` in). Until it runs, scene
   picks keep working from `word_scenes`, and purchases aren't recorded in the wardrobe.
2. **Switch it on for the test build:** `NEXT_PUBLIC_SHOP_ENABLED=true` in Vercel Production (inlined
   at build, so a merge redeploys it). Mainnet reads it too since decisions.md #139: the Shop opens
   there with the registry PR that names it.
3. **Sponsored buys (optional):** add the Shop's `buy`/`buyWithPermit` and MockUSDC's `approve`/`faucet`
   to the CDP paymaster policy first, then let those calls ask for sponsorship. Until then they pay
   their own gas.
4. **Before a mainnet Shop:** done on 2026-12-22 (decisions.md #139): the owner's go-ahead for
   `contracts/script/DeployShop.s.sol` (it creates no items and refuses a pool key that doesn't hash
   to $WORD's pool id), the re-scan and the fork measurement of the sweep (`contracts/AUDIT.md`,
   fifteenth pass), and `shopOn`. Still owed: `PRICE_KEEPER_PRIVATE_KEY` set, or the floor's peg goes
   stale; a sales-tax check with an accountant (the spec: Iowa taxes some digital products; the
   owner's); and each real item's `shop_items` row BEFORE its `addItem`.

## Known follow-ups (not blockers)

- **Stale-commit sweep.** A paid commit nobody reveals keeps its letters reserved forever. A keeper
  job that reveals commits older than a day would release them. It only matters near sell-out.
- **The chain game shows no streak, and no jackpot word on Home yet** (those fields are zeroed in
  `ChainGameProvider`).
- **Yield is not time-weighted.** A word staked for minutes around the 00:05 snapshot earns a full
  day's share. The hunger clock already stops this from being free (#101), and the keeper's scan
  could weight shares by staked time. No contract change is needed.
- **The word scan reads every claim since deploy, on each keeper run.** This is fine for months.
  Later it needs the event indexer (decisions.md #10).

## Player docs at launch

The player docs live in `docs-site/` (Mintlify, served at lexigotchi.fun/docs through the
`vercel.json` rewrites). Production has run the testnet game since 2026-11-24
(`NEXT_PUBLIC_CHAIN_ID=84532`, at starl3xx's request, so he can test everything on the live site),
and seven pages say so (a grep of `docs-site/*.mdx` on 2026-12-21). Five name Base Sepolia:

- `index.mdx`: the testnet note at the top.
- `faq.mdx`: "I linked Farcaster. Do I still need a wallet?", "My wallet is on another network.
  What do I do?", and "Is the game live?".
- `contracts.mdx`: the "Right now the game runs on Base Sepolia" paragraph, the $WORD row's "The
  testnet game uses test $WORD", and the "Contracts on Base Sepolia" table (its test $WORD and test
  USDC rows, and "test network only for now" on the Shop, Cosmetics, and Letterpress rows).
- `quickstart.mdx`: the "Connect a wallet" step.
- `shop.mdx`: the note that the Shop takes test USDC. Its "testnet beta checklist" line about
  Holidays 2026 stays true after launch.

Two more speak of the test network without naming it:

- `showcase-and-swap.mdx`: "While the game runs on the test network, the Shop takes test USDC".
- `earning.mdx`: the line about the earnings picture, "On the test game it says **test $WORD**".

The game header shows a "Testnet" badge and the landing page a "Testnet" note while
`NETWORK.isTestnet`, so those follow the setting by themselves. In the same PR that commits the
mainnet addresses (and sets `NEXT_PUBLIC_CHAIN_ID` back to 8453 or unsets it), change all seven
pages: change or remove each spot listed above, and replace the Base Sepolia table in
`contracts.mdx` with the mainnet addresses. The Words and Letters pages' token facts come from the contracts:
change them with the contracts. Today they are ERC-721 "Lexigotchi Words" / `LEXIWORD`
(`Words.sol`), ERC-1155 ids 0–51 (`Letters.sol`), and the 2.5% ERC-2981 signal.
`docs-site/words.mdx` still names the collection "Lexigotchi Word" (symbol `WORD-NFT`), its name
before decisions.md #73. Base Sepolia's Words has read "Lexigotchi Words" / `LEXIWORD` since
rehearsal #5 (2026-12-02), and mainnet's will too, so that line is wrong already and needs its own
player-docs PR.

Two more notes come out when a switch flips, not with the launch PR:

- **Reminders: browser push and Farcaster notifications switched on 2026-11-26.** The four
  settings went into Vercel Production that day (the VAPID pair, `WEB_PUSH_ENABLED`,
  `NOTIFICATIONS_ENABLED`; `NEYNAR_API_KEY` was already there), and the same PR took the "aren't
  switched on yet" notes out of `docs-site/care.mdx` and the FAQ. The pair's backup is the
  gitignored `.env.vapid.local` in the owner's checkout. What follows is how it was done, kept
  for a new deployment (mainnet keeps this pair: the keys belong to the site, not to a chain).

  **Switching them on (the owner's steps, in this order).** Both senders stop the build's server
  code at import when their flag is on and a key is missing, and the daily keeper imports both, so
  a flag set before its keys fails the keeper before it resolves the jackpot. Keys first, flag last.
  1. *Browser push.* Make the pair once, on your own machine: `npx web-push generate-vapid-keys`.
     Keep it: a new pair orphans every browser that subscribed. In Vercel (Production) set
     `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (and `VAPID_SUBJECT`, a `mailto:` or
     `https:` contact, if you want one other than the site), then `WEB_PUSH_ENABLED=true`.
  2. *Farcaster.* Check `NEYNAR_API_KEY` is set (System lists it under "Farcaster notifications"
     when it is missing), then set `NOTIFICATIONS_ENABLED=true`.
  3. Build again, with the dashboard's Redeploy (it works since 2026-11-28) or by merging a PR (the public key is read at build time):
     the one that removes the two docs notes above does it.
  4. Check `/admin` → System: "Browser push" and "Farcaster notifications" read on, with nothing
     missing. Then open the game in a browser, tap **Turn on reminders** (More, or your profile):
     a "Reminders are on" notification arrives within seconds. That is the end-to-end proof, since
     no reminder can be sent outside production.
  To silence a channel again: a setting takes effect only in the next build, so remove its flag
  (`npx vercel env rm WEB_PUSH_ENABLED production`) and merge a PR, or, to go dark at once, roll
  production back to a deployment built before the flags (`npx vercel rollback <deployment>`).
- **Profiles, X linking, and email reminders: switched on 2026-11-24.** Migrations 0003–0007 ran in
  production that day, and the docs PR added `docs-site/profile.mdx` and X and email to the letters,
  FAQ, quickstart, and reminders pages. The landing page follows the switches on its own
  (`xEnabled()`/`emailEnabled()` in `src/app/page.tsx`). If X or email is ever switched off again,
  change those docs pages back in the same step. X's callback is
  `https://lexigotchi.fun/api/x/callback`, and X bills each link from prepaid credits.
- **Ascension.** On at launch (#19), and the docs describe it as on. If it is ever switched off
  (`PRESTIGE_MAX_LEVEL=0`), put a note back at the top of `docs-site/ascension.mdx` and in the FAQ.
  If the stage prices, odds, or multipliers change in `params.ts`, update that page too.

The docs' pictures (`docs-site/images/*.svg`) are drawn from the game's character rig and the fee
splits by `npm run docs:art` (`scripts/docs-art.tsx`). Rerun it after changing either. The
screenshots (`docs-site/images/screen-*.jpg`) come from `npm run docs:shots` against a practice-mode
dev server (`scripts/docs-shots.mjs`); retake them after a visible change to Today, the Bag (its cards
and its letters), an opened word's card and Share,
the Jackpot page (its bounty half), or the $WORD page, and at launch, when practice mode ends.
