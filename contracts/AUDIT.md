# Lexigotchi contracts — audit scope & readiness

Prepared for an external security audit. The suite is **code-complete, internally audited, and not yet
deployed**. Solidity 0.8.28, OpenZeppelin 5.x, Foundry. Target chain: Base (8453).

## Scope (in `contracts/src/`)

| Contract | Responsibility |
|---|---|
| `FeeRouter` | 4-bucket fee split (Pool/Jackpot/Burn/Treasury), solvency-capped payouts, **real `$WORD.burn()`** |
| `Letters` | ERC-1155 (52 ids); commit→signed-reveal mints, FID daily, **free vouchers** (free daily + one-time free-pack airdrop), ETH-swap path, `upgrade`, EIP-2981 signal |
| `Words` | ERC-721 per dictionary word, Merkle-gated claim, 5-letter escrow, case-as-state, dissolve, prestige level, base-URI `tokenURI`, EIP-2981 signal, **the first-day gate** (`gatedUntil`, `setGate`, a voucher `claim`; decisions.md #51) |
| `Rolls` | Commit→signed-reveal upgrades; fail = no-op; pity per `(beneficialOwner, letter)` |
| `Staking` | Word custody + hunger clock + snack feed; eligibility truth for Jackpot; **caretakers** (a staker's other wallets may feed, roll, and ascend its staked Words) |
| `Prestige` | Ascension of full-UPPERCASE staked words (signed reveal, monotonic, fail = no-op) |
| `AnswerChain` | Pre-committed daily-word reverse hash-chain (unsteerable jackpot answer) |
| `Jackpot` | `keccak(word)` lookup → pay the staked, fed holder atomically, else roll over |
| `YieldDistributor` / `Bounty` | `MerkleEpochs` distributors funded from the Pool / Bounty buckets |
| Mixins | `FeeCollector` (fee pulls), `RepegKeeper` (clamped + cooldown-rate-limited price keeper), `MerkleEpochs` |
| `Shop` (decisions.md #22) | Cosmetics for USDC at fixed prices; 80% to the revenue wallet, the rest swapped to $WORD and routed through ROYALTY in the same transaction (a self-only try/catch frame, so a failed swap waits for `sweep`); floor from Letters' peg; route changes behind a 2-day delay; no withdraw path |
| `ItemFees` (decisions.md #90) | A Shop item's one-time $WORD fee per target (the case: $1 a word): owner-set dollar price and FeeRouter source per item, paid at Letters' peg and capped by the payer's `maxWordIn`, straight into the FeeRouter; `paid[item][target][payer]` is set for good; owner-settable router and peg; holds nothing, no withdraw path |
| `adapters/UniV4UsdcWordAdapter` | The Shop's route: USDC → WETH (v3 0.05%) → $WORD (v4, Clanker's hook) in one Universal Router call; no owner, holds nothing |

`$WORD` is an already-live ERC20Burnable (`ClankerToken`, `0x304e…fb4b`) — **out of scope**, but the
suite depends on its `burn()` + `transferFrom` semantics.

## Trust model (intentional Phase-0 seams — NOT bugs)

- **`owner`** — a single hardware-wallet EOA (no multisig). Tunes splits/prices/care/caps and wires the
  keeper roles. Trusted for the first wiring and every parameter, but since the tenth pass it can't
  re-point the payers or add a letter role after the deploy (decisions.md #95); it can still re-point
  the treasury, the signers, and the keepers.
- **`signer`** (hot key) — decides roll/prestige outcomes (EGGS `superHen`), authorizes the FID daily,
  and signs the free-daily / free-pack vouchers. Trusted for *fairness*, never for solvency (every
  payout is bucket-capped) or for harming an asset (failures are no-ops). Replay-bound by single-use
  commit ids, KIND-tagged digests, per-FID gates (`dailyUsed`, `freePackClaimed`), and now the UTC day.
- **`keeper`** (hot key) — reveals the daily word, posts the yield/bounty Merkle roots. Trusted for
  fairness of the split; never for solvency (payouts capped at funded), and since the tenth pass never
  for an epoch's size or timing (a day's 1% of the pool, the week that just ended).
- **`priceKeeper`** (distinct hot key) — auto-repegs prices within an `onlyPriceKeeper` clamp + a
  hardcoded per-contract cooldown. Solvency-irrelevant; can't cross zero; default-disabled.
- **`claimSigner`** (Words; the same hot key as `signer`) — vouches for a claim of a GATED word (the
  first day after a reserved set's release, decisions.md #51). Trusted for *fairness of the first
  day* only: it can hand out more vouchers than the one-per-profile the server counts, and nothing
  else. The `owner` sets gates (at most `MAX_GATE` = 7 days ahead a call, never on a claimed word)
  and already decides which words the dictionary root admits, so the gate gives the owner no power
  over unclaimed words it didn't have. Neither can reach a claimed Word, its escrow, or any $WORD.
- **Caretakers** (`Staking.setCaretaker`, 2026-11-24; design: `docs/linked-wallets-onchain.md`) — a
  staker names its other wallets, which may then `feed`/`feedMany`, `Rolls.commitWordRoll`, and
  `Prestige.commitPrestige` its STAKED Words. The caller always pays (never the staker's allowance);
  the free snack is keyed on the staker (caretakers can't multiply it); prestige and word-roll commits
  name the staker; nothing ever moves to a caretaker, and only the staker unstakes. A caretaker is
  trusted only not to waste the staker's free snack or hold its open roll/ascension slot.

## Core invariants (the audit should try to break these)

1. **Solvency.** `balanceOf(FeeRouter) >= poolBalance + jackpotBalance + bountyBalance` always. Every
   `payFrom*` is capped at its bucket balance. *(Fuzzed: `FeeRouterInvariant`, ~128k calls, 0 reverts.)*
2. **Letter-supply conservation.** Reveal mints never exceed `cap[idx]` (`mintedEver`); `upgrade` burns
   one lowercase + mints one uppercase (net per-letter supply conserved); free vouchers consume cap
   like paid mints.
3. **One word = one NFT.** `tokenId = keccak256(word)`; case derived from escrow, never stored wrong;
   claim escrows exactly 5, each in the case the claim names (any mix, decisions.md #17); dissolve
   returns exactly those 5 + frees the name.
4. **Fail is a no-op.** A signed-but-stale roll/prestige success degrades to a no-op, never harming the
   asset or stranding the fee (no expiry on commits).
5. **Jackpot is self-funded.** `seed()` reverts on the jackpot bucket (`JackpotNotSeedable`); the chance
   pot is funded only by fee splits (lottery-compliance).
6. **Repeg is bounded.** A price moves at most `maxMoveBps` per `REPEG_COOLDOWN` window, never off/through
   zero — so a leaked `priceKeeper` can't compound a price in one tx.
7. **A jackpot word is revealed at most once.** `AnswerChain.wasRevealed` (keyed `keccak256(bytes(word))`,
   never cleared) makes `reveal` revert `AlreadyRevealed` on any repeat, in one list or a list rotated
   in after exhaustion (decisions.md #20). A repeating list stalls at that day by design; `setHead`
   stays closed mid-stream, so the stall can't become a way to rewrite future words.

## Internal audit (already done)

A 24-agent adversarial audit (8 security dimensions × find-then-refute) ran against this suite. 16
candidate findings → **2 confirmed**, both fixed; the other 14 were documented trust-seam or
non-exploitable. Confirmed + remediated:
- **Medium** — `RepegKeeper` clamp was per-call only; a leaked keeper could loop it in one tx. Fixed
  with a hardcoded per-contract cooldown + `maxMoveBps ≤ 100%` cap (PR #43).
- **Low** — daily voucher bound `deadline` but not the UTC day → cross-midnight replay. Fixed by
  binding the day into the digest (PR #42).
Plus: the burn share is now a real `$WORD.burn()` (PR #44), not a soft transfer to a dead address.

### Second internal audit (2026-11-21), the pre-mainnet pass

There will be no external audit and no legal review (starl3xx, 2026-11-21, verbatim: "there won't be
a security audit (you can find skills to look at this) or lawyer convo"). This pass is the
replacement: the `solidity-auditor` skill in DEEP mode, four vector scanners (170 attack vectors
between them) plus one adversarial reviewer that also read the signer routes, each finding then
checked by hand against the code. Four confirmed, all fixed with a test that is the exploit:
- **High** — unstake + restake set `lastFed = now`, so a hungry Word was "fed" for gas: no snack
  burned, yield and jackpot eligibility kept. All five reviewers found it. Fixed: `lastFed` survives
  unstake and is set only on a Word's first stake since its claim (`Words.claimedAt`, so a word
  dissolved and claimed again starts fresh, while a transfer keeps the clock), so the clock keeps
  running while unstaked. (The
  first fix PAUSED the clock instead; the follow-up review showed that staking for three minutes
  around the public 00:05 UTC snapshot then never accrued hunger. `test_Staking_snapshotDodgeStillGoesHungry`.)
- **Medium** — roll pity is snapshotted at commit and reset only by a success reveal the committer
  controls, so a player could open many rolls, reveal the misses, bank the signed successes, and keep
  every later roll at the 85% cap (~35% fewer roll fees over 50 letters). Fixed: one open roll per
  `(owner, letter)` (`Rolls.rollOpen`, reverts `RollOpen`).
- **Medium** — the same pattern on ascension (`Prestige.attemptOpen`, reverts `AttemptOpen`).
- **Medium** — commits took the fee without reserving supply; at sell-out (expected around day 56)
  the last buyers' paid commits could never be revealed (no expiry, no refund). Fixed: supply is
  reserved at commit (`Letters.unreservedSupply`, reverts `SoldOut` before any fee moves).

Noted, not fixed: yield is not time-weighted, so a word staked for minutes around the keeper's
snapshot earns a full day's share. The keeper's off-chain scan could weight by staked time; there
is no onchain change to make.

Checked and dropped: the AnswerChain terminal (it is `bytes32(0)`, so rotation works); reentrancy
(every hook-bearing path writes state first under `nonReentrant`); digest cross-replay across the six
signer layouts (none collide). Noted, not a code bug: `Rolls` and `Prestige` take `msg.sender` as
owner, like every contract the deploy script creates, so ownership must move to the hardware wallet
after deploy (`transferOwnership` → `acceptOwnership`). Backend finding (outside these contracts),
fixed in PR #97: a pack's draw depends on the live supply, so one unrevealed commit could get a
second valid draw when a letter capped out. The reveal routes now keep the first draw while it
stays valid (`src/lib/onchain/stickyDraw.ts`).

### Third internal pass (2026-11-25): Prestige, the word ladder

`Prestige.sol` changed after the second pass (decisions.md #19, PR #191: a stage-N attempt pays
`prestigeFee × N`, and each commit records the stage it priced, so the signer draws at that stage's
odds). Decision #12 makes a pass due before mainnet, so this is it. **It is narrower than the
second pass:** the `solidity-auditor` skill in its file mode on `Prestige.sol` only (four vector
scanners, 170 attack vectors between them, and no adversarial reviewer), with its inherited
mixins, `Words`, `Staking`, the migration script, and the ascension reveal route as read-only
context. The local skill is version 1, while upstream is 4.1. Each finding was then checked by hand.
The roll and letter reveal routes were not in scope; the one real finding lives in the signer, and
its fix covers them too. A DEEP pass (with the adversarial reviewer) has not been run on this change.

- **Medium after any same-chain redeploy, nil at launch:** the signer's outcome draw was an HMAC of
  (chainId, namespace, commitId) under `SIGNER_DRAW_SECRET`, with no contract address. Commit ids
  restart at 0 when a contract is redeployed, and the retired contract's outcomes stay public in
  its events. So a redeployed Prestige or Rolls would repeat the old outcome for every id, and a
  redeployed Letters the old pack's letters. A contract caller (a staker, or a caretaker named on
  `Staking`) can pick its slot: `commitId = commits.length`, so it reverts unless the count is the
  one it wants. Two scanners found it. Their claim that Sepolia outcomes predict mainnet ones is
  false: the chain id was already in the hash. Fixed: every draw hashes the issuing contract's
  address (`signer.ts`, now a required, checked argument), and a pack's stored draw is keyed by
  the Letters address (`c:<letters>:<commitId>`). The daily's draw hashes the Letters address too,
  while its stored row stays keyed by identity and day (`d:<key>:<day>`), which the X daily gate reads.
  The test is the exploit: `tests/signer-draw.test.ts` "every draw is bound to the contract", which
  fails on the old hash. Mainnet launch is a first deploy, so there was nothing to replay there.
  On Sepolia, the deploy of this fix changes the draw for whatever is unrevealed at that moment: an
  open roll or ascension, an unrevealed pack (its stored row sits under the old key, so it gets a
  second valid draw), and today's daily for anyone without a stored row. It is a testnet, so this is
  accepted, not engineered around.
- **Low, not fixed (the owner's call):** `prestigePity` and `attemptOpen` are keyed by token, and
  `Words.dissolve` clears only the stage. A word dissolved with an attempt open, then claimed again,
  keeps that attempt and its pity. Nobody profits: in this path the stage can only fall, and pity
  only ever rises through paid misses. The open attempt doesn't block anyone, because the reveal is
  permissionless, the signer route serves any commit, and the game finishes an open attempt it
  finds on a word before charging for a new one. The game now says "Finished an earlier ascension"
  when that attempt belonged to another owner or stage, instead of announcing its outcome. Binding
  the state to `Words.claimedAt` (as `Staking` does) would close it, at the cost of a sixth commit
  field, a new ABI, and another Sepolia redeploy.
- **Low, operational:** the migration script (`DeployPrestigeLadder.s.sol`) retired the old Prestige
  as a collector only after the splits and the new deploy. A commit landing in that gap would be
  paid but never revealable once Words trusted the new contract. The Sepolia run stranded nothing:
  the old Prestige has 0 commits. The retirement is now the first transaction, Words trusts the new
  contract before it collects, and a `PRESTIGE_MAX_LEVEL` above 255 is refused instead of truncated.
  Mainnet launch uses `Deploy.s.sol`, not this script.

Checked and dropped: signature replay (the digest binds contract, chain, commit, token, owner, and
outcome, and `revealed` is set first), reentrancy (`nonReentrant`, flags written before every
external call), the stage fee's arithmetic (checked, and `level < maxLevel` at both commit and
reveal), and a stage moving between commit and reveal (one open attempt per word, and only its own
reveal can raise the stage). Noted for the operator: `params.prestige.baseByLevel` has five entries,
so raising `maxLevel` past 5 also needs a sixth stage's odds, or the signer falls back to 40%.
On Sepolia, a tester's word has climbed all five stages in 14 signed reveals: every miss raised its
pity by one, every hit reset it, and each commit recorded the stage it was paid at.

### Fourth internal pass (2026-11-25): the Shop

`Shop.sol` and `adapters/UniV4UsdcWordAdapter.sol` are new (decisions.md #22). The `solidity-auditor`
skill ran in DEEP mode on them and the Base Sepolia mocks (`MockUSDC`, `MockUsdcWordAdapter`): four
vector scanners (170 vectors) and the adversarial reviewer, with FeeCollector, FeeRouter, and
SaleFees as read-only context. The local skill is version 1; upstream is 4.1. The adversarial
reviewer checked the adapter's Universal Router and v4 encoding against the published constants and
found no error, and the Base fork test runs the real route (`test/ShopFork.t.sol`, skipped without
`BASE_RPC_URL`: a $0.20 swap got 99.34% of the two pools' mid price).

- **Medium, fixed: a permissionless `sweep` could be sandwiched in one transaction** (two
  scanners and the adversarial reviewer). An attacker pushes the $WORD pool, calls `sweep(0)`, and
  unwinds, so the waiting USDC fills at the floor. Fixed: a sweep swaps at most `maxSweepUsdc` ($100
  by default, owner-set within $1–$1,000) and runs once a block, so one transaction can take at most
  the floor's gap on one chunk, and moving a ~$19K pool that far costs more in its own fees. Anyone
  may still sweep (the spec). The keeper passes a minimum from the live price, above the floor.
- **Medium, fixed: `sweep` was all or nothing**, so a backlog whose own price impact passed the floor's
  margin could never clear. The same chunks drain it (`test_sweep_chunksDrainABacklogTheFloorCantTakeAtOnce`).
- **Medium, fixed: `setPeg` moved the floor at once**, which made the slippage cap and the adapter
  delay moot (an owner could set a near-zero floor, then sandwich). The peg now moves only with the
  route: `proposeRoute(adapter, pegSource, pegPackUsdc)` → `acceptRoute` after `ROUTE_DELAY` (2 days),
  in public (`test_pegChangeWaitsTheDelayToo`).
- **Before a mainnet Shop: re-scan the fixes (done: the fifteenth pass).** The route delay (`proposeRoute`/`acceptRoute`) and the
  sweep cap were written after this pass's scan, from its findings; they are tested but have not been
  scanned themselves. Run the skill again on `Shop.sol` before the mainnet deploy.
- **Before a mainnet Shop: measure the sweep-sandwich claim on a fork (done: the fifteenth pass).** That a $100 sweep is not worth
  sandwiching (the attacker's own pool fees outweigh the gap to the floor) is argued from the pool's
  depth (~$19K) and the hook's fees, not measured. Measure it on a Base fork against the live pool
  (push the price, sweep $100, unwind) and set `maxSweepUsdc` from the result before mainnet.
- **Accepted: the floor trusts a peg with no freshness check.** The price keeper moves Letters'
  `packPrice` only on a 5% drift, so its age says nothing about its accuracy, and a stale peg can sit
  up to that much (plus the price keeper's lag) off the market. Too high, and swaps wait (safe). Too
  low, and a sandwich gets more room, bounded by the sweep chunk above and by the buyer's own price on
  a purchase. A compromised price-keeper key can lower the peg within Letters' clamp (20% per 5 minutes),
  which loosens the floor but can never change the route. The mainnet price keeper key must be set.
- **Low, not fixed: `buy` has no maximum price.** A price raise can land before a buy that rides a
  standing allowance. The app approves the exact price, so only a wallet that pre-approved more is
  exposed, and the owner sets the prices.

Checked and dropped: reentrancy through the adapter or router (one `nonReentrant` lock on every entry,
and `swapAndRoute` is self-only; tests re-enter both ways), the try/catch frame (a revert undoes the
adapter's pull and the routing together; a starved frame only defers), the measured `$WORD` delta (an
adapter that lies about its output delivers nothing and the frame reverts), permit front-running (the
allowance stands), the v3 leg's zero minimum (the v4 leg and two balance checks cover the whole route),
and the mocks' vouchers (they bind contract, chain, caller, profile, and day).

### Fifth internal pass (2026-11-26): the first-day gate in Words

`Words.sol` gained the gate (decisions.md #51): `gatedUntil`, `MAX_GATE`, `setGate`, `claimSigner`,
`setClaimSigner`, and a second `claim` that takes a voucher; the old `claim` was split into
`_checkClaim` and `_finishClaim` so both forms share one path. The `solidity-auditor` skill ran on
`Words.sol` (with `FeeCollector` and `RepegKeeper` as read-only context): four vector scanners, all
170 vectors classified. The local skill is version 1; upstream is 4.1. No adversarial reviewer this
pass (the default mode; run DEEP before mainnet, see below).

- **No finding at or above the confidence threshold (80).**
- **Below the threshold (70), handled off-chain: a voucher has no nonce.** The same wallet can
  claim the gated word, dissolve it, and claim it again with the same voucher until its deadline.
  That is one wallet and one word (`test_Gate_voucherReuseIsTheSameWalletAndWordOnly`), so nothing
  is taken on the chain. It would break the one-word-per-profile limit only if the server counted
  words HELD. It doesn't: it counts vouchers issued, and gives a slot back only when the chain's
  `Claimed` history shows the voucher expired unused (`lib/sets/voucher.ts`, `tests/set-vouchers`,
  `scripts/sets-db-check.ts`). A nonce in the contract would cost a storage write on every gated
  claim to enforce what the count already holds.
- **Checked and dropped:** a gate bypass (both `claim` forms run `_checkClaim`, and `_finishClaim`
  is the only mint path; the token id is the keccak of the same bytes the Merkle leaf and the A–Z
  check use); cross-contract and cross-chain replay (the digest names this contract, the chain id,
  and a kind tag: `test_Gate_noOtherVoucherPassesForOne`, `test_Gate_voucherIsForThisChainOnly`);
  a mempool copy (the digest names the caller); signature malleability and a zero signer (OZ
  `ECDSA.recover`; the signer is never zero); reentrancy (one `nonReentrant` lock on both claims
  and `dissolve`, the escrow written before `_safeMint`); the check order (unchanged for an
  ungated word: `test_Gate_ungatedClaimIsUnchanged` sends the old selector by raw call); `setGate`
  with duplicate ids, on a claimed word, or past the cap.
- **Operational, not a code bug: the order of a release.** `setGate` must land BEFORE the
  `setDictionaryRoot` that releases the words, or there is a moment when one is claimable without
  its gate. The release builder emits them in that order as one batch
  (`test_Gate_releaseSetsTheGateBeforeTheRoot`; `lib/sets/server.ts` `planRelease`), and leaves
  out any word somebody already holds, since `setGate` reverts on one.
- **Seen by two scanners, older than this change, not fixed:** `dissolve(tokenId, word_)` emits the
  caller's `word_` in `Dissolved` without checking it against `tokenId`. An owner can log a wrong
  label for their own token. Nothing in the app reads that string (it keys on the indexed
  `tokenId`). A one-line check would close it, and Words is redeployed for the gate anyway: the
  owner's call.
- **Before mainnet:** run the skill in DEEP mode (the adversarial reviewer) on the final
  `Words.sol`, with the current skill version.

### Sixth internal pass (2026-11-27): the owner's metadata refresh in Words

`Words.sol` gained `refreshMetadata(uint256[])` and `refreshAllMetadata()` (decisions.md #53; the
owner, 2026-11-27: "Metadata refresh function"), and the event `BatchMetadataUpdate`. Both are
owner-only and only emit ERC-4906 events: they read and write no storage and touch no token. The
`solidity-auditor` skill ran on `Words.sol` again: four vector scanners, all 170 vectors
classified. The local skill is still version 1 (upstream 4.1), and this was the default mode.

- **No finding at or above the confidence threshold (80), and none in the new functions.** The
  scanners checked them for access control (`onlyOwner` on both), an unbounded loop (the owner's
  own calldata bounds it: self-inflicted at worst), and duplicate ids (an event twice, nothing
  else).
- **Below the threshold (70), the same finding as the fifth pass, still not fixed:**
  `dissolve(tokenId, word_)` logs the caller's `word_` without checking it against `tokenId`. The
  owner was asked on 2026-11-27 and did not choose the one-line check. Nothing in the app reads
  that string.
- **Tests:** `test_MetadataRefresh_emitsForEachWordAndChangesNothing` (one event per id in order,
  no other event, no state moved, an empty list is quiet, a holder can't send it) and
  `test_MetadataRefresh_allWordsAtOnce`. `forge test`: 154 pass. Words is 15,337 bytes.
- **Before mainnet:** unchanged. Run the skill in DEEP mode on the final `Words.sol`, with the
  current skill version.

### Seventh internal pass (2026-11-27): the claim fee by rarity in Words

`Words.sol` charges a claim by the word's tier (decisions.md #60): each dictionary leaf is
(word, tier) (`keccak256(bytes.concat(keccak256(abi.encode(word, tier))))`, OZ leaf types
`["string","uint8"]`), both `claim` overloads take the tier, `claimFee(tier)` = `claimPrice ×
tierMultiplierBps[tier] / 10,000`, `setTierMultiplier` (owner, 1× to 20×, `TierMultiplierSet`), and
`ClaimFeePaid(tokenId, payer, tier, fee)` beside an unchanged `Claimed`. The `solidity-auditor`
skill ran on `Words.sol` in filename mode, focused on this diff: four vector scanners, all 170
vectors classified. The local skill is still version 1 (upstream 4.1).

- **No finding at or above the confidence threshold (80).** The scanners traced the tier through
  both overloads (a wrong or out-of-range tier fails before any transfer: `BadTier`, then the
  proof), the leaf encoding (a double hash of `abi.encode`, so an inner node can't pass as a leaf),
  reentrancy around the fee and the mint (one `nonReentrant` lock, escrow written before
  `_safeMint`), the multiplier bounds and casts, and rounding (`claimFee` multiplies first; the
  floor loses under one wei and favors the claimer).
- **Below the threshold (55), accepted, not fixed:** neither `claim` takes a maximum fee, so a
  price-keeper repeg (clamped, once per 5 minutes) or an owner `setTierMultiplier` / `setClaimPrice`
  that lands first raises what an already-signed claim pays, up to the claimer's allowance. Every
  mover is privileged, the base had the same property before, and the app keeps max $WORD
  approvals by the owner's ruling (decisions.md #14). The ladder makes a base move up to 8× larger
  in $WORD for a Mythic word.
- **Noted by two scanners, handled off chain:** the contract can't check that the root holds each
  word once; a root with a word under two tiers would let a claimer pick the cheaper leaf. The
  tree builder (`lib/onchain/dictionaryTree`) throws on a duplicate word, and every root is built
  there.
- **The fifth pass's note stands:** `dissolve(tokenId, word_)` still logs an unchecked `word_`.
- **Tests:** `test_ClaimFee_*` (each tier's fee and event, a wrong tier fails the proof, the
  multiplier and the base both move the fee, the bounds and owner-only, the constructor refuses a
  bad ladder, a repeg scales every tier, a gated claim pays the tier's fee, dissolve and re-claim
  pays it again, the split is unchanged), with a tree built by `@openzeppelin/merkle-tree` in
  TypeScript as their fixture, so the leaf can't drift from the app's. `forge test`: 162 pass.
  Words is 16,214 bytes (the limit is 24,576).
- **Before mainnet:** unchanged. Run the skill in DEEP mode on the final `Words.sol`, with the
  current skill version.


### Eighth internal pass (2026-11-28): collection metadata in Words and Letters (decisions.md #73)

The diff: Words is named "Lexigotchi Words" (LEXIWORD; it was "Lexigotchi Word" / WORD-NFT).
Letters gets `name` "Lexigotchi Letters", `symbol` LEXILETTER, and `LETTER_IDS` = 52 as public
constants. Both get ERC-7572's `contractURI()`, an owner-only `setContractURI`, and
`ContractURIUpdated()`. `Letters.setURI` now emits ERC-1155's `URI(newuri, id)` for ids 0..51 (the
standard: "Changes to the URI MUST emit the URI event"), and the owner-only
`Letters.refreshMetadata(ids)` emits `URI(uri(0), id)` for each id named. No constructor changed.
`Deploy.s.sol` sets the contract URIs after deploy from `WORDS_CONTRACT_URI` and
`LETTERS_CONTRACT_URI`, as it sets the base URI. The `solidity-auditor` skill ran in filename mode on
both files (four vector scanners, all 170 vectors classified; the local skill is behind upstream).

- **No finding at or above the confidence threshold (80), and none below it.** Every addition is
  owner-only, writes at most one new string slot (`contractMetadataURI`; neither contract is
  proxied, so the appended slot has no layout risk), makes no external call, and moves no value.
  The 52-event loop is a constant bound. The names are constants with no storage.
- **A cross-check one scanner asked for, outside its bundle:** `Letters.upgrade` mints id
  `letterIndex + 26`, so an index above 25 would mint outside the 52. Rolls refuses one
  (`commitLooseRoll`: `letterIndex > 25` reverts `NoSuchLetter`), and Words passes only the stored
  0..25 escrow index. Unchanged by this diff.
- **The fifth pass's note stands:** `dissolve(tokenId, word_)` still logs an unchecked `word_`
  (the owner did not choose the check, decisions.md #53).
- **Tests:** `test_CollectionNames`, `test_ContractURI_ownerSetsItAndSaysSo` (both contracts:
  empty until set, the event, owner-only, the token URI untouched),
  `test_LettersSetURI_emitsTheUriEventForEveryLetter` (52 events in id order, `uri` agrees), and
  `test_LettersRefreshMetadata_emitsForEachIdAndChangesNothing`. `forge test`: 166 pass. Words is
  16,344 bytes and Letters 16,155 (the limit is 24,576).
### Ninth internal pass (2026-11-30): a round of rolls in Rolls (decisions.md #94)

`Rolls.commitLooseRolls(uint8[] letterIndexes)` commits one ordinary loose roll per letter in one
transaction. It checks every index (`> 25` or not held reverts `NoSuchLetter`; an empty list
reverts `NoRolls`), takes `rollPrice * n` in ONE `_collect` routed as `FeeSource.ROLL`, then calls
the existing `_commit` once per letter, in order. No other function changed and no constructor
changed. Reviewed by hand, line by line against the single-roll path (the `solidity-auditor` skill
was NOT run on this diff).

- **The odds can't move.** Each `_commit` snapshots its own `(owner, letter)` pity, exactly as
  `commitLooseRoll` does, and the reveal is unchanged. A repeated letter reverts `RollOpen` at its
  second `_commit` (the first opened that letter's roll), so a round can never hold two open rolls
  on one letter: the banking hole the one-open-roll rule closed stays closed. A letter with an
  unfinished roll reverts the same way. The repeat rule also bounds a round at 26 commits.
- **Money.** The fee is collected before the commits; any revert after it (a repeat, an open roll)
  reverts the whole transaction, transfer included, so nothing is charged for a refused round
  (`test_Rolls_roundRefusesARepeatedLetter` checks the balance). `rollPrice * n` is checked
  arithmetic. One routed amount splits within a few wei of n separate ones (bps rounding).
- **Reentrancy and gas.** `nonReentrant`, like every commit; the only external calls are the
  Letters balance view and the trusted token and FeeRouter, as in a single roll. An over-long list
  only costs its own caller: past 26 distinct indexes the next one must repeat and reverts.
- **No caretaker path.** Loose letters are `msg.sender`'s own, as in `commitLooseRoll`; word rolls
  are unchanged.
- **Reveals.** Unchanged. The server finishes a round through Multicall3 (`aggregate3` with
  `allowFailure`); `reveal` is permissionless and binds the commit's stored owner, so the caller
  being Multicall3 changes nothing.
- **Tests:** `test_Rolls_roundIsOneRollPerLetter` (three fees, consecutive ids, each letter's own
  snapshot including a letter with a miss behind it, the 75% pool share of the routed fee, and
  three independent reveals), `test_Rolls_roundRefusesARepeatedLetter`,
  `test_Rolls_roundRefusesALetterWithAnOpenRoll`, `test_Rolls_roundRefusesEmptyAndLettersNotHeld`.
  `forge test`: 196 pass, 1 skipped. Rolls is 8,606 bytes (the limit is 24,576).

### Tenth internal pass (2026-12-01): the owner key's limits (decisions.md #95)

The owner asked that the owner key not be able to name itself to the roles that move players' value
("contracts only, set once"), and that the keeper's epochs be capped ("cap it"). Reviewed by hand
(the `solidity-auditor` skill was NOT run on this diff).

- **`FeeRouter.setPayers`** reverts `PayersAlreadySet` once any payer is set, and `PayerNotAContract`
  for an address with no code or the owner itself (`ZeroAddress` for zero). The deploy's one call is
  the only one. A payer bug now needs a whole-suite redeploy; the old router's payers keep paying
  out what it holds, so nothing is stranded unless the payer itself is broken.
- **`Letters.setUpgrader`** adds only a contract that isn't the owner, and only until
  `lockUpgraders()` (one-way, `upgradersLocked`); removing an upgrader always works, since it only
  takes power away (it can stop rolls: a DoS the owner already had through the signer).
  `Deploy.s.sol` locks right after Rolls and Words (`tests/owner-key-limits.test.ts`).
- **`Letters.setForger`** names a Forge once (`forgerNamed`), a contract that isn't the owner, then
  takes only `address(0)`: the Forge can be switched off, never replaced or switched back on.
- **`MerkleEpochs.openEpoch`** calls the stream's `_checkOpen` before pulling.
  `YieldDistributor`: `epochId == block.timestamp / 1 days` and `amount <= poolBalance * 100 / 10_000`
  (`NotToday`, `OverDailyCap`). Nothing else pays out of the pool between the keeper's read and its
  send, so the keeper's floor(bucket × 1%) always fits. `Bounty`: `epochId == day / 7 - 1`
  (`NotLastWeek`), weeks counted from Unix day 0, a Thursday, as the keeper's `bountyPeriodToSettle`
  does; the bucket pays out whole each week by design, so its size needs no cap.
- **What is left, on purpose:** the first wiring (the owner could wire a malicious contract at
  deploy: the registry's checks after the day confirm the suite's own addresses), the one Forge
  the owner may name later, and `recoverUnclaimed` with `setClaimWindow(0)`: a keeper could open an
  unclaimable epoch and the owner recover it at once, bounded by the epoch caps (a day's 1%, a
  week's bounty).
- **Missed in this pass (Bugbot on #482, the same day):** `Words.setRolls`, `Words.setPrestige`,
  and `Rolls.setStaking` still take any nonzero address at any time, the owner's own included.
  `Words.rolls` can raise any word's escrowed letters (`applyUpgrade`: Words stays a Letters
  upgrader after the lock), and `Words.prestige` can bump a word past `Prestige.maxLevel`
  (`bumpPrestige` has no cap, and the keeper weights 1.10 to the level). Either moves earnings and
  bounty weight for free, bounded in money by the epoch caps above. `Rolls.setStaking` decides who
  Rolls treats as a staked word's holder. Left open for the owner (`docs/next-redeploy.md` section 1);
  he chose a lock used later: see the eleventh pass.
- **Gas and size.** Each check is a few reads; Letters stays well under the limit.
- **Tests:** `test_FeeRouter_payersAreContractsNamedOnce`,
  `test_Letters_upgradersAreContractsAndLockForGood`, `test_Letters_forgeIsNamedOnceAndNeverReplaced`,
  `test_Yield_aDayOpensOnlyTodayAndAtMostOnePercent`, `test_Bounty_onlyTheWeekThatJustEnded`; the
  three existing epoch tests now open today's day at 1%, and the forge test's Forge is a contract.
  `forge test`: 201 pass, 1 skipped.

### Eleventh internal pass (2026-12-01): Words' raisers and Rolls' Staking lock when the owner says

The tenth pass missed three setters (Bugbot on #482). Asked, the owner chose "add a lock, use it
later": the roles stay replaceable while the game is tested, and lock for good when he says.
Reviewed by hand (the `solidity-auditor` skill was NOT run on this diff).

- **`Words.setRolls` / `setPrestige`** go through `_checkRaiser`: `RoleLocked` once
  `raisersLocked`, `ZeroAddress`, and `RoleNotAContract` for the owner or an address with no code.
  `lockRaisers()` is one-way and refuses while either role is unset (a lock on zero would end word
  rolls or ascension for good). Locking does not stop the named Rolls or Prestige from working.
- **`Rolls.setStaking`** takes a contract that isn't the owner, or `address(0)` (unsetting only
  stops the staked-word paths: `beneficialOwnerOf` and the caretaker check skip a zero Staking),
  until the one-way `lockStaking()`, which refuses while it is unset.
- **What is left, on purpose:** until the locks, the owner can still name a contract it deployed
  (contract-only refuses its own key, not its code), so the Terms call this a lock, not a limit,
  until it is used. `Deploy.s.sol` names each role once and calls neither lock
  (`tests/owner-key-limits.test.ts`); locking is a mainnet step (`docs/next-redeploy.md` section 7).
- **"Contract only" is `code.length > 0`**, here and in the tenth pass (payers, upgraders, the
  Forge). A wallet with an EIP-7702 delegation has code (23 bytes: checked in a throwaway forge test
  with `vm.signAndAttachDelegation`), so it passes. What every one of these checks guarantees is
  "not the owner key itself", so the Terms and these records never say "never a wallet".
- **Size.** A flag, two errors, and one check each.
- **Tests:** `test_Words_raisersAreContractsAndLockWhenTheOwnerSays` (a word roll still raises a
  letter after the lock), `test_Rolls_stakingIsAContractAndLocksWhenTheOwnerSays`. `forge test`:
  204 pass, 1 skipped.

### Twelfth internal pass (2026-12-01): salted dictionary leaves in Words (decisions.md #108)

Reviewed by hand; the auditor skill was not run.

- **The change.** A dictionary leaf is `(word, tier, salt)` (OZ StandardMerkleTree double hash of
  `abi.encode(string, uint8, bytes32)`), and both `claim` overloads take `bytes32 salt` after
  `tier`. Nothing else reads the salt: the token id is still `keccak256(word)`, the fee is still
  the tier's, the gate and the voucher are unchanged. The voucher's checks move into
  `_checkVoucher` (the extra argument ran the overload out of stack), same checks, same order.
- **Why.** Every claim's proof is public calldata. With unsalted leaves anyone can compute every
  candidate leaf from the public dictionary and its public tiers, match a proof's siblings, and
  work out which words the root leaves out (the held-back sets): a simulation rebuilt 162 of a
  307-word held set from 60 proofs, with no false hits. With salts, a sibling matches no leaf an
  outsider can compute (`tests/dictionary-salt.test.ts`).
- **Trust.** The salts are an HMAC under the backend's secret. The owner already decides which
  leaves `dictionaryRoot` admits, so the salts add no power: a wrong or lost secret only means
  proofs that fail, mended by a new root (`setDictionaryRoot`). A claimer can't pick a cheaper
  leaf: one leaf per word, as before, and the proof fixes tier and salt together.
- **What it doesn't hide.** A claimed word's own salt is public once claimed (it is in the call),
  which says nothing about another word. The backend's proof route still answers, one word at a
  time and limited per address, whether a word is offered.
- **Deploy.** `Deploy.s.sol` requires `DICTIONARY_ROOT` (the salted root from `npm run sets --
  reserve`); `economy.json`'s root is the unsalted reference and is never the fallback.
- **Tests:** `test_Claim_needsTheLeafsOwnSalt` (no salt, another word's salt, its own); the tier
  tests' tree regenerated with salts by the app's own library; every claim in the suite names its
  salt. `forge test`: 205 pass, 1 skipped (with the eleventh pass's tests).

### Thirteenth internal pass (2026-12-02): a round of letters inside one word in Rolls (decisions.md #94)

`Rolls.commitWordRolls(uint256 tokenId, uint8[] positions)` (PR #524) commits one ordinary word
roll per position in one transaction: the same owner-or-caretaker check as `commitWordRoll`, every
slot read first (a raised one reverts `AlreadyRaised`), `rollPrice * n` in ONE `_collect` routed
as `FeeSource.ROLL`, then `_commit` once per position, pity keyed on the beneficial owner. It is
not deployed anywhere yet: Base Sepolia's Rolls predates it. The owner asked for this pass before
mainnet (2026-12-02). The `solidity-auditor` skill in DEEP mode on `Rolls.sol`, with `FeeCollector.sol`
and `RepegKeeper.sol` (four vector scanners and the adversarial reviewer). **The installed skill is
version 1; version 4.1 is current.** The points the scanners couldn't see (they had no `Words.sol`)
were checked by hand.

- **No finding at or above the threshold (80).** The four scanners found nothing. The adversarial
  reviewer found three below it, none in `commitWordRolls` itself: each was already true of the
  single-letter functions or of the shared mixin.
  - **[75] A price can compound across cooldown windows** (`RepegKeeper`, shared by Letters, Words,
    Rolls, Staking, and Prestige). One `maxMoveBps` move (2,000 at deploy) per 5 minutes lets a
    leaked price keeper multiply a price by 0.8 or 1.2 twelve times an hour. Invariant 6 holds as
    written (no compounding in one transaction), but the 25%-a-day cap lives only in the off-chain
    keeper (`src/lib/keeper/repeg.ts`, `dayCapBps`). The owner's answer to a leak is
    `setMaxMoveBps(0)` or a new `setPriceKeeper` on the five contracts. Not fixed: whether to add a
    daily anchor to `RepegKeeper` before mainnet is the owner's call.
  - **[75] No fee cap on a commit.** Every commit charges the `rollPrice` in force at inclusion (a
    round, n times it), and the game's allowance is the maximum (decisions.md #14), so a repeg that
    lands after the quote charges up to `maxMoveBps` more per letter. The same is true of every
    paid action with a keeper-moved price. Not fixed: a `maxFee` argument changes every commit's
    ABI and the app's calls, the owner's call.
  - **[65] A stale success can raise a re-claimed word.** `reveal` re-checks a word slot only by
    `words.exists` and its case. If the committer dissolves the word (or transfers it) before the
    reveal and someone claims it again (same `tokenId`), a signed success raises the new claim's
    letter and resets the committer's pity. `Prestige.reveal` re-checks the beneficial owner;
    Rolls doesn't, and its own comment ("the word was dissolved since commit" is a no-op) is true
    only until a re-claim. Only the committer loses, by their own move while a roll is open, and
    the relayer usually finishes a roll in seconds (a roll left "Finishing" widens the window).
    `commitWordRolls` inherits it from `commitWordRoll`. A fix, if wanted: store
    `words.claimedAt(tokenId)` in the commit and compare it at reveal, or Prestige's owner check.
    Not fixed: the owner's call; Rolls is not on mainnet yet, so it can still change.
- **Checked by hand.** A word's escrowed letters are written only at its claim (`Words.sol`
  `_finishClaim`) and deleted at dissolve, so a slot's letter never changes under an open roll. A
  position past 4 reverts at commit (`escrowLetter` indexes a five-slot array) and at reveal
  (`applyUpgrade`'s `BadPosition`). A repeated position, or two slots holding the same letter,
  reverts `RollOpen` at the second `_commit`, and the whole transaction reverts with its fee. The
  caretaker path is `commitWordRoll`'s: a staked word only, paid by `msg.sender`, the commit and its
  pity on the staker.
- **Tests:** `test_Rolls_wordRoundIsOneRollPerPosition`, `test_Rolls_wordRoundAllowsCaretakerOnStakedWord`,
  `test_Rolls_wordRoundGuards`. `forge test`: 208 pass, 1 skipped. Rolls is 9,906 bytes. End to
  end on a fork of Base Sepolia (`scripts/word-round-relay-fork-check.ts`, the new code at the
  deployed address, the real route): all 32 checks passed, the native call 269,788 gas for two
  letters.
- **Before mainnet:** run the skill in DEEP mode on the final `Rolls.sol` with the current skill
  version, as for `Words.sol`, and again after any fix above.

### Fourteenth internal pass (2026-12-02): the three guards of decisions.md #118

The thirteenth pass's three findings, as the owner decided them (decisions.md #118, this PR): a
`maxPrice` (or `maxFee`) on every paid $WORD call (`FeeCollector._atMost`, `PriceAboveMax`), a
daily band in `RepegKeeper` (`REPEG_DAY_CAP_BPS`, 25% from where each price's window opened;
`repegDay(priceId)`; an owner setter clears it), and the Word's `claimedAt` in each word-roll
commit, compared at reveal (`_wordSlotRaisable`). **The skill is now version 4.1** (pashov/skills,
pulled daily), which answers the thirteenth pass's "before mainnet" line. Loop mode, 3 passes of 12
agents each on Opus, on `Rolls.sol`, `RepegKeeper.sol`, `FeeCollector.sol`, `Letters.sol`,
`Words.sol`, `Staking.sol`, and `Prestige.sol` (every contract the change touches, wider than the
owner's "run it on Rolls.sol"), at `b5915e06`, with the uncommitted keeper and route code in view.
The report and the run files are in `.solidity-auditor/` (gitignored); its ledger,
`.solidity-auditor/memory.tsv`, is kept, so the next scan knows these 26 records.

- **The thirteenth pass's three findings are closed** by #118 (the band and the fee caps), and the
  re-claim case of the third by `claimedAt`. A plain transfer still keeps the claim (a lead below).
- **Findings (confidence 75, the threshold):**
  - **The keeper planned from a different day than the contract's band** (`keeper-window-mismatch`,
    all three passes). The keeper measured the 25% from its oldest `Repegged` in a rolling day; the
    contract measures it from the window, which restarts and which an owner setter clears. After
    either, every keeper move was refused for up to a day, and in `Prestige.repegFees` one refused
    leg stopped the other fee too. **Fixed in this PR:** where the registry says `repegDayCaps`, the
    keeper plans from `repegDay` with the block's own clock (`bandRefsFrom`,
    `tests/repeg-band.test.ts`, 9 tests, among them a three-week random walk with owner resets that
    the contract refuses nothing of).
  - **The band's bound was stated too small** (`band-bound-understated`, all three passes, 11 of 12
    agents in the last). A window starts where the last move left the price, and one window allows
    0.75 to 1.25 times its `ref` up to its last second. So a price that sits at one edge of a window
    near its end (an honest move after a big swing can leave it there) can be swung across that end
    to about 2.08x up or down to 0.45x, in five moves of at most 20% over 20 minutes. The NatSpec
    said 1.56x and 0.56x. **The comments now state the real bound; the code is unchanged.** The
    stricter rule (a window keeps its lowest and highest price, and refuses a move that makes the
    highest more than 1.25 times the lowest: at most 1.56x up or 0.64x down across two windows) was
    the owner's choice, and he kept the band as built (2026-12-03, "option B is fine"; decisions.md
    #118).
  - **A pushed pool moves every fee** (`spot-oracle-push`, two passes). The price keeper prices
    every fee from the pool's spot price (`getSlot0`), and its cross-check reads the same pool. In
    a pool about $20K deep, about $1.9K of buying lifts $WORD 25%, the next run cuts every fee about
    20%, and the buyer sells back; at a 1% pool fee the push pays for itself above about $190 of
    fees, and it repeats inside the band. Timed into a window's turnover, it starts the next window
    at the pushed price. **Not in this PR:** before mainnet the keeper needs a time-averaged price
    (the June notes said 30 minutes) or a rule that holds a move until the price stays there.
  - **A holder contract can make the relayer pay again and again for a round reveal**
    (`relayer-gas-drain`, all three passes; a passing proof-of-concept test with 26 open successes
    used about 1,324,000 gas on each repeat). A loose success mints to `c.owner`; a contract that
    refuses the uppercase id makes that reveal revert and the commit stay open; the round relay
    (`sendRollReveals`, Multicall3 with `allowFailure`) is mined and paid each time it is asked, and
    a one-id request takes the same path. A hook that burns gas and then accepts passes every
    estimate, on either path, and the relayer sets no gas limit. **Fixed off-chain in the follow-up
    PR** (no contract change): the relayer estimates each reveal alone before it sends, and one that
    reverts or needs more than its ceiling (250,000 a roll, 500,000 a pack) goes to the player's
    wallet; every roll and pack reveal carries a gas limit (half again on the estimate, never past
    the ceiling); a reveal that was broadcast and failed with its commit still open (a hook that
    acts one way in the estimate and another on chain) is struck for 30 days and handed to the
    wallet; and a round's commits must share one owner. `scripts/round-relay-fork-check.ts` runs a
    holder that refuses UPPERCASE (`contracts/test/mocks/RefusingHolder.sol`): asked four more
    times, the relayer sent nothing more. Before the fix the same check fails: the first ask paid
    for all five successes inside the batch (each reverted), and the next round ask sent the five
    again; only the relayer's one-minute memory of an exact repeat on one server held back the rest
    (the single-roll ask was refused by the wallet library's own estimate).
- **Leads** (no exploit proved, a trusted role only, or accepted):
  - `Rolls.reveal`: after a plain transfer, the old owner's word-roll success raises the new
    holder's letter and resets the roller's pity (#118 accepts it). The reveal route gives any caller
    a roll's outcome before the reveal lands, so a buyer could fill a listed word's order first and
    take the raise (the game holds back listed letters from rolls, #115, but not listed words); no
    race against the relayer was proved. When the owner removes Rolls as an upgrader or replaces it
    in Words, every open success reverts for good and keeps `rollOpen`.
  - `Prestige`: an open attempt and its pity stay with the word after a dissolve and a new claim
    (Prestige stores no `claimedAt`); one call to the open reveal route clears the lock, and the
    inherited pity gives one cheap try. Replacing Prestige in Words makes its open successes revert.
    The ascension reveal route also gives the outcome early; Staking holds the word, so no use was
    found. `repegFees` reverts both fees when one leg fails, like `repegPrices`.
  - `Letters`: the ETH paths (`commitPackETH`, `commitDailyETH`) take no price cap and trust the
    router's reported output (`setSwapRouter` is outside #95's set-once rule; no router is set and
    the app calls neither). A low `packPrice` makes `Shop.floorFor` and `ItemFees.quote` ask too
    little $WORD. A buyer contract can refuse a pack draw and wait for a new one, and one with a
    costly mint hook makes the relayer pay for each relayed pack reveal.
  - `RepegKeeper`: a keeper call built before an owner price change can still replace it (the
    keeper's new re-read narrows the gap; the call takes no expected old price).
  - `Words`: a raise or a dissolve and re-claim leaves a live Seaport order on the token id;
    `dissolve` logs a word it does not check; one claimed word makes the whole `setGate` batch
    revert.
  - `Staking`: a new claim in the same second as the old claim's last wake starts asleep, and a
    player who keeps each word in its own unlinked wallet gets a free snack for every word (the
    voucher route needs no identity, unlike the free daily letter; about $0.02 a word a day).
    **Fixed off-chain** (decisions.md #119, `free-snack-sybil`): the voucher route signs only for a
    staker's profile with a Farcaster account, an X account older than 90 days, or a
    Coinbase-verified wallet (`resolveFreeIdentity`, the free letters' own check), and holds the
    day's snack for that identity before it signs, so one identity takes one snack a day however
    many profiles it vouches for (`lib/onchain/snackIdentity.ts`; `tests/free-snack-route.test.ts`).
- **Rejected:** a pity ratchet on a voided success (each commit pays the full fee, so throwing a
  success away to keep a high pity never pays: about 1.97 fees a raise in plain play against 2.05
  with rolls spread over several wallets), and a dependency swap.
- **Also fixed in this PR** (from the leads): the keeper reads every price again just before it
  sends, and skips a plan built before an owner price change (`pricesUnchanged`, result
  `price_changed`); the NatSpec of `Letters.repegPrices` says a bad leg reverts the whole call; the
  Rolls comments say a plain transfer keeps the claim; the `RepegKeeper` NatSpec says the keeper
  plans inside its window.
- **Tests:** `forge test`: 216 pass, 1 skipped. Vitest: 319 files, 4,564 tests. Fork checks on Base
  Sepolia (fresh Anvil forks): the round relay "all passed" (a round capped one wei under the price
  is refused `PriceAboveMax`), the word round relay "all 34 passed", the pack relay "all passed",
  and the repeg check (moves, waits out its cooldown, holds the day cap; 38,809 gas on average).

### Fifteenth internal pass (2026-12-22): the Shop before mainnet (decisions.md #139)

The re-scan and the fork measurement the fourth pass asked for. The `solidity-auditor` skill (4.3),
one pass of 12 agents, on `Shop.sol`, `Cosmetics.sol`, `ItemFees.sol`,
`adapters/UniV4UsdcWordAdapter.sol`, and `DeployShop.s.sol`. No agent found a way for an outside
caller to take a player's cosmetics or the money held. The code after the fixes below is covered by
tests and a fork run, not by another scan.

- **Fixed: an ordinary gas estimate deferred every purchase's swap** (`gas-estimate-forces-deferral`;
  two agents, and measured again here). The swap runs in a try/catch, so a purchase that runs out of
  gas inside the swap still succeeds, and `eth_estimateGas` looks for the least gas that succeeds. On
  a Base fork with the real route, the second and third purchases of a $5 item were estimated at about
  550,000 gas, went through, and left their whole $1 share unswapped. Now `MIN_SWAP_GAS` (1.5M) must
  be left before the swap, or the purchase reverts, so the estimate holds the swap: the same three
  purchases were estimated at 1.60M, used 0.90M to 1.00M, and left nothing waiting. The Shop on Base
  Sepolia predates the fix.
- **Fixed: one push of the price could meet many sweeps** (`multi-block-sandwich`, eight agents; the
  live pools on a fork, with no other trader). One $100 sweep pays a sandwich about nothing ($0.006 at
  best before gas, and no more with a floor near zero). But the rule was one sweep a block, and Base
  makes about five blocks a second: with the peg at the market, a $300 backlog paid about $1 and $1,000
  with the peg 20% low paid $45. A sweep now swaps at most once an hour (`SWEEP_INTERVAL`), so the
  pushed price must stand that long for each chunk. An attacker who holds it against every other trader
  can still take part of a backlog, and with the gas fix a backlog needs swaps that really failed.
- **Fixed: the sweep's size could be raised to where one sweep pays** (`sweep-cap-too-high`). From $200
  a single sandwich earns ($0.5 at $200, $7 to $15 at $1,000). `MAX_SWEEP_USDC` is now $100, down from
  $1,000. This also takes the profit from the next item.
- **Accepted: the owner can still move the floor at once** through `Letters.setPrices`, which the
  route's 2-day delay doesn't cover (`peg-delay-bypass`), and can point the SHOP split at the treasury
  through `FeeRouter.setSplit` (`split-cap-bypass`; the Shop refuses only a jackpot share). Both need
  the Ledger, and at $100 a sweep the first pays nobody.
- **Fixed: a unit of USDC sent to an empty Shop made `sweep` revert**, which held back any $WORD sent
  there (`dust-dos`). Under `MIN_SWAP_USDC` (1,000 units) the swap is skipped.
- **Fixed in the deploy script:** it refuses a `LETTERS` with no pack price and a slippage over the
  Shop's cap (before the cast could cut it down).
- **Fixed in the comments:** the safe order of a route change and a pack retune depends on the
  direction (`proposeRoute`).
- **Known, not fixed:** `buy` has no maximum price (the fourth pass's note stands: the app approves the
  exact price); a proposed route never expires. **A second Shop on the same Cosmetics would number its
  items from 1 again** and mint the old items' ids (`token-id-collision`): before one is ever deployed,
  give it a first item id, or add switched-off items up to the old count. `mintGift` reverts a whole
  batch if one wallet refuses the token, so simulate each batch (the run sheet's gift step says so).

## Suggested external focus

Commit-reveal + voucher signature surface (digest layouts, replay, the KIND tags); FeeRouter
accounting + the `route()` surplus/delivered check; Words escrow + case-state; the Merkle distributors
(funded-at-open vs claimed, claim-window recovery); the lottery-compliance jackpot; and the
`RepegKeeper` clamp/cooldown math.

## Status

`forge build` clean; **153 forge tests** (2026-11-26, with the gate's 10 and the Shop's 49 and its 4 fork tests; incl. the invariant campaign and a cross-language
AnswerChain vector — the schedule generator `scripts/generate-answer-chain.ts` and
`AnswerChain.reveal` share a verified fixture) + **857 vitest** (economy, solvency, signer draws, and the app) green. Known gaps
for the audit/launch (see `README.md` checklist): the production swap-router adapter (deferred —
$WORD-only launch), and an external invariant/fuzz campaign beyond the FeeRouter one here.
