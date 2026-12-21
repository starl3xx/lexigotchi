# Lexigotchi contracts

Foundry contracts for Lexigotchi on **Base**. They implement the v0.2 spec mechanics and are the
on-chain counterpart of the off-chain economy sim (`src/lib/sim`). **Phase 0 — code-complete and
unit-tested, NOT yet audited.** See the [pre-mainnet checklist](#pre-mainnet-checklist).

## Setup & test

OpenZeppelin is resolved from the repo's `node_modules`; `forge-std` is cloned. Populate both with:

```bash
npm install                 # at the repo root (installs @openzeppelin/contracts)
npm run contracts:setup     # clones forge-std + vendors OZ into contracts/lib (gitignored)
npm run contracts:build     # forge build
npm run contracts:test      # forge test
npm run derive:contracts    # regenerate config/economy.json from the canonical dictionary
```

## Architecture

The whole economy flows through one accounting hub, mirroring the sim's four-bucket ledger.

```
                fees ($WORD)                          payouts ($WORD)
  Letters ─┐                                   ┌──► YieldDistributor ─► UPPERCASE stakers
  Words  ──┤                                   │      (pulls from pool, Merkle per epoch)
  Rolls  ──┼──►  FeeRouter  ──► pool ──────────┤
  Staking ─┤    (4 buckets)     jackpot ───────┼──► Jackpot ─► daily winner (AnswerChain word)
  Prestige ┘                    bounty (carve) ┼──► Bounty ─► theme winners (Merkle per period)
                                burn → 0x…dEaD  │
                                treasury → MS   └──  (pool/jackpot/bounty can never overpay)
```

| Contract | Role |
|---|---|
| **FeeRouter** | Splits every fee into pool/jackpot/burn/treasury (tunable bps). Holds the pool/jackpot/bounty buckets; `payFrom*` caps each payout at its balance → **solvency by construction**. The bounty carve diverts a slice of the pool share zero-sum. Owner-only `seed(bucket, amount)` tops up the Pool (0) or Bounty (2) by pulling $WORD from the owner (the only non-`route` inflow); the Jackpot (1) reverts — it self-funds from fees (lottery compliance). |
| **Letters** | 52-id ERC-1155 (lowercase `i`=`i`, uppercase `i`=`26+i`). 100%-lowercase demand-mirrored draws with per-letter caps; commit→server-signed reveal (no expiry, so fees are never forfeited). Pack-of-5 + a FREE FID-gated daily single + signer-issued free vouchers (free daily / one-time free-pack airdrop); $WORD-only at launch (an ETH auto-swap path exists, deferred). Clamped `priceKeeper` repeg. EIP-2981 royalty **signal** (2.5% → treasury, unenforced). `upgrade` (Rolls/Words only) burns a lowercase, mints its uppercase — conserving supply. |
| **Words** | One ERC-721 per dictionary word, `tokenId = keccak256(word)`; membership via Merkle proof of the leaf (word, tier, salt) (OZ leaf types `["string","uint8","bytes32"]`; the claim names the tier and the salt and the proof checks both; the salt, an HMAC under the backend's secret, keeps a public proof from telling which words the root leaves out: decisions.md #108). The claim fee is `claimFee(tier)` = `claimPrice` (the base, Common's, price-keeper repegged) × `tierMultiplierBps[tier]` / 10,000 (owner-set within 1×–20×; deploy 1/2/3/5/8× from `config/economy.json`: the claim ladder, its own numbers, independent of the tiers' earning weights 1/1.25/1.75/2.5/4, which the keeper applies off chain; decisions.md #67); each claim emits `ClaimFeePaid` (decisions.md #60). Escrows 5 letters, each in the case the claimer names (`upperMask`; any mix, decisions.md #17); **case is derived from the escrow, never stored**. In-place upgrade rolls; dissolve recovers letters + frees the name. `tokenURI` = owner-set base + decimal id (metadata is dynamic — case lives in escrow); EIP-2981 royalty **signal** (2.5% → treasury, unenforced). |
| **Rolls** | EGGS commit→**server-signed** reveal. Failure is an explicit no-op (asset untouched). Pity per `(beneficialOwner, letter)` — resolved through staking custody so escrowed-letter pity can't be shared/pumped. One open roll per `(owner, letter)`. `commitLooseRolls(uint8[],uint256)` and `commitWordRolls(uint256,uint8[],uint256)` are "rounds" (decisions.md #94): one ordinary roll per letter/position in one transaction, each at the full `rollPrice` (one transfer) with its own commit, pity snapshot, and reveal; a repeated letter reverts `RollOpen`. A word roll stores the word's claim time and its reveal raises nothing once the word was dissolved and claimed again (decisions.md #118). |
| **Staking** | Custodial Word staking + the hunger clock (feed = snack, 100% burned). One free snack per profile per UTC day, on a signer voucher (`feedWithSnack`, keyed `freeSnackDayPlusOne[profile]`); plain `feed`/`feedMany` always pay. Caretakers (`setCaretaker`). Owns the eligibility truth (staked + not-hungry) read by Jackpot. |
| **SaleFees** | Receives the 10% fee on word sales settled through Seaport (the in-game board) and routes it through FeeSource.ROYALTY into the Rewards Pool. `flush()` is permissionless (the keeper calls it daily); no owner. Registered with `FeeRouter.setCollector`; `script/DeploySaleFees.s.sol` adds it to a deployed suite, and `Deploy.s.sol` deploys it with the rest. |
| **ItemFees** (decisions.md #90) | A Shop item's one-time $WORD fee to use it on one target (the case: $1 a word). The owner sets each item's dollar price and the FeeRouter source whose split it takes; a payer pays at Letters' peg (the Shop's own conversion), capped by `maxWordIn`, straight into the FeeRouter, and `paid[item][target][payer]` is set for good. It checks nobody's holdings (a staked word is the Staking contract's; a player's wallets are linked off chain): the game decides what a paid fee allows. Registered with `FeeRouter.setCollector`; `script/DeployItemFees.s.sol` adds it beside a deployed suite. |
| **Prestige** | Ascension of full-UPPERCASE staked Words, the word ladder (Gilded 1–4 + Holographic): a stage-N attempt pays `prestigeFee × N` (`stageFee`), the commit records its stage for the signer's odds (commit→signed reveal, monotonic level, fail = no-op). |
| **AnswerChain** | Lexigotchi's own pre-committed daily-word reverse hash-chain — the jackpot word is unsteerable and needs no LHAW dependency. |
| **Jackpot** | One `keccak256(word)` lookup against the day's AnswerChain word: exists + staked + not-hungry → pay the whole pot, else roll over. Case-agnostic. |
| **YieldDistributor / Bounty** | `MerkleEpochs` distributors: the keeper posts per-epoch share roots; funds are pulled from the FeeRouter bucket at open time, so a distributor can never pay more than was funded. |

## Trust model (documented seams)

These mirror the EGGS reference (`docs/reference/eggs/PATTERN.md`) and are intentional Phase-0 choices:

- **`signer` (rolls/prestige/daily-allowance + free vouchers)** — a backend key decides roll/prestige
  outcomes (EGGS `superHen`), authorizes the FID-gated daily, and signs the FREE daily + one-time
  free-pack vouchers (zero-cost mints; the Quick-Auth/Sybil gate is off-chain), and each profile's
  free snack voucher (`Staking.feedWithSnack`; the profile is the server's knowledge, not the chain's). Trusted for *fairness*,
  never for solvency or for harming an asset (failures are no-ops). Pity binding, single-use commit
  ids, KIND-tagged digests, and per-FID gates (`dailyUsed` / `freePackClaimed`) prevent replay.
- **`claimSigner` (Words, the first-day gate; the same backend key)** — for the first day after a
  reserved set is released (decisions.md #51), `Words.claim` takes one of its words only with this
  key's voucher for the caller and that word. The server issues one word of a set per PROFILE; the
  contract can't know a profile, so the count is off-chain and the key is trusted for it. It can't
  touch a claimed Word, its letters, or $WORD, and it has no say once a gate's time passes. The
  `owner` sets gates (`setGate`: at most `MAX_GATE` = 7 days ahead a call, never a word somebody
  holds) and decides which words `dictionaryRoot` admits at all, so the gate adds no power over
  unclaimed words that the root didn't already give. A voucher carries no nonce on purpose: reused,
  it is the same wallet claiming the same word again after dissolving it.
- **`keeper` (AnswerChain / Jackpot / distributors)** — reveals the daily word and posts the
  yield/bounty Merkle roots computed off-chain (the weights — UPPERCASE/tier/prestige/hunger/theme —
  are impractical to iterate on-chain). Trusted for fairness of the share split; **never for
  solvency** — every payout is capped at funds actually pulled from a bucket. **Never for an epoch's
  size or timing either** (decisions.md #95): the YieldDistributor opens only TODAY's UTC day, for at
  most 1% of the pool (`DAILY_CAP_BPS`), and the Bounty only the week that just ended, so a rogue or
  leaked keeper key can misdirect at most a day's 1% or a week's bounty, never a bucket at once.
- **`priceKeeper` (the 5 price contracts — a DISTINCT hot key)** — an automated peg keeper that nudges
  on-chain prices within an owner-set `±maxMoveBps` band (no owner action per update), and at most
  `REPEG_DAY_CAP_BPS` (25%, a constant) from where each price stood when its day's window opened
  (`repegDay(priceId)`: a window opens at the first keeper move after the last one ran out, and an
  owner price setter clears it; decisions.md #118). So a leaked key is bounded where the cooldown
  alone was not (20% every five minutes, about 9x in an hour), but not to 25% a day: a window
  restarts where the last one left the price, so two windows back to back allow 1.25 x 1.25 from the
  first one's start, and a price that sits at one edge of a window near its end (an honest move
  after a big swing can leave it there) can be swung across that end to about 2.08x up or down to
  0.45x, in five moves of at most 20% over 20 minutes (the fourteenth audit pass). Separate
  from the resolution `keeper` (smaller blast radius).
  **Solvency-irrelevant** — it only scales future fee sizes within the clamp, never moves funds, and
  can never cross zero (can't start charging the free daily, can't zero a live price). Defaults to
  `address(0)` = disabled until the owner wires it.
- **Every $WORD payment names its most** (decisions.md #118): each paid call a player makes in $WORD
  (a pack, the paid daily, a roll or a round, a claim, a wake, an ascension) takes the price the
  player was shown as its last argument (`maxPrice` / `maxFee`) and reverts `PriceAboveMax(price,
  maxPrice)` when the price it would charge is higher. Players approve $WORD without a limit, so
  without it a keeper move (or a leaked keeper key) between the quote and the transaction would be
  charged in full. A round names one letter's price, checked once a letter. The ETH paths
  (`commitPackETH`, `commitDailyETH`) are bounded by the ETH sent instead; the app calls neither.
- **`owner` (a single EOA — a hardware wallet, NO multisig)** — tunes splits/prices/care/caps and wires
  the keeper roles. Used rarely; the unclamped price setters are the owner's override over the keeper.
  **It can't name itself to the buckets or to Letters' roles** (decisions.md #95; the owner,
  2026-12-01):
  `FeeRouter.setPayers` works once, in the deploy, and only names contracts that aren't the owner;
  `Letters` adds upgraders (addresses with code, not the owner) only until `lockUpgraders`, which the deploy
  calls, and names a Forge once, after which it can only switch it off. What is left is said plainly
  in the Terms (`/terms`): it appoints the keeper and could appoint itself, so it could misdirect up
  to the epoch caps (a day's 1% of the pool, a week's bounty), the first wiring itself (checked on the chain after every deploy), the one
  Forge it may name later, Words' `rolls` and `prestige` and Rolls' `staking` until the owner
  locks them (each takes only an address with code that isn't the owner key, which a contract the
  owner deploys, or a wallet with an EIP-7702 delegation, passes:
  a replacement could raise any word's letters or add ascension stages past the last, free, one more
  way to steer within the same epoch caps; `Words.lockRaisers()` and `Rolls.lockStaking()` are
  one-way, and the deploy calls neither, the owner, 2026-12-01: "add a lock, use it later"),
  `recoverUnclaimed` of an unpaid epoch after its claim window (bounded by the epoch caps above),
  and every price, split, and parameter setter.
  On ItemFees the owner sets each item's price and source and can re-point the FeeRouter and the peg
  (so the record of who paid outlives a new suite); a payer's `maxWordIn` bounds what any of that
  can take from them.
- **All mint / roll / prestige randomness** uses the EGGS commit→server-signed reveal — there is no
  blockhash window, so a paid commit is always revealable and fees can't be stranded.

## Deploy

```bash
npm run derive:contracts   # writes config/economy.json (caps, weights, dictionaryRoot)
cd contracts
forge script script/Deploy.s.sol:Deploy --rpc-url $BASE_RPC --broadcast --verify
```

Required env: `WORD_TOKEN` (defaults to the live $WORD), `TREASURY` (the owner wallet), `SIGNER`,
`KEEPER`, `ANSWERCHAIN_HEAD` (the precomputed reverse-hash-chain head: see below), and
`DICTIONARY_ROOT` (the salted root `npm run sets -- reserve` prints, decisions.md #108: the script
stops without it, and `economy.json`'s root is the unsalted reference, which would refuse every
claim, so it is never a fallback; with no sets the reserve root holds nothing back). Optional:
`SWAP_ROUTER`, the `*_PRICE` / `*_FEE` overrides (in $WORD wei, set per the current USD peg),
`PECKISH_AFTER`/`HUNGRY_AFTER`, `PRESTIGE_MAX_LEVEL`, `BOUNTY_CARVE_BPS`, `LETTERS_URI`, `WORDS_URI`,
`WORDS_CONTRACT_URI`, `LETTERS_CONTRACT_URI`,
`ROYALTY_BPS` (the EIP-2981 signal, default 250 = 2.5% → treasury; 0 = skip), `PRICE_KEEPER` (the
repeg hot key; omit = repeg disabled), `MAX_MOVE_BPS` (the repeg band, default 2000 = ±20%). The
script seeds the v0.2 fee-split table and wires every collector/payer. After deploy, transfer
ownership of each contract to the owner wallet — a hardware-wallet EOA, no multisig (`Ownable2Step`:
`transferOwnership` → `acceptOwnership`).

### The AnswerChain schedule (custody!)

`npm run answerchain:generate -- --new-seed` (repo root) writes the full daily answer schedule to a
gitignored `*.secret.json` and prints `ANSWERCHAIN_HEAD`. Seeded mode derives every word and salt
from one 32-byte secret (the file's `seed` field), so the keeper host stores 64 hex characters as
`ANSWER_CHAIN_SEED` instead of the file, and the paper backup is one line. The file stays the full
offline backup. Publish the head; the schedule file is **secret**
(leaking it makes every future jackpot front-runnable) and **irreplaceable** (once the chain is
live, `setHead` reverts `ChainLive` — losing the file bricks jackpot resolution with no on-chain
recovery). Back it up offline before deploying, and give the keeper service runtime access to it.
The terminal is pinned to `bytes32(0)` so an exhausted chain can be rotated with `setHead`.
`AnswerChainVector.t.sol` + `tests/answer-chain.test.ts` share a fixture that proves the
generator's encoding matches `AnswerChain.reveal` exactly.

## Pre-mainnet checklist

- [x] Security audit — **no external audit** (starl3xx's ruling, 2026-11-21); the second internal
      audit in `AUDIT.md` stands in for it, and its four findings are fixed.
- [ ] ~~Lottery/compliance review of the jackpot~~ — **no legal review** (same ruling). The design
      choices stay: `seed.jackpot = 0`, the operator never funds the prize (`docs/pricing-review.md`).
- [ ] `owner`/`treasury` = a single hardware-wallet EOA (no multisig); separate hot keys for `signer`,
      `keeper`, and `priceKeeper`.
- [ ] **Words is deployed WITH the owner's metadata refresh** (`refreshMetadata`,
      `refreshAllMetadata`: ERC-4906 events for a change the chain can't see, such as a card's look;
      decisions.md #53). They only emit events. A Words without them can never tell a marketplace to
      read a word again.
- [ ] **Words is deployed WITH the first-day gate** (`setGate`, `gatedUntil`, `claimSigner`: in
      `Words.sol` since decisions.md #51) **and with the reserve root** (`DICTIONARY_ROOT`), if any
      word is held back in a set at launch. Words can't change after it is deployed: a Words without
      the gate can never gate a release, and one deployed with the full root has every held-back
      word claimable from its first block.
- [ ] **The registry's flags match the deployed code** (`npm run registry:check -- --network base`
      on the registry PR's branch), and `scripts/word-round-relay-fork-check.ts` passes against the
      final `Rolls.sol` on a fork: Base Sepolia's Rolls has no `commitWordRolls`, so the fork is
      where it runs before mainnet (`docs/next-redeploy.md`, section 7). The same check covers
      `feeCaps` and `repegDayCaps` (decisions.md #118), which must be true on mainnet.
- [ ] Production `SwapRouter` adapter over a real Uniswap v3 / aggregator route (slippage-bounded).
- [ ] Fuzz/invariant campaign on FeeRouter solvency and letter-supply conservation.
- [ ] Publish the AnswerChain head + the dictionary Merkle root for independent verification
      (`npm run answerchain:generate`; back up the secret schedule offline — see above).
