# Lexigotchi — decisions & findings (Phase 0)

Running log of decisions made and things discovered during the Phase 0 build. Specs of
record: `docs/spec/v0.1.md` + `docs/spec/v0.2-changelog.md` (v0.2 wins on any conflict).

## Build decisions

| # | Decision | Why |
|---|---|---|
| D1 | **Standalone repo, modern clean stack** — Next.js App Router, TypeScript, Tailwind, recharts. Not coupled to the LHAW pages-router codebase. | Owner's call; fresh tooling over copy-paste leverage. |
| D2 | **Foundry** for the eventual on-chain layer (not Hardhat like LHAW). | Invariant + fuzz testing is the right tool for the solvency math; the off-chain sim here already encodes the invariants to port. |
| D3 | **Sim/economy core is zero-runtime-dependency TypeScript.** | Runs and verifies via `tsx`/`vitest` independent of the app; the de-risking artifact must not depend on the UI building. |
| D4 | **Dictionary vendored + economy derived in code, asserted against the spec in tests.** | The published tables can never silently drift from the data. |
| D5 | **EGGS = commit + server-signed reveal** (not blockhash). Mirror for rolls/mints; *strengthen* for the jackpot (hash-chain). | See `docs/reference/eggs/PATTERN.md`. |

## Spec corrections found while reconciling Appendix A/B against the real dictionary

These are confirmations-with-footnotes — the spec is trustworthy; three figures needed a
precise reading. All are encoded + tested in `src/lib/economy.ts` / `tests/economy.test.ts`.

1. **Dedup is required and the vendored list is already unique.** The file's `WORDS` export
   (`[...categories].filter(notBanned).sort()`) evaluates to exactly **4,438 unique** words —
   the categories don't actually overlap. (An earlier text-parse suggesting 4,457/19-dupes
   was a regex artifact.) Our `Set()` pass is a defensive no-op. ✅ matches spec.
2. **Supply caps sum to 55,467, not 55,475.** The deployable per-ID caps are
   `floor(slots × 2.5)` and sum to **55,467** — which is exactly what the spec's own Appendix A
   per-letter column sums to. The prose headline "55,475" is the idealized `2.5 × 22,190`
   *before* per-letter flooring. Use 55,467 as the deployed total.
3. **Rarity tier cuts use `floor` percentiles + alphabetical tiebreak.** This reproduces the
   spec's anchor counts exactly (Common 2,219 / Epic 177 / Legendary 45 and the exact
   45-Legendary list). One word straddles the Uncommon/Rare score-tie boundary, so the
   computed split is 1,331/666 vs the spec's 1,330/667 — the **combined 1,997 is invariant**;
   the boundary word's tier is a documented tiebreak, immaterial to gameplay.

## What the Phase 0 sim revealed (v0.2 mechanics)

Run it: `npm run sim` (defaults: 270 days, 800 players, seed 1930). Findings are robust to
seed; **absolute magnitudes depend on player-budget assumptions** (placeholders) — read the
*relative* dynamics, not the exact numbers.

1. **Solvency is structural and holds.** Yield = `rate × pool` (≤ pool) and the jackpot pays
   only what it holds, so no bucket ever goes negative. Asserted every day in the ledger and
   in `tests/economy-model.test.ts`. The spec's "solvency by construction" is real.
2. **The mint sink is finite.** All 55,467 letters mint out (≈ day 69 on the revised ladder;
   the whole dictionary claims out ~day 70), after which the one-time mint/claim revenue is gone
   and the economy runs **only on the recurring sinks — rolls + snacks**. This is the single most
   important long-run insight: the durable economy depends on roll volume and snack burn, not
   minting. (Higher per-letter prices push mint-out slightly later than the old $0.60-pack ladder,
   which completed ~day 64.)
3. **The Rewards Pool finds an equilibrium**, not an ever-rising balance: `pool* ≈
   (daily pool inflow) / (daily distribution rate)`. With UPPERCASE-only yield, early payouts
   are tiny (few uppercase words) and the pool grows; as upgrades accumulate, outflow rises
   and the pool settles toward `pool*`. (The printed `est. equilibrium` uses trailing-30-day
   inflow and assumes it holds — a post-mint-out shape shift can move the true level.)
4. **Jackpot escalation is driven by neglect, not just the early game.** The claim-rush window
   produces the first big rollovers; but after the churn+hunger fix (Bugbot finding #8), a
   *held-but-hungry* word is jackpot-ineligible, so rollovers stay high (~53% of days) even at
   saturation — neglected words can't claim the pot, so it keeps escalating (~57% of days on the
   revised ladder). Player churn + hunger are first-order faucet gates, not flavor.
5. **Strongly deflationary.** Burn (snacks 100% + 20% of mints/rolls + 25% of claims) far
   exceeds treasury accrual — $WORD is net-burned over the run.
6. **Casual players (50% of the base) can be shut out of claiming** and earn ~0% because
   high-budget archetypes win the claim race for unclaimed words. **Caveat: the sim models no
   per-letter secondary trading** (only a macro royalty inflow, added after the Phase-0
   review — see `phase-0-review.md`). v0.2's marketplace (royalty → pool) and showcase (letter
   demand outside the dictionary) are exactly what give low-budget players an economic role.
   A real letter market is the highest-value next sim iteration; until then this is a retention
   flag, not a verdict. **→ now modeled — see "Secondary letter market — sim experiment" below.**

The Phase 0 build was then put through a 5-agent **adversarial review** (3 solvency skeptics +
spec-completeness + art critics). The solvency core survived all three skeptics with **zero
real defects**; the one real (low) finding — a dead royalty faucet — is now fixed, and the art
findings are implemented. Full writeup: `docs/phase-0-review.md`.

## Launch decisions — LOCKED (2026-06-22)

The launch rulings from the decision walkthrough. These are the **live spec** — where they conflict
with the dated analysis below (the $0.05 daily, the "multisig" peg language, the LP-depth lever, the
old pump numbers), **these win**. The findings below stay as the historical record of what the sims
showed; only the *decisions* changed.

1. **Daily mint — FREE, FID-gated**, claimable in Farcaster clients AND the Base App (`base:app_id`
   meta shipped). The FID is the only Sybil gate; never an ungated wallet daily.
   **AMENDED 2026-08-12 — verified-wallet daily added** (Jake's ruling). Two premises broke: Base
   App dropped Farcaster/FID identity on 2026-04-09 (pure Base App users could not claim at all),
   and a fresh FID costs ~$0.30 scriptable — a speed bump, not a wall. The daily is now gated on
   **FID OR a Coinbase Verified Account** (EAS attestation on Base mainnet, KYC-backed, checked
   server-side; `src/lib/onchain/verifications.ts`). Verified wallets use synthetic keys
   `2^160 | address` in the same on-chain `dailyUsed` mapping — zero contract changes, audited
   before build (the contract never interprets the key). Never an *unverified* wallet daily.
   Known ceiling, accepted: one Coinbase account can attest ~3 addresses, so a maximally-equipped
   human = up to 4 dailies/day (1 FID + 3 attested wallets), each behind KYC. Upgrade path: Base
   Verify's per-consumer `identityHash` (strict one-human-one-claim) once access is granted —
   applied via their interest form.
   **AMENDED by #21 (2026-11-25):** 10 free daily letters per profile in all (still at most one a
   day), plus a free pack, from a 30,000-letter budget, ending near 95% of the dictionary claimed.
2. **Campaign airdrop — claim-on-first-open**: the eligible player connects and the signer mints a
   one-time 5-pack voucher to their own wallet (idempotent vs `pack_grants`). No FID→address
   resolution, no gas on no-shows.
   **AMENDED by #21 (2026-11-25):** the free pack is for every verified profile (Farcaster, X, or
   Coinbase-verified), not the campaign's add-and-share reward; the campaign still records both.
3. **Jackpot — operator rake cut 25%→10%** (freed share to burn/pool). **No AMOE** (owner's call);
   the `AnswerChain` skill element is the non-lottery argument — counsel to vet chance-vs-skill.
4. **Full letter supply at launch** (2.5× cap, ~55,467); no metered waves.
5. **Price ladder v1 = current params** (pack $1 · roll $0.25 · claim $0.50 · snack $0.02 · **daily
   free**); owner-tunable post-deploy. Free-daily re-sim: ~$27K demand, mint-out ~day 56, dictionary
   100% ~day 90, solvency holds.
6. **No treasury ETH seeded for liquidity** — launch on the ~$21K book; accept the ~8× pump (peak
   mcap ~$190K, self-heals ~$60K; cost-to-play ~1.1× so players are unaffected). Still publish the
   disclosures (holdings, lock/vesting, reframe copy to play-not-price).
7. **Automated peg — an `onlyKeeper` repeg setter** + guardrails (drift threshold ~5%, max-move
   clamp, min-liquidity floor). Shipped on-chain as `maxMoveBps` (default ±20%) per repeg with a
   hardcoded 5-minute cooldown (`RepegKeeper`); the "~±25%/day" of the original ruling is keeper
   *policy* — the daily cadence is enforced off-chain, not by the contract. Reuses LHAW's
   off-chain $WORD price fetch (same token) but not its one-value-to-one-setter model.
   **Since #78 it runs every five minutes, moves past 1%, and caps a day at 25% from the price 24
   hours before.**
8. **$WORD-only at launch** (`SWAP_ROUTER` blank); ETH-only players use the Buy-$WORD redirect. No
   swap-adapter build.
9. **Mini-app AND general web wallet** play (two connector paths); the free daily stays FID-gated
   (web users sign in with Neynar for it).
   **AMENDED 2026-11-20 — standalone onchain game** (starl3xx's ruling, verbatim): "what I want is for
   people to be able to play without having an account on Farcaster or Base BUT be able to link them
   if they want... it should be a standalone onchain game". The
   WALLET is the account: any wallet connects through the RainbowKit modal (`src/lib/onchain/wagmi.ts`),
   and Farcaster is an optional link (Sign In With Farcaster on the web — Neynar's SIWN retired
   2026-08-14). Linking Farcaster or using a Coinbase-verified wallet still unlocks the free daily,
   because a wallet alone proves nothing about personhood — decision 1's "never an *unverified*
   wallet daily" stands. A wallet-only player plays on packs, so they need $WORD first (decision 8).
   "Link Base" (starl3xx, 2026-11-20, verbatim): "link Base should be the connect to Base button
   provided by Base (I think Let’s Have A Word! uses it?)". So the start screen carries Base's
   official `SignInWithBaseButton` beside the RainbowKit modal (`SignInWithBase.tsx`). It CONNECTS a
   Base Account as the player's wallet: no server session, because no route needs proof of wallet
   ownership, and no wallet-to-wallet merge (see the 2026-11-24 amendment below: Link another wallet
   now joins wallets into one account, by signature). It does not unlock the free daily by itself (a Base
   Account is not a Coinbase-verified wallet).
   Reminders for wallet-only players (starl3xx, 2026-11-20, verbatim): "browser push... no email
   (unless we get it somehow?)". So browser push (Web Push, VAPID), keyed by wallet, ships dark
   behind `WEB_PUSH_ENABLED`; nobody already reached on Farcaster gets the same message twice. No
   email: nothing in the game collects one.
   **AMENDED 2026-11-24 — profiles, X, and email are on** (starl3xx, 2026-11-23: "link X, Farcaster,
   or Coinbase for a free daily letter", "Reminders by email", "Public, with a clear notice"). The
   profile (`sheets/ProfileSheet.tsx`) links X (OAuth 2.0; an X account older than 90 days also
   unlocks the free daily, one letter a day per player across every linked account) and takes an
   OPTIONAL email, confirmed with a 6-digit code, for hunger, daily-letter, and jackpot reminders,
   each with one-click unsubscribe. The player copy now says "an email is optional" instead of "no
   email". The name and picture come only from a linked X or Farcaster account.
   **AMENDED 2026-11-24 — linked wallets** (starl3xx: "i should be able to share a single account
   across multiple wallets (self-custody, farcaster, etc)"). Link another wallet (profile) joins up
   to five wallets into one account, named by its first wallet: one bag, one profile, one free daily
   letter. Each joining wallet signs a link message naming the account (a single-use server code as
   the nonce), so it works across devices and from a Farcaster host. Letters and words stay in the
   wallet that holds them (the contracts act on msg.sender); linking never creates a daily key; links
   are public, like X. Unlinking waits for tomorrow on a day the account took its letter.
   Then (same day, starl3xx: "fix all of those, including move here"): the leaderboard counts an
   account as one player; hunger, winner, and daily-ready reminders resolve by account; and Move
   here lets the holding wallet send its loose letters and held words to another wallet in its
   account (staked words stay; the destination is read fresh from the account; it can't be undone).
   Then (same day, starl3xx: "everything should be profile-based... no matter how they first sign
   in, their profile is built from that"; chose "Yes, automatically" for Farcaster wallets): "you"
   is the player on every screen (usePlayerWallets), the swap board shows players, and wallets a
   Farcaster account verified join the profile on their own (via "farcaster", migration 0009) when
   that FID also verified a wallet the profile already had by signature or as its first wallet. They
   leave when Farcaster stops verifying them; Unlink refuses them.
   Then (same day, starl3xx: "this wallet/profile issue is critically important for the success of
   the game"; yes to both): a GAME WALLET the player chooses (table game_wallets, migration 0010),
   with notices that speak only when it matters (gameWalletAdvice: choose / move to it / switch to it
   / gather), $WORD in Move (opt-in), and a warning before staking off it. Not the profile's first
   wallet by default: that one is sometimes picked by rule. A contract change so any of a player's
   wallets can play and feed is being DESIGNED before mainnet (no contract edits yet).
   Then (same day; starl3xx: "1. yes 2. no for now 3. yes 4. full redeploy"): the caretaker list
   (diff A) is in the contracts, plus a guard so Staking refuses a Word sent to it directly (audit
   scan); caretaker unstake (diff B) is NOT taken; opt-in approvals between a player's wallets come
   later in the app; Base Sepolia gets a full redeploy (testers' testnet items reset).
   Then (same day; starl3xx: "only one wallet per profile should get a free anything"): the free daily
   letter and the free pack are recorded per PROFILE in the database (free_claims), so a profile's
   other wallets are refused even when the Farcaster lookups behind the onchain walk fail. The free
   snack becomes one per profile too (starl3xx: "yes you should design and build it", with the
   mixed-case redeploy): the server signs a voucher naming the caller, the staker, and the staker's
   profile (its account), and `Staking.feedWithSnack` spends `freeSnackDayPlusOne[profile]`. Plain
   `feed` always pays. The snack is the STAKER's profile's, whoever feeds, so caretakers in other
   profiles can't multiply it.
   Open, not yet ruled: whether the game should REMEMBER a link across visits (today the Farcaster
   session is tab-scoped by design, `src/lib/auth/siwfWeb.ts`).
10. **Chain reads — a custom Neon/Drizzle indexer + viem multicall** (not a subgraph).
11. ~~**Prestige OFF at launch** (enable post-cohort)~~ (reversed by #19: ascension, as the word
    ladder, is ON at launch); the secondary-letter swap is P1. **The weekly
    bounty is ON at launch** (amended by starl3xx, 2026-11-23: "the bounty should be on at launch"):
    deploy with `BOUNTY_CARVE_BPS=1500` (params `bounty.carveFraction` 0.15, zero-sum against
    yield), and the keeper's `bounty` job is in the default run. A week pays when it ends: the run on
    the first day of week P settles week P − 1 (`bountyPeriodToSettle`), so players can chase the
    theme all week.
12. **No external audit and no legal review** (starl3xx, 2026-11-21, verbatim): "there won't be a
    security audit (you can find skills to look at this) or lawyer convo". The internal audit with
    the `solidity-auditor` skill replaces the external one (`contracts/AUDIT.md`, second pass); its
    four confirmed findings were fixed before any mainnet deploy.
13. **Copy and sharing, from the first browser-wallet test** (starl3xx, 2026-11-23). The word
    browser is the **Dictionary**, never "Lexidex", in every surface: "“Lexidex” should just be
    “Dictionary”". **Showcase is built for X first, Farcaster second**: "Showcase should be built
    for Twitter first, Farcaster 2nd". So "Post on X" is the primary button, and each share links
    to `/s/<letters>`, a page whose card draws the letters (X shows a picture only for a link that
    carries its own `og:image`). And a tap must never look ignored: "there should be a loading
    indicator or something to indicate to the user that their action has been recorded/submitted
    and is processing" (`src/lib/onchain/actionGate.ts`, the BusyPill). Staking copy says what it
    buys: "stake makes you eligible for the jackpot, but only uppercase, fed words can earn WORD";
    so a word that isn't fully UPPERCASE offers "Stake for jackpot", and the word sheet says why
    Feed is off (`careNote.ts`). A word nobody has fed is "full", not "fed": "this says “fed” but
    there's no feeding necessary/enabled yet. that's misleading". Coinbase renamed Base
    Account to **Coinbase Wallet** ("looks like sign in with Base is now Coinbase Wallet BTW"), and
    every surface says so: "shouldn't this be “Coinbase Wallet”?" Coinbase still ships only the
    sealed "Sign in with Base" button, so it is replaced by our own **Sign in with Coinbase Wallet**
    (`SignInWithCoinbaseWallet.tsx`, same `baseAccount` connector, text only), and the connect
    modal's row is relabeled (`coinbaseWalletAccount` in `lib/onchain/wagmi.ts`). This supersedes the
    2026-11-20 choice of Base's official button.
14. **The server finishes rolls; approvals stay standard** (starl3xx, 2026-11-23). A roll was two
    wallet confirmations, and the second (the reveal) spoiled the result: "the transaction itself
    *spoils* the outcome, by showing an NFT or nothing". Chosen: "Game finishes it". The player
    confirms only the paid commit; `/api/roll/reveal` (`{ relay: true }`) sends `Rolls.reveal` from a
    fourth hot key, `RELAYER_PRIVATE_KEY` (`src/lib/onchain/relayer.ts`, builder code on every
    write), and answers with the outcome read from the mined reveal's event. `Rolls.reveal` is
    permissionless, so no contract change. Without the key, or when nothing was broadcast, the
    player's wallet sends the reveal as before. Packs, the daily letter, and ascension still reveal
    from the wallet and spoil the same way; the same relay can cover them later. Also ruled: the
    unlimited $WORD approval and the one-time letter and word "approve all" stay ("I think
    unlimited spending permission is fine"; "Keep as is").
15. **Showcase shows only your own words; words live in scenes** (starl3xx, 2026-11-24). Reverses
    the free-text Showcase of #13: "Changed my mind: Showcase should only be for words you own
    (people could tweet all sorts of crazy shit otherwise!)". The Showcase now offers the player's
    own words (the whole bag), and `/s/<text>` and its card draw dictionary words only
    (`parseShowcase`, plus `HOUSE_CARDS` for the game's own HEYOO welcome card). Any other link is a
    404, including the free-text shares made before this. The dictionary is the guard, not
    ownership: the page doesn't check who owns the word, because a word changes hands and its case
    changes as its letters are rolled up, and a posted link must keep drawing after both. So a
    hand-typed link can still draw a dictionary word the sender doesn't own. That is the limit, and
    it is harmless. And each word gets a **scene**, its home on the Today stage, in the Showcase,
    and on the share card: "the background is a user’s words’ home habitat, it should be very
    thoughtfully designed and pretty/delightful". The Stage for everyone, redrawn with perspective
    and motion. Trophy Case, Picture Day, Spring, Summer, Fall, and Winter unlock at 3 words and
    stay unlocked ("an Unlock for reaching, say, 3 words spelled"; "unlock should stay open after 3
    words, even if one is dissolved"): the count is every word the bag's wallets have EVER held,
    read from the same transfer scan as the bag (`readWordsHeld`, `unionEverHeld`), so it holds on
    every device with nothing stored. The scene shows the word's mood: grey and foggy when peckish,
    near-grey under thick rolling fog when hungry, clear when fed ("a cool animated, opaque fog";
    no film grain: "not a fan of the grain"). The share link carries the scene (`?scene=`).
    **Where a pick lives** ("make sure you're thinking through how scenes are stored/preserved/tied
    to a user and their profile"): in the browser always, at once (offline, before sign-in, practice
    mode), and in table `word_scenes` (migration 0011, `/api/scenes`) when profiles are on and the
    player already has a profile session, so it follows them to every device and host. A row is
    keyed by the wallet HOLDING the word, not the profile account: the bag knows every word's holder,
    and linking or unlinking wallets moves nothing. A session may save for every wallet in its
    profile account, so one sign-in covers a unified profile (the single-profile work in progress)
    with no change here. A scene pick never asks to sign in: unsynced picks upload the next time a
    session exists, and the newer pick wins when the browser and the server disagree. No onchain
    ownership check on save: a row only changes what its own wallet's words show.
16. **Earnings are paid automatically, and shown wherever a word is** (starl3xx, 2026-11-25, on a
    tester's "If you have a 5/5 uppercase staked and earning $word is there a place to see how much
    has been earned so far?": chose "Paid automatically"). Until now each day's yield share sat in a
    Merkle epoch until the player found a Collect button and signed a claim, and nothing showed what
    a word had earned. `MerkleEpochs.claim` is permissionless and always pays the leaf's baked-in
    account, so the keeper's new `payout` job (after `yield` and `bounty`, in the default
    KEEPER_JOBS) sends every unpaid share's claim itself, batched through Multicall3 with per-call
    failure allowed, oldest epoch first, within 90 s of the cron's 300. No contract change. Cost to the
    operator: about 57k gas per share (171,089 for three in one batch, measured on a Base Sepolia
    fork), about $0.001 per earning word per day at 2026-11-25 Base prices. Players never sign, pay
    gas, or watch the 90-day window close. Display: `/api/rewards/earnings` (each word's earnings
    for the player's wallets, the latest payout day by chain time, anything unpaid), the Earnings
    sheet, a line under the Today stage and the Bag's words, the featured word's bubble, the word
    sheet, the Bag card's coin, the balance sheet, and a toast once per payout. The verb is
    "Collect" (never "Claim", which is spelling a word), kept only as the fallback for a share the
    keeper missed. Practice pays its words on Skip a day, as the keeper would.
17. **Mixed-case claims** (starl3xx, 2026-11-24). Replaces v0.1's "any case, but uniform — Mixed
    sets cannot initiate a claim": "you should be able to spell a word with a mix of any case
    letters". A tester with four UPPERCASE letters found the Spell screen's UPPERCASE tab locked and
    their raised letters missing from the tray, because no five of one case spelled a word.
    `Words.claim(word, uint8 upperMask, proof)` now names each letter's case (bit k ⇒ position k
    escrowed UPPERCASE; 0 all lowercase, 0x1F all UPPERCASE), and `Claimed` carries the mask. Nothing
    else in the contracts changes: the escrow always stored a per-letter mask (raising a letter in a
    word made Mixed words already), so case stays derived, a staked Mixed word is jackpot-eligible,
    and yield still needs all five raised. **The app's quick Claim uses UPPERCASE first** where the
    player holds both cases of a letter ("UPPERCASE first"); picking tiles by hand claims exactly
    the tiles picked. The sim does the same. **Sim effect** (365 days, 1,500 players, seeds 7/11/23,
    vs one-case claims): claims still reach the whole dictionary and solvency holds, but year-one
    all-UPPERCASE words fall 7–15% (838/820/812 → 712/727/756) and yield-eligible words 13–24%
    (373/382/419 → 325/292/329). Lowercase first instead keeps a few more all-UPPERCASE words
    (809/733/766), not consistently, and loses the same yield (322/293/353), so the cause is the
    mixing itself, not which case goes first. Why is not yet traced: a guess is that raised letters
    now spread across many Mixed words instead of waiting to fill whole UPPERCASE ones. Archetype
    ROI moves too (gamblers recoup about 130–145% instead of 100–120%); the staker archetype swings
    between 0% and 80% on every seed and rule, so it says nothing here. **Ships with a redeploy**:
    Words isn't upgradeable and Staking, Jackpot, Rolls, and Prestige hold its address, so the
    app's claim call (`claimCalls`), the `Claimed` event the bag and the keeper read
    (`onchain/reads.ts`, `keeper/scan.ts`), and `abis.ts` switch in the same change that points the
    registry at a Words with this signature, on branch `feat/mixed-case-spell`. Either order alone
    breaks testnet: the app first, and every claim reverts on the old Words; the redeploy first,
    and every claim reverts on the new one and claimed words drop out of the bag and the keeper's
    scan. Until then the deployed Words still takes one case (owner: "Build now, deploy later").

18. **Words sell on the in-game board, in $WORD, with a 10% fee to the Rewards Pool** (starl3xx,
    2026-11-25: "WORD only", "fee rate should be 10%, to rewards pool", and "no counsel"). This
    reverses three earlier calls. "Integrate, don't build" for price discovery: the board is now the
    game's market for words, and OpenSea stays open. The 2.5% in-house fee rate. And ROYALTY → 100%
    Treasury, which existed because marketplace royalties arrive in ETH; this fee is $WORD, so it
    needs no swap. Why: once the dictionary is claimed (about day 70), buying a word is the only way
    a new player gets one, and a unique word is where a price says something (a letter has
    thousands of copies, and the June sim found letter trading changes little). Mechanics: a Seaport
    order offers one Word, through a per-token approval (ERC-721 clears it on any transfer or burn,
    so staking, moving, or dissolving the word kills a stale listing, and a phished signature can't
    reach other words). Its payment is two $WORD items: the price less 10% to the seller, and 10% to
    `SaleFees`, whose permissionless `flush()` routes the fee through FeeSource.ROYALTY (pool 100%,
    less the bounty carve: 85/15 at 1500 bps). The board's server rejects any order that pays less.
    The buyer approves only the price. Staked words can't be listed. The ERC-2981 signal is
    unchanged (2.5% → Treasury, paid in ETH on other venues). No counsel: the owner accepted the risk
    raised at the time, a priced word that earns yield and holds jackpot entries, on a market the
    game runs and takes a cut of.
19. **The economy rewards staked, fed word holders** (starl3xx, 2026-11-25). The goal, in the owner's
    words: "we want them to buy letters, upgrade them to uppercase and stake them as words … the
    economy should be structured to reward staked and fed word holders." Decided after a simulated
    retune (1,500 players, a year, five seeds, archetypes interleaved through onboarding; see below):
    - **Every paid action (packs, the daily letter, rolls, claims, ascension) splits 75% Rewards
      Pool / 10% jackpot / 10% burn / 5% treasury.** Was 40/10/20/30 on mints, 47.5/10/27.5/15 on
      rolls and ascension, 32.5/10/32.5/25 on claims. The pool's daily yield is the one reward that
      needs every step of the loop (buy, raise, stake, feed). The jackpot stays at #3's 10% (two 25%
      options were measured and declined). The treasury never sells, so 5% is a reserve for seeding
      the pool or bounty, not income. Measured: 58% of all spending returns to staked, fed words
      (37% before); a dedicated staker gets back 55¢ per dollar (36¢); about a fifth less burn than
      before; no player type gets back more than it spends (whales 81¢, 83¢ with the whole package).
    - **Snacks stay 100% burned.** Sending half of each snack to the pool would have paid whales
      $1.04 per dollar spent, funded by everyone else's snacks.
    - **Rolls: 40% first try, +15pp per miss, cap 85%** (was 45 / +10 / 85). The average stays about
      1.97 rolls per raised letter (was 1.91): raising is the step the game wants players to take.
    - **Ascension is the word ladder, ON at launch and on Sepolia** (reverses #11). Five stages:
      Gilded 1–4, then Holographic (the gold turns to iridescent foil). First-try odds
      40/35/30/25/20%, +10pp per miss on that word, cap 85%. A stage-N attempt costs N × $0.50
      ($0.50 … $2.50) plus a burned snack: `Prestige.sol` charges `prestigeFee × (level + 1)`
      (`stageFee`), so the price keeper still repegs one base number, and each commit records the
      stage so the signer draws at that stage's odds. 1.10× yield and bounty weight per stage (a
      Holographic Legendary ≈ 12.9× a Common). No cap on holographic words for now: harder odds are a
      setting if they get too common; a hard limit would be a new contract feature. The contract
      change reopens #12's internal audit for `Prestige.sol`.
    - **What the split can't fix:** spending per staked word falls about tenfold from the building
      phase to the late game, and prizes and returns both scale with it, so no split keeps both big
      all year. Paid spending late in the game is the ladder's job. Revisit the split with real
      numbers after a few months (an owner setter, one call per fee).
    - **Found while measuring:** `simulate.ts` onboards archetypes in blocks (casuals first, whales
      last), so at large populations the whales arrive after letters sell out and never play. These
      numbers come from a copy that interleaves them. The repo's simulator still needs that fix, and
      the "Renewable late-game loop" findings below (casual bounty share ~18%, whale yield share
      ~48–52%) came from the block roster and may not hold (interleaved: ~2% and 76%).

**NO MULTISIGS anywhere.** Owner = a single EOA (hardware wallet), used rarely (param ceilings,
`seed()`, upgrades). Keeper = a separate hot key, `onlyKeeper`-scoped (jackpot resolve, epoch opens,
AnswerChain reveal, and now the repeg). This drops the Safe / `transferOwnership`-to-multisig step
from the launch path.

**Pre-freeze contract changes** (must land before the audit freeze — they alter the audited surface):
(1) a free-daily signer voucher on `Letters`, (2) a free-pack signer voucher on `Letters`
(claim-on-first-open airdrop), (3) the 10% jackpot-rake split default, (4) the `onlyKeeper` repeg
setter. All small, riding existing suite patterns.

**Builder code** `bc_bu1cyzms` rides every on-chain action (ERC-8021, `src/lib/onchain/builderCode.ts`).

20. **A jackpot word is drawn at most once, ever** (starl3xx, 2026-11-25: "drawn words should be
    guaranteed not to be drawn again"). Two layers:
    - **The list covers the whole pool.** A seeded answer list defaults to every word in the frozen
      pool, once (`FULL_SCHEDULE_DAYS` = 4,584 days, about 12.5 years; 4,379 for the v2 pool of
      every chain since #107). The old 730-day default (the
      generator's, from #47) would have run out after two years, and the next list could repeat old
      answers. Sepolia's list was re-committed at full length before its first reveal (block
      63,523,610); the same seed kept its first 730 answers.
    - **The contract refuses a repeat (mainnet).** `AnswerChain.wasRevealed` records every revealed
      word, keyed like its Words tokenId, across every list the contract ever holds, and `reveal`
      reverts `AlreadyRevealed` on a repeat. Accepted trade-off: a faulty list stops the jackpot at the
      repeat (and `setHead` can't replace it mid-stream) instead of drawing a word twice. Sepolia's
      deployed AnswerChain predates the guard and relies on the full-length list.

21. **Letter supply 3.0×, and a free pack plus 10 free daily letters for every verified player**
    (starl3xx, 2026-11-25). In the owner's words:
    - "okay yeah let's do 3.0x"
    - "every verified player (FC, X, or CB-verified) gets a free 5-pack at launch and 10 free daily letters"
    - "30K budget is good"
    - On farming: "it would be such a headache to farm this, I feel like, especially since we're giving
      away letters, not words"

    Background: a supply simulation (letters spread across player bags, no trading, 1,500–6,000
    players) found the dictionary reaches 99% claimed after 36–55K letters. At 3.0× (68,760) that
    leaves about 14K letters for latecomers and re-claims. Beyond about 55K, most extra letters never
    end up in a word.
    - **Supply:** `DEMAND_MULTIPLE` 2.5 → 3.0 (68,760 letters; Q 115 → 138). Caps are Letters
      constructor args, so this takes effect at the mainnet deploy; Sepolia keeps 2.5× (57,294) to avoid
      a testing redeploy (starl3xx: "it's okay if we keep the current cap on Sepolia and change it for
      mainnet"). The economy sim (365 days, 1,500 players, seeds 7/11/23) at 3.0× against 2.5×: mint-out
      on day 59 against days 55–56; 99% of the dictionary on day 50–51 either way; solvent either way;
      about $8.7–9.2K burned against $8.3–9.0K; the Rewards Pool's equilibrium $299–368 against
      $198–267; about $33K of $WORD bought to play against $28–29K.
    - **Free letters:** every verified player (Farcaster, an X account older than 90 days, or a
      Coinbase-verified wallet) gets a free 5-pack and 10 free daily letters (at most one a chain day),
      once per profile. Amends #1 (one free letter a day, forever) and #2 (the pack only for the
      campaign). All free letters share a budget of 30,000 (`FREE_LETTER_BUDGET`), and free grants stop
      when the dictionary is about 95% claimed. Server-side only: no contract changes.
22. **The Shop: cosmetics in USDC on Base, split in the same transaction** (starl3xx, 2026-11-25;
    the Lexigotchi Customization Spec, "Money and plumbing"). In the owner's words:
    - "what if we make the add-ons in USDC on base?"
    - "20% should buy $WORD and add it to the reward pool"
    - "ideally, when someone buys something in USDC, the same transaction does the split all in one
      (splitting, buying WORD, adding it where it needs to go, and sending the remaining USDC to a
      treasury/revenue wallet)"
    - "i want to make sure the above prompt doesn't introduce the actual cosmetic / limited items, but
      just lays the infrastructure for when they're added"
    - "we'll also need a way for beta testers to acquire testnet USDC on Base, in order to test this (in
      the swap panel, and/or elsewhere)"

    Why: the shop is the studio's revenue line, so income never depends on selling treasury $WORD,
    and every sale is also buy pressure on $WORD and yield for staked, fed words (#19). Playing stays
    in $WORD. The spec's two rules hold: history travels with the word and taste stays with the
    player, and status can't be bought (cosmetics get the scene and what letters wear, never the tile's
    material, border, or rings).
    - **Mechanics** (`contracts/src/Shop.sol`): an owner-managed registry of prices in USDC, sale
      windows, and supply, EMPTY at deploy; what an item is lives off chain. A purchase sends
      `revenueBps` (80%; the owner may change it, never above 90%) straight from the buyer to the
      revenue wallet, swaps the rest to $WORD, and routes it through FeeSource.ROYALTY like the
      word-sale fee (#18): the Rewards Pool, less the bounty carve. One transaction, no weekly buy (the
      spec's open question on timing is answered by the owner's "same transaction").
    - **The swap never blocks a sale.** It runs in its own call frame inside try/catch: on any failure
      the USDC waits in the Shop, `SwapDeferred` says why, and the sale completes; anyone may `sweep`
      later, and the keeper does it daily beside `SaleFees.flush()`.
    - **The floor reads the price keeper's peg** where it already lives (Letters' `packPrice` for a $1
      pack, #7), so the Shop adds no price-keeper job (the spec: "no price keeper is needed"); every swap
      must buy at least that worth less `maxSlippageBps` (10% by default: the real route's fees measured
      0.7% on a Base fork, and the peg moves only on a 5% drift). No peg = the swap waits, never runs
      unprotected. A Uniswap v4 pool has no built-in TWAP, so the peg is the only onchain price.
    - **No shop money reaches the jackpot** (the spec): a swap refuses to route while the ROYALTY split
      gives the jackpot a share. Nothing here changes Words.sol or the FeeRouter; the FeeRouter's owner
      registers the Shop with `setCollector`.
    - **No owner function withdraws USDC or $WORD** (pinned by `tests/shop-abi.test.ts`). The one
      indirect path, a hostile adapter with a floor near zero, is behind a 2-day public delay: the
      adapter and the floor's peg change together, only through `proposeRoute` then `acceptRoute`.
    - **Sweeps come in chunks**: at most `maxSweepUsdc` ($100 by default) a call, once a block, so a
      sandwich of a permissionless sweep costs more in pool fees than it can take (the internal audit,
      `contracts/AUDIT.md`), and a large backlog still drains.
    - **The route** (`contracts/src/adapters/UniV4UsdcWordAdapter.sol`): USDC → WETH on Uniswap v3's
      0.05% pool, then WETH → $WORD on $WORD's v4 pool (Clanker's, with its dynamic-fee hook), in one
      Universal Router call. The pool key was read onchain and hashes to the pool id. It sits behind
      `IUsdcSwapAdapter`, so a new route is a new adapter, not a new Shop.
    - **Ownership of items is a database record keyed by profile**, filled from `Purchased`, so every
      linked wallet shares it; not tradeable at first. Scene picks move from the holding wallet to
      (profile, word) and clear when the word leaves the profile; the Market says "Scenes and costumes
      stay with the seller".
    - **Testnet only:** test USDC (`MockUSDC`: Circle's permit name "USD Coin" and version "2", 6
      decimals) with a faucet of 25 per profile per UTC day, vouched by the app's signer, because the
      test $WORD faucet has no limit to copy and only the server knows a wallet's profile. One
      placeholder "Test item" on Base Sepolia exercises the flow; never on mainnet.
    - **Still owed before the shop opens on mainnet:** the owner's go-ahead for the mainnet deploy; the
      price keeper key in production, or the floor's peg goes stale; the CDP paymaster allowlist, for
      sponsored buys; and a sales-tax check with an accountant (the spec: Iowa taxes some digital
      products).
23. **Rarity shows on the tiles, and the top two tiers are renamed** (starl3xx, 2026-11-25: "the
    rarity of the letters is ultra important... it should be delightful and amazing and make people
    WANT better rarities"; chosen over several rounds of mocks).
    - **Rename:** Epic becomes **Legendary**, and the old Legendary becomes **Mythic**. Weights,
      counts, and cuts are unchanged (Legendary 184 words, weight 5; Mythic 46, weight 8). The
      contracts rank tiers by number, so nothing onchain moves (`npm run derive:contracts` gives no
      diff). Earlier entries here keep the old names: read their "Epic" as Legendary and their
      "Legendary" as Mythic.
    - **Finishes:** each tier above Common wears a subtle, translucent material on its letter
      tiles (`lib/rarityFinish.ts`, `components/game/TileFinish.tsx`): Uncommon satin jade, Rare
      sapphire foil, Legendary polished gold with engraved scrollwork, Mythic cut amethyst with
      spectral fire. Common stays plain. Rainbow belongs to Holographic ascension (#19) and Mythic's
      fire only. A peckish word's shine dims; a hungry word's goes until it's fed.
    - **The light moves in moments, not loops** (starl3xx: the mocks were "melting my laptop's GPU…
      make it as efficient as possible across all devices"). Every tier's period (7–10 s), the word in
      focus gets one moment: a light crosses it letter by letter, then everything rests. Looping the
      same effects on every tile kept a 4×-slowed phone's main thread at 99% (a Common word: 37%). In
      moments, the share page costs 16% (Legendary) and 26% (Mythic) over 12 s at 4× slowed (headless
      Chrome, software raster: a real GPU, a real iPhone, and a low-end Android are untested). Only
      full-size words move, only on screen, never under reduced motion or Save-Data or on a phone
      with 2 GB or less. Lists draw still tiles. The core count isn't a test: WebKit reports at most
      2 on iOS, which would have kept every iPhone still.
    - **Share cards draw each finish as a still** (`app/_og/tile.tsx`, the same geometry). **No name on
      a link card** (starl3xx: the old pill under the word "looks cheap/misplaced and makes the card
      look imbalanced"): X prints the site under the card and the post tags @lexigotchi. A picture
      that travels alone (Save image, the Telegram welcome, later the share video) carries a quiet
      corner wordmark (`?saved=1`). Cards cache a week at the edge, so a link shared before this
      keeps its old card until then.
    - Next, in order: scene cards with backs and the Showcase folded into the Bag; live backs drawn
      with OGL; the share loop (front, turn, back).

24. **Lexigotchi is a word-pet game: the messaging guide** (starl3xx, 2026-11-25). In the owner's words:
    "the thing that's unique about this game is its unique combination of tamagotchi + pokemon + letters/words, and the fact that it's onchain and you can own and sell and swap and customize stuff. we can't lose the basic premise (get letters, form words, feed them, earn, eg) but we can be strategic how we talk about the broader game/universe and different hooks we use when promoting and talking about it"
    - **The guide** is `docs/messaging.md`, the source of truth for every player-facing word: the
      positioning line ("a word-pet game: collect living letters, raise them, and spell words nobody
      else can own"), the premise every hook lands on, the hooks, the voice, the Say / Instead of
      table, and the never-write list.
    - **Ruling: the Tamagotchi/Pokémon comparison stays internal.** Player-facing copy never names
      either one (both are guarded trademarks), nor near-quotes them ("gotta spell 'em all",
      "Pokédex"). The comparison explains the game to the team; players hear "word pets".
    - **Lead with a pet, a word, or a rare letter, never with earning.** Being onchain is the proof
      that "yours" means yours, not the pitch. The jackpot always carries "staked and fed".
    - **Guarded in code:** `tests/copy-rules.test.ts` fails on the never-write list and the "Instead
      of" terms in player-facing code and the player docs (contracts.mdx and fairness.mdx keep their
      technical terms), with a short allowlist whose entries each carry a reason.
25. **Every word is a card, and the Showcase folds into the Bag** (starl3xx, 2026-11-25, on the
    "Scene Cards" mock: "every formed word is presented in a scene... back of the card with
    info... rethink the whole showcase feature as maybe something that's built into the bag?").
    Step 2 of the four in #23.
    - **The card:** a word's scene is its front; the button in the top right turns it over. The
      back is "deep" (a rich material per tier, cream type), with a faint card-stock texture, the
      tiles still on a rack in perspective, and the words on steady plates. Labels semibold and as
      written, the same size as their values; values regular.
    - **The back:** rarity (one of N) and its card number; case; ascension; **Yours since** (the
      day it reached the player's profile; a move between their own wallets keeps it); staked and
      mood; earned, earns a day, cost to make; points; **Found by** (the first player ever to claim
      it, kept through a dissolve and re-spell); the jackpot (drawn or never, no date: the draw
      counter isn't a calendar); the token. The two history facts read the word's own Claimed and
      Transfer logs (`/api/words/story`, keyed by the word alone, cached a minute; staking's moves
      left out), only while a back shows. Unknown is a dash, never "you" or "never".
      **The card number** (starl3xx, 2026-11-25: "#0001… numbered based on their creation… not
      alphabet or rarity or anything"; it was the dictionary's A-to-Z place): `#` and four digits,
      the word's place in the order words were FIRST claimed (`madeOrder`: every `Claimed` event,
      by block then log index), so #0001 is the first word anyone spelled. A word dissolved and
      spelled again keeps its number, as it keeps its first finder, so a number never changes or
      repeats. Served as `/api/world`'s `numbers` from the keeper's scan (no extra read); the share
      loop's back picture reads the same events, and leaves the number off when it can't know it.
      The practice game numbers the player's words by when each came to them. No table: no
      migration.
    - **Where cards are:** the Today stage (the card in focus: it moves), the Bag (opens on Words; a
      grid of still cards with each card's rarity in its corner and its name and state under it, my
      addition to the mock so hunger and sale stay visible), and an opened word's sheet (its card
      on top, with Scene and Share under it). Up next on Today, the claim celebration, and a
      flippable Market card stay as they were: left for later.
    - **The Showcase screen is gone:** Share and Scene sit under an opened card; onchain badges
      moved to the profile; a scene picked from an opened word returns to it.
    - **The GPU rules, measured** (phone size, CPU 4× slowed, practice mode): only the card in
      focus moves; a still character holds entirely still (it used to keep its idle bounce);
      the Bag draws each card's scene only as it nears the screen (32 cards drew 32,000 elements
      and took 2.4 s to open; now 11,000 and 1.3 s, idle at rest); the back's material is CSS
      drawn once, and nothing on a card loops; each tile defines only the gradients it draws.
      Finishes reach Spell, the Market, and the Jackpot as still tiles, and the Dictionary as flat
      tiles with the material baked per tier (the full rig made each keystroke 2–4× slower).
    - Next: live backs drawn with OGL (step 3), then the share loop (step 4).
26. **A card's back catches the light, live** (step 3 of #23; starl3xx, 2026-11-25: "yep, continue").
    - **OGL** (WebGL, public domain; `ogl` 1.0.11, the one package this work adds; loaded the first
      time a back goes live, so it stays out of the game's first download) draws the back's
      material on the card in focus (the Today stage, an opened word) while its back is up: the
      mock's shader, deep treatment (`cards/live/liveSurface.ts`). The words and tiles stay HTML on
      their plates; the CSS material stays under the canvas, and is all there is under reduced
      motion, on a low-end phone, in the Bag's small cards, and wherever WebGL won't start.
    - **The light** sweeps across once as the back comes up (1 s), then follows the pointer, a
      finger dragging sideways across the back, or the phone's tilt. iOS asks for the tilt only
      from a tap, so the tap that turns a card over asks (once a page load, and only when that back
      will draw live: not under reduced motion, Save-Data, a low-end phone, or no WebGL); a no
      leaves the finger.
    - **The GPU rules, kept:** one context at a time, made when a back comes up and lost
      (`WEBGL_lose_context`) when it turns back or leaves; frames only on change (one per frame
      however many moves arrive; nothing at rest; a test counts them). A held phone sends tilt
      readings all the time, so a tilt draws only once the light has moved about a degree, at most
      ~30 frames a second, and nothing while the card is off screen (`makeTiltFilter`, tested: a
      hand's tremor draws nothing). At most 1.25× the CSS size;
      no antialiasing. Measured (headless Chrome, software WebGL, so the GPU figures run high): a
      resting live back costs the renderer 5–8% of a core and the pointer moving 11–17%, against
      17–20% for the scene on the front at rest. Each mount makes its own canvas: a canvas keeps one
      context for life, and a lost one never draws again (React mounts twice in development). The
      Today stage's back stops being live while a sheet covers it, so only the card in focus holds
      the context; a back that loses it to a newer one anyway steps aside for its CSS material.
    - **Phones see the whole back:** below 560 px a back shows four stats (#25), so an opened card
      lists the rest under it while its back is up (`CardMore`; my reading of starl3xx's "yep,
      continue" after I offered it).
    - Not done: baking the shader's material into a picture for the cards that aren't live (CSS
      stands in), and the share loop (step 4).
27. **The share loop: a video of the card turning over** (step 4 of #23; starl3xx, 2026-11-25:
    "a video or GIF that shows front, rotates, shows back, on a like 5-8s loop would be magical";
    "move on to step 4"). A link's card on X shows only a still, so the turn goes out as a video
    the player attaches to the post.
    - **Made in the player's browser**, when they ask (Share → "Make a video of the card"): six
      seconds, 30 fps, 1280×720, H.264 MP4. OGL draws each frame (`cards/loop/loopRenderer.ts`, the
      mock's turn: the scene, a lift and a glare as it passes edge-on, the back catching the
      light, home); the back's material is the live back's own shader (`cards/live/materialGlsl.ts`,
      one source for both), under the back's words and tiles (`/s/<word>/back`, Satori, 1200×630,
      transparent). The browser's own encoder (WebCodecs) encodes; mp4-muxer packs. Proven first
      in Chromium, Chrome, and WebKit: a playable 6 s MP4, about 2.9 MB.
    - **Why not MediaRecorder** (no package): it records in real time and drops frames on a slow
      device. Drawing each frame and waiting for the encoder makes the same six seconds everywhere.
    - **mp4-muxer, not Mediabunny:** 9.4 kB gzipped against 35.9 kB for the same MP4 pieces, and
      MIT against MPL-2.0; but mp4-muxer is deprecated in Mediabunny's favour (no more fixes).
      Swapping later touches one file (`cards/loop/makeLoop.ts`).
    - **The back, for strangers:** the video travels beyond the player, so its back speaks of the
      word, never "you": rarity and number, case (from the link, like the card), points, and from
      the chain when the game is live, ascension and the first finder. Nothing from the query
      string; cached minutes, not the card's week.
    - **The GPU rules:** made only on the tap; the live back lets the one context go first
      (`releaseLive`), and the loop's context is lost when it's done, fails, or is called off;
      every frame waits for the encoder and yields; OGL and the muxer load on the tap (`/play` grew
      2 kB). The preview plays twice and rests (a test fails on a looping `<video>`).
    - **Two taps** (make, then share or save): iOS opens the share sheet only from the tap itself.
      Offered only where the file can leave: a share sheet that takes files, or a download outside
      a mini-app host. Farcaster keeps the link (a GIF in a cast is untested). The corner wordmark is
      on every frame (#23: "corner mark on saved images/videos"), in ink: the video's corners are
      the game's paper, not a scene. Not on a low-end phone. The share sheet's target is unknown, so
      its words carry no @-handle (on Farcaster that names someone else), and they carry the
      link, since the file has none.
    - **Departures:** the back picture's labels are bold, not the semibold the game uses (Satori
      has only Söhne's regular and bold). Untested: an iPhone making and sharing the video, the
      mini-app hosts, X taking the file, and a real GPU's make time (software WebGL: 5–12 s).
28. **The letter characters, reviewed** (starl3xx, 2026-11-25, on the "Letter Character Review":
    "this is fantastic, yes"; picks: "bean", "no brows at rest", "lean looks good", "hover as perk
    up", "breath as 12 poses doesn't render as well as smooth"). #27 is the share loop (PR #214).
    - **Shapes.** Shoes are a bean with a round toe (the old toe was 3 px tall on the stage: a
      point). Hands are mitts: a palm, a thumb, a cuff. Arms are drawn over the ring and under the
      face, so UPPERCASE and gilded letters have arms (they hid behind the ring). Eyes are tall
      ovals, wide open at rest, with one highlight (the pie cut). No brows at rest: a brow means a
      feeling. A shut eye keeps its outline (the eyes are the character's head). A smile pushes
      the lower lid up (eating, a win).
    - **Words hold hands.** Each pair's hands meet low between the tiles, the arms a V, drawn once
      as one clasp; the end letters' outer arms hang at rest. Each letter leans up to 2°, uneven,
      the same every time for the same word (`leanFor`), in the app, on a still card, and on the
      share card. A mood still reads: it leans the whole word one way and changes the eyes.
    - **The roll.** No "?" (the sign for an error). The letter can't look: eyes shut tight, one
      peeking every few seconds, hands on its top corners, knees knocking, for as long as the
      chain takes. The pale bar that swept the roll sheet is gone: it parked over the letter's
      left third after 1.1 s, for the rest of the roll.
    - **Hover on the Today stage.** No glow and no hop. The letters rise onto their toes one after
      another and their eyes follow the pointer; feet, shadow, and held hands stay put. The glow
      was a filter over five moving drawings: a Legendary word went from about 70% of a processor
      core to 126% in WebKit while the pointer rested on it.
    - **The breath is smooth, on layers.** The owner chose the smooth breath over one drawn in 12
      poses. A smooth loop INSIDE an `<svg>` makes WebKit (every iPhone browser and mini-app host)
      redraw the whole letter on every frame: one Common word at rest measured 47% of a core as
      the old bounce, and 53% as the smooth breath. So the character is four stacked `<svg>`
      layers (floor, legs, body, top), and the loops are CSS transforms on the legs and body
      layers, which a browser slides without redrawing: 6.5%. The 12-pose breath inside one
      `<svg>` measured 15%, so the layers beat the poses too. Keyframe distances are in the
      drawing's units through `--ux` / `--uy`, so the motion is the same at every size.
    - **Life in moments.** One timer for a word (`useWordLife`, never one a tile): a blink (the
      open eye swapped for its shut drawing for 120 ms), a glance at a neighbour, a twinkle of a
      rare letter's star or a gilded tile's. Those twinkles were loops inside the drawing; a loop
      there would undo the layers. A small tile with no legs stands still at rest (the loose
      letters on Today ran the bounce). A hungry word sleeps: a slow rise and fall.
    - **One source for the shapes.** `components/game/tileShapes.ts` holds the numbers; the rig and
      the share card's Satori letter (`app/_og/tile.tsx`) both draw from it. The card's copy had
      drifted (arms at rest inside a word, simpler eyes).
    - **How it was measured** (my method, not a standard one): headless WebKit, the processor time
      of all its processes over 12 to 16 s, one five-letter word on a 650 px stage at 2× pixels,
      on the owner's Mac; headless Chromium's GPU process for comparison. The scene's art stood
      still on both sides, so these are the letters alone: on the live Today stage the scene's own
      loops add to both. Ratios, not absolutes: a real iPhone hasn't been measured. The main-thread figure under a 4× slowdown, used for #23,
      says nothing here: Chromium already moves these loops off the main thread.
    - Not done, and worth their own look: the rarity light moments are now the largest cost at
      rest (a Legendary word measured 33% with them, 7.5% without); the Holographic foil's drifting
      gradient is still a loop inside the drawing; a free arm that trails the breath (in the
      review) was dropped, because it would be a moving shape inside the body's layer.
29. **Rarity marks: a bead, then one more corner per tier** (starl3xx, 2026-11-25: "i don't like
    the cube next to the rarity... like cube mythic, cube common. I feel like each rarity should
    have its own icon (common shouldn't be 'bad' just common/plain)"; then, of the proposal's
    three sets: "I like Cuts - let's go with that"). The rarity plate wore one cube in five
    colours. Each tier now has its own mark (`lib/tierMark.ts`, `components/game/TierMark.tsx`):
    Common is a round wooden bead, and each tier after it is a cut stone with one more corner:
    three for Uncommon, four for Rare, five for Legendary, six for Mythic.
    - **Why a shape per tier** (the research, in the proposal): games mark rarity five ways:
      one shape recoloured (Hearthstone's gem, Magic's set symbol: what the cube was), a shape
      per tier (Pokémon cards, Lorcana, Riftbound), counting, a letter, or a whole-card treatment
      (Marvel Snap). The game already has the treatment (the finishes, #23, and the card backs,
      #25); the mark is the small backup that reads in one ink, at 12 px, and without colour.
    - **The rule a player reads it by:** count the corners. Riftbound and Lorcana order theirs
      the same way. Common is the plainest shape, drawn as well as the rest: plain, not poor.
    - **Shapes it stays clear of**, because the game already uses them: the star and the tilted
      diamonds (ascension), the crown (a raised letter, and Gilded 4 and up), the sparkle (Mint).
      Rare's square stands upright; the ascension pips are tilted. A textbook circle, diamond,
      star, crown ladder would have collided on the card back itself.
    - **Drawn for the game, not from Phosphor:** Phosphor's shapes are these without the
      drawing (one flat colour, no ink line), and it has no gem but the Sketch app's logo. Each
      mark is three flat paths in a 20×20 box, as the cube was: a base in the tier's colour
      inside the ink line, a light, a shade. No gradients, filters, or motion, so it costs no
      frame and Satori draws the same paths on the share loop's back picture.
    - **Where it shows:** the card back's plate, the Bag card's badge, the back picture, and,
      new, every rarity pill (`TierBadge`: the Dictionary, the Market, Spell, a word's sheet),
      the tier filters in the Dictionary and Spell, and the landing page's top-tier fact. The
      player docs picture all five (`docs-site/images/marks.svg`, from `npm run docs:art`).
    - **Weighed and passed over:** "Materials" (a wooden tile, a jade ring, a cut sapphire, a
      sun, amethyst crystals: more character, but an order that can't be counted) and Phosphor
      alone. Known weak spot of Cuts: five and six corners are close at 12 px, where colour
      still tells them apart.
    - **My readings, not starl3xx's words:** the pills and filters get the mark ("everywhere
      else it needs to be"); Common's colour warms from the cube's grey-beige `#cbbb9c` to wood
      `#c79c63`, as the proposal drew it.
30. **The Market sells letters too, shows what sold, and helps with the price** (starl3xx,
    2026-11-25, in the owner's words: "Market should have recent sales, and generally be beefed up
    as a marketplace"; "a user should be able to browse/sort for listed letters and words"; "Letters
    shouldn't be “swap” anymore, they should be listable like words (and consider that a user might
    want to list multiple Ws at a time, for example)"; "Think through if/when there are a bunch of
    words and letters listed: how is this presented and made navigable for the user?"; "I should be
    able to list words and letters both from the Market, as well as browse and buy"; "Market
    listing should be intelligent; that is, helping the user with suggested prices, comparison,
    etc, and directing the user to the best deal *for them*"; "not everything has to be in its own
    box; you can think through how to present this tab uniquely, within the existing design
    constraints of the game"). Extends #18 from words to letters, and retires the one-for-one
    letter swap ("swap primitive, light", June 2026).
    - **Letters sell for $WORD, several at a time.** One Seaport order offers `qty` of one letter id
      at a price each, and a buyer takes any number of them (OrderType PARTIAL_OPEN, filled with
      `fulfillAdvancedOrder` as k of qty). No new contract: `SaleFees` routes any $WORD it holds.
      **Every amount is a per-letter amount times the quantity**, because Seaport fills a part only
      when every share is a whole amount: the fee is split per letter (rounded up), then
      multiplied. Splitting it on the total, as a word's is, makes orders no part of which can fill
      (proven on a fork; the route refuses them as `uneven_price`). Prices are whole $WORD, so the
      price shown is the price paid.
    - **The fee is 10%, to the Rewards Pool, the same as a word** (`params.market.letterSaleFee`,
      its own number). **This is an inference, and the owner's to confirm:** he said "listable like
      words" and named no fee. It reverses two earlier entries: the feeless letter trade (the swap
      "carries no fees"), and the June 2.5% in-house rate that #18 had already replaced for words.
      Reason for the default: one rule for the whole Market, and the fee pays staked, fed words
      (#19). The same risk #18 named applies (a market the game runs and takes a cut of); "no
      counsel" was the owner's ruling there, and nobody asked again here.
    - **A stale letter order is a money risk a stale word order never was.** A word's approval is
      for that word and clears when it moves; ERC-1155 has only approve-for-all, which never
      clears. An order the seller can't honor now would fill again, at its old price, the next
      time they held that letter. So: one live order per seller per letter; listing again cancels
      the earlier ones onchain in the same send as the approval; a listing must be backed by the
      letters when it is made; and the seller always sees their own orders under Sell, paused ones
      included, with a way to take each off sale. The one old swap offer that existed gets the same.
    - **The swap is retired, not deleted.** Nothing new lists (`/api/swap/orders` answers 410), and
      the board no longer hands those offers to anyone. A signed offer stays fillable onchain until
      cancelled or expired, so its maker still sees it, with Cancel.
    - **Recent sales are read from the chain**, never reported by a client: every sale pays
      `SaleFees`, so the $WORD transfers into it list every sale's transaction, and Seaport's
      `OrderFulfilled` in that transaction says what sold (for a part, the amounts of that part).
      `market_sales` is a copy of that history, idempotent on (chain, transaction, log index); the
      sales route and the keeper's `fees` job both read forward from a cursor.
    - **Many listings** (the owner's question). Letters: 52 kinds hold any number of listings, so
      the board is the alphabet with one tag per letter (the lowest price, how many), and its
      counter lists a letter's sellers cheapest first, a page at a time. The server reads only the
      cheapest rows of each letter (numeric prices, one index), checks only those against the
      chain, and keeps the answer a few seconds, so the work is bounded by 52, not by the number of
      listings. Words: one of a kind, so the list can never pass the dictionary's 4,584; it is
      served whole and small (no orders or signatures: an order is fetched by its hash when the
      player acts), then searched, narrowed, and sorted in the browser. Not done: paging the words
      list on the server, which the live state behind "best deal" would need a stored copy for.
    - **Helping with the price.** Three references stand beside a price, none of them "what it's
      worth": about what the thing costs to make (`lib/wordCost.ts`; a letter is its share of a
      pack, an UPPERCASE one adds the average rolls), the lowest price the same thing is for sale
      at, and what it sold for lately. A sell form offers prices with their reasons; a listing
      shows its price against the cost to make.
    - **The best deal for them** (`lib/market/deals.ts` `pickDeals`): up to three listings, never
      the player's own. First, a letter that finishes a word their bag is exactly one letter short
      of, among the words nobody owns (rarest word first); then whatever is furthest under its cost
      to make, a word only if they can pay for it. A big bag is one short of something with almost
      every letter, so one place is always kept for a price under cost.
    - **The page** (`screens/MarketScreen.tsx`, `components/game/market/`): Words, Letters, Sell,
      and Sold behind one switch, with "Just sold" and the picks above. Drawn as a market: the
      letter shelf (tiles on a plank, a paper price tag hanging under each letter for sale), ruled
      headings, and dashed dividers in place of a stack of boxed cards. Selling is on the Market
      itself, for words and letters; an opened word keeps its Sell.
    - **The practice game has a Market** (a seeded stall, `market/practiceMarket.ts`), so the page
      can be tried, and pictured in the docs, with no wallet.
    - **Proven before it shipped:** the order against Seaport itself on a fork
      (`scripts/market-fork-check.ts`: buy 2 of 5, ask for more than is left, sold out, cancelled,
      uneven payments), and the routes against that fork and a throwaway database
      (`scripts/market-routes-check.ts`).
    - **A purchase celebrates** (starl3xx, 2026-11-25: "we need an animation or popup with a toast or
      something when a user purchases a word or letter ... (ie "Congrats, it's yours!" +
      scene/card)"). It used to end with a toast. A bought word opens the claim's own "is yours"
      sheet (`sheets/CelebrateSheet`, `bought`) standing in its scene, over what was paid and how
      that compares with making it, with Stake and "See its card". Bought letters hop in the way a
      pack's do (`sheets/BoughtLettersSheet`) over the word they newly finish, with its claim right
      there: most letters are bought to finish a word, and it is the word the pick named
      (`newlySpellable` keeps `oneLetterShort`'s order). Both stores open it only once the purchase
      shows (the chain store after the read-back), through the reducer's `arrive`: if another sheet
      is open by then, a toast says it and that sheet stays. A word the jackpot already drew is not
      promised the jackpot, on a claim either.
    - **Not done:** a reminder to the seller when something sells (the template exists, unwired);
      buying one letter from several sellers in one send; an X card for a listing; offers (a
      buyer naming a price). Migration 0017 adds `letter_listings` and `market_sales`; until it
      runs, letters can't be listed and recent sales are empty, and words sell as before.
    - **Open on the test build since 2026-11-25**: the owner ran 0017 in production, the letters
      board answered `open: true`, and the sales reader caught up from the chain by itself (the two
      word sales made before this existed showed at once, with their rarities). Still wanted: one
      pass with a real wallet (list a letter, buy part of a listing, cancel).

31. **The Dictionary shows what you hold, and a tap shows what you need** (starl3xx, 2026-11-25:
    "the dictionary entries / tiles look poorly designed and spaced... would be nice if i click a
    tile to see like 'you only need an X to make this word' and other cool stuff like that"; on
    the proposal: "this is fantastic. i prefer the card, tbh. yes to closest first and the quick
    filters. i like what you have in the word view"). An entry was five small tiles and a pill in
    the corner of a card half empty, faded when unclaimed, and a tap showed one line.
    - **The entry** (cards, two across on a phone): the word's tiles as it would be claimed, its
      name and rarity, then one line. A letter the player doesn't hold is an empty dashed slot, as
      on Spell's rack. The line says "You can spell it", "Needs a q", "Needs an h", "Needs one more
      o", "Needs 2 z's", or who has it.
    - **The fade moved.** The scene-cards mock (2026-11-25) faded unclaimed words. Now an
      unclaimed word is at full strength, and the word that steps back is one someone else holds
      and isn't selling: it is off the table. Dashes appear only on unclaimed words; a claimed
      word's tiles show the word, not the player's letters.
    - **"Needs a q" is a promise, so it has rules** (`lib/wordNeed.ts`, pure, tested against
      Spell's own `canSpell` for every word): only the connected wallet's letters count, because
      only that wallet can claim; a letter in a linked wallet is "away" (a dashed teal edge, "move
      it here"), never held and never missing; doubles are counted; nothing is counted until the
      owners are known ("Checking who owns it…"), nor for a player with no letters at all (a
      visitor sees who has a word, not "Needs 5 letters").
    - **The word view** (`sheets/LookupSheet`): the game's letter characters stand at the top,
      still, with a slot for each missing letter; the first line says what's needed; then the ways
      to get it (Mint a pack, Find it in the Market, Move it here) and the word's facts (rarity and
      rank among all words, points, owner, card number, whether it has been the daily word, cost
      to make, what it would earn, whether it fits the week's bounty, whether it's for sale). It
      names other unclaimed words the same letter would finish.
    - **It claims nothing.** (AMENDED 2026-11-30, starl3xx: "If I click Spell [WORD] shouldn't it
      just initiate that tx for me? And show me what it costs?" and "it's more important for us to
      reduce player friction and steps to accomplish things they might want to do, across all tabs
      and actions, without bloating". The word view now claims in place, "Claim X · fee", through
      the store's one `g.claim`, so the claim's logic still lives once and the step is gone. The
      original text follows.) A word the player can spell is handed to Spell (`spellHandoff`),
      which opens with the word on the rack. One place claims, so the owner check, the fee line,
      and the case rules live once.
    - **"Mint a pack" is offered only while the letter can still be minted:** the chain game
      reads each letter's supply when the sheet opens (checked on Sepolia: 26 caps, 115 q's); a
      sold-out letter, or sold-out packs, points at the Market.
    - **Closest first** (`lib/dictionaryList.ts`): what the player can spell, then one letter
      away, then two; the rarest first within a distance; a move counts as closer than a mint.
      The choice is remembered. Quick filters: Can spell (exactly Spell's list), One away, Two
      away, Unclaimed, Claimed. Spell already lists what the letters spell; the Dictionary's new
      ground is the near misses and other players' words.
    - **What it costs:** the list keeps flat tiles (no letter characters, no motion); one pass
      over the dictionary per change of letters (half a millisecond); the word view draws one
      word, still. On a 4×-slowed CPU, production build, practice mode: a keystroke answers in
      24 ms, a filter or sort tap in 88 ms, opening a word in 56 ms.
    - **Left for later:** pack odds for the missing letter; another player's word in its real
      case (the scan knows it, the world read passes on only a count); a wish list.
    - **Found on the way:** the chain game took the week's bounty theme from a read that runs
      only for a wallet with a daily key, so a visitor or an unverified wallet saw theme 0
      whatever the week. It now falls back to the clock's day (`chainDayNow`).
    - **My readings, not starl3xx's words:** "Closest first" is the default; an Unclaimed filter
      stays beside the new ones; a word of the player's in a linked wallet opens this view, saying
      to connect that wallet; the proposal's "Swap for a q in the Market" became "Find a q in the
      Market", with how many are for sale and from how much, because #30 retired letter swaps
      while this was being built.

32. **The Market and the Dictionary think alike, and link into each other** (starl3xx,
    2026-11-25: "take a look at the Market and see if anything we designed/decided would be good
    to integrate into the Market as well, design-wise"; on the five findings: "okay build all 5 as
    one PR"). The Market (#30) and the Dictionary (#31) were built the same day by two sessions,
    and each answered "what is this player one letter away from?" on its own.
    - **One word view.** A word on the Market (a listing, a pick, a sold word) opens the word view
      the Dictionary opens (`useOpenWord`; the player's own word opens its card). For a word for
      sale the view shows the listing as it is now (case, ascension, hunger), its price beside
      what it costs to make as it is, and **Buy**, which closes the view: the word is the
      player's from then on. No Buy without a connected wallet (the Dictionary is public), nor on
      the player's own listing. Listings show the card number (#25: the order of first claims).
    - **A listed word has an owner: its seller** (`lib/dictionaryList` `entryStatus`, pure,
      tested; read through `useDictionary` `statusOf`). The Market's board is read live and the
      world read is a minute old, so a word claimed and listed since then was "unclaimed" in the
      Dictionary with a price tag on it in the Market; the practice stall's words always were (its
      sellers are in no world read), and two of them, TIGER and OCEAN, read "You can spell it".
      The board is asked FIRST, before the world's owner: a word that changed hands and was
      listed again inside that minute read as its previous owner's, and one the player had just
      sold as "yours, in a linked wallet" (Bugbot on #224). The word view takes the seller and
      the seller's face together (`holderOf`), never one's address with the other's face.
      Today's next steps and the bought-letters sheet take the board's words as taken as well
      (`useTakenWords`), so "Now you can spell" never names a word that is for sale.
      **Spell asks the same question** (`isTaken(statusOf(w))`), so #31's rule still holds: the
      Dictionary's "Can spell" is exactly Spell's list (1,010 words for the practice bag on both,
      1,012 before), and neither offers a claim that would revert.
    - **One rule for "this letter finishes this word"** (`lib/wordNeed` `finishingLetter`: exactly
      one letter held nowhere, and nothing to move). The Market's picks (`oneLetterShort`), the
      Dictionary's new "Only needs a q" filter, and the word view's "would also finish" all read
      it. The Market had its own count, of the connected wallet alone: it offered to sell a
      player a letter they held in a linked wallet (the Dictionary says "move it here"), and
      called a word finished by a purchase when another letter still had to be moved. Both are
      tests now. Its lists are rarest first word by word (they were by tier, then A to Z), by one
      comparator (`lib/market/deals` `rarestFirst`) that the word view and the bought-letters
      sheet (#30, #223) use too, so all three name the same word first.
    - **One wording.** "One more x finishes UNBOX" said "one more" to a player holding no x. Now
      "An x finishes UNBOX", and "One more o finishes BLOOD" only when one is held
      (`finishTokens`), beside the Dictionary's "Needs an x" and "Needs one more o".
    - **The gap is drawn.** A pick, and a letter's sellers, show the word in the Dictionary's
      flat tiles with a dashed slot where the letter goes.
    - **Links both ways, as state** (`ViewSection`: `letter:q`, `needs:q`, `words`, `letters`;
      `sectionLetter`). The word view's "Find a q in the Market" opens the Letters shelf with q's
      sellers showing (it opened whichever part was last used). The Market's "and 45 more words"
      opens the Dictionary on those 46 words, under a chip "Only needs an x". The number and the
      cards come from the same function, and a test holds them equal for every letter. A link is
      state, not a value handed over once (as `spellHandoff` is), because the word view can be
      open on the Market itself. And the same link must land twice: a screen keys its effect on
      `navSeq` (a count of navigations, in the one reducer both stores use) as well as the
      section, because following "Find an x in the Market" again, after closing x's sellers, left
      the section unchanged and did nothing (found in review, before the first push).
    - **Marks and order.** The Market's rarity chips wear each rarity's mark (#29) and a
      stepped-back count, and "Just sold" marks its words. Rarity chips read rarest first on all
      three screens: the Dictionary's ran Common first and was the odd one, not the Market's,
      which matched Spell.
    - **The 12 px floor.** "Yours" and "Lowest" tags and the Market's small captions (Words,
      Letters, Sell, Sold) were 10 and 11 px. The shelf's price tags and its "!" stay: they are
      compact chips, 26 across a phone.
    - **Left alone, and why:** the Market's chip shape (taller, with a press) is also the Bag's,
      so it is one of two chip shapes in the game, not a one-off. Making the four screens one
      chip is its own change. The Market's look (the shelf, ruled lists) is its own.
    - **Seen and not seen:** all of it in practice mode at 1280 and 424 px. Card numbers on
      listings and the linked-wallet cases need a wallet on the chain; they are held by tests.
      A visitor's view of a word for sale (no Buy, only "See it in the Market") needs the chain
      game with no wallet: checked on the live test game after the deploy.
    - **My readings, not starl3xx's words:** "Only needs an x" as the chip's name; a sold word
      opens its view only in the chain game (or when it is the player's), since practice has no
      other owners; the Dictionary's rarity chips flipped rather than the Market's.

33. **The Mint tab shows every letter's actual odds** (starl3xx, 2026-11-25: "mint letter odds
    should show the whole alphabet in Mint tab, not styled as a card... like the actual odds % per
    letter"; then "order should be A-Z", and how many are left "only for the low ones"). It replaces
    a card that pictured the five most common letters and the five rarest, with no numbers.
    - **The numbers are the draw's own.** `lib/letterOdds.ts` `letterWeights` is the weight the
      signer's `drawLetters` uses (a letter's dictionary share, or 0 once none can be minted), and
      the list shows it normalized (`letterOdds`). One function, so the screen can't drift from a
      pack. The draw's arithmetic did not change: `tests/draw-pinned.test.ts` holds the letters it
      gave for fixed seeds, recorded before the weights moved, because a paid commit's letters are a
      function of its id and the supply.
    - **Actual, not nominal.** In the chain game the list reads each letter's supply
      (`useLetterSupply`, the lookup sheet's read, now shared): a sold-out letter says "Sold out"
      with no odds, and every other letter shows the higher odds it has without it. While that read
      loads, or after it fails, the list shows the odds with every letter in the draw and says so.
    - **"Left" only for a letter running low:** a tenth of its supply or less (`LOW_SHARE`), a share
      of the CHAIN's cap, because q's cap is in the hundreds and e's in the thousands, and a
      deployed Letters can hold older caps than `economy.ts`.
    - **A to Z, read down the columns** (two on a phone, three on desktop), with no sort switch: the
      bars show which letters are common. Not a card: a ruled heading and dashed rows. Bars are
      gold (chance). 26 still tiles.
    - **Plain words for the rarest:** "About 1 pack in 100 has a q", computed for the rarest letter
      still in the draw (five independent draws). The player docs carry the same table
      (`docs-site/letters.mdx`), pinned to the code by `tests/letter-odds.test.ts`.
    - **The copy says "pull", never "draw"** (#24 keeps "draw" from the player, where it reads as
      a lottery; "pull" is the Mint tab's own word). The supply is read again every minute while
      the Mint tab is open, so "Sold out" and "N left" can be up to a minute old.
    - The old card's caption named a Pokémon character, against #24; it went with the card, and
      the copy-rules test now refuses the name.
    - **Seen and not seen:** the list in practice mode at 390 and 1200 px. The sold-out and low
      rows only with a made-up supply (the test network has no low letter): the live supply path
      is held by tests.

34. **A card is an object, and its scene is a still engraving** (starl3xx, 2026-11-25, on the
    "Cards, Scenes, and Logo" proposal, six versions: "this is ABSOLUTELY the right direction for
    the cards"; then "After these are fixed, you're free to start building"). The owner pointed at
    engraved cards and labels for the manner, and asked that the letters "retain their current
    style but ... live on top of" such card scenes. **The style has a name, and no artist's name
    is ever written** (starl3xx, 2026-11-26): "neo-Victorian engraving illustration or vintage
    ornamental illustration". Not in the docs, the code, a comment, a test, a pull request, or a
    page. Nothing of anyone's is copied.
    - **The card.** Its own paper, a shade lighter than the page, with a grain and a linen weave;
      the scene's art in a window; a frame in the rarity's ink (an edge rule, a chain of engraved
      links, the window's rule) with the rarity's mark in its four corners; and a ribbon set into
      the frame's lower edge. The rarity has no box of its own (the owner: it "looks out of place
      ... it should be incorporated into the card design").
    - **The ribbon reads "one of one", the card's number, the rarity,** in that order (the
      owner's), in capitals ("I like capitals for the front info"). Its tails are drawn shapes, so
      the notch carries the ink line; its paper has a grain and fine ruled lines. A phone-sized
      card drops "one of one". A thumbnail has no ribbon.
    - **Words are only ever set in Söhne** (the owner: "as a rule, the letters/words should only
      ever be in Sohne"). The card's serif letters what a card says ABOUT a word (its rarity, its
      number), never the word. It is **Iowan Old Style only where the device has it** (Macs and
      iPhones; "only use Iowan where the device has it"): no font is licensed or shipped for the
      app, and other devices use their own old-style serif. The share picture is drawn on a server,
      which has no fonts, so it ships **TeX Gyre Pagella**, an open look-alike of Palatino ("let's
      ship an open-licensed Palatino look-alike for the share card"; GUST Font License, the text
      beside the file).
    - **The scenes.** Every word starts on **the stock card**: no place, the card's own engraving
      in grey with the rarity as an overtone ("grayscale with rarity color overtones"; each
      rarity's wash has its own strength, because a green reads stronger than a brown or a gold),
      on a tiled floor in perspective ("I still want it to look like letters are standing on
      something other than a flat line"). **The Stage** is free for everyone, its colors at about
      two thirds of their strength and its curtains drawn back to the edges. **The Trophy Case**
      and **Spring** open at 3 words ever held, as before. **Picture Day, Summer, Fall, and Winter
      are retired**; a saved pick or a link that names one reads as the stock card. The Bookshelf
      and Outer Space are drawn (in the proposal) and wait for the Shop.
    - **The letters stand two thirds of the way down the card** (they stood three quarters down:
      "it looks too low in every scene"). **On curved ground each letter stands on the curve:**
      a scene gives one thing, its ground's height across the card, and each letter is lowered to
      it and turned to its slope, about its own feet (`lib/cardArt/scenes`, GROUND; the owner, of
      the proposal's planet: "the outer space curve is perfect... we should make sure it's
      replicable for future scenes"). Spring's hill uses it. Hands stay joined while the curve is
      gentle (a slope under about 12°).
    - **A scene never moves. The card does** (the owner: "the only animation for still scenes
      should be something that makes the card itself look cool, not the objects in the scene",
      then "much more subtle/transparent"): on the card in focus, a faint band of light crosses
      the front every 7 to 11 seconds and when the pointer arrives, and the card leans up to 3.5°
      toward a mouse pointer, with a faint glare. Never in a grid, never for a hungry word.
    - **How it is built.** A scene's art and the frame are two SVG documents made as strings
      (`lib/cardArt`), shown as background images in the game and placed as images on the share
      picture: no shapes in the page. A scene was about 1,000 elements; the art is 50 to 260
      shapes in one picture. One source draws the game's card and the server's.
    - **What it measured** (headless WebKit on the owner's Mac, the real Today screen in practice
      mode at 2× pixels, the pointer away, two runs each; a real iPhone hasn't been measured): with
      a fed Common word on stage, 50% and 57% of a processor core before, 8% and 9% after. The old
      scene's own loops were nearly all of it. **That is a fed word only.** With a hungry word on
      stage, which Today shows first, it was 54% before and 47% after: the sleeping letters' "Zzz"
      was nearly all of that (44% with it, 5% with it held still, measured the same way), and it was
      the letters', not the scene's (PR #227 put each z on a layer of its own). The card's light adds nothing measurable: the lean
      follows the pointer by writing its transform directly, with no transition (a transition
      restarted on every frame cost a third of a core).
    - **The share picture** is the card on a dark table, in X's shape (1.91:1) and Farcaster's
      (3:2); `?face=1` is the card's front alone, 16:9, which the share video turns over. The
      number on a share picture is the chain's, never the link's, and the picture waits a second
      and a half for it at most (a crawler is waiting), then is drawn without it and kept for
      minutes only. `CARD_LOOK` is 3.
    - **The turn.** At rest the face turned away is hidden outright. Headless WebKit kept drawing
      the back, mirrored, over the front after a turn home (it did before this change too).
    - **My readings, not starl3xx's words:** a share link with no scene keeps meaning the Stage
      (such links are posted for good), so the stock card is named in its link; the 3-word unlock
      now opens two scenes; the front does not lean with a phone's tilt; the Bag's rarity badge
      moved off the art to the line under the card, where the mark is large enough to read.
    - **Not in this step:** the back's new lettering and the game's seal (logo B), so until
      then the front letters its number "No. 0003" and the back "#0003"; the status
      placard under the Today card, the logo's new eyes and the exports of both marks, and the
      Shop's scenes and plastic case. Found on the way, and not this change's: a hungry word's
      "Zzz" looped inside each letter's top layer (the layer rule of #28, broken), and cost about
      40 points of a core at rest. Fixed beside this change (PR #227: a layer for each z), so a
      hungry word on the new card measures 5% too.

35. **The card's back is relettered, and the game's seal is pressed into it** (step 2 of #34;
    starl3xx, 2026-11-25, on the same proposal).
    - **The number is the headline.** "No." small, then the digits large, in the card's serif (Iowan
      Old Style where the device has it, as on the front). While the number isn't known there is no
      headline: never a dash that reads as a number.
    - **The facts are a ledger:** a name, a row of dots, a value. Names in Söhne and as written (the
      owner: "back word casing can stay as it is"); values in the card's serif. The words stand
      straight on the material with a soft shadow; the plates are gone from a full back (a Bag
      thumbnail's two lines keep theirs, to read at a glance).
    - **The seal** is logo B (the gilded tile's drawing), pressed into the material in one ink,
      behind the facts, in the material's own line colour. The owner, in order: "I really like the
      Pressed, one ink version of the back"; "the lines go through the eyes, and they shouldn't";
      "the eyes of the one-ink seal should also have the triangular cutouts"; "invert the colors
      of the eyes, so the irises aren't colored". So: everything behind the eyes is cut away where
      they are, the eyeball is ink, the pupil is clear, and the pupil's pie cut is ink again. It
      is one picture (`lib/cardArt/seal.ts`), used by the game's back and the server's picture of
      it, so the share video's back matches. Not on a thumbnail.
    - **The word is only ever its tiles** (in Söhne, on the rack). "1 of 1" reads "One of one", as
      on the front's ribbon.
    - **A phone's back** (under 430 px) drops the ascension pips (the stage's name stays) and the
      count of words in the rarity, which an opened card then says in the rows under it.
    - **My readings, not starl3xx's words:** the seal sits right of centre behind the ledger at
      about a seventh of full strength; a Legendary back's rarity steps clear of its corner
      scrollwork; the server's picture uses dashes for the ledger's dots (its renderer has no
      dotted line) and lining figures (it sets no old-style ones).
36. **Ascending has its own sheet, and a try is never called "ascending"** (starl3xx, 2026-11-25:
    "ascend need its own animation like roll does for letters... like where the word's letters
    get nervous, etc... and a similar modal to roll's roll (and then roll again) screen"; and,
    while it was being built: "the toast / popup shouldn't say “Ascending” it should say
    “Attempting ascension” so as not to mislead the player"). Ascension was one button inside the
    word sheet, and its result was a toast.
    - **The sheet** (`sheets/AscendSheet.tsx`, sheet kind `ascend`, opened by the word sheet's
      Ascend button; closing returns to the word). The word stands at full size holding hands,
      over the ladder as five stars (a ring on the stage this try is for), this try's odds, and
      one priced button: "Try for Gilded 2 · N $WORD". The price is the whole of what the wallet
      pays, the stage's fee plus the snack the try burns; the word sheet's button showed the fee
      alone. After a result, "Try again" (a miss) or "Try for" the next stage (a hit) tries at
      once, so climbing a word never means closing and reopening. Its rules are
      `components/game/ascendFlow.ts` (pure, tested).
    - **The animation.** While a try is out the letters can't look: the rig's `rolling` state,
      each letter a part of a shake behind the last, sweating and peeking in turn (five in step
      read as one machine). Then the result passes along the word, a letter every 110 ms: on a
      hit each opens its eyes in its new gold, the word cheers for 2.6 s over turning rays (gold;
      the foil's colors for Holographic), and stands at rest; on a miss each droops, and the word
      settles beside its new odds. `TileWord` takes a state and a stage per letter for this. The
      stars, the odds, and the price hold at the tap's stage until the last letter has the result.
    - **The wording.** "Attempting ascension" wherever a try is in flight (the status pill, the
      toast, the sheet's button), and "try" for the act: a button that says "Ascend" over a 35%
      chance promises what it can't. The word sheet's button still says "Ascend": it opens the
      sheet and spends nothing.
    - **A result is the chain's, not the signature's.** The reveal is sent by the player's
      wallet, and a send returns when the wallet accepts. So the store now waits for the reveal to
      land and reads the word's stage in the same block (`readPrestigeAttempt`,
      `lib/onchain/ascendResult.ts`), then shows that stage at once over the slower words read
      (`lib/onchain/stageOverlay.ts`). Before this, "try again" could find the finished attempt
      still open, a miss kept its old odds, and the next stage was priced from the stage before.
      A resumed attempt that wasn't this word's own puts the sheet back to ready, never "missed".
      A reveal that never shows is "still finishing", with no try offered. The sheet shows the
      stage and pity the store read back, never ones it works out from "hit" or "miss": a signed
      success that no longer counts (the word was unstaked or moved first) is no hit and adds no
      miss, and the first build showed such a word odds 10 points too high (Bugbot on #229).
    - **A result or an unfinished try is said once, and always** (Bugbot on #229 found the
      second half missing). The sheet the try was made in shows how it ends. If that sheet has
      gone, a toast says it: the result, or "paid, and not finished" over the note. And the store
      marks a word whose try ended unfinished, for the session (`unfinishedAscents`): the word
      sheet's Ascend card says so, and the ascend sheet's button becomes "Finish your attempt",
      with no price and no wait on the balance (`prestige(word, { finishOnly: true })`: it sends
      the open attempt's reveal and never pays for a new one). A priced try there was a dead end
      for a player who paid with their last $WORD and declined the second wallet prompt: greyed
      out, asking for $WORD it would not have charged (Bugbot on #229, High). Nor does finishing
      wait on the stake: the word sheet's button into the sheet reads "Finish" and always opens
      for such a word (`ascendDoor`), where it had stayed shut for a word unstaked since. The
      mark goes when a reveal is read back for the word, or when the words read shows it past the
      stage it was marked at.
    - **Still two wallet confirmations** (the paid attempt, then its reveal): the docs said one,
      and now say two. Having the server finish it, as it does for rolls (#14, which names
      ascension as a later case), would make it one and keep the letters nervous without a
      second prompt in the middle. Not built here: it is a new server write path.
    - **Measured, and one thing fixed for it** (headless WebKit, this Mac, one plain word
      alone at the sheet's size): nervous, it cost 45% of a processor core against 3 to 9% at
      rest. 27 points of that were the sweat: two beads a letter, looping inside the letter's top
      layer, which WebKit redraws every frame (the cost #227 took off sleeping letters' z's the
      same day). Each bead is now a layer of its own, and a nervous word costs about 20%; the
      roll sheet's one letter gets the same. The peeking eye swaps in steps and costs nothing.
      The rays turn as one HTML element, so the letters aren't redrawn for them. A Legendary
      word's own light moments keep running in the sheet, as they do on Today. A first reading on
      a Legendary word (38% at rest, 45% nervous) hid all of this behind those moments: measure
      a plain word.
    - **Seen and not seen:** the whole flow in the practice game, in Chromium and WebKit, at
      phone and desktop widths. The chain game's path (two confirmations, the wait for the
      reveal, a stranded try) is held by tests of its rules. Its one new chain read
      (`readPrestigeAttempt`) was run, read-only, against the 80 attempts on Base Sepolia; the
      flow itself was not driven with a wallet.
    - **My readings, not starl3xx's words:** "Try for <stage>" as the button; the result passing
      letter by letter; the practice game's 1.4 s of nerves; a hungry word standing bright in
      this sheet, as a letter does in the roll sheet.

37. **The back, as proposed, at every size** (starl3xx, 2026-11-26, on the live backs of #35: "the
    new card backs in prod don't quite match your proposal", "the backs need to be redesigned for
    all sizes / display locations", "the back of the card isn't in the share video yet").
    - **What #35 got wrong.** It kept the old back's skeleton (a top row, then two columns, four
      facts under 560 px) and relettered inside it, so at Today's size on a computer the rarity
      sat in the corner, four facts showed in place of the whole ledger, and the bottom line and
      the frame's dotted line were missing. The proposal's own measures are used now.
    - **One back, sized by the card's width.** Two columns, centred: on the left the rarity, the
      number, a rule, "One of one", how many words share the rarity, the rack; on the right the
      ledger; a line along the bottom (found by, the jackpot, the token, with a middle dot between);
      a dotted line just outside the frame's line.
      - **470 px and wider** (Today on a computer, an opened word): all of it.
      - **Under 470 px** (a phone): the first four facts; no count, pips, or bottom line. An
        opened card lists what is left out, the count first.
      - **A thumbnail** (the Bag's grid): the left column alone (the rarity, the number, one line,
        the rack) with the seal beside it, and no plates; on a phone's grid (about 175 px), the
        rarity, the number, and the tiles.
      - **The server's picture** (the share video's back) is laid out the same way.
    - **The share video drew the old back** because the back's picture had no version in its
      address, so a browser and the edge served the copy they had (the same miss as #217, on the
      other face). Its address carries `CARD_LOOK` now, which is 4.
    - **"No."** is never under the 12 px text floor, and the lettering in the material's line
      colour is lifted a little toward cream, so Common's reads on its dark back.
    - **A process note, mine:** the game's back is now built from the proposal's own CSS and was
      compared with it at each size before merging. #35 was checked against itself.
    - **Not settled:** the owner's picture of the proposal shows old-style figures (round zeros).
      On this Mac, Iowan Old Style draws lining figures in Chrome and WebKit whatever CSS asks, so
      the owner's browser may be showing another serif there (Georgia's figures are old-style).
      Asked; the stack is unchanged.
38. **"Your earnings" shares like a word does** (starl3xx, 2026-11-25: "this 'Your earnings' thing
    should be sharable in the same way words are... share to X, FC, download image... think through
    how to best visualize it in a 16:9 image"). The sheet has a Share button: Post on X, Cast, Save
    image, with the picture shown first.
    - **The numbers on the card are the server's, never the link's.** A word's card can be drawn
      from its link because the dictionary is the guard (#15). An amount has no such guard: a link
      that could carry one would put any number on the game's card. So `/api/rewards/earnings`
      signs a SNAPSHOT of what it computed (`lib/earningsShareToken.ts`: the totals in whole $WORD
      and the top five earning words, HMAC-SHA256), the link is `/e/<token>`, and the picture
      (`app/e/[token]/card`) draws only from a token whose signature holds. It reads no chain and no
      database, because X's crawler won't wait, and a token is one picture for good, which is right
      for a post made on a given day.
    - **One player's numbers.** The earnings route adds up any list of wallets it is given, so the
      snapshot covers ONE account only: the first wallet's (`accountWalletsOf`, the wallet links;
      the game sends the connected wallet first). A wallet the game counts as the player's but the
      links don't (a Farcaster wallet that hasn't joined the account) is left out of the picture,
      so the picture's amount can be under the sheet's; the Share panel shows the picture before
      anything is posted. When the links can't be read, the snapshot is the first wallet's alone.
      A token proves the numbers are some account's real ones, not that the sharer is that
      account: the route is public, like the chain it reads.
    - **The key** is `EARNINGS_SHARE_SECRET`, else one DERIVED from `PROFILE_SESSION_SECRET` under
      its own label (my choice, so the share works wherever profiles are configured without a new
      setting; a share token can't stand in for a session). Never the signer's draw secret. With
      neither, nothing is signed and there is no Share. A read accepts either key, so giving the
      share its own secret later keeps every posted link alive; ROTATING the session secret ends
      the links signed under it. A token names its network and is refused on another: test $WORD
      must never draw as the real one.
    - **The picture** (my design): two things on the card's dark table (#34). The player's top
      word as its own CARD, the same drawing as its share picture (`app/_og/wordCard.tsx`, moved out
      of the word's route; that route's pictures are byte for byte the same), and beside it a paper
      tag: "My words have earned", the amount in the sheet's gold, "$WORD" or "test $WORD", what the
      latest payout brought with its DATE (never "today": the picture is kept for good), and what
      the pictured word itself has earned. Side by side at 1200×630 (X) and 1200×675 (the 16:9 the
      owner asked for: Save image); the card over a wide tag at 1200×800 (Farcaster's 3:2).
    - **The word leads** (#24): it is first in the picture, the tag says "My words have earned",
      and the post says "CRANE and my other words have earned…". No name, handle, or wallet in
      the link or the picture. ~~No dollars, ever, on mainnet either, though the sheet shows them
      there.~~ Amended below.
    - **Amended 2026-11-26: the gilding, the card's serif, and "about $X"** (starl3xx: "earnings
      share card image doesn't use gilding/ pips/laurels, but it should... and can also use the
      game's serif font(s) tastefully... and should also include an appx. USD amount").
      - **The pictured word wears its gilding** (#48: rings, pips, laurels, foil), at the stage
        the TOKEN signed for it. The route that signs reads each named word's stage from the
        chain (it waits 1.2 s; a stage not known is drawn without gilding). The picture still
        reads no chain: X fetches a posted picture once and keeps it for good, so a read that
        timed out there would leave it ungilded for ever, and a link must not be able to claim a
        gilding. A word the token doesn't name gets none, as it gets no amount (the game pictures
        the top earner the player HOLDS, which the token names unless five words since sold
        out-earned it).
      - **"about $X" under the total**, which reverses "no dollars" for this picture and is the
        second exception to #24 (the first is #46's pot tiles). The figure is the server's:
        whole cents at a LIVE price not older than 15 minutes, signed into the token; never the
        oracle's stand-in constant or an old copy, never the link's. In the $WORD page's short
        format (`fmtUsdShort`), for the total only. **Never for test $WORD** (#46), so the live
        test build's picture shows none. The post's own words still say no dollars.
      - **The tag is lettered as the card's back is** (#35): names in Söhne, figures in the
        card's serif (the big number, the dollars, the ledger's values), a row of dashes between
        a name and its value. The pictured WORD is a name, so it stays in Söhne. The tag's two
        notes became a ledger: the payout's date and what it brought, the word and what it earned.
      - **Token version 2** carries the stages and the cents; a version 1 token (a link already
        posted) still verifies and draws, without either. `EARNINGS_CARD_LOOK` is 2.
      - **Seen:** all three shapes at each stage from 0 to 5, the longest figures ("999.99B",
        "about $888.8M"), a version 1 link, and a test-network token (no dollars). Rendered
        locally with invented words and amounts. Not seen: the picture on X or in a cast.
    - **No bars, no breakdown.** The sheet's rows don't add up to its total (words since sold and
      bounties are in the total), so the picture never reads as a sum. An amount stands beside the
      pictured word only when the TOKEN names that word; the word, its scene, and the clock offset
      for the date are the link's and cosmetic, as on `/s/`.
    - **The date is the sharer's.** The payout is 00:05 UTC, the evening before in the Americas, so
      the link carries the clock offset (`tz`, bounded) and the picture prints that calendar's date.
    - **Never in practice,** whose numbers are invented, and not until something is earned.
    - **Seen and not seen:** the picture in every case with tokens signed by a local key (large
      amounts, one word, a quiet day, a bounty only, each scene); the Share panel in the practice
      game through a temporary hook, removed. Not seen: a real wallet's token, and how X crops and
      shows the card.

39. **A word's status is three marks on a placard, not a sentence in a bubble** (step 3 of #34;
    starl3xx, 2026-11-25, on the proposal: the status popup "doesn't look right... we need to think
    through where and how this info is displayed so it's both easy to find at a glance when needed
    (i.e. not buried on the back of the card) and beautiful"; then "placard looks great").
    - **Three marks, always in the same order and place: Fed, Jackpot, Earns**
      (`components/game/stageMarks.ts`, pure and tested). Each is an icon, a small label, and a few
      words, in the colour of its meaning: teal (care, earning), gold (chance, or "soon"), candy (it
      needs you now), quiet (nothing to say yet). The old line was three facts in one sentence
      ("TEASE is full, in the jackpot, and earning $WORD."), in a bubble that covered the art.
    - **The Today stage is a card and a placard.** The card is clean: no bubble, no arrows on the
      art. The placard under it holds the marks, the one thing to do (Feed, Stake, Open, or See it
      in the Market) with Feed all and the scene picker beside it, the earnings line, and a pager
      ("Word 2 of 4", with the arrows). A swipe on the card and the arrow keys still change the word.
    - **The placard never names the word** (the owner: "seeing JAZZY immediately underneath the card
      is redundant (especially with Open JAZZY)"). The button's label does, in Söhne.
    - **The same marks follow the word:** in full on the word's sheet (in place of the hunger badge
      and "jackpot-eligible"), and as three small icons beside its name in the Bag, each with its
      words on hover and for a screen reader.
    - **The empty stage** is a blank stock card with its line and its one button on the placard.
    - The old sentence is still said, to a screen reader only, and announced when it changes.
    - **My readings, not starl3xx's words:** the Jackpot mark says "In the running" (the messaging
      guide's words; the proposal's mock said "In today's draw", and the guide rules out "draw" as a
      noun); the Earns mark shows the latest payout ("+40.2K today") where the mock showed a rate,
      because the game shows what was earned, not a forecast; a full word's button reads "Open
      TEASE" (it was "See TEASE"); a listed word's price stays a pill in the Bag, since no mark
      says a price; the pager draws dots up to 8 words, then the count alone.

40. **The logo: A with the letters' eyes, B as the seal, and both as files** (step 4 of #34;
    starl3xx, 2026-11-25: "I still like A as the primary logo", "I LOVE B as a logo... it could be
    a seal on the back somewhere maybe? I would want exports of both A and B for various places").
    - **A, the primary logo,** is the icon as it was (the glow-up tile on paper, its wooden edge,
      its grain) with the eyes the letters have had since #28: tall ovals, one big pupil each with
      its pie cut, no brows. Nothing else moved. It is the app icon, the tab's icon, the mini
      app's icon, and the docs' favicon.
    - **B, the seal,** is the gilded tile on engraved blue. Pressed in one ink it is on every
      card's back (#35).
    - **One source:** `src/lib/cardArt/logo.ts` draws A and B, `seal.ts` draws B in one ink, and
      `npm run brand:art` makes the app's icons and the exports in `docs/brand` from them: each
      mark as SVG and as pictures at 1024, 512, 192, 180, 64, 32, and 16 px, B round on a clear
      ground, and B in one ink. A test fails if the files and the source differ.
    - **The letter is an outline, not type.** Söhne Fett's "L" is a plain polygon, so the marks
      need no font: the icon no longer needs Söhne installed on the machine that makes it.
    - **My readings, not starl3xx's words:** A's SVG has no paper grain (a grain is pixels; the
      pictures have it); the old icon's Python page builder is gone, and its grain script stays;
      where else B goes (profile pictures, the saved picture's corner, emails) is listed in
      `docs/brand/README.md` and not built.

41. **The Bookshelf and Outer Space are the Shop's scenes** (step 5 of #34; starl3xx, 2026-11-25:
    "add bookshelf, outer space (maybe as shop items, but still good to build)").
    - **Built, not listed.** Both scenes are drawn (`lib/cardArt/scenes.ts`), and the game knows
      how a player comes to have one. Nobody has one until the Shop lists it, and listing is the
      owner's: `Shop.addItem` (the admin's Shop tab builds it), then a `shop_items` row with
      `kind` "scene" and `art` "bookshelf" or "space". Until then the picker doesn't show them.
    - **Outer Space is listed on the test network** (starl3xx, 2026-11-27: "i want to introduce
      it as a Shop item on Testnet for $5 USDC"). Item 2 of Base Sepolia's Shop: 5 test USDC, no
      supply limit (until it was capped at 5 the same day: #55), no end date. Sent with the owner's word, in three steps so that it never
      showed as a "Test item" card: `addItem` switched off
      (`0x3bf3fcdadb6e5643c87b0e50e1befefa47a8ea3dd52ce458d02cafad4eea52db`), the `shop_items`
      row, then `setActive`
      (`0xf951290d976b45dd923fb3d7a3c3b5ae4e9fe9cbfa67bed51e0fde55ec27c8a3`). The Bookshelf is
      still not listed.
    - **A scene is the player's, never the word's** (the same message: "users will be able to
      select it as a card face on any of their words... it doesn't travel with a card though
      (when it's for sale in the shop, it shows the stock face)"). That is how it was built:
      one purchase is for every word the profile holds; a pick is kept by profile and comes off
      when the word leaves it; a Shop scene shows only for a profile that bought it; so a buyer's
      card starts on the stock card. Nothing a buyer sees draws the seller's scene: the Market's
      rows and the word view show the letters, never a card. The one place a word for sale still
      shows its scene is the seller's own Today, Bag, and opened card. Asked whether that should
      change (stock for the seller too, or the Market drawing stock cards), the owner chose to
      change nothing.
    - **What grants a scene** (`lib/shop/scenes.ts`, pure and tested): an item in the profile's
      wardrobe whose `shop_items` row is kind "scene" and names a Shop scene in `art`. Nothing
      else: not an item with no row (the test network's "Test item"), not a row that names a free
      scene, not a typo. Buying one doesn't open the other.
    - **In the game.** The picker lists a Shop scene only when the player has it (it is picked
      like any scene) or can buy it now (it shows its price and opens the Shop). The Shop's card
      for a scene shows the scene. In Outer Space the letters stand on the planet's arc (#34's
      curved ground), and the card's light is fainter over the dark plate.
    - **The server won't save a Shop scene for a profile that hasn't bought it** (`/api/scenes`
      leaves that pick out, names its word in `refused`, and saves the rest). When it can't check,
      it saves no Shop scene.
    - **Unknown is not "no".** While the wardrobe is loading, its read failed, or the Shop is
      switched off, a word's saved Shop scene keeps showing: taking a paid scene off a buyer's
      card because a read failed would be the worse mistake. The picker offers one only on a
      positive answer. (The 3-word unlock treats unknown the same way.) "Unknown" includes a
      Shop answer that couldn't say what its items are: `/api/shop` sets `metaKnown: false`
      when the database read failed, and the Shop sheet lists nothing then (Bugbot on #235: every
      `meta` null read as "no item is a scene", and a buyer's scene came off their card).
    - **A scene is sold once, and never on a guess** (Bugbot on #235: the Shop answers before the
      wardrobe does). The picker offers a scene for sale only when it is known the player doesn't
      have it (`shopSceneOffer`), and the Shop sheet shows Buy for a scene only then
      (`sceneSale`): "You have it" with no Buy for one they own, by any item that sells it.
    - **Left open, the owner's call:** a share link draws whatever scene it names, as it always
      has (the page doesn't ask who owns a word, #15), so a hand-typed link can picture a word in
      a Shop scene its owner hasn't bought. It is a picture only. Closing it means the share page
      asking who owns the word and what their profile bought, on every card. (Still open now
      that Outer Space is sold: it costs test USDC only, so it waits for the owner.)
    - **My readings, not starl3xx's words:** the Shop scenes are not part of the 3-word unlock;
      the practice game has no Shop, so it has neither scene; the player docs say nothing of a
      Shop scene until it is listed (Outer Space is in them since its listing, without its cost:
      the docs can't read the Shop, and the owner can change what it costs).

42. **The plastic case** (step 5 of #34; starl3xx, 2026-11-25: "a plastic case (like PSA-rated
    cards)... should be able to rotate like the card does now"; then "the plastic case is SO
    COOL" and "case looks good for now").
    - **What it is.** A clear slab around a word's card, with a paper label across the top
      (`components/cards/CardCase.tsx`). The front label says what the card's ribbon says, in
      the ribbon's order (one of one, the number, the rarity) and never the word. The back label
      says who found the word, when it was cased, and "Sealed by Lexigotchi" with the game's
      seal (logo B), its rim in the label's ink. The number is the chain's, and is left out
      while unknown.
    - **Built, not listed.** Nobody has a case until the Shop lists one, and listing is the
      owner's: `Shop.addItem`, then a `shop_items` row with `kind` "case". Until then no Case
      button shows anywhere.
    - **One case holds one word** (`lib/shop/cases.ts`, pure and tested). A profile may have as
      many words in cases as it has bought cases. Taking a word out frees its case, and a case
      comes off a word that leaves the profile, as its scene does (the keeper's
      `clearPicksOffLeftWords`). **This is my reading, not starl3xx's word.** It is the strict
      one on purpose: it can be loosened later (one purchase for every word) without taking
      anything from a buyer; the other way round could not.
    - **The server is the one place that counts.** `PUT /api/cases {word, on}` under a profile
      session puts one word in or takes it out, counts the profile's cases from the wardrobe,
      and refuses with `none_left` (or `try_again` when the wardrobe can't be read: no case on
      a guess). One profile's changes run one at a time. A cased word is a `word_picks` row of
      kind "case" (no new table, no migration). The game shows a case only for a word the
      server lists, and reads the list wherever this network has a Shop, even while the Shop is
      switched off, so a buyer's words keep their cases. `scripts/case-db-check.ts` proves the
      SQL against a real Postgres on this machine (the unit tests stand a map in for it): a row
      under a linked wallet's own key counts, and two requests at once can't both take the last
      free case.
    - **A read that is missing is never read as zero** (`casesState`, `caseOffer`, pure and
      tested). Three reads feed the game: the server's list, the Shop's items, the wardrobe.
      While the list isn't known, no word shows a case and nothing is offered (an unknown list
      read as "none cased" would offer a case the server then refuses). While the count isn't
      known, every listed word keeps its case and no word is offered one.
    - **A case doesn't outlive its purchase** (`casesShown`). Once the count is known, at most
      that many words show a case, the oldest first. If the wallet that bought a case leaves the
      profile, the newest cased words stop showing one; their rows still count as cases in use
      until the player takes a word out. A Shop scene is checked against the purchase the same
      way.
    - **Where it shows.** An opened word: in its case, turned with the corner button or a
      sideways drag. The Today stage: in its case, turned with the button (a drag there is the
      swipe between words). The Bag: the thumbnail wears the plastic's rim and light. The Case
      button under an opened card puts the word in or takes it out, and lists every case in use
      with a way to free it, so a case is never stuck on a word the player can't open.
    - **The case is the card's one turn.** The case turns over and the card's back is in its
      other side: there is no second flip inside it. A host remembers "turned over" for what it
      shows now (`cards/useFlipOf`: the word, and bare or cased), decided while rendering, so a
      card that goes into a case or comes out mounts on its front (Bugbot on #236: a reset in an
      effect ran after the paint, and the bare card mounted on its back, then turned). On Today
      this also means a word shows its scene when the player comes back to it.
    - **Reduced motion:** the sides swap at once, with no turn, and the focus moves to the new
      side's button a frame later, once that side can take it (Bugbot on #236).
    - **A finger turns it only with a move more sideways than up-and-down;** the other is the
      page scrolling. A mouse also tilts it. A press on its button, or a mouse that comes back
      with no button held, turns nothing.
    - **Narrow cards** (found while fitting the case; measured in WebKit at 320 px). A card
      under 340 px wide, bare or cased, cut its ledger off at the card's edge ("Yours since …
      20 Nov 20"): a bare card on a 320 px phone is 276 px, and that was so on main. There the
      ledger now takes the wider share, sits low and clear of the corner button, and a long
      value breaks onto a second line. The three buttons under an opened card (with Case) put
      the third on its own row there.
    - **How it turns** (measured in WebKit). Every angle is written straight to the element, a
      frame at a time, with no CSS transition and no loop. Which side shows is decided from the
      angle on every frame, never by `backface-visibility`: WebKit drew the back mirrored over
      the front mid-turn. A let-go case rests on the side that is showing, so settling never
      passes edge-on. At rest a cased card costs what a bare one does (7 to 11% of a core on
      Today, the same four words measured both ways); a continuous drag is about 41%.
    - **Not built:** the live light on a cased card's back (the back is still under the
      plastic); the case on the share picture and the share video (they draw the bare card);
      more than one style of case (the stored value names the style, so another can follow).

43. **A finished tile's moving light is drawn as layers, in WebKit only** (the "Built light"
    section of the cards proposal, #34: "the letters' rarity light moments are the largest cost at
    rest. Put the passing light on a layer over the tile").
    - **What was wrong.** WebKit redraws a whole `<svg>` on every frame that anything moves
      inside it, and a moment's light moved inside the letter's own drawing. Measured in headless
      WebKit, one five-letter word over 40 s: a Common word about 9% of a processor core, an
      Uncommon one 21%, Rare 23%, Legendary 35%, Mythic 40%. One glint moving alone cost 27%.
      A tile is in a moment for about five seconds of every seven to ten.
    - **What changed.** On a finished tile whose light moves, the body is cut where the light
      sits (`TileCharacter`, `splitBody`), and every moving piece of the light is its own
      `<svg>` with the moment's animation on that `<svg>` (`TileFinish`, `momentPieces`). The
      body's idle loop moves to one wrapper round the pieces. Every piece keeps its place in the
      paint order: the glow under the letter, the streak over it and under the eyes.
    - **The result, same measure:** Uncommon 10%, Rare 11 to 12%, Legendary 17 to 18%, Mythic
      31%. On the real Today screen a fed Legendary word went from 36% to 20%, and from 54% to
      29% with the pointer moving over it.
    - **Only in WebKit** (`useWebKit`: by the engine's maker, so Chrome on an iPhone counts).
      Headless Chrome, slowed four times, measured the other way: it draws only what changed,
      and pays for each layer. A Legendary word cost 99% in one drawing and 106% as layers, a
      Mythic one 104% and 119%. So every other engine keeps exactly the drawing it had.
      Measure BOTH engines before changing either path.
    - **The picture.** Compared in WebKit at eight frozen times, nineteen cases (every rarity,
      both cases, gilded, Holographic, peckish, hungry, a phone's size): at rest all nineteen are
      pixel for pixel the same. While the light moves, at most a few hundred pixels of half a
      million differ by more than 8 levels of 255 (at most 13 by more than 32): the twinkling
      glints and the light's edge, which a layer turns as a picture where the drawing redrew them.
    - **A glint rises with the tile as a layer outside its own turn** (Bugbot on #237). The
      hover's rise was inside the glint's layer at first, and the layer's quarter turn swung the
      risen glint six units to the side of its point. A piece that turns keeps the lean inside
      its drawing and takes the rise from a layer round it. Checked hovered, against main, at
      the quarter turn: the glints sit on their points.
    - **What stays one drawing:** a still tile, a hungry one, a small one, reduced motion, a slow
      device, and a picture in a single file. `npm run docs:art` gives no change.
    - **Tried and dropped, with the numbers:** the moving pieces left as shapes inside small
      drawings of their own (34%: no better than one drawing); layers only as big as their piece
      (no cheaper, and the glints moved a fraction of a pixel at rest); the animation on a plain
      element holding the drawing (no cheaper).
    - **Not done: the Holographic foil.** It drifts by a loop on a gradient inside the drawing,
      for as long as the tile is in focus: a Holographic Mythic word measured 58%, against 40%
      at stage 4, and layers don't help it (56%). No layer reproduces a drifting gradient
      exactly, and whether the foil should drift at all, or only in moments, is the owner's to
      say. A still tile doesn't run it.
    - **Not checked:** a real iPhone or a real GPU. Every number here is headless.

44. **The server finishes ascension attempts, as it does rolls** (starl3xx, 2026-11-26: "yes,
    have the server finish ascension like rolls"; #14 named it as a later case, and #36 as its
    follow-up). An attempt was two wallet confirmations, and the second arrived while the word's
    letters stood with their eyes shut. Now the player confirms the paid attempt only.
    - **How.** The game posts `{ commitId, relay: true }` to `/api/prestige/reveal`. The route
      signs the outcome as before, sends `Prestige.reveal` from the relayer key (the same
      `RELAYER_PRIVATE_KEY` as rolls, builder code on the write), waits up to 20 s for the
      block, and answers with what the chain did. `Prestige.reveal` is permissionless, so no
      contract change. Without the key, or when nothing was broadcast, the answer is the
      signature and the player's wallet sends it, as before. Without the flag the route answers
      exactly as it always did, so a client bundle from before this keeps working.
    - **The answer is the chain's, never the signed outcome.** A signed success no longer counts
      if the word was unstaked or moved before the reveal, and Prestige then emits "failed" with
      the pity unchanged. So the result is read from the reveal's own event
      (`lib/onchain/relayOutcome.ts`): a hit names the new level; a miss names the pity but not
      the level, which the relayer reads at the reveal's own block. That pin matters: the real
      miss used as a test fixture left its word at stage 3, and the same word stands at 5 now. A
      level that can't be read is null, and the game reads the chain itself; nothing is filled
      in. An attempt that was already revealed, or broadcast and not seen to land, claims no
      outcome at all: the game reads it from the chain.
    - **One send a commit, by contract.** The relayer remembers a commit's send for a minute so
      a repeat request gets the first answer. Rolls and Prestige each count their own commits,
      so the memory is keyed `roll:7` and `prestige:7`: under one key an ascension would have
      been answered with a roll's result.
    - **Only "nothing broadcast" reaches the wallet** (`revealPlan`). Once the server has
      broadcast a reveal, a second one from the wallet would revert when the first lands, for a
      prompt and a fee that bought nothing. (Since #118's follow-up, a roll's or a pack's reveal
      that was broadcast and failed with its commit still open reaches the wallet too: nothing of
      the server's can land then.)
    - **A lost answer.** The route holds the request while the reveal mines, so "the server
      finished it and the game never heard" becomes the usual way a try ends unfinished. Three
      things answer it. On a failed fetch or a 5xx the game asks the chain before it calls
      anything unfinished (`answerLost`). The unfinished mark keeps the attempt's commit id, so
      "Finish your attempt" asks the server about that commit and says its result, measured
      from the stage the try was made at, where it could only have said "nothing is open". And a
      marked attempt whose reveal lands later on its own has its result said in a toast when the
      words read shows it, where the mark used to vanish without a word.
    - **Cost.** One more transaction from the relayer per attempt: under a cent on Base, free on
      the test network. Bounded by paid attempts: each needs a fee paid to exist, and can be
      revealed once.
    - **Not changed:** packs and the daily letter still reveal from the wallet (#14).
    - **Seen and not seen.** The log reader was run on two real Base Sepolia reveals (a hit and a
      miss) and is tested on those logs; the pinned level read was run against the test network;
      the route's own handler was called against it for a finished attempt (it answers
      "already", and 409 without the flag). **No attempt was driven end to end with a wallet**:
      the first relayed reveal on the test game is the real test of the send.

45. **A sale tells its seller, and a browser that opts in gets one push at once** (starl3xx,
    2026-11-26: "can you get started on the plumbing and implementation for opt-in browser
    notifications? and if possible, push notifications (if saved as a PWA, for example), Farcaster
    notifications, and any other suggestions you might have").
    - **The plumbing was already built** (#93 and after): Farcaster notifications through Neynar,
      browser push with VAPID and a service worker (the Home Screen app on an iPhone), and email,
      each behind its own switch, with three reminders wired (hunger, the daily letter, a jackpot
      win). On this day email was on in production, and browser push and Farcaster were dark only
      for want of settings (the public VAPID key was unset: `/api/push/subscribe` answered
      "disabled"). So the first deliverable is the switch-on order, in
      `docs/web3-runtime-plan.md`: keys first, flag last, because each sender stops at import
      when armed without its keys and the daily keeper imports both.
    - **A sale tells its seller** (#30 left it "not done"; `lib/notify/sold.ts`, templates
      `marketSold`). A receipt: one per fill. It hangs on the sales recorder, which hands a new row
      only to the caller that inserted it, so a seller is told once however many servers read the
      sale. Recent sales only: thirty hours, wider than the daily keeper's cadence, so a sale only
      the keeper finds is still told (the rule `triggers.ts` states for hunger); the recorder also runs as
      a backfill, and a seller must never hear today about last week. The reader hands out each new
      row AS it records it, and its callers start the send at once, because a row is new only
      once and a pass can fail, or be stopped, part way (Bugbot on #239); a dry keeper run reads no
      sales, for the same reason. What is left: a server stopped in the second between recording
      a sale and sending loses that one message, and closing that needs a stored "told" mark per
      sale. One message per seller for the sales of one transaction. The id is the FILL's
      (transaction and log index), never the order's: a letter listing fills in parts, and a
      repeated id is dropped for a day. Farcaster first, else the seller's browsers. **Not by
      email:** email is live, and its players agreed to three named reminders; a fourth waits for
      the owner's word. The body says what it sold for and that the seller's SHARE arrived (they
      keep 90%).
    - **It can't hurt the Market.** The sales route is public and the Market depends on it, so
      the notifier runs after the answer (`lib/afterResponse.ts`) and is imported at the moment of
      use, inside a catch. Nothing is loaded while both channels are dark, and when Farcaster is on
      only the sellers' own wallets are looked up (one cached request), never every player.
    - **One push on opt-in** ("Reminders are on", once per browser, to that browser only). No
      reminder can be sent outside production, so this is the proof the channel works, for the
      player and for the owner on the day it is switched on.
    - **Asked where the reason is:** the Sell page offers "Tell me when something sells" under the
      player's listings, as Home's hunger card offers its reminder.
    - **Not built, and my suggestions** (in the order I would do them): a choice per kind of
      reminder, stored with the profile (one switch for everything gets switched off; it needs a
      migration); the sold receipt by email, once the profile says which reminders it covers;
      payday ("your words earned X", the template exists) only after the per-kind choice, because
      it would be a second daily message; a deal alert ("a q is for sale, and it finishes
      QUICK"); a bounty result; a weekly digest by email in place of daily ones.
    - **Seen and not seen:** every rule by test, with injected senders. No real push has been
      seen: none can be sent until the owner sets the keys.
    - **Switched on 2026-11-26** (starl3xx, the same day: "I'm pretty sure you can do 1-4 for
      me", the switch-on steps). The VAPID pair was made on the owner's machine and piped to
      Vercel without being shown (its backup is the gitignored `.env.vapid.local`); the two flags
      went in after the keys, Production only; the docs' "aren't switched on yet" notes came out
      in the PR that deployed them. First sends: "Reminders are on" to a browser that opts in,
      then the keeper's hunger warnings (00:05 UTC) and the daily-letter reminder (13:00 UTC) to
      players who added the mini app.

46. **Today's pots: three equal tiles across the bottom** (starl3xx, 2026-11-26: "jackpot,
    Bounty, and (new) Rewards pool should be 3 equal sized tiles across the bottom. Bounty should
    show WORD amount (all 3 should), and all 3 should show appx. USD as well").
    - **Where.** One row under both columns, above "Do something", three across at every width
      (`TodayPots` in `screens/HomeScreen.tsx`, the rules in `components/game/todayPots.ts`, pure
      and tested). The jackpot left the column under the words and the bounty left the column
      under next steps. On a desktop a tall right column can now leave room under the words.
    - **What each tile says.** Its name, its $WORD amount, "about $X", and one line of its own:
      the jackpot's countdown and the player's place in it (the old card's cases, in its order:
      "how to get in" always says staked and fed, and nothing is said while the words load), the
      bounty's theme, and the Rewards Pool's daily share (`dailyDistributionRate`, the keeper's
      own rate). Each tile is one button: the Jackpot page, its bounty half, and the Earnings
      sheet (which explains earning to a player who has earned nothing).
    - **The Rewards Pool amount** is FeeRouter's pool bucket, already read with the other two
      (`readFeeBuckets`). A pot not read yet shows a dash, never 0 (`potsKnown`).
    - **Dollars, an exception to #24.** The messaging guide said never a dollar figure for
      $WORD or the jackpot; the owner asked for one here. The exception is these three tiles
      only: share text, reminders, the landing page, the docs, and bot posts keep the rule. The
      figure is "about", in the $WORD page's short format (`fmtUsdShort`, now shared).
    - **Still no dollars for test $WORD** (`showsUsd`, #172: a dollar figure beside test $WORD
      made a tester expect their real $WORD to count). So the live test game shows three amounts
      in "test $WORD" and no dollars; practice mode and mainnet show the dollars. (Changed by #80:
      the test game shows "≈$X", read "at current $WORD price", and still says "test $WORD".)
    - **Seen:** practice mode in Chromium and WebKit at 360, 390, 768, 820, 1024, and 1280 px,
      also with the longest likely text ("888.88M", "about $888.8K", the longest theme; the test
      game's Rewards Pool read 776.74M that day): equal tiles, nothing under 12 px, nothing
      overflowing, the three amounts level. For that, the amount is 18 px under 380 px, 20 px on
      phones, 24 px from md, and 30 px from lg, and the icon sits above the name until lg. **Not
      seen:** the chain game's Today in a browser (its pots were read from Base Sepolia by a
      script, and the tiles were drawn from fake state in jsdom).

47. **Reminders: a choice per kind, then the kinds a choice makes room for** (starl3xx,
    2026-11-26, agreeing to five suggestions made under #45: "A choice per kind of reminder,
    stored with the profile. One switch for everything gets switched off"; "The sold message by
    email"; "Payday"; "A deal alert"; "A bounty result, and a weekly email digest in place of
    daily emails"; and "just make sure the email design is minimal and follows our most recent
    design language"). One entry: each part is added here as it ships.
    - **Part 1, the choices** (`lib/notify/kinds.ts`, `lib/db/reminderPrefs.ts`, migration 0018).
      A player's ACCOUNT chooses which kinds of reminder it gets, in the profile ("What to tell
      me"), for email, browsers, and Farcaster at once: how a player is reached stays each
      channel's own switch. Only what a player CHANGED is stored, so a player who changes nothing
      gets exactly what they got before, and a kind added later starts at its own default for
      everyone. The four kinds that exist (hunger, the daily letter, a jackpot win, a sale) start
      on; a kind that would add a daily message will start off.
    - **Two kinds of "couldn't read", never confused.** No table (the migration hasn't run):
      nobody has chosen, everybody gets the defaults. A read that FAILED: somebody may have turned
      a kind off and we can't see it, so that pass sends nothing. A choice is a promise.
    - **Every sender asks first:** the keeper's hunger pass (the words of a player who turned it
      off leave before any channel groups them), the jackpot winner's, a sale's seller, and the
      daily-letter cron. Farcaster is reached by FID and a choice is kept by account, so the cron
      looks up the FIDs of the accounts that turned the daily letter OFF (usually nobody), never
      every player's.
    - **A table of its own** (`reminder_prefs`), not columns on `profiles`: `getProfile` selects
      every profiles column, so a column the database lacked would break every profile read until
      the migration ran. The same migration adds `reminder_marks`, the send-once mark for every
      later kind, so those need no new column each.
    - **Part 2, the email's look, and a sale by email.** The email is the card, as little of it
      as says "this is from the game" (#34, #35, #37): the card's own paper on the game's page;
      the frame as two fine lines in the card's ink, a rule and a dotted line just inside it; the
      wordmark in the card's serif capitals; a receipt's facts as the back's ledger (a name, a row
      of dots, a value in the serif); one button, in ink. Sentences stay in the sans, as words do
      on a card. No picture and no shipped font (stacks only: Iowan Old Style where the device has
      it, then Palatino, then Georgia), and it says "light only". The code email shares it.
    - **A sale is emailed** to a seller who confirmed an address, kept email on, and didn't turn
      the kind off, whatever else reached them. Marked in `reminder_marks` BEFORE it is sent and
      unmarked if the send fails; with no mark table nothing is sent (a kind that can't keep its
      mark waits, the opposite of the choices' missing table, where "nobody chose" is a true
      reading). Unsubscribe stops this kind with the rest: it reads the same list of opted-in
      addresses. The footer says where to choose kinds, and how to stop them all.
    - **Seen and not seen (part 2):** the three emails as pictures at phone and desktop widths. No
      real mail client was seen, and no test email was sent.
    - **Part 3, payday and the bounty result** (`lib/notify/paid.ts`). Both hang on the keeper's
      `payout` job, which already runs (a new job name would never run where `KEEPER_JOBS` is
      set), and both say "paid" only of what LANDED: they are fed the `RewardClaimed` events of
      the keeper's own transactions, never the shares it meant to pay (the payout has a time
      budget, and a player may have collected a share themselves). **A day or a week is told
      ONCE, by the run that pays the first of it, and it states the player's whole share**
      (`toldShares`; Bugbot on #244, twice). A message's id is the day or the week, so there can
      be only one: it says the whole share, which the epoch's tree fixes, and "paid" of all of it
      only when all of it landed; when part still waits it says "part is paid, the rest follows".
      Stating only what landed made a part read as the whole; holding the message until all of it
      landed never told a player who collected the rest themselves. A failed batch doesn't skip
      the message for the batches before it, and the run re-reads every share it didn't see land
      (the player may have collected it meanwhile). **The rule's limit:** "told" is read from the
      chain (a share already paid when a run begins), so a set whose first payment no run saw
      before its message (a transaction that lands after the run's last read, a share claimed by
      someone before the keeper's first payment) is never told. Rare, and one courtesy message;
      the full answer is a recorded "told" mark, not built. **Payday is OFF unless a player
      turns it on,** because it comes every day a word earns; its message doesn't say "today's
      payout", since a run also pays an earlier day's leftovers. **The bounty result is on** (once
      a week at most), and says the player's words' SHARE with the week's theme, never "the
      bounty is yours". One message per player per kind for a run, linked wallets as one player,
      whole $WORD rounded down, nothing under one.
    - **Part 4, the deal alert** (`lib/notify/deals.ts`): "A q is for sale on the Market, from
      2.40M $WORD. It finishes QUICK, a word nobody owns." OFF unless a player turns it on. It is
      worked out the way the Market's own "For you" is (`oneLetterShort`), so it is true when it
      arrives and names the Market's word: one wallet's letters (a claim spends from one wallet),
      never a letter the player holds in another wallet (a move, not a purchase), only a word
      nobody owns, only a letter the checked book says can be bought now from someone else. One
      alert a day at most, and the same letter and word once a week at most: both are marks in
      `reminder_marks` (`claimMarkEvery`; no table, no alert), so both hold across keeper runs. A
      mark is taken before the send and **given back when the alert reached nobody** (`tellDeals`;
      Bugbot on #248): no channel reaches the player, the send failed, or the choices couldn't be
      read. An alert that never went out must not stand as told for a week. The alert is the best deal the
      player wasn't told of this week (the rarest word, then the lowest ask), so a deal already
      told never hides a new one. It runs
      in the keeper's `notify` job, after the hunger warnings, and reads the chain only when
      somebody opted in.
    - **Part 5, one email a week** (`lib/notify/digest.ts`; `reminder_prefs.email_cadence`,
      "weekly" or null). A player with an email chooses "One email a week" under "What to tell
      me". It stands in for the EMAILS that can come every day (`DIGESTED_KINDS`: the daily
      letter, payday, the deal alert); a push is not changed. A word about to go hungry and a
      jackpot win still come at once (they can't wait a week), and so do a sale and a bounty share
      (rare, and the player's own business). The digest says the week: what the player's words
      earned (that week's seven days and that week's bounty, counted as the Earnings sheet counts:
      paid or still on its way, never a dead share, so a share the payout reaches a day late is
      not left out of every digest), what they sold, and which staked words are hungry or peckish now. A week with
      nothing in it sends nothing. A line for a reminder the player turned off (hunger, a sale)
      stays out. It goes out in the keeper's `notify` job on the first day of the next week,
      after `payout` (and the day after, for a failed run), once per week under a send-once mark,
      only to a confirmed address with email on: an unsubscribe stops it. My reading of "in place
      of daily emails": opt-in, default "each one as it happens", so nobody's email changes
      until they choose.
    - **One sender for every receipt** (`lib/notify/players.ts` `notifyPlayers`): the kind is asked
      first, Farcaster or else the account's browsers, and email with its send-once mark. A sale,
      a payday, and a bounty each only say who and what.

48. **Letters and cards, round two: nine notes, built in parts** (starl3xx, 2026-11-26, on the
    review page "Card and Letter Review", which runs the game's own letter and card code beside a
    changed copy; every point was decided there, then: "you can build your way through all of
    this"). One entry: each part is added here as it ships.
    - **Two rules, in the owner's words.** "However the tiles are animated, their *size* should
      never change in animation; it breaks the character illusion in a weird way." And: "anything
      on the letter/body should be its existing colorful / flat design; anything NOT on the
      letter/body should be in the card style", the engraved line of the cards (#34).
    - **Part 1, the rules in the letter.**
      - **No size change.** A raised letter pulsed 13% bigger every 0.9 s: it now hops twice and
        stands in the hero pose (a hand on the hip, a wave), which the rig had and nothing used. A
        letter arriving (an opened pack, bought letters), the card of a bought word, and a step of
        the intro grew in from 40% to 112%: they drop in (`drop`; `pop` stays for a toast and an
        icon). The breath swelled the body by under 1% and sleep by 1.2%: the breath only rises,
        and sleep is a slow rock about the feet. A pressed letter or word row squashed to 94% and
        97%: it pushes down 2 px.
      - **What may still change size,** by the owner's word ("the tile size stays consistent"):
        the legs, whose stretch keeps the feet down while the body rises; a whole card's 3.5% lift
        as it turns; and what flies off a letter (sweat, a z, a twinkle, confetti).
      - **`tests/tile-size.test.tsx` holds it.** Every `tc*` loop must be listed there as body,
        legs, or off the tile, so a new loop can't be added unsorted; a body loop with a scale
        fails; `animate-pop` may be used only in the two files with no letter in them; a `.tile-
        press` or `.word-press` rule with a scale fails.
      - **The ground shadow is ruled lines** in the shape of the shadow, heavier toward the middle
        (`tileShapes`, `SHADOW_LINES`, typed out so the server and the browser can't differ in a
        digit), in the rig and in the share letter. It was a grey oval. The owner: "ruled lines
        for shadows is fantastic." `CARD_LOOK` is 5.
      - **A raised letter's rays are engraved, and a layer.** A "glory", as engravers draw light:
        fine ruled rays of three lengths, twelve wedges with pale light inside, a ring of beads, in
        the game's bright gold (the owner, of a first version in dark gold ink: "lighter, sunnier
        color"). A box that stands still cuts them off just above the ground ("the rays shouldn't
        be visible behind the lined shadow"), and only the drawing inside it turns. The flat star
        they replace turned inside the floor's drawing, which the rig's own rule forbids: a raised
        letter cost 11% to 20% of a processor core in WebKit for it (three runs), and under 2% now.
        Headless Chrome is about the same either way (20% to 24% before, 23% to 26% after).
      - **Measured on the way, not changed here.** A cheering word costs 48% of a core in WebKit
        and 3% with its confetti hidden (it loops inside a drawing). A word's random life (blinks,
        glances, twinkles) is most of what it costs at rest: 2% with it off, 6% to 17% with it on.
      - **Seen and not seen (part 1):** the tile lab in headless WebKit, against the review page;
        the docs' pictures rebuilt. No real iPhone, and no real graphics chip.
    - **Part 2, the gilding** (the owner's four picks; the shapes are in `tileShapes`, for the rig
      and the share letter).
      - **Slim.** "The gilded and holographic borders look good visually, but they're too thick."
        Gold outside the blue border is 8, 9, 10, 13.5, 13.5 units by stage, where it was 13, 15,
        17, 22, 22 (`GILD`, `ringParts`). The ring stopped trying to count: stages 1 to 3 differed
        by 2 units, which nobody could read. It says gilded, doubled from Gilded 4, and foil at
        Holographic. Thinner rings also bring the eyes down (they ride the ring's outer edge) and
        part the letters of a word (at Gilded 4 each was as wide as the step to the next).
      - **Legs in front of the ring, as a layer.** "In the same way that arms come out in front of
        gilding, could we do the same for legs?" The ring was part of the body, and the body is
        over the legs, so at Gilded 4 only 16 of a leg's 52 units showed and the tile sat on its
        shoes. Where a letter has legs, its rings (and the glow behind them) are a layer of their
        own under the legs: floor, rings, legs, body. A shortcut (the top of each leg drawn again
        inside the body) was ruled out by the owner: "legs in front has to be a layer in front of
        the gilding... otherwise it doesn't work", for "every uppercase", so a plain UPPERCASE
        letter's legs come over its pale ring too.
      - **What the layer costs,** measured on its own (a five-letter Gilded 4 word with the random
        blinks and twinkles off; headless; share of one core): WebKit 1.9% and 2.2% before, 2.0%
        and 3.3% after; Chrome at full speed 38% both ways; Chrome slowed four times 91% before,
        95% and 96% after (it draws every layer on the processor and is at full load already). If
        a real phone shows a cost: give the layer to gilded letters only, or cut it to the ring's
        own size.
      - **Black diamond pips.** "Black diamonds... let's make all of them like that, including
        holographic." An earned pip is solid ink at every stage; one not yet reached is a faint
        outline, which reads on white, gold, and purple, so the white plate under them is gone.
        They were gold squares, grey-lined white ones, and one foil. On the card's back they are
        the same diamonds in the back's own ink (the material's line colour): black would not show
        on a dark back. That last part is my reading, not the owner's word.
      - **Laurels, for now.** "The crown on gilded/holographic letters looks bad, small, and
        cheesy." It was 36 units wide and sat between the eyes, which hid all but its peak. From
        Gilded 4 a whole character wears two laurel sprigs arching over its head from the top
        corners (gold, foil at Holographic), in place of the twinkle that sat there. The owner
        picked them over a halo, a worn crown, and a tipped crown, "for now". Worn by the letter,
        so flat and outlined like the rest of it.
      - **The share letter** draws an UPPERCASE letter's legs over its ring too (`CARD_LOOK` 6). It
        still draws no gilding at all, in any picture: that is the next part.
      - **Seen and not seen (part 2):** the tile lab's ladder in headless WebKit, against the
        review page. No real iPhone.
    - **Part 3, the gilding in the server's pictures.** No link picture, saved picture, or share
      video ever showed a word's gilding: the server's letter (`app/_og/tile.tsx`) had no gilding
      code at all.
      - **The share letter wears it:** the rings, the pips, the laurels, and the foil, from the
        same shapes as the rig (`tileShapes`), on the card's front and on the back's rack; the
        back's Ascension row shows the pips. `CARD_LOOK` is 7.
      - **The stage is the chain's, as the number is** (`lib/onchain/cardLevel`: `Words.
        prestigeLevel`, kept five minutes, waited for a second and a half at most). Nothing in the
        query is drawn.
      - **The address names the stage** (`g`, 1 to 5, in the link and in every picture's address),
        only so that a word's link and pictures get NEW addresses when its stage changes: X and
        Farcaster keep a picture by its address, for good. The game passes the stage it knows; the
        share page reads it from the chain.
      - **A picture is kept for a week only when its address names the stage it shows**
        (`cardPictureCache`). An old link to a word that has since ascended, an address that names
        a stage the word isn't at, and a stage that couldn't be read are asked again in five
        minutes, so nobody can park a wrong picture at an address for a week.
      - **An address that names another stage is a reason to read the chain again** (Bugbot on
        #247). The stage is kept in memory for five minutes; a word shared the moment after it
        ascended arrived with its new stage in its address, and drawing the kept stage would have
        put the OLD gilding at the NEW address, for good. A stage in the address that differs from
        the kept one now reads again, at most every ten seconds for a word, so a made-up address
        can't turn every request into a chain read. The share page passes its own link's stage
        the same way. The address is still never drawn.
      - **The share page** draws the word with its gilding too.
      - **Not yet:** the earnings share picture reads no chain by design (#38), so the card on it
        shows no gilding. The stage would have to ride in its signed snapshot.
      - **Seen and not seen (part 3):** VIVID at Gilded 4 and JAZZY at Holographic, drawn by the
        server's own drawing code from a script. The routes were not run against a chain here (the
        practice game has none), and no word on the test game is ascended yet, so the first real
        one is the first real test.
    - **Part 4, one corner for every card.** "Everywhere the cards are pictured in the app and
      downloads and *anywhere*, we need to make sure they have consistent round corner sizes...
      find the ideal corner radius for every size we use." Then: "2.6% is the way to go."
      - **What it was.** A fixed 16, 12, or 8 px, set by whatever box happened to clip the card, so
        a small card was far rounder than a big one. Measured in the running game, as a share of
        the card's width: 2.1% on the share page (computer), 2.3% in the scene sheet's preview,
        3.1% for an opened word, 3.3% on Today, 3.8% in the Bag, 4.5% on a phone's Today, 6.9% in a
        phone's Bag, 7.1% in the scene picker. The server's pictures drew 2.3%, the video 2.5%, a
        cased card 1.7%. No shared value existed anywhere.
      - **Why 2.6%.** The frame's own shapes give it (`lib/cardArt/looks`, `CARD_CORNER`). Its
        outer line is 13 units in from the edge with a corner of 18, on a card 1,200 wide: it runs
        parallel to an outer corner of 31 units, 2.6%. Its corner pieces (a corner of 8 at the same
        13) need 21 units, 1.75%. Between the two, everything in the frame keeps its room; above
        about 3% the corner crowds the pieces, and at 6.9% it cut into them.
      - **How.** In the game, `--card-r: 2.6% / 4.6222%` and `.card-corner`: two percentages of the
        box itself (its width, then its height; a card is 16:9), so it needs no container. Every
        box that clips a card takes it, never a pixel radius or a `rounded-*` class. The server's
        pictures and the video's shader read `CARD_CORNER`. The back's frame lines run parallel to
        the corner (the corner less each line's inset), in the game and on the back's picture;
        they had radii of their own, which stopped following the card under 364 px and over 636.
        `CARD_LOOK` is 8.
      - **Measured after,** in the running game on a computer and a phone: 2.6% in all eleven
        places (13.6 px on a 522 px card, 4.5 px on a 174 px one, 2.9 px on a 113 px one).
      - **The ink outline stays** 3 px (2 px on a thumbnail). The review page said it should
        scale too; it shouldn't: it is the game's own line weight, the same line as the placard
        under Today's card and the buttons'.
      - **Not cards, so not changed:** the placard, the ring round the Bag's "today's word" card
        and its caption, the video preview's box, the earnings picture's preview.
      - **`tests/card-corner.test.ts` holds it:** the number against the frame's shapes, the CSS
        value, each rule that takes it, the wrappers, the pictures, and the shader.
      - **Seen and not seen (part 4):** the game measured and looked at in headless Chromium at
        1280 and 390 px. No real phone. The pictures and the video were not drawn again here.
    - **Part 5, the video's back says what the card says.** "The downloaded video cards also
      don't include all the info that's on the card on the screen... is that intentional?" Partly.
      Then, of the back the review page proposed: "I like your proposed back."
      - **What was left out on purpose** (a stranger watches the video, so the back never says
        "you"): "Yours since" is now there as "Held since", the day the word reached its holder's
        profile. "Earned so far" stays out: an amount a player earned is only ever shown from a
        signed record (#38). "Staked" stays out: it changes by the day, and a posted video stays.
      - **What was missing for no reason is there:** about what it earns a day, what it costs to
        make, whether the jackpot drew it, its token, the stage's pips, and Legendary's corner
        scrollwork (and the gilding, part 3). `lib/backPicture` words them; a fact that couldn't be
        read is left out, never a dash: a picture can't be asked again.
      - **All of it is the chain's** (`lib/backPictureFacts`): the word's story, the game's prices,
        and the shared world. The world moved out of `/api/world` into `lib/worldSnapshot`, so the
        route and the picture share one minute-old scan. How many letters are UPPERCASE is the
        chain's count for the earning and cost lines, never the link's casing: a link can't make
        a lowercase word look like an earner. Every read has a short wait, and nothing holds the
        picture up.
      - **A kept world rather than none** (`worldSoon`; Bugbot on #255). The world is scanned at
        most once a minute, and a scan can take far longer than a picture can wait. A picture that
        waited for it lost, and was drawn without its facts, though a good world a few minutes
        old was in hand. So the picture takes a kept world up to a quarter of an hour old at once,
        and a new scan is started for whoever asks next. Older than that, or none: the scan, for
        four seconds, then the picture without those facts.
      - **Not changed:** the "Case" line still follows the link's casing, as the front does.
      - **Seen and not seen (part 5):** the back drawn by the real route with stand-in chain
        answers. Not seen against the test game's chain: check GLYPH's video after the merge.
    - **Part 6, the holder's picture, stamped on the back.** "How can we feature an owner's PFP on
      the back of the card (if they have a PFP)? ... maybe as a slightly rotated circular stamp
      somewhere? (UI and share video)". Then: "one ink, engraved ring beside the number, and yes
      they can turn it off."
      - **One ink, in an engraved ring.** The stamp is not part of a letter, so it is drawn like
        the card: the picture in the material's line colour (black stays black, white becomes the
        ink), in a rosette from the engraving kit, turned 8 degrees (`cards/stamp`,
        `cards/CardStamp`, `.cb-stamp`).
      - **Beside the number**, in the number's own line, so it follows the digits at every size.
        The right half of a full back is facts from top to bottom, and the card's turn button is
        in its top right corner, so the left half is the only free place. A card with no number
        yet takes the top left corner; a thumbnail sets it over the pressed seal.
      - **Always the player's own picture.** A back shows only for the player's own words, so the
        game draws the picture its profile shows (Farcaster's or X's). No picture, no stamp, and a
        picture that fails to load takes the whole stamp with it.
      - **Theirs to turn off:** "Show my picture on my cards", in the profile, shown only to a
        player with a picture. **Kept on the device, not on the server:** the stamp is only ever
        drawn by the player's own browser (their own backs, and a video they make themselves), so
        there is nothing for a server to obey, no table, and no migration to run. A player with two
        devices chooses on each.
      - **In the video,** the player's browser draws the stamp onto the back's picture before the
        card turns (`loop/makeLoop`, `stampedBack`), with the one ink worked out pixel by pixel,
        since a canvas has no blend a browser can be trusted to have. **No server fetches a
        picture.** The review page said the video would need a guarded server fetch; it doesn't:
        the picture is asked for openly from the player's browser, and a site that doesn't allow
        its pixels to be read gives no stamp in the video (the game's back still shows it).
      - **The video's stamp sits where the back's PICTURE says its number is** (Bugbot on #257).
        The picture reads the card's number itself (the chain, with a wait, kept for minutes; none
        where there is no chain), so the game and the picture can differ. The picture says in a
        header whether the number is on it (`x-card-numbered`), and the video reads that with the
        picture's bytes. A picture that doesn't say gets no stamp.
      - **The holder's picture can't hold a video up** (the same review). It is asked for beside the
        card's two faces, for at most four seconds, and stops when the sheet closes
        (`loop/loadImage`). Late, refused, or unreadable: the video is made without the stamp.
      - **Not built:** a "Held by" line on the video's back. The owner approved the back without it.
      - **Seen and not seen (part 6):** the stamp at every size on the review page, in the same
        styles. Not seen in the game with a real picture (the practice game has no linked account),
        and no video was made with one.
    - **Part 7, the letters live in the video.** "The eyes and blinking and subtle movement is
      *chef's kiss* BUT: this doesn't come across in the downloaded video, which I feel robs a
      little bit of the 'life' of the cards... can you fix that?" Then: "yes", and "i like 'a
      little deeper' for the videos".
      - **Why it was still.** The video turned two pictures, the front and the back, each drawn
        once by the server. A picture can't blink.
      - **Now the front is put together again for every frame** (`cards/loop/liveFront`): the
        server's picture of the card without its letters (`?face=1&letters=0`, the scene, the frame,
        the ribbon), and over it the letters, drawn by the game's own rig. The rig draws each
        letter once as one drawing (`flat`, held still); that drawing is cut into its layers by
        name (`data-layer`: floor, rings, legs, body, top), each kept as a picture, the body once
        for each thing its eyes can do. A frame only places pictures. So the video's letters are the
        game's, not the server's copy of them: a gilded word wears its gilding, a rarity its
        material.
      - **The life is written, not random** (`cards/loop/score`). The game's runs off a timer and
        a random number; a video must be the same on every device and must lead from its last frame
        into its first. Every motion takes a time that divides the six seconds: a breath takes 3 s
        (the game's 3.6 s doesn't fit). A letter blinks and the next one catches it; the last
        letter glances along the word; the card turns; and as the front comes home the word blinks
        along its length, a letter at a time. Nothing is scored for the time the front faces away.
      - **The breath is deeper than the game's** (4.8 units for 3): the video is small and gets
        compressed, and at its size the game's breath is under two pixels.
      - **A video is always made.** If the living front can't be drawn (a piece doesn't load, a
        browser can't read one back), the still picture of the front is used, as before.
      - **A piece stands alone, so it brings what it points at** (`pieceOf`). A piece is a
        picture of its own: no page around it, none of the drawing's other layers. In the page a
        layer may point at a gradient another layer defines (the Holographic foil and a rarity's
        glow are defined in the body's layer, and the rings point at them), because an id is the
        page's. Alone, a paint that points at nothing draws nothing: a Holographic UPPERCASE
        letter would have had no rings in the video. So every piece carries the drawing's
        definitions, names its font outright, and has nothing in it that runs on a clock.
        `tests/living-video.test.tsx` holds this for six rarities, four stages, and both cases:
        every paint, clip, and filter a piece names is inside it; no value comes from the page;
        every class it carries only MOVES things in the game (a list in the test: a new class in
        the rig's drawing must be sorted there).
      - **The font is asked for first.** A picture of a drawing can't see the page's fonts, so
        Söhne is put inside each piece. Before any letter is drawn, a line of text is drawn with
        the font and without: they must differ. It is asked a few times (older Safari drew a
        piece before its font was ready); if the font never comes there is no living front, and
        the still picture is used. A letter in the wrong font is worse than a still one.
      - **The front's letters wear the stage the GAME shows; the back's picture reads the chain.**
        The living letters are the ones on the player's card, so they take the word's stage from
        the game, which reads it from the chain. The server reads the same chain for the back
        (and the address names the stage, so a kept answer is read again). So the two faces agree
        in the real game. Two cases where the back says LESS than the front, never something
        else: the practice game (the server knows no chain, so a practice video's back has no
        ascension line and a plain rack), and a chain read that fails (a fact that couldn't be
        read is left out). Nothing a link says is drawn, as before: the letters come from the
        player's own game, and the file is the player's own.
      - **Is the video's letter the game's letter?** Drawn side by side at the same place and
        size (one letter at rest; the game's rig held still in a page with the game's styles),
        in Chromium and WebKit: a Mythic Holographic UPPERCASE letter, Legendary Gilded 4, Rare
        Gilded 1, Uncommon Holographic lowercase, a plain Common, a plain Mythic. Under 1.4% of
        the drawn pixels differ, all at soft edges (the piece is drawn at twice the size and
        scaled down); at most 0.08% differ strongly.
      - **Measured in the real game** (practice mode, this Mac, headless, the dev server's
        pictures warm): Chrome 3.3 s living and 3.9 s still; Chrome slowed four times, 3.8 to
        5.1 s living and 4.1 s still; WebKit 4.9 to 5.4 s living and 4.3 s still. Files: the
        same size in Chrome (3.1 MB), 2.2 MB against 1.7 MB in WebKit (moving letters take more
        bits). A five-letter word's pieces are drawn in under 0.1 s.
      - **Seen and not seen (part 7):** real videos made in the practice game in Chrome and in
        WebKit (VIVID, Gilded 1): a letter mid-blink at 0.54 s, the last letter glancing at
        1.2 s, the word blinking along its length at 5.4 s, the gilding and pips on its letters,
        no error, and the still front never asked for. With the letterless picture refused, the
        still front was asked for and the video was made. Not made in real Safari or on a
        phone, and not for a Holographic word in the game itself (the practice game has none):
        that one was compared letter by letter, above.
    - **Part 8, what is around a letter in the game: the confetti, the glow, and the ascend
      sheet's rays.** The rule (starl3xx): "anything on the letter/body should be its existing
      colorful / flat design; anything NOT on the letter/body should be in the card style". The
      review page listed these three as the next to change and pictured none of them, so **their
      drawing is my reading**, kept faint as the owner asked of every effect round a card.
      - **Confetti** (`TileCharacter`, `Confetti`): small engraved stars, beads, curls, and rings
        in the cards' two inks (ink and gold). It was sixteen flat chips in five colours.
        **Each piece is a small drawing of its own**, and its fall and turn run on that drawing.
        The chips looped inside the top layer, which made WebKit redraw the whole layer on every
        frame. A whole-letter layer for each piece would keep sixteen letters' worth of store, so
        a piece's box is its own size (16 units), placed by percent, and its fall is in percent
        of its own box. In one drawing (the docs' pictures, which move) there are no layers: each
        piece is a group, with an unseen square that gives it the same box.
      - **The glow behind a Legendary or Mythic tile** (`TileFinish`, `FinishAura`; shape in
        `tileShapes`, `haloPath`): an engraved halo of fine rays in three lengths, all the way
        round the tile. It was a rounded box filled with a soft radial gradient. It stands 3 units
        off whatever the tile wears (a lowercase tile's outline, the pale ring, the gilding), and
        never reaches past 28 units from the tile's edge: in a word two tiles' edges are 56.4 units
        apart, so two neighbours' halos never cross. A tile in wide gilding has less room, so its
        rays are shorter in the same proportions. Its ink is between the material's light and its
        engraving shade, so it reads on paper and on a dark scene. Still; no moment.
        **It is under the legs of any letter that has legs, lowercase too** (Bugbot on #263): as
        a soft blur the glow faded out before it reached the legs; as line work, drawn with the
        body, its rays lay across their tops. The layer under the legs (named "rings", which the
        share video cuts by) holds an UPPERCASE letter's rings and a rare letter's halo.
        **The server's own letter draws the same halo** (`app/_og/tile`, from the same shape and in
        the same ink; Bugbot on #263: it kept the soft glow, so link pictures and the video's still
        front no longer matched the game). A tile on a rack has none there, as in the game (the
        server drew a glow on those before). `CARD_LOOK` 9.
      - **The ascend sheet's rays** (`lib/cardArt/glory`, `.asc-rays`): an engraved glory, the
        drawing behind a raised letter sized for a whole word: fine rays in three lengths between
        twelve wedges. It was a flat gold fan (a conic gradient). One still picture, built as a
        string like every scene, given to the styles as `--asc-glory` and turned as one element,
        as before. Its middle hides behind the word, so it has no ring of beads (a ring showed as
        two odd arcs of dots between letters). Holographic: the foil's colours seen through the
        same lines, deeper than the foil's pastels, which a fine line loses on paper.
      - **The light behind the landing page's big letter** is the same glory, still, its far ends
        faded. It was a soft gold glow. The landing page's cheering letters take the new confetti
        from the letter's own code. **Not changed, and the owner's to decide** (the review page
        set these apart as bigger pieces): the landing page's hero stage (a flat curtain,
        spotlight, and floor, where the engraved Stage scene exists), the Market's letter shelf,
        the icon groups beside letters in the intro and on the landing page, and the jackpot's
        five flat "?" tiles. **Left as they are:** the docs' pictures' paper panel and line arrows,
        which are the game's interface style (the ink outline and offset shadow of every card and
        button), not scenery round a letter.
      - **Measured** (headless, this Mac, busy with other work; five letters holding hands, no
        random life). A cheering word in WebKit: 47%, 44%, and 33% of a processor core before
        (three runs), 13% after (three runs: 13.1, 13.0, 13.2). In Chromium: 49% before, 38%
        after; slowed four times, 109% and 113% before, 105% and 118% after (that measure is
        always near a whole core there). A Legendary and a Mythic word at rest, for the halo: in
        WebKit 4.7% and 3.8% before, 3.4% and 3.8% after; in Chromium a Mythic word alternated
        four times each way averaged 30.3% before and 29.9% after (single runs of one case there
        ranged from 19% to 50% today, so nothing under ten points can be told from one run).
      - **Seen and not seen (part 8):** the halo on paper and on dark, alone and in words, at 64
        to 190 px; the confetti on one letter and on a word, in Chromium and WebKit, in the
        running landing page (thirteen cheering letters), and in a docs picture, where it falls
        inside the one file. The rays behind a still word as the sheet lays them out, gold and
        Holographic, and in the real sheet after a try that landed (the practice game, WebKit:
        the third try). The halo where it is smallest: in card thumbnails 170 and 315 px wide
        and in rows of 16, 30, and 54 px, where it is a faint fuzz or nothing, and no two cross.
        Not seen: anything on a phone.
    - **Part 9, what is around a card and a letter in the pictures.** The same rule, for the
      pictures the server draws and the video. The review page listed these and pictured none,
      so **their drawing is my reading**, kept faint.
      - **The rack on a card's back** (`lib/cardArt/rack`): line work in the material's own line
        colour, like the frame and the seal. Its top face is ruled closer toward the back, the
        way a surface that runs away is ruled; its front is kept dark, under closer ruling; one
        bright line marks the edge the tiles stand behind. It was two flat tones with a drop
        shadow. One set of shapes: the game stretches the rack to the row and keeps every line
        one weight (`vector-effect`); the server's picture asks for the shapes in its own pixels,
        since its renderer is not asked to keep a stretched line's weight.
        The tiles on the game's rack lost their soft drop shadow too: the rack's ruling is their
        ground, and the server's picture never had one.
      - **The table a card lies on** (`lib/cardArt/table`; link pictures, saved pictures, the
        Telegram welcome, the earnings picture): a ruled ground, fine rays from behind the card,
        and two woven bands, in one lighter ink on the dark. It was a soft pool of light (a
        radial gradient). The old pool of light is kept the engraver's way: there is more line
        near the card and less toward the corners.
      - **The shadow under the video's card** (`loop/loopRenderer`, the shadow's shader): ruled
        lines in the shape of the shadow, each as heavy as the shadow is dark there, as under
        every letter. It was a soft blot. It is narrower than the blot was: a ruled line shows
        to its very end, and the blot's faint ends ran under the game's name in the corner. No
        derivative is asked of the device, so every device draws the same lines. **It is
        faint** (starl3xx, 2026-11-27, of the first one: "the shadow on the card video is way
        too dark"): its ink went from 0.5 to 0.16 and its heaviest line from 0.7 of a row to
        0.45 (`SHADOW_INK`, `SHADOW_WEIGHT`; a test holds them at or under 0.2 and 0.5). The
        numbers are my reading of "way too dark", looked at on the frame he sent and mid-turn.
      - `CARD_LOOK` 10. The earnings picture's address carries it too.
      - **Seen and not seen (part 9):** the game's back with the new rack (an opened Legendary
        word, WebKit); the server's back drawn by the real route; the link picture and the tall
        saved picture from the running routes; the video's shadow at rest and lifted, in Chrome
        and WebKit, from the game's own maker; the earnings picture, drawn by its real route from a
        made-up snapshot signed with a throwaway key; a Bag thumbnail's rack at 170 and 315 px.
        Not seen: anything on a phone.

49. **Packs come by mail, built in parts** (starl3xx, 2026-11-26: "the letter upgrade roll
    animation is amazing, as is the ascension upgrade. what's missing now is anything at all
    related to ripping packs: it's just click and wait until it's revealed"). The proposal page
    "Ripping Packs" showed three playable options with the game's own letters. The owner chose
    "By mail": letters arrive in an envelope, and each step the chain takes is a mark on it. One
    entry: each part is added here as it ships.
    - **Decided on the page, in the owner's words.** "'By post' is the clear winner", built "with
      one loan from each of the others (dozing and the nervous letter)". "We should use 'Mail'
      instead of Post." The envelope says "@username (with the @) if they have one", else "For
      you", then "from the Lexigotchi Mint", and under the stamp "Contents: 1 letter" or 5
      letters. The postmark's number is "one series for all mail". "Yes the server can send."
      "Yes, the pack looks great with serif lettering." Sound: "I like the Paper and ink sounds
      for everything but the letters popping up and the rare sound", then "wooden tile and
      typewriter's bell", and "sound off by default". "No, letters should not arrive in the same
      way via the Market."
    - **Part 1, the server opens the pack.** A pack was the last purchase with a second wallet
      prompt (rolls lost theirs in #14, ascension in #44), and that prompt's data named the five
      letters before the game had shown them. Now the game posts `{ commitId, relay: true }` to
      `/api/mint/reveal`, and the relayer key sends `Letters.reveal` (`relayLettersReveal`). The
      contract allows it: `reveal` checks the signer's signature and mints to the commit's stored
      buyer, whoever calls.
      - **Why not one send, as the free daily letter does.** The daily's commit and reveal ride one
        transaction because its draw is fixed per identity and day. A paid pack's draw is fixed per
        commit, and a commit's number isn't known until it lands: a pre-signed reveal would show
        the letters before the price was paid, and a buyer could decline the packs they didn't
        like. So the daily keeps its bundle and is not relayed; a pack, a free pack, and a daily
        whose reveal didn't ride its commit are.
      - **The answer is the chain's, never the draw's.** "mined" and "already" name the letters
        from the reveal's own `Revealed` event (`relayOutcome`, tested on a real Sepolia pack
        reveal). The stored draw can't answer for an opened pack: it is served again only while it
        can still be minted, so after a letter caps out it would name five different letters.
        "pending" and "reverted" name no letters and carry no signature.
      - **Only an answer with no `relayed` field reaches the wallet** (`lib/onchain/packReveal`,
        pure, tested): once a reveal is broadcast, a second from the wallet would only revert.
        A lost answer is "ask the chain", as for ascension (`answerLost`). A broadcast reveal is
        waited for (`commits(id).revealed`), then the route is asked once more.
      - **A commit seen revealed is never open again** (`revealedPacks`, `openPacks`): "Rip
        another" commits seconds after a reveal, and a node a block behind would hand the old pack
        back as the new one and leave the new, paid commit unopened. Rolls keep the same set.
      - **Without `relay: true` the route answers exactly as before,** so a client bundle from
        before the deploy keeps working, and a missing or unfunded relayer falls back to the
        wallet's own reveal.
      - **Cost:** the relayer pays each pack's reveal. It mints five letters, so it costs a few
        times a roll's reveal.
      - **Proven and not proven (part 1):** `scripts/pack-relay-fork-check.ts` buys packs on a
        local fork of Base Sepolia and asks the real route to open them: the deployed Letters
        accepted the relayer's reveal, the buyer held exactly the letters the answer named, the
        send carried the builder code, a second ask sent nothing, the old no-relay path still
        minted, and an unfunded relayer handed back the signature. Not proven there: "already"
        naming letters (the public RPC behind the fork refuses the log range; the production RPC
        serves the same range for the daily letter's lookup). Not tried: a real wallet in a
        browser. The sheet is unchanged in this part: "Fresh pull" still shows the letters.
        After the merge, production answered `relayed: "already"` for the fixture's pack (commit
        177) with its five letters from the chain, and sent nothing.
    - **Part 2, the envelope** (`sheets/MailSheet.tsx`, sheet kind `mail`; rules in
      `mail/mailFlow.ts`, pure, tested; art in `lib/cardArt/mail.ts`). A paid pack and the free
      pack come by mail. The daily letter keeps the old "Fresh pull" sheet until its own part (my
      order, not the owner's: the daily's commit and reveal ride one send, so its envelope needs
      its own waiting rule, and a predicted number must never be printed).
      - **The tap is answered by the envelope, and each mark on it is a true step.** The sheet
        opens when the wallet does. The stamp goes on when the commit is sent ("Paid. It's in the
        mail."; a free pack is never "Paid"; since 2026-12-11 "Sent. It's in the mail.", because a
        tester's wallet said sent and nothing reached the chain: see `.claude/rules/mail.md`). The postmark and its number land when the commit is
        on chain. The strip can be torn only when the chain says the pack is revealed, also when
        the wallet sent the reveal itself. If the wallet send fails, the envelope leaves.
      - **The number is the commit id plus one** (`mailNumber`): the contract counts packs, free
        packs, and daily letters in one list from zero, which is the owner's "one series for all
        mail". It starts again on a redeploy. Practice has no chain, so its number is the player's
        own count (my reading).
      - **The order letters come out in is the chain's, except that the best comes last**
        (`revealOrder`): plain letters as minted, then a letter that finishes a word, then a rare
        one (the six rarest letters, as the rig and the old sheet mark them; the rarest of them
        last). Only a rare best letter gets the shake, the shy
        peek in the rig's nervous state (the loan from option C), and sparkles. "Finishes a word"
        is the game's one rule (`lib/wordNeed`): the word was exactly one letter short before.
      - **The loan from option B:** on a long wait the eyes at the window close one by one ("They
        nodded off. Any second now.") and open when the letters exist.
      - **The count** names what came out, the rarity from the Mint's own odds (`letterOdds`,
        never claimed without supply), and the word the letters newly finish, with its claim.
        "Newly" is `newlySpellableWith`, the bought-letters rule for several letters at once:
        measured from what the bag held before, and nothing is named until the bag shows every
        letter, nor while the world's owners load.
      - **The purchase outlives the sheet.** Closed mid-way, the envelope opens again when it
        lands (the reducer's `arrive`), or a toast says "Your mail is here." when another sheet is
        open. A pack that lands while a different envelope is in hand is kept and said in a toast.
      - **Where unopened mail lives** (my reading; nothing depends on it). The server now reveals
        at once, so the chain has no "unopened" state for a pack that arrived. An envelope that
        was never torn is a record in the browser (`lib/mailbox`: the chain, the Letters address,
        the wallet; the newest 1,000, a bound on storage that no player reaches: it was the newest
        12 until 2026-11-29, when a tester left 13 packs untorn and the card stopped counting at
        12 while the oldest envelope fell off), written when the pack can be torn and removed at
        the tear.
        Its letters are in the bag whatever the record says; another browser shows no envelope.
        The card on Today and Mint ("Your mail is waiting") counts these with the commits the
        server still has to open, and opens an envelope that only needs tearing first.
      - **The short version**: from the TENTH envelope torn in one sitting (`QUICK_AFTER`),
        plain letters come straight out, close together; the best one still gets its peek. A tap
        hurries any envelope. (It started at the fourth, my own reading of the proposal's "by the
        tenth pack". starl3xx, 2026-11-27: "how come the pack rip happens super quickly
        sometimes? in terms of the letters popping up". Measured in the practice game: about
        6.4 s for five letters on the first three envelopes of a sitting, about 1.2 s from the
        fourth. He chose the proposal's number: "yes, move it to the 10th pack". A sitting is a
        page load, and every piece of mail torn counts.)
      - **House rules kept.** A tile never changes size: the envelope's styles move and turn, and
        a test fails on a scale. The envelope is still pictures in the cards' engraving, each
        moved whole; the only loops are the pull tab's nudge and the blink (a swap in steps), each
        on a whole picture. All travel sits behind `prefers-reduced-motion: no-preference`; with
        reduced motion the letters are simply out. The drag writes straight to the element.
      - **Cost at rest, measured in the practice game** (a share of one core, my own browser's
        processes only): WebKit, the sealed envelope 3.6%, the count 7.7%, against 6.8% for Today
        with a word on stage. Headless Chromium (it draws in software): 11.5% and 36.6%, against
        41.9% for Today.
      - **The order and the tags come from what the chain minted, not from the bag's read**
        (`bagWithMail`): the game's read of the bag is often seconds behind a reveal, and the tear
        comes inside them, so "this k finishes FUNKY" is worked out from what the bag held plus the
        piece's letters. Only the count's claim waits for the bag itself (the claim checks it).
        For the same reason "Rip another" measures the next piece from a bag never smaller than
        what the last piece left in it (`hadWithOwed`, for 60 s or until the read shows it), or
        the next envelope would call the last one's letters new again. It errs high, and a high
        count names nothing as new.
      - **An envelope is never left mid-step** (`mailGuard`). If the flow throws before the commit
        is sent, the envelope leaves and a toast says nothing was spent. If it throws after, the
        envelope says the pack is paid for and safe, and the open commits are read again on a
        stagger so the card shows it (they were re-read only on focus). The RPC's own error goes to
        the console, never into a toast. No "Pack sent" toast: the stamp says it. A commit still on
        its way is not counted as waiting mail (the card's Open could only say "Still working on").
      - **Seen and not seen (part 2).** In the practice game, WebKit and Chromium, at 360, 424,
        768, and 1280 px: the tap, each mark, the tear by tap and by drag, closing mid-way, the
        waiting card, a claim at the count, reduced motion (nothing animates after the tear), and,
        with temporary local changes that were not committed, a long wait with the dozing, a pack
        with a q, the numbers 4,512 and 123,456 in the postmark, and a 30-letter handle (cut with
        an ellipsis, clear of the postmark). **With a real wallet path, on a local fork of Base
        Sepolia** (Anvil's public test keys, the game's server with no database; the browser's
        wallet sends through the game's own send path): a pack with one confirmation and the
        server's reveal (2 sends with the approval, 1 after), "Rip another" straight after a
        reveal, closing while "Paid" and seeing the sheet return by itself, closing untorn and
        opening from the card, a refused wallet prompt (the envelope leaves, "Cancelled"), and the
        page losing its chain reads right after the commit (the envelope said the pack waits, and
        the card then opened it through the server). It also showed the route answering "already"
        with a pack's letters on a fork, which part 1 could not. Not driven: the free pack (it
        needs a verified identity), a pack opened for a linked wallet, a wallet changed while a
        pack is on its way, a smart wallet's batched send, a real phone, and a mini-app host. The
        chain store's glue is still under no automated test; its rules are the tested pure parts.
    - **Part 3, the daily letter comes by mail** (the same sheet with one letter: a narrower
      window, "Contents: 1 letter", "Your letter"; it is free, so it is never "Paid"). The old
      "Fresh pull" sheet and its sheet kind are gone.
      - **It is not the pack's flow with a count of one.** The daily's commit and reveal ride ONE
        send, with the commit's id predicted by the server. After the wallet says "sent", both
        may have landed, or the commit alone (the second prompt refused, or another commit took
        the predicted id so the reveal named the wrong one), or nothing (a batch that goes all or
        nothing, reverted whole). The wallet can't tell them apart. So every mark follows the
        chain (`lib/onchain/dailySend`, `dailyPlan`, pure, tested):
        - **the number** is given only once the chain says that id is this wallet's one-letter
          commit. The predicted id is never printed: with a pack bought in between, the envelope
          got No. 193 where the prediction said 192;
        - **the tear** waits for the chain's "revealed", and the letter is the one the chain
          minted (the route's "already" answer), never the bundle's own copy;
        - **the server is asked to open the commit only when the wallet's reveal can no longer
          land:** it was refused, there was no bundle, it named another id, or 15 s passed. Two
          reveals for one commit means one reverts;
        - **the envelope leaves only when the chain says the daily was never used**
          (`dailyUsed`) AND the send itself is known to have failed (it mined and reverted, or
          the wallet says so: `traceSend`). Then the "claimed" note is taken back and Pull
          returns. The wallet accepting a send is not the chain including it: a send that is only
          slow is "unsure", the envelope says it is taking a while, and the note stays (Bugbot on
          #276);
        - **when the chain can't be read for a whole minute,** the envelope says the letter is
          safe and will be waiting, and that is kept: an unrevealed commit shows on the card by
          itself, and one the bundle already revealed is looked for again (10 s to 4 min later)
          and made mail to tear. After that its letter is simply in the bag, which is why the
          envelope's words say "in your bag, or waiting for you on Today".
      - **Which letter is the envelope's to say, as a display rule** (`lib/dailyNote`
        `dailySealed`, pure, tested). The letter goes on the stored note at the send, as it did
        before the mail. The tile beside "claimed" on Today and Mint is hidden only while a sealed
        one-letter envelope stands in this browser: in hand and on its way or waiting to be torn,
        kept as mail, or a one-letter commit the card still has to open. When the note names its
        envelope, only that one counts, so an older daily left unopened never keeps today's tile
        blank. No toast names the letter at the tap. The note may name its envelope, so its tear writes the letter the chain minted
        over the one the send was made with, and never stamps the note again (tearing an old
        envelope must not mark today as claimed).
      - **The rule I tried first, and why it is gone.** The note was written with NO letter, and
        the tile waited for the tear. Then a note with no letter had to find its envelope again
        after every reload, late open, or lost connection: first a link in memory, then a stored
        link, then a search of the chain, then retries, then a watch on unrevealed commits. Bugbot
        found a gap in each of five rounds, all in provider code that no test reaches. Hiding is a
        matter of what is on screen, so it is now worked out from what is on screen. An envelope
        lost to a reload costs the ceremony only, as it does for a pack; the tile and the letter
        are never lost with it.
      - **A daily's send that is still running after a wallet switch** writes nothing to the new
        wallet's note (it remembers the note it began under).
      - **Mail opened late says less** (`Mail.plain`, `hadFor`). When the card opens a commit
        that was already revealed, the bag read at that tap may count its letters already. Its
        letters then get no tags, none is called new, and no word is named: counted twice, a
        letter would be said to finish a word the player can't spell. The same holds for letters
        that went to a linked wallet.
      - **The card draws what waits:** one pair of eyes for a daily letter, five for a pack
        (`nextMail`).
      - **Seen and not seen (part 3).** Practice game: the one-letter envelope at 424 px, each
        step, the card, and the tile appearing only after the tear (with a temporary local switch
        for the Pull button, not committed: a plain browser has no linked identity). **Real-wallet
        path on a local fork**, with the daily route's answer made by the route's own signing
        code and the fork's test signer: both landing; the reveal prompt refused (the server
        opened it); a pack bought between the voucher and the send; no bundle; and the page
        losing its chain reads right after the send (the envelope said the letter waits, and ten
        seconds after the reads returned it could be torn). In every run the letter the envelope
        gave was the letter the chain minted. Also at 360 px (WebKit) and 768 px. And one run with
        everything together, after part 2's fixes were merged in: a pack left untorn, a second
        pack closed while "Paid" on a slow chain, the first opened from the card meanwhile (the
        card kept saying one piece waits until the second landed with "Your mail is here."), the
        daily letter pulled with two packs waiting, then both packs from the card, the older
        first: 11 letters on chain, five wallet sends, none of them a reveal. Not driven: the
        real `/api/mint/free-daily` (it needs a verified identity), an atomic batch that reverts
        whole (the test wallet sends two transactions, never a batch), a real phone, a mini-app
        host.
    - **Part 4, the mail's sounds** (`lib/sound.ts`, `mail/mailCues.ts`, `useSound.ts`,
      `SoundToggle.tsx`). The owner's picks: "Paper and ink" for the drop, the stamp, the
      postmark, the rustle, the tear, and the word; "A wooden tile" for a letter hopping out; "A
      typewriter's bell" for the rare one; and "sound off by default".
      - **Off until the player turns it on, and off means off.** The choice is kept per browser.
        With sound off no sound file is fetched and no AudioContext is made (tested, and checked
        in both engines).
      - **The files are in this repository, by the owner's word** (starl3xx, 2026-11-27: "you
        can incorporate the sounds"). They were held back first. ElevenLabs' sound-effects terms
        (read 2026-11-26; the account is on the paid Creator plan) allow commercial use built
        into a game, and forbid making the output available "as isolated audio files". A web
        game always serves its sound files, which is the ordinary case. But this repository is
        public, and eight mp3 files in it are files anyone can take. So the code shipped dark
        (#287) and he was given three ways: commit the eight files, said to be the simplest and
        public in the repository; serve them from a storage he would name
        (`NEXT_PUBLIC_SOUND_BASE`); or ask ElevenLabs in writing first. He answered with the
        words above and named no storage, and the game fetches the files from a public address
        on either route. **My reading: commit them.** That can't be undone (a public history
        keeps them), so it is written here as a reading. `SOUND_READY` is still worked out at
        build time (next.config.mjs): the files are in the build, or `NEXT_PUBLIC_SOUND_BASE`
        names where they are served from, and a build with neither shows no switch and runs
        nothing here. `tests/sound-files.test.ts` holds each file to the hash below and every
        cue to a file: `SOUND_READY` looks at one file only, and a missing one would be a cue
        that is silent with nothing said.
      - **The files are the takes the owner heard:** the bytes the proposal page played, taken
        from its `source/sounds.json` (kept with the artifact, with the originals as
        generated). 86 KB in all. First 12 hex digits of each file's SHA-256: drop
        `81d6dda2b38f`, stamp `9dd088eb3d7b`, postmark `d88493fade0a`, rustle `904d9bf8a324`,
        tear `01925566caec`, word `9b04df2872e3`, hop `88e143a9d884`, rare `5f0d76e1fc1a`.
      - **A cue comes from a step, never from what the envelope shows when it appears**
        (`cuesForStep`, pure, tested). The sheet's stage is made again for every piece; a stored
        envelope appears at "ready" and one that came back by itself appears mid-way. Read from
        the first look, each would press its stamp and postmark a second time. A piece being sent
        now drops in; a piece that appears further along is silent.
      - **One cue a step for letters.** A tap that hurries five letters out, or reduced motion
        showing them together, is one sound, not five at once.
      - **My readings, his to change:** a hop's pitch climbs 7% with each letter out (as on the
        proposal page); the bell rings ONCE, for the rare best letter that got the shake and the
        shy peek (the page rang for every rare letter, and the sheet marks only the best); and
        there is a second, small switch under the envelope, beside the one in More, because that
        is where the sounds are.
      - **The Sound card is in the profile too** (added with the files). The desktop rail has no
        More, and the small switch is there only while an envelope is open, so a player on a
        computer had nowhere to turn sound off. The browser reminders are in the profile for the
        same reason.
      - **A browser plays only after a tap,** and the cues fire later, from timers and the chain.
        So while sound is on, every tap and key press wakes the context (`useSoundGestures`). It
        is suspended 1.5 s after the last cue ends, except while an envelope is on screen
        (`holdSound`): its stamp and postmark land when the chain says so, seconds or a minute
        after the tap, and a browser (an iPhone's above all) may refuse to wake a rested context
        without a tap. It rests when the envelope goes. A context that is not running is woken
        whatever its state is called: WebKit's is "interrupted" after the app was in the
        background (Bugbot on #287), and coming back to the page tries to wake it too.
      - **A cue that is waiting its turn asks whether the envelope is still there** when its
        moment comes. It was first cancelled when the component went, and React's development
        double mount "goes" and comes back at once: the stamp, a beat after the drop, never
        sounded there (found in a real browser, held by a test).
      - **Checked without ears** (I cannot hear them): a recorder in the page noted every buffer
        started, named by the file it was decoded from. In Chromium and WebKit: with sound off, a
        whole pack made no context and fetched nothing; turned on in More, one context and eight
        files, then drop, stamp, postmark, tear, five hops at 1, 1.07, 1.14, 1.21, 1.28, and the
        word, each once and in order, with the context running, awake while the envelope was on
        screen and resting once it had gone; and after a reload
        with sound saved on, nothing until the first tap, then the same cues.
      - **Cost with the sound awake:** the sealed envelope with sound on (the context running)
        against off, two sittings: WebKit 3.7% against 3.7% and 4.7% against 14.0% of a core;
        Chromium 5.8% against 6.4% and 9.9% against 6.5%. Run to run varies by more than any
        difference between the two (this machine is shared): nothing measurable.
      - **The bell,** with a temporary local pack (not committed), in both engines: a pack with a
        q played four hops and then the bell, once, at the moment the q stood out of the envelope
        (all five out, none peeking), not at the shake or the peek; a pack with a z and a q rang
        once too, and the z hopped.
      - **The dark state, which is what shipped first (#287),** in both engines: with no sound
        files present, More shows no Sound card, the envelope shows no switch, and a whole pack
        asked for no sound file and made no AudioContext, even with "on" remembered from another
        build.
      - **A file that failed to load is asked for again,** 30 s later at the soonest: one bad
        moment on the network at the first tap does not silence a cue for the page's life, and a
        wrong address does not make every tap fetch all eight again.
      - **Not done:** nobody has listened to it in the game; a real phone and a mini-app host
        (their sound rules are the strictest).

50. **Four bigger pieces, built in parts** (starl3xx, 2026-11-26, on the review page "Four Bigger
    Pieces"). The card-and-letter review (#48) set four places apart: the landing page's hero
    stage, the Market's letter shelf, the icons beside letters, and the jackpot's five "?" tiles.
    The page drew each as it is beside card-style proposals. One entry: each part is added here as
    it ships.
    - **His answers, as he gave them:**
      - "Yes to 1A, but note that there's currently an issue where the card part draws two
        borders, one for the card and one underneath it (I think)". 1A: the hero is the word's
        own card.
      - "yes to 2C". The shelf has no plank: one fine double rule. (I had picked the ruled plank.)
      - "yes to 3A, although I don't like the static cookie/circle thing in this (or They get
        hungry)". The letters act the steps out, with no icons, and without the letter's eating
        look in those two pictures.
      - "I like 4B - it reinforces that a card has to be held, not individual letters". The
        jackpot's secret word is one card, face down. (I had picked five tiles. **His reason is the
        rule to keep: what a player holds is a card, so a word is shown as a card.**)
    - **Part 1, a card and its shadow are one object** (the "two borders"). Built twice: the
      first time I fixed another line than the one he meant.
      - **What he meant.** Today's card leans toward the pointer (up to 3.5 degrees,
        `cards/useCardLight`). The edge under the pointer pulls in: by 3.5 px on a 504 px card,
        and by 7 px on the widest Today shows (735 px). The shadow stays flat on the page. It was
        the card's own `box-shadow`, and a browser never draws a shadow under the box that casts
        it, so it was hollow under the card: the page showed between the card's ink edge and the
        shadow. Two outlines, "one for the card and one underneath it".
      - **What I fixed first (#272), and why it missed.** I looked at the card at rest, found a
        hairline of the page between the border and the shadow at the rounded corners, and moved
        the shadow's cut 1.5 px under the border. That hairline was real and is gone, but it was
        not what he saw. He said so with a screenshot, the pointer on the card's corner ("still
        doing it BTW"). **The lesson: put the pointer where his was before deciding what a
        picture shows.** That first fix also put the shadow half a pixel off the card in
        Chromium (a 1.5 px inset makes half-pixel edges, and they snap another way than the
        card's).
      - **Now** (`.card-stand`, globals.css): the shadow is a solid shape of its own under the
        card, the card's size and corner, moved 4 px right and 5 px down, filled with ink.
        Whatever a leaning edge uncovers is the shadow in its own outline. There is no hollow, so
        there is no hairline at rest either.
      - **While the card turns over** the shadow is hollow, as it always was mid-turn
        (`.card-stand.is-flipping`: a `box-shadow` cut away 2 px inside the edge, whole pixels).
        The faces are edge-on for a moment and the page shows where the card was: a solid shape
        would stand there as a dark slab. Its outline is the solid shape's, so nothing moves as
        the turn begins and ends. A card that is turning does not lean.
      - **Tried and dropped:** ink under the right and bottom edges only (a border on two sides,
        then a cut shape). It hid the gap, but on a wide card the ends of the bands showed as
        small square steps beside the leaning corner. The whole shape shows only its own smooth
        outline.
      - **One thing it adds.** On a card wider than about 545 px (Today between 835 and 1,023 px
        of window, where the card is up to 735 px), a lean toward the left pulls the left edge
        in by more than the shadow's 4 px, and up to 3 px of the shadow shows along that edge:
        the border looks a little heavier there. It is the shadow, and it touches the edge (no
        second outline). On the 504 px card of a wide window it never shows.
      - **Where:** Today's card and its blank, the celebrate sheet's card, and the share page's
        card. The last three have the border and the clip on one box and the shadow on a box of
        its own around it, because a box that clips would cut the shadow off.
      - **Not changed, and open:** every card-like box and button in the interface (`.cel`) has
        a border and a `box-shadow` of the same ink, so the corner hairline is there. None of
        them leans. `.press` moves that shadow, so changing it is its own piece of work.
      - **Measured** (the practice game, pixel ratio 2, the pointer resting on each corner and
        edge of Today's card; scan lines across the card's edge, beside the pointer, on which the
        page shows between the card and the shadow): as #272 left it, up to 118 lines with up to
        5.5 px of the page, at card widths 352, 504, 712, and 735 px, in headless Chromium and in
        Chrome drawing with the graphics card; now none at any width, in either. At rest the
        solid shadow and the turn's hollow one differ only by the softening of a few corner
        pixels.
      - **Seen and not seen (part 1):** enlarged pictures of all four corners, leaning, before
        and after, at 504 and 712 px; the card held edge-on and mid-turn; the three still cards'
        corners at pixel ratios 1, 1.5, and 2 in Chromium and WebKit (no line inside the border,
        which a solid shadow would show through any gap). **Not seen: the lean in WebKit.** The
        headless WebKit here draws a leaning card almost flat in its pictures (the browser
        reports the same lean as Chromium), so it shows no gap before or after. Not seen: real
        Safari, a real phone (a touch has no pointer to lean to), the celebrate sheet in the
        running game.
    - **Part 2, the landing page's hero is the word's own card** (1A; `LandingPage.tsx`,
      `Stage()`). JAZZY's card as its holder would see it: the engraved Stage scene, the Mythic
      frame, and the ribbon that says one of one, with two letters already UPPERCASE. It was a flat
      stage built in the page: a valance of half circles, a soft spotlight, and a tan floor.
      - **One render at every width.** The old stage drew the word three times, at 58, 78, and
        96 px a letter, and showed one by screen width. A card sizes its letters to itself.
      - **The label is under the card,** as the placard is under Today's: nothing is drawn over a
        card's art but its letters. Its words are unchanged.
      - **The shape.** A card is 16 to 9, so the hero is shorter: at 1,280 px it is 484 by 323
        with its label, where the box was 484 by 406; at 1,024 px, 424 by 289; on a phone
        (390 px), 350 by 244.
      - **It stands on `.card-stand`** (part 1), with a shadow of 8 px each way, as on the
        review page and as this page's other boxes have. The game's cards have 4 and 5.
      - **Measured** (headless, this Mac, three alternating runs of 15 s, the old stage against
        the card, both moving): WebKit 19.9%, 33.5%, 28.1% of a processor core against 15.1%,
        27.2%, 29.9%; Chromium 35.9%, 37.3%, 39.9% against 38.5%, 35.7%, 49.9%. No difference I can
        tell from the noise.
      - **Seen and not seen (part 2):** the running landing page at 390, 768, 1,024, and
        1,280 px in WebKit and Chromium: no error, no sideways scrolling, the card beside the
        headline from 1,024 px and under it below. Not seen: a real phone.
    - **Part 3, the Market's letters stand on a fine double rule** (2C; globals.css `.mk-rule`,
      `LettersBoard.tsx`). The shelf was a flat tan plank between two heavy ink lines. It is an
      ink line 1.5 px thick with a fainter line under it, 5 px in all, as a card's frame is
      ruled. The tags are as they were, and each tag's string still reaches the rule. The shelf
      is 6 px shorter a row.
      - **One line a row, not one piece a slot.** The plank was a piece under each letter, each
        a pixel wider than its slot so that no gap showed between neighbors. With thin lines that
        pixel showed: at pixel ratios 1.25 and 1.5 the softened edge of the line was drawn twice
        there, a darker tick at every join (about 53 of 255 darker). Pieces exactly a slot wide
        left gaps at those ratios in WebKit (the page showing through the line). So the first
        slot of each row draws the whole row's line (7 slots wide on a phone, 13 from md), and
        every other slot keeps its place and draws nothing. The line lets taps through
        (`pointer-events: none`): a tap on it goes to the letter above it.
      - **The column counts are written twice**, in the grid (`LettersBoard`) and in the rule's
        width (globals.css). `tests/market-shelf.test.ts` holds them equal.
      - **Solid colours.** The lower line is the page's paper with 45% ink, mixed (`#928b7c`),
        never a see-through ink: the page's dots would show through it.
      - **Measured** (the practice game; 1,280 px at pixel ratios 1, 1.5, and 2; 768 px at 1.25;
        390 px at 2 and 3; Chromium and WebKit): at every join between two slots the line is the
        same as beside it, to 1 of 255. A tap on the line under the 5th, 10th, and 17th letter
        opens that letter, on a phone and on a wide screen, in both.
      - **Seen and not seen (part 3):** the whole shelf before and after at 1,280 px and 390 px;
        the joins enlarged at all six settings. `screen-market.jpg` in the player docs is taken
        again. Not seen: a real phone.
    - **Part 4, the jackpot's secret word is a card** (4B; `cards/FaceDownCard.tsx`,
      `screens/JackpotScreen.tsx`). It was five dark tiles with a "?" on each, and after the
      reveal the word as loose letters. Now:
      - **Before the reveal, one card, face down:** a back's stock and frame with the game's
        seal in the middle, and no number, facts, or letters. 240 px wide at most.
      - **After, the card face up.** A player who held the word, staked and fed, sees THEIR card:
        their scene, their cases, their gilding, the letters cheering. Anyone else sees the word
        in the plain scene, in lowercase, in its rarity's frame.
      - **The face-down card is given no word and no rarity,** so it can show neither. Its
        material is always the plain one (Common's). A back in the word's own material would
        tell every player the word's rarity before the reveal. **Open for the owner:** Common's
        material is the stand-in he saw on the review page; which plain material a face-down
        card wears is his to decide.
      - **No turn.** The face-up card arrives with the game's drop (it moves, it never changes
        size). A real turn from back to front is its own piece of work: the back and the front
        would be one card, and the front must not be in the page before the reveal.
      - **Where it shows.** In the game onchain the page never reveals the word by itself, so
        players see the face-down card all day. The reveal, the win, and the loss are the
        practice game's.
      - **The room it takes:** the jackpot's box is 347 px tall with the card, where it was about
        260 px with the tiles. Beside the bounty from `lg` each column keeps its own height.
      - **Seen and not seen (part 4):** the practice game at 390 px, 1,024 px, and 1,280 px in
        Chromium and WebKit: face down, after a win (the first day's word is one the player
        holds), and after a loss (the next day). No error, no sideways scrolling.
        `screen-bounty.jpg` in the player docs is taken again. Not seen: a real phone; the page
        onchain (it shows only the face-down state, the same component).
    - **Part 5, letters act the steps out, with no icons between them** (3A, in part;
      `Onboarding.tsx`, `LandingPage.tsx`). Built:
      - **"Raise them"** (the intro and the landing page): a lowercase r, the r mid-roll (the
        rig's rolling look: it can't look), and the R it becomes. It was r, a dice icon, R.
      - **"They get hungry."** (the landing page): a hungry y and the y fed. It was a hungry y,
        a cookie icon, and a fed y. The review page drew a third letter between them, at its
        snack; he does not like that look held small ("the static cookie/circle thing"), so no
        letter is shown at its snack in these pictures. The rig's snack is not changed.
      - **Held: "Keep them fed"** (the intro and the landing page) still has its trophy, cookie,
        and confetti icons. The review page's picture for it was the word at its snacks, which
        he turned down, and he has seen no other. **Open for the owner:** candidates for it go
        on the design audit's pages (he also said, the same evening, that he hates the trophy).
      - **What it costs.** The letter mid-roll is the dear one. The "Raise them" picture alone,
        at the landing page's size, three alternating runs of 15 s, on this Mac under heavy
        load from other work: WebKit 1.5%, 1.5%, 3.1% of a processor core with the icon, and
        14.5%, 31.5%, 13.7% with the three letters; Chromium 8.9%, 13.3%, 13.1%, and 15.6%,
        19.9%, 21.4%. About 12 points more in WebKit and 7 in Chromium, while the picture is on
        screen. If that is too much for the landing page, the middle letter can stand still
        there (`still`) at no cost; the intro shows one step at a time.
      - **Seen and not seen (part 5):** the landing page's two pictures at 390 px and 1,280 px,
        and the intro's second step at both, in WebKit and Chromium: no error, nothing outside
        its box, no sideways scrolling. Not seen: a real phone.

51. **Reserved word sets: words held back at launch and released later, built in parts** (starl3xx,
    2026-11-26; he asked for this entry as #24, which the messaging guide already holds). In the
    owner's words: "we set aside a portion of the total dictionary into packs of themed words".
    "on launch (or ASAP in testnet) we'd make sure something like 200 words (not sure on the total
    number) are reserved and grouped into themes. then we can release these new words into the
    ecosystem at later points (sort of an anti-whale mechanism, in a way)". "I'll refine the actual
    words (for these lists and overall) in the coming days... most important rn is the plumbing and
    the ability to release them in the game". "I like the gated idea on #8". They are called
    **sets**. This is plumbing: the words and themes are placeholders, so everything about a set is
    editable data until the set is released. One entry: each part is added here as it ships.
    - **How a word is held back.** `Words.claim` checks a Merkle proof against `dictionaryRoot`,
      and the owner can call `setDictionaryRoot`. A reserved word is one the current root leaves
      out. Releasing a set is publishing a root that includes its words. No contract change is
      needed for that; the first-day gate (part 3) is the contract change.
    - **Where the lists live.** In the database, never in this repository, which is public:
      `word_sets` (name, status draft → revealed → released, `reveal_at`, `release_at`,
      `gate_hours` 24, `per_player_limit` 1, order) and `set_words` (the word is the key, so a
      word is in one set at most; a headliner flag). A draft is fully editable (add, remove, move,
      rename, reorder, delete). A revealed set's name and words are locked; its dates and gate
      settings can still move. A released set is permanent. The admin imports and exports the
      unreleased sets as JSON; an import replaces every draft, all or nothing. The lists are never
      committed and never logged.
    - **A limit on secrecy, stated plainly.** The full dictionary is public (this repository, and
      the app's own bundle), and the game answers "not available yet" for a held-back word. So
      anyone who asks about every word can work out WHICH words are held back. That can be made
      slow (one word a request, a limit per address on the proof route) and never secret. What does
      stay private until a set is revealed: its name, which words it groups, its headliners, and
      its dates. `publicSets` (lib/sets/rules.ts) is the one place that decides what a player's
      browser is told, and it gives a draft as a locked slot with nothing in it.
    - **Proofs follow the chain, not the sets table** (my design; the spec said only "build the
      Merkle tree from" the claimable dictionary). A draft edit changes the sets at once and the
      chain only when the owner sends a transaction. If proofs came from the sets table, every
      edit would stop every claim (`dictionary_mismatch`) until that transaction landed. So each
      root the server builds is stored with the words it leaves out (`dictionary_roots`, written
      before the transaction is shown, never deleted, as `reward_leaves` is), and a proof comes
      from the tree behind the root the chain holds now. A word is offered only when BOTH agree:
      it is in the chain's tree, and it is in no unreleased set. The admin says "root out of date"
      while the two differ.
    - **Two builders, where the spec named one.** RESERVE moves the chain's root to what the sets
      hold back (it removes words, and may let some go); it flags any word a player already owns,
      which matters on Sepolia. RELEASE adds exactly one revealed set's words to the tree the
      chain holds and can never remove a word, whatever draft edits are waiting. A release is
      refused until every word of the set is held back on the chain: otherwise it would be a root
      that changes nothing, and the set would be marked released with no transaction behind it. A
      set is marked released from the chain, never by hand: a release was built for it
      (`word_sets.release_root`), and the chain's root now holds none of its words back.
      `npm run sets -- status | commitment | reserve | release <id> | confirm` runs the same code
      and sends nothing: it prints the calls.
    - **The gate goes first.** Where the network's Words has the gate, a release is two calls:
      `setGate` on the set's words, THEN `setDictionaryRoot`, as one Safe batch or as two `cast`
      commands joined so the second runs only if the first succeeded. There is no moment when a set
      word is claimable without its gate. Until the redeploy that carries the gate, a release is
      the root alone and the set opens to everyone at once (the builder says so).
    - **The commitment.** keccak256 of the canonical JSON of every unreleased set: each set's name,
      words, and headliners; sets by name, words A to Z, fixed keys, no whitespace. Shown in the
      admin and printed by `npm run sets -- commitment`. I left the dates, the gate settings, and
      the order out of it (my choice): they can move without the lists changing, and a promise
      that breaks when a release slips a day is no use. It changes with any edit to a name, a
      word, or a headliner, and at every release.
    - **Derived from the FULL dictionary, and tested never to move** (`tests/sets-derivations`):
      letter supply caps, mint odds, rarity tiers and ranks, token ids, and the jackpot's frozen
      answer pool. A reserved word needs its letters to exist, and comes back with the tier and
      the token id it always had.
    - **Counted over RELEASED words only:** the free-letter stop at 95% and its
      `dictionaryFull` answer, the admin's "dictionary claimed" and Supply tab, the keeper's deal
      alert (a letter that "finishes" a held-back word is no deal), the dictionary-share
      achievement, and the bot's `/word` ("It isn't available yet."). Spell, the Dictionary, and
      the Market's picks follow in part 2. **No change was needed** for the leaderboard's totals
      or the bounty's theme matching: both count words players own, and a held-back word can't be
      owned. (One Sepolia-only exception: a word claimed before it was reserved stays owned and
      still counts; the admin flags it.)
    - **The jackpot needs no special case.** The daily answers were committed before launch and
      may include a held-back word. `Jackpot.resolve` pays only a word that exists, is staked, and
      is fed; a word nobody can claim doesn't exist, so the pot rolls over as it does for any
      unowned word (`test_Jackpot_rollsOverOnAWordHeldBackFromTheRoot`). The keeper reveals the
      next link whatever the word is. The answer chain is not changed. One consequence to say in
      the player docs: a word is drawn once, ever (#20), so a set word drawn before its release
      has had its draw.
    - **Part 1 (this entry's first PR): the server and the admin.** Migration 0021, the rules, the
      proof route, the builders and the script, the admin's Sets tab (gated on the server like
      Players, never cached), and the tests. It merges dark: with no tables, or no sets, every
      answer is what it was (checked against a real database that stops at migration 0020). A
      database that is there and fails refuses (`try_again`) only when nothing was read before AND
      the chain holds words back; while the chain holds the full dictionary's root nothing is held
      back there, so a claim is served as it always was, and after a good read the last read keeps
      holding back what it held.
    - **After a re-vendor.** A stored root's words no longer give that root once the bundled
      dictionary grows, so the server checks that the tree it would serve IS the chain's root and
      answers `dictionary_mismatch` otherwise, as a re-vendor always did. RESERVE is the way out:
      it is built from the sets and the dictionary alone, so it also works from a root nobody here
      built. The new root after a re-vendor is the reserve root, never `derive:contracts`'s, which
      holds nothing back and would release every set at once (the runbook says so).
    - **Owner steps after part 1:** run migration 0021; paste the JSON into Sets; send the reserve
      root (`setDictionaryRoot`) from the owner wallet.
    - **Part 3: the first-day gate, built and NOT deployed** (the owner: "I like the gated idea on
      #8"; "tell me the plan and the date before doing it. Until then, items 1–7 ship without the
      gate").
      - **The contract.** `Words.gatedUntil[tokenId]`, set by the owner in a batch
        (`setGate(tokenIds, until)`, event `Gated`), at most `MAX_GATE` = 7 days ahead, never on a
        word somebody holds. While a word is gated, `claim` needs a voucher signed by `claimSigner`
        (owner-set, as Staking's signer is; set at deploy) over (this contract, the chain id, a
        gated-claim kind, the caller, the token id, a deadline). **One claim path, two forms:** the
        old `claim(word, mask, proof)` is unchanged for an ungated word (the same selector,
        `0x527c5082`, checked by raw call in the tests) and reverts `VoucherRequired` on a gated
        one; `claim(word, mask, proof, deadline, sig)` takes the voucher and ignores it once the
        gate has lifted, so a claim sent as the gate lifts doesn't fail for it. Both share
        `_checkClaim` and `_finishClaim`.
      - **A voucher has no nonce, on purpose.** It names the caller and the word, so reused it is
        the same wallet claiming the same word again after dissolving it. A nonce would cost a
        storage write on every gated claim to enforce what the server's count already holds.
      - **The server counts vouchers ISSUED, never words held** (the audit's one note, at 70 of a
        threshold of 80): a count of words held would let a player claim, move the word to another
        wallet, and ask again. `POST /api/sets/voucher` signs only for a verified profile (the free
        letters' own check), at most `per_player_limit` different words of a set per profile
        across its linked wallets (table `set_vouchers`, migration 0022; one profile's requests
        run one at a time), with a 10-minute deadline. The row is written before the voucher is
        signed. A slot comes back only when the chain's `Claimed` history shows the voucher
        expired unused; a used one is spent for good, whoever holds the word now. The same word
        again is always a renewal, never a second word.
      - **The caller must prove the wallet is theirs** (my addition; the spec didn't ask for it):
        the wallet's profile session, or a Farcaster sign-in that Farcaster ties to the profile.
        The free snack's voucher needs no proof because asking for a stranger's spends nothing.
        This one spends the profile's one slot on a word the caller names, so without proof a
        stranger could name your wallet and a word you don't want, again each time it expired, for
        the whole first day. A web player with no session gets "sign in to your profile" and the
        profile opens.
      - **A release leaves out words somebody already holds** from its gate (`setGate` would revert
        the whole batch), and no release is planned when ownership can't be read. Sepolia matters
        here: words claimed before they were reserved.
      - **The audit** (`solidity-auditor` on `Words.sol`, four scanners, 170 vectors; decisions #12
        stands, no external audit): no finding at or above the threshold. `contracts/AUDIT.md` has
        the pass, what was checked and dropped, and one older, unrelated detail two scanners saw
        (`dissolve` logs the caller's word string unchecked; nothing reads it; the owner's call
        whether to close it in the redeploy).
      - **In the game:** a claim of a gated word asks for the voucher first; each refusal has its
        own sentence with when the word opens to everyone (`components/game/setGate.ts`).
      - **Dark until the redeploy.** Whether a network's Words has the gate is written in the
        deployment registry (`"wordsGate"`), never guessed from a contract read: a failed read
        can't tell "no gate" from an RPC hiccup, and a hiccup read as "no gate" would plan a
        release without its gate. Sepolia's is false, so the voucher route answers `not_gated`,
        the proof route never says a word is gated, and a release is the root alone. Nothing a
        player sees changes. Likewise a gate that can't be read is never "no gate": no release
        plan is built, and a release isn't marked until its gate can be read.
      - **Two bugs the second review found before merge, both fixed with tests on a real
        database.** Asking again for the same word after its voucher expired unused failed for
        good (the rule said "new", the table's one-row-per-word key refused the insert): the freed
        row is now revived. And a renewal from a linked wallet made the row name only that wallet,
        so the first wallet's claim went unseen and the slot was freed: a row now remembers every
        wallet it was signed for, and settling asks the chain about all of them.
      - **Three more from the last automated review, fixed before merge.** Settling read the
        chain from the set's release, a span a public RPC refuses within hours, so an unused
        voucher would have held its slot all day: it now reads from about when the row was first
        made, in spans that halve when refused. The game decided whether to ask for a voucher by
        the device's clock, and the server by its own, while the contract goes by the chain's: the
        game now asks whenever the server says a word is gated, the server says so until two
        minutes past the gate's end, and the voucher route decides by the chain's time. And the
        proof route took "gated" from the sets table, which a database outage hides: it now asks
        the chain for that word's `gatedUntil`, and serves no proof when that can't be read.
      - **The redeploy** is the whole suite (Staking, Rolls, Prestige, and the Jackpot hold the
        Words address for good), it resets the testers' test build, and it carries the 3.0× caps.
        `docs/web3-runtime-plan.md` has the plan and the proposed time (Thursday 2026-12-03, after
        the 00:05 UTC keeper run pays the bounty week); it waits for the owner's word. The same
        section lists what the mainnet deploy must include, since Words can't change afterwards:
        the gate, the reserve root (`DICTIONARY_ROOT`), and the claim signer.
    - **Part 2: the game, the reminders, and the player docs.**
      - **The Dictionary's Sets section** (`components/game/SetsSection.tsx`, `useSets`,
        `GET /api/dictionary/sets`). A draft is a locked slot ("A new set is coming") and nothing
        else: the route gives the game only `publicSets`, so the app itself doesn't know a
        draft's name, words, dates, or size. A revealed set shows its name and words, still (they
        aren't buttons: nothing can be claimed yet), and counts down to its unlock. A released
        set's words open like any word; in its first day it says "First day: one word per player"
        and counts down to when it opens to everyone. Nothing shows until the sets are known.
      - **A released set's words carry the set's name on the card's back** ("Set" on the bottom
        line, in the list under an opened card on a phone, and on the server's back picture).
      - **Reminders** (`lib/notify/sets.ts`, `/api/cron/sets`, hourly at ten past): a set is
        revealed, it unlocks, and its first day ends. Each is said once (one mark per set and
        moment, claimed before anything is sent, given back if it reached nobody), only within
        six hours of the moment (old news is never announced), never about a draft, and to
        everyone who keeps the new kind "A new set of words" on (on by default: it is rare and
        timed, my call). `SET_REMINDERS=off` mutes them all. Its own hourly route and not a keeper
        job: the keeper is daily, and a job name outside `KEEPER_JOBS` never runs. The same route
        reveals what is due and marks releases, as a backstop for a quiet hour.
      - **SUPERSEDED by #97 (2026-12-01): no list of held words leaves the server; the game learns
        them one word at a time.** **The app is told which words are held back, as one unlabeled list** (the owner's choice,
        2026-11-26, between that, small batches per screen, and one word at a time: "One unlabeled
        list"). Spell, the Dictionary's list, and the Market's picks must leave held-back words
        out, so the app has to know them, and they can't be kept secret anyway. So
        `GET /api/dictionary/sets` carries `held`: every word the game holds back now, A to Z, the
        words of every unreleased set together, with nothing that says which set a word is in.
        This amends "the unreleased list never reaches a client response": what never reaches a
        client is a set's NAME, its GROUPING, its headliners, and its dates (`publicSets`); the
        test now holds that a draft's words appear in `held` and nowhere else in the answer.
      - **One rule hides them everywhere** (`lib/dictionaryList` `entryStatus`): a held word's
        status is `held`, asked after the owners (a word somebody held before it was put in a set
        is still theirs) and never `open`. So Spell's list and rack ("X isn't available yet"), the
        Dictionary's list, counts, and search, the word view, the Market's picks, and Today's next
        steps all leave it out through the status they already shared, and the Dictionary's count
        is the words on offer. While what is held isn't known, nothing is called held, and the
        claim's own answer ("not available yet") is the backstop.
      - **The player docs and the first tester note wait for the switch-on.** Part 2's code does
        nothing a player can see until a set exists (no Sets section, no reminder choice, the same
        lists). So the public copy rides its own small PR, merged only once the owner has run the
        migrations, pasted the sets, and sent the reserve root: a docs page for sets
        (`docs-site/sets.mdx`: reserving, revealing, unlocking, the first day, and what a held-back
        word means for Spell, letters, and the jackpot; no reserved word named), a line each in the
        cheat sheet, the FAQ, the words page, the jackpot page, and the reminders list, and the
        tester note "Some words are now held back in sets that unlock later…". The docs' first-day
        section says the limit starts on the test build with its next reset; the redeploy's PR
        removes that sentence and carries the second tester note.
      - **A fully unlocked set folds to its name** in the Sets section (my call): its words are in
        the list below like any others, and the Dictionary's top would otherwise fill with every
        set there has ever been.
      - **A set is revealed only once the chain holds its words back** (mine, 2026-11-27, found
        when a review read my own runbook steps for the Test collab: "reveal, then send the
        reserve root"). A reveal names a set's words to everyone, and until the chain's root
        leaves a word out anyone can claim it straight from the contract with a proof made from
        the public dictionary; the server refusing the proof stops only the game. Nothing checked
        the order. Now every reveal is checked against what the chain holds back (`lib/sets/server`
        `heldOnChain`), inside the one function that reveals a set and under the set's row lock
        (`lib/db/sets` `revealSet`; the scheduled reveal now goes through it too, a set at a
        time), so a word added to a draft while a reveal runs can't ride along:
        **Reveal now** is refused with "send the reserve root first, then reveal", a set past its
        `revealAt` stays a draft and is revealed by the first read after the root lands, and a
        chain that can't be read (or a root this server never built) is "can't tell", never "held
        back". The cost: a reveal can be late by as long as the root or the chain is. The order
        is always draft, reserve root, reveal, release.

52. **The card's serif is Source Serif 4, shipped: one face for every player and every picture**
    (starl3xx, 2026-11-27, on the design audit page: "I like Source Serif 4", then "let's go 3H
    for consistency"). The first thing built from the audit ("Lexigotchi Design Language").
    - **What it was.** The serif that letters what a card says about a word (its ribbon, its
      number, its ledger) was asked for by name and never shipped: Iowan Old Style on Apple
      devices, Palatino Linotype or Book Antiqua on Windows, Noto Serif or Georgia on Android, and
      a fourth face, TeX Gyre Pagella, on the server's pictures (a server has no fonts). A tester
      on Windows never saw what a Mac shows.
    - **Now.** Source Serif 4 (SIL Open Font License) is in `public/fonts`, first in
      `--font-card`, for everyone, Apple devices too. The old faces stay behind it for the
      moment before the file loads. The three picture routes (a word's card, its back, the
      earnings share) load the same face, named once in `app/_og/wordCard.tsx` (`CARD_SERIF`,
      `CARD_SERIF_FILE`). TeX Gyre Pagella and its license are removed.
    - **The files.** Two web files hold every weight (200 to 900) and every optical size (8 to
      60), roman and italic, Latin only: 122 KB and 130 KB, from Google Fonts. The browser draws
      small lettering with a sturdier, wider cut and large lettering with a finer one, by itself.
      The picture renderer can't read those, so it has one plain bold file (195 KB), at the
      face's middle optical size: the game's number is a little finer than the picture's.
    - **Why Source Serif 4 and not the nearest face.** He asked what on Google Fonts is near
      Iowan. I set six beside it and measured: Newsreader was nearest and was my pick. He chose
      Source Serif 4 from the specimen, and then chose one face for all over "Iowan where a device
      has it": on a Mac he would otherwise never see the face he chose.
    - **Emails keep a device serif.** A mail program loads no font. The stack names Source Serif 4
      first, for a device that happens to have it.
    - **`CARD_LOOK` is 11:** the lettering on every card picture changed.
    - **The rule is unchanged:** a word is never set in the serif. Where else the serif goes in
      the interface (figures, status values) is the audit's part 3, and not decided here.
    - **Seen and not seen:** the practice game at 1,440 px and 390 px in Chromium and WebKit: the
      ribbon and the back are in Source Serif 4, loaded from the game's own files (no request
      leaves for Google), nothing is clipped or outside the card, and the phone's shorter ribbon
      fits. The three pictures draw in it. Not seen: a real phone, Windows, the earnings share
      picture (it needs a link the server signs; it loads the same file through the same code).
53. **Collab sets: a reserved set made with a partner, with its own card look, built in parts**
    (starl3xx, 2026-11-26; he asked for this entry as #25, which is taken, and he calls reserved
    sets "#24": they are #51). In the owner's words: "wait what if we offered crossover sets as
    collaborations with other entities". "5 words only". "the card would be unique to that collab".
    "maybe all collabs would have the same front like stock but slightly different colors or stamps
    or something for the logo". "Collab only changes how the card looks... the word is the same...
    and it's legendary rarity". This is plumbing: no real partner, name, logo, or color ships in
    this repository (amended by #69: one labeled illustration, on the pitch page `/collab`).
    One entry: each part is added here as it ships.
    - **The parts.** (1) The data, the first day's rule, and the admin fields: this part. (2) The
      rarity override: a collab word is Legendary from its set's reveal, as a layer on top of the
      derived tier. (3) The card: one collab stock tinted with the set's two colors, the stamp, the
      partner back, on every surface, and the admin's live preview. (4) Token metadata with a
      "Collab" trait, the player docs, the test set on Base Sepolia, and the tester note.
    - **Part 1: a set's type.** A set is `standard` or `collab` (`word_sets.type`; migration
      `0023_collab_sets`). A collab has a partner's name and https link, two colors (`#rrggbb`),
      and a stamp. They are the set's identity: a draft's to edit, locked at the reveal with its
      name (`rules.ts` `IDENTITY_KEYS`), and nothing of them reaches a browser before the reveal
      (`publicSets` still gives a draft as a locked slot: not even that it is a collab).
    - **A collab is revealed only when it is whole:** exactly five words, its partner's name, its
      two colors, and its stamp (`revealProblems`). The reveal by hand refuses with what is missing;
      the scheduled reveal leaves such a draft a draft, however late, and the admin says why. The
      spec asked for the five-word check; the rest is mine, because a reveal locks the look, and a
      card with no stamp could never get one. The rule is written twice (TypeScript, and SQL for
      the one-statement scheduled reveal); `scripts/sets-db-check.ts` holds the two together.
    - **No collab set can be revealed until its card ships** (`rules.ts` `COLLAB_LIVE`, false
      until part 3; mine). A collab word is Legendary "from the moment its set is revealed" and
      sits on its own card, and a set revealed before parts 2 and 3 would be neither. A draft can
      be made and edited now; the reveal by hand and the scheduled reveal both pass it by, and the
      admin says why.
    - **The stamp** is a small raster picture (PNG or JPEG, 256 KB at most), kept in the
      database (`set_stamps`). Never an SVG: an SVG can carry script, and this picture is drawn
      into every card of the set. Not WebP for now: the server's pictures must be able to draw
      it, and a revealed set's stamp can never be replaced. What it is comes from its own first bytes, on the way in and on
      the way out. `GET /api/sets/{id}/stamp` serves it only for a revealed or released set; a
      draft's answers as a set that doesn't exist. A file import carries no stamp and no
      allowlist, so a draft that comes back under the same name keeps the ones it had.
    - **The first day's rule** (item 4). `word_sets.gate_rule` is `verified` (every verified
      player, the default), `allowlist` (wallets the operator pastes; `set_allowlist`), or `token`
      (a contract on Base and a minimum balance, read when the voucher is asked for). It adds to
      "verified", never replaces it: the voucher route checks it after verification and after the
      proof of wallet control. **The wallet that claims must be the one the rule lets in** (mine):
      if any wallet of the profile counted, one listed wallet could be linked into one verified
      profile after another and let each of them in. The claiming wallet is also the one the
      voucher's row is counted under, so a wallet that moves to another profile brings its word
      with it. A player whose other wallet qualifies is told to claim with that one. It fails
      closed: a list or a balance that can't be read is "try again", and a rule that is missing a
      part lets nobody in (`lib/sets/firstDay.ts`). The token is read on Base MAINNET whatever network the
      game runs on, as Coinbase's attestations are. The rule can change until the release, and no
      release is built for a rule that can't be checked (`gate_rule`): an allowlist with nobody on
      it, a token rule with no contract or minimum, or a contract whose `balanceOf` doesn't answer
      on Base (a mistyped address would be "try again" for every player all day, and the rule is
      final once released). A token's contract and a list's wallets never leave
      the server; the Dictionary says who the day is open to in the operator's own words
      (`gate_label`, e.g. "holders of …") or in plain ones, and only on a network whose Words has
      the gate: where it doesn't, a set opens to everyone at once, so nothing is said of a first
      day. One limit, stated plainly: a token can be moved to another verified player's wallet
      during the day, and that player is then let in too.
    - **A deploy never waits for a migration** (the owner runs them by hand). Before 0023 has run,
      the sets read from 0021's columns as standard sets, plain sets are still made and imported
      (a raw insert that names only 0021's columns: Drizzle's insert names every column of the
      table), and anything a collab adds is refused with `not_migrated`. Proven on real Postgres
      three ways: `scripts/sets-db-check.ts` with 0023 and without it, and the app itself on a
      database with no sets tables at all (production's state on the day this merged): the sets
      answer, a proof, the daily status, the admin's read, and the hourly job all answer as before.
    - **"Test collab" (item 7) is the owner's button**, not something this code creates by
      itself: it is a write to the production database. The Sets tab has it on a test network
      only, and the server refuses it on mainnet. It makes a DRAFT (two arbitrary colors, a plain
      stamp drawn in code, "Test partner"), with five words picked then and there from words no
      set holds and nobody owns: one Mythic word when one is free, the rest from below Legendary,
      so the test set shows both "Legendary from reveal" and "a higher rarity is kept". The words
      are never written in this repository.
    - **Part 2: Legendary from the reveal, as a layer** (`lib/rarity.ts`). `wordTier` is still
      the tier derived from the full dictionary, and supply, mint odds, token ids, and the
      simulator still use it. `tierWith(word, collab)` is the tier the game TREATS a word as: a
      word of a revealed or released collab set is Legendary, unless its own tier is higher. The
      collab words are always passed in (the server reads them from the sets, the game from the
      sets answer), so a draft's words are never in them, on either side. Tier counts come from
      the same rule (`tierCountsWith`): "one of N Legendary words" counts a raised word in
      Legendary and no longer in its own tier.
      - **Where it applies:** what a card, a tile, a badge, and a share picture show; the
        Dictionary's, Spell's, and the Market's tier filters and counts; "rarest first"
        everywhere (the one word-by-word order now has the game's tier on top, so only a collab
        word moves); the keeper's daily yield and the bounty; the "earns about" estimates; the
        tier a sale is recorded at; the deal alert; the Telegram alert and `/word`.
      - **The keeper opens no epoch on guessed rarities** (mine). An epoch is money and can't be
        reopened, so it is weighed only with a read that run made itself (`collabStrict`: never
        the copy the sets loader keeps from before a failure, which it calls "known"). The read
        is tried three times; if it still fails the yield or bounty job throws
        (`lib/keeper/tiers.ts`). What that costs: the keeper runs once a day and each job fails
        alone, so a refused day has no yield epoch unless the job is run again that day (the pool
        keeps the funds and the next days pay from a larger pool), and a refused bounty week is
        retried daily. It adds no new way to lose a day: an epoch's proofs are stored in the same
        database before it opens. Everything that only SHOWS a rarity falls back to the derived
        tiers instead (`lib/raritySoon.ts`), which is what every word had before.
      - **Mid-epoch.** A reveal raises a word's weight from the next epoch the keeper opens: an
        open epoch's tree is never rebuilt. A sale is recorded at the tier in force when it is
        indexed (within moments of the sale), and a recorded sale is never rewritten.
      - **The orders didn't move for any other word.** A tier is a band of the rarity ranking
        (tested over the whole dictionary), so "tier, then rank" with the derived tiers is the
        ranking itself: the Dictionary's and the Market's orders are what they were.
      - **Held to it by a test** (`tests/rarity-override.test.tsx`): the list of files that may
        still read the derived tier, with a reason each, and a check that the game's own calls
        of the functions with a default pass a tier.
      - Not changed by a collab: letter supply caps, mint odds, the word's rank number ("the
        37th rarest word"), the practice game (it has no sets; its bag and its screens both show
        the derived tiers), and two admin tables that say so: the supply table ("Words
        (derived)") and the simulator's page. The spec asks for tier counts "anywhere" to come
        from the one function; those two show what the full dictionary derives, on purpose.
    - **Part 3, first piece: the tiles and the card's front** (`lib/collabLook.ts`,
      `lib/rarityFinish.ts` `collabFinish`). A collab is a look, not a rarity, so it is chosen by
      the WORD, never by the tier (a collab word is Legendary, and so are other words).
      - **One lookup.** `collabLooksOf` gives word → look (the two colors, the stamp's address,
        the partner). It is the same object the rarity layer asks "is this a collab word?", on
        the server (`collabNow`) and in the game (`useSets().collab`), so the two can't disagree.
        The components that draw a word (its tiles, its small tiles, its card) ask for the look
        by the word themselves, through one context for the whole game: no screen passes it
        along, which is how "everywhere a word is drawn" is kept. A page outside the game hands
        the look in (the share page).
      - **The tile** is given the two colors where its rarity would go (`TileTier`): one
        diagonal tint over the tile's own face, in place of the rarity's material. No metal,
        foil, facets, halo, or motes: it is a stock, not a material; a light still passes over
        it. The border is the case's and the rings and rainbow are ascension's, untouched.
      - **Any two colors** (an operator types them), so nothing is drawn in them as given. The
        tile keeps its own ink (the letter's color belongs to its case), so the TINT is thinned
        until the letter reads on both cases, at both ends and the middle. The frame and ribbon
        are printed on paper, so the INK is the darker color, darkened until it reads, graphite
        if it never does. Tested over a sweep of the color cube and the hard pairs (both black,
        both pale, mid greys, pure hues), at WCAG 4.5. Seen at 48 px in Chromium and WebKit.
      - **The front** is the stock card in the two colors (the first behind the word, the second
        toward the edges; the card stays grey first), the frame and ribbon in the look's ink, and
        the corners still the rarity's mark. Another scene keeps its own art, as for any word.
      - **The stamp** has ONE place on every collab card: the window's upper left (a 92-unit box,
        62 in and 60 down, of 1200 × 675), clear of the corner piece, the word, the ribbon, and
        the turn-over button. This is the one thing drawn over a card's art besides its letters
        (CLAUDE.md said nothing is): the owner's spec asks for it. It is a layer of its own, never
        inside the art's SVG. A thumbnail has none. The server's pictures are handed its BYTES
        (`lib/sets/stampData.ts`) and never fetch this site's own stamp route, whose failed
        fetch the renderer would keep for the life of the server.
      - **A reveal changes a card without changing the word**, and a card picture is kept a week
        at the edge. So every card picture's address names the word's look (`c`, the set and its
        stamp's time), as it names its stage: the link picture, the face, the video's stage, and
        the token metadata's `image` (which is what makes the owner's `refreshMetadata` worth
        sending). An address that doesn't name the look the word has is kept five minutes, not a
        week. A draft's word gets no `c` and the same caching as any word: nothing about a
        header tells a draft apart. A copy made before a reveal can still be shown for up to a
        week at its old address (X and Farcaster keep theirs for good); only a new address
        mends that, which is what sharing the word again gives.
      - **The stamp stands on a plate** of the card's own paper, ruled in the frame's ink, like
        the frame's corner pieces (mine, after seeing it): a stamp is any picture, and without a
        plate a dark one was lost on Outer Space and a pale one on the stock card. On paper, a
        mark made for a light ground always reads; the admin says to upload that version.
      - **The plate is a seal now, and the mark is in its own colors** (starl3xx, 2026-11-28, of
        the first card he saw with a real company's mark on it: "the mark needs to be color, and
        look premium (and card-like) like a stamp or seal... it should maintain their brand's
        guidelines while fitting into our card design system"). Two things, kept apart
        (`lib/cardArt/collabSeal`). **The mark is the partner's picture as supplied:** only ever
        scaled, never tinted or blended, and nothing of the card is drawn over it (a brand's own
        guide says its symbol is "always used exactly as supplied"). **The seal around it is the
        card's drawing:** a scalloped rim in the frame's ink, a ring of beads cut into it, a
        disc of the card's paper, and one line in the set's second color. Flat inks, with no
        blend of the set's two colors in it. The rim has a cut edge of paper outside it, so a
        dark rim is not lost on a dark face (seen: a black rim on Outer Space). Its box is 132
        units, 52 in and 50 down: the same corner and the same clearances. The mark's box is
        still 70 units, on a disc it fits inside with room at its corners. One drawing for the
        game's CSS and the server's picture; the card pictures' version is 17. **Drawn first at
        every width a card shows it** (240, 340, 504, 735, and 1,200 px) with three marks: a
        full-color one, and the two one-color marks of the test sets, whose stamps can never be
        replaced. Not done, each for its reason: a shadow under the seal (the server's renderer
        has no drop shadow, and the two must match), and lettering in the rim (it would be under
        a pixel on a phone).
      - **A back's border is whole down each side** (starl3xx, 2026-11-28, of the first collab
        card he owned: "are these non-blue lines on the L and R side of the card intentional?
        imo it should be a solid border all the way around"). They were not intentional. The
        back's plate kept its own 16:9 shape inside the back's box, which is the card less its
        ink outline and so a little wider than 16:9: about 2 px stayed bare down each side
        (measured in a browser at four card widths), in the ground's color. On a rarity's back
        the ground and the border are one family; on a collab's they are the set's two colors.
        The plate is stretched to its box now (`svgDoc`'s `fill`), on every back.
      - **The seal shows on a thumbnail as wide as 240 px** (starl3xx, 2026-11-28, of his Bag on a
        computer: "the collab seal doesn't appear on cards at this size, but it should"). The
        Bag's grid marks its cards as thumbnails, and one rule hid the seal on every thumbnail,
        whatever its width: his cards were about 300 px. Only the width decides now, as it did
        for every other card: under 240 px there is none, since the mark would be 14 px. By the
        layout's measures a Bag card is under 240 px on a phone (a window under about 520 px) and
        in two narrow bands on a computer, where a step adds a column (768 to 785 px wide, and
        1,024 to 1,045 px); everywhere else it is 240 to 362 px. The bullets above that say "a
        thumbnail has none" are kept as they were written.
      - **The back** is the partner's colorway in place of the rarity's material: the two colors,
        each deepened until the back's cream type reads on it (`collabBack`), the frame, seal, and
        holder's stamp in the lighter color. It has none of a material's metal, glitter, facets,
        fire, or scrollwork, and no live shader. Under how many words share the rarity it says the
        partner and "1 of 5"; a phone-sized back leaves that line out, as it leaves the one above
        it, and the rows under an opened card carry it ("Collab"). Three renderers draw a back
        and must agree, so the colorway is painted the same way in two of them and the third is
        kept out: the game's CSS and the server's picture use one gradient of the same two
        grounds, and the server paints it INTO the picture (a rarity's back is drawn over a clear
        ground for the video's shader to fill), so the shader's material never shows under it.
      - **Seen moving** in Chromium and WebKit, where a moving tile's light is drawn as layers:
        the light passes over a collab tile, and at Holographic its rings, laurels, and rainbow
        are as on any word. `tests/living-video.test.tsx` now sweeps the collab look with every
        rarity, stage, and case, so the share video's letters stand alone in it too.
      - **The admin's live preview** (item 6) is the game's own card for the front, so it is the
        real drawing, and a plain drawing of the back in the same colors (the game's back needs a
        player's word). Both go through the functions the game uses, so a color that is hard to
        read shows there as it will in the game.
      - **`COLLAB_LIVE` is true** (flipped last, in a change of its own, once every surface drew
        the look): a collab set can be revealed. It stays a switch: false stops every collab
        reveal, by hand and on its date, and leaves drafts editable.
    - **Two things the spec assumed that weren't so.** There is no token metadata server in this
      repository yet (only the `WORDS_URI` setting), so the "Collab" trait and the tokenURI art
      mean building that route: part 4. And a metadata refresh "at release" needs an owner call in
      `Words`, which can't change after deploy; no token of a set exists at its release, so the
      call matters only if a card's look changes later.
    - **The owner's rulings, 2026-11-27.** The Base Sepolia redeploy for the gate: "Hold for now"
      (no date; the plan in web3-runtime-plan.md waits). Later the same day, with the claim fee by
      rarity (#60) added to it: "let's do it this coming tuesday" (Tuesday 2026-12-01). The free-letter ledger at that reset:
      "Clear them" (the owner deletes the `free_claims` rows of chain 84532 on the day). Extras for
      `Words` before it is redeployed: "Metadata refresh function" (an owner-only ERC-4906
      refresh for a list of words). The check on the word that `dissolve` logs was not chosen.
    - **Token metadata is served** (`GET /api/word/{tokenId}`, `lib/wordMetadata.ts`; part 4's
      first piece). There was none before, so this is the whole server, kept small: the word's
      name as its letters stand now, the card's front as its picture (the existing share
      picture, so one drawing serves both), and traits: Rarity (the tier the game treats it as),
      UPPERCASE letters, Ascension, Number, **Set** once its set is released (as the card's back
      says it), and **Collab** with the partner's name from its set's reveal. A draft set adds
      nothing, and a word nobody holds has no metadata (404, as `tokenURI` reverts for it). The
      chain's state decides the rest; when the chain can't be read the answer is 503, never a
      guess a marketplace would keep. The owner points Words at it with `setBaseURI` (a step in
      web3-runtime-plan.md); nothing calls it until he does.
    - **The metadata refresh is in `Words.sol`** (its own PR, ahead of part 4, because it is the
      one piece of the collab work that a contract must carry and Words can't change after
      deploy). `refreshMetadata(uint256[])` emits `MetadataUpdate` for each word named;
      `refreshAllMetadata()` emits `BatchMetadataUpdate(0, max)`, ERC-4906's "everything
      changed", which word ids need because they are hashes and never a run. The second is mine:
      he chose the list form, and a contract that says it speaks ERC-4906 should be able to say
      "all of them" (a new metadata server, a change to how every card is drawn). Both are
      owner-only and only emit events. Tests, and the audit's sixth pass (no finding at the
      threshold). Nothing is deployed: it rides the Base Sepolia redeploy, which is on hold.
    - **The share video's back has no rarity material under a collab's colorway.** The video is
      the back's third renderer: its shader draws a material and lays the server's picture over
      it by the picture's alpha. A collab's colorway is painted into that picture edge to edge,
      so the material can't show; the video is given the plain one for a collab word all the
      same, never Legendary's gold light, so the rule doesn't rest on a picture's corners.

54. **A card's words: front, face, back** (starl3xx, 2026-11-27: "let's standardize how we talk
    about cards... the *front* of the card is its front regardless of the scene/face... the *face*
    (not scene) is the background on the front of the card. the back is the back. standardize
    across all surfaces, docs, etc").
    - **The three words.** The FRONT is the side of a card with the word on it, whatever it
      wears. The FACE (a "card face" where a sentence needs the noun) is the picture on the
      front, behind the word: what a player picks, unlocks, or buys. The BACK is the other side,
      with the word's story.
    - **"Scene" had two meanings, and each got its own word.** Where it meant the side (the flip
      button's "Show the scene") it is "front". Where it meant the picture ("Pick a scene") it is
      "face". So the change was read line by line, never as a replace-all.
    - **Every surface a player reads:** the game (the button under an opened card is "Face"; the
      picker's title is "CRANE's card face"; the flip button says "Show the front"; the Market's
      "Card faces, cases, and costumes stay with the seller"), the Shop's wording, the player docs
      (the section is "Card faces", with the three words defined once, and an FAQ entry), and the
      messaging guide's word list. The mechanics reference follows.
    - **The guard.** `tests/copy-rules.test.ts` fails on "scene" in player-facing code and in the
      player docs. The operator console is excused: it names the stored kind.
    - **The code keeps "scene", and so does everything stored or posted** (my reading of "all
      surfaces, docs, etc": what a person reads, not what the code is called). A share link's
      `?scene=` is posted for good; kind `scene` is in `shop_items` and `word_picks`; `/api/scenes`
      and the browser's `lexigotchi:scene:` key hold players' picks. Renaming the code's own names
      (`SceneId`, `SceneFrame`, `useWordScene`) is a change to about a hundred files that other
      work is in the middle of, for no player's benefit. It can be done on its own if the owner
      wants it.
    - **Two older code names use "face" for something else:** `?face=1` and `showcaseFacePath`
      are the card's front alone, and `playerFaces` is a player's name and picture. They are
      listed in CLAUDE.md so nobody takes one for the other.
    - **My readings, not starl3xx's words:** the first face is named "Stock" in the picker and
      "the stock face" in a sentence (his phrase, from the listing: "it shows the stock face");
      the button under an opened card is "Face", not "Card face", because three buttons share a
      phone's width there; "face down", of the jackpot's secret card, stays as plain English for
      a card lying on its front.
    - **What a player buys in the Shop stays with the player** (the same day: "shop items staying
      with the player and not transferring on sale or dissolve or anything is something we should
      be clear about in the docs"). The docs say it in a section of its own, and again where a
      player reads about selling a word, buying one, and dissolving one. It was already how the
      game works (#41): a purchase is the profile's, a pick is kept by profile, and nothing from
      the Shop is a token that can move.

55. **The Shop is a screen of its own, with categories, and it can sell limited editions**
    (starl3xx, 2026-11-27: "the Shop should be its own tab instead of a popup, since we'll
    eventually add more things and categories (card faces and accessories for now)", and "I want to
    make sure that we can make limited edition Shop sales, too... like, say only 25 of the Outer
    Space face").
    - **A screen, not a sheet.** `screens/ShopScreen.tsx` is the `shop` view: in the rail's
      Collect group, with its title in the header, and under More on a phone. The sheet's body
      moved as it was, with the guards Bugbot asked for on #235: nothing is listed when the Shop
      couldn't say what its items are, and a face is sold only on a positive "you don't have it".
      There is no `shop` sheet any more; the three callers navigate.
    - **Anyone can look** (it is one of `PUBLIC_VIEWS`), as the sheet opened with no wallet. Buy
      then reads "Connect a wallet to buy" and leads to Today, where a wallet connects.
    - **Two categories, one switch:** Card faces and Accessories (`lib/shop/rules`, pure and
      tested). The stored kind `scene` is a card face; a case and a costume are accessories. The
      test network's placeholder is in neither: it is nothing a card wears, so it sits apart
      under "Try paying". An empty category says so plainly and promises nothing.
    - **Links land on a category:** the face picker's tile for a face on sale goes to Card
      faces (and, since the item's view below, opens that face there), and an opened word's Case
      button to Accessories.
    - **Limited editions already worked, and now they show.** The contract has always held a
      supply limit (`maxSupply`; `_buy` reverts `SoldOut`), and the face picker stops offering a
      sold-out face. What is new is the card's line: "Limited edition of 25. 24 left.", then
      "None left." beside "Sold out". Proven on a local fork of Base Sepolia: with the Outer
      Space item capped at what had sold, a purchase reverted `SoldOut(2)`; capped at 25, the
      supply check passed.
    - **What a limited edition does not promise** (so the words don't): the owner can raise a
      limit later (never below what has sold); the limit counts purchases, not players (the
      game sells a face once to a profile, but the contract would sell it to the same wallet
      twice); and `updateItem` resends the price and the dates with the limit.
    - **The live item was not capped by this change.** "Say only 25" was an example: capping
      Outer Space is an owner transaction, and it waited for his word. **He gave it the same
      day: "cap outer space at 5".** Sent as `updateItem(2, 5000000, 0, 0, 5)` (0x1382f701…0cc9),
      with the price and the dates read from the chain first and resent unchanged. One had
      sold (the owner's own), so the live Shop reads "Limited edition of 5. 4 left." When the
      last is sold it reads "Sold out", and the face picker stops offering it to anyone who
      doesn't have it.
    - **The player docs have a Shop page** (`docs-site/shop.mdx`): what is in it, limited
      editions, paying, and that what a player buys stays with the player.
    - **An item opens** (starl3xx, 2026-11-27, later the same day: "in the shop I should be able
      to click items and see more info about them, see them at higher size, etc").
      `sheets/ShopItemSheet.tsx`, sheet kind `shopItem` (the item's id, and optionally a word).
      One tap anywhere on an item's card opens it (the card's picture and words are one button,
      stretched over the card; Buy stays a button of its own above it). The view shows:
      - **the thing large**: a wide dialog on a computer (`Sheet`'s new `wide`: up to 720 px
        from md and 1,000 px from lg, where the picture and the facts stand side by side; the
        560 px default is unchanged), and "Look closer", the card at twice that width in a box
        that pans (a finger or a trackpad scrolls it; a mouse drags it). On a phone the dialog
        is no wider than the Shop's own card, so the closer look IS the phone's larger size.
        The change of size is a cut, never an animation (#48);
      - **a card face on the player's own word**: a row of their words under the picture, the
        first one showing (or the word the face picker was dressing), and "No word". It is a
        preview: it draws the face directly and saves nothing. No wallet or no words: the face
        alone, never a made-up word;
      - **what it is**: its kind, its price, the face's own line, the card's words, the limited
        edition line, when a sale ends or starts if the item has such a date
        (`lib/shop/offer` `saleWindow`: an item with no end says nothing, because the owner can
        set one later), "You have it", that it stays with the profile, where the money goes,
        and a link to the docs' Shop page;
      - **the same Buy as the card**; and, for a face the player has, **"Put it on WORD"**,
        the face picker's own save (`useWordScene`), offered only on a positive "you have it".
    - **One rule decides Buy for the card and the view** (`lib/shop/offer` `buyOffer`, pure,
      tested; drawn by `shop/ShopBuy`): have it, not known yet, not on sale, no wallet, then Buy
      (held back while paused or short). Two copies of that ladder would one day disagree, and
      the wrong one would sell a face to someone who has it. `useShopView` (game/useShop) is the
      one place both read the Shop from. **A purchase in flight is known to every Buy on the
      page** (`useShopBuy`, a shared mutation): the view is a sheet that can be closed
      mid-purchase, and the card behind it must not offer a second Buy. **"In flight" is the
      action gate's word** (`g.busy` with the purchase's label, `SHOP_BUY_LABEL`), never the
      purchase's own promise alone: a wallet that never answers leaves the promise pending for
      good, and after Hide on the status pill Buy must be live again. My first version counted
      the pending promise and would have left every Buy disabled until a reload (caught in
      review, before it shipped).
    - **A purchase runs at the tap or not at all** (`networkMode: "always"` on the shared
      purchase; caught in review, then seen). The purchase became a query-library mutation so
      that every Buy could know one was in flight, and by default such a mutation made OFFLINE
      is held and run when the network returns. Seen in a browser: a tap on Buy while offline
      showed nothing, and eight seconds after reconnecting the wallet was asked to sign, with
      no new tap. Now it runs at once, as the direct call did. Offline, its first read fails,
      and that is said ("Couldn’t reach the Shop. Check your connection and try again."): a
      purchase whose first read threw used to be silent, before this change too.
    - **A thing with no picture** (a costume with no art yet) opens in the usual dialog, one
      column: the wide dialog is for a picture.
    - **Only a button sits above the card's open button** (`lib/shop/offer` `offerIsButton`,
      Bugbot on #316). The card's foot is either a button (Buy, or the way to a wallet) or a line
      of words that says why there is no Buy. I had lifted the whole foot above the card's own
      button, so a tap on "Sold out" or "Not on sale yet" did nothing, on the very cards a
      player is most likely to tap for more. Now only a button is lifted. Checked with a mouse
      at each line's own place, in Chromium and WebKit, at 390 and 1,280 px.
    - **The view reads the Shop live, by id.** An item that has gone, or a Shop that couldn't
      say what its items are, says so; the view never falls back to a placeholder card, and the
      test network's placeholder opens nothing.
    - **My readings of "etc":** the preview on the player's words, the closer look, "Put it on
      WORD", the docs link, and that the face picker's tile now opens the item (on the word
      being dressed) instead of only the category. Not built: a case's or a costume's own
      larger view beyond its picture and words (none is listed).
    - **Seen and not seen (the item's view):** in Chromium and WebKit, on my own dev server
      against the live test Shop, with every write to the server blocked in the browser.
      At 390, 768, and 1,280 px: with no wallet (Connect a wallet to buy), and as a read-only
      pretend wallet at an address that has the face and 18 words (You have it, the words row,
      the closer look, and "Put it on NOVEL", which then read "NOVEL's card has this face":
      saved in that browser only). At 390 and 1,280 px, as a pretend wallet that has words and
      not the face: the face picker's tile landed on the Shop with the item open on the word
      being dressed, and Buy live; a mouse click on the card's edition line, its top padding,
      and its bottom padding each opened the view, and a click on Buy did not; and with a
      wallet that never answers the signature request, the card and the view both read
      "Buying…", and after Hide the card's Buy was live again. With a Shop answer MADE UP in
      the test browser (nothing listed anywhere): a sale with an end date ("On sale until
      November 30 at 3:31 PM."), a sold-out face, a case, and a costume not yet on sale.
      Not seen: a purchase that completes from the view, a finger on the closer look (a mouse
      and scripted scrolling only), a real phone.
    - **My readings, not starl3xx's words:** "tab" is a screen in the rail and under More (the
      phone's bottom bar has five places, all taken); the categories are one switch at the top
      of the screen; a costume, when one exists, is an accessory; the placeholder stays, under
      "Try paying", until the owner switches item 1 off. (He did, the same day: "you can switch off
      the test item". `setActive(1, false)`, 0x1b41049d…e3dd. It had sold 4. The live Shop now shows
      Outer Space alone, and no "Try paying" section.)
    - **Seen and not seen:** the screen with no wallet at 390, 768, and 1,280 px in Chromium,
      on a local chain build reading a local fork: both categories, the placeholder, a limited
      edition with some left, and one sold out. And with a read-only pretend wallet at the
      address that bought Outer Space (every write to the server blocked in the browser): the
      balance row, and "You have it" with no Buy. Not seen: a purchase made from the new screen,
      the two links from the picker and the Case button, a real phone.

56. **The lockup: the tile is the name's L, and its eyes are alive** (starl3xx, 2026-11-27: "we
    have the 2 square logos (the "plain" one and the seal) but we don't have a horizontal lockup
    with the LEXIGOTCHI wordmark... i feel like that's a major oversight"; then, of the candidates
    on the design audit page, "9E is amazing" and "let's not use the seal in the lockup").
    - **What it is.** Logo A's tile standing where the name's first letter would, then EXIGOTCHI:
      one word. A separate mark beside the full name read as two things. The name's letters are
      outlines of Söhne Fett, the face of the L inside the tile, so the lockup needs no font. One
      source draws it (`lockup()` in `src/lib/cardArt/logo.ts`, beside `logoA` and `logoB`); the
      measures are the approved drawing's (the capitals 100, the tile 172 and centred on them, 15
      between, the name set tight), and the built drawing matches it to within the rounding of a
      line's edge.
    - **No seal in a lockup.** B stays what it was: pressed into a card's back, and round marks.
    - **Alive where it is drawn live** (`src/components/brand/Lockup.tsx`): the eyes blink and
      glance, as a letter's do. A blink is the letters' own (the eye keeps its shape and its lashes
      come down: a swap of two drawings), not the squash the audit page showed: the mark is a
      letter, and it stands beside letters that blink this way. Both are MOMENTS set off by one
      timer, never a loop inside the drawing. A lockup nobody sees does nothing (a hidden tab, the
      copy this width hides), and reduced motion and a low-power device get a still one. Measured
      in WebKit on a still screen: about one point of a core (0.6 to 0.8% without it, 1.4 to 2.7%
      with it).
    - **Where.** The game's rail and its phone header, the intro, the pre-launch screen, and the
      landing page's header, alive; the landing page's footer, still (one living mark on a page that
      shows two). While the intro is up, the game's own lockup behind it is still.
      They set the name in plain type before, or (the landing page) a tile with no eyes beside
      live type in the heavier Extrafett; the name is Fett now, as the L in the mark is.
    - **The phone header's lockup gives way.** At its full 28 px it is 132 px wide, 41 more than
      the plain name was, and it pushed the profile button off a 390 px screen. It shrinks to no
      less than the old name's 91 px when the row is tight, so the header fits exactly as it did.
    - **The eyes never invert** (the same day, of a one-ink drawing set light on dark: "any time
      the colors are inverted like this, the colors of the eyes need to be inverted"). On any
      ground an eye is a light eyeball with a dark pupil. So one ink has two drawings, one for a
      light ground and one for a dark one, and what is clear in them is cut out, never painted in
      a ground's colour (as in the seal).
    - **The files** (`docs/brand`, by `npm run brand:art`): the lockup on a light ground, on a
      dark one, and in one ink for each, and the name alone; each as a drawing and as pictures 512
      and 128 px tall. `tests/lockup.test.tsx` holds the drawing, the eye rule, the moments, and
      the six places.
    - **Part 2, the same day: everywhere the name was still set in type** (starl3xx, of a share
      video whose corner still said LEXIGOTCHI in plain type: "the wordmark didn't make it onto
      the share cards... did you implement everywhere including email, share cards, OG
      images"). I had held these back for his word, and that was the wrong reading of "how many
      places can we incorporate 9E?".
      - **The share video's corner** is the lockup, alive on the video's written score
        (`loop/score.ts` `markEyes`): it keeps still while the word's letters act, and while
        the back is up it blinks, looks up at the card, and blinks. Open at 0 and at 6. The frame
        picks one of four still pictures (`lockup({ pose })`); if they fail to load the name is
        set in type as before, because a video is always made.
      - **A saved picture's corner** (a word's card and the earnings picture, `?saved=1`, and so
        the Telegram welcome card): the lockup on the dark table, drawn once for both
        (`app/_og/wordCard.tsx` `cornerMark`). `CARD_LOOK` is 12. **A link card still carries no
        name:** that rule (#23) is unchanged, and it is his to change.
      - **The game's own link picture** (`/embed-image`) is the lockup and the line under it.
        The lockup under the four letters that spelled LEXI showed the L tile twice, so the four
        letters went. My choice, and the picture's larger redesign (the audit's 8A) is still his
        to answer. Its address carries no version, so a host that kept the old picture keeps it.
      - **The emails' header** is a picture of the lockup. This ends #47's "no picture": the
        picture is a file the site serves (`public/brand/lockup-email.png`, made by
        `npm run brand:art`), with the card's paper IN it (a clear ground vanishes in a mail
        program that turns a page dark), its size given, and the name as its words, lettered as
        the old header was, for a mail program that shows no pictures. It is still: a mail
        program runs no drawing code. No real mail program has shown it yet.
      - **The docs' logo** is the lockup, light and dark (`docs-site/logo`, set in `docs.json`).
        Still files: a file is never alive.
    - **Part 3: the four pages a player lands on outside the game.** A word's share page and the
      earnings share page carry the lockup at their head, alive, linking home. On the share page
      it stands where a gold label in capitals said "A Lexigotchi showcase" (a decorative label
      in capitals, which the house rules already ruled out; the page's title keeps the word).
      The page after linking X and the unsubscribe page are written as strings and run no
      script, so theirs is still (`lockupTag`). Where it sits on all four is my choice.
      To let a page draw a living lockup without the letter rig, the two small motion hooks
      moved out of the rig into `components/game/motionPrefs.ts` (the rig still offers them).
    - **Still not built:** an animated picture in email and a moving logo in the docs: neither
      can be checked from here. The seal's own one-ink file is still the dark-ground drawing
      only.

57. **The dark stock face: Stock (dark), on a pewter plate, free for everyone** (starl3xx,
    2026-11-27: "a new dark version of the stock face... give me an artifact w/a proposal").
    - **How it was chosen.** The proposal showed three plates. Of plate A, graphite: "I like A
      for the dark stock, but it's way too dark" (it was close to black). A second round showed
      A in three lighter steps, and of the lightest: "i actually really like pewter". Then, asked:
      everyone gets it, and the fog is thinner on every dark face. Its name is his: "Maybe it
      should be Stock (light) and Stock (dark)". The two are named so in the picker, and a sentence
      a player reads uses the same names ("its new owner gets it on Stock (light)").
    - **What it is.** The light stock's own engraving (the sunburst, the woven medallion, the
      tiled floor) on a pewter plate in pale line. `stockPlan` in `lib/cardArt/scenes.ts` is the
      one drawing both faces share, so they can't drift apart. The rarity is an overtone and
      never the plate: a glow of its tint behind the word, and its tint on the medallion's beads
      and on the line where the wall meets the floor. Grey first, as he asked of the light stock.
    - **No picture that existed changed.** Every other face's drawing, in every rarity, and the
      frame, are the same to the last character (35 fingerprints taken before and after). So
      `CARD_LOOK` stays.
    - **Its id is `darkstock`, for good.** Share links (`?scene=darkstock`) and saved picks carry
      it. The name a player reads can change; the id can't.
    - **The word stands in light.** A letter's arms, legs, and shoes are dark ink. On the first,
      near-black plate they vanished and the tiles seemed to float. So the plate is lit where the
      word stands: on the wall behind it and on the floor under it. Pewter needs less of that
      than the darker plates did, and it has less shadow in its corners and a stronger line.
    - **Thinner fog on dark faces** (`.cf-dark .scene-fog`: 0.42 for a hungry word, 0.2 for a
      peckish one; 1 and 0.5 elsewhere). The fog is pale, so at full strength it turns a dark
      plate white. It applies to Outer Space too, which was checked first: a hungry word there
      went white the same way.
    - **What the owner did not see when he chose the fog, said to him after:** on the LIGHT
      stock a hungry word is hidden by the fog about as much as it was on pewter. The fog is
      meant to be thick (he asked for "much more foggy", 2026-11-24). What differs on a dark
      face is that the plate itself turns white. With the thinner fog, a hungry word on a dark
      face reads more easily than one on a light face. The grey tone, the sleeping letters, and
      the status marks still say hungry. The other way to keep the plate dark is a darker fog
      of full thickness; it was offered and not built.
    - **Seen and not seen.** The built face drawn by the real picture route in all five
      rarities: the same picture, byte for byte, as the proposal's pewter. In the practice game
      in Chromium at 1,280 px and 390 px: the picker's two stock tiles, the Bag, Today, and a
      hungry and a peckish word on the dark stock face and on Outer Space, with the fog as it
      was and thinned. Not seen: the card's moving light over pewter in WebKit, the share video
      with this face, a real phone.
    - **Bugbot on #303, a real bug:** the game keeps each face's picture, and the cache named
      only the light stock by rarity. Every dark stock card on a page took the colour of the
      first rarity drawn (in my own Bag pictures a Common word wore a Legendary word's gold,
      and I read it as the plate). `RARITY_FACES` now says which faces take the rarity; the
      cache reads it, and a test holds the list to the drawings and the cache to the list.
      The server's pictures were never wrong: they are drawn for each request.
    - **Set aside:** the rarity's own plate and black and gold, from the first round. Either
      could be a Shop face later. The proposal's drawings are on a local branch that is never
      pushed.

58. **The cards are matte** (starl3xx, 2026-11-27, opening a deep dive on the design audit's part
    2: "the cards have *reflections* but they shouldn't be super *shiny* -- the cards are matte
    finish in videos and all outputs and UI locations... and the effect(s) we use to achieve these
    should be, yes, “Neo-Victorian engraving illustration: ruled linework in ink, on paper.” with
    the additional notes that the "paper" is like a playing card, and playing card backs are
    another source of inspo, along with like US dollar bills, especially the engraving and filigree
    and stuff"). The review page is "Lexigotchi Matte Cards"; its parts are numbered 10 to 16.
    - **The rule, as four sentences.** A card is paper and ink: nothing on it is metal, glass, or
      a gem. Light is drawn in lines, and it is quiet: a band of fine ruled lines, or the card's
      own lines in a lighter ink; never a soft white wash, and never a line over a letter. No hot
      spot, no glitter. The same in the game, the video, and every picture.
    - **What it replaces.** #25 and #26 made each rarity's back a material (walnut, satin jade,
      sapphire foil, polished gold, cut amethyst) with a light that follows the pointer; #34 gave
      the front a soft white band and a round glare; #27 gave the video a glare. He approved
      those two days before. This rule is later, and it wins.
    - **What he chose, of the page's choices** (four messages the same day): the front's light is
      the ruled band, "but it's too strong rn... needs to be more subtle" (12D); "13A dark plate
      is definitely the way to go" (the back is an engraved plate in the rarity's ink, on a dark
      ground); "14A is good" (the video: no glare, a veil); "15A is good" (the stock's weave on
      the diagonal, no random grain).
    - **Part 1, the video (14A).** The light that crosses the turning card was white ADDED at
      0.55: the strongest light anywhere, and at 0.9 s it hid the word. It is a veil at 0.10
      (`loopRenderer` `VEIL`): it scales down what is left of the dark, so it lifts the inks a
      little and can never pass the paper. Where and when the light crosses is unchanged.
    - **Part 2, the backs (13A).** A back is an engraved PLATE (`lib/cardArt/plate`): printed
      solid in the rarity's dark ink, its engraving in the rarity's light ink. A rarity is told by
      its inks and by how much engraving its plate carries: Common has rules and a ruled ground;
      Uncommon adds a border of lace with a lathe medallion in each corner; Rare adds lathe work
      around the seal; Legendary adds a second ring and filigree in the border's corners, in a
      second ink; Mythic adds a third ring, and its ink changes from violet to magenta and back
      along the card (a banknote's "rainbow printing": printed, so it never moves). The drawings
      are the ones he approved, character for character.
      - **What went:** the five materials in the styles and in the shader, the live WebGL
        drawing of a back, the light under the pointer and under a tilted phone, the tilt
        prompt on iPhone, the back's own frame line, Legendary's corner scrolls, and Mythic's
        spectral frame line. A back is one still picture.
      - **What moved, to make room for the plate's border:** the seal is a fifth smaller and
        sits inside the lathe work; the lettering is set in from the edge; the line at the foot
        moved up. The styles, the server's picture, and the plate share these measures, and a
        test holds them equal.
      - **Everywhere:** the game (every size, and the Bag's thumbnail), the server's picture of
        a back (which is now the WHOLE back, plate and all, so the video draws nothing under
        it), the share video, and the jackpot's face-down card (Common's plate). `CARD_LOOK`
        is 13.
      - **A collab set's back** (#53) is Legendary's engraving printed in the set's two colors:
        the field in one and the border in the other, flat. It was a soft blend of the two. My
        translation of another session's design: the partner's two colors both stay.
      - **The holder's stamp moved with the lettering** (#48, part 6; Bugbot on #315, and my own
        review, found it left behind). With no number it stands in the top left of the plate's
        FIELD, never on the lace; on a thumbnail it stands inside the field too; in the video it
        stands right of the number by MEASUREMENT (`NUMBER_END`: the card's serif, #52, had
        already made the number wider than the stamp's old place allowed). On a back under
        340 px it is smaller and rides higher, clear of the ledger's first row; under 296 px (a
        320 px phone) nothing fits beside the number, and it is left off the opened back, where
        before it covered "Case". A test holds the styles, the video's arithmetic, and the
        plate's field together.
      - **A finding kept as a rule:** a line on a plate is never finer than about a pixel where
        it is shown. The first ruled ground (7 units apart) smeared into streaks in the video
        and read as brushed metal, the very thing the plate replaces.
      - **Mythic's blended ink was in the drawings he approved**, so it is built. Whether a
        printed spectrum is enough for the top rarity (13F) is still his to say.
    - **Part 2, amended the day it shipped: the emblem is standard.** The first plates turned
      lathe work round the seal for the rarer words: one ring for Rare, two for Legendary, three
      for Mythic. The owner, on seeing it live: "I don't like the Lexigotchi emblem on the back
      getting more rings for more rarity... I think that should look the same on all rarities,
      standard". So the plate draws nothing round the seal, and the seal stands alone on every
      back, as it always had before the plates. A rarity is told by its inks and its border.
      - **My reading:** "standard" is the seal with no ring, the emblem as every back had it
        before. One ring on every back is the other reading: it is a small change if he wants it.
      - **A consequence he has not ruled on:** Rare's own step WAS the ring, so a Rare plate
        now carries Uncommon's engraving in its own sapphire inks. The border still steps for
        Legendary (filigree, a second ink) and Mythic (the blended ink). If Rare should have a
        step of its own, it goes in the border, never on the emblem.
      - `CARD_LOOK` is 14.
    - **Part 2, amended again the same day: one border of lace.** The owner, on the built
      backs: "the 'border of lace' on uncommon and rare should be the border on the back of
      every one but common". So there are two borders and only two: Common's plain rules, and
      one border of lace, with a lathe medallion in each corner, on Uncommon, Rare, Legendary,
      Mythic, and a collab set's back. Legendary's and Mythic's filigree corners are gone, and
      so is Legendary's second ink. A rarity above Common is told by its inks alone; Mythic
      keeps its blended ink, which is an ink. This also answers what Rare's own step should
      be: none. With the emblem, that is twice in one day he has taken a per-rarity shape off
      the back: **the back is one design, and a rarity is its inks.** `CARD_LOOK` is 15.
    - **Part 3, the front's light (12D).** Of five ways to show a reflection without shine he
      chose the ruled band, and of the first drawing of it: "I love the ruled band, but it's too
      strong rn... needs to be more subtle (more opacity or whatever you choose to achieve it)".
      So the band of light that crosses the card in focus (#34) is DRAWN: a ground of fine
      leaning lines the size of the card stands still on it (`lib/cardArt/light`, a picture),
      and a soft-edged window crosses the front and shows the part under it. It was a soft
      white gradient over the whole front, letters and all.
      - **Quieter in three ways, which were mine to choose.** The lines are about a third as
        strong as first drawn, and the band is wider and softer at its edges. It passes UNDER
        the letters (the front draws it, not the card): never a line over a letter. And its
        strength follows the face, because one number can't serve: 0.36 on a face with colour,
        0.16 on a dark plate (Stock (dark), Outer Space), 0.79 on the pale stock card, where a
        light line shows only by breaking the grey engraving and is still the quietest of the
        three. A face nobody has sorted takes the middle.
      - **The rarity's ink is kept, as lines:** white for most, warm for Legendary, and for
        Mythic a spectrum printed across the card, of which the band shows the part it passes
        over. On the old band the spectrum travelled with the light. Nobody asked for either;
        it is today's behaviour carried over, and 13F (is a printed rainbow enough for Mythic)
        covers it.
      - **How it moves:** two elements slide, the window one way and the lines inside it the
        other way by the same amount, so the lines stay where they are on the card. Transforms
        only. Measured (the two captures' fine pattern at two moments of a pass agree, r 0.99,
        in Chromium and WebKit). A mask moved by its position would be painted on every frame.
      - **Cost, against the old band, each made to pass again and again:** WebKit 8 to 14% of a
        core against 7 to 10% (at rest 3 to 6% for both); with the card leaning, 24 to 28%
        against 29%; Chromium slowed four times, 105% against 101%. So a few points more while
        it passes, and it passes for 1.3 s every 6 to 11 s: under one point on average.
      - **Not changed:** the round glare under the pointer (12F, his to answer) still lies
        over the letters. When it shows, how often, and for whom (never a hungry word, a card
        in a grid, or a player who asked for less motion) are as they were.
    - **Part 4, the stock (15A).** A playing card's paper is pressed with a fine weave so the
      cards slide. The game's stock already had a faint SQUARE weave made of two gradients,
      under a random grain made by a noise filter. Now it is one small picture of two sets of
      DIAGONAL hairlines, three pixels a repeat, with no grain: the grain was the one part of
      the paper that was not drawn. On the front (`.cf-tex`) it is the drawing he saw, in the
      paper's own brown. On the back (`.cb-tex`, and the face-down card) it is the same weave
      with one set of lines light and one dark, at about the strength the back's weave had:
      his drawing was of the front's paper, so the back's inks are my translation.
      - As first built, only the game drew stock. That was wrong: see "the stock is everywhere" below.
    - **Part 4, amended the day it shipped: the weave must be seen.** The owner, an hour after
      it merged: "i can't see the weave on any cards". He was right, and the fault was mine:
      the swatch he chose was enlarged three times, and I built it at its true size, hairlines
      a third of a pixel wide at 7%. Nobody could see it, and it showed LESS than the square
      weave it replaced, which had visible light lines. So the weave is now a crosshatch six
      pixels a repeat, with lines about two thirds of a pixel wide, and each direction is a
      dark hairline with a light one beside it (a line pressed into paper has a shadow and a
      lit edge), so both directions show on dark art and on pale paper. It has about the
      presence the old square weave had. Its exact strength is my choice, picked from four
      tried on real cards at pixel ratios 1, 1.5, 2, and 3; he has not seen it.
      - **Kept as a rule:** when he approves something from an enlarged swatch, show it at
        real size too before building, and compare the build with what it replaces.
    - **Part 4, amended again: the stock is everywhere a card is drawn.** The owner, after
      the crosshatch reached the game ("the crosshatch looks so good"): "crosshatch isn't in
      the share cards images/videos, either... make sure those are all updated with the latest
      changes". I had left it out of the pictures because they had never carried stock, which
      was the wrong test: a card is one object wherever it is drawn. Now `lib/cardArt/stock`
      is the weave's one source. The game's styles hold its tile, and the server's picture of
      a front and of a back lay its sheet over the card, in card units, under the letters and
      the lettering. The share video is made of those two pictures, so it carries the
      crosshatch on both sides; checked in a real video at full size, with the card turning.
      In the front's picture the frame is now drawn before the letters, which is the game's
      own order (nine pictures compared before and after: none changed). `CARD_LOOK` is 16.
      - **Kept as a rule:** a change to how a card looks is not done until the game, the
        front picture, the back picture, and a real video all show it.
    - **All four parts he chose are built** (the video, the backs, the front's light, the
      stock), with the emblem made standard on the way.
    - **Answered since (#65):** the round glare under the pointer is gone and the pointer moves
      the band (12F); a back has no light of its own (13E); Mythic's spectrum is printed (13F);
      the letters' finishes, the Holographic stage, and the plastic case keep what they have
      (part 16).

59. **A face change slides in, in the face picker** (starl3xx, 2026-11-27, with a picture of the
    picker: "when switching faces, the faces should have a nice swipe animation/transition rather
    than just appearing/disappearing").
    - **What it was.** A 450 ms cross-fade on the house ease-out, which is nearly all the way in
      after a third of its time: it read as the new face appearing.
    - **What it is.** In the face picker (`SceneFrame`'s new `change="slide"`, passed by
      `sheets/SceneSheet` only) the new face slides in over the old one, which holds still under
      it, from the side the face sits on in the picker (`lib/scenes` `swapSide`: a later face from
      the right, an earlier one from the left). 520 ms on a curve of its own (`--ease-swap`): the
      house ease-out covers nine tenths of the way in the first third, and the slide was over
      before it could be seen as one.
    - **The card's rules hold.** Each face is one still picture, moved whole; nothing moves
      inside a picture (a face never moves: #34). The word stays where it stands, and each
      letter glides to its place on the new ground (`.cf-stand`: a curved ground lowers and
      turns a letter). Nothing is scaled (#48). All travel sits behind
      `prefers-reduced-motion: no-preference`; under reduced motion the new face fades in as
      before.
    - **The card's border holds still** (found by enlarging a held frame's edge, after review
      asked whether I had looked there). A face's picture is drawn only inside the card's
      window; the paper border is the card's own ground, and the frame is line work over it.
      My first slide moved the picture alone, so it passed under the side border and a dark
      face showed through the ornaments. The moving picture is now clipped to the window, and
      the clip stands still while the picture moves (each frame's `clip-path` is the window as
      seen from the picture's own place; the numbers are `lib/cardArt/looks` `WINDOW`, and a test
      works them out from it). The shade at the new face's leading edge is a strip at the edge
      of its window, never a `box-shadow` (the box's edge is 3.5% further out).
    - **The letters glide only while a change is in flight** (`.cf-changing` on the card, for as
      long as the old face is kept; caught in review, then measured). A stance is written in
      units of the card's width. With the glide always on, any change of the card's size also
      ran it: narrowing the window set four of five letters on Spring's hill drifting for half
      a second, in both engines. It would also have run in the Shop's closer look, which
      doubles the card.
    - **A letter turns about its feet on level ground too** (Bugbot on #317). The turning point
      was set only together with a turn, so it was dropped the moment a word left a curved
      face for a level one, and the letter swung about its middle for the length of the glide.
      It is set always now. Checked in a browser mid-change, Outer Space to the Stage: all
      five letters turn about their feet.
    - **Why the new face covers the old instead of pushing it out** (my choice between two
      readings of "swipe"): the letters stand in front of the picture, and their ground is part
      of it. A push moves both pictures, so the ground slides under ten still feet for the whole
      change; with a cover only the incoming picture moves, and the ground under a letter changes
      once, as its edge passes.
    - **Tidied on the way.** Which face was showing was worked out in an effect, one render
      late: that render had the new face in place with nothing under it, and only the next one
      put the old face under it and started the change. I read this in the code and did not see
      it on a screen (React may run that effect before the first paint). With a slide, a frame
      of the new face in place would be a visible jump, so it is worked out while rendering now
      (as the word's own slide is) and the question does not arise.
    - **Everywhere else is unchanged:** a face that changes with the WORD (Today's arrows) or
      behind a sheet still fades in. My reading of "when switching faces": the place a player
      switches faces. If he wants the slide on Today's arrows too, it is the same prop.
    - **Seen and not seen.** Held still at chosen moments in Chromium and WebKit, in the practice
      game's picker at 1,280 px, with the card's own timer stalled in the test browser (a held
      frame takes longer to capture than the change lasts; my first frames, taken without that,
      showed the finished change and I nearly read them as the curve being too fast, and one
      showed a blank that was only the capture): the Stage to Spring and Stock (dark) to Spring
      from the right, the Stage to Stock (dark) from the left, the letters part way down
      Spring's hill as its edge passed, and the card's side border, enlarged, cream under its
      ornaments while a dark face passed inside the window. With a read-only pretend wallet in
      the live test game (every write to the server blocked in the browser): the Stage to
      Outer Space with a Mythic word, before the window clip. A window narrowed with Spring
      showing: no letter moved. Not seen: the motion itself by a person, a phone, Outer Space
      after the window clip.

60. **The claim fee follows the word's rarity: the "gentle ladder"** (starl3xx, 2026-11-27; asked
    for as "#26", a number already taken). His words: "as I play the testnet game, I'm wondering if
    the cost to claim words is high enough", and then, choosing the gentle ladder, "i like gentle
    fee... note that the prompt needs to include updates to the docs and everywhere else".
    - **Why.** A flat $0.50 priced a Mythic word the same as the cheapest Common, and claiming
      the whole dictionary once took in about $2,300 ($2,292). The fee is now the base claim fee
      times the tier's earning weight, so a new player's first word, a Common one, is still
      $0.50, and the dictionary takes about $4,200 ($4,195.50): claim revenue roughly doubles.
    - **The ladder** (USD targets, each DERIVED as the base × `TIERS`' weight over Common's,
      `CLAIM_MULTIPLE` in `lib/economy.ts`; never typed):

      | Tier | Multiple | Claim fee |
      |---|---|---|
      | Common | 1× | $0.50 |
      | Uncommon | 2× | $1.00 |
      | Rare | 3× | $1.50 |
      | Legendary | 5× | $2.50 |
      | Mythic | 8× | $4.00 |

      A collab set's words (#53) are Legendary from its reveal, so they pay the Legendary fee; a
      word whose own tier is higher keeps it (and its fee).
    - **The contract (`Words.sol`).** Each dictionary leaf is (word, tier), OpenZeppelin leaf types
      `["string","uint8"]`, tier 0 Common … 4 Mythic (`TIER_INDEX`). `claim(word, tier, upperMask,
      proof)` and the gated `claim(…, deadline, sig)` name the tier and the proof checks it, so a
      claimer can't understate it. `claimPrice` stays the base (Common's), owner-settable and
      still moved by the price keeper within its clamp; `tierMultiplierBps[tier]` is each tier's
      multiple in basis points of the base (deploy 10,000 / 20,000 / 30,000 / 50,000 / 80,000,
      read by `Deploy.s.sol` from `config/economy.json`); the fee is `claimFee(tier)` = base ×
      multiplier ÷ 10,000. The fee still routes through `FeeSource.CLAIM` with the 75/10/10/5
      split. The token id is still `keccak256(word)`. The voucher (#51) is unchanged: it names
      the caller and the word, and the proof already fixes the tier. A new event,
      `ClaimFeePaid(tokenId, payer, tier, fee)`, is emitted beside `Claimed`, which is unchanged:
      a changed `Claimed` would silently empty every scanner reading the older contract.
    - **My readings, for him to accept or strike:** a multiplier may be set between 1× and 20×
      (`MIN_TIER_MULTIPLIER`, `MAX_TIER_MULTIPLIER`; `TierMultiplierSet` on each change), so no
      tier costs less than the base and one mistaken call can't charge more than 20×; the order
      of the tiers isn't enforced (as the base itself isn't).
    - **One tree function for the chain and the game.** `lib/onchain/dictionaryTree` builds both
      formats, and `lib/sets/server` `treeFor` builds every tree it serves or plans in the
      network's format with the revealed collab words (`tierWith`), so a leaf's tier is the tier
      the game shows. A collab set's words are held back until its release (#51: the reserve root
      comes before the reveal), so its release root is the first to hold them, as Legendary. The
      plan builders read the sets strictly. `derive:contracts` uses the same module.
    - **Base Sepolia keeps the older Words until the held redeploy (rehearsal #5).** The registry's
      `"claimTiers"` says which contract a network has (never a contract read). False: word-only
      leaves, the older three-argument claim byte for byte, the flat base for every word, and copy
      that says so. The redeploy carries this with the gate, the 3.0× caps, and the metadata
      refresh, and the mainnet deploy must include it (`docs/web3-runtime-plan.md`). He set its
      date the same day: "let's do it this coming tuesday... and send a note to the TG group via
      the bot, with upgrades that will be included" (Tuesday 2026-12-01; the note is #326's).
    - **The simulation** (`npm run sim -- --days 365 --population 1500`, seeds 7 / 11 / 23; flat
      is `--claim-flat`; no other param changed). Flat → ladder:
      - Claim revenue: $2,292 → $4,180–4,188 (+82–83%). By tier: Common $1,146 → $1,146;
        Uncommon $688 → $1,375; Rare $344 → $1,031; Legendary $92 → $460; Mythic $22.50–23 →
        $168–176 (Mythic claims 45–46 → 42–44 of 46).
      - The dictionary reaches 99% on day 51–52 → 57–58 (about 6 days later, +10–12%).
      - Letters mint out on day 60 → 60–61. Solvency holds in every run. Burned +3–5%. The
        Rewards Pool on day 365: +0–4%; at its peak: +11–16%. $WORD bought to play: +0–3%.
      - Each group's share of the words held: casual 44–46% → 38–41% (−10 to −12%); collector
        53–55% → 55–58% (+4%); gambler about 1% → about 3.5–3.8%; whale 0% → 0.2%; staker 0%.
      - **With the bounty lever on, casual players' share of the weekly bounty falls by about
        60%:** from 30–36% to 12–13% at 365 days and 1,500 players (and 15–18% → 7–8% at 120
        days and 400). They still hold about as many words, but cheaper ones, and the bounty
        weighs a theme word by its tier. He asked "we're only changing the cost of claiming
        words, right?" (yes: nothing else changed), then: "accept it and note it... the cost
        isn't that substantive tbh". `tests/loop.test.ts`'s floor for that share went from 10% to
        5%; its check that casuals get more of the bounty than of the yield stays.
    - **Every place that states or uses the claim price** moved to the word's own fee: Spell (the
      intro, "Rare word: … to claim", each suggestion's button, "Need …" opening the balance sheet
      with that word's fee), Next steps, the bought-letters and mail sheets, the Dictionary card
      ("Unclaimed · … to claim"), the word view ("To claim"), a set's words, the cost to make
      (the Market, the sell form, the card back's picture), the cheat sheet, the how-it-works
      steps, the claim's allowance, and the console (the constructor, "Set a tier's claim
      multiple", the Treasury tab's fees by tier). The player docs change in a held PR that merges
      with the redeploy, with the tester note.
61. **A hungry word's card: the ink runs low. No fog.** (starl3xx, 2026-11-27: "Now that we have
    the cards mostly nailed down, how should we render when words are peckish and hungry? fog
    doesn't feel right anymore (esp. w/the new design language)".) Until now a card showed hunger
    in two ways, both his from 2026-11-24: its face went grey, and fog rolled in over the scene and
    the word. The fog no longer fits, for three reasons. It is not drawn: it was three drifting
    banks of random noise, on a face that is now a still picture in ruled linework. It covered
    the letters, so a hungry word faded from its own card when it most needed its player. And
    one strength could not serve every face: it turned the pale stock face white, and a dark
    face needed a special thinner fog and still went to grey.
    - **Three directions were drawn on real cards** (one Common word fed, peckish, and hungry,
      on the two stock faces first, in the Bag on a phone, and on Today): 19A, the colour goes
      and the drawing stays; 19B, the ink runs low; 19C, the face is left alone. I recommended
      19A. **He chose 19B: "19B!"**
    - **19B, as built.** A card is paper and ink, so a hungry word's face is printed with less
      ink: the art layer is shown fainter over the card's own paper, lines and colour together,
      and its colour drains with it. Peckish: 0.66 of its strength, at a little over half its
      colour. Hungry: 0.34, nearly no colour. On a dark face it fades less (0.82 and 0.6), so
      the plate stays dark. Feeding eases the ink back over 0.9 s; that is a change of colour
      and not a movement, so it plays under reduced motion too. These are the numbers he chose
      from: the proposal was drawn with the style rules that shipped.
    - **The tone is on the GROUP of the face's pictures, never on a picture** (Bugbot on #328).
      During a face change the old picture stays under the new one until it is in. A hungry
      face is see-through, so with the tone on each picture the two added up to more ink than
      one, and the card popped paler when the old one was dropped. As a group they are put
      together at full strength and faded once. Checked in the game: for the 65 frames two
      pictures were stacked, the group's strength eased smoothly and nothing added up.
    - **"agreed on frame and ribbon":** only the art takes it. The frame and the ribbon keep
      their ink in every state, so a hungry card still names its rarity. The letters keep their
      colour and are never covered; their own faces show the mood.
    - **"no hunger states in any share cards":** a share picture and a video never show hunger.
      A shared card is always drawn fed. Hunger changes every day, and X and Farcaster keep a
      picture for good. They never did show it; now a test holds that.
    - **What went:** the fog layer in the front, its style rules and keyframes, the dark faces'
      special fog strengths (#57), and the old grey filter.
    - **Also in this change, mine:** the ribbon at a card's foot still carried a random grain,
      which I missed when the stock's grain went (#58, part 4). It is gone, and the ribbon
      keeps its fine ruled lines. No noise filter is left in the stylesheet; a test holds that.
    - **Not measured:** the fog was three drifting layers and its replacement stands still, so
      a hungry card should cost less to show. I have not measured it.
    - **Not seen:** a dark face with colour (Outer Space) hungry, a collab card, a real phone.
62. **A set's moments in the game: Today's card, a notice that opens the set, and getting ready**
    (starl3xx, 2026-11-27: "btw did you think through *how* these sets are released in the game?
    where in the UI etc"; and, of the three additions I offered, "I like all 3..."). Until now a
    set (#51, #53) lived in one place, the Dictionary's Sets section, which a phone reaches
    through More. A player with notices off could miss a set completely, a notice opened Today
    and left the player to find the set, and a revealed word said only "not available yet", with
    no way to learn which letters to get before the unlock. No contract change, no migration, and
    nothing here reads more than the public sets answer, so nothing of a draft reaches a player.
    - **One rule says whether a set is still news** (`components/game/sets.ts` `setPhase`):
      `revealed` (named, counting down), `firstDay` (unlocked, its limit still up), `fresh`
      (unlocked within the last 24 hours with no first day running), and `old`. Today and the
      Dictionary read the same rule. **The 24 hours are mine, not the owner's words:** on a
      network whose Words has no gate a release records no first day at all (`gateUntil` is
      null), so without `fresh` an unlock there would be old news the moment it happened, and
      the test build would never show one. The Dictionary used to fold a set to its name as
      soon as it was simply unlocked; it now folds an `old` set only, so a tap from Today lands
      on the set's words. Its order is: a first day, then fresh, then revealed (the nearest
      unlock first), then old (`byNews`).
    - **Today's Sets card** (`TodaySets.tsx`, above the stage): one row per set that is news,
      two rows at most, then "and N more in the Dictionary". A row has one of the set's words in
      its own tiles, the set's name, "A collaboration with …" for a collab, and one line in the
      Dictionary's own words (`todayLine`): "Unlocks in 3 h 05 min.", "Unlocks soon." when no
      time is set, "First day: one word per player. Opens to everyone in 20 h 00 min.", or
      "Unlocked. Its words are open to claim." A tap opens the Dictionary at its Sets section.
      A locked slot never shows on Today (a draft can wait for weeks, and a standing "A new set
      is coming" there would be noise), and the card is absent while the sets aren't known.
    - **A notice opens the set** (`lib/gameLinks.ts`): the three set notices carry
      `/play?go=sets`. The game reads `go` once (`GoHost.tsx`), opens the screen and part that
      key names, and takes it out of the address. Only the keys in `GO` mean anything: a link is
      the outside world's text, and a part's name ends in a selector. Farcaster, the browser
      notice, and Telegram already carried a note's link; an email always opened Today, and now
      uses the note's link when it is on the game's own site (`ownLink`) and the front door
      otherwise. A browser notice tapped while the game is open reloads that tab at the link
      (`public/sw.js`, unchanged).
    - **Getting ready for a revealed word.** A revealed set's words are buttons now (still drawn
      with a dashed edge: they can't be claimed). The word view (`LookupSheet`) counts the
      player's letters against the word, as it does for an open one: the letters they hold and a
      slot for each one they lack, "You only need an e.", "Mint a pack", "Find an e in the
      Market", and "Move them here". Under the first line it says "CRANE is in the set <name>.
      Unlocks in 2 h 47 min." It offers no Spell, and with all five letters it says only "You
      have all five letters." Its facts add the set's name and the claim fee. **A held word of a
      set nobody has seen is unchanged:** "isn't available yet", no set named, no letters
      counted, nothing offered (`revealedSetOf` knows revealed sets only; a test holds it).
    - **Not done, on purpose.** No page for a set and no share card for one (to consider after
      the test sets show how players react). Nothing happens on screen at the instant of an
      unlock beyond the line changing. Spell still says "isn't available yet" for a held word.
      The card doesn't say how many of a set's words the player can already spell.
    - **Tests:** `tests/set-moments.test.tsx` (the rule, Today's card, the links on each
      channel, the link reader, the word view) and `tests/sets-game.test.tsx` (the Dictionary's
      order, fold, and buttons). **Seen:** the practice game in a headless browser at phone
      size: the card, the tap, the Dictionary, two revealed words, and `/play?go=sets`. The
      practice game has no collab looks, so the tiles there are in their own rarity colors.
      **Not seen:** the chain game's Today with a wallet, a real notice tapped on a phone, an
      email in a mail client.
    - **A set's words are the Dictionary's own entries** (starl3xx, 2026-11-28, of the first
      unlocked set: "this needs to show the letters in terms of what I have and what I'm
      missing... it works in the popup", then "also needs to show words that have been claimed,
      let me know that I've already claimed my limit, etc"). A set's box drew each word as five
      whole tiles, a name, and a fee, whatever the player held and whoever owned it. Now:
      - **One entry for the list and the sets** (`components/game/DictionaryEntry`, taken out of
        the Dictionary's list unchanged): the letters held and missing (a missing one is an
        empty dashed slot), "You can spell it", what it needs, whose it is, for sale, "Yours",
        and the card's number. A word can no longer say one thing in a set's box and another in
        the list under it. In a set's box it is `compact` (the small tiles, less padding): the
        list's tiles were up to 26 px wider than a set's card on a small phone (measured at
        seven widths, 340 to 1,440 px; they fit at each now, and the grid takes as many columns
        as fit).
      - **A revealed set's word (`ahead`) counts the letters too,** so a player sees what to get
        before the unlock without opening each word. It says "You have its letters", never "You
        can spell it", and keeps its dashed edge. The list under the sets draws such a word the
        same way (the screen marks the revealed sets' words), so the two agree. A held word of
        a set nobody has seen stays as it was: whole tiles, "Unclaimed", no fee.
      - **The entry calls no hook.** The list draws 80 of them on a phone, so the screen asks
        for the rarity and the fee once and hands them in.
      - **Under the set's name: how many of its words are claimed,** and, in a first day, **"You
        have your one word of the first day. The rest open to everyone in …"** (`sets.ts`
        `setStanding`). Mine, and its limit said plainly: it counts the set's words the player
        HOLDS, in any of their wallets, because that is what the game knows. The server counts
        the words they CLAIMED and stays the judge when a claim is made. The two differ both
        ways: a word bought on the Market during the day makes this line come a word early, and
        a claimed word that was sold or moved away makes it late or absent (the claim's own
        refusal then says it). Nothing is said of a limit
        where no first day is running (the test build, until its Words has the gate), and
        nothing at all while any owner is unknown.
      - Not done: whether a first day with a rule of its own (a list, a token) lets THIS player
        in. Only the server knows, and it says so when a claim is tried.
      - **A word's own view says it too** (starl3xx, the same day, of a word of a set he already
        had a word of, whose view said "Spell it and it's yours alone": "isn't it that I can't
        claim this because I claimed one?"). On the test build he could: its Words has no gate,
        so the set opened to everyone at once. In a first day he could not, and the view would
        have promised it all the same, with the refusal only when the claim was tried. Now, in a
        first day, a word of the set says "You hold GUSTS from this set. In its first day each
        player can claim one word. The rest open to everyone in …" (`sets.ts`
        `firstDayHeldNote`), and drops "Spell it and it's yours alone". Three facts and no
        promise: it never says the claim will be refused, because it counts words held and the
        server counts claims, so the Spell button stays. Nothing changes where no first day
        runs. Tests: `tests/set-moments.test.tsx`. Not seen: a first day running.
      - **Tests:** `tests/sets-game.test.tsx`. **Seen** in the practice game in a headless
        browser: an unlocked set and a revealed one, with letters held and missing, "You can
        spell it", "Needs a k", and "Yours". **Not seen:** a first day running (no network has
        one yet; it is on the redeploy's list), another player's claimed word in a set, a
        collab set's own colors on tiles with empty slots (the practice game has no collab
        looks), and a real phone.
      - **A row answers the pointer with a tint, never a lift** (starl3xx, 2026-11-28, of Today's
        Sets card: "the sets card is broken on hover on the Today tab, too"). Its rows carried
        `.press`, the game's clickable cel, which lifts the element and gives it a block shadow
        in ink. A row has no edge, so the shadow stood alone as a black corner inside the card.
        A row is now tinted under the pointer, as the rail's items are, and reaches 8 px past its
        text each side so the tint has room while the text stays where it was. A Dictionary word
        that isn't unlocked yet (a faint dashed outline) had the same fault, a solid slab under
        it, and is tinted too. `tests/press-box.test.ts`: every line that writes `press` names
        its box (a cel, a border, or a shadow of its own). Seen hovered in Chromium and WebKit.

63. **Care is sleep: a word falls asleep, and the player wakes it. There is no snack.** (starl3xx,
    2026-11-27, on a page of ways to make feeding a moment: "what if instead of *feeding* them, we
    need to *wake* them? they get sleepy and then asleep - then we don't need an image or anything
    to *give* them?"; "works for the earning too... they can't earn if they're asleep, and they
    earn less when they're sleepy"; "I suppose the icon for it could be an alarm clock"; then
    "Build it / 27B, 28A, 29A, 30A, 31B".) Until now a staked word got peckish, then hungry, and
    the player fed it a snack. The letters were never drawn that way: a peckish letter is
    heavy-lidded and sighs, and a hungry one sleeps, with z's rising from it. Only the words said
    food, and the one thing drawn for it, a cookie on the letter's face, was the look he had turned
    down ("the static cookie/circle thing").
    - **This is the words. No rule changes:** a day to sleepy, three days to asleep, half and
      nothing, $0.02, the first each day free, all of it burned.
      | Was | Is |
      |---|---|
      | fed, full | awake ("Wide awake"; "Awake again" just after) |
      | peckish | sleepy: still in the jackpot, half its earnings |
      | hungry | asleep: out of the jackpot, earns nothing |
      | feed, Feed all | wake, Wake all |
      | snack | nothing named |
      | staked and fed | staked and awake |
      | Keep them fed | Wake them every day |
      | "Your letters get hungry. Feed your words." | "Your letters nod off. Wake your words." |
    - **28A, nothing is named.** "Waking a word costs $0.02 in $WORD. The first word you wake each
      day is free. What you pay is burned." The other choice was a name that is not a thing ("a
      wake-up call"). So "wake" is never a noun ("a free wake" reads as a vigil), and a sentence
      that needed "a snack" now says what happens.
    - **29A, the snack an ascension try burned:** "A try also burns $0.02 in $WORD." It has nothing
      to do with sleep, and it is never free.
    - **30A, three phrases:** the jackpot's rule phrase is "staked and awake"; the pet line is "Your
      letters nod off. Wake your words."; the step is "Wake them every day". Mine, held as a rule:
      never "keep them awake", which reads as the opposite of care.
    - **The marks and the lines** (my drafts, shown to him in a playable frame before "Build it"):
      the first mark is "Awake" ("Wide awake", "Awake again", "Sleepy, day 1", "Asleep, day 3"),
      then "Out while asleep", "Half while sleepy", "Nothing while asleep".
    - **The icon is an alarm clock** (his), on every Wake button and the first mark, from the icon
      set the game has. The cookie is gone from the buttons, the marks, and the letters' faces: a
      woken word still rocks for a moment, with smiling eyes and nothing on its face, until the
      new act replaces that.
    - **Reminder titles, which reach testers' phones** (mine, each made from his words and under
      the 32-character limit): "Your words are getting sleepy", "Time to wake your words",
      "Someone’s getting sleepy", "Your words are nodding off". The reminder's name in the profile
      is "A word is about to fall asleep".
    - **The code and the contracts keep their names,** as the code says "scene" for a face
      (#54): `feed`, `feedAll`, `snack`, `hunger()`, the states "fed" / "peckish" / "hungry", the
      mark key `fed`, the reminder kind `hunger`, `Staking.feed`, `feedWithSnack`. Base Sepolia's
      contracts cannot be renamed, and a rename of the code is its own change.
    - **Held by a test:** `tests/copy-rules.test.ts` bans feed, fed, snack, hungry, hunger, and
      peckish in every string a player reads and in the player docs. The operator console keeps
      the contracts' words; what it posts (the Broadcast tab) does not.
    - **Where the words were:** 16 pages of the player docs (the care page is "Staking and waking",
      and three of its anchors moved: `#sleep`, `#waking`, and the profile's
      `#caretakers-wake-words-from-any-of-your-wallets`), the game's screens and sheets, the cheat
      sheet, the intro and the landing page, the reminders (push, email, Telegram, the weekly
      email), the Telegram bot's answers, the messaging guide, and two docs pictures (the moods
      picture is three rows now: its "Eating" row is gone).
    - **After this:** the act is #64. Still to come is 31B, the sad brow on the sleepy and asleep
      faces, which I said I would show him both ways before the letters change.
    - **Today's card look (#61) stays.** A sleeping word's card fades toward paper. Its story in
      the docs is now a card that fades while its word sleeps.

64. **Waking a word is an act: a wake, a stretch, and a bow.** (starl3xx, 2026-11-27, of three
    playable ways to make the daily care a moment: "okay we're onto something here, because I
    like A the most by far"; then, with the words settled as sleep (#63), "Build it". A was the
    one with no prop: nothing is given to the word, so nothing is drawn but the letters.) Until
    now a woken word rocked from side to side for 1.8 seconds, on Today's stage or in the opened
    word only, and a card anywhere else got its ink back and nothing more.
    - **The letters are vaudeville players, and a word already stands hand in hand.** So a woken
      word does what a cast does at the end of a show: the wake passes along the word, a letter
      every 85 ms, each rising onto its toes with smiling eyes as the card's ink comes back; then
      the word raises its joined hands, and bows, eyes shut. About 2.5 seconds, against 1.8.
    - **Four beats, because a wake is not instant** (the wallet asks, then the chain takes 2 to 20
      seconds), and **nothing looks awake before the chain says so:** the tap (one sleeper half
      opens its eyes); the wait (the letters do the waiting: about once a second another one
      peeks and dozes again, never two in step, and no spinner goes on the card); it lands (the
      act); it does not (the letters settle back as they were, and the action's own line says
      what happened).
    - **A card HOLDS the look it had while its wake is on its way,** whatever the words list says
      by then. The chain's read can show the word awake a moment before the card is told the
      wake landed, and a word that woke early would have nothing left to act.
    - **One, two, or all, on every screen.** The card in focus (Today's stage, an opened word)
      plays the whole act. A small card is a still picture, so its part is small: it keeps its
      look until its turn, then shows its word awake and its letters hop once, one card after
      another, 95 ms apart (the Bag's cards; Today's word chips, which have no card, hop their
      tiles). A card that is not on the screen when the wake lands simply shows its word awake.
    - **The wake outlives the screen it was started on,** as a piece of mail does: the wake in
      hand (`components/game/wake/wakeRun`) is outside any screen, so the player can turn to
      another word, close the opened word, or scroll the Bag. Today holds the woken word on
      stage from the tap until its bow ends, then the next sleepy word steps up.
    - **The hardest part was that a screen was never told how a wake ended.** The store's `feed`
      and `feedAll` answered nothing, and Today only stopped waiting after 30 seconds. They now
      answer `landed`, `pending` (sent, not seen yet), or `none` (nothing was sent). Every Wake
      button goes through `useWake`, never the store's `feed` on its own.
    - **The rules are one pure file with tests** (`wake/wakeFlow.ts`, `tests/wake-flow.test.ts`),
      as the mail's are: the order and the times of the act, what a card holds, which letter
      stirs, and each small card's turn.
    - **No tile is scaled.** A rise and a dip are moments on the box around a letter, taken up
      by its legs, in the hover's own way (globals.css, `.wk-rise`, `.wk-bow`; the bow shuts the
      eyes with the rig's own blink). The raised hands are a second drawing of the arms, swapped
      in for a moment as a blink swaps the eye (`armsUp`; `tileShapes`, `CLASP_UP`). A small
      card's hop is the `translate` property on the tile, never a `transform`: a letter's stance
      on curved ground is the transform of the box around it, and it stays through the hop.
    - **In the rig:** the state `glad` (smiling eyes, a breath) replaced `eating`, with its
      rocking loop, its timer (`useEatingFlash`), and Today's 1.8 s hold. The card's front takes
      a state, a moment's class, and the arm pose for each letter, as a plain word row already
      took a state.
    - **Less is asked for, less is given.** Under reduced motion the letters still wake one by
      one (a change of picture), and nothing rises, lifts, bows, or hops. A tap on the card in
      focus ends the act at once. No short version: a player wakes words once or twice a day,
      and "Wake all" is one moment however many words it wakes.
    - **No sound** (his 27B). No hook was built for one.
    - **Seen:** the practice game in Chromium at 390 and 1,280 px and in WebKit at 390 px: one
      word on Today, Wake all, an opened word, and the Bag. **Not seen:** a real chain wait in
      the game (the practice game wakes at once, so the wait is covered by the rules' tests and
      by the proposal page), a real phone, a wallet, a mini-app host. **Not measured:** its cost
      in WebKit under load. It adds no loop: every part is a moment.
65. **The cards' open questions, answered. No glare: the pointer moves the band.** (starl3xx,
    2026-11-27, of the open choices carried from the Matte Cards page onto the design audit's
    "what is left" page: "these are all good".) The list showed my picks marked, and two pairs on
    it exclude each other (16A against 16B, 16D against 16E), so "all good" is the marked picks
    and my reading of 17A. Only one of them changes the game.
    - **10A: the rule's four sentences stand, as the page words them** (#58). (1) A card is
      paper and ink: nothing on a card is metal, glass, or a gem, and a rarity is an ink and a
      pattern, never a material. (2) Light is drawn in lines, and it is quiet: a band of fine
      ruled lines, or the card's own lines in a lighter ink; never a soft white wash over the
      card, and never a line over a letter. (3) No hot spot, no glitter, no moving rainbow: a
      reflection is broad and quiet, and has no bright centre. (4) The same in every place: the
      game, the video, and every picture the server draws. **They are about CARDS.** A letter
      is not a card (16B and 16C below), and nor is the case (16D).
    - **12F: no glare under the pointer. The pointer moves the band.** A round white light
      followed a mouse across the front. It was a hot spot, it was a soft wash, and it lay over
      the letters: three breaks of the rule. It is gone. While a mouse is over the card in
      focus, the band of ruled lines stands under the pointer, and no timed pass plays. When
      the pointer leaves, the band slides off the nearer side and the passes come back. A phone
      has no pointer: there the band passes by itself, as before. The card still leans.
      - **How it is built.** The band is the front's (it lies under the letters), so the card
        finds it and writes two transforms straight to its two elements, at most once a frame,
        with no transition while it follows: the window one way and the lines the other by the
        same length, so the lines stand still on the card (`cards/useCardLight`). It eases
        only as the pointer arrives and as it leaves. A pass in flight ends when the pointer
        arrives, and the band goes on from where the pass had carried it.
      - **It always comes to the pointer from where it is** (Bugbot on #335, two findings): a
        pointer back within the slide off takes the band from part way across, never from off
        the card first; and the first move on a card that was lit under a still pointer (turned
        back to its front: no "enter" is told) is its arrival, eased. Both checked with a real
        pointer in both engines, frame by frame.
      - **What it cost at first, and why it costs nothing now.** Measured in WebKit on an
        opened word's card, with the pointer moving all the time: the lean alone 24% of a
        processor core; with the band following, 53%. The lines were a vector picture, and
        the browser drew them again on every frame their layer moved. Two changes took it to
        25%, which I cannot tell from no band at all: under a pointer the two elements are
        layers of their own, and the card in focus keeps its lines as a BITMAP, made once at
        the exact size the card is shown at (`scenes/useLinesBitmap`). Either change alone
        left it at 44% or 52%. Chromium was indifferent throughout (about two points).
      - **The lines are plain strokes now, never a pattern.** WebKit draws a turned
        `<pattern>` upright when it draws a picture into a bitmap: the lines lost their lean
        and their spacing went uneven. I saw it only because I compared the bitmap with the
        vector picture before trusting it. The drawing is now one path of strokes that stand
        exactly where the pattern's lines stood (`lib/cardArt/light`, `lightStrokes`). Bitmap
        and vector were compared in both engines at three screen settings, in all three inks.
      - **One thing this changes that he has not seen.** In WebKit a Mythic card's rainbow
        lines were soft as a vector picture (the browser blurs a masked picture there). As a
        bitmap they are as fine as the other inks' lines, as Chromium always drew them.
    - **13E and 13F: a back has no light of its own, and Mythic's spectrum is printed and never
      moves.** Both were built that way on my reading (#58, part 2). They are his answers now.
      Nothing on a back moves.
    - **16B: the letters keep their rarity finishes for now.** He decides after living with
      matte cards. **16C: the Holographic stage stays foil:** it is earned, rare, and on the
      letter. **16D: the plastic case keeps its shine.** None of the three breaks the rule,
      because the rule is about cards.
    - **17A: the "standard" emblem is the emblem with no ring** (#58, as built).
    - **Seen:** a real pointer on an opened word's card, in Chromium and in WebKit, on a face
      with colour, on the dark stock face, and on the pale one. **Not seen:** a Mythic card in
      the game (the practice game has none: its lines were compared as pictures), a collab
      card, Safari on a real Mac, a trackpad, and a pen.
66. **The design language: three kinds of thing, and one test.** (starl3xx, 2026-11-27, of the
    design audit's "what is left" page: "1A is g2g", "2C and 2D are g2g", "3C and 3G are g2g...
    implement and update the artifact".) He gave the first two rules himself (#48: what is on a
    letter is flat and colourful, and what is around a letter is drawn like the cards). The
    audit proposed the third, for everything that is neither, and he adopted the three together.
    - **A letter** is a character: the tile, its face, arms, legs, and what it wears (its
      gilding and its rarity's finish). Flat and colourful, with an even ink outline. It moves
      all the time, and it never changes size. Its type is Söhne, always.
    - **A card, and what is around a letter,** is an object: the card, its face, frame, ribbon,
      and back, and every effect that is not the letter (shadow, rays, confetti, halo, rack,
      table). Neo-Victorian engraving illustration: ruled linework in ink, on paper. It moves
      in moments, then rests. The serif says what is true about the word; the word is Söhne.
    - **The interface** is the desk the cards lie on, and the labels and controls beside them.
      Paper and ink: flat, quiet, ruled where it needs a line, with no engraving of its own to
      compete with a card. Colour there means something (grow, chance, spend, here). It moves
      only when touched, or when something arrives. Söhne for names and controls, the serif
      for figures and facts, and status is never bold.
    - **The test for any element is one question: is it on the letter?** If yes, it is flat and
      colourful. If it is around the letter, it is engraved. If it is neither, it is
      interface, and it stays quiet.
    - **Two phrases of the page's wording are NOT adopted,** because each is its own open
      choice: a colour that names a room (4C), and one settling time for the interface, "a
      fifth of a second" (7B).
    - **It is built in parts, a pull request each.** Part 1 is here. The engraved marks (2C),
      the serif for figures (3C), and the weights, the grey, the 12 px floor, and the capitals
      (3G) follow, each with its own entry below.
    - **Part 1, a box is flat (2D).** Ten places in the interface were a soft fade from the
      card's colour to a tint: Today's three pots, the Jackpot and the bounty cards, the Mint
      pack, Your $WORD, the earnings sheet, the $WORD and the Let's Have A Word! pages, an
      opened word's Ascend box, and the pre-launch card. Each is one flat colour now: the hue
      of what the box is about, thinned into the card's own colour (`wash` in
      tailwind.config.ts; a `<Card tint>`). Gold and teal are 15% of the hue, candy 12%.
      - **Why gold is 15% and no more.** I drew three strengths and liked 20% best. But the
        pots' big gold amounts stand on the tint, and their colour (`gold.deep`) is for large
        text only, at 3 : 1. On gold at 20% it is 2.91 : 1; at 15% it is 3.01. The Jackpot
        card's amount stood on gold at 20% before, so that one got better.
      - **The tints are solid colours,** so nothing shows through them, and a tint takes the
        place of the card's colour (two background colours on one element are settled by the
        stylesheet's order, not by which is written last).
      - `tests/flat-tints.test.ts` holds it: no fade class in player-facing code, each tint
        is its hue at its share, and what stands on a tint still reads.
      - **Seen:** every one of the ten in the practice game at 1,280 and 390 px, but for the
        pre-launch card (that screen does not show in the practice game). **Not changed:**
        the washes inside drawings (a card's ribbon, the plastic case, the letters' own
        finishes) are not interface boxes.
    - **Part 2, the star, the crown, and the twinkle are the game's own (2C).** The bought
      set's star, crown, and sparkle were solid shapes with no ink line, from somewhere else.
      The game draws its own now (`lib/engravedMark`, `components/game/EngravedMark`): an even
      ink outline, one flat gold fill (the letters' own gold), and ruled lines for shade on the
      side turned from the light. The twinkle is the four-point star the letters already wear
      when gilded and throw as confetti.
      - **What each means has not changed:** the star is ascension, the crown is a raised
        letter, the twinkle is "new".
      - **Where they stand:** a word's stage beside its name (the Bag, an opened word, the
        Market's rows), the ascend sheet's ladder (a stage not yet reached is the outline
        alone) and its result, "Ascend" in an opened word, "Fully raised" and "RAISED!", the
        roll step in Today's next steps, the recent jackpot words, "Claim" on Spell, and
        "Coming soon" before launch.
      - **A line is never finer than a pixel on the screen.** So the shade lines show only
        from 20 px, and the twinkle's four rays only from 28. Under that a mark is its outline
        and its fill. The page showed the twinkle at 52 px only; in the game most are 12 to 16
        px. I drew every size from 11 to 48 beside the bought ones before building, and made
        the shapes fatter than first drawn, because at 12 px the outline was most of the mark.
      - **The jackpot's burst is gone, and nothing took its place.** It was a bought confetti
        icon that popped above "JACKPOT!". The winner's card is right under those words with
        its letters cheering, and their confetti is already engraved: that is the
        celebration. (The page said "falling behind the card". The letters throw it in front
        of the card's face, inside the card, which is where it already was.)
      - **Left as they are, each for a reason:** the bought sparkle where it means Mint (the
        rail, the phone's tab, the quick grid, the "Mint" buttons, the "get letters" step, the
        cheat sheet's first step), because Mint's own icon and whether a button has an icon at
        all are the audit's parts 5 and 6, not answered yet; and the confetti and sparkle
        round the trophy in the "Wake them every day" step picture (the intro and the landing
        page), because that picture waits for his choice (5F or 5G). The operator console
        keeps its own icons.
      - **My reading, to say plainly:** the choice said "wherever they are decoration". I
        replaced EVERY star and crown, the ones that are signs too (the ladder, the stage
        beside a name), because two drawings of one star in one sheet read as a mistake. The
        sparkle I replaced only where it was decoration.
      - `tests/engraved-marks.test.tsx` holds the drawings (closed, inside their box, shade
        lines inside the outline), the sizes, and the list of files that may still draw the
        bought sparkle and confetti. The game's icon set no longer exports a star or a crown.
      - **Seen** in the practice game: the Bag, an opened word, the ascend sheet with a hit,
        a raised letter, and the recent jackpot words. **Not seen:** the pre-launch chip, the
        "Claim" button's twinkle (no word was ready to claim), and the roll step's crown (none
        was offered); all three are the same drawing at sizes I did see on the sheet.
    - **Part 3, figures and facts are in the card's serif, and status is never bold (3C).**
      "Status should never be bold" was his own rule from the audit's brief, and the game broke
      it: a status mark's value was Söhne at 800, heavier than the mark's own name. The audit
      asked which face the value takes (3A Söhne, 3B the serif). **He did not say 3A or 3B.**
      He approved 3C, whose own list names "a status value" as the serif's, so I built 3B. The
      face is one rule (`.tm-val` in globals.css), so 3A is a one-line change if he prefers it.
      - **The serif has two voices in the interface, and no more** (globals.css). `.fig` is a
        FIGURE that stands as a value: a pot, a balance, a price, a count, a rank. Bold, as the
        card's back sets its number. `.fact` is a FACT in words, or a quiet value in a ledger:
        a status, a card's number in a list, "One of 312 Legendary words". Regular.
      - **Where it went:** the status values; Today's pots; the balance in the header and in
        Your $WORD; the earnings sheet; the Jackpot's pot and the bounty's pool; every price
        in the Market (just sold, the words, the letters' shelf and their sellers, the sell
        desk, the price ideas, the sold list) and in the Shop; the $WORD page's stats and its
        ledgers; the Let's Have A Word! page's figures; the swap's quote; the leaderboard's
        ranks and counts; the letter odds; the ascend sheet's odds; a card's number beside a
        word; and the value side of the two fact lists (under an opened card, and in the word
        view).
      - **Never in the serif: a word or a letter of the game, a name, a button, a tab, a chip,
        a heading, or a sentence.** So the class goes on the figure itself, never on a slot
        that several things share. Three places showed why: the Let's Have A Word! page shows
        last round's WORD where it shows the pot's figure; the $WORD page's ledger has one
        name among its numbers; and the fact lists hold a player's name, a set's name, and the
        bounty's theme. **The bounty's theme stays Söhne everywhere**, because a theme can name
        a letter ("Ends in Y"). In the picture he approved, the theme on Today's bounty pot was
        in the serif: my restyle caught every heavy line in the tile. It is the one thing I
        built differently from that picture.
      - **A number inside a sentence or a button is not changed here.** "Buy for 9.80M" and
        "Costs about 4.93M to make" stay one face. Their weight is part 4's.
      - **The figures are narrower than they were**, and the face's own digits are all one
        width (measured in both engines), so a number that counts up does not shift. The
        longest pot the test game shows ("776.74M") fits its tile from 360 px up, where it was
        sized to fit before.
      - `tests/serif-figures.test.tsx` holds it: the two weights, no weight class beside a
        serif class, no word, letter, or name inside one, the shared slots listed above, and
        "status is never bold" on the marks.
      - **Seen** in the practice game at 1,280 px (Today, the Market, the $WORD page, an
        opened word, the ascend sheet) and at 320, 390, and 768 px (Today; the ledgers at
        390). **Not seen:** the leaderboard with rows (the practice game has none), the Shop
        (it does not show in the practice game), and the swap's quote (it needs a wallet).
        **Found, and not from this change:** the practice game's phone header runs past a
        screen under 364 px wide (its extra "skip a day" button); it measures the same with the
        old type.
      - **Not built, and still his to answer (8B):** an email's ledger still sets a word and a
        letter in the serif. An email cannot load Söhne, and no real mail program has shown
        the result, so that waits for his word.
    - **Part 4, three weights, one grey, a 12 px floor, and no decorative capitals (3G).** The
      audit counted 201 bold, 160 extra bold, and 70 bold phrases inside sentences: when
      everything is heavy, nothing leads. And the two most used greys failed the contrast the
      palette itself asks of small text (ink at 55%, 3.76 : 1, used 86 times; at 60%, 4.38 :
      1, used 172 times; small text needs 4.5).
      - **Three weights.** Söhne is regular (400) for reading, medium (500) for labels and for
        emphasis inside a sentence, and extra bold (800) for headings and buttons only. No
        other weight is asked for anywhere in the interface. A phrase marked strong in running
        text is medium (it was the browser's "bolder").
      - **What counts as a heading or a button** (my reading, written into the sweep): a
        heading tag, or a line that is a title by its role (a card's title, an item's name, a
        result like "RAISED!"); and a button that is drawn as one (a cel, or a press that is
        not a round chip). **Labels:** a row of the rail, a tab, a filter chip, a pill, a quiet
        text button, a link, and a toast are medium.
      - **A word's or a player's name inside a sentence carries no weight at all.** "MOTEL
        isn't staked." A word is already in capitals. (A single letter in a sentence keeps its
        emphasis: "Roll the e in MOTEL".)
      - **One grey.** Secondary text is ink at 70% (6.0 : 1 on the page, and it reads on a
        card and on every tint). The interface used ten strengths; they are all that one now.
        Ink at 40% is left for what is NOT text, and a test holds it to that: an icon, a mark
        not yet earned, a placeholder, a disabled control, a list's bullet. On a dark ground
        the same rule gives paper at 70%.
      - **The floor.** Nine places set running text at 10 or 11 px (the small print in the
        profile and the wallets card, a set's claim fee in the Dictionary, the leaderboard's
        "linked wallets", and an error's detail). They are 12 px. Chips, tags, compact
        figures, and the envelope's own lettering may still go under it: a test lists them.
      - **Capitals.** Five labels on the landing page were set in capitals with wide spacing.
        They are in plain case. A card's ribbon keeps its small capitals: that is the card's
        own lettering. The Market's word search still shows what is typed in capitals, as the
        game writes a word.
      - **A letter is always Söhne, by its own rule now.** The flat tiles and the letter chips
        draw a letter as plain text and took their face from whatever stood around them, so a
        tile inside a figure would have been lettered in the serif. They name their face.
      - **Also here:** a few figures part 3 had missed, because they were not in lists I
        searched (the Market's quantity, the swap's amount, the burn shares on the $WORD page,
        the "+3" on a purchase, and the landing page's four figures).
      - **How it was done, and how to do it again:** a sweep that reads each class list with
        the tag that owns it and rewrites it by the rules above (about 370 changes in 74
        files), then a short list of changes by hand. `tests/type-rules.test.ts` holds all
        four rules, so a new screen cannot bring the old habits back.
      - **Not the interface, and not swept:** what is on a letter (the rig, the tiles), a
        card's own lettering, the server's pictures, and the operator console.
      - **Seen** in the practice game at 1,280 and 390 px: Today, the Bag, an opened word, the
        Market, Mint, the Jackpot, the Dictionary, the $WORD page, and the landing page. On
        screen there are exactly three Söhne weights, two serif weights, and one grey
        (measured, not only read from the code). The docs' screenshots are made again.
        **Not seen:** the profile's sheets beyond the docs' picture, the wallets card, the
        Shop, and a real phone.
    - **Part 5, the game draws its own tick box, radio button, and switch (6C).** (starl3xx,
      2026-11-28: "also implement 6C".) They were the browser's own, 16 px and tinted teal. Teal
      means grow and care, the written rule gives switches to ink, and they were the one thing
      in the game the browser drew. Now they are ink and paper, and ink is "on", as on the
      game's tabs and filters (`components/game/controls.tsx`, `.ctl-*` in globals.css).
      - **The drawing is the audit's own CSS:** a 20 px box and a 20 px dot with a 2.5 px ink
        border and a 2 px block shadow, a paper tick in an ink box, an ink dot that grows in
        120 ms, and a 42 x 24 px switch whose knob slides 18 px in 160 ms and turns paper when
        the track fills with ink. Two changes of mine: focus is the game's one ring (candy at
        its deep shade, as every control has), where the page's demo used plain candy; and a
        disabled control is neutral (faint ink, no shadow), as a disabled button is.
      - **Which one** (the rule the page gave): a switch for one setting that takes effect at
        once; a tick box for a list where several may be chosen; a radio button for one of a
        few. The Segmented control stays for views and filters.
      - **Where:** "What to tell me" (tick boxes) and how often by email (radio buttons);
        "Email me reminders" and "Show my picture on my cards" (switches); Sound, in More, in
        the profile, and under an envelope (switches: they were a "Turn sound on" button and
        an underlined "Sound is on"; the docs already called the small one a switch); the Move
        panel's wallet to move to (radio buttons) and "Also move my $WORD" (a tick box: it
        waits for Move). The docs say "turn off" for the two switches.
      - **My readings, to say plainly:** the page drew Sound as a switch but showed no
        envelope; I made the small one under the envelope a switch too, labelled "Sound".
        Browser reminders stay a button: turning them on asks the browser's permission and
        can fail, so it is not a setting that takes effect at once.
      - **Each control is still its input,** laid over the drawing and invisible, so a label,
        a tap, the keyboard, and a screen reader find a checkbox, a radio, or a switch (the
        switch is `role="switch"`). `tests/own-controls.test.tsx` holds that no player-facing
        file draws the browser's own or tints one, that each control works from its label,
        and the drawing's rules.
      - **Found by looking with motion reduced:** the first reduced-motion rule named
        `.ctl-mark::after`, which loses to `.ctl-switch .ctl-mark::after`, so the knob still
        slid. It names each control now, and the test checks that.
      - **Found by Bugbot:** one rule painted every disabled control that was on in faint ink,
        the knob and the dot too, so a disabled switch that was on had a dark knob on a dark
        track and a disabled radio filled its whole ring. Now the mark on top stays the
        opposite of what it sits on (a paper knob; a faint dot in a clear ring), and the test
        holds it. A control is disabled for a moment while a change saves, so players see it.
      - **Seen** in the profile at 390 px, drawn from the real components with made-up state
        (the Move panel open, email, Telegram, and every reminder), before and after side by
        side, with motion on and reduced. **Not seen:** the running game, a phone, Safari, a
        disabled control on screen, and the operator console, which keeps the browser's own.
67. **Gentler earning weights: 1 / 1.25 / 1.75 / 2.5 / 4. The claim ladder stays 1× to 8×, and
    the two are separate numbers now.** (starl3xx, 2026-11-28: change the tier earning weights
    from 1 / 2 / 3 / 5 / 8 to 1 / 1.25 / 1.75 / 2.5 / 4, Common to Mythic, and "Keep the
    claim-fee ladder exactly where it is".) Amends #60, which made the claim fee climb on the
    earning weights' own ladder.
    - **Why.** Since #60 the claim fee is the base times 1 / 2 / 3 / 5 / 8, the same numbers as
      the earning weights. On the claim fee alone, every tier pays back at the same speed. But a
      word earns only once it is staked in full UPPERCASE, and that costs about the same for every
      word: about $1 of letters and about $2.46 of raising (5 letters × about 1.97 rolls ×
      $0.25). So the full cost of an earning word is $3.96 / $4.46 / $4.96 / $5.96 / $7.46, or
      1 / 1.13 / 1.25 / 1.50 / 1.88 times a Common word's. At the old weights a Mythic paid back
      about 4× faster than a Common: rarity was the only sensible buy for a player after yield.
    - **The owner's parameter sweep** (a copy of `src/lib/sim`, not in this repository: 30 weight
      sets × 3 seeds, 800 players, 270 days, with prestige, the bounty, and trading on, and
      yield-seeking players who choose claims by weight per dollar of full cost). The new weights
      against the old:
      - Payback, counting the full cost: Common 24 days (was 42), Mythic 12 days (was 10).
      - Each tier pays back faster than Common by about 1.1× (Uncommon), 1.4× (Rare), 1.6×
        (Legendary), and 2× (Mythic). Rarity still pays, and it is no longer the only buy.
      - The whales' share of the staking yield: 49% (was 54%). Common and Uncommon words' share:
        41% (was 38%).
      - Player spend, burn, and ascensions did not move: within about 3% across all 30 sets. The
        weights decide who is paid, not how much is paid.
      - With the sim's shipped behavior (no yield-seeking choice), the same order: whales 53%
        (was 59%).
      - The sim prices every letter the same, so it undercounts what a rare word really costs to
        make. That is a reason to keep a 2× Mythic premium, not to flatten further.
    - **The shipped sim, rerun on this branch** (my runs, not the sweep's; most move the sweep's
      way, single seeds are noisy, and a few don't):
      - 270 days, 800 players, prestige, the bounty, and trading on, seeds 1 / 2 / 3 together: the
        whales' share of the yield 57.1% → 49.9%; spend −0.7%, burn −1.1%, ascension levels
        −0.5%.
      - `npm run loop-exp` (270 days, 800 players, one seed), the whales' yield share: baseline
        50.2% → 47.5%, prestige only 60.9% → 61.1%, the bounty only 53.7% → 48.5%, both 60.5% →
        52.7%. Casual players' bounty share with both: 9.5% → 12.2%.
      - 120 days, 400 players, the bounty on, one seed (`tests/loop.test.ts`'s config): the
        whales' yield share went UP, 48.9% → 51.4%, and their bounty share 25.1% → 29.9%. At 365
        days and 1,500 players, seed 7: 22.1% → 12.7% of the yield.
      - `npm run sim` (the default): claim revenue unchanged ($4,195.50: the ladder did not
        move); burned $9,826 → $10,068; whales recoup 96.0% → 90.5% of what they spend,
        stakers 91.4% → 93.5%.
      - `tests/loop.test.ts`'s check: casual players' share of the weekly bounty 7.3% → 8.7%
        (120 days, 400 players; it was 33% before #60). The floor stays at 5%.
    - **Two ladders, two fields.** `TIERS` in `lib/economy.ts` gives each tier a `weight` (1,
      1.25, 1.75, 2.5, 4: the yield, the bounty, the "earns about X a day" estimates, practice
      payouts, the sim) and a `claimMultiple` (1, 2, 3, 5, 8: `CLAIM_MULTIPLE`,
      `CLAIM_MULTIPLE_BPS`, `PRACTICE_TIER_BPS`, `params.claimMultiple`, `config/economy.json`'s
      `claimTierMultiplierBps`, the console's builders). Until now the ladder was derived from the
      weights, so changing only the weights would have halved every rare word's claim fee and the
      deploy's `tierMultiplierBps` without a word. `tests/claim-fee.test.ts` pins both ladders with
      typed numbers and checks they differ above Common; `npm run derive:contracts` gives no diff
      (`[10000, 20000, 30000, 50000, 80000]`).
    - **No contract change and no redeploy.** The weights are applied off chain: the keeper builds
      the yield and bounty Merkle leaves (`lib/keeper/shares.ts`), and YieldDistributor and Bounty
      only check proofs and pay. `Words` stores only the claim multipliers, which do not change.
      Comments in `Words.sol`, `YieldDistributor.sol`, and `Bounty.sol` that called the ladder
      "the tiers' earning weights" or said "Mythic 8" are corrected, so their metadata changes:
      they ride the whole-suite redeploy on 2026-12-01 (rehearsal #5), which had not been built,
      deployed, or verified when this was written.
    - **The keeper's split with fractional weights.** Each weight is scaled to whole millionths
      before the bigint split (1.25 → 1,250,000), so the arithmetic is exact and the leaves come
      out in token id order whatever order the words came in. Floor division can leave the leaves
      a few wei under the pot (fewer wei than there are leaves), as it could at 1 / 2 / 3 / 5 / 8;
      the keeper opens each epoch for the leaves' own total, so that remainder never leaves the
      pool and every wei an epoch pulls is paid. A pot the weights divide is paid to the wei.
    - **From the next payout.** The keeper's first daily run after this deploys (00:05 UTC) pays
      at the new weights. Past payouts and stored leaves are not touched.
    - **The held player-docs PR for the ladder (#327) says the old rule** ("the same weight sets
      what a word costs to claim", "eight times", a Weight and Claim fee table at 1 / 2 / 3 / 5 /
      8, and "the tiers' earning weights" in contracts.mdx). It needs the same split before it
      merges on the redeploy day, and that is where a line on why a rarer word still pays back
      faster after its higher claim fee belongs: the live docs still describe a flat $0.50 claim.
68. **The profile is grouped by the question a player brings.** (starl3xx, 2026-11-28: "can you
    think through a cleaner implementation of the Player profile in the game? with smarter
    grouping, etc"; then, of the proposal page, "yes this is good to merge in-game once bugbot is
    clean".) The profile had grown one box at a time: ten boxes under the header, the reminders in
    four of them, with "Your cards" and "Sound" between them.
    - **Five parts:** You (picture, name, wallet, where the name comes from, badges), Accounts
      (the free letters' line, then Farcaster, X, Coinbase), Wallets (the game wallet first, one
      line of advice, Link another wallet, Disconnect this wallet, caretakers and the small print
      folded), Reminders ("How to reach me": this browser, email, Telegram, Farcaster; then "What
      to tell me"), and This device (sound, your picture on your cards: "Kept in this browser
      only", said once). `components/game/profile/`.
    - **One row shape** for every account, wallet, and way of reaching the player: a round icon,
      a name, one line of status, one action on the right. A button starts something, an
      underlined word changes or undoes, a teal tick says it is done, and a setting is the
      game's own switch, tick box, or radio button (#66, part 5). Parts are ruled apart, never
      boxed: the sheet is already the box.
    - **On a computer** it is a wide dialog in two columns (You, Accounts, Wallets on the left;
      Reminders and This device on the right). On a phone it is one column, about a quarter
      shorter (measured from the same made-up state: 2,761 px to about 2,030).
    - **The three questions on the page, answered by "this is good"** (my reading: he chose no
      letter, so my picks): 32A it stays a sheet, 33A Disconnect moves under Wallets, 34A the
      picture stamp goes under This device.
    - **Fixed on the way** (all found reading the old sheet, all on the page):
      - Farcaster said "Link" while two wallets said "Via Farcaster": the row reads only this
        browser's sign-in. It now says the wallets joined through Farcaster and offers "Sign in".
        The profile still doesn't carry the Farcaster id (the wallet links store it): a later
        change could.
      - "Make game wallet" sat on every other wallet, an empty one too. Now one "Change" on the
        game wallet shows it.
      - Each wallet holding something had its own "switch to this wallet" line. Now ONE line,
        from the rule the notice on Today and the Bag reads (`gameWalletAdvice`), so they agree.
      - **A change of rule:** Move was offered on the game wallet itself, where it carried things
        out of it. Now it is offered only from a wallet that is not the game wallet (or while none
        is chosen); to empty the game wallet, a player chooses another first.
      - Email had two switches in two boxes ("Email me reminders" in one, how often at the foot
        of another). Both sit on the email row now.
      - The email, Telegram, and choices boxes stood side by side keyed by the same wallet
        address. Each row's key is its own.
    - **Every flow keeps its words:** X's public notice under Link, the email code, Telegram's
      two taps, the wallet link offer and "Now sign with the other wallet", the Move panel,
      caretakers, Coinbase's "Check again", and no "Add email" before the player's own view
      arrives. More's two "Set up in your profile" open it at Reminders (`focus`).
    - `tests/profile-sheet.test.tsx` holds the order of the parts, Disconnect's place, the
      Farcaster wording, the Move rule, the landing on Reminders, the distinct keys, the email
      states, Telegram only where it is set up, and X's Unlink while X is switched off.
    - **Found by Bugbot:** the advice line counted staked words as things to move (they stay
      with the wallet that staked them; it now says to wake them from there, as the notice on
      Today and the Bag does), and Disconnect, once at the top, was missing while another
      wallet's link was offered (it is under Wallets in every state now).

69. **The collab pitch page: `/collab`, with one labeled illustration in a real company's colors**
    (starl3xx, 2026-11-28). In the owner's words: "i will need a page to use to pitch potential
    collab partners... something like lexigotchi.fun/collab". "it should show a mockup of the BANKR
    collab card (front and back), the terms, the word list with the fact that collaborators can
    choose any 5 words from the dictionary, and anything else you think would be helpful (overview
    of what the game is, etc)". "Look up Bankr's colors and its TV logo and use those and also make
    sure the page is clear that the Bankr thing is for illustration purposes only". "2 founding
    partner Sets will be free". "After launch, Sponsor set will cost $2500 in USDC".
    - **This amends #53 by one exception.** #53 says no real partner, name, logo, or color ships
      in this repository. The owner asked for this one by name, so it ships, and it stays this
      narrow (the limits are mine; `tests/collab-page.test.tsx` holds each):
      - It is not a set. It is the constants in `components/landing/CollabPage.tsx` (`MOCK`) and
        two pictures in `public/collab/`. It is never made in a database that players read, and
        no other file in `src/` names the company.
      - The label comes first: "Illustration only. Bankr is not a partner and has not endorsed
        this card. Its name and logo are its own." It is the figure's first line, above the
        cards, and each picture's own description begins "Illustration only".
      - The page is not for search: `robots` is noindex and nofollow, and no page of the site or
        the game links to it. The owner sends the link.
      - Its title, its description, and its share picture (the site's own) never name the company.
      - As far as this repository knows, Bankr has not been asked. The label says so plainly.
    - **The card.** BANKR is a word of the dictionary (Rare on its own), so the card is that
      word's. **The front is the game's own card** (`SceneFrame` with a look built by hand, as
      the console's preview does), so it follows the card's design. **The back is one picture**
      from the game's own back route (`/s/BANKR/back`), made on a throwaway local database that
      held this set and no other: the game's back needs a player's word. Its "One of 189
      Legendary words" is the game's 184 with this set's five; a test fails when that number
      moves, and the picture is then made again (the file's note says how).
    - **It follows the company's own brand guide for the Symbol and the colors** (the owner, on seeing the first draft: "it
      should maintain their brand's guidelines while fitting into our card design system"). The
      guide is bankr-brand.vercel.app (September 2026). What the first draft had wrong, and
      what was decided:
      - Its mark was the company's icon rebuilt in one color. The guide: "The Symbol is always
        used exactly as supplied. Never redraw it, recolor it or rebuild it from parts." The mark
        is now the supplied "Full Color, on light" Symbol, only scaled, on the seal's flat disc
        of pale paper (the ground that version is made for). The rebuilt file is deleted.
      - Its colors were the site's theme color and the icon's. They are now the guide's own hex
        values.
      - **The colors are Purple `#7c3aed` and Orange `#ff5f39`, the owner's choice.** The first
        draft was purple and orange too. I then changed it to Black and Orange, because the
        guide says gradients are "always between a brand color and black or white. Never orange
        to purple", and a set's tiles blend its two colors (`collabFinish`). The owner, on
        seeing that: "bankr is purple and orange... you can see it here https://bankr.bot". So
        the set is purple and orange, in the guide's own hex values (the site's stylesheet uses
        the same purple family and an orange one step from the guide's). **That one line of the
        guide stands against the card's tiles, and it is his to weigh.** The frame, the seal,
        and the back hold the two colors apart, flat.
      - **One rule of the guide it does not follow, said plainly.** The guide's Wordmark is
        "always the supplied file: never set it in type", and its Logo is the Symbol and the
        Wordmark in one fixed arrangement. This card spells BANKR in the game's letter tiles,
        near the Symbol: BANKR is a word of the dictionary, and a card is its word. The owner
        asked for this card ("the BANKR collab card"). A real set's five words are the
        partner's own choice, so a partner decides whether its name is one of them.
    - **The owner's four changes to the first draft** (2026-11-28):
      - "the mark needs to be color, and look premium (and card-like) like a stamp or seal": the
        seal, a change to every collab card (#53, part 3, has it; a pull request of its own).
        The page draws the same seal where it shows the mark alone.
      - "the collab page's word should be mouse-responsive like the card on the Today tab (the
        eyes)": `SceneFrame` takes `watch`, and the letters look at the pointer though the word
        is not a button (there is nothing to open here). The eyes only. Seen with a real mouse
        and motion on: all ten pupils turn left with the pointer at the word's left end, right
        at its right end, and let go when it leaves.
      - "collab page should mention that the cards are one-of-one NFTs on Base": three lines say
        so (the lead, the last step of how a set comes out, and who gets the words). The
        messaging guide keeps "NFT" out of everything a PLAYER reads; this page is for a
        partner, so the copy rules allow the word in this one file, and the page's title and
        description stay without it.
      - "the cards on this page also need to follow the design rules for rounded corner radius":
        the BACK broke the rule. Its picture had clear rounded corners of its own inside the
        box that is the card's corner, and a pale sliver showed between the ink edge and the
        picture. The picture's corners are filled with its own edge color now, so the box is
        the one corner (2.6% of the width, measured on both sides; a test holds the picture
        without clear corners). The front was already the landing page's own box.
    - **The terms are typed as he gave them** (`TERMS`): two founding partner sets are free, and
      a sponsor set is $2,500 in USDC after launch. "What goes in the agreement" is his four
      points, with "starl3xx" for "I" and "labeled" for "labelled". **One phrase of his was changed
      the same day:** the second point said "a one-color stamp (logo)", and he then asked for the
      mark in color, so it says "its logo". The fourth names an
      investment to forbid it, so the copy rules allow that word in this one file
      (`tests/copy-rules.test.ts`, `VOCAB_ALLOW`).
    - **Mine, for the owner to accept or change:**
      - The set's name ("The Bankr Set") and three of its other words (AGENT, SWAPS, COINS). The
        fifth is the owner's: "SMILE should be YIELD". "Yield" is a word the messaging guide
        keeps out of copy; here it is a word of the dictionary drawn in tiles, so the copy rules
        allow it in this one file.
      - "Who gets the words": players do, and a set does not come with its words. The game has
        no way to hand a word to a partner, and the page must not let one think it does.
      - "How a set comes out": the locked slot, the reveal, the first day, and open to all, from
        the set rules' own defaults (24 hours, one word per player) and the Legendary claim fee.
      - The search of the dictionary answers one question: is this a word. It never says who
        owns a word or whether a set holds one. On the test build that is test data, and a held
        word of a set nobody has seen must never be told apart on a public page.
      - The way to reach the owner is the game's X account, the only contact in the repository.
        The buttons open its profile, not a message.
      - "A word a player already owns stays out" is a policy the page states. The game does not
        refuse such a word: building a reserve only reports it.
      - The rarity is said as the game has it (`tierWith`): Legendary from the reveal, and a word
        that is rarer on its own (a Mythic) keeps its rarity and pays its own claim fee.
      - The figure "$0" for a founding set.
    - **A page a company** (starl3xx, 2026-11-28, once the first page was live: "can you make the
      bankr collab page lexigotchi.fun/collab/bankr? we'll make ones for Clanker and Base as
      well... they help w/the pitch"). The page takes its company as an input, and the companies
      are the entries of one registry, `components/landing/collabPitches.ts`: now the ONE file in
      `src/` that names a company, with each entry's own notes and the steps to add one (its
      brand guide first). `/collab/{slug}` is a page for each entry and not found for anything
      else. A company is shown its own card and no other's. **`/collab` goes to the first
      entry's page** as a passing redirect (mine), so a link sent before the move still opens:
      what the bare address shows is the owner's to decide again once there is more than one.
      A page gives no canonical address, because the address names the company and the page's
      own tags never do. Clanker and Base are not made here: each needs its own brand guide
      read, its mark as supplied, and its back drawn.
    - **Not built:** a link from the landing page or the game, a form, and a way to try one's
      own colors (the console's preview already does that for the owner).
    - **Proof.** `tests/collab-page.test.tsx`. **Seen** in a real browser at 1,280 and
      390 px against a local server: the page, the live front with its stamp, the back, and the
      search. No sideways scroll and no console error. **Not seen:** a real phone.

70. **Spell can be searched, and Spell and the Dictionary can each show one set.** (starl3xx,
    2026-11-28: "Spell tab needs: search / typing ability; ability to filter by Sets. Likewise,
    Dictionary needs Sets filter".)
    - **A Sets row** (`components/game/SetChips`) under the rarity chips on both screens: one chip
      per set with how many of its words the list would show, a tap to show only that set's words,
      and a tap on the chosen chip (it carries an ×) to let it go. No "All" chip (the rarity row
      already starts with one). No row while the sets aren't known, or when there are none.
      Which sets: `sets.ts` `filterSets`, soonest news first. **Spell offers released sets only**
      (nothing else can be claimed); **the Dictionary offers revealed sets too.**
    - **The one new way a held word reaches the Dictionary's list:** under a REVEALED set's own
      chip, that set's words are listed (they are public: the Sets section above names them), drawn
      as its box draws them, and never counted as open (`lib/dictionaryList`, `SetPick.ahead`).
      They come from the chosen set's own words, never from the list of held words, so a word of a
      set nobody has seen still never shows.
    - **Spell's search** (`components/game/spellList`, pure) matches anywhere in the word, as the
      Dictionary's does, and narrows the list only: the chips count before it, so typing never
      empties a chip or drops a chosen rarity or set. A search that finds nothing says why
      (`typedWhy`): a whole word that isn't a word, that the case switch or the chips hide ("Show
      all" lets go of all three and keeps the search), or that is held back in a set nobody has
      seen ("isn't available yet", the rack's words, naming no set). Any other whole word is shown
      as the Dictionary's own entry, which says where the player stands. My reading of "typing
      ability": a search box. Typing letters onto the rack is not built.
    - **Proof.** `tests/set-filters.test.tsx`: the rules, the chip row, and both screens in the
      practice game with made-up sets ("Can spell" with a set is exactly Spell's list for it).

71. **The game's own link picture is asked for by an address that names its look.** (starl3xx,
    2026-11-28, of a link to the collab pitch page pasted into Telegram, which drew June's four
    LEXI letters under it: "will you please do a thorough audit of every possible page and link's
    opengraph share image? some of them are out of date".)
    - **What was wrong.** The picture was not out of date. `/embed-image` had been the lockup for
      a day (#56, part 2). Its address had never changed, and an app that shows link pictures
      keeps one by its address, for good: the collab page was made AFTER the picture changed, so
      the page was new to Telegram and it still drew the old picture. The route also answers
      "immutable" for a year (the picture library's default).
    - **The rule.** `SITE_CARD_LOOK` (lib/site) is the `v` in the picture's address, and every
      place asks by that address: the root layout (so every page with no picture of its own), the
      collab page, both launch embeds, and the mini app's manifest. Raise it whenever the picture
      changes. It is the rule a word's card has had since `CARD_LOOK`.
    - **Held by a test** (`tests/site-card.test.ts`): the picture's source (the route, the lockup
      it places, the two font files) is hashed per look, so a change to the picture fails until
      the number is raised; and nothing in the code spells the address but lib/site.
    - **What it cannot reach.** A post already made on X or Farcaster keeps the picture it was
      given. Telegram keeps a PAGE's preview too, so a link it has already read shows the old
      picture until it reads the page again (its @WebpageBot asks for that).
    - **Not changed:** the manifest's icon and splash (`/icon-image`). That file is served to be
      checked again each time, and a manifest's addresses are not changed without the validator
      at hand.
    - **Preview tags are in the page's head, for every visitor** (the audit's second fix). The
      framework streams a page's metadata when it takes time to work out, and then writes the
      tags at the END of the body for every visitor but the robots it knows by name. A word's
      share page reads the chain for its picture's address, so on production a claimed word's
      page gave `og:image` and `fc:miniapp` at byte 154,000 of 168,000 to any other robot
      (measured: Bluesky's, Iframely's, a plain fetch). Telegram was right only because its
      robot's name contains "TwitterBot". `htmlLimitedBots: /.*/` (next.config.mjs) is the
      framework's documented switch for "never stream metadata". Its cost is the first byte of a
      share page waiting for that read: 0.17 s against 0.16 s measured warm on production, and
      about a second against 0.3 s on one cold read. `tests/preview-tags.test.ts` holds the
      switch. **To prove it, make the metadata slow:** on a local build the reads are fast, the
      tags land in the head with or without the switch, and the check proves nothing (a
      temporary 1.5 s wait in `generateMetadata` showed the fault without the switch and the fix
      with it).
    - **The audit's other findings** were the owner's to choose, and he chose: #74.

72. **The operator console's times are on the device's own clock.** (starl3xx, 2026-11-28: "the sets
    tab (and anywhere else on /admin) needs to use my timezone, not UTC, so I don't get confused".)
    The console showed UTC ("Nov 24, 19:05 UTC"), by an earlier choice of mine ("the console works
    in UTC, like the game's day"). Its two time fields, the Sets tab's reveal and release, have
    always been typed on the operator's own clock, so a time typed as 2:00 PM was shown back as
    20:00.
    - **One helper, `components/admin/time`,** and the UTC one is gone: a moment ("Nov 28, 2:00
      PM CST"), a day, the zone's short name, and a clock time that is fixed in UTC as it falls
      today (a cron's 00:05 is 6:05 PM in winter and 7:05 PM in summer there). Every tab uses it:
      Players, Reports, System, Sets, Shop, Notifications, and Keeper.
    - **The device's zone, never one written in the code** (mine). The repository is public, and
      an operator who travels is on the clock in front of them. **The zone's name is always
      printed,** and the time fields' hints say "your time (CST)".
    - **A fixed UTC time in a sentence keeps its UTC value in a tooltip** (`UtcClock`): Vercel's
      cron table and the runbook are in UTC.
    - **A moment the server writes into a note** (the release plan's "until …") is still sent as
      it is, and the console says it on the device's clock (`localized`): the server can't know
      the zone.
    - **What stays UTC:** the game's day (a jackpot day, a day in a chart) is a UTC day, and the
      console says when it starts on the device's clock. Nothing that leaves the console
      changes: a `cast` command, the Safe JSON, a broadcast's text, the registry's date.
    - **Proof.** `tests/admin-time.test.tsx`: the formats in two zones, winter and summer, and
      a scan that no file of the console prints a UTC time of its own (three named exceptions).
      **Seen** in the console on a local server in two zones (one behind UTC, one ahead): a
      released set's time, a time field's value, and its hint. **Not seen:** the production
      console (it needs the owner's sign-in), and the Shop and Reports tabs with rows in them.

73. **The NFTs: what a word and a letter show on a marketplace, served live, with almost no storage.**
    (starl3xx, 2026-11-28: "I want to make sure the NFTs for the letters and the words... have the
    correct traits, metadata, high-quality images, and video... especially on OpenSea and BaseScan.
    I want to figure out a way to do it economically so we don't have to pay for a ton of storage".)
    His answers, as he chose them:
    - **Contracts:** "Yes, before Tuesday" (collection metadata rides the 2026-12-01 redeploy).
    - **Video:** "Live HTML card": `animation_url` is a page that runs the game's own card.
    - **Image:** "Card on a square plate": the card's front on a square engraved table. Planned at
      3000×3000 (OpenSea's ask); later the same day, after a cold 3000 card took 34 to 37 seconds on
      Vercel, he chose "2048" for words. Letters stay 3000 (about 11 seconds).
    - **Live traits:** "Leave them out": only traits that change with an event a marketplace sees.
    - **Names:** "Lexigotchi Words / Letters": Words is "Lexigotchi Words" (LEXIWORD, was
      "Lexigotchi Word" / WORD-NFT), Letters "Lexigotchi Letters" (LEXILETTER).
    - **Collection art:** "I draw them from the brand": a square picture and a banner per
      collection, from the brand art, shown to him before they go live.
    - **Letters' refresh:** "Yes, add it".
    - **What was found first.** Words already served live metadata (`/api/word/{id}`: the name in
      its case, the card's front, six traits) but no video; Letters served nothing, its URI was
      empty on Base Sepolia, and it had no `name()`; neither had collection metadata. OpenSea plays
      an MP4 or an HTML page (scripts and relative paths run), asks for images of 3000×3000 or
      more, reads `contractURI()` (ERC-7572) for the collection page, and refreshes an ERC-721 on
      ERC-4906 events and an ERC-1155 on its `URI` event. Etherscan's docs say nothing about how an
      explorer shows NFT media or an ERC-1155's name: that is checked by looking, after the deploy.
      The only NFTs are words and letters (Shop items are database records; achievements are
      attestations).
    - **Why live, with no storage.** Every picture and page is drawn on demand by the code the game
      uses, from the chain's state, and cached at the edge; marketplaces and wallets keep their own
      copies. Both URIs are the owner's to change, so the metadata can move to another host (or to
      IPFS, for the 52 letters, which never change) without a redeploy.
    - **Built (the contracts, for the redeploy):** the two names; `contractURI()`,
      `setContractURI` (owner), and `ContractURIUpdated()` on both; `Letters.setURI` emits
      ERC-1155's `URI` event for all 52 ids (the standard says a URI change MUST), and
      `Letters.refreshMetadata(ids)` (owner) emits it for the ids named. No constructor changed:
      the deploy sets the URIs after deploying, from `LETTERS_URI`, `WORDS_CONTRACT_URI`, and
      `LETTERS_CONTRACT_URI`, each left empty unless its route already answers (a URI pointing at
      a route not built yet gets a 404 cached by marketplaces). `docs/next-redeploy.md` has the
      values and the checks.
    - **Built (the server, part 1):** `/api/letter/{id}` (the id as ERC-1155's 64 hex digits, or
      decimal; traits Letter, Case, Grail, Points, Mint odds, Supply cap from the chain, In words);
      `/api/collection/{words,letters}` (ERC-7572 JSON, the game's icon until the art is approved,
      no banner yet); the square pictures (`/s/<word>/card?square=1`, the card on its table, and
      `/l/{id}/card`, the letter's character on it; 2048×2048 for a word and 3000×3000 for a letter,
      60 seconds to draw a cold one,
      a week at the edge, and the word's warmed by its metadata route); and the word traits that
      never go stale (Case, Grail letters, Rarity rank, Claimed, beside the six before). A 3000×3000
      card took 12 to 15 seconds on a laptop (2048 took 6 to 8) and 34 to 37 on Vercel, so words
      went to 2048 (above).
    - **Not built yet (part 2):** the live HTML card for each (`animation_url`) and the collection
      art (his to see first). Neither needs the deploy: once a route answers, the owner sets its
      URI and the refresh tells marketplaces.
    - **Known and not changed:** a staked word is held by the Staking contract, so a marketplace
      and an explorer name Staking as its owner. That is how custodial staking works.
    - **Part 2, the collection art** (starl3xx, 2026-11-28, of a page of options with one
      recommended for each: "your proposals are great: note that we just widened the shadow
      underneath letters slightly", and "2A is good, but it should have the card crosshatch
      overlay"). What he was shown, and what he chose:
      - **Each collection's picture is a mark the game has:** A for Letters, B for Words. Each
        candidate was shown at 24, 48, and 96 pixels, in a circle and in a rounded square, on a
        light page and a dark one, because that is how a marketplace shows a collection's picture.
        Pictures drawn for the collections (a raised A; a card) turned to mush at those sizes, and
        the two marks stayed bold.
      - **The Letters banner (his 2A, "On a stage"):** seven loose letters spell "Letters", the L
        raised in its engraved gold glory and the rest lowercase. They stand apart: letters that
        hold hands are a word. The ground is the game's paper drawn as the stock face's stage (a
        sunburst, the woven medallion, a tiled floor), under the card stock's crosshatch, which was
        his addition (`lib/cardArt/stock` `weaveOver`: the game's six pixels a repeat when the
        banner is shown 1,400 wide). The letters are drawn by the rig as it stands, so they wear
        the wider shadow (#76).
      - **The Words banner ("Three fronts"):** three whole cards on the engraved table: QUILL
        (Legendary), WORDS (Uncommon), JAZZY (Mythic), real words at their true rarities, with no
        number and no gilding. Put to him as his to strike, and accepted with the rest: whoever
        claims one of the three owns a card that is on the banner. Neither banner carries the
        lockup (a collection's page prints its name itself).
      - **A letter's own picture moves from the dark table to the same engraved paper,** for all
        52. On the dark table its ink arms, legs, and shoes were hard to see, the rule a dark card
        face already follows (#57). It shows a lowercase letter's points and a rare letter's
        corner twinkle, as the game does. The twinkle keeps the game's own rule, the six rarest
        letters (`tileShapes` `TWINKLE_LETTERS`): one more than the five grails, so W's picture
        has a twinkle beside the trait "Grail: No". Two readings of mine, not his words, and his
        to change: that rule for the twinkle, and that the letter's paper carries the crosshatch
        too, since it is the same paper as the banner's. Put to him as two open points, and
        confirmed (starl3xx, 2026-11-28: "both are good").
      - **Sizes.** A banner is 2800×1050 (8:3, what a computer shows). A phone shows the middle
        16:9, so what matters stands inside it: all seven letters with room for the glory, and on
        the Words banner the middle card whole.
      - **Built.** `lib/cardArt/collectionArt` and `lib/cardArt/paper` (pure); `npm run brand:art`
        photographs the four files into `public/brand/collection/`, each with its look's number in
        its name (`COLLECTION_ART_LOOK`), since a marketplace keeps a picture by its address;
        `/api/collection/{name}` names them as `image` and `banner_image`; and a letter's picture
        has a look number of its own in its address (`LETTER_LOOK`, 2; it carried the word cards'
        `CARD_LOOK`, which would have moved 52 unchanged pictures with every change to a card).
        `tests/collection-art.test.tsx` holds each number to what its picture is drawn from. No
        marketplace had read any of it: the URIs are first set at the 2026-12-01 deploy.
      - **Still to build:** the live HTML card (`animation_url`).
    - **Part 3, the live card** (starl3xx, 2026-11-28: "great; get started on the live HTML
      card... take a look at this before you do (for the updated stock faces)", with his page of
      every card face). Built as he chose in part 1, "Live HTML card": a page that runs the
      game's own card.
      - **A word's is `/w/{tokenId}`, a letter's `/l/{id}`,** and each token's metadata names its
        page as `animation_url`. A word's page is its card on the engraved table, laid out as its
        still picture is: the letters breathe, blink, and look at the pointer, the card catches
        the light and leans, and its corner button turns it over. A letter's page is its
        character, alive, on the paper its still stands on. Nothing is drawn a second time: the
        front is the game's (`SceneFrame`), the letter is the rig, and the turn and the light are
        the card's own, moved out of the game's card into `cards/CardTurn` so that a card outside
        the game turns with the same code (the game's `SceneCard` hands it the game's back).
      - **The back is the server's picture of the back** (`/s/<word>/back`), as on the collab pitch
        page: the game's own back tells a player's story from the player's wallet, and a
        marketplace's frame has no player. So the back says what the back picture says about the
        word (#48, part 5): its number, case, and ascension, "Held since", what it earns a day
        staked, about what it costs to make, its points, who found it, and whether the jackpot
        drew it. Never hunger, what its holder has earned, or whether it is staked. The picture
        is kept five minutes, so a word that changes hands shows its new holder's date soon after.
      - **Stock (light), on the live card and on the still.** A face is its holder's choice and
        belongs to their profile, never to the word (#41), and a choice changes with no event a
        marketplace sees; so a marketplace shows the face every word starts on and every account
        has. The still had drawn the Stage since part 1, and only by accident: a picture's
        address with no `scene` means the Stage, for the sake of old share links. Its address now
        names `scene=stock`, and the word's link (`external_url`) does too. My reading of his
        pointer to the stock faces, and his to change: he saw the Stage version in part 2's page.
        Put to him once it was live, and confirmed (starl3xx, 2026-11-28: "good choice").
      - **The chain decides, read once.** The metadata's own reader (`lib/onchain/wordFacts`) is
        the page's reader, so the JSON and the card cannot disagree. The page is read on every
        request and kept nowhere; a failed read shows no card and says to try again; a word
        nobody holds is a 404. The 52 letter pages read nothing and are made at build.
      - **In a sandboxed frame.** OpenSea's page on media says an `animation_url` may be an HTML
        page, that "scripts and relative paths within that page are supported, but browser
        extensions are not", and nothing about the frame. So the pages were proven in the strict
        case, an `<iframe sandbox="allow-scripts">` on another origin, in Chromium, WebKit, and
        Firefox, by checks made INSIDE the frame (a click turns the card; the back's picture
        loads; the fonts load; nothing throws). A page there has no origin, no storage, and no
        cookies. One thing failed: a font may not be loaded from another origin without leave,
        so under `next start` Chromium and Firefox drew the card in fallback type. The fonts now
        answer `Origin: null` with leave for `null` (next.config.mjs).
      - **Corrected the same night, from production:** I wrote here, and told him, that this rule
        left the fonts closed to ordinary sites. That is true of `next start` and false of
        production. Vercel sends every static file with `Access-Control-Allow-Origin: *` (the
        icons, the pictures, the sounds, the script files, and the fonts: its own default, and so
        before this change), so the fonts were already usable from any site, and the rule only
        changes what a sandboxed frame is told. It is still the rule that makes the card right on
        a host with no such default. Found, and not changed: closing the font files to other
        sites would be a rule of its own, and is his to ask for.
      - **Closed, on his word** (starl3xx, 2026-11-29, told what it meant, that Söhne is a paid
        font, and that I had not read his license: "yeah, make the change"). The font files now
        answer every request with one fixed `Access-Control-Allow-Origin: null`, which replaces
        Vercel's `*` for `/fonts/` only. A sandboxed frame's origin is `null`, so a marketplace's
        frame keeps its leave; a real site's never is, so every other site is refused; and the
        game's own pages are on the same site as the files, where a browser asks for no leave.
        One fixed answer, never one that depends on who asks, so a cache cannot mix them up.
        Measured in the three engines: Chromium and Firefox refuse a stranger's page; WebKit
        (Safari) used the file anyway. WebKit has never applied this check to fonts and calls that
        deliberate (its bugs 86817 and 230492), so no header can close the fonts in Safari. A
        Referer check could, but a site can send no Referer and it would cost a function on every
        font request: told to him, and not done. It stops most other sites using the files from
        ours; it cannot stop a person downloading a font a site uses. Nothing of his loads the fonts from another domain (searched: the docs site
        and his other projects).
      - **On production (Base Sepolia), after the merge:** the kept check
        (`scripts/live-card-check.mts`) passed all 24 frames (a word and a letter, four frame
        shapes, three engines, strictly sandboxed). A word's page answered in 1.4 seconds cold and
        about 0.3 warm; a letter's in 0.25. The back's picture took 6.3 seconds to draw cold and
        is asked for a moment after the front settles, so a card turned in its first seconds
        shows a blank back until the picture arrives.
      - **Not checked, because it cannot be from here:** OpenSea's own frame, and whether Base
        Sepolia's explorer or a wallet shows the page at all. Looked at after the deploy
        (`docs/next-redeploy.md`). Told to him as an open point, and accepted (the same day:
        "okay").

74. **The share picture audit's six choices.** (starl3xx, 2026-11-28, of the audit page's
    section 4: "1A 2A 3B 4A 5A 6A". Built in parts; #71 is the audit's two fixes.)
    - **1A. A word's link is titled as a word:** "CRANE · a word on Lexigotchi", in the case the
      link names (`lib/showcase` `showcaseTitle`). It said "· a Lexigotchi showcase", after a
      screen that folded into the word cards (#25). A house card (HEYOO) is no word of the
      dictionary, so its title is its letters and the game's name. The two picture routes answer
      a bad address "No such card".
    - **2A. The game's own link says it is the game:** `/play` has its own link title ("Play
      Lexigotchi") and its own address. It carried the landing page's, because a page that gives
      no `openGraph` of its own takes the root layout's whole; and a page's `openGraph` REPLACES
      the layout's, so the site's name and link picture are named again there. **The operator
      console and the tile lab give no preview** (`openGraph: null`, `twitter: null`, which drop
      what the layout hands down), and the tile lab is kept out of search as the console is. An
      app may still show their plain title; no picture and no game title goes with it.
    - **4A and 5A: nothing changes.** The collab pitch keeps the game's link picture, and that
      picture stays the lockup and its line.
    - **3B. One picture in the game's look for every docs page** (`lib/cardArt/docsCard`): the
      game's paper, the lockup, and "Docs" on an ink pill, 1,200 × 630, made by
      `npm run brand:art`. The docs platform drew a picture of its own for each page (its dark
      ground and its typeface); `seo.metatags` `og:image` in docs.json replaces them all with
      this one, and `twitter:image` says the same to X. **The ink pill is my reading** of "the
      word Docs": the game marks "you are here" in ink, and bare type beside the lockup read as
      a second name. **Its look's number is in the file's name** (`docs-card-1.png`), so a new
      look is a new address (#71). **The file lives with the docs** (`docs-site/images`, which
      the docs platform serves under the docs' own address), so the picture and the setting go
      out in one docs deploy: a picture on the game's own site would arrive minutes apart from
      the setting, and a link read in between would be kept with no picture.
      `tests/docs-card.test.ts` holds the setting, the file, and the look's number. Not
      changed: every docs page still names the docs platform's own host as its address, which
      needs a setting in the owner's docs dashboard.
    - **6A. `/favicon.ico` answers.** Every page names its icon in a tag, so a browser never
      asked for that address; a robot or an old app that asks for it by habit got "not found".
      It is logo A at 16, 32, and 48 pixels, made by `npm run brand:art` (`lib/cardArt/ico`, a
      small encoder with no dependency). Each picture is an uncompressed bitmap, never a PNG
      inside the file: the readers that still ask for this address are the ones that may not
      know the newer form. The file is in `public/`, never in the app folder, where a favicon is
      a route of its own and would fight the layout's icon tag. `tests/favicon.test.ts` holds
      the encoder and that the file is whole.
    - `tests/link-titles.test.ts` holds 1A and 2A.

75. **The stock faces' medallion comes down 38 units: the air above it is the frame's width.**
    (starl3xx, 2026-11-28: "the half-circle in the background, the sunburst thing, is too close to
    the top edge. It needs to come down slightly so that it feels more balanced.") Shown two
    amounts on a review page, he chose the larger for both faces ("E1-B and E2-B for sure").
    - **What changed.** The round engraving behind the word on Stock (light) and Stock (dark) (the
      sunburst, the two woven rings, the beads, the two ruled circles) has its centre at 334,
      where it was 296. It is moved, never made smaller. Both faces draw it from `stockPlan`
      (`lib/cardArt/scenes.ts`), so one number moves both, and each face's glow behind it comes
      down the same 38 units (it is placed as a share of the wall: 0.42 to 0.53, and 0.44 to
      0.55). A collab word's stock card is the same drawing and moves with them. Nothing else
      about the two faces changed: the floor, the word's place, the wash, and the light the dark
      face stands the word in are as they were.
    - **The rule.** The air above the medallion's outer ring equals the frame's width. The ring
      (250 units) tops out at 84, which is 42 units under the window's top edge, and the window
      starts 42 units in from the card's edge. Before, the ring stood 4 units under that edge.
      `tests/scenes.test.tsx` holds it on both faces, in every rarity.
    - **`CARD_LOOK` is 18.** The front's picture changes for every word on a stock face, so every
      card picture gets a new address. The earnings picture's address already carries
      `CARD_LOOK`; its own number stays, and so does the game's link picture's
      (`SITE_CARD_LOOK`: that picture is the lockup alone).
    - **Seen and not seen.** Seen: the server's picture of a front on both faces (the ring's top
      measured at 84 units in each), and the practice game's Today at 390 px in Chromium on both
      faces, where the medallion sits in the same place as in the picture. The docs' Today, Bag,
      and share screenshots are remade. Not seen: WebKit, a real phone, a share video (it is
      made of the server's pictures), and a collab word's card.

76. **The shadow under each letter's shoes is wider: 86 units to each side, where it was 76.**
    (starl3xx, 2026-11-28: "For all the cards, the characters, I think the characters' shadow
    underneath the feet should be a little bit wider. That goes for the letters on the cards and
    it goes for anywhere else there are letter animations or letters that show the shadow like
    that".) Shown two wider amounts on a review page, he chose the smaller: "let's go L1-A
    globally".
    - **What changed.** The oval the shadow is drawn in (`tileShapes`, `SHADOW`) is 86 units to
      each side of the letter's middle, about 13% wider, and each of the seven typed lines
      (`SHADOW_LINES`) ends on the wider oval. Wider only: its depth, the lines' heights, and
      their weights are as they were. The shadow shows about 23 units past each shoe, where it
      showed about 13.
    - **Where it shows.** Everywhere a letter stands on its legs, because one list draws them
      all. The game's rig: the cards (Today, the Bag, an opened word), the ascend sheet, the
      step pictures in the intro and on the landing page, and the docs' pictures. The share
      letter: a word's front picture on every face, the earnings picture's card, and a letter's
      own picture. The share video is made of the rig and those pictures. No other drawing has
      a shadow under a letter: a small tile with no legs has none, the rack on a card's back
      draws its tiles without legs, the lockup and the logos have no feet, and the envelope
      shows only eyes.
    - **Nothing is cut and nothing touches.** The widest line runs from 34 to 206 of the
      letter's own 240 units. In a word the letters stand 206.4 units apart, so two neighbours'
      shadows are about 34 apart, where they were about 54. `tests/tile-size.test.tsx` holds the
      width, holds each typed line to the oval, and fails if a line leaves the letter's box or
      comes within 30 units of a neighbour's shadow.
    - **`CARD_LOOK` is 19.** Every card picture shows letters. The earnings picture's address
      and a letter's picture's address already carry `CARD_LOOK`. `EARNINGS_CARD_LOOK`,
      `SITE_CARD_LOOK`, and `DOCS_CARD_LOOK` stay: the earnings tag and its table did not
      change, and the other two pictures are the lockup, which has no feet.
    - **Seen and not seen.** Seen, before and after: the practice game's Today at 390 px (the
      word on stage was asleep) and the Bag's cards, in Chromium and in WebKit (the shadow
      measured from 34 to 206 units in each, and 34.7 between neighbours), and the server's
      picture of a front on Stock (light). Seen after only: Today with motion on, an awake word
      on stage, and its card leaning toward the pointer (the lean read from the page), in both
      engines, and a letter's own picture (`/l/6/card`). The docs' ten pictures with standing
      letters are redrawn (only the shadows' ends differ), and its Today, Bag, and share
      screenshots are remade. Not seen: a real phone, a share video, the earnings picture, and
      the ascend sheet.

77. **The top bar is the page, then the player's corner; a mailbox comes into it.** (starl3xx,
    2026-11-28: "what I don't like is the PFP. The player profile settings picture feels too small.
    The [$WORD] thing feels not quite right ... Maybe it's because it's too rounded or something, or
    it doesn't look different enough from the rest of the UI. I also want there to be a new thing
    that is like a mailbox, where users can receive notifications, like in-game actions that they
    need to do, and also I can send notifications to everyone ... send every active player a new
    free face for their cards".) Shown three directions on the "Top Bar and Mailbox" page, drawn
    from the real game, he answered "H2 ... M-B B-A C-A / P-A / G-A / A-A / T-B / L-A", with a note
    on H2: "it'll eventually say '85.4M $WORD (~$15 USD)' -- we should round values to the tenth
    like we do in LHAW". Every answer was my pick.
    - **Part 1, the bar (built).** H2, Purse and portrait: at the right, the player's picture stands
      on the end of the balance's plate, one object, like a name badge. The figure opens Your $WORD;
      the picture opens the profile. The balance is a plate with small corners (6 px), never a round
      chip, so it no longer reads as a filter; the picture is 44 px (48 from md) with the main
      card's 3 px ring, the largest round thing in the bar. The figure is to the tenth
      (`lib/wordAmount` `fmtWordTenth`: "85.4M", "1.0M" never "1000.0K"; Let's Have A Word keeps
      the ".0" too). My reading: "values" means the bar's balance, because `fmtWord` also sets the
      prices a player pays and the server's pictures; the rest of the game keeps two places until
      he says otherwise. From lg the plate says his line, "85.4M $WORD (~$15 USD)" (never a dollar
      figure for test $WORD); from md "85.4M $WORD"; a phone puts "$WORD" under the figure. That
      is my reading too: at md the dollar line wrapped "Let’s Have A Word!" onto two lines, and a
      phone's row has no room for it.
    - **T-B and L-A.** The Testnet chip shows from md only: on a phone, "test $WORD" beside the
      figure says it. Under 360 px the phone's lockup gives way to its tile alone (logo A), cut
      from the same living drawing. Before, at 320 px the picture went off the screen's edge. The
      practice game's row also has Skip a day, so there the tile shows under 390 px and the streak
      chip from md only (my reading: the practice bar didn't fit a phone with the mailbox's slot).
      Measured: 320, 360, 390, 424, 768, and 1280 px, Chromium and WebKit, the practice and the
      testnet game, with "999.9B", "$WORD (~$1.2K USD)", the longest page title, and a 36 px slot
      for the mailbox button with "9+": nothing off the edge, nothing overlapping.
    - **The mailbox (chosen).** M-B: our own drawn mailbox, whose flag stands up while something
      waits, drawn facing left so the count never covers the flag. B-A: the count in ink with a
      paper figure (ink is "on"; candy stays for spending). C-A: the count is only what is new (a
      gift not opened, a note not read, a to-do that came since the mailbox was last opened); no
      count while it isn't known, never 0; "9+". P-A: a panel that drops from the bar on a
      computer, the game's sheet on a phone. One mailbox, never two kinds of mail: pack envelopes
      are in it, with three groups, a gift, to do (worked out live, never stored), and notes (the
      reminders' own messages, kept). A note is never a "letter", mail never "post".
    - **Part 2, the mailbox with its to-dos (built; `components/game/inbox/`).** The code says
      "inbox": `mail` and `lib/mailbox` were taken. To do is worked out from the game as it is
      (`inbox.ts` `todosOf`, pure): mail to open (`pendingReveals`, Open), today's free letter
      (as Today's letters card decides it, Pull), the words to wake (exactly Wake all's words,
      asleep first, one row and one button, through `useWake`), an unfinished ascension try
      (Finish, the ascend sheet), and shares the keeper missed (the Earnings sheet). The count is
      `newCount`: a thing's key and its count against what this browser saw when the mailbox was
      last opened, so more mail is new by the pieces that came, and a sleepy word that falls
      asleep is new again; opening the mailbox (the panel or the sheet) clears it and the list
      stays. The record is kept in the browser by network and wallet (`seenKey`), and a lost
      record shows everything new once. It follows the list whenever the list is known, not only
      when the mailbox opens (`pruneSeen`): mail opened from Today, or a word woken on its card,
      is forgotten, so when it comes back it is new (the advisor caught it before the merge).
      Today's free letter is unknown in the chain game until the free-letter count is read, so a
      player who has had all ten never sees "1 new" for it while the count loads. The same for the
      waiting packs and the shares, which the chain store reads on their own after the page loads
      (`mailKnown`, `sharesKnown`): while a source isn't known, its row is left out and the record
      leaves its key alone (`heldBy`), or every reload would count it new again; once a source has
      been known for the wallet, its last count stands while it is read again (the linked wallets
      arrive and its query starts over), so the row never vanishes and comes back new; and the record is
      tied to the wallet it was read for, so a wallet switch never writes one wallet's record as
      another's (both Bugbot on #371). A write that changes nothing is never made (`sameSeen`), and
      every write starts from the tab's newest record: an open mailbox marked what it showed as
      seen, the write woke it, and it marked it again, so it rewrote its record and re-rendered
      the game for as long as it stayed open (shipped in #371; found while building gifts;
      `tests/inbox-open.test.tsx`). My reading: the flag stands up while something NEW
      waits, so it goes down once the player has looked, as a real mailbox's flag does. When
      something arrives while the page is open, the flag goes up or waves once (`.ib-arrive`):
      never on the page's first count, never a loop, nothing under reduced motion. The panel
      closes on Escape (focus back to the button), a click outside it, another page, or a sheet
      opening; every row's button closes it first. Today's "Your next steps" stays: it
      suggests, and the mailbox lists what waits.
    - **Part 3, notes (built; `lib/inbox/notes.ts`, `lib/db/gameNotes.ts`, table `game_notes`,
      migration 0024, `/api/inbox/notes`).** News about a player's things, kept so they can read
      it in the game: the reminders write them as one more channel, for the kinds that are news
      (`KEPT_KINDS`: a sale, a payday, a bounty share, the deal alert, and a jackpot win to one
      account; a set's moments to everyone, "all"), and never sleep or today's letter, which the
      To do says as they are. Written once, by the sender's own id for the event, whatever else
      is armed (`notifyPlayers` keeps it before it pushes). A note newly kept has reached its
      player: the deal alert's once-a-week marks are then kept, where a note that didn't count
      would have had them given back and the same deal kept again the next day under the next
      day's id (Bugbot on #373). **A note follows "What to tell me"** (my
      reading of the written rule that a choice covers every channel): a player's own note is
      kept only while they keep its kind on, and a note to everyone is left out, when read, for
      a player who turned its kind off. **Kept by build** (the network and the Words contract),
      so a redeploy's old notes stop showing by themselves (docs/next-redeploy.md). **Reading is
      unsigned** (any visitor can ask for any wallet's notes), so a note says only what anyone
      could work out from the chain or what every player is told; rate-limited by IP. The game
      asks on load, every five minutes, and when the tab comes back; a failed read keeps the last
      good list, and with none the mailbox says it couldn't read the notes and offers Try again,
      never "no notes"; the count goes on with the to-dos alone. No table (before the migration
      runs) is a true empty list: nothing was ever kept. `scripts/notes-db-check.ts` proves the
      SQL on a throwaway local Postgres.
    - **Part 4, gifts and the console (built; `lib/inbox/gifts.ts`, `lib/db/gifts.ts`, table
      `gift_faces`, migration 0025, `/api/admin/inbox`, `/api/inbox/gifts`, the Broadcast tab's
      "Mailbox: send to every player").** From the console, gated on the server like Players and
      typed-to-confirm: a note to everyone ("news", for 30 days), or a note and a card face to every
      ACTIVE profile (A-A: a wallet the game saw in the last 30 days, grouped by profile with the
      strict link read; the sightings are unsigned, so the worst a forged one gives is a free face
      to a wallet that asked for nothing), in ONE transaction, once per send id (a second press of
      Send keeps nothing). The tab shows the active count from the same query the send uses.
      **What can be given** (my reading): a face the game sells (`SHOP_SCENES`) that the Shop
      doesn't list now; a listed face is refused, read fresh at the send, so a gift never stands
      beside a Buy and Outer Space, a limited edition, is never given away. (Amended by #81: a
      face that is only ever given, `GIFT_SCENES`, can always be given, and the Bookshelf, which
      opens by words now, no longer can.) **G-A:** the face is
      the profile's from the send, kept by network (a test reset doesn't take a gift back; the
      redeploy list says so); opening is ceremony in the browser, an "opened" mark beside the seen
      record, and a gift stays in the count until it is opened. **Every reader of "does this
      profile have this face" asks both** the wardrobe and the gifts: the server's save check
      (`lib/shop/owned` `facesOf`) and the game's `useShopScenes`, which is known only once the
      gifts are read (a saved gifted face keeps showing while they can't be), so a gifted face is
      "have" wherever Buy is asked. In the mailbox a gift is a sealed row (the pack's envelope with
      nothing in its window: no new art), and Open shows the face on the player's word with "Put
      it on WORD" and "Choose a word" (the Shop view's own `OnWord` and `PutOn`). A gift is read
      by the profile's account AND every one of its wallets, with a strict link read: it is kept
      under the account a wallet had when it was sent, so a wallet that joins a profile later
      brings its gift, and a failed link read is "unknown", never "none" (both Bugbot on #376).
      While the gifts read is on its way the Shop says "checking", never "unknown"
      (`shopScenesFrom`, pure, tested loading, empty, and failed). **A note from the game wears
      the game's mark** (logo A's tile, with the letters' eyes), every kind of note names its own
      picture (`NOTE_ICON` is a record of every kind), and coins mean $WORD only (a sale, a
      payday): the owner's first test note fell back to the coins ("why on earth is this the
      accompanying icon?!"). A note's time stands on its title's line, at the right, in the card's
      serif (a fact), short ("15 min ago"): under the words, in their size and grey, it read as
      their last line (the owner: "too close to the message text"). **A send can be deleted** (the owner, 2026-11-28: "make it so I can
      delete sent mailbox messages? in case there's a typo or mistake or something"): the tab
      lists what was sent on this build (`sentMailings`: one line a send, to whom, and how many
      of a gift's faces are still given), and each line deletes it, typed-to-confirm, in one
      transaction (`deleteMailing`): its notes leave every mailbox at the game's next read
      (within five minutes). A gift's faces stay given unless "take the face back" is chosen (my
      reading: a typo is no reason to take a face back; the wrong face is). Only the owner's
      sends (`mail-…` ids of kind news or gift): a reminder's note can't be deleted there. No reminder kind
      for gifts yet, no sound, no motion (still his: whether one is on by default, and which face
      to send first). `scripts/gifts-db-check.ts` proves the SQL.
    - **Gifts (chosen, to build after).** G-A: a gift face is the player's when it is sent; opening
      is the ceremony, as with a pack's envelope, so a lost browser never loses a face. A-A: "active"
      is a profile that connected in the last 30 days (the wallet sightings, unsigned and per
      wallet, so grouped by profile first), taken when he sends, once per profile. Still his: which
      face to send first, and whether a "Gifts from the game" reminder kind is on by default.

78. **The prices follow $WORD every five minutes: as close to real time as the contracts allow.**
    (starl3xx, 2026-11-28: "lexigotchi WORD → USD price should be as close to real-time as we can
    get because the entire economy is based on USD price".) What was found: the price keeper ran
    only in the daily keeper pass, moved a price only past 5% drift, read GeckoTerminal alone, and
    had never run at all (no `PRICE_KEEPER_PRIVATE_KEY` in production; `lastRepegAt` 0 on every
    Sepolia contract), so a $1 pack cost $1.086 that day. Let's Have A Word's 15-minute oracle
    pushes a market cap for its free-guess tier, not prices, so there was nothing to reuse.
    - **Every five minutes** (`/api/cron/repeg`), the floor the contracts set (`REPEG_COOLDOWN`).
      Faster would need new contracts; so would a purchase that names a maximum price (a player
      pays what the contract holds when the transaction lands).
    - **A 1% drift threshold** (was 5%), the contract's 20% per move, and **a rolling 25% a day**
      from the price 24 hours before (the oldest `Repegged` of the day). At one move every five
      minutes, 20% a move alone would let a pushed or broken price compound about 9× in an hour, and
      the pool is thin ($WORD side about $13.6K): tighter tracking is also easier to push, which the
      day cap bounds.
    - **The price is read onchain and checked.** The WORD/WETH Uniswap v4 pool's own price times
      Chainlink's ETH/USD on Base mainnet (`lib/oracle/onchainWordPrice`). GeckoTerminal's price is
      the last trade's ratio times the ETH price it saw then ($WORD trades a few times a day: that
      day it had ETH at $1,645.71 while Chainlink read $1,638.87), so it lags every ETH move between
      trades. It stays as the cross-check (within 5%) and the pool's depth; with only one source, or
      when they disagree, nothing moves.
    - **One runner, its own key.** `repeg` left the daily keeper's defaults (two runners would race
      one nonce), and the key is never the owner's or the keeper's. It skips a contract inside its
      cooldown and simulates before sending. The game re-reads the prices every minute, and the
      dollar figures' live price every minute (was five).
    - **Owner steps** (`docs/next-redeploy.md`): a new hot key, funded, in Vercel (Production only),
      and its address as `PRICE_KEEPER` at the 2026-12-01 deploy.
    - **Proved on an Anvil fork** (`scripts/repeg-fork-check.ts`): it moves, a second run inside five
      minutes sends nothing, and a 30% fall in $WORD closes 20% a run and stops at the day's 25%.

    **Two fixes after review (Bugbot on #368):** a move lands some seconds after its run starts, so
    the next run began just before that contract's cooldown ended and every contract moved only
    every other run (ten minutes, not five). A cooldown that ends within 40 s is now waited for in
    the same run (`COOLDOWN_WAIT_S`; the route may take 120 s); the wait drifts a few seconds a run
    and, past 40 s, skips one run and starts again on time. And GeckoTerminal's reader keeps its
    last good answer, however old, when a refresh fails: it now counts as the cross-check only
    when under two minutes old, else DexScreener is asked.

79. **A large card outside the game watches the mouse, and this is a standing rule.** (starl3xx,
    2026-11-28: "the card on the landing page at https://lexigotchi.fun and anywhere else the cards
    are featured outside the main game in a large format need to have the letter characters' eyes
    be responsive to the user's mouse", and "make sure this is saved as a rule moving forward so
    that it never gets dropped or lost again".) He had done it on the collab pitch page; the audit
    found two more cards that stared ahead.
    - **Where:** the landing page's hero card and a word's share page (`/s/{word}`) now pass
      SceneFrame's `watch`; the collab pitch page and a token's live card (`/w/{id}`) already did,
      and a letter's live page (`/l/{id}`) follows the mouse on its own (`useGaze`).
    - **What it is:** the collab page's behaviour, measured on the live site before the change: the
      eyes follow while a mouse is over the letters, and rest when it is elsewhere on the card or
      off it. Only the eyes: nothing on these cards can be pressed. A phone has no pointer, so
      nothing changes there. It stops under reduced motion and while the card is off screen, as
      the game's own does.
    - **The rule:** any card front drawn on a page outside the game passes `watch` (or `onWord`
      where its word is a button), unless it is drawn still on purpose (`animated={false}`).
      `tests/watching-cards.test.ts` reads every visitor page and fails on a card without it, and
      fails if it finds none of the four it knows, so an empty search can't pass. CLAUDE.md says
      the same.
    - **Not covered, each its own choice:** the earnings page (`/e/{token}`) shows its card as a
      picture, not a live card; the landing page's loose letters (HEYOO, the large W, the step
      pictures) are not cards; and inside the game, an opened word's card, the celebration, a Shop
      item's view, and the jackpot winner's card do not follow the mouse (the Today stage does).
      (Part 2 answers the last two.)

    **Part 2, the same day: the cards in the game, and HEYOO.** (starl3xx: "HEYOO on the landing
    page should do it", and of the cards in the game, "they should, if the card is big enough;
    whatever you decide that threshold should be".)
    - **The cards:** an opened word (in its case too), the face picker, a celebration (a word
      bought on the Market stands on its card), a Shop item or a gift shown on a word, and the
      jackpot winner's card pass `watch`. A claimed word celebrates as the word alone, no card,
      and watches too (TileWord's new `watch`), as HEYOO does.
    - **HEYOO:** the landing page's closing call, at both of its sizes, and the collab page's same
      closing call.
    - **Big enough is a letter at least 44 px wide** (`GAZE_MIN_TILE_PX`, in `useGaze`, so it is
      one rule for every card and word that watches). A pupil travels 5.5 of the letter's 240
      units at full look, so a 44 px letter moves it one whole pixel; a smaller one would move it
      less than a pixel, which nobody sees. It is the letter's size, not the card's, because that
      is what the eye is drawn at (a five-letter word's card passes from about 293 px wide).
      Measured in the game at 768, 1024, and 1440 px wide: Today's letters 52 to 75 px, an opened
      word's 77, the face picker's 77, the jackpot winner's 46 to 47, a bought word's 77, a claimed
      word's 54. The Bag's thumbnails (34 to 50 px) stay still pictures, as they were (only the
      card in focus moves), and never watch.
    - **Checked in a browser** with a real mouse, motion on, in Chromium and WebKit: every one of
      them follows and lets go; the landing card squeezed to 250 px (37 px letters) does not. A
      Shop item and a gift were not seen (the practice game has no Shop); they draw the same card.
    - **The rule now covers the whole app:** `tests/watching-cards.test.ts` reads every card front
      in `src` (a thumbnail, a still card, and the empty stage excepted) and both HEYOOs.
    - **Still not covered:** the earnings page's picture, the landing page's large W and its step
      pictures, and the ascend sheet's word (a word alone, not a card).

80. **Dollar figures beside $WORD amounts, in the test game too: "≈$1.00 at current $WORD price."**
    (starl3xx, 2026-11-29: "now we should be able to show 'real' WORD → USD conversions throughout
    the app, even though it's on testnet, right? obviously it should still say test $WORD and
    stuff"; then the label "≈$1.00 at current $WORD price", and the scope "also add dollars to
    list 1–5 (on mainnet too)".) Since #78 the price keeper holds every game price to its USD
    target at the real $WORD price, so a pack's 3.9M test $WORD is what $1 of real $WORD buys. The
    figure says what an amount is at that price. It never says test $WORD has a value.
    - **One rule, `lib/usdFigure`:** "≈$X" (`fmtUsdShort`; under a cent is "<$0.01"), and NO
      figure without the oracle's LIVE price (the cell starts at June's constant: `setLiveWordUsd`
      now records the read time, `liveWordPrice`) or with one over ten minutes old. The game's
      `usdApprox` / `wordAndUsd` / `UsdNote` / `UsdLine` / `UsdFig` draw it.
    - **The words are on the screen, never only in a title** (a phone and a mini-app host show no
      title): a figure carries "at current $WORD price" itself (`UsdLine`: "≈$0.25 at current $WORD
      price", no lead words and no period: starl3xx, 2026-11-29, "we probably don't need the
      'That's' and the period at the end"), or the view shows `UsdNote` once ("Dollar figures (≈)
      are at current $WORD price.") for figures shown short.
    - **The unit stays "test $WORD" in the test game** (`isTestWord`, `wordUnit`: the old
      `showsUsd` answered the unit question and the dollar question at once, and is gone). Your
      $WORD's test balance keeps "Your real $WORD stays on Base. It doesn’t count in the test
      game." under its figure: a dollar figure beside test $WORD is what made a tester expect
      their real $WORD to count (#46).
    - **Where:** the top bar from lg ("test $WORD (≈$15)"; the real game keeps the owner's
      "$WORD (~$15 USD)"), Your $WORD, Today's pots (the test game's "≈$X" under the row's note;
      the real game keeps "about $X", #46), Mint's pack, Spell's claim fee, the word sheet's roll,
      ascension, and waking costs, the roll and ascend sheets, the word view's facts and each
      Dictionary entry's claim fee and sale price (not in a set's compact box), the Market's
      listings, sales, and your own listings, cost to make, the cheat sheet, the earnings total,
      the purchase receipts, and the pack mail.
    - **Left as they were:** the real-token screens inside the test build (the $WORD page, Let’s
      Have A Word, the swap, Buy real $WORD), and everything outside the game (share pictures and
      posts, Telegram, email, reminders: docs/messaging.md).
    - **The jackpot and the bounty on their own pages too** (starl3xx, 2026-11-29: "yes add them to
      the jackpot and bounty pages too"; the guide had allowed a jackpot dollar figure only on
      Today's tiles): under each pot, "≈$X at current $WORD price" (`UsdLine`), only once
      the pots are read, and the pot names its unit ("test $WORD" in the test game).
    - **The figure is GeckoTerminal's** (the game's oracle), and the price keeper pegs to the pool
      times Chainlink, checked against GeckoTerminal within 5%: so a pack reads about $0.97 to
      $1.03, and no test pins "$1.00".

81. **Nine card faces, redrawn and new; a ribbon in one piece; faces open as you spell.** (starl3xx,
    2026-11-28, after one long review of every face: "ship it!". And of where they go: "when we do
    update these faces, they need to be updated everywhere, including the game, the website landing
    page, the collab page, the share images, and shared/downloaded videos. We just need to be
    comprehensive about where we introduce these new cards: completely comprehensive".) Each face
    was locked by him as a final design ("lock it in", "is locked!", "is perfect; lock it in").
    Built in three stages on one branch.
    - **Five faces the game had are redrawn, each on its own layout** (every big outline where it
      was, so a word stands where it stood):
      - **The Stage** (`stage`). His note on the first Stage: "the proportions on the stage and
        all that are really good but it still looks relatively inelegant. The tassels on the
        things holding back the curtains are just squares basically". Four versions, and what he
        said of each is why it is as it is: no nails and the boards' ends in a pattern ("I like
        the fact that the floorboards are staggered ... I think the stagger could be a pattern");
        no cornice ("the top of the cards starts with those red curtains"); a wider beam; the
        spotlight's oval on the floor back ("I miss that"), and ruled ("can we see the light on
        the floor on stage as lines rather than a filled oval? similar to the shadows").
      - **The Trophy Case** (`trophy`). The prizes are modelled as an engraver models metal and
        ribbon, the wall is buttoned cloth, the shelves have moulded edges. His three notes on
        the first version: five lights under the overhead shelf, one over each letter; each
        rosette on a stand; the wall a slightly deeper green.
      - **Spring** (`spring`). The same hill, sun, clouds, boughs, and far hills, each drawn in
        line: a ruled sky, billowing clouds, branches with bark and blossom, grass and daisies
        up the slope.
      - **Outer Space** (`space`). The same little world, moon, comet, and ringed planet, with
        craters as hollows and globes rounded by line. Then the sky rebalanced: "get rid of the
        three stars in the top-left corner. Move the moon Farther to the left ... Center the
        shooting star ... Figure out a place to put the Big Dipper that makes it look more
        balanced".
      - **The Bookshelf** (`bookshelf`). Bound books, a globe on a turned stand, moulded shelf
        fronts. Two rulings of his stand: "no books behind the word" and "zero books on the
        middle shelf".
    - **Four faces are new.** Their ids are forever (share links and saved picks carry them).
      - **Sea Floor** (`seafloor`). His own draft, drawn on the card's measures: a bank of pale
        sand seen from a little above, kelp at the sides, shafts of light, and only water and
        light behind the word.
      - **The Marquee** (`marquee`). A theater's sign set with bulbs, on a brick wall at night.
        Five passes. The wall runs off all four sides ("It should just be the flat building face
        all the way down"; "It should just continue up like it's going past the border"), the
        windows' lights are out ("it should be like a muted blue (like the lights are out)"),
        the brick is dark ("so the marquee is more prominent"), and the ledge meets the board
        and is drawn in perspective ("the floor doesn't meet the back again... and it doesn't
        have perspective"). It is a dark face ("dark face for marquee is good").
      - **Night Rooftop** (`rooftop`). A city roof under a string of lights, a skyline and a
        water tower at the sides, the word in a pool of lamp light. A dark face.
      - **Holidays 2026** (`holidays2026`). "A rug by the fire": a wide brick hearth behind the
        word, a mantel and a garland above, a tree and a window with snow beside. Four versions:
        one fire in the middle ("the fire shouldn't go all the way to the edges of the
        fireplace"), each flame drawn once ("the doubled up flames look like a mistake").
    - **Each drawing is held to the picture he approved.** `tests/face-pins.test.ts` pins
      `cardArt(id, "Rare")` for the nine to a SHA-256 and a length, character for character. A
      drawing changes only on his word, with its pin in the same commit. The art is one file a
      face (`lib/cardArt/faces/`), on a larger kit (`kit.ts`) and shared measures
      (`faceParts.ts`); the five old drawings are deleted.
    - **Who has which face: his plan, verbatim** (updated the same day): "Account creation:
      Stock (light), Stock (dark) / Unlocked at 3 words spelled: Stage, Bookshelf, Writer's desk
      / Unlocked at 5 words spelled: Bedtime, Spring, Winter hill / Unlocked at 10 word spelled:
      Trophy case, Marquee / Shop ($5 USDC each): Outer space, Sea floor, Night rooftop, Zen
      garden, Synthwave / Given to everyone for free (airdrop/airmail)... to be sent after
      Sepolia redeploy on Tuesday: Holidays 2026". Five of those faces do not exist yet
      (Writer's desk, Bedtime, Winter hill, Zen garden, Synthwave): nothing was built for them.
      So, in `lib/scenes.ts`: every player has the two stock faces (`FREE_SCENES`); the Stage
      and the Bookshelf open at 3 words spelled, Spring at 5, the Trophy Case and the Marquee at
      10 (`SCENE_WORDS`); Outer Space, the Sea Floor, and Night Rooftop are the Shop's
      (`SHOP_SCENES`); Holidays 2026 is only ever given (`GIFT_SCENES`, a class of its own: no
      Shop item can grant it, and the console can always give it). **Before this, the Stage was
      free, the Trophy Case and Spring opened at 3 words ever held, and the Bookshelf was a Shop
      face that was never listed.** A pick the player can no longer use is kept and drawn as
      the stock card until they reach its count.
    - **"bought words shouldn't count."** The count was every word ever held. It is now the
      words the player SPELLED: the claims that name one of their profile's wallets as the
      claimer, each word once. A word they spelled still counts after it is dissolved or sold
      (his earlier ruling, 2026-11-24: "unlock should stay open after 3 words, even if one is
      dissolved"); a bought or sent word never does. The chain game takes it from the `Claimed`
      scan the words read already makes (no second scan); the practice game keeps its own
      count. It is read from the network's current Words contract, so a redeploy starts
      everyone at zero.
    - **Not done here, each on his word:** listing the Sea Floor and Night Rooftop in the Shop
      (an owner transaction), and sending Holidays 2026 (from the console, after Tuesday's
      redeploy). Until then nobody has those three, no picker shows them, and nothing a player
      reads names Holidays 2026 or says the other two can be bought: the player docs describe
      what a player can get today, and `tests/faces-not-out-yet.test.ts` fails on a docs page,
      the cheat sheet, the intro, the website, or a reminder that names one of the three.
      `docs/next-redeploy.md` has the steps.
    - **L2, the shadow on a crest.** Of Spring: "the shadows shouldn't go above the arc. There's
      nothing for the shadow to land on."; and "It's the same for anything else that's curved,
      like the outer space one". On a face where the ground's top edge is the very line the
      shoes rest on, with sky behind it, only the four of the shadow's seven lines at or below
      that line are drawn (`tileShapes` `SHADOW_LINES_CREST`, `shadowLines(crest)`). Which lines
      are drawn, never a clip. The faces are NAMED (`CREST_SCENES`: Spring, Outer Space), never
      worked out from the curve: a bridge's deck curves too, and its floor runs on behind the
      feet. All three renderers of a front ask the one list: the game, the server's pictures,
      and the share video.
    - **L3, the ribbon is one piece.** "make it so that the ribbon is actually connected to the
      part underneath (rather than just floating on top ...)", and "the flags under the ribbon
      should *always* be slightly higher than the card's border, in every size". The band turns
      back into each flag at a fold (a dark triangle with no outline of its own), its corners
      are a little round, and a gap is always left under the flags: never under 0.3% of the
      card's width. Measured in the game, the smallest gap was -0.80 px before (the flags were
      cut by the card's edge on a card 352 px wide) and is 1.86 px now (1.61 in WebKit). The
      band is slimmer by exactly what it was raised, so its top edge did not move (within 0.03
      px at five widths) and no face lost room under it. On the server's pictures the gap is 3
      to 6 px at the six widths a route draws.
    - **L4, the diamonds and the mark.** "The colors of these seem arbitrary to me ... a dark
      gray or a slate gray"; of two shown he chose the graphite, `#3a3734`, on every card
      (`RIBBON_DIAMOND`). The rarity's ink is for the lettering; a `CardLook` has no `accent`
      any more (only a collab look has one, for the line round its seal). And "too low on some
      of the renderings ... not centered vertically with the text"; the rarity's icon "always
      needs to be lined up vertically with the rarity itself". The diamonds and the mark now
      stand on the lettering's baseline and are moved to the capitals' middle. Worst case
      before: a diamond 0.91 px low on a card 610 px wide and 0.45 px high on one 352 px wide.
      After, in two engines on cards 352 to 1200 px wide: within 0.06 px. On the server's
      pictures: within 0.13 px for a diamond (it was up to 0.83).
    - **Three lessons, each of which cost hours.**
      1. *The server's renderer draws an inherited opacity as 1.* A `stroke-opacity` or
         `fill-opacity` that a shape only inherits from its `<g>` is drawn solid by resvg
         through next/og: the Marquee's glow came out as a cream block in the share picture. An
         opacity goes on the element itself. And a new face is run through the server's
         renderer and compared with the browser BEFORE it is called final.
      2. *A small mark is lined up with lettering from the baseline, by the capitals' height,*
         never centred on the text's box: a browser rounds a font's box to whole pixels,
         differently at every size.
      3. *The server's renderer rounds each line's baseline to a whole pixel.* Text centred by
         its box lands up to half a pixel off, and two runs of text in one row can stand a
         pixel apart. So a mark is placed from a line of a known height
         (`ribbonCapsMiddle`), and drawn inside an SVG of its own: a layout position is whole
         pixels, a shape inside an SVG is not.
    - **`CARD_LOOK` is 20**, raised once for all of it: every front's picture changes (the
      ribbon), five faces are new drawings, and four addresses are new. **`COLLECTION_ART_LOOK`
      is 2**, because the Words collection's banner pictures three cards. Three of its four new
      files are the same bytes as look 1's; only the Words banner differs. No deployed contract
      has a `contractURI` yet, so nothing holds look 1's addresses and nothing more is owed.
      Look 1's four files are left in the folder for the owner's word (a deletion).
      `EARNINGS_CARD_LOOK`, `LETTER_LOOK`, `SITE_CARD_LOOK`, and `DOCS_CARD_LOOK` stay.
    - **A rule changed: a face's shape count.** `tests/scenes.test.tsx` held every face under 400
      shapes. Four locked drawings are over (the Bookshelf 602, Holidays 2026 602, the Trophy
      Case 510, Spring 488). The drawings were not touched: the two stock faces and the frame
      keep the 400, and each of the nine is held to its approved picture's own count. A face
      is one still picture shown as an image, so its shapes cost one drawing, never a page of
      elements. The owner has been told. Nothing was trimmed for weight either: a word's share
      page carries its face's picture twice, and its HTML goes from about 88 KB to about 210 KB
      for the Stage (12 KB to 34 KB gzipped; 56 KB gzipped for Holidays 2026). Accepted for now.
    - **Readings of ours, his to change.** The practice game's four starter words count as
      spelled (so the Stage and the Bookshelf are open there, and Spring is one word away). A
      face that opens by words is not shown to a player short of the words while only the gifts
      read is unknown (showing it would hand the Stage to everyone under 3 words whenever that
      read is slow). The picker names the next count only, and each locked tile its own. The
      console's Broadcast tab offers the gift-only face always, and a Shop face only while the
      Shop doesn't list it (#77); the Bookshelf can no longer be given, and one given before
      stays its profile's. The picker's lines for the new faces, and the docs' words for each
      face, are ours.
    - **Every surface.** The game and the practice game; the landing page's and the collab
      page's cards (they draw the game's own card, on the Stage); a word's share page and every
      picture of a card the server draws (X, 3:2, saved, the front alone, the front without
      letters for the video, the square for a marketplace, the earnings picture, the house card
      HEYOO); the share video's living front; the Words collection's banner; the player docs
      (`showcase-and-swap`, the FAQ) and four of their screenshots (Today, the Bag's cards, a
      word being shared, the earnings sheet: the share shot shows the Bookshelf, since Spring
      is locked for the practice player); `GAME_DOCUMENTATION.md`; these notes. Nothing else
      stated the old rule: the cheat sheet, the intro, the landing page, the reminders, the
      emails, the bot's posts, and a word's token metadata say nothing about how a face is got.
    - **Seen and not seen.** Seen, on a local server with no database: the server's picture of
      a front on all eleven faces (the Marquee's glow, and the feet on Spring and Outer Space,
      at full size), the X and 3:2 pictures, a saved picture, the front without letters, the
      back, the square, HEYOO, a letter's own picture, and the earnings picture (from a token
      signed with a throwaway local key); a word's share page, the landing page, and the collab
      page at 390, 768, and 1280 px in Chromium (every card with the folds and graphite
      diamonds, read from the page as well as looked at); the practice game's Today, a word on
      the Stage, and the picker at 390 and 1280 px; the ribbon measured in Chromium and WebKit on 24
      cards each, and on the server's pictures at six widths in five rarities; the crest shadow
      in both engines on Spring and Outer Space, and on the video's living front (drawn, not
      encoded); the console's Broadcast tab listing the four faces it can give and the Sets
      tab's collab preview (both with the route's answer put in by the browser, since there was
      no database: the list itself came from the branch's own `giftableFaces`). The checks in
      the running game (every face in two engines, the card's light on each face, the cost at
      rest, a face change, an encoded video) are the next part. Not seen: a real phone, a real
      wallet on the test network,
      the chain game's count against a real wallet's claims, a Shop purchase of a face, a gift
      arriving in a mailbox, and a token's live card (`/w/{tokenId}`: it draws the same front
      on Stock (light), and it needs a chain read a local server can't make).
    - **The checks in the running game, and what was fixed for them** (2026-11-29; headless
      Chromium and WebKit on the practice game, no chain, no database, no real phone). Every
      face was looked at on a word's share page, on Today, and on an opened word, at 390 and
      1280 px in both engines: the art fills the window, the feet stand where each drawing
      means them to, and WebKit draws everything Chromium draws. The server's picture of each
      front was laid on the game's card at the same size: the same art in the same place. A
      real share video was encoded by the game's own button in headless Chromium (H.264, 1280
      by 720, 180 frames), on the Sea Floor and on Outer Space, and its frames were looked at:
      the new face, the ribbon in one piece, living letters, the back. **No new face costs more
      than Stock (light), at rest or under a moving pointer, in either engine** (Today, an awake
      Common word, three runs a face, on a local development build). Two things were fixed, and
      a third was tried and left as it is:
      1. *A shadow above the arc during a face change.* On a change AWAY from a crest face
         every letter got its whole shadow at once, while it still stood on the old ground, so
         the three upper lines stood in the sky until the new face had slid over the letter.
         While a change is in flight the card now asks both faces: a crest's shadow if the new
         face or the old one still drawn under it is a crest (`SceneFrame`, from the old face
         it already keeps; no new timer), in the picker's slide and in the plain fade. Held
         frames in both engines, Outer Space to Stock (dark) and Spring to the Marquee: four
         lines at every held time, seven after. At the end, in WebKit, nothing differs but a
         strip four pixels high under the feet, where the three lines arrive. Chromium also
         redraws a few pixels of the art when a change ends (at most 11 of them by more than
         32 of 255), as it did before this.
      2. *The picker's Done.* From three rows of faces (nine or more) the sheet's lower edge
         cut the Done button on a computer. `Sheet` has a `foot` now: what stays in view under
         the body, the title bar's mirror (paper and one rule, no shadow). The body is still
         the sheet's one scroller, so the card and the faces scroll together as before. The
         other reading, only the faces scrolling under a card held still, leaves the faces a
         window 96 px tall at 1280 by 720, under one row of them. Checked with 7 and with 11
         faces at 390 by 844, 768 by 1024, 1280 by 720, and 1280 by 900 in both engines.
      3. *Spring's band of light was tried in the pale class, and stays in the middle one.*
         Held over Spring's sky the band is nearly gone (a strength of 0.89, against 2.06 for
         the same place on Stock (light), whose sky is as pale). Two tests were set, and both
         had to hold. The first, the sky: at the pale class's 0.79 it reads as it should (1.96,
         between Stock (dark)'s 1.52 and the Trophy Case's 3.07), and the largest change to any
         one pixel of the card is 82 of 255 in WebKit and 83 in Chromium. The limit set was 76,
         Stock (light)'s on an earlier run; in this run Stock (light) itself reads the same 82
         and 83. So by the letter the first test missed, and like for like it tied. The second
         did not hold: the same lines are stronger on the green hill and the blossom boughs
         (4.2 to 4.5) than on the Trophy Case's wall (4.1 at its strongest in WebKit, 4.0 in
         Chromium), the strongest face measured, and they stripe the boughs' dark bark. Only
         the white ink (a Common word) was looked at.
      **Seen and left for the owner:** asleep, Night Rooftop and the Marquee fade to a lighter
      grey than Stock (dark) does (their lightest places 186 and 176 of 255, against 168), so
      they stop reading as dark faces, while Outer Space stays darker; the turn button on Today
      and on an opened word covers the right end of Outer Space's ring; the server's ribbon is
      plainer than the game's (flat flags, no fine inner line: so it was before this build);
      and on the two crest faces the server's letters stand 1 px (Spring) and 2 px (Outer
      Space) of 1200 left of the game's.

82. **The Marquee's frame is a truer red.** (starl3xx, 2026-11-29, of the live face: "I wish that
    the border of the top part of the marquee was more of a true red. I understand that we need to
    have a little bit of desaturation for the palette that we're going for but it doesn't look red
    enough to me".) Shown three reds beside the live one on a review page, he chose the first:
    "N2-A is much better, yeah". It is the first change to one of the nine locked faces (#81).
    - **What changed.** Three colour uses in `lib/cardArt/faces/marquee.ts`, and nothing else in
      the drawing. The frame round the sign and the small half-disc at the heart of the crest go
      from the house red, `#a9564f`, to a red of the frame's own, `#bc362f` (`frameRed`). The
      frame's two lit strokes (along its left side and top, and down its right side) go from the
      house's lit tint, `#c98278`, to `#d8756b` (`frameLite`). Their widths and opacities, the
      shade and the ruled lines over the frame, the rope, the bulbs, and every shape's place are
      as they were. The lit tint had no other use in that file, so its constant is gone from it.
    - **What did not.** The tint on a brick here and there keeps the house red (the wall was not
      asked about). So do the Stage's curtains and the Holidays 2026 room, which have the same
      house red in their own files: he asked about the Marquee's frame only. The gold, the letter
      board, the ledge, the windows, and the glow on the wall are as they were. The Marquee is
      still a dark face, opens at 10 words spelled, and keeps its id.
    - **The fingerprint.** `sha256(cardArt("marquee", "Rare"))` is
      `59d6538cafd66dd85b79916bc3bf1b4d37c1bf69b634a47f26973e1470f7462f`, the picture he chose,
      character for character; it was `347e1018d241a2b347461bfdc3cf11501057fc112337903364eb7bcd48e2e84a`.
      Its length is 51,259, as before: each new colour is as long as the one it replaced.
      `tests/face-pins.test.ts` holds the new pin, changed in the same commit as the drawing.
    - **`CARD_LOOK` is 21.** The front's picture changes for a word on the Marquee and for no
      other word, and every card picture gets a new address all the same. `COLLECTION_ART_LOOK`
      stays 2: the Words banner's three cards stand on Stock (light), and `npm run brand:art`
      left all four of that look's files byte for byte as they were. That look's recorded source
      in `tests/collection-art.test.tsx` names the card look, so its line is corrected, as the
      test's own message says to do when no file changed. `EARNINGS_CARD_LOOK`, `LETTER_LOOK`,
      `SITE_CARD_LOOK`, and `DOCS_CARD_LOOK` stay.
    - **No other picture shows the Marquee.** `npm run docs:art` left the docs' pictures as they
      were (none draws a card face). No docs screenshot pictures it: the practice player has 4
      words spelled and the Marquee opens at 10, and the shots show Stock (light) and the
      Bookshelf. The landing page's and the collab page's cards stand on the Stage. A word's NFT
      wears Stock (light). The player docs say only that the Marquee "puts it up in lights, on a
      theater's sign at night", which is as true as it was.
    - **Seen and not seen.** Seen: the new fingerprint from the code, and one picture of a front
      on the Marquee drawn through the server's renderer by a script (1200 by 675, no server):
      the frame and the crest's half-disc are red, the glow on the wall is soft, and nothing
      looks out of place. No picture of the old red was drawn to lay beside it. Not seen: the
      game in a browser (Chromium or WebKit), the picker's tile, an asleep word on the Marquee,
      a share video, a saved or 3:2 picture, and a real phone. All of them draw this one
      picture, which is why the fingerprint is the proof.
83. **The share video turns the card in front of the engraved table, light or dark, as the player
    chooses.** (starl3xx, 2026-11-29, of a player's GIZMO video on X: "I wish the background on the
    video had subtle linework/texture like the static images do... and that users could choose
    light or dark background when they share them".) Chosen over two rounds on a review page of
    videos made by the game's own code.
    - **The drawing is the link picture's own** (`lib/cardArt/table` `tableArt`, one function for
      both; `lib/cardArt/videoGround`). The first round fitted the woven bands to the frame as
      ovals; he turned that down: "the line work (especially the circle and the way the rays work)
      goes beyond the edges of the frame. It looks like it's framing the card that's in front of
      it, as opposed to being squashed to fit". So the video's table is the link picture's,
      scaled by how wide the video's card is at rest against the link picture's card (901 px
      against 960, from the camera: `cards/loop/camera`), its middle the same share of a card above
      the card's middle, its circles running off the top and the bottom of the frame. The link
      picture's own table is byte for byte what it was.
    - **Quieter than the link picture** ("it can be even more subtle"; of two strengths, "i like
      quieter on both"): each line at 0.19 of the link picture's strength on light and 0.32 on
      dark. The two numbers differ because the inks do: cream on pewter shows a line more than
      blue on navy, and graphite on paper most of all.
    - **Dark is pewter**, the Stock (dark) face's plate, his pick over the link picture's navy.
      **Light is the game's paper** in graphite: he named no light drawing, so it is the same
      drawing in pencil, which he then chose a strength for. On pewter the shadow under the card
      is a deeper ink at 0.42 (`SHADOW_DARK`; on paper it stays `SHADOW_INK`, 0.16): at 0.16 it
      vanished there. The corner mark is the lockup's dark-ground drawing, in its four eye poses.
    - **How the player chooses: "C1"** (`cards/ShareVideo`). Above "Make a video of the card",
      "Video background" with two small pictures of the player's own card on each, the game's
      radio button under each. Kept per browser (`lexigotchi:video-ground`); a new player starts
      on Light, what every video was before. Changing it lets a made video go, as a new face
      does. He was also shown two make buttons and "choose after".
    - **Drawn pixel for pixel.** The background is one still picture the frame's size, drawn into
      a canvas once and laid behind every frame as a full-frame square (never a plane in the
      scene, which would resample its lines). The file is the same size (the bit rate is fixed).
      Checked on video made by the real code in Chrome's encoder: at the size X shows a video
      (about 1,035 px wide) after a harsher re-encode, the rays and circles stay and the fine
      ruled lines melt into a faint even tone, with no moiré; where the turning card uncovers
      the background the encoder redraws it a shade softer (one or two levels of 255), which
      can't be told apart at real size. WebKit draws the picture into a canvas as it draws it
      as a picture.
    - **Left as they were, until he says otherwise** (asked, not yet answered): Save image keeps
      the navy table and has no choice; the link picture and the saved picture stay navy; a new
      player starts on Light. Not seen: an iPhone or an Android phone making the video (Safari
      makes it with its own encoder), and the holder's stamp on a back over the new background.
84. **Save image has the choice too, and the link pictures lie on the dark background.** (starl3xx,
    2026-11-29, answering #83's three questions: "yes, save image should have the choice / yes
    the link and saved pictures should be updated / light is the right default".)
    - **One choice for what the player keeps.** "Background" (`cards/GroundChooser`, the same two
      pictures and radio buttons as #83) now stands above Save image and the video in the share
      panel, with "For the picture you save and the video." The choice is the one #83 keeps
      (`lexigotchi:video-ground`: a kept key never changes), and a new player starts on Light.
    - **A saved picture lies on it.** `/s/<word>/card?saved=1&ground=light|dark`: the address names
      the background, because a picture is kept by its address. One that names none (the Telegram
      welcome's HEYOO) lies on the dark one. Its corner mark is the lockup's drawing for that
      ground (paper on dark, ink on light): the eyes never invert.
    - **A link's picture lies on the dark one** (`LINK_GROUND`): the word's link picture (X's and
      Farcaster's shapes) and the earnings share's picture, pewter at the video's quieter strength
      (0.32), so every dark picture matches. It was the navy table at full strength. My reading:
      "updated" is the change #83 asked about (pewter, to match the video), at the video's own
      strength, since he had asked for the table to be "even more subtle".
    - **The NFT's pictures keep the navy table** (`NAVY_TABLE`, byte for byte): the square
      picture, a token's live card page (`/w/{id}`), and the Words collection banner. A marketplace
      reads them again only on the owner's `setContractURI` or a refresh, so changing them is a
      decision of its own, not asked here.
    - **`CARD_LOOK` is 22 and `EARNINGS_CARD_LOOK` is 3**: X and Farcaster keep a picture by its
      address for good, so a new look needs a new address. A post already made keeps the navy
      picture it was given.
    - **Seen:** the link, saved (light and dark), and earnings pictures drawn by their routes; a
      test renders the link and the light saved picture and reads the table's colour in a corner.
      **Not seen:** a real phone saving one, and X or Farcaster showing a new link's picture.

85. **The bot posts in the beta group when $WORD moves, as a percent and what it did to a pack.**
    (starl3xx, 2026-11-26: "$WORD price alerts (+10%, -10%, huge buy, etc) would be nice, too",
    left for later; 2026-11-29, once the price keeper ran: "A... movement alerts first, big buys
    second. i should also be able to tweak the settings in the /admin panel (movement %, big buy
    amount, etc)".) Part 1 is the movement post; part 2, big buys, is its own pull request.
    - **The words are choice A:** docs/messaging.md keeps bot posts free of "price" and of any
      dollar figure for $WORD (#80 had just kept Telegram out of its exception), so the post says
      "$WORD is up 12% in the last 3 days" and, since #78 ties the game's prices to $WORD, "A pack
      in the game now costs 3.44M test $WORD (it was 3.85M)". Choice B (dollar figures, as a new
      exception) was offered and not taken.
    - **Measured from the last post, not "in the last 24 hours".** A trailing day echoes: a spike
      that is posted and then falls back reads, one day later, as a fall of the same size about a
      level that has stood still for a day. The bot remembers where $WORD stood at its last post
      and posts when it has moved the set percent from there; the words name the true span. Over
      the 56 days before 2026-11-29, a 10% line measured this way on GeckoTerminal's hourly closes
      (with no hold) would have posted 6 times.
    - **A move must hold.** The pool is about $20K deep: about $800 of buying moves $WORD 10%, and
      selling it straight back costs only the swap fees. So the reading the set minutes ago must
      be past the line on the same side too (10 minutes at first), and at most a set number of
      posts go out in any 24 hours (3 at first).
    - **The settings are the console's** (the Broadcast tab), kept in a new table of named values
      (`app_values`, migration 0026) that part 2's big-buy settings will share, so part 2 needs no
      migration. Nothing posts until the settings can be read: the migration is the switch that
      starts it, and the console's switch mutes it from the next run, with no deploy.
    - **The reads:** $WORD is the price keeper's own onchain read (the WORD/WETH pool times
      Chainlink's ETH/USD). The earlier reading is taken at the block made then, with that block's
      time as the feed's clock; a past block is read as the archive gives it (checked on Base
      mainnet 2026-11-29: 10 minutes and 24 hours back both answer). Base mainnet makes a block
      about every 0.2 s, so the block for a time is found by reading blocks, never by a typed pace.
    - **Proved by tests only, and by the real reads from this Mac;** not yet seen: a real post in
      the group (a 10% move came about once in nine days), and the production cron's first log.
86. **Seven more card faces; a ground that lifts letters; a letter that perches has no shadow.**
    (starl3xx, 2026-11-29, locking each face as a final design, one at a time: "N6-C! Lock it
    in!", "Bedtime is great; lock it in!", "winter hill is literally perfect; lock it in", "omfg
    telephone wire is PERFECT... lock it in", "Zen garden is SO GOOD. Lock it in", "synthwave is
    good; lock it in", "Gondola is G2g... lock it in!". Of their names and ids: "names are good".)
    Two days after the nine faces of #81, and under its rule that a face is updated everywhere.
    Built in three stages on one branch.
    - **The seven faces**, one file each in `lib/cardArt/faces/`. Their ids are forever (share
      links and saved picks carry them).
      - **Writer's Desk** (`writersdesk`), open at 3 words spelled. A close view of a writing
        desk: the word stands on the blotter, under a banker's lamp, with a quill in its inkwell
        and a framed sea chart on the wall. The wall is a petrol blue, his pick of three shown in
        place of a green one ("i'm thinking in context of the other faces and having variety").
        In the game the drawing takes no argument: the three walls he did not choose are not kept.
      - **Bedtime** (`bedtime`), at 5 words. A bed seen from its foot: the word stands on a padded
        patchwork quilt, by a bedside lamp, with the moon in the window. Three versions. Of the
        second: "the light coming from it is too intense", and the bed's top "looks incredibly
        flat, not like a soft bed". A dark face.
      - **Winter Hill** (`winterhill`), at 5 words. A snowy hill at night under the northern
        lights. Its hill is Spring's own circle, so it is a crest, and a dark face. (`winter` is
        a RETIRED id that still reads as the stock card. It is not this face.)
      - **Telephone Wire** (`telephonewire`), at 10 words. A country line at sunset: two poles,
        and between them one heavy cable that sags under the word. The letters perch on it.
      - **Zen Garden** (`zengarden`), a Shop face. A rope bridge hangs between two posts over
        raked sand, and the word stands on its deck, which sags.
      - **Synthwave** (`synthwave`), a Shop face. A striped sun going down behind the word, a neon
        grid to the horizon, palms at the sides, in a print's inks ("For Synthwave I like it a lot
        actually", then five notes that point one way: more plainly its genre, and still a print).
        A dark face.
      - **Gondola** (`gondola`), a Shop face. A black gondola lies across a Venetian canal, and
        the word stands along its deck. Of version 1: "the pole on the right should be the same
        as the pole on the left"; "the gondola's ends should both look like the left one".
    - **Who has which face: his plan, verbatim** (2026-11-29, with every face drawn): "Account
      creation: Stock (light), Stock (dark) / Unlocked at 3 words spelled: Stage, Bookshelf,
      Writer’s desk / Unlocked at 5 words spelled: Bedtime, Spring, Winter hill / Unlocked at 10
      words spelled: Trophy case, Marquee, Telephone wire / Shop ($5 USDC each): Outer space, Sea
      floor, Night rooftop, Zen garden, Synthwave, Gondola". Holidays 2026 stays outside it: only
      ever given (#81). So `lib/scenes.ts` has three faces at each count (`SCENE_WORDS`), six Shop
      faces (`SHOP_SCENES`), and eighteen faces in the picker's order (`SCENE_IDS`: by how a face
      is got, then by words, in his plan's own order). No function changed: the picker, the save
      check, the Shop's readers, and the console's list of faces it can give all walk the lists.
    - **The Shop, verbatim** (the same day): "When we redeploy on Sepolia on Tuesday, cosmetics
      will be NFTs on a new contract. When you implement these new faces when they're done, keep
      Outer space in the shop as it is (5 only), and only add Sea floor and Synthwave for $5 USDC
      but don't cap them at 5 each; they should be unlimited. Then on Tuesday we'll redeploy with
      all 6 in the shop ($5, unlimited)." What that means until Tuesday 2026-12-01:
      - Outer Space stays listed as it is: 5 test USDC, a limited edition of 5.
      - The Sea Floor and Synthwave are listed by hand right after this build's deploy, 5 test
        USDC each, with no supply limit. That is an onchain step with his word, and not part of
        the pull request. The player docs and the tester note speak as of that listing.
      - **Listed, 2026-11-29, with his word.** Item 3 of Base Sepolia's Shop is the Sea Floor
        and item 4 is Synthwave: 5 test USDC each, no start, no end, no supply limit
        (`maxSupply` 0). Each in three steps, so that it never showed as a "Test item" card.
        The Sea Floor: `addItem` switched off
        (`0x3f0dfa590f4432af46ece6f6cad03c8aa777dabe8d5accbdd73730f1ab798b43`), its
        `shop_items` row (kind `scene`, art `seafloor`), then `setActive(3, true)`
        (`0x8278c631c61885cd556deff504844c4c4689a398fb359c5bb07b29a1120207b8`). Synthwave:
        `addItem` switched off
        (`0x68c0721028921d835ae8e2c111d646662428db44c450388d8256a6dcddfcfe6e`), its row (kind
        `scene`, art `synthwave`), then `setActive(4, true)`
        (`0xad1d3e4b34df3dc8777cc414a1db4659df0ad7eb7069dd2a618a99fe63fc4cdb`). Outer Space
        (item 2) was not touched. Read back from the chain and from the live `/api/shop` after
        each step: the Shop lists the three faces. Neither new face had been bought when this
        line was written.
      - **Night Rooftop, the Zen Garden, and the Gondola are in the code and nobody can get
        them,** and Holidays 2026 has not been sent. Nothing a player reads names one of the
        four. `tests/faces-not-out-yet.test.ts` holds its `NOT_OUT_YET` list to exactly those
        four: the Sea Floor left it here, and Synthwave was never on it.
      - On Tuesday the new Shop lists all six with no limit, which ends Outer Space's edition.
        The two listings made on the old Shop do not carry over. `docs/next-redeploy.md` has the
        steps, and says when each of the four leaves `NOT_OUT_YET`.
    - **A ground that lifts letters.** Until now every curved ground was a dome: a hill or a
      small world, where the outer letters stand lower and lean out. Three of the seven are the
      opposite, a HOLLOW (`faceParts` `hollow(r)`): the middle letter is the lowest, on the feet
      line, and the ground rises to both sides, so every other letter stands ABOVE the feet line
      and leans in. The Zen Garden's bridge and the Gondola's deck are a circle of 2,000 units
      (`SAG`): a five-letter word's end letters stand 24.2 units up and lean 8.92°. The
      Telephone Wire's cable is a circle of 1,600 (`WIRE`), the tightest curve any face has: 30.3
      units up and 11.17°. A footing's `drop` is negative there. **No renderer needed a change
      for it:** the game's card, the server's picture, and the video's front each wrote the drop
      signed already, with no clamp and no clip at the feet line. Three comments now say a drop
      can be a rise.
    - **Why two hollows keep a whole shadow and the third has none.** His rule for a crest (#81,
      of Spring: "the shadows shouldn't go above the arc. There's nothing for the shadow to land
      on.") is about a ground that ENDS at the line the shoes rest on, with sky behind it. The
      Zen Garden's bridge and the Gondola's boat are decks drawn with depth: the far edge is 13
      units above the shoes' line and the near edge 24 below it, so a letter's whole shadow lies
      on boards. Neither is in `CREST_SCENES`, and neither is to join it. Winter Hill is, as
      Spring is. **The Telephone Wire is the crest's rule taken to its end:** under a wire there
      is only air, behind the shoes and below them, so a letter that perches has NO ground shadow
      at all. He approved the rule with the face that needs it. It is a named set of faces,
      `PERCH_SCENES` (today the wire alone), never worked out from the curve, and all three
      renderers of a front obey it:
      - `tileShapes` `SHADOW_LINES_PERCH` is an empty list, and `shadowLines(crest, perch)` gives a
        letter its lines. **A perch wins over a crest.** They are two yes-or-no questions, never
        one name, because both can be true of one card while a face changes.
      - The rig (`TileCharacter`) and the server's letter (`OgTile`) take a `perch` prop. Only the
        lines go: the shoes stay, and the shadow's group stays in the drawing, empty, so a letter
        on every other face is byte for byte what it was.
      - The game (`SceneFrame`), the server's pictures (`wordCard`), and the share video
        (`liveFront`) each ask `PERCH_SCENES.has(scene)`. While a face change is in flight the
        game asks both faces, as it does for a crest. In a change TO the wire the shadow goes at
        once. In a change AWAY from the wire each letter stands on the new floor with no shadow
        until the change ends (540 ms), and then has its whole shadow at once: the rule as asked,
        and what the crest's rule does. Neither is a shadow in the air.
    - **Each drawing is held to the picture he approved.** `tests/face-pins.test.ts` pins
      `cardArt(id, "Rare")` for all sixteen places to a SHA-256 and a length. The seven:
      - `writersdesk`: `cde313ffb6dfe387d8dd8c3f1a7af93dfc4421273920dcdc373cf4b9ed154b5c`, 90,649
      - `bedtime`: `a8cc4cfd4bb695a6d86b0a4144eb7cc306be055d597a3588f80918533ec1b821`, 110,826
      - `winterhill`: `4859835354bb29b5f0d7ea352d0fb7eb4e1c56ab46ef112add2e4e26dba6060a`, 95,079
      - `telephonewire`: `ca74feb65b8c542bfa76e3195e68569921a4ecb2156d67a6e12eed604774429f`, 60,404
      - `zengarden`: `dde87b8b6a95427502ac8264f0c93d8164ccc0035d116160c0dd3bcecc9f4025`, 100,381
      - `synthwave`: `6b7da46e92ecfb7594097e5b0f553c36d2f38876ab14cbf60c1e6219e0305e47`, 80,863
      - `gondola`: `bf028632489bab431410f1ed6d7a1d4308204505e78b79f44d792ec08fe06662`, 83,867

      Six are the approved files byte for byte. The Writer's Desk lost its trial walls and its
      argument, and its picture did not change by one character. Four comments in two drawings
      named working files that are not in the repository and were reworded: a comment is not in
      the picture, and no pin moved.
    - **The lists.** `DARK_SCENES` gains Bedtime, Winter Hill, and Synthwave (three night
      pictures, each drawn with the word standing in light). `CREST_SCENES` gains Winter Hill.
      `GROUND` has six entries.
    - **Three rules of the art's own test changed, and no drawing did** (`tests/scenes.test.tsx`).
      (1) The slope rule checked every face on an eight-letter row. The wire leans 12.38° there
      and 11.17° under a five-letter word, and every word has five letters. So the wire is held
      under 12° at five letters, every other face still passes at eight, and the test throws the
      day a word is any other length. (2) Bedtime has 403 shapes. It is held at its own count
      with the other six (`APPROVED_SHAPES`), so five locked faces are now over the 400 that the
      stock faces, the frame, and any face not yet locked still keep. He has not ruled on the
      five. (3) The window's clip is held by its box, not by the name `w`: each of the seven
      names its ids after itself.
    - **`CARD_LOOK` is 23.** No picture that could be drawn before is drawn differently. The
      number moves for the seven: until this deploy an address that named one of their ids drew
      the stock card, and a picture is kept a week at the edge. `COLLECTION_ART_LOOK` stays 2:
      `npm run brand:art` left its four files byte for byte, and that look's recorded source
      line is corrected, as its test says to do when no file changed. `EARNINGS_CARD_LOOK`,
      `LETTER_LOOK`, `SITE_CARD_LOOK`, and `DOCS_CARD_LOOK` stay.
    - **The guide for a new face is in the repository** (the owner, the same day: "have you
      saved all these rules and insights for future reference on any new faces?"). It was in
      private notes. `.claude/rules/drawing-faces.md` has the card's measures, his rules for a
      face's picture in his own words, what the server's renderer cannot draw, and the checks
      that prove a face. Each measure and each claim about the code was checked against the
      code. Corrected there: the letters' shadow runs from about y 445 to y 457 (three of its
      seven lines above the feet line), where the notes had y 452 to 460; a tile's top is at
      about y 299; the sizes are the game's own, measured (a phone's card is 352 px wide); and
      two of the notes' laws are written as what was seen, because locked faces break them and
      draw correctly (a shared bounding-box gradient, and, in older faces, a `<pattern>`).
    - **Every surface.** The game and the practice game; a word's share page and every picture
      of a card the server draws; the share video's front; the player docs (the list of faces,
      the dark faces' sentence, one FAQ entry, and the Shop page's faces); `GAME_DOCUMENTATION.md`;
      the rule files; `docs/next-redeploy.md`. Nothing else stated the line-up: the cheat sheet,
      the intro, the reminders, the emails, the bot's posts, and a token's metadata say nothing
      of how a face is got, and the picker's and the Shop's words come from the lists. The
      landing page's playground and its hero are hand lists of faces a player can get: none of
      the seven was added, and no sentence there became untrue. No docs screenshot shows the
      picker, the Shop, or one of the seven (four were made again to check, and none was kept).
      `npm run docs:art` and `npm run brand:art` changed no file.
    - **Seen**, on a local practice server with no database, in headless Chromium and WebKit:
      - All seven on the game's card, each beside the picture he approved at the same size: in
        the window above the word they differ in 0.000% to 0.130% of pixels in Chromium.
      - The picker at 4 words spelled, at 390 and 1280 px: eleven tiles, five open (the two stock
        faces, The Stage, Bookshelf, Writer's Desk), three locked at "Spell 5 words", three at
        "Spell 10 words", no name cut short, and the line "Spell 5 words to unlock Bedtime,
        Spring, and Winter Hill for good. You’ve spelled 4." A real pick of the Writer's Desk.
      - The three hollows in four renderers (the server, the game in both engines, and the
        video's front, drawn and not encoded), with words in capitals and in lowercase, a Mythic word, and a Holographic one:
        every shoe on the deck or the cable from the first letter to the last, hands joined,
        nothing cut at a tile's top or at the feet line; the whole shadow on boards on the two
        decks; no shadow line on the wire in any of the four.
      - The wire in the practice game itself (Today, an opened word, the Bag's small cards, both
        engines, two widths): no shadow line and two shoes a letter, counted from the page.
      - Face changes in the real picker, in held frames, both engines. Shadow lines a letter,
        before, held from 0 to 520 ms, and after: Stock (light) to the wire 7, 0, 0; the wire to
        Stock (light) 0, 0, 7; the Zen Garden to the wire 7, 0, 0; the wire to Winter Hill 0, 0,
        4; Winter Hill to the wire 4, 0, 0; Stock (light) to the Zen Garden 7, 7, 7.
      - Every size the server draws a card at (680, 800, 960, 1080, 1200, and 1802 px wide), on
        real routes, and each face's art in the server's renderer against a browser at all six
        widths, by a count of pixels and a count of tone in small blocks: nothing ruled or
        hatched in a browser was flat, dotted, or missing in a server picture of the seven. The
        comparison was shown to fail first (it flags the card's frame).
      - A sleeping word on the three new dark faces: each stays a mid grey picture, darker than
        a light face asleep, and the letters' arms, legs, and shoes read.
      - Each of seven ways of breaking the perch rule makes `tests/crest-shadow.test.tsx` fail.
    - **The card's band of light, as measured; his to judge.** Held on each face (Today's card,
      474 px wide, the word TEASE, both engines). By the largest change to any one pixel, every face matches its
      class: 16 to 17 of 255 on the three dark faces against Stock (dark)'s 14, and 34 to 37 on
      the four others against the Stage's 37. By the mean, Winter Hill (1.06) and Bedtime (1.09)
      are the two faintest of all ten faces measured, about two thirds of Stock (dark)'s 1.65,
      and the Zen Garden (1.30) is the faintest of the middle class, under half of the Stage's
      2.81. Each low mean comes from a pale part of the picture (snow, pillows and quilt, a
      peach sky), where a light line hardly shows on any face. None is a glare, and no class was
      changed.
    - **Seen, and not this build's.** (1) In the server's pictures the card's frame and several
      faces that already ship start a repeating ornament at another point of its repeat than a
      browser does. Nothing is missing there. Those drawings use `<pattern>`; the seven use
      none; the cause was not proved. (2) A share link draws whatever face it names, and its
      page names the face in its picture's alt text, so a hand-typed link to a face nobody can
      get names it. It was so for two faces after #81. Nobody can make such a link from the
      game. (3) On a `next dev` server every sheet shuts about 300 ms after it opens (on main
      since the sheet became a native dialog); a production build is fine. None was changed.
    - **The checks in the running game** are a separate pass, on the commit before the docs
      and notes, and were still running when this was written. Done by then:
      - The picker as the practice player has it, in both engines at 390 and 1280 px: the
        eleven tiles and the line as above, no name cut, and Done in view and reached by a
        tap, with the last tile ending above it.
      - The four faces nobody can get are named on none of 37 surfaces read at 1280 and 390
        px: the intro's four steps, Today, the Bag, Mint, Spell, the Jackpot, the Leaderboard,
        the Dictionary, the Market, the $WORD page, the Let's Have A Word! page, More, the
        cheat sheet, the mailbox, the profile, an opened word, and the face picker (each
        surface's text, and every label, title, and alt text in it). Nor on the landing page
        or the collab pitch page. The Shop screen was not seen live: the practice game has
        no Shop.
      - The landing page and the collab pitch page are unchanged by this build: every fact
        read from them is the same, and 68 pictures are the same in every pixel, on this
        build's commit and on the main commit it had merged.
      - A word's share page on each of the seven, in both engines at 390 and 1280 px: 32
        loads with no page or console error; the dark class on Bedtime, Winter Hill, and
        Synthwave and on no other; shadow lines a letter 7 on the flat faces and the two
        decks, 4 on Winter Hill, and 0 on the wire; two shoes a letter everywhere.
      - The server's picture of a front beside the game's card at 1200 px, all seven: the
        same picture in what matters (the art, the letters' lean, the ribbon, and the
        shadow). By numbers, on the flat faces every letter is within 1 px of the server's.
        On every curved face the outer letters are 2 to 6 px of 1200 from where the game has
        them, and the curved faces that already ship measure the same (Spring and Winter
        Hill are identical), so it is not new with this build. Enlarged four times, every
        shoe is still on its cable, deck, or hill.
      - **Two things it found.** (1) Small, and new with this line-up: in the picker on a
        phone (two columns), an open tile that shares a row with a locked one (the Writer's
        Desk beside Bedtime, with 4 words spelled) is stretched to the locked tile's height,
        with an empty band under its name. Before this build no row mixed the two. Left as
        it is. (2) Not this build's, and live already: on a phone the landing page's hero is
        wider than the page, so its card runs off the right edge. No file of the landing
        page differs between main and this build.
      - Not written up by then: the practice game's Today and an opened word on each new
        face, the band of light held, the cost at rest and under a pointer, the face
        changes, the picker with all eighteen tiles, and a real share video made by the
        game's button.
    - **Not seen by anyone.** A real phone. A real wallet on the test network. The Sea Floor
      and Synthwave in the Shop, and a purchase of either: they are listed after the deploy.
      The turning card and the back in a video. The band of light in the warm ink (Legendary)
      and the printed spectrum (Mythic). The player docs as Mintlify renders them. A token's
      live card, which always wears Stock (light).
    - **The checks in the running game, finished (2026-11-29; added after the merge).** The
      checks that were still running when this was written have finished, all eight of them. The
      sentences above stay as they were written, and this part says what was in fact seen. The
      checks ran on the commit before the docs and notes (`78dc5287`), on the practice game with
      no database, in headless Chromium and WebKit at 390 and 1280 px. The share page, the picker
      as the practice player has it, the 37 surfaces, the landing page, and the server's pictures
      were read on a dev server. Today, an opened word, the band of light, the cost, the face
      changes, the picker with every face, and the video were read on a production build
      (`next start`) of that commit with ONE line changed and never committed: it gave the
      practice player every face. **In what was looked at, nothing that this build changed looks
      wrong.** What was listed above as not written up, in that order, and then what is still not
      checked:
      - **Today and an opened word in the practice game, on each of the seven**, in both engines
        at 390 and 1280 px, and on the three dark faces also a word that starts asleep: 28 page
        loads with no page or console error, and the same facts from the page as on the share
        page (the window's clip, the dark class, the shadow lines, the shoes, the stance) in all
        56 looks. Asleep, the art is at 0.6 on the three dark faces, and each stays a mid grey
        picture on which the letters' arms, legs, and shoes read. At 390 px the turn button
        covers, on Bedtime, the right half of the window (the moon still shows left of it) and,
        on the wire, the top of the right pole; the ribbon covers the front of the Writer's Desk
        and the foot of Bedtime's quilt, and its flags touch the inner edge of the Zen Garden's
        two rocks. Nothing that matters is hidden.
      - **The band of light, held at a phone's size** (Today's card 352 px wide, TEASE, WebKit).
        The mean change it makes: the Telephone Wire 2.65, the Writer's Desk 2.47, the Gondola
        2.14, and the Zen Garden 1.25, beside the Stage's 2.74; Synthwave 1.22, Winter Hill 1.04,
        and Bedtime 1.03, beside Stock (dark)'s 1.57. The same ranking as at 474 px, to the
        tenth (by the hundredth the two faintest change places: Winter Hill 1.06 and Bedtime
        1.09 there, 1.04 and 1.03 here). Chromium agrees within 0.1 on eight of the ten faces
        measured; its Stock (dark) and Synthwave rows had something else moving, and are not
        used. On a card that size the band is leaning light lines that can be found on the
        Writer's Desk's wall and the wire's sky, and barely on Bedtime and Winter Hill. Never a
        glare, on any.
      - **The cost, measured side by side.** Today at 1280 by 900 at twice the pixels, TEASE
        (Common, awake) on stage, motion on, a fresh browser a run, only that browser's own four
        processes counted, and the face proved from the art on the card before a run counts. The
        Mac was busy with other sessions' work all through: its idle share went from 70% to none
        inside a minute, again and again. Runs made one after another could not be compared: a
        browser that is starved draws fewer frames and READS LOWER (Stock (light) alone in WebKit
        at rest read 4.9, 6.7, 7.0, and 7.6 at different moments). 31 such runs were made, and
        none is used. So each face was measured AT THE SAME TIME as Stock (light): two browsers of
        one engine side by side, one on the face and one on Stock (light). Whatever the machine
        does in the window, it does to both. The control is Stock (light) against Stock (light):
        what two equal cards differ by. "Clearly more" is higher in every pair AND a median
        difference larger than the control's largest. 59 pairs were made and 58 kept (another
        session's WebKit appeared in one pair's window). In the 48 main pairs the browser that
        started first did not alternate within a face (the face's in every Winter Hill pair,
        Stock (light)'s in every Bedtime and Telephone Wire pair). The verdict does not rest on
        the order: the extra shows both ways round, and two equal cards differ by about 1 point
        at most whichever starts first. The numbers are percent of ONE core: the medians of the
        face and of the Stock (light) card beside it, then each pair's own difference (the face
        minus the Stock (light) card beside it) in the order measured.

        WebKit, three of the seven:

        | | at rest, 20 s: face / Stock beside | differences | pointer moving, 10 s: face / Stock beside | differences |
        |---|---|---|---|---|
        | Stock (light) against Stock (light), the control | 5.1 / 5.2 | +0.3, -2.4, -0.1 | 35.6 / 33.3 | -0.9, +2.3, -0.2 |
        | Bedtime | 5.7 / 5.0 | -3.0, +2.1, +0.4, +0.9 | 35.7 / 34.4 | +1.3, +0.6, +0.7 |
        | Winter Hill | 4.6 / 5.0 | +1.1, -0.7, -2.3 | 34.4 / 33.6 | +0.8, -2.2, +0.6 |
        | Telephone Wire | 4.7 / 5.5 | -0.8, 0.0, -1.6 | 35.7 / 34.5 | +0.7, +1.3, +0.6 |

        **In WebKit (the engine of every iPhone browser and mini-app host) no face measured costs
        clearly more than Stock (light), at rest or with the pointer moving.** Every difference
        is inside what two equal Stock (light) cards differ by (2.4 at rest, 2.3 moving).

        Chromium, the same three. It is Playwright's headless shell, which draws in software: its
        level says little about a real Chrome, and only its differences between faces mean
        something.

        | | at rest, 20 s: face / Stock beside | differences | pointer moving, 10 s: face / Stock beside | differences |
        |---|---|---|---|---|
        | Stock (light) against Stock (light), the control | 26.6 / 27.0 | -0.4, 0.0, -0.8 | 65.7 / 65.6 | +0.7, +0.1, +1.2 |
        | Bedtime | 27.3 / 26.6 | +0.6, -0.1, +0.7 | 66.7 / 66.2 | +0.3, +0.5, +0.5 |
        | Winter Hill | 29.8 / 27.0 | **+3.7, +2.1, +2.8** | 69.5 / 66.7 | **+2.8, +2.8, +2.3** |
        | Telephone Wire | 29.0 / 24.2 | **+4.8, +3.6, +3.1** | 74.2 / 70.4 | **+3.8, +3.5, +3.8** |

        **There Winter Hill and the Telephone Wire cost clearly more than Stock (light): about 3
        to 4 points of one core, at rest and with the pointer moving alike. Bedtime, the heaviest
        drawing of the seven, does not.** What the two have and Bedtime has not is a CURVED
        ground, on which each letter is turned. So three more faces were measured beside Stock
        (light) in that Chromium, at rest only:

        | | face / Stock beside | differences |
        |---|---|---|
        | The Stage (ships; flat) | 30.5 / 30.5 | 0.0, +0.1, 0.0 |
        | Spring (ships since #392; a crest: Winter Hill's own hill) | 31.2 / 28.7 | **+4.0, +5.4, +2.5** |
        | Zen Garden (new; a hollow) | 29.6 / 25.1 | **+4.5, +6.1, +4.3** |

        **So the extra is the cost of a curved ground in that engine (letters that stand turned),
        not of any drawing, and Spring, which ships, has it as much as the new curved faces.** A
        flat face costs the same as Stock (light) however large its drawing (the Stage, Bedtime).
        Over every curved pair the extra is 2.1 to 6.1 points; the medians are Winter Hill 2.8,
        the wire 3.6 and 3.8, the Zen Garden 4.5, and Spring 4.0. Spring was measured on this
        build, not on main: that main's Spring costs the same rests on the build's test that a
        letter's markup on every face but the wire is byte for byte what it was, and on Spring's
        own drawing and ground being untouched. Why a turned letter costs more there was not
        found out. A guess, not tested: a letter's moving layers are drawn again each frame, and
        a turned one is dearer to draw in software.
      - **The time a face takes to first appear.** In the game, from the navigation's start to
        the moment Today's card has the face's picture in the page, the median of 3 loads with a
        fresh browser each, on Stock (light) and three of the seven: Stock (light) 265 ms in
        WebKit and 229 ms in Chromium; Bedtime 274 and 223; Winter Hill 303 and 227; the
        Telephone Wire 280 and 222. **No face appears clearly later than Stock (light).** In
        WebKit Winter Hill's median is 38 ms after Stock (light)'s, which is inside Winter Hill's
        own three runs' spread (273 to 332 ms), and in Chromium the three faces' medians are 2 to
        7 ms BEFORE Stock (light)'s. The part that differs by face is decoding a face's own
        picture and drawing it once at Today's size (948 by 533 px) in a cold blank page, the
        median of 5 fresh pages, on all seven: 11 to 26 ms in WebKit and 8 to 35 ms in Chromium,
        Bedtime the slowest in both, beside Stock (light)'s 15 and 10 ms and the Stage's 32 and
        22 ms.
      - **Face changes, held, on the production build**, in both engines, the card 522 px wide
        in the picker. Shadow lines a letter, before, held from 0 to 520 ms, and after the change
        ended: Stock (light) to the Zen Garden 7, 7, 7; the Zen Garden to the wire 7, 0, 0; the
        wire to Stock (light) 0, 0, 7; Winter Hill to the wire 4, 0, 0. A new face comes in
        clipped to the window: in the four strips of the card's paper border, at all six held
        times of all four changes, WebKit differs from "before" in no pixel, and Chromium's worst
        pixel is 3 of 255. Nothing jumps when a change ends (the 520 ms frame against the card
        after the timer), but for the one thing the rule asks for. In WebKit no pixel differs on
        Stock (light) to the Zen Garden and on the Zen Garden to the wire; Winter Hill to the wire
        differs in one letter's eyes (a blink); and on the wire to Stock (light) 0.53% of pixels
        differ, the five shadows and nothing else: the whole shadow comes at once when the change
        ends. In Chromium 0.03% to 0.06% of pixels differ on the three changes that end on a face
        with no new shadow (those three pictures were not opened), and 0.61% on the wire to Stock
        (light).
      - **The picker with all eighteen tiles** (the uncommitted line), in both engines at 390 and
        1280 px: eighteen tiles in the order asked, none locked, no notice line, and no name cut
        (the longest, "Telephone Wire", is 83 px in a tile 125 px wide on a computer). Two columns
        on a phone and four on a computer. Done is in view and is what a tap at its middle
        reaches, at the sheet's top and with the last tile (Holidays 2026) scrolled into view, and
        that tile ends above Done. Every new face is recognisable at its thumbnail's size.
      - **A real share video, made with the game's own button** ("Make a video of the card") in
        headless Chromium, on TWO of the seven: the Telephone Wire and the Zen Garden, the word
        TEASE. Each was made in 6.7 s: H.264, 1280 by 720, 30 frames a second, 180 frames, 6 s,
        about 3 MB (3,006,912 and 2,988,702 bytes). The preview does not loop, and "Save video" is
        offered. The pictures the page asked for carry the look's number, 23. The wire's video,
        by one frame every 0.2 s: the front to 2.0 s, the turn at 2.2 s, the back to 5.0 s
        (Common's plate, with "One of one" and the rack), the front again from 5.4 s, and the
        lockup in the corner of every frame. So the turning card and the back in a video, listed
        above under "Not seen by anyone", were seen in that one video. On the wire, in every
        frame looked at, the five letters stand on the cable, lean in as the game's card does,
        hold hands, blink, and have NO shadow: under and beside the shoes there is only sky. On
        the Zen Garden the letters stand on the bridge's boards and lean in, and the shadow is on
        the boards under the shoes. Looked at: 30 whole frames and 21 crops of the wire's 80 or
        so front-facing frames, not all 180. Both videos lie on the light table (the default).
      - **The two things it found, as they stand now.** (1) The landing page's hero on a phone,
        which was not this build's, was fixed the same day (#412). (2) The picker's stretched
        tile shows on a computer too: with 4 words spelled it is the Writer's Desk, beside
        Bedtime at 390 px and beside Bedtime, Spring, and Winter Hill at 1280 px, in both engines.
        The cause is older than this build (a row's tiles share one height), and the pass did not
        check which rows mixed an open tile and a locked one on main. Cosmetic, and left as it
        is. What is said above of the server's picture on a curved ground stands (the outer
        letters 2 to 6 px of 1200 from where the game has them, every shoe still on its ground):
        Spring and Outer Space, which ship, measure the same, so it is not new.
      - **Still not checked.** The Shop screen, by this pass: the practice game has no Shop. (It
        was looked at after the two listings, outside this pass: all three faces show. A purchase
        of either new face is still not seen.) A real Chrome with a graphics card: the headless
        shell's level (27 at rest against WebKit's 5) says its drawing is not a real browser's. A
        real phone. The cost of the Writer's Desk, Synthwave, the Gondola, and Outer Space in
        either engine; of the Zen Garden, Spring, and the Stage in WebKit, or with the pointer
        moving; and of Spring on main. The time to first appear on the other four of the seven. A
        video on the other five faces, a video on the dark table, and every one of a video's 180
        frames. Both videos' logs list three requests that were aborted as the game opened,
        before the video was asked for (`/play`, `/api/oracle/word`, `/api/dictionary/sets`): what
        aborted them was not found out, and the videos were made all the same.

    **Part 2, the same day: big buys.** The same route and the same settings card: a post when one
    transaction buys at least `bigBuyUsd` of $WORD (the ETH it paid, at Chainlink's ETH/USD now;
    $250 at first, at most 5 posts a day).
    - **The words:** "Someone just bought 115.01M $WORD for 0.018 ETH." No dollar figure (choice A
      again), and no buyer: an address is not a name, and a player's purchase is their own. A
      known player could be named later, as the Mythic alert names a maker; that is the owner's
      call, not taken here.
    - **The reads:** the pool's own swaps (Uniswap v4's PoolManager `Swap` logs for the pool's id),
      added up per transaction (one purchase carried six swap logs, a hook's small fee swaps among
      them), never older than half an hour, each told once (a send-once mark per transaction).
      Over the 8 days before 2026-11-29 there were 20 buys and the largest was 0.49 ETH (about
      $811): at $250, about one post that week.
    - **Not yet seen:** a real big-buy post.
87. **Collab words have a stock card of their own, with a pinstriped wall; a collab card's
    border and ribbon take the set's first color.** (starl3xx, 2026-11-29, in this order: "last
    face update: i want a modified version of the stock card for collabs. the pinstripes one".
    Of the first drawing, which had no wash: "i like C1 v1, but I'd like to see a version with
    the color wash reintroduced". "and the brand's primary color should be the color of the
    border and ribbon, like [the second entry's collab pitch page]". "maybe the tails should
    take secondary?" And of the drawing with the wash: "C1-B is g2g... make sure the collab
    pages are updates as well! excellent work".) Three things ship, and nothing else of the
    review page they were drawn on. Built in two stages on one branch, with main merged in
    twice (#410, the seven faces of #86, and #411).
    - **The drawing, C1-B.** A collab word's Stock (light) art is the stock card with a
      PINSTRIPED WALL in the set's two colors, under the stock card's own two-color wash
      (`lib/cardArt/collabStock`). Until now it was the plain stock card under that wash (#53:
      "one collab stock tinted with the set's two colors"; #75: "the same drawing").
      - **Kept from the stock card, call for call:** the plan (where the medallion sits, where
        the wall meets the floor, the floor's tiles), the whole floor, the medallion (two woven
        rings, two ring lines, the beads in the look's ink), the two lines where the wall meets
        the floor, and the wash, in the same place in the drawing. So #75's move of the
        medallion still reaches all three stock drawings.
      - **Gone:** the sunburst's rays (the stripes are the wall's pattern now), and the white
        glow outside the medallion's ring. On the stock card the glow lies over the rays and
        fades them near the medallion. Left whole here it bleached the stripes over the first
        and last letters, so it is cut to the medallion's disc and the stripes are one even
        strength up to the disc's edge.
      - **New:** pinstripes from the window's top to the wall's foot, two kinds in turn, 27
        units apart and mirrored about the card's centre line: a hairline in a quiet tone of
        the first color, then a bolder stripe in the second. A pale disc behind the medallion,
        out to its outer ring, so its woven rings stand on clean paper. A dado at the wall's
        foot: two level rules, the second color 12 units above the line where wall meets floor
        and the ink 6 above it.
      - **The measures are the card's, not the draft's.** His draft's hairline is 1.4 units
        wide and its stripes 27.5 apart. The game's hairline is 2.2 units and its bolder stripe
        3, each a step stronger, because a phone shows the card about 358 px wide (the
        drawing's own figure; `drawing-faces.md` measures Today's card on a phone at 352) and
        the game lays its paper's weave over every card: at the draft's measures the hairlines
        were hard to find among the weave's lines. At 27 units no stripe is nearer than 7 units to the
        medallion's ring, the seal's rim, or a side of the first or last tile, and every stripe
        is on a whole unit, so at 1,200 px each kind is drawn the same from stripe to stripe.
    - **Why the stripes are solved under the wash.** A partner's two colors are whatever an
      operator types (two near-blacks, two pastels, one color twice, black and white), so no
      stripe is drawn in them as given, and a stripe's strength is its contrast against the
      wall as it is drawn. The wash is not one color on the wall: the first color behind the
      word, thinning outward, then the second, strongest in the top corners. A stripe at one
      opacity under it changed strength across the wall (the hairline by up to 0.16 of contrast,
      where its whole window is 0.07 wide), and the bolder stripe faded most in the corners,
      under its own color. So each kind is stroked with a gradient of the wash's own shape, its
      ink at the opacity that gives it its strength under the wash at each stop
      (`collabStockInks`). For any two colors the hairline stands on the wall at 1.68 to 1.75
      and the bolder stripe at 1.9 to 2.15, the dado's rules at no more than 3.15 and 7.9, the
      letters' dark ink at 10 or more on the wall and 4.9 or more on a bolder stripe, and the
      bolder stripe carries 1.7 times the hairline's weight or more (2.1 times where the two
      inks are one color, so weight alone still tells them apart).
      `tests/collab-look.test.ts` holds those bounds over its own pairs, with arithmetic of its
      own, as worked out and as 8-bit colors. A sweep of 92,590 pairs, run once outside the
      repository on the shipped code, held every one.
    - **Where it lives.** It is not a file in `lib/cardArt/faces/`: a face there is a place,
      has a `SceneId`, takes no look, and is one picture for every rarity. The collab stock is
      the stock face's own collab branch: `scenes.ts` `stock(L)` hands a look that has a second
      color to `collabStock(L)`, beside `collabSeal.ts`. What the stock drawings share is in
      `cardArt/stockParts`, which neither imports back: `stockPlan()`, moved there unedited,
      and the wash as NUMBERS (`WASH`, `washStops`) with `wash(L)` writing the markup from
      them. The review page's code read the wash's numbers back out of the markup, and its
      drawing and `scenes.ts` imported each other: both are gone, and not one byte of any
      picture moved. Only C1-B shipped: the drawing with no wash and the review page's other
      options did not. The first drawing's plain wall is kept as a private function, because
      C1-B weighs its two inks on it to decide the bolder stripe's width and strength.
    - **It is LOCKED.** `tests/collab-stock.test.ts` holds
      `cardArt("stock", "Legendary", collabCardLook({ a, b }))` to the SHA-256 and the length
      of the picture he approved, for eight made-up pairs:
      - the pair he was shown, `#2f46a6` and `#de6b48`:
        `8cc94f566ad3353dc97cce034b62a4e22f9ac3c5494dd182ecb5fdb6374c2a16`, 34,033
      - the same pair the other way round:
        `854cc066603bf23bb1b9aedf23b27d373cfdd483e9f448871de9f3db708b87dd`, 34,041
      - two near-blacks, `#14213d` and `#3b1d5e`:
        `e82bab3d8c9f08cf90c6f5df12894f95ff02a6eb628e8041c2ea90777816d72c`, 34,046
      - two pastels, `#ffe9a8` and `#cfe8ff`:
        `796531710414209838aab5f5fa21383897b7a954c67f9fa939f9d3468dedbb87`, 34,038
      - one color twice, `#d9381e`:
        `124a9856fd347504876e2626e1b4968c4c3428b8cd4054545382dbc605a13184`, 34,041
      - black and white:
        `781a24babe6c27af10aa3f6d787551eb4d6ab08d81f9c3ce3c4bc8c82deea6e2`, 34,044
      - `#ffd400` and white:
        `08b419ced3f1cc737517fb84b7d23a89f580ff2d81c5972cf257831699468a25`, 34,035
      - two that fight, `#0a9f5c` and `#e0218a`:
        `672cf4240931e575eb9cd5c70c56750ebd74cbaeeb3468da045918a9f6ab919b`, 34,040

      A ninth pair he was shown matches too. It is pinned in no file, because one of its colors
      is a real company's: a test pins only made-up pairs, and one that needs real ones iterates
      the pitch entries. The comments inside the picture's markup are part of the locked bytes.
      One still says "(as on today's card)": it stays, since nobody sees it and changing it
      moves all eight pins. A change to the stock card's wash, plan, floor, or medallion moves
      these pins too, because this card is the stock card with another wall.
    - **The first-color rule** (`lib/collabLook` `collabCardLook`). A collab card's border, its
      ribbon's outline and lettering, and its seal's rim take the set's FIRST color, the
      brand's primary, darkened only as far as lettering needs to read on the card's paper
      (graphite if it never reads). The ribbon's tails are a pale shade of the second color,
      as they were, and the seal's line is the second color. **What it replaced** (#53: "the
      INK is the darker color"): the ink was the DARKER of the two, whichever was typed first,
      so a brand whose primary is its lighter color got its second color as its border. It is
      one function, so the rule reaches a collab word's card on EVERY face, in the game, the
      server's pictures, the plastic case, the pitch page, and the console's preview. The back
      is not under it: its field is the first color and its border band the second, by order,
      and its line ink is the lighter of the two. A tile's glow and shade pick by lightness
      too. Neither changed.
    - **What changes for sets that already exist.** A set whose first color is its lighter one
      changes its border, its ribbon, and its seal's rim at the deploy. The Test collab's first
      color is its darker one, so it does not. The real sets in the database are private and
      were not looked at: the owner should look at any revealed one. So the ORDER of the two
      fields now matters to an operator, and the console's Sets tab says so under them: "Color
      1 is the brand's primary: the card's border and ribbon. Color 2 is the wall's bolder
      stripes and the ribbon's tails. Neither is drawn as given." And a collab word's token
      picture changes: its still and its live card stand on Stock (light) (`NFT_SCENE`), so
      they show the collab stock now. The still's address carries the look's number, so the
      metadata names a new picture, and a marketplace shows it only once it reads the metadata
      again.
    - **The collab pitch pages** (#69) show the new card: both live fronts, the hero's and the
      words' preview, stand on Stock (light), the face every word starts on, where they stood
      on the Stage (#82 says so of its day). Nothing else on those pages could change: each
      entry's first color is its darker one, so its look, its frame, and its seal are byte for
      byte what they were, and a page's back is one kept picture, which the rule does not
      reach. Three sentences changed, and are his to read: the hero picture's description
      ("in front of a pinstriped wall", where it said "on a stage"), the caption beside the
      card ("your colors on the frame, the wall, and the tiles"), and the first box of "What
      you get" ("each card starts on a wall pinstriped in them": "starts on", because a player
      may pick another face, and then the wall is not there).
    - **What each company's guide says that the wall does not keep, his to weigh.** Each
      entry's note in `components/landing/collabPitches.ts` now says it in full, and that file
      alone names the company and its colors.
      - **The first entry.** Its guide forbids a gradient from one of its two colors to the
        other. The wall carries the stock card's wash, which does run between them: the first
        color behind the word, the second toward the card's corners, faint (under a fifth of
        full strength everywhere). And the pinstripes are tones of the two colors, not the
        guide's own values: the hairline is the first color quieted with a quarter of the
        second and some grey, and the bolder stripe, the dado's upper rule, and the seal's line
        are the second color taken a tenth of the way toward the first, so that it shows on
        paper.
      - **The second entry.** Its guide says not to lead with gradients in core communications
        and to keep its color values locked, never interpolating shades. The wash is a faint
        gradient of its two colors, under a fifth of full strength everywhere. And the
        pinstripes are tints, not the locked values: the hairline is the first color quieted
        with a quarter of the second and some grey, at about a third of full strength, and the
        bolder stripe is the second color at about seven tenths. The dado's two rules are the
        two colors at full strength, under that wash. Its two colors are close, so its card is
        one hue all over: the two stripes are still two, the word reads, and the tiles stand
        off the wall less than on the first entry's card. Not retuned.
    - **`CARD_LOOK` is 24.** The front's picture changes for a collab word on Stock (light),
      and on every face for a collab word whose set was typed lighter color first. No other
      word's picture changes, and every card picture gets a new address all the same.
      `COLLECTION_ART_LOOK` stays 2: the Words banner's three cards are words of no set, and
      `npm run brand:art` left all four of that look's files byte for byte as they were. That
      look's recorded source names the card look, so its line is corrected, as its test says
      to do when no file changed. `EARNINGS_CARD_LOOK`, `LETTER_LOOK`, `SITE_CARD_LOOK`, and
      `DOCS_CARD_LOOK` stay.
    - **The proof that nothing else moved.** One script hashes every picture a front is drawn
      from, on main and on this branch: all eighteen faces at every rarity, the frame at every
      rarity, and, for eleven pairs of colors (the eight above, the ninth, and the two pitch
      entries), the look, every face, the frame at every rarity, the seal, and the back's
      colors and plate. After the last merge, of 392 lines: the light stock card with a collab
      look differs for all eleven pairs (the new drawing); the look, the frame, and the seal
      differ for the three pairs whose first color is the lighter one (the rule); and
      everything else is the same, byte for byte: 90 pictures with no collab look, the 5
      frames, the dark stock card with a look, the sixteen places with a look (176 pictures),
      and every back. `tests/face-pins.test.ts` passes as main has it. And over the whole
      sweep's 92,590 pairs, the shipped code and the review page's code draw the same look and
      the same picture, with no pair differing.
    - **Every surface.** The rule files (`collab.md`, with the drawing's and the rule's note;
      `faces.md`, `cards.md`, `nft.md`) and the root's index. The player docs' collab section
      (`docs-site/sets.mdx`: the wall, and the first color) and the line on the card every word
      starts on (`showcase-and-swap.mdx`). `GAME_DOCUMENTATION.md`, which still said the stamp
      stands "on a small plate": it is a seal. `docs/web3-runtime-plan.md`'s steps for a real
      partner: the primary color goes first. The console's Sets tab. The pitch entries' own
      instructions for a new entry. Nothing else described a collab card's look: the FAQ's
      line is true as it stands, and the cheat sheet, the intro, the landing page, the
      reminders, the emails, the bot's posts, and a token's metadata say nothing of it.
      `npm run docs:art` and `npm run brand:art` changed no file, and no docs screenshot shows
      a collab card (the practice game draws none).
    - **Seen.** The first stage ran the real routes against a throwaway local database with
      two made-up sets (the pair above, each way round), in headless Chromium and WebKit:
      - Every size the server draws a card at (the link picture, 3:2, the front alone, both
        saved pictures, the token's square, the front without letters, and the back), each
        answering at its size.
      - Every stripe, counted and read off the pictures: all 41 in three bands of the wall,
        in every server size and on the game's card at 1,200, 1,080, and 1,802 px, in both
        engines. None is missing, flat, dotted, or banded. In the server's pictures the stripes
        of a kind read within 0.04 of one another at their darkest. The dado's two rules are in
        every picture.
      - The game's card on the share page at 390 and 1280 px; at the Bag's 176 px and at 240;
        sleepy and asleep; and with the card's band of light held.
      - The frames a share video's living front is made of, at three times.
      - Both pitch pages at 390, 768, and 1280 px.

      After the merges, on a practice server with no database, with a made-up look and the
      placeholder stamp:
      - A collab word on three of the seven faces of #86, a dark one (Synthwave), the hollow
        with a perch (the Telephone Wire), and a dark crest (Winter Hill), beside the collab
        stock itself: through the server's renderer at 1,200 px, and on the game's card in both
        engines at 610 px. The frame, the ribbon and its tails, and the seal draw on each, in
        the first color when it is the darker one and when it is the lighter one. On the wire
        the letters perch and lean in with no shadow. Synthwave and the wire were also drawn at
        352 px (Today's card on a phone), and as the Bag's small card at 176 px, which has the
        frame and, as every small card, no ribbon and no seal.
      - The console's Sets tab (Chromium only), its one read answered with a made-up draft
        set: the line under the two color fields is one line at 1440, 1024, and 768 px and
        three on a phone, and the preview's border follows Color 1.
      - Both pitch pages' hero cards again, at 1280 and 390 px, in both engines.
    - **Two things seen, for him to judge or to know.** (1) Held over the wall, the card's
      band of light breaks the pinstripes, which look lightly dashed under it: the band's
      lines lean only a little from upright, so one crosses a stripe over a longer stretch
      than it crosses a ray's edge on the plain stock card. It is quiet. The collab stock is
      still a pale face, at the pale strength. (2) Measured, not seen: at the link picture's
      size a card is 960 px wide, a stripe falls on 0.8 of a pixel a unit, and one hairline in
      five lies between two pixels. A browser draws that one a little paler and the server's
      renderer a little heavier, by about a tenth. Enlarged five times, neither shows.
    - **Seen, and not this build's.** In a link, saved, 3:2, or square picture the card's
      frame sits about 3 px right of centre and 3 px low in its box. `app/_og/wordCard.tsx` is
      untouched here, so every card on main has it. Not changed.
    - **Not seen by anyone.** A real phone, and Firefox. An encoded share video (its frames
      were drawn). The chain game's own screens with a collab word (the same card was drawn in
      those states through a harness). A token's live card. The plastic case with a collab
      word (read in code only). The console with a real sign-in and a real set. Any real set
      in production. The player docs as Mintlify renders them.

88. **The Jackpot page, refined: the pot and the next word first, every word of yours with a fix
    beside it, and the recent jackpot words read from the chain.** (starl3xx, 2026-11-29: "can
    you take a stab at refining the Jackpot page? think through how players will interact with
    this page, the things they'll want to see at a glance, the quick actions they'll want to
    take", with five notes, quoted where each is built; and, during the build, "there should
    probably be a filter in the 'Spell' tab for matching the weekly bounty, too".) The page is
    in the order a player asks: how big and when, am I in, what happened.
    - **"Reveal today’s word" was the practice game's stand-in for the keeper** ("currently does
      **nothing**. What's it supposed to be for?"). Onchain the keeper's daily run calls
      `Jackpot.resolve` just after midnight UTC, which reveals the word and pays or rolls the
      pot over in one transaction, so a player has nothing to press and the chain store's
      `revealJackpot` was always a no-op. The real game shows no button; the practice game says
      "Reveal it now" with "Practice only. In the real game the word is revealed by itself".
      Onchain the face-down card is the NEXT secret word (for nearly all of a UTC day, today's
      is already out), and in the minutes after midnight before the run lands the page says
      "Any minute now" instead of a day-long countdown (lib/jackpotDraws `drawState`, the rule
      the bot's /status and /jackpot already used, moved out of `telegramCommands` so a screen
      can import it).
    - **The countdown is large** (`.fig`, 3xl) and **the face-down card peeks** ("could have a
      cute, subtle animation like it's waiting to be revealed"; `cards/WaitingFaceDown`): every
      9 s, on a mouse's arrival, and on a tap, its right edge lifts 2° off the page about its
      bottom left corner, fumbles once, and drops back (1.25 s). A moment on a fixed beat,
      never a loop and never the rarity's beat; only the face turns, so the solid shadow shows
      under the lifted edge; none with reduced motion, on a low-power device, or off screen.
      FaceDownCard is still given nothing about the word. My reading: the angle and the beat.
    - **"Your 26 words in the running"** ("could be combined… and then the words below could
      also show words that *aren't* in the running, dimmed, and let users act on them"):
      `RunningWords` and its rules `inTheRunning.ts` (pure, tested). Words in are chips; the
      rest are the same chip dimmed (a dashed outline, secondary ink) with a mark for asleep or
      for sale. Under them, one tap each: "Wake all N" (`useWake`, sleepy and asleep alike) and
      "Stake X" for the connected wallet's own unstaked words (up to three, then "N more" to the
      Collection: there is no batch stake). **"Wake all" only where it is all**
      (`wakeAllCovers`): `feedAll` wakes every sleepy word the player has, so the bounty's card,
      which lists some of them, gives each its own "Wake X" and never charges for the rest. A word for sale or in another wallet gets a line
      and no button. "Your letters spell another word" offers Spell. Unknown words say so.
    - **The recent jackpot words come from the chain** ("isn't reading from the contract, but
      it SHOULD… if there was no winner, what the words was (and its rarity), how much rolled
      over"): /api/world serves `draws` (lib/world `scanDraws`: JackpotWon, JackpotRolledOver,
      and WordRevealed read once each from the generated ABIs, the newest 30), each day's word
      paired with its result by lib/jackpotDraws `drawsOf` (the reveal in the result's own
      transaction, hashing to its tokenId: the bot's `lastDrawOf` is now its first), its day the
      JACKPOT event's UTC day (never AnswerChain's counter; checked on Sepolia, where
      `lastResolvedDay` was 20,787 after 5 reveals). The latest is face up with its rarity and
      what happened ("Nobody held it, staked and awake, so 403.70M rolled over", a winner's
      name, or the player's own card cheering); earlier days are rows of date, word, rarity,
      and who won or what rolled over. Rarity is the game's, on the client (`useTierOf`). A
      failed read is "couldn't be read", never "no words yet". The practice game makes up three
      days, as its Market makes up a stall. Onchain a player who held today's word sees
      "JACKPOT!" at the top of the pot.
    - **The bounty's matching words are the same chips** ("couldn't they just be presented like
      the 'Your words in the running'?… it could also recommend words you COULD spell"): the
      bounty counts the same words (staked, not asleep), so `RunningWords` serves both, and
      "You could spell" lists theme words the connected wallet's letters spell that nobody
      holds, none for sale or held back (rarest first; nothing until the owners and the sets
      are known). A tap puts one on Spell's rack with **Spell's new bounty filter** on
      (`nav("claim", "bounty")`; `spellList`'s `bounty`, a chip counted like the others and let
      go by Show all). The WordCard list is gone from the bounty.
    - **Seen:** the practice game at 390, 768, and 1,280 px in a Paradev browser pane (Chromium),
      no console error, no sideways scroll; the peek at its peak at real size with motion on;
      the bounty link landing on Spell with its filter on. `screen-bounty.jpg` is taken again
      with the docs script's settings (stitched from three strips: Playwright's browsers would
      not start in that session). The chain read was run against Base Sepolia (five days,
      FETUS to NOMAD, every one rolled over). **Not seen:** the chain game's page itself (no
      wallet in that session; its parts are tested with real-shaped days), WebKit, a real phone,
      and a real win.
    - **Every face-up card on the page opens its word** (starl3xx, the same day, after the
      merge: "I'd like to be able to click today's word in the Jackpot tab (the card) to bring up
      the same options… that the listed previous drawn words do... seems weird to not be able to
      click it. kind of an oversight"): the latest word's card, the winner's own card, and the
      practice game's revealed card open the word as an earlier day's name does (`useOpenWord`:
      the player's own word view for a word they hold, the lookup otherwise). The card is INSIDE
      the button (`FaceUp`, `.card-open`), never under one laid over it as the Bag's `.sc-open`
      is: the winner's letters watch the pointer, and a button over them would take it. Like the
      Bag's card it answers with the pointer and the focus ring alone, and does not lift.

89. **The plastic case's sticker says nothing the card says; the back shows it through the
    plastic; the side goes all the way round.** (starl3xx, 2026-11-30: four notes, quoted where
    each is built.) Amends #42.
    - **The front's sticker** ("on the front, the sticker shouldn't repeat anything that's
      already on the card. It should have the Lexigotchi seal (but it should fit on/inside the
      sticker), 'Authenticated [date]' fake barcode + lexigotchi.fun"). It has the game's seal
      (logo B, round), "Authenticated" over the day the word went into its case, and a made-up
      barcode over lexigotchi.fun. "One of one", the number, and the rarity are gone from it:
      the ribbon says them. The day is the case's own (`since`, from its `word_picks` row). It
      is left out while unknown, and never guessed. The seal is sized by the sticker's height,
      never by its text, and stands at least 2 px inside the inner rule on every side (measured
      at 320 to 768 px; the old seal crossed the rule on a phone). The sticker is at least 40 px
      tall (it was 34), so the two lines and the barcode fit. The barcode (`barcodeBars`) is
      drawn from the word, so each case's is its own. It encodes nothing. **Its text is Söhne**
      (the same day, during the build: "text on the sticker should be Sohne, not serif"), in
      sentence case, since Söhne capitals are how the game sets a word. My readings: the layout
      (the seal, then the two lines, then the barcode over the address), a barcode from the
      word, the sentence case, and the weights (500 for "Authenticated", 700 for the day).
    - **The back has no label** ("there shouldn't be anything on the label on the back; it
      should be 'see through' to see the sticker/s on the front"). Its label is gone: who found
      the word and when it was cased (the card's back says both), and "Sealed by Lexigotchi".
      Where it was, the front's sticker shows through the plastic, mirrored as it is seen from
      behind, and a little dimmed. My reading: the sticker's print seen mirrored, not its blank
      paper back.
    - **The side is closed** ("when rotating the card, the side of the case isn't complete").
      The four straight runs stopped where the rounded corners begin, so a turned case showed
      a side with its corners open. Each corner is now three chords on the corner's arc
      (`caseCorners`, pure and tested), ruled only along the two faces, so the side reads as one
      band. Reduced motion still hides the whole side.
    - **"There's no bottom border, the card extends all the way to the bottom" was the proposal
      page, not the game** (the owner, the same day: "the missing bottom border was something I
      saw looking at the original artifact in Safari"). In Chromium the game's back keeps its
      bottom border on the Today stage, in an opened word, and in a case alone, from 320 to
      768 px, at rest and mid-turn. Nothing here changes for it. The game's case has not been
      seen in Safari (WebKit could not be run in this session): look at its back there once a
      case can be seen.
    - **Seen and not seen.** Chromium, at 320, 390, 424, 600, and 768 px: at rest, turned
      over, edge-on, tilted 22° up and down, and held mid-turn by a real mouse drag. Not seen in
      WebKit or on a phone. Cases are still not listed, so no player has one yet.

90. **A case is bought once; each word it goes on costs a one-time $1 in $WORD, paid through a
    reusable fee contract, ItemFees.** (starl3xx, 2026-11-30.) Amends #42's "one case holds one
    word".
    - **The rule** (the owner: "a player buys the slab from the shop for $5 USDC, then in order to
      equip it on one of their words, they pay a one-time $1 fee in $WORD - that word can
      forever have a slab, then, and they can do that on as many words as they want. faces would
      stay the same (no $WORD fee to equip)"). His answers the same day: the $5 is one-time per
      player; the case is an NFT (the Cosmetics token that rehearsal #5's Shop mints); it does
      NOT travel with a word; once a word's $1 is paid, the player may take it out of its case
      and put it back for free; the fee "would be split the same way pack/roll/claim etc are";
      and the Shop's rule that no Shop money reaches the jackpot doesn't apply ("the slab fee is
      post-shop, so that's fine").
    - **ItemFees** (`contracts/src/ItemFees.sol`; the owner: "something we can reuse for other
      items if we want, and potentially for different $WORD amounts"). For each Shop item id the
      owner sets a dollar price and the FeeRouter source whose split it takes. A payer pays in
      $WORD at Letters' peg (the Shop's own conversion), capped by `maxWordIn`, straight into the
      FeeRouter, and `paid[item][target][payer]` is set for good. A fee that rounds to no $WORD
      is refused, never free. The router and the peg are owner-set, so the record of who paid
      outlives a new suite. It checks nobody's holdings: a staked word is held by the Staking
      contract, and a player's wallets are linked off chain, so the game decides what a paid fee
      allows. Tested in `contracts/test/ItemFees.t.sol`, with the FeeRouter's books checked
      after every payment.
    - **Confirmed by the owner the same day** (asked as my readings): the fee is set in dollars and
      paid in $WORD at the live rate, not a fixed $WORD amount ("yes, fee is priced in dollars at
      the live rate"); the case's source is PACK_MINT, the pack's 75/10/10/5 ("yes it uses the
      pack's fee split"; the console's live numbers don't sum fees by source, and `FeePaid`
      keeps case revenue apart); a profile that no longer holds the case NFT shows no case ("yes
      the case disappears if the player no longer holds the case NFT"); and players read "case",
      never "slab" ("case, not slab"; `slab` stays only as the stored style, `CASE_STYLE`, and
      in his quoted words).
    - **Still my readings:** paid per wallet (the game reads every wallet linked to the profile
      and offers no second payment when any has paid), and the name ItemFees.
    - **When:** deployed after rehearsal #5 (`docs/next-redeploy.md`, section 5, step 13), since
      it points at the new FeeRouter and Letters. The player docs change in the PR that lists the
      case.
    - **The game's side** (the PR after the contract's). `lib/shop/cases` drops the count: a word
      goes in once the profile HOLDS a case (the Cosmetics token, in any linked wallet) and one of
      its wallets has paid that word's fee, and a profile that holds no case shows none. The fee is
      read from the chain every time (`lib/shop/caseFee`, one multicall: each case item's fee and
      quote, and every (item, wallet) payment), never stored, so a payment that landed counts even
      when saving the case after it failed. `PUT /api/cases` checks both (409 `no_case`, 409
      `not_paid`, 503 when a read fails); taking a word out checks nothing. The Case panel offers
      "Put CRANE in its case: <the fee> $WORD" (`payCaseFee`: the action gate, exactly the fee
      approved, the quote as the cap, never sponsored), then saves the case, asking again for a few
      seconds while the server's read of the payment catches up. Nothing is offered until the
      registry names ItemFees and a case item has a fee set.

91. **The bot answers `/leaderboard`, and tags a linked player in the group unless they turned it
    off.** (starl3xx, 2026-11-30.) Changes what the player docs promised when Telegram linking
    shipped (migration 0020): "Your Telegram account is never shown to anyone".
    - **The ask:** "can you build a /leaderboard command into the bot that tags the people in TG
      (if it's connected) and uses their player usernames if not", with `/leaderboard words`,
      `/leaderboard letters`, `/leaderboard all time letters`, `/leaderboard month words` "etc".
    - **His choice on consent** (asked, because the player docs promised "Your Telegram account
      is never shown to anyone", and a tag shows which Telegram account plays which profile):
      "Tag unless turned off". A linked player is tagged by default; the profile's Telegram row
      has a "Tag me on leaderboards" switch; the docs' promise now says where the account is
      shown and how to stop it; the tester note tells the players who linked under the old one.
      The two other answers offered: tag everyone with no switch, or tag only those who turn it on.
    - **The boards are the game's** (the shared world's, top 10 of its 25, the screen's words from
      `lib/boardInfo`), so the bot and the screen never disagree.
    - **My readings:** a tag only in the beta group, never in a private chat (anyone on Telegram
      can message the bot, and a tag there pings nobody but shows the link); only a player
      Telegram says is in the group now (players link for reminders without joining); a person
      pinged at most once in 10 minutes, shown in between by their Telegram name with no "@"
      (each answer can notify ten people, and anyone may ask ten times a minute); the switch
      kept with the reminder choices under a key of its own, so no migration; and an unknown
      board word answered with the list of boards.
    - **Not tested:** a real tag in the group. The first one is the proof.

92. **A wishlist: the words a player wants come first wherever the game names one.** (starl3xx,
    2026-11-30.) "I wish I could 'wishlist' words in the Dictionary... for example, I wanted the
    word NIGHT but didn't have a G... adding NIGHT to my wishlist would help the game promote that
    word first if it became available to spell (instead of other random words)."
    - **His four answers:** kept on the profile in a new table ("Yeah new database table is
      fine"), the first two alerts (a letter that finishes a wished word is for sale; a wished word
      is for sale), private ("Private"), and at most 12 words ("Limit of 12 is fine by me").
    - **Built in two parts.** This part: the heart on a word's view, the order, the Dictionary's
      Wishlist chip and a heart on each wished word's entry, the table (`word_wishes`, migration
      0027), and the private route (`/api/wishes`). The alerts are the second part.
    - **One order:** `rarestFirstBy(tierOf, wished)` (lib/market/deals) puts a wished word first,
      and the game takes it from ONE hook (`useWordOrder`), so the pack's "Now you can spell", the
      bought letters' claim, the word view's "would also finish", the Jackpot page's "You could
      spell", and the Market's letter lists name the same word. Today's next steps, Spell's
      "Rarest first", the Market's picks, and the Dictionary's "Closest first" (within words as
      close) take the wishlist too. "A to Z" stays alphabetical.
    - **It changes what the game points to, never luck:** packs draw by fixed odds.
    - **My readings:** the list is kept in the browser first and sent to the profile under a
      session the player already has, so a heart never asks for a signature (the card faces'
      way); a change is sent one word at a time, never the whole list, so a browser that is
      behind can't take off what another device added; a wish ends when the player holds the
      word; the heart is ink (it means "your choice", not spend or care) and is not on the
      player's own words; the Wishlist chip shows once the list has a word; a held word stays
      hidden in the Dictionary, wished or not.
    - **The alerts** (the second part; his choice, asked after this part: "Own reminder, on"): kind
      `wish`, "A word on my wishlist", ON by default, for both: a wished word for sale on the
      Market, and the one letter that finishes a wished word nobody owns. One a day at most; each
      word or letter once a week, a letter under the deal alert's own mark so the two never repeat
      each other; the deal alert names the wished word for a letter too. Never a mailbox note: a
      note is public, and a wish is private. My readings: a word for sale before a letter, the
      cheapest listing, the newest wish first, and the 💛 in Telegram.

93. **Operator Dictionary tab with private launch holds, live collab pitch availability, and
    Clanker as public Founding Partner #1.** (starl3xx, 2026-11-30; PRs #457 and #460.) Clanker
    confirmed as Founding Partner #1 (taking 1 of 2 free launch collab slots), with ToadyHawk
    approving public Founding Partner placement ahead of mainnet while keeping Clanker's five-word
    set private until mainnet launch so testnet isn't muddied or spoiled.
    - **Private holds outside `word_sets` (`app_values`, `admin.dictionary.plan`):** `word_sets` is
      scoped per `chain_id` and directly drives the active network's Merkle root and locked slots.
      Keeping pre-mainnet sponsor reservations (`kind: "sponsor"`) and internal themed-set drafts
      (`kind: "themed"`) in `app_values` (migration 0026; no new migration) avoids muddying Base
      Sepolia, carries cleanly across networks, and keeps every private word list out of this public
      repository.
    - **Strict leak boundary (`lib/admin/dictionaryPlan.ts` `pitchAvailabilityOf`):** `/collab/[partner]`
      is `force-dynamic` and reads only `PitchAvailability` (`foundingTaken`, opt-in
      `foundingPartners` when `showFoundingPartners` is enabled, and a flat list of `sponsor`-held
      words with `blockOnPitch: true`). `themed` buckets have `blockOnPitch` structurally forced
      `false` on read, write, and projection; bucket names, notes, and partner-to-word links never
      leave the server-gated `/api/admin/dictionary` route.
    - **Operator Dictionary tab (`tabs/DictionaryTab.tsx`):** full 4,584-word browser (search,
      status, natural rarity via `tierWith(..., NO_COLLAB)`, category, quick-assign `+ Hold`),
      candidate word-list checker across sponsor holds / themed plans / active sets / onchain
      claims, optimistic concurrency on `rev` via `swapValue` (keeping the fresh POST payload in UI
      state so rapid saves don't race `reload()`), `foundingTaken` bounded to `FOUNDING_SETS` (2),
      and one-click export to `SetsFile` JSON for mainnet `/admin → Sets → Import`.
    - **Collab pitch cleanup & public Founding Partner strip:** removed `/collab/clanker` and its
      `public/collab/clanker-*` illustration files; updated Base's illustration words to `BASED`,
      `DENIM`, `BUILD`, `COINS`, `CHAIN` and refreshed `CollabWordsExplorer` quick-try chips. Added
      a **Founding Partner** strip right below the 4-stat bar on `/` (`LandingPage.tsx`) featuring
      Clanker's official `#8A63D2` Brand Logo Mark (`public/partners/clanker-mark.png`, scaled only)
      linking to `https://clanker.world`, revealing zero set words before mainnet.

94. **A round: several loose letters rolled at once, each an ordinary roll.** (starl3xx, 2026-11-30.)
    A tester asked: "Like you have all your lowercase letters and you want to take a shot at raising
    more than one to a capital letter in one go… maybe get real lucky and 3 get raised on rare
    occasions." His condition: "I would only consider it possible if it retained the same relative
    odds." Then, after the feasibility answer: "yeah you can build it and make it part of tomorrow's
    redeploy (along with the corresponding UI updates, doc updates, etc)."
    - **Same odds, by construction.** A round is one ordinary roll per letter: its own full fee, its
      own commit, its own pity snapshot, and its own reveal, decided by the same draw as a single
      roll (`drawSuccess` on the commit id). "Three raised at once" is only the product of the
      chances: three fresh letters at 40% raise all three 6.4% of the time (about 1 in 16), two
      28.8%, one 43.2%, none 21.6%. No discount, no shared draw, no bonus for a bigger round, so the
      sim and the solvency results don't move.
    - **One copy of each letter a round.** Rolls allows one open roll per (owner, letter) (the audit
      fix: two open rolls on one letter would share a pity snapshot, and a player could bank signed
      successes at the cap), and the new call keeps that rule: a repeat reverts `RollOpen`. A player
      with three e's puts one in a round, and the next round's e rolls at the pity the first left.
    - **The contract** (Rolls, shipped with Base Sepolia rehearsal #5): `commitLooseRolls(uint8[])`,
      one transaction for every wallet, one transfer of the fees, routed as ROLL. The reveal needs
      nothing new: `/api/roll/reveal` takes `commitIds` and the relayer finishes a round in ONE
      transaction through Multicall3 (`aggregate3`, `allowFailure`), reading each letter's outcome
      from its own event. One request is one rate-limit step. The registry's `rollRounds` says a
      network's Rolls has the call; the game offers a round only then (the practice game always).
    - **My readings:** a round holds at most 5 letters (`params.roll.roundMax`; a UI limit, so "pick
      for me" can't cost more than a player expects; I proposed it and he said build it); loose
      letters only, since a word's letters can be rolled one at a time and a word with a repeated
      letter could put only some of them in; "Pick for me" picks the best odds first; the sheet
      says the chance that all of them are raised; a miss can roll again from the result. A roll
      whose result isn't known is "Finishing", never a miss, and nothing is offered again until
      it is finished.
    - **Word cards too (starl3xx, 2026-12-02):** multi-roll now lives inline inside the Word sheet's
      "Raise to UPPERCASE" card (Option 2: starts cleanly deselected with live per-slot odds,
      tactile ink `✓ XX%` selection pills underneath, **Select all** / **Clear**, duplicate-letter
      slot swapping once a repeated letter is picked, and one gold Roll button launching
      `WordRollRoundSheet` directly). Onchain: batches
      `commitWordRoll` calls immediately on Base Sepolia (1 confirmation on ERC-5792 smart wallets,
      sequential fallback with landed-commit recovery on legacy EOAs), AND adds native
      `Rolls.commitWordRolls(uint256 tokenId, uint8[] positions)` behind `wordRollRounds` for
      mainnet so every EOA gets a single transaction too. Also fixed `Collection > Letters` spacing
      by giving `Part` an `action` slot (`items-center`, `pb-3`, `mb-3.5`) so the gold button's cel
      shadow breathes cleanly above the 3px ink divider rule.

95. **The owner key can't name itself to the pots or the letter roles, and the keeper is capped.**
    (starl3xx, 2026-12-01.) Writing
    the Terms of Service listed the owner key's powers plainly, and two stood out: `FeeRouter.setPayers`
    let the owner key name itself (or any wallet) payer of the Rewards Pool, the jackpot, and the
    bounty, and so take everything in them; `Letters.setUpgrader` / `setForger` appointed roles that
    burn any holder's letters without the holder signing. His answer: "we should make it so the owner
    key can't set itself as those things... esp. before today's redeploy". Asked how strict, he chose
    **"contracts only, set once"**, and asked whether to cap the keeper too, **"cap it"**. In
    rehearsal #5 (`docs/next-redeploy.md`, section 2):
    - **Payers:** set once, in the deploy, each a deployed contract that isn't the owner. A payer bug
      needs a whole-suite redeploy (the suite is redeployed together anyway).
    - **Letter roles:** an upgrader is added only before `lockUpgraders()`, which the deploy calls
      after Rolls and Words, and only as a contract that isn't the owner; removing one always works.
      A Forge is named once (a contract, not the owner) and can be switched off, never replaced.
    - **The keeper's epochs:** checking the keeper found the same hole one step away. It opens each
      earnings day with a root of who gets paid, and it could open one for a whole bucket paid to any
      wallet. Now the YieldDistributor opens only TODAY's UTC day, for at most 1% of the pool (the
      game's own rate, a constant), and the Bounty only the week that just ended. A rogue or leaked
      keeper key can misdirect a day's 1% or a week's bounty, never a bucket at once. The keeper
      already numbers and sizes its epochs this way (`tests/owner-key-limits.test.ts`).
    - **What is left, and the Terms say so:** the owner key still appoints the keeper and could
      appoint itself, so it could misdirect up to a day's 1% of the pool and a week's bounty (never
      "can't take the pots"); the seed's holder knows the jackpot's words; the first wiring at
      deploy (checked on the chain after the day); the one Forge it may name later;
      `recoverUnclaimed` after a claim window (bounded by the caps); and every price, split, and
      parameter setter.
    - **Missed, and found by Bugbot on #482 the same day:** `Words.setRolls`, `Words.setPrestige`,
      and `Rolls.setStaking` stay open (any nonzero address, at any time, the owner key's own
      included). A replacement could raise any word's letters or add ascension stages past the
      last, free, so it is one more way to steer a day's 1% and a week's bounty. /terms says so.
      **Decided the same night: "Add a lock, use it later."** Each now takes only a deployed
      contract that isn't the owner (Rolls' Staking may also be unset), until the owner's one-way
      `Words.lockRaisers()` / `Rolls.lockStaking()`. The deploy calls neither, so Prestige can still
      be replaced while the game is tested; the owner locks them before mainnet, when Rolls,
      Prestige, and Staking are final (`docs/next-redeploy.md` section 7), and /terms changes that
      day. Until then it is a lock, not a limit: the owner could name a contract it deployed.
      "Contract only" (here and for the payers, upgraders, and Forge above) is `code.length > 0`,
      which a wallet with an EIP-7702 delegation passes: the checks refuse the owner key itself,
      not every wallet, and the Terms say only that.

96. **A Terms of Service and a Privacy Policy, Starl3xx Labs LLC's, written against the code.**
    (starl3xx, 2026-12-01: "research and put together a Privacy Policy and Terms of Service for
    Lexigotchi for me? They can go under my company Starl3xx Labs. I believe I also have them for
    walletlink, if that helps.") Modelled on walletlink's pages: plain words, and every period and
    figure read from the code that enforces it (`lib/legal.ts`; `.claude/rules/legal.md`). His
    answers, each asked:
    - **Where:** site pages, `/terms` and `/privacy`, linked from the landing footer, More, the
      connect panel, and the docs' footer. **Contact:** help@lexigotchi.fun. **Disputes:** as
      walletlink's (Wyoming law and courts, no arbitration, a class waiver, 30 days to resolve
      first). **Age:** 18, or the age of majority where the player lives.
    - **The jackpot's seed: "disclose only".** Starl3xx Labs holds the seed, so it can know future
      answers, and the Terms say so; its people are not barred from playing (I recommended a bar).
      The Terms carry a jackpot rules section, a sanctions clause, and a your-own-law clause (he
      chose all three, and no named list of excluded places). None is a check the game makes.
    - **The owner key's powers: "list them plainly".** Checking them found two a player would not
      guess (`FeeRouter.setPayers` let the key name itself payer of all three pots;
      `Letters.setUpgrader` / `setForger` roles burn any holder's letters), and a third behind
      them (the keeper could open an epoch for a whole bucket). He closed all three for rehearsal
      #5 (#95), and the Terms list what is left. A test holds every `onlyOwner` function to words
      on /terms.
    - **One set of Terms for the test game and the real one:** the beta section shows while
      `isRealEconomy()` is false.
    - **Retention: "cleanup first".** Nothing deleted anything on a schedule, so a daily job
      (`/api/cron/cleanup`, its own PR before this one) deletes the single-use codes a day after
      they expire, and the policy can say "within two days". Everything else is "until you ask us".
    - **Neynar's analytics inside Farcaster and Base App** (Amplitude, `analyticsEnabled`): kept,
      and named in the policy.
    - **$WORD:** Starl3xx Labs launched it, runs Let's Have A Word, and holds the team's $WORD. The
      Terms say so.
    - **My readings, each "okay" (2026-12-01):** a player may show their word's card for their own
      use and sell it, and the art, characters, and name stay ours (no rights in the dictionary
      word itself); 30 days' notice before the game shuts down, and a mailbox note 14 days before a
      change to the Terms that matters; the liability cap is 12 months' fees or $100; no refunds;
      misuse is met by refusing service, never by touching what is onchain; the connect panel's
      notice line. **The source:** "MIT is good", then "code MIT, art reserved" (the LICENSE file,
      its own PR). **Players whose wallet connects by itself** never see the connect line: a
      mailbox note to everyone when the pages go live (his choice; its words go to him first).
    - **help@lexigotchi.fun** forwards through ImprovMX (his choice: his inbox stays private): its
      two MX records and its SPF record are in Vercel's DNS, and he made the alias.
    - **Not done here, and said so:** no counsel has read either page; the jackpot still has no
      free way in; the game checks no age, place, or sanctions list; there is no self-serve
      account deletion (a request goes to help@lexigotchi.fun). The docs lines that said less than
      the Terms were fixed in their own PR, except the Shop's "can't be traded", which changes on
      the redeploy day (`docs/next-redeploy.md`).

97. **Held words stay private: a set's kind, an import that updates by name, a teaser at reveal,
    and no list of held words anywhere public.** (starl3xx, 2026-12-01, before rehearsal #5: "Never
    put a held word anywhere public"; "we're holding words back from launch: 14 themed sets ...
    plus sponsor reserves".) This reverses the 2026-11-26 choice of "one unlabeled list" (#51).
    - **The kind (`kind` in the import file; the table's `type` column, no migration):** `themed`
      (the default, stored as `standard`), `collab`, or `reserve`. A reserve holds its words back
      like any set and is never teased or shown: no locked slot, no reveal (`revealProblems`), no
      dates, no reminder. To release its words, change its kind first.
    - **The import updates by name** (`replaceDrafts(..., { byName: true })`): the drafts the file
      names are replaced, the rest are added, and every other draft stays, so two files go in one
      after the other (the old import replaced every draft, and a second file deleted the first's
      sets). A set players have seen is left as it is, with a warning. Checks: five letters and in
      the dictionary; no word in two sets or reserves (the file, a revealed or released set, or a
      draft the file leaves be); headliners from the set's own words; two sets of one name are
      refused; a themed set of other than 20 words is a WARNING. The summary is counts only: by
      kind, and by each word's tier in the FULL dictionary. Errors name a word to the operator
      only, on the gated admin route.
    - **The teaser:** a revealed THEMED set shows its name and its headliners, never its other
      words (`publicSets`, `more: true`). A revealed collab set still shows its five: its card and
      its Legendary rarity start at the reveal, and the server's tree reads the collab words
      through `publicSets` (so trimming a collab's words there would change roots and payouts).
    - **SUPERSEDED by #111 (2026-12-02): the browser is sent the words on offer, and no held word
      is shown anywhere.** **No list of held words leaves the server.** `GET /api/dictionary/sets` gives the sets and two
      counts, and no `held` list: the dictionary is public, so a list of what is held, or of what is
      offered, names them all. The game learns a held word one word at a time, when a claim's proof
      answers `not_released` (`components/game/heldWords.ts`), and treats it as held from then on.
      Until then a held word reads as unclaimed in the Dictionary and Spell, and the claim says
      "X joins the game in an upcoming themed set." (`lib/sets/copy.ts`, the one sentence, also the
      bot's). The collab pitch pages no longer get the admin plan's sponsor holds
      (`pitchAvailabilityOf` carries none): their props reached every visitor's browser.
    - **`isHeld(word, at?)`** (`lib/sets/server.ts`, replacing `isHeldBack`) is the one server
      question: now, the sets and the chain's root; at a past time, the sets (`isHeldAt`, pure).
      Null is "can't tell", never "no". `heldNow()` gives the whole set to a server path that picks
      words, never to a reply.
    - **What can only be slowed, never kept secret** (said in the admin's Sets tab): the proof
      route answers one word at a time (60 per 10 minutes per address, and `allow()` lets every
      request through when Upstash is down); and every claim on the chain carries a Merkle proof
      whose neighbouring hashes say which dictionary words the tree leaves out. Keeping the list
      secret against the chain needs salted leaves in Words: a contract change, the owner's call
      (made the same day: #108).
    - **The jackpot** still reveals its word onchain at settlement (`Jackpot.resolve` →
      `AnswerChain.reveal`, plain text in calldata and in `WordRevealed`), so a held word drawn
      before its release is public on its day; the contracts are not changed. In the GAME the word
      stays hidden until its set is released (`lib/sets/sealed` `sealDraws`, in the world read):
      "That day's word is part of an upcoming themed set. The jackpot rolls over." (`HELD_DAY`), the
      same in the bot's `/jackpot` and daily recap, and a held word is in no list of drawn words.
      Once released, the word shows with "revealed at the X drop" (the set's name). Sets that
      can't be read hide every rolled-over word. Nobody can own a held word, so its day always
      rolls over in full, and rollovers stack in `FeeRouter.jackpotBalance`. The admin's Sets tab
      counts the days that rolled over on a word held on its day (`lib/sets/rollovers`).
    - **Search engines index a claimed word's share page only** (`/s/[text]`, `robots`): every
      unclaimed word gets the same answer, so this says nothing about which words are held.
    - **A test network's release is tried on a throwaway set**: `npm run sets -- test-drop` (test
      networks only, once) makes a themed draft of 5 words picked at random from the words claimable
      now, and never prints them. The real sets are imported held and never released there.
    - **The launch counts in the docs and on the landing page** (`lib/launchCounts.ts`, counts only:
      307 held, 280 in 14 themed sets and 27 in 2 reserves, by tier) give "Lexigotchi launches with
      4,072 claimable words"; `tests/launch-counts.test.ts` holds every quoted count to them. The
      game counts live from the database instead.

98. **Tabletop Delight & Motion System: eight tactile primitives, zero extra runtime libraries.**
    (starl3xx, 2026-12-01: reviewed `ui.shadcn.com`, `beui.dev`, and `rareui.com` for smooth UX and
    delight; approved all eight upgrades and asked that they be locked in permanently for all future
    design work.) Shipped across three PRs as 100% original pure-CSS springs and lightweight React
    hooks (zero `framer-motion` / `motion` deps, zero copied third-party code), themed for both
    Daylight and Night Table and gated under `prefers-reduced-motion: reduce`:
    1. **Traveling spring nav highlights** (`GameApp.tsx`, `globals.css`): mobile `BottomNav`
       glides `.nav-dock-thumb` across its 5 columns with a `-2px` active icon settle; desktop
       `SideRail` glides `.rail-thumb` inside `.tray-scroll` via `useLayoutEffect` + `ResizeObserver`.
    2. **Rolling odometer digits** (`TweenNumber` in `primitives.tsx`): renders pure text at rest
       and rolls only changed digits vertically (`.odo-in-up` / `.odo-in-down`) on value changes.
    3. **Morphing copy-to-check** (`CopyMorph.tsx`): copy buttons (`CopyLink`, `WordScreen`) morph
       smoothly into a teal checkmark and back.
    4. **Swipe-down-to-dismiss mobile sheets** (`Sheet` in `primitives.tsx`): grab handle +
       pointer-drag dismiss on phone widths without fighting inner scroll or desktop modals.
    5. **Stacked index-card toasts** (`Toaster` in `primitives.tsx`): fan-out on hover/focus plus
       horizontal swipe-to-dismiss.
    6. **Tactile hold-to-confirm** (`HoldButton` in `controls.tsx`, wired to `WordSheet` Dissolve):
       800ms clipped left-to-right candy fill on hold, plus accessible 2-step arm → confirm for
       quick taps, keyboard, and assistive tech with repeat-key and release-tracked click guards.
    7. **Instant tabletop tooltips & desktop `⌘K` Quick Jump** (`Tooltip.tsx`, `QuickJump.tsx`):
       crisp cel tooltips on desktop icon buttons, and a native top-layer `<dialog>` palette
       (`⌘K` / `Ctrl+K` or `SideRail` trigger) for rooms, quick actions, and live 5-letter
       dictionary/owned-word lookup.
    8. **Gentle screen settle & fanned collectible deck** (`.view-in` cascade + `FannedDeck.tsx`
       on `LandingPage.tsx`): three real one-of-one `<SceneFrame small />` cards that fan on hover
       and riffle on tap using outer-card translate/rotate only (never scaling letter tiles).
    Locked in `.claude/rules/game.md` and `tests/delight-motion.test.tsx`.

99. **Concentric card corner geometry across every surface (`Outer = Inner + Padding`).**
    (starl3xx, 2026-12-01, amending #48's `2.6%` corner rule: spotted the 45° cream-margin pinch
    between the front corner medallion and the outer black card outline, and chose Option B
    `2.17% / r=13` in one sweep across every card surface.)
    - **Front frame (`lib/cardArt/looks.ts`, `scenes.ts`):** Each `33 × 33` corner medallion at
      `o = 13` now uses an asymmetric `<path>` with outer corner `CARD_MEDALLION_OUTER_R = 13` and
      3 inner corners `CARD_MEDALLION_INNER_R = 6` (matching the outer rule `rx = 13`). The card
      paper corner is `13 + 13 = 26` units (`CARD_CORNER = 26 / 1200 = 2.1667%` horizontally,
      `3.8519%` vertically) — `0.0u` diagonal margin error and generous clearance around Rare's
      square mark.
    - **CSS `border-box` concentricity (`globals.css`):** Because CSS `border-radius` measures the
      OUTER edge of a border, `.card-corner`, `.sc-framed .sc-face`, `.tt-card`, `.card-stand::before`,
      `.sc-open`, `.card-open`, and `.cc-card` use `calc(var(--card-rx) + var(--card-bw)) / calc(var(--card-ry) + var(--card-bw))`
      (`--card-bw: 3px` full, `2px` thumbnail, `1px` thin, `0px` bare), matching `wordCard.tsx`'s
      `innerR + bw` at every card size.
    - **Back plate (`lib/cardArt/plate.ts`):** Outer rule (`o = 16`) steps to `rx = 10` (`26 - 16`),
      second hairline (`o + 6`) to `rx = 4` (`10 - 6`), and inner field hairline (`57`) to `rx = 14`
      around the `rx = 8` field (`63`).
    - **Plastic collector case (`globals.css`):** `.cc-well` uses `calc(3.11cqw + 2px)` (`card + 1.1cqw`)
      and `.cc-slab` sets `--cc-r: calc(5.71cqw + 5px)` (`well + 2.6cqw + 3px` border), which
      `CardCase.tsx` reads for its 3D corner chords automatically.
    Locked in `tests/card-corner.test.ts` and `tests/card-stand.test.ts`.

100. **Card Pixel-Perfection Law & automated pixel-audit guardrails across every surface.**
     (starl3xx, 2026-12-01: *"the cards \*are\* the game, in many ways... it's critically important
     that we get them pixel-perfect at all sizes, across all surfaces, and against all future
     updates"* — after catching both bottom-margin clipping in `.sc-face` and horizontal SVG
     letterboxing in `SceneFrame.tsx`.)
     - **Three remaining border/margin bugs eliminated in one full-stack sweep:**
       1. **Plastic Collector Case (`globals.css` `.cc-card`):** Moved `border: 2px solid #1b1714`
          directly onto `.cc-card` (removing `.cc-card::after`, which painted 2px inward over the
          cream margin) and added `.cc-card .cf { position: absolute; inset: 0; height: 100%; aspect-ratio: auto; }`
          so cased cards keep identical margins on all four sides.
       2. **OpenSea Words Collection Banner (`lib/cardArt/collectionArt.ts`):** Sized each banner
          card outside its ink border (`w + 2 * bw` × `h + 2 * bw`, `innerR + bw`), matching
          `wordCard.tsx`. Bumped `COLLECTION_ART_LOOK` 5 → 6 and regenerated `public/brand/collection/*-6.png`.
       3. **3D WebGL Share Video (`components/cards/loop/loopRenderer.ts`):** Added `LOOP_EDGE = 0.006`,
          expanded the card plane to `(CARD_ASPECT + 2 * LOOP_EDGE) × (1 + 2 * LOOP_EDGE)`, mapped
          front/back texture sampling strictly onto the inner `1200 × 675` `faceUv`, clipped at
          concentric `LOOP_OUTER_CORNER`, and painted `uEdge` strictly outside `faceUv` so the
          video border never encroaches on the cream margin.
     - **Permanent automated pixel guardrails:**
       - `tests/card-pixel-audit.test.ts` (runs on every `npm test`): rasterizes real front frames
         and back plates via `sharp` at `156×86`, `316×176`, `384×213`, `534×298`, and `1200×675`
         and asserts `≤ 1px` Top/Bot/Left/Right parity, `≤ 1.5px` 45° diagonal concentricity at all
         four corners, and all five structural invariants across UI, Case, Banner, and Video.
       - `scripts/card-pixel-audit.ts` (`npm run cards:audit`): mounts real `globals.css` and real
         front/back SVGs in headless Playwright Chromium at 2× DPR across 8 card shells (`bag-160`,
         `bag-320`, `today-390`, `today-540`, `cased-420`, `fan-160`, `back-320`, `back-540`),
         verifying `0.0px` max margin drift across all 8 surfaces.
     - Permanently codified as the **Card Pixel-Perfection Law** in `.claude/rules/cards.md`.

101. **Mint page & Letter Odds upgrade: Collector’s Counter + Printer’s Specimen Tray (M1–M5).**
     (starl3xx, 2026-12-01, upgrading #33 to match the evolved engraved tabletop direction of
     `$WORD`, Market, Letterpress, and Night Table: chose Printer's Specimen Tray + Collector's
     Counter with "Sealed envelope" eyebrow — dropping redundant "5 pulls" — and all five M1–M5
     interactive details.)
     - **Collector’s Counter (`screens/MintScreen.tsx`):** Replaces the two stacked boxed cards
       with an asymmetric 7/5 desktop split: one focal cel-bordered `Pack of 5` card (`Sealed
       envelope` eyebrow, `GameIcon name="pack"`) beside an open-tabletop Daily Desk (`.mint-desk`
       for Daily Letter, Your Free Pack when eligible, and a quiet Market link), under a top rule
       strip that also surfaces live remaining pack supply onchain.
     - **Printer’s Specimen Tray (`components/game/LetterOdds.tsx`, `globals.css`):** Replaces
       the 26 thick yellow outlined pill bars with an open-tabletop 28-cell engraved type-case grid
       (`7×4` on desktop, `4×7` on phone: 26 letter compartments + 2-slot `Rarest pull` colophon
       so there is never an orphan row), with crisp hairline baseline gauges and full Daylight &
       Night Table theming. Still never a boxed card; zero scaled letter tiles.
     - **M1–M5 collector’s tools:**
       - **M1:** `Per pull` / `Per pack` segmented toggle powered by shared `packOdds` in `lib/letterOdds.ts`.
       - **M2:** `A–Z` (locked default) / `Rarest` segmented sort toggle.
       - **M3:** Subtle Grail diamond pip and warm gold wash on `GRAILS` (`v, z, x, j, q`), tying
         Mint organically into the Letterpress reserve.
       - **M4:** Tap-a-letter Specimen Inspector below the tray showing per-pull odds, per-pack odds
         (`%` + `1 in N`), dictionary slots, bag count (lowercase + uppercase if held), and 1-tap
         jumps to Market (`letter:ch`), Dictionary (`needs:ch`), and Letterpress (for Grails).
       - **M5:** Quiet `×N` / `need` bag count in each compartment, rendered only when the player
         holds at least one letter so empty/unconnected visitors never see 26 noisy badges.
     - Locked in `.claude/rules/game.md`, `tests/letter-odds.test.ts`, and `tests/letter-odds-list.test.tsx`.

102. **Collection & Spell tabletop polish + sealed wax-stamp `pack` icon.**
     (starl3xx, 2026-12-01: approved C1–C4 on Collection, S1–S3 & S5 on Spell — skipping S4 so
     Spell word rows keep the same `.cel-sm` outline as Dictionary entries — and adopted the sealed
     wax-stamp envelope with center diamond as the shared `GameIcon name="pack"`.)
     - **Collection (`screens/BagScreen.tsx`, `bagView.ts`):**
       - **C1:** Unified top bar pairing the `Words / Letters` switch with contextual actions (`Wake
         all`, `+ Spell`, `Mint packs`) and dropping the redundant `"Claimed words"` heading.
       - **C2:** Ruled open-tabletop earnings ribbon framing `EarningsLine` alongside a quiet
         staked/waking count.
       - **C3:** Engraved `Part` headers on Letters (`Roll several at once` right in the lowercase
         header) + compact tabletop footer strip replacing the two stacked full-width desktop buttons.
       - **C4:** `Rarest` letter sort (`LETTER_ODDS` ascending, matching Mint) + inline quick search
         when holding 12+ words.
     - **Spell (`screens/ClaimScreen.tsx`):**
       - **S1:** Asymmetric `1fr / 1.15fr` Spelling Desk on desktop placing the focal cel-bordered
         Spelling Rack card beside the open-tabletop Unused Letters tray (stacks cleanly on phone).
       - **S2:** Deduplicated claim-fee copy into one concise top rule strip + one inline fee ladder
         under the Possible Words `Part` header.
       - **S3:** Rack rarity, bounty, and wishlist preview pills + tactile `Button` (`Claim WORD · fee`).
       - **S4 skipped:** Possible word rows keep `.cel-sm` so Spell visually matches Dictionary entries.
       - **S5:** Compact 2-row filter bar (Search + `Rarest first / A–Z` on row 1; Rarity + Bounty
         chips on row 2).
     - **Sealed wax-stamp `pack` icon (`GameIcon.tsx`):** Updated `name="pack"` to the rounded cream
       envelope with flap, red wax seal (`candy`), and crisp center diamond using `--gi-*` tokens
       for native Daylight, Night Table, and dark-surface rendering everywhere.

103. **Spot-color icon polish sweep: Parlor Lamp, Sky Docs, Silver Söhne `$WORD` coin, Red Dictionary, and transparent-light accents.**
     (starl3xx, 2026-12-01: spotted the stubby bottom rays & crushed base on Night Table `lampLit`,
     the monochrome `BookBookmark` Docs button, wanted a silver `$WORD` coin with the authentic
     Söhne `W` and a red Dictionary cover, and approved transparent light/sheen on `cardCase`,
     `pot`, and `letterpress`.)
     - **Parlor Lamp (`lamp` / `lampLit`):** Replaced the bottom ray stubs and thin dome with a
       top finial, sleek shade, taller brass pedestal base, warm inner shade glow rim, and soft
       translucent downward light cone when lit (no pull-chain).
     - **Player Docs (`docs`):** Added full spot-color Sky Handbook (`sky` cover, `cardPage` pages,
       `gold` ribbon bookmark), replacing monochrome Phosphor `BookBookmark` in `GameApp.tsx` and
       `QuickJump.tsx` (and banning `BookBookmark` in `tests/game-icons.test.tsx`).
     - **Silver `$WORD` Coin (`wordCoin`):** Added `--gi-silver` / `--gi-silver-glint` tokens
       across Daylight, Night Table, and `3A` light-surface resets (`lib/gameIcons.ts`,
       `globals.css`); drew the brushed silver coin with specular crescent, fine milled ring at
       `24px+`, and the exact 13-vertex Söhne Fett `W` vector outline extracted from
       `public/fonts/soehne-fett.ttf` (zero `<text>`, SSR/OG-safe).
     - **Red Dictionary (`dictionary`):** Swapped cover from tan `wood` to crimson `candy` cloth so
       Dictionary and Sky Docs read distinctly at a glance.
     - **Transparent-light accents (`cardCase`, `pot`, `letterpress`):** Added translucent white
       acrylic sheen bands on `cardCase` (replacing dark hatch lines), a soft warm treasure glow
       behind `pot` coins, and a subtle struck-gold gleam on `letterpress` while keeping matte
       paper/wood/card icons untouched.

104. **The dictionary follows Let's Have A Word's cleanup: 4,584 → 4,379 words.** (starl3xx,
    2026-11-28: "Re-vendor data/guess_words_clean.ts from Let's Have A Word now that the dictionary
    cleanup has merged there".) LHAW #338 removed 509 words from round 41 on (66 crude, offensive,
    or sensitive terms, now in `BANNED_GUESSES`, 16 → 82; 443 fragments, foreign words, names,
    brands, and obscure terms) and added 304 (293 `ROUND_41_ADDITIONS` and 11 slang words). That PR
    lists every word. The file is copied, never edited (byte-identical to LHAW at 54c06a2).
    - **What moved:** 21,895 letter slots (was 22,920); a supply of 65,685 at 3.0× (was 68,760); the
      q supply stays 138 (46 q-words, one q each: RAQQA, the one double, left). The tiers are #105's.
      129 existing words changed tier, five Mythics left with the cleanup (BURQA, QUINN, RAQQA,
      ZHONG, ZYNGA), and eleven dropped to Legendary:
      - **Mythic → Legendary** (11): BUGGY, FJORD, FLUFF, GIZMO, JERKY, JUDGE, JUMPS, JUNKS, KLUTZ, PUFFY, UNBOX
      - **Rare → Legendary** (8): BUNCH, CHICK, DUCHY, FIGHT, FUNNY, KNICK, PRIVY, THUMB
      - **Legendary → Rare** (10): AXIOM, BUDDY, FROZE, GAZED, HELIX, JITSU, LUCKY, SIXTY, WIDOW, YEEZY
      - **Uncommon → Rare** (9): ADVIL, DITCH, HATCH, HOVEL, MATCH, THANK, VALID, VICAR, VOCAL
      - **Rare → Uncommon** (39): ABBEY, APPLY, BADLY, BALDY, BAYOU, BEBOP, BEEFY, BELCH, BENDY, BLUNT, CUBED, CURLY, DAWGS, DULLY, FEMUR, FOOTY, FORGO, FORTY, FUNDS, GOLLY, HILLY, LOVEY, LURCH, MOWED, MYTHS, PENGU, PERKY, POKEY, PROWL, RELAX, SAGGY, SMURF, SWAMP, THYME, TWERK, UNFED, WAGED, WIPED, WORRY
      - **Common → Uncommon** (12): CAVES, CHAAT, CIRCA, HARAM, HEATH, HONOR, INNIT, MACRO, OINKS, PRION, RINKS, ROVER
      - **Uncommon → Common** (40): ALOOF, BUSED, CLIPS, DEITY, DELHI, DIRGE, DITSY, DOPED, DRAWS, ELEGY, FARCE, FATED, FRESH, GOLDS, KILLS, LOBED, LODGE, LOUSY, MEALY, MERRY, NUKES, OGLED, OUTDO, OWLET, PRUNE, PULLS, RIDGE, SCARF, SKILL, SPURN, STOMP, SURLY, SWAYS, TEMPO, TOWEL, WADER, WARDS, WEEKS, WELDS, YIELD
    - **When it can merge:** in the window on the redeploy day of 2026-12-01, after the 00:05 UTC
      keeper run and before the deploy. Earlier, the Sepolia Words of 2026-11-25 would refuse every
      claim (its root is the old dictionary's: `dictionary_mismatch`), and the old suite's last
      yield and bounty would be weighed by the new tiers. The new suite deploys with this root.
    - **No set or collab word is among the removed words.**

105. **The top two tiers are fixed counts: 50 Mythic, 200 Legendary.** (starl3xx, 2026-11-28.) Every
    tier was a percentile cut (50 / 30 / 15 / 4 / 1). Now Common is still the least rare
    `floor(N × 0.5)` and Uncommon runs to `floor(N × 0.8)`, but Mythic is exactly the 50 rarest words,
    Legendary exactly the next 200, and Rare everything between. The score and the alphabetical
    tiebreak are unchanged, and so are the claim ladder (1/2/3/5/8×) and the earning weights
    (1/1.25/1.75/2.5/4). `MYTHIC_COUNT` and `LEGENDARY_COUNT` sit next to `TIERS` in
    `src/lib/economy.ts`. For 4,379 words: 2,189 / 1,314 / 626 / 200 / 50 (percentile cuts would
    have given 2,189 / 1,314 / 657 / 175 / 44).
    - **Why:** round numbers for the messaging ("50 Mythic words"), and the top of the ladder no
      longer drifts with every dictionary change: a percentile cut moved the Mythic count on each
      re-vendor (45, 46, 44).

106. **Mainnet freezes its tiers at its deploy. Built now, switched on then.** (starl3xx, 2026-11-28:
    "After mainnet it would silently change the rarity, claim price and yield of cards people already
    own.") A word's tier is in its claim proof (the (word, tier) leaf), its claim fee, and its
    earnings, and derived tiers re-sort on every re-vendor (this one moved 129 words). So:
    - **`npm run tiers:freeze -- --network base`** writes `src/lib/tierTables/base.v1.ts`
      (`TIER_TABLE_V1`, never edited, versioned like the answer pool) and registers it: every word
      with its tier, each tier's lowest score (the thresholds), the letter frequencies those scores
      were taken with, and the dictionary's sha256.
    - **With a frozen table, `wordTier` answers from it** for every word in it. A word added later
      is scored with the TABLE's letter frequencies (never the live ones, which a later re-vendor
      moves) and takes the tier its score reaches; it never moves a frozen word. The Mythic and
      Legendary counts may then drift above 50 and 200. That is expected.
    - **Every consumer goes through `wordTier`:** the dictionary tree and proofs, the claim fee,
      the keeper's yield and bounty weights, cards, the docs counts, and the admin
      (`tests/tier-freeze-consumers.test.ts` switches a table on and checks each). A collab word
      stays Legendary through `tierWith`, frozen or not.
    - **Nothing is frozen in this PR.** Base Sepolia derives its tiers. The mainnet steps: run the
      freeze, commit the table, build the dictionary root from it (`npm run derive:contracts`, then
      the reserve root if sets hold words back), then deploy.
    - **Amended by #111 (2026-12-02): the table is two files.** `base.v1.ts` holds the table
      WITHOUT its words (thresholds, letter frequencies, counts: the browser loads it) and
      `base.v1.words.ts` its words (the server's record, registered in `tierTables/words.ts`). The
      browser's `wordTier` answers from the thresholds alone, so the freeze refuses a table in which
      any word's tier differs from the one its score earns against them (a cut between two words of
      one score; `tierTableDisagreements`). Today's dictionary has none. Commit all four files.
    - **Frozen for mainnet on 2026-12-21** (`base.v1`, from the 4,382-word dictionary of #136):
      Common 2,191, Uncommon 1,314, Rare 627, Legendary 200, Mythic 50. Its PR is stacked on the
      dictionary PR (#613) and merges right after it on the day. The frozen tiers are today's
      derived tiers, so the dictionary root and `economy.json` are unchanged. Base Sepolia still
      derives its tiers.

107. **A new jackpot answer pool, V2, for every new chain. V1 stays for the chain it is in.**
    (starl3xx, 2026-11-28: "If V1 stays the pool, about one day in nine would reveal a word nobody
    can own, including banned slurs revealed publicly as the day's word. And none of the 304 new
    words could ever be drawn.") All 509 removed words are in V1, the frozen 4,584-word pool.
    - **`ANSWER_POOL_V2`** (`src/lib/answerPool.ts`) is a frozen snapshot of the 4,379-word
      dictionary, set-held words included, as V1 was (sha256 `3a95fa01…3e`). V1 is never edited.
    - **A chain names its pool.** The scheme is versioned (`seeded-v1`, `seeded-v2`, each with its
      own HMAC labels, so V1 derives exactly as before and a seed under V2 is an unrelated
      schedule). The generator takes `--pool` (default v2) and records it; each registry says
      which pool its AnswerChain uses (`answerPool`: Sepolia `v1` until the reset's registry PR
      writes `v2`; mainnet `v2`), and the keeper derives from that. A seeded chain's words are
      checked against its own pool, so V1 still builds after the re-vendor. A full V2 schedule is
      4,379 days (`fullScheduleDays`).
    - **The reset of 2026-12-01 deploys a new AnswerChain**, so it takes a head from a new V2
      schedule. The V1 seed generated earlier on 2026-11-28 is superseded and must not be used.
      The steps are in `docs/next-redeploy.md`.

108. **Salted dictionary leaves: a claim's public proof no longer tells which words are held back.**
    (starl3xx, 2026-12-01: "salted sounds good... can we do for redeploy on Sepolia?") Ships with
    rehearsal #5.
    - **The leak:** every claim's Merkle proof is public calldata. With (word, tier) leaves, anyone
      can compute every candidate leaf from the public dictionary and tiers, match a proof's
      siblings, and work out which words the root leaves out. A simulation with a random 307-word
      held set rebuilt 162 of them from 60 proofs and 270 from 250, with no false hits; rate limits
      can't stop it, because the proofs are on the chain.
    - **The fix:** a leaf is (word, tier, salt) (`Words.claim(word, tier, salt, upperMask, proof)`,
      the voucher overload too), the salt an HMAC-SHA256 of the network and the word under
      `DICTIONARY_SALT_SECRET` (`lib/onchain/dictionarySalt`; Vercel Production and the owner's
      `.env.local`; never in the repository, never logged). The tree's format is `"salted"` wherever
      the registry's `"claimTiers"` is true (no deployed Words verified the unsalted (word, tier)
      leaf, so the flag needs no partner); the unsalted `"tiered"` format stays only for
      `derive:contracts`' reference root. The proof route hands out the claimed word's salt with
      its proof; that word is claimable, so its salt says nothing of a held one.
    - **The deploy:** `Deploy.s.sol` requires `DICTIONARY_ROOT`, the salted root `npm run sets --
      reserve` prints (with no sets it holds back nothing); `economy.json`'s root is unsalted and
      would refuse every claim, so it is never the fallback.
    - **No secret, no claims, never a wrong proof:** on a salted network without the secret the
      proof route answers "try again" for every word (and logs the variable's name). A lost or
      changed secret is mended by a new root (`npm run sets -- reserve`, then `setDictionaryRoot`).
    - **What is left:** the proof route still answers one word at a time whether a word is offered,
      limited per address (Upstash checked in production, 2026-12-01: 60 answered, then 429s).
    - **The owner's condition** (2026-12-01, in the redeploy session: "I'm good with salted leaves as
      long as it doesn't affect anything negatively in terms of player experience"): met. The salt
      comes in the proof route's same answer, a claim is still one transaction, and its token id,
      fee, and who may claim are unchanged (about 500 more gas). The first claim after the deploy is
      its real test.

109. **The bot's messages wear the game's own icons, and the game's art is two Telegram packs.**
    (starl3xx, 2026-12-02: "emoji of all of the letter tiles plain plus the logo in both versions
    and stickers of a handful of moving words like HEYOO GRAIL"; then "Heck yeah bot messages with
    them! Maybe custom emoji/icons from our in-game set?" and "your recommendations are great!")
    - **The packs** (`docs/brand/README.md`; drawn by `npm run telegram:stickers`): "Lexigotchi
      letters", custom emoji: logos A and B, every letter tile with its eyes (no rarity, no
      gilding), then the game's 33 icons (the 25 game objects, the five rarity marks, the star,
      crown, and twinkle), drawn for 32 px on a thin paper edge so their ink reads on a dark chat.
      "Lexigotchi", stickers: HEYOO, gm, gn, GRAIL, GG, and oops moving on a die-cut of the card's
      paper, then A and B. Made through @lexigotchi_bot, and his account owns them.
    - **The icons in messages** (`lib/telegramSigns`): a heading the bot writes itself opens with
      an emoji for its kind, and the bot lays the game's icon over it. ⏰ is the alarm clock, ✉️ the
      envelope, 🎉 and 📅 (the daily recap opens with the jackpot draw) the pot, 🏷️ the Market's
      tag, 🎯 the rosette, 💰 and 🐋 the $WORD coin, 🛒 the stall, 📚 the red book, 💎 the Mythic
      mark, and 🏆 the podium. 💛 (no heart icon), 📈, and 📉 (the arrow says which way) stay
      plain, and so do the welcome, the console's Broadcast (as typed), and the tester notes. The
      plain emoji stays under the icon, so no words change: Telegram shows it where an icon can't
      be, such as a phone's notification.
    - **Why it may:** the bot's owner has Telegram Premium (Bot API 9.4). Proven in his own chat on
      2026-12-02: Telegram kept an icon over its own emoji, over another emoji with a variation
      selector, and in a picture's caption. A message Telegram refuses with its icon goes again
      without it, so an icon never costs a message.

110. **A word in its Collector’s case is shared in its case: its link’s picture, the picture a
    player saves, and the share video.** (starl3xx, 2026-12-02: "When cased, Share should generate
    images/video of the card *in its case*, not uncased.") The pictures came first (#521); the
    share video followed in its own PR (its three parts are the last below).
    - **What is drawn** (`app/_og/caseCard`, `lib/cardArt/caseArt`): the game's case
      (`cards/CardCase`, the `.cc-*` rules), still and flat on the table, the card in its well
      under the sticker, the plastic's streak of light over both, and a block shadow under the
      slab where the card's was. Its measures are the `.cc-*` formulas at the slab's width, clamps
      and all. Its corners are one concentric chain from the card outward (#99): the card's outer
      corner as the pictures draw it (`cardBox`), the well's that plus its padding, the sticker's
      the well's, the face's the well's plus the face's padding, and the slab's that plus its
      3 px edge. The sticker says what the game's says (#89): the seal, "Authenticated" and the
      day, the word's barcode (`barcodeBars`, moved to `caseArt` so the server can draw it), and
      lexigotchi.fun, in the card's look's ink. The card shrinks to fit the case on the table,
      clear of a saved picture's corner mark.
    - **Where the picture differs from the game's case:** the plastic is drawn over the Daylight
      paper the game's case is seen on (over the dark table its translucent gradient read as a
      dark frame); the sticker's Söhne is 400 and 800, the only weights a picture route can read,
      where the game sets 500, 700, and 400; and the slab never grows so wide that the well's
      corner passes half the sticker's height (the sticker stops at 60 px), so on the 3:2
      picture the case is narrower than the room allows.
    - **The server decides, never the link** (`lib/db/wordCases` `caseOfWord`,
      `lib/shop/caseSoon`): the word has a case row, and that profile still holds a case
      (`casesShown`'s rule, counted by `casesBoughtBy` over its wallets); since its earliest row.
      Every read must answer within a moment: a failure or a slow read draws the bare card and
      keeps it for minutes, never a wrong picture for a week.
    - **The address names the case's day** (`k`, UTC yyyymmdd; `lib/showcase` `caseDayOf`,
      `parseLinkCase`), as `g` names the stage: the link, Copy link, the post, the cast, the
      video's share text, the saved picture, and the share page's preview tags carry it, so a
      word put in its case (or taken out, or put in again another day) gets new addresses. It is
      only compared: a picture is kept for a week only when its address names the case it shows,
      or none for a word in no case.
    - **Never cased:** the NFT's square picture (the case is the player's, not the token's) and a
      house card. They never ask. The video's pictures ask only when the game shows the word in
      its case (`case=1`, below); without it they are what they always were.
    - **A known gap, left as it is:** like `/api/cases`, the read does not ask the chain who holds
      the word. A case row stays on a word its profile sold until the keeper's daily pass takes it
      off, so until then the word's pictures show that profile's case if it still holds one.
    - **The share video turns the card in its case** (`cards/loop/caseSlab`, in the card's place in
      `loopRenderer`, on the bare card's own turn, `loopPose`). The slab is solid: two faces a
      thickness apart (`--cc-t`, 18 px at the size it is shown), and a side that runs all the way
      round, the `.cc-edge` blue-white with an ink line along each face. Its faces are two server
      pictures at one size (`caseVideoGeometry`: the game's case shown 760 px wide in the 1280 by
      720 frame, so that it and the ruled shadow under it stay in the frame as the bare card's
      do, drawn 4/3 finer, the bare card's own density; the `px` of `caseGeometry`): the front with the card in its well and no letters
      (`/s/<word>/card?face=1&letters=0&case=1&k=…`), and the back seen from behind
      (`/s/<word>/back?case=1&k=…`): the card's back upright in the well, and the front's sticker
      through the clear plastic, mirrored and a little dimmed (`.cc-label-back`). The back has no
      label of its own. The living letters stand on the card in the well (`caseCardFace`), laid
      out at the card's width as the server lays out a card that wide (`wordLayout(n, k)`), and the
      holder's stamp is pressed on the card's back there. The plastic's streak of light is the
      shader's own pass, over the letters and the stamp; the light crossing it as it turns is the
      card's veil (`VEIL`), never a glare.
    - **The server decides for the video too:** `case=1` asks, the server draws the case only where
      `caseOfWord` says so (waiting up to 6 s, `CASE_VIDEO_WAIT_MS`: the player's browser asks, not
      a crawler), and otherwise draws the bare card's very picture, so the video knows each face by
      its size. The video is the case's only when both faces came back as the case; one bare face
      (a read that failed, or a word just taken out) makes the bare card's video, the other face
      asked for again bare. The front is kept for a week only at the address that names the case's
      day; the back is kept for minutes, as every back is. A word the game shows in no case asks
      for none, and its video is unchanged frame for frame (compared with main's in headless
      Chromium).
    - **Where the video differs from the game's case:** it rests facing the viewer, as the bare
      card does (the loop's few degrees of tilt), so its side shows only while it turns, where the
      game's case rests turned 14 degrees; the slab is cut off at the top of the frame for a moment
      in each turn, as the bare card is; and the plastic is drawn over the Daylight paper, as on
      the pictures.

111. **A held word is never shown: the browser is sent only the words on offer.** (starl3xx,
    2026-12-02: "I don't want the Dictionary to show words that are reserved for future sets...
    they shouldn't even be viewable, let alone wishlist-able or claimable".) This reverses the part
    of #97 that let a held word read as unclaimed until a claim asked about it. Built in two steps;
    this entry is step 1.
    - **The trade, his choice.** The whole dictionary is public (this repository and its history),
      so any list that leaves out exactly the held words lets anyone work out which they are by
      comparing. Asked between sending the game the held words and sending only the words on offer,
      he chose the second: no held word is in anything the server sends a browser. What stays
      private is what #97 kept private: a set's name, which words go together, its headliners, and
      its dates (`publicSets`). #108's salted leaves stay, and no contract changes.
    - **The one list** (`GET /api/dictionary/words`, `releasedWords()`): every word the game offers
      now, A to Z. Can't be worked out: 503, never the whole dictionary; with no database and no
      sets, every word. Kept at the edge ten seconds, as the sets are. The game asks for it by the
      sets read's count of offered words (`?n=`, `sets.ts` `offeredPath`), so a release is a new
      address and no copy from before it comes back; every 8 seconds while the list's length and
      that count disagree, else every five minutes (`offeredPollMs`; `useSets().offeredWords` /
      `offered`). A page outside the game reads it once (`components/landing/useOfferedWords`),
      and the landing playground drops a held example word.
    - **Every list draws from it**, never from `WORDS`: the Dictionary (`useDictionary().words`:
      the offered words, a revealed set's public words for its chip, and the player's own), Spell
      and its rack, Today's next steps and "you can spell", the bought-letters sheet, the bounty's
      list, the Market's picks, the word view's "would also finish", Quick Jump, the landing page's
      card playground, and the collab pitch's search and its sample words. `entryStatus` takes
      `offered`: a word nobody holds that isn't offered is `held`, and while the list isn't known
      no such word is `open` (`unknown`). So nothing is offered while it loads, and the screens say
      so ("Opening the dictionary…", "Checking this word…"), never "no words".
    - **A held word typed in, or opened by a link: one line, no card** (his choice). The word view
      (`LookupSheet`) is the title and `heldLine` and nothing else: no letters, no rarity, no heart,
      no claim. The share page `/s/<word>` says the same line with no card and is not indexed, and
      its pictures (`/s/<word>/card`, `/back`) are a 404 kept a minute (`lib/sets/pageHidden`: a word
      held back and held by nobody; "can't tell" hides a word only when no card number is known
      either, so an outage never hides a word people hold and share).
    - **A revealed set's words keep their teaser** (his choice): its headliners, or a collab's five,
      under its chip, counted against the player's letters, with no heart and no claim.
    - **The pages outside the game show only words on offer.** The landing page's example words (the
      hero's cards, the fanned deck, the step's tiles, a sentence, the playground's first card and
      picks) are picked on the server (`lib/sets/landingExamples`, kept a minute; `/` is a static
      page made again at most once a minute): the hero leads with the rarest Mythic on offer, and
      every other slot takes one of the first six words on offer of ONE ordered pool
      (`EXAMPLE_POOL`, server only since step 3: `lib/examplePool`), so no slot is singled out.
      Can't tell: the house card and no dictionary word at all. The playground checks again in the
      browser. Prose elsewhere (the player docs, the game's copy) is not changed word by word: a
      diff that swaps only some words would say which are held. The owner chose place by place
      (step 3, below).
    - **The wishlist:** the heart is gone from every held word, and `PUT /api/wishes` refuses one
      (409 `not_offered`, which the game's queue drops; 503 when it can't tell). A wish made before
      is kept in the table and taken off as always; no list shows it, and the wish alerts already
      drew from the offered words.
    - **Step 2, in parts:** the full list still ships in the app's code (`lib/dictionary` through
      `lib/economy`'s ranking, read by the rarity layer), so the browser can still compare. Step 2
      takes it out in parts, each one leaving the game working, and ends with a test over the
      built browser code that finds no word list in it.
      - **Part 1, `lib/economy` without the list.** What the economy takes from the dictionary
        (its size, the 26 letters' slots, and each tier's lowest score) is generated into
        `lib/dictionaryStats.ts` (`npm run derive:stats`; a re-vendor runs it). A word's tier is
        the highest tier whose lowest score it reaches, which IS its tier in the ranking of the
        whole list: no tier's cut falls between two words of one score, and
        `tests/dictionary-stats.test.ts` checks every word, so the tree's leaves, the fees, and
        the root do not move. The ranking and its lists (`RANKED_WORDS`, `MYTHICS`, ...) moved
        to `lib/ranking.ts`, for the server. "Rarest first" sorts by score, and breaks a tie as
        the ranking does (the later word in A to Z first): 599 pairs of words share a score.
        No word was taken out of the bundle yet: other paths still load the list.
      - **Part 2, one word asked of the server.** `GET /api/dictionary/word?w=` answers one word:
        on offer with its rank, held (a rank only once its set's reveal shows the word), or no
        word; a dictionary word counts against its own limit (`word`, 200 in 10 minutes an
        address, so word views never use up the claims' `proof` limit). The game asks it
        (`components/game/useWordLookup`) only of a whole typed word missing from the words on
        offer (Spell, the landing playground, the collab search: "not a word" against the held
        line) and for the word view's "the Nth rarest of 4,379". The words on offer stay the
        judge of what is offered; nothing is said while an answer is on its way. The word count
        comes from `lib/dictionaryStats`, and the two parsers that check a word against the
        whole list moved to the server (`lib/showcaseServer`, `lib/sceneSavesServer`).
      - **Part 3, the practice game and the operator console.** The practice store claims only a
        word on offer, draws its next daily word from them, and the rack's anagrams come from
        them (`anagramsOf(letters, words)`); `spellableNow`, `newlySpellable(With)`, and
        `nextSteps` take their list from the caller, with no whole-dictionary default, and the
        mail sheet's "now spells" draws from the words on offer (it drew from the whole list).
        The console's chunks are public files, so its tabs ask the gated `GET /api/admin/words`
        (`components/admin/useAdminWords`: every word, each word's label, and the Supply tab's
        lists), and show nothing in their place while it loads or is refused. Reading and
        checking a stored plan moved to the server (`lib/admin/dictionaryPlanCheck`).
      - **Part 4, the frozen tier table and the checks.** A frozen table is two files: the table
        without its words, which the browser loads, and its words, the server's (#106, amended).
        `tests/browser-word-list.test.ts` follows every value import from every "use client" file
        and fails on a path into a module that holds or reads the list, naming the path; and
        `npm run check:bundle` runs after every build (`postbuild`, so a deploy that would ship
        the list fails): it counts the dictionary words in each script chunk, prerendered page,
        and text file in `public/`, any case, packed or not, and fails over 1,000 in one file
        (the most today is about 360, the game's own copy). It proves there is no LIST; it does
        not prove no held word is in the browser (copy names a few; the landing's example pool
        did until step 3),
        and it can't see pages built at request time (`/s/`, `/w/`, `/collab/`, a revalidated `/`).
    - **Step 3, the held words still named in public places** (the owner's choices, place by place,
      on a private review page, 2026-12-02; counted here, never named: 421 mentions of 69 held
      words in 70 files, 366 of them code names, comments, records, and test scripts, which stay).
      The player docs name no held word: the Words page's rarest-word line names none ("The rarest
      words are Mythic."), and its crown picture and the Market's "one more z" use FUZZY, a Mythic
      word on offer. The Words collection banner's third card is FUZZY (`COLLECTION_ART_LOOK` 7; the
      owner's `setContractURI` tells marketplaces). `/tile-lab` draws FUZZY, the collab pages'
      sample chip is BOOST, and the copy guide's examples are GOOFY and FUZZY. **The landing
      example pool is the server's** (`lib/examplePool`, in the browser test's server-only list):
      the playground's picks come with the page, or, for a page made while the words on offer
      couldn't be read, from `GET /api/dictionary/examples` (503 when it can't tell: no pick).
      **The practice Market's stall is nine rarities, not nine words** (`market/practiceMarket`
      `STALL`): once the practice store has the words on offer (`marketOffer`), each listing takes
      the rarest word on offer of its rarity that the player doesn't hold, and the Market reads
      "reading" until then. The practice jackpot's past day takes the least rare Legendary word on
      offer (`pastPick`), so never one for sale. Left as they are, by his choice: the collab pitch
      pages' words (a pitch shows a partner its own set), the sticker word he named himself, and
      the console's samples.
    - **The Telegram bot counts only the words on offer** (the owner, 2026-12-02, of the Mythic
      alert: "still shows 50 words"). The alert says "one of the game's 44 Mythic words", and
      `/word` "one of N <tier> words", each counted among the words the game offers now
      (`tierCountsIn`, `raritySoon` `offeredSoon`); when they can't be read, no number ("a Mythic
      word"), never the dictionary's. `/word` gives a held word nobody holds the game's one line
      (`heldLine`), with no rarity: it used to add its rarity and count to that line. While the
      words on offer can't be read, `/word` shows nobody's word. The alert then says how many of
      its tier are left to claim (his ask: "X mythics left to claim"): the words on offer nobody
      holds, read from the chain once a run ("37 are left to claim.", and "That was the last one
      left to claim."), with no sentence when the chain can't say. The cards' backs still say "One
      of 50 Mythic words" (the dictionary's count, drawn into the NFT pictures): the owner's call.
    - **The landing page's top-tier figure is "44 Mythic words at launch"** (the owner, 2026-12-02:
      "44 at launch is good"), beside "4,071 words at launch": `howItWorks` `TOP_TIER.atLaunch`, from
      `launchCounts`. It was the dictionary's 50, which counts the six held for sets.

112. **Collector's Case polish pass & 1080p exports.** (starl3xx, 2026-12-02.)
    - **1080p exports (`CARD_LOOK = 29`):** Saved images (`?saved=1`) export at `1920×1080` (16:9; `1920×1280` for 3:2) while crawler OG cards stay fast `1200×630` / `1200×800`. Share videos (`support.ts`, `makeLoop.ts`) encode `1920×1080` @ 30fps (8 Mbps, H.264 Level 4.0/4.1) with automatic `1280×720` fallback for devices capped at Level 3.1; bare video textures load via `?hd=1` (`1920×1080`) and cased video slabs render at `CASE_VIDEO = { width: 1140, px: 4/3, cssScale: 1.5 }` (~1520px). Admin Card Studio upgrades X (`1920×1080`), Farcaster (`1920×1280`), front (`1920×1080`), back (`1920×1080`), and 3D MP4 to 1080p.
    - **Today Stage C3 — Framed Inset Well:** Continuous cel cabinet (`.tt`) wraps a concentric recessed cross-twill bay (`.tt-bay`, `aspect-ratio: 1.44 / 1`) above the placard (`.tt-plate`) with no horizontal divider line. Both cased slabs and bare cards sit centered at the same height (0px jump when paging between cased and plain words). The Case icon button stands beside the Face icon button on Today whenever the word is cased or the case door is open, opening the word sheet straight to the Case panel.
    - **Sticker & web corner fixes:** `.cc-plastic` and `.cc-gloss` get concentric inner `border-radius: calc(var(--cc-r) - 3px)` so inset rims curve cleanly around every corner instead of crashing square into the outer border; `CORNER_STEPS` rises from `3` to `9` (<0.4% chord sag). Sticker `"Authenticated"`, barcode, and `lexigotchi.fun` print in palette ink black (`#1b1714`) while keeping rules, seal ring, and date in rarity/collab ink; right padding adds `+2cqw` so the barcode clears the pill curve; and `logoB({ round: true, ring })` draws the seal + border ring in one SVG so Satori/resvg exports never misalign the ring.
    - **Consistent controls & surfaces:** Word Focus action row orders `Face · Case · Share` (Share always rightmost). Share's Light/Dark `GroundChooser` renders a miniature cased slab when cased. Share pages (`/s/[text]`) render cased words inside interactive spinning `<ShowcaseCase>`. Collection (`BagWordCard`) shows a visible teal `Cased` pill with the `cardCase` icon (C1) and a `Cased` filter chip. Shop's Collector's Case detail sheet renders an interactive draggable/flippable 3D case with word preview and clear one-time buy + small one-time `$WORD` per-word fee copy. `/admin` Card Studio adds Collector's Case toggle + optional date across live 3D preview, PNGs, and 1080p MP4 export.

113. **No eyebrows.** (The owner, 2026-12-02: "No eyebrows (design text) on the homepage or
    anywhere else (“A word-pet game on Base” is fine)... we should be able to say what needs to be
    said in the heading and whatever text/design follows".) No small line of text stands above a
    heading anywhere a player or a partner looks; the landing hero's "A word-pet game on Base" pill
    is the one exception. Removed: the landing's section kickers ("What players are saying", "The
    cards and characters", "How it works", "Start playing", "FAQ") and "The daily jackpot" (its
    heading now says "One word wins the jackpot every day."); the collab pages' kickers ("What you
    get", "How a set comes out", "The words", "The game", "Terms") and the hero's "Launch collab ·"
    pill (the free-launch-sets line under the buttons already says it, and the console's Dictionary
    tab previews that line); "Legal" above the Terms and the Privacy Policy; Mint's "Sealed
    envelope" (supersedes #101's eyebrow); the bounty card's "This week’s bounty" (its heading is
    now "This week’s bounty: {theme}"); the LHAW page's "01/02/03" over its steps; and Mintlify's
    group name above each docs page's title (hidden in `docs-site/style.css`). Kept, as not
    eyebrows: a label for a value (a stat's name over its figure, a field's name over its control),
    a step's number or a tag in the heading's own row, and the earnings picture's "My words have
    earned" (the first half of its sentence). `tests/no-eyebrows.test.ts` holds it.

114. **Dictionary Sets: no per-draft locked wall; `Words | Sets` segmented view once sets are public.** (starl3xx, 2026-12-02: "The Dictionary *definitely* doesn't need to show a spot for every forthcoming set... it's a waste of space and not helpful to the user at all"; chose M1.)
    - **Zero repeated locked boxes:** `SetsSection` no longer renders one dashed `"A new set is coming"` slot per draft. At launch (0 public sets, N locked drafts), `SetsSection` renders nothing and `DictionaryScreen` starts directly with Search and the word list, noting held-back words (`total - released`, e.g. `"308 held for upcoming sets"`) quietly in its top stats line with a tap-to-open explainer and a one-tap **Set reminders** link (`openSheet({ kind: "profile", focus: "reminders" })`).
    - **`Words | Sets` switch (mirrors Collection's `Words | Letters`):** Once at least one set is revealed or released, `DictionaryScreen` shows a `Words | Sets` segmented control at the top. **Words** stays pure Dictionary (with a single slim live-drop callout above Search whenever a set is `revealed`, `firstDay`, or `fresh`, plus the existing `Sets` filter chips). **Sets** renders `SetsSection` grouped cleanly into **Live & upcoming** above **Unlocked sets** (with one-tap **View in Words** / **Filter in Words**), plus a single compact **More coming** dashed footer bar when drafts remain. Deep links to `sets` (`TodaySets`, `/play?go=sets`) land directly on the **Sets** tab; links to `bounty` or `needs:<letter>` always land on **Words**.
115. **Letters for sale are out of play.** (The owner, 2026-12-02: "letters that are for sale
    shouldn't be allowed for the user to use to make words (until/unless they're removed from
    sale)". The old rule came to light when letters in the owner's Market listings went into the
    owner's words.) A letter listing is a Seaport order: nothing moves until it fills, so the letters
    stay in the wallet, and `Words.claim` took them like any other letter; the listing then paused
    with nothing to sell. Now the game holds back what the connected wallet's own listings have
    unsold (`lib/market/forSale` `listedLetters`; `GameState.forSale`, filled by both stores) from
    every word and roll. `spendLower` / `spendUpper` (what the wallet holds, less that) are what
    Spell, the Dictionary, Today's steps, the bounty, and the mail and bought-letters sheets' "now
    you can spell" read. The Dictionary's `all` also leaves out every linked wallet's letters for
    sale, so a listed letter is never "in another wallet, move it here". It counts wallet by wallet
    (`freeAcrossWallets`): the connected wallet less its unsold, each other wallet less what its
    listings can sell now (`available`, capped by that wallet's balance), so a paused listing in one
    wallet never hides another wallet's copies (Bugbot on #553). The daily deal and wishlist
    alerts count letters the same way (`lettersLessListed` in the keeper's `notify` job; a failed
    read of the listings leaves the counts as they were, since the alert is a courtesy). The sell
    forms still read what the wallet holds (`mineLower` / `mineUpper`), because a new listing of a
    letter replaces the old one.
    - **The player's listings load on every screen** (every 60 s off the Market, 30 s on it). A
      failed read keeps the listings last read. Before the first read lands, screens count every
      letter as free; the guard below is what holds.
    - **Claims and rolls ask fresh.** Just before a claim, a loose roll, or a round sends, the chain
      store reads the listings again and refuses with "Your z is for sale. Take it off sale on the
      Market to spell BLAZE." If that read fails and none was ever read, it waits with "Couldn’t
      check your letters for sale just now. Try again in a moment." (unknown is not "none"). A row
      whose Seaport status read fails comes back from the server with nothing unsold, so for that
      one read its letters count as free.
    - **The player is told.** Spell, the word view, and the roll sheet name the letters for sale and
      link to the Market's Sell; the Collection names them; the sell sheet and Sell's "For sale by
      you" say that letters for sale stay in the Collection but can't be spelled or rolled.
    - **My readings, for the owner to strike:** rolls are held back too (a roll burns the lowercase
      letter, which pauses the listing the same way); Move to another wallet is not (it moves the
      letters and pauses the listing, which comes back if they return). For the connected wallet,
      `unsold`, not `available`: a paused listing claims the next letter the wallet gets, because
      the signed order fills again by itself, and Sell's paused line now says so. (The Dictionary's
      count of the other wallets uses `available`, as above.)
    - **Limit:** this is the game's rule, not the contract's. A transfer outside the game, or a
      claim sent to the contract directly, still takes a listed letter and pauses its listing.
      `tests/letters-for-sale.test.ts` holds it.
    - **A contract rule was considered and declined** (the owner, 2026-12-02: "okay I agree, makes
      sense"), so it is not on `docs/next-redeploy.md`. The contracts can't see a listing: it is a
      signature the server stores until a buyer fills it. Enforcing the rule onchain would make
      listing a transaction (escrow, or a locked count in Letters that Words and Rolls check), so
      listing would stop being free and three contracts would change. The gap it closes is small,
      and only the seller is hurt: only a seller who goes around the game can spend a listed letter,
      and only their own listing pauses. Buyers are safe either way: the Market offers only what the
      seller holds, and Seaport refuses a fill the seller can't cover. Revisit, with escrowed
      listings, if bots or agents trade letters through the contracts directly or failed purchases
      become a complaint.

116. **The Telegram tag switch covers the bot's posts, and the Mythic post tags its maker and links its card.** (starl3xx, 2026-12-02, of the profile's "Tag me on leaderboards": "can this be 'Tag me on leaderboards and bot posts' so it includes Mythic words finds and anything else we might decide to add later?"; and of the Mythic post: "could also include a link to the card's share URL, like ZIPPY links to https://lexigotchi.fun/s/zippy?scene=space or whatever I have it set as".)
    - **One switch, one rule.** The switch reads "Tag me on leaderboards and bot posts". `lib/telegramTags` (`tagStates`) is the rule #91 gave `/leaderboard`, now shared: the account linked Telegram, the switch left on (the default), and Telegram says they are in the group now; a read that fails tags nobody. A post must go to THE beta group. The leaderboard keeps its 10 minutes of quiet (anyone can ask for one); a post comes once per claim and has none. A future post that names a player calls the same rule, and its words join the switch's line, the docs, and the privacy page.
    - **The Mythic post tags its maker** where the rule allows (an @username, or the first name as a `text_mention`), else their game name, never with an "@". A post Telegram refuses with the tag goes once more with the game name, so a tag never costs the post.
    - **Its word links to the card**, as a `text_link` to the link the game's Share gives (`showcaseUrl`), on the face the maker picked when the post goes out (no pick is the stock card, as in the game; picks that can't be read name no face). The picture shows the same face: with no pick, Stock (light) (the owner, the same day: "yeah show stock light"; the picture had named no face, which drew as the Stage). A face picked later is not followed: the link names the face, as every shared link does.
    - **A claim names whichever wallet made the word**, and the link and the switch are kept by the profile's account, so the rule reads each wallet as its account first (Bugbot on #559).
    - **Players who left the switch on agreed to leaderboard tags only**, so the change carries a tester note saying the bot now tags them on Mythic posts and how to turn it off, and the privacy page's list of what others can see names the Mythic post (dated the day it merged). No mailbox note went out first (the owner: "no need to send the mailbox note for testers"): the privacy page promises one before a change that matters to data already kept, and while the game is a testers' beta he judged a tester note enough.

117. **Card-face unlock milestones (3, 5, and 10 words spelled): celebrate inline, notify in Mailbox, and offer 3-face Try-On.** (starl3xx, 2026-12-02: "We should celebrate those milestones and notify the user in their mailbox, and encourage them to try them out (without being overbearing)".)
    - **Inline in `CelebrateSheet`:** Crossing 3, 5, or 10 words spelled (`milestoneAt(state.wordsSpelled)`, excluding `respeltWords` derived atomically from the same bag read and never on bought words) renders a compact dashed strip directly inside `ClaimedWord` with 3 clickable `SceneThumb` previews and `"Try them on {WORD}"`, keeping `Later` / `Stake it` untouched and avoiding a second popup.
    - **Non-overbearing Mailbox note (`inbox.ts`, `useInbox.ts`, `InboxList.tsx`):** Derived immediately from `state.wordsSpelled` (`reachedMilestones`, held while words are loading so `pruneSeen` never re-badges on reload). Unread milestones appear at the top of Notes with a 3-card `FaceFan` icon, serif `"{N} words"` label, and `"Try them"` button; opening the mailbox clears the badge right away (never sticky like an unopened gift), and seen milestones settle cleanly below recent timestamped notes.
    - **3-Face Try-On (`FaceMilestoneSheet.tsx`, `kind: "faceMilestone"`):** Mirrors `ShopBoughtSheet` with a live `SceneFrame`, 3 clickable face thumbs, word switcher chips, and one-tap `"Put {Face} on {WORD}"` / `"Later"`. Opening it marks the milestone both seen and tried (`"Try them"` → `"See them"`) so trying faces straight from `CelebrateSheet` leaves no redundant mailbox badge.

118. **Three guards before mainnet's Rolls: a daily band on the price keeper, a most-you'll-pay on
    every payment, and a word roll bound to its claim.** (The owner, 2026-12-02, on the three
    findings `contracts/AUDIT.md`'s thirteenth pass left open: "max fee makes sense", "good with this
    fix as well", and, on the band, after asking "what if $WORD organically pumps or drops 30% in
    less than a day?", "Add it"; the fee cap on "Every paid action".) In the contracts now; Base
    Sepolia's suite predates them, so the app sends the older calls there until the next redeploy
    (two registry flags, below).
    - **The daily band** (`RepegKeeper`): besides `maxMoveBps` a move, a keeper move may take a price
      at most `REPEG_DAY_CAP_BPS` (25%, a constant) from where it stood when its day's window opened
      (`repegDay(priceId)`: `ref` and `since`). A window opens at the first keeper move after the
      last one ran out, at the price that move leaves; an owner price setter clears it. Before, the
      25% lived only in the off-chain keeper, so a leaked keeper key could move a price 20% every
      five minutes (about 9× in an hour). Now it is bounded, though not to 25% a day: a window
      restarts where the last left the price, so a price that sits at one edge of a window near its
      end (an honest move after a big swing can leave it there) can be swung across that end to
      about 2.08× up or down to 0.45×, in five moves of at most 20% over 20 minutes (the fourteenth
      audit pass). The 30% answer: a real move that big closes in two
      windows, 25% at once and the rest when the window runs out, at most a day behind; the owner's
      setters can close it sooner, since they clear the window.
    - **The keeper plans inside the contract's window** (`bandRefsFrom` in `lib/keeper/repegRun.ts`,
      read in one multicall), never its own rolling day, on a suite with the band. The fourteenth
      audit pass showed the two disagree after a window restarts or an owner sets a price, and the
      contract then refused every run for up to a day (`RepegPastDayCap`; one leg past the band
      also stops `repegPrices`' and `repegFees`' other price). `tests/repeg-band.test.ts` holds the
      planner to a copy of `_clampRepeg` over three weeks of moving prices and owner resets.
    - **A most-you'll-pay on every payment in $WORD:** a pack, the paid daily, a roll or a round, a
      claim, a wake (`feed`, `feedMany`, `feedWithSnack`), and an ascension take the price the player
      was shown as their last argument (`maxPrice`, or `maxFee` for a claim and an ascension) and
      revert `PriceAboveMax(price, maxPrice)` when the price is higher. Players approve $WORD without
      a limit, so a keeper move between the quote and the transaction was charged in full. A round
      names one letter's price (checked once a letter), a claim its own tier's fee, an ascension its
      stage's fee plus the snack. The game shows "The cost went up since you looked, so nothing was
      charged. Check the new cost and try again." and reads the prices again
      (`lib/onchain/priceMoved.ts`). The ETH paths (`commitPackETH`, `commitDailyETH`) stay as they
      were: the ETH sent bounds them, and the app calls neither.
    - **A word roll is bound to the word's claim:** `commitWordRoll(s)` stores the word's
      `claimedAt`, and a reveal raises nothing when it differs (the word was dissolved and claimed
      again). Not its owner: a plain transfer before the reveal keeps the claim, and the success
      raises the new holder's letter, which costs nobody but the roller (the fourteenth pass lists
      it).
    - **Two registry flags, false on Base Sepolia:** `feeCaps` (`feeCapsOn()`: every builder in
      `lib/onchain/actions.ts` sends the capped call; false sends `UNCAPPED_ABI`'s older call byte
      for byte) and `repegDayCaps` (`repegDayCapsOn()`: the keeper reads the band). `npm run
      registry:check` reads all five priced contracts for both. Mainnet sets both true
      (`docs/next-redeploy.md`).
    - **Storage:** `repegDay` takes RepegKeeper's slot 3, so every later Rolls slot moves up by one.
      A real deploy is fresh; the two fork checks that swap the new Rolls code in place move the
      values they need (`scripts/fork-rolls-swap.ts`).
    - **The band stays as built** (the owner, 2026-12-03, on the stricter rule, "option B is fine"):
      no window keeps its lowest and highest price, and the comments state the 2.08× bound. A
      stricter band would have been a contract change before the deploy or never.
    - **Open before mainnet** (the fourteenth pass, `contracts/AUDIT.md`; `docs/next-redeploy.md`,
      section 7): the keeper prices from the pool's spot price, which about $1.9K of buying moves
      25%, so it needs a time-averaged price first. The relayer's reveals that always revert were
      fixed off-chain in the follow-up PR (each reveal estimated alone, a gas ceiling on every send,
      and a reveal that failed on chain handed to the player's wallet; `.claude/rules/onchain.md`).
119. **The free wake needs a linked account, as the free letters do.** (The owner, 2026-12-03, "yes"
    to "should a free snack need a linked account (Farcaster, X, or a Coinbase-verified wallet), as
    the daily letter does?", on the fourteenth audit pass's `free-snack-sybil`.) The first word a
    profile wakes each day is free only when the staker's profile has a Farcaster account, an X
    account older than 90 days (while X is on), or a Coinbase-verified wallet. Before, every wallet
    was a profile of its own, so a player who kept each word in its own wallet woke every word free.
    Off-chain only: `Staking.feedWithSnack` checks the server's signature, and the server now signs
    less.
    - **The same check as the free letters** (`resolveFreeIdentity`, run for the STAKER's profile
      with the route's strict profile read and the route's own rate bucket): a caretaker's
      Farcaster sign-in counts only where it counts for that profile, and "couldn't check Coinbase"
      is `verification_unavailable`, never "not verified".
    - **One identity, one free wake a day.** The contract caps the snack per profile, and a
      Farcaster account can vouch for many profiles (any wallet it verified, and any wallet whose own
      profile session rides along). So before signing, the route holds (identity key, day) for the
      profile in Upstash for two days (`lib/onchain/snackIdentity.ts`): the first profile wins, the
      same profile asking again is a re-issue, another is refused `used_today`. Redis unset or
      failing refuses (`try_again`): the wake is paid, never a second free one signed. A person with
      two identities in two profiles can still have two, one for each identity, as with the letters.
    - **Order:** the profile's onchain `used_today` first (the game asks on every wake), then the
      identity, then the hold, then the signature.
    - **The game** asks with `openPostJson` (its Farcaster token and profile session, without which
      a Farcaster identity could never count), feeds paid on any refusal as before, and says once a
      session why a wake wasn't free (`snackRefusalLine`). The practice game is unchanged.
    - **Notice:** the Terms promise a mailbox note 14 days before a change that matters "unless the
      law or a security problem needs it sooner". This closes an audit finding on the test network,
      so it shipped under that exception, with the Terms and the privacy policy dated 3 December 2026.

120. **Two-tab Cheat sheet (Direction C) + decision-point USD cleanup (Direction U1).** (starl3xx,
     2026-12-03.)
     - **Cheat sheet (`sheets/CheatSheet.tsx`):** split into two tabs behind the header's `?` and
       desktop rail — **How to play** (the clean four-step loop without mid-sentence dollar clutter)
       and **Prices & odds** (one compact, live-derived reference for USD-pegged prices in `$WORD`,
       rarity earning weights `1×–4×` + claim ladder, care decay, weekly bounty, roll pity curve
       `40% → 55% → 70% → 85%`, the full 5-stage ascension ladder `Gilded 1`–`Holographic`, a 5-Grail
       letter pull summary with a 1-tap jump to Mint's 26-letter Specimen Tray, and visual fee-split
       bars for core actions, waking, Market, and Shop).
     - **Sparing contextual jump pills (`CheatLink.tsx`):** `openSheet({ kind: "cheatsheet", tab: "rates", focus })`
       opens directly to a highlighted block (`prices`, `rates`, `odds`, `fees`). **Guidance for all
       future sessions (not a hard cap):** place contextual `?` jump pills sparingly — only where
       players genuinely have a mid-flow question (~4–5 spots across the app: Mint Pack `? All prices`,
       WordSheet Raise `? Odds`, AscendSheet `? Full ladder`, EarningsSheet `? Tier rates`, Market
       `? Fee splits`).
     - **Decision-point USD display (U1, refining #80):** keep quiet `≈$` on macro values (Pots,
       Balance, Earnings, Market asks/appraisals) and primary spend CTAs (`UsdLine` renders quiet
       `≈$0.25` by default), while removing per-card `≈$` from dense Dictionary grids, trimming
       secondary LookupSheet rows, and retiring repeated `UsdNote` banners across ~16 views. The
       canonical `"Dollar figures (≈) are at current $WORD price."` explanation now lives in Cheat
       sheet (`Prices & odds`) and `BalanceSheet` (`<UsdLine withNote>`), while `test $WORD` remains
       named everywhere on Sepolia (`tests/usd-figures.test.tsx`).

121. **Weekend Letterpress: recurring 48-hour event (Sat 00:00 to Mon 00:00 UTC), 2 presses per profile, anticipation prep view, and full notification kit.** (starl3xx, 2026-12-03: "once a week (48h window, 2 presses per profile per event) is a great suggestion, especially your suggestion that 'closed view has to feel like anticipation & prep'... I'd like to do a trial run of it on Sepolia this weekend"; "It should be Press #1 and Press #2".)
    - **Contract (`contracts/src/Letterpress.sol`, `DeployLetterpress.s.sol`):** Deployed beside the suite (zero suite redeploy; wired via `FeeRouter.setCollector` and one-shot `Letters.setForger`). Automatic recurring Saturday 00:00 to Monday 00:00 UTC windows (`WEEKEND_EPOCH`), owner override windows (`setOverrideWindow`) for trials/extensions, `maxPerProfile = 2` shared across linked wallets via single-use server voucher, optional `windowCap` (default `0` = unlimited against the 875-Grail reserve), fee pegged live to `2× Letters.packPrice()` (`FeeSource.FORGE = 8`, 75/10/10/5 split) with `maxPrice` slippage guard, commit -> server auto-reveal (`relayLetterpressReveal`) with ERC-1155 letter escrow, and a 1-hour `recoverUnrevealed` safety hatch so escrowed letters can never be trapped.
    - **Server & Alerts (`/api/letterpress/*`, `lib/notify/letterpress.ts`, `/api/cron/sets`):** Live status, single-use profile voucher, deterministic weighted Grail draw + auto-relayer, new `"letterpress"` reminder kind (on by default across email, Web Push, Farcaster, Telegram DM), Mailbox note (`noteForAll`), and Telegram beta-group opening announcement.
    - **UI (`LetterpressScreen.tsx`, `GameApp.tsx`, `MoreScreen.tsx`, `QuickJump.tsx`):** Automatically shows Pre-launch (`Soon`) before deploy, **Closed (Prep)** between weekends (countdown, reminder button, `Press #1` / `Press #2` readiness against free loose lowercase letters excluding listed ones, Mint/Market jumps, live reserve & odds), and **Open (Weekend Live)** during the 48h window (2/2 counter, 5-letter workbench, Heavy Screw Press theater, living Grail reveal). Admin console registers `Letterpress` for Ledger schedule/limit/pause control.

122. **The icon review: thinner secondary lines, an amber glow, two accents at most, and five new
     icons.** (starl3xx, 2026-12-04, picking from the icon review page: "C1-B, C2, C3, C4 note",
     "M1, M2, M3-B", and for M5 "Switch to A: two coins", after the side stack proved to read only
     at 26 px and up while every earnings spot draws at 16 to 24 px.)
    - **Drawings (`GameIcon.tsx`, `lib/gameIcons.ts`):** a secondary line (the pot's sparkles,
      asleep's z, the press's dashes, the coin's glint and ring, the podium's tick) is a hairline or
      a share of the outline, never a fixed width, so it no longer outweighs the outline on a large
      icon (C2). A glow is the lamp's amber in two steps (C1-B) on the pot, the press, and the lit
      lamp. Icons may carry two accent hues, no more (C3), and the lamp's amber counts as gold:
      amber is light and the letters, gold is metal (C4). `tests/game-icons.test.tsx` counts the
      hues and checks that no line outweighs the outline at any size.
    - **New icons:** `wish` / `wishOn` replace Phosphor's Heart at all seven wishlist spots and on
      the wish note (M1); `burn` replaces Phosphor's Fire on the $WORD page's burn shares and the
      practice streak (M2); `idle`, an awake face looking away, is a status mark's quiet tone (not
      staked, or for sale) in place of the asleep face, which asks to be woken (M3-B); `coins` is
      $WORD reaching the player (the earnings line and sheet, payday, sale, and collect notes, the
      unpaid-earnings step, a word's earnings) while one coin stays the token, balances, and the
      Rewards Pool (M5-A). Heart and Fire leave `ui/icons.tsx`.
    - **Telegram:** the five join the emoji pack at its end. The owner uploads them, and swaps the
      changed drawings (pot, asleep, $WORD coin, podium, press, lit lamp) in their places: the
      upload's `--replace` (Telegram's `replaceStickerInSet`) does it in the same run, and records
      the new ids, where a swap by hand in @Stickers would leave the bot naming the old ones. Done
      2026-12-04 (the owner: "can you take care of the Telegram emoji and stickers for me please"):
      the pack has 92, and the bot's wishlist notes now wear `wishOn` over their 💛.

123. **Icon moments: an icon moves once when something happens, and where it sits decides what may
     start it.** (starl3xx, 2026-12-04, picking from the icon review page: "A1, A2-A, A3, A3 loop,
     A4, A6, A7, B1, B2, B3, B4, B5, B6, B7, B8, B9, B10-A, B11, B12, B13, B14, B15, … System and
     rules", after asking "does this take into consideration where icons sit? sidebar, on a
     button, standalone, etc? if not, we need to have a framework for that".)
    - **The system:** `lib/iconMotion.ts` is the one list (six places plus inline, each with its
      triggers; each moment's review card, timing token, and hover version). `styles/icon-motion.css`
      holds every moment inside `prefers-reduced-motion: no-preference`; `MomentIcon` and
      `lib/useIconMoment` play an arrival. Four timing tokens (`--t-icon-quick` 420 ms, `--t-icon`
      760 ms, `--t-icon-long` 1.1 s, `--t-icon-story` 1.5 s) and two eases (`--ease-swing` for a
      hanging thing, `--ease-drop` for a falling coin) sit in `globals.css`. The rules and the
      placement table are in `.claude/rules/design.md` ("Icon moments"); `tests/icon-motion.test.tsx`
      holds the list, the CSS, and the drawings together.
    - **Where they play:** the lamp's light changing (A1); a tab's icon on hover, and as the tab
      opens on a phone, with the Bag's icon also playing when a word joins the Bag (claimed, bought,
      or sent) and the Claim tab's for each claim (the celebrate sheet a claim opens); Today's
      pots on hover and, on a phone, as a pot grows; the quick grid, More's rows, and Collection on
      hover; Case and Face as a word is cased or given a face; the wishlist heart on a tap (M1); a
      status mark's face as it changes tone, with an asleep mark dozing (A3 and its loop, the one
      loop); the newest inbox note or To do as it arrives while the inbox is open; the player's
      face blinking on hover; the Cheat sheet's steps on hover; Mint's pack as it is ripped (A4);
      the bounty rosette as the pool grows (B5); Your Stall as one of the player's listings goes
      live, or as the button comes back when one went live in the stall (B15: stepping in swaps the
      button for "Back to Market", so that can't be its moment; the Market now says when the
      player's own listings are known, `market.mineKnown`);
      Letterpress and $WORD on hover.
    - **Not yet:** `docs` and `rulesCard` (B13, B14) have their moments but no place that plays
      them, built for later as asked. The Face button on a word's sheet stays still, because the
      face picker remounts it.
    - **Lengths:** a moment approved at a length between two tokens takes the longer token and keeps
      its approved speed (its steps scaled, then still): the lamp, the blink, the face's hop, the
      glint, the case (B8, approved at 1.3 s after "it's too quick"), the ribbon, the rules card,
      and the heart.

124. **Sound design expansion — Banks 1–4 locked and shipped; Bank 5 deferred.** (starl3xx, 2026-12-04,
     auditioning ElevenLabs SFX v3 takes in the living studio: locked Mail's three replacement cues,
     Letter Roll, Word Ascension, and Spell/Claim/Wake, then "ship banks 1-4 now and note that we
     have more to tackle later".)
    - **Four lazy-loaded banks (`public/sfx/{mail,roll,ascend,word}/`, 18 files, 240.0 KB total,
      44.1 kHz mono 112 kbps MP3 loudness-matched to `drop`/`tear`):**
      - **Bank 1 — Mail (`83.9 KB` / 150 KB cap):** kept `drop`, `stamp`, `postmark`, `rustle`,
        `tear`; replaced `hop` (`b7b10b6ccc63`, cardstock slip to wooden Scrabble tile pop, +7%
        climb) and `rare` (`c33d90a4e5a2`, 2.15 s sunlit heavenly choir + golden harp bloom with
        smooth fade); renamed & replaced `word` with `sweep` (`7d9d0fab1d3e`, 0.52 s clean 5-beat
        wooden tile cascade) firing on every 5-letter pack count (`counted && n === 5`), silent on
        1-letter daily mail.
      - **Bank 2 — Letter Roll / Raise (`35.8 KB`; `RollSheet`, `RollRoundSheet`,
        `WordRollRoundSheet`):** `start` (`8ed5826660ec`, extended zero-scrape wooden die roll),
        `win` (`0c2dea376112`, bright rosewood marimba + brass pop), `miss` (`f0d83788f1c3`,
        sympathetic 2-note descending wooden shrug).
      - **Bank 3 — Word Ascension (`82.3 KB`; `AscendSheet`):** `try` (`d020fb91dada`, 5× offset
        wooden dice from the same sonic family as `roll/start`), `gilded` (`522643cc4ef8`, distinct
        golden harp & cast brass sweep climbing +4% per Gilded stage I–IV), `holo` (`d43c39ad4f51`,
        2.38 s prismatic celesta/harp + sunlit heavenly choir crown), `miss` (`51df96332fc7`, warm
        3-note descending rosewood chord sigh).
      - **Bank 4 — Spell, Claim & Wake (`38.0 KB`; `ClaimScreen`, `CelebrateSheet`, `useWakeRun`):**
        `place` (`ca1d3fa9fe27`, tight hardwood rack snap climbing +5% across slots 1–5, silent on
        removals/handoffs), `claim` (`85d9be415c4a`, parlor celesta & acoustic pluck when a new
        1-of-1 word celebrates), `wake` (`b5673101d0df`, cozy rising 3-note rosewood perk-up across
        all Wake surfaces via `GameApp`'s `SoundSync`).
    - **Architecture (`src/lib/sound.ts`, `useSound.ts`, `rollCues.ts`, `ascendCues.ts`,
      `wordCues.ts`):** sound stays off by default (zero fetches, zero AudioContext). Turning sound
      on prefetches `mail`; `roll`, `ascend`, and `word` lazy-load via `preloadBank(bank)`. Every
      async sheet/action (`MailSheet`, Roll sheets, `AscendSheet`, active wakes, and `g.busy`) calls
      `holdSound()` so mobile Safari / WebKit stays awake across chain waits. `tests/sound-files.test.ts`
      locks all 18 SHA-256 hashes and per-bank byte budgets.
    - **Still to tackle later (Bank 5 — P3 rituals):** Jackpot win fanfare, Market/Shop trade &
      purchase cue, Card Face unlock cardstock slide, and Weekend Letterpress press pull.

125. **Two locked faces' details: Night Rooftop's bulbs hang from the wire, and the Gondola's poles
     stand behind the boat.** (starl3xx, 2026-12-05: the rooftop's bulbs "a) don't meet the wire and
     b) are all completely horizontal, rather than tracking the arc of the wire. these small details
     matter"; "I want the poles in the Gondola face to be in the background (behind the boat, closer
     to the sidewalk) rather than in the foreground"; and of the two new pictures, the same day:
     "gondola and rooftop look good".)
    - **Night Rooftop (`faces/rooftop.ts`):** each lamp is drawn in the wire's own frame at its
      place (`kit` `at`'s tangent): the socket's top lies on the wire's centre line and the socket
      and bulb hang square to the wire, so at the ends they lean about 12 degrees with it. The halo
      moves with the bulb; the glint keeps its place on the bulb, because it belongs to the light.
      Still one path for the sockets, one for the bulbs, and one for the glints: the shape count is
      the same. The stars and the windows are drawn from the same random numbers as before.
    - **The Gondola (`faces/gondola.ts`, version 3):** the same pole drawing, made smaller about its
      own foot (`POLE_K` 0.4) and stood in the water 17 units out from the sidewalk's wall, at x 78
      and x 1122 as before, so the pair still matches and stays whole. It was sized beside a door
      across the canal (about two doors tall; the cap stops under the first floor's sills; 0.32
      and 0.48 were also drawn). Its inks are taken 22% toward the distance's grey, less than the
      houses', which are farther. It is drawn after the water and before the boat. Each pole is
      one group now (`APPROVED_SHAPES` 203 to 205).
    - The two pins in `tests/face-pins.test.ts` moved, each with the hash of the picture it
      replaced. `CARD_LOOK` is 31. The Gondola is still switched off in the Shop, so nothing a
      player reads names it.
    - **A rule from it** (`drawing-faces.md`): a thing that hangs from a line meets the line and
      follows it.
    - **The Gondola, version 4 (the owner, 2026-12-23:** "should probably also take another look at
      the gondola face btw, before we release it", then "ship gondola version 4"). Details only. The
      boat's reflection is the whole hull turned over, so its two raised ends are in it; the hull
      runs into the water with no notch; each pole's gilded collar curves as its stripes do, and its
      reflection is longer; the two chimneys are lower, clear of the frame; and the pink house's
      windows stand clear of the houses beside it. The pin moved. `CARD_LOOK` did not: the Shop
      still does not list the Gondola, so nobody has a card on it.

126. **The daily reveal, part 1: the player's closest word, and the owner's care line.** (starl3xx,
     2026-12-05, from the design page for "a daily moment at a fixed time": "Frame it as word play,
     not a near win. Showing people how close they came to a prize is a classic gambling pattern";
     "Count letters in the right position first, then shared letters, and break ties by tier ...
     If nothing shares at least 2 letters, skip the line"; "If the day's word is in an unreleased
     set, skip the closest-word line entirely"; and of the care line, "It's about caring for the
     word, not chance. Show it only to the owner, never publicly"; "asleep is right".)
    - **The rule:** `lib/closestWord.ts`, pure. A player's words are ordered by letters in the same
      place, then letters shared anywhere (a letter both words have twice counts twice), then the
      rarer tier (the game's, `useTierOf`), then A to Z. The top word shows only if it shares at
      least `CLOSEST_MIN_SHARED` (2) letters. The day's word itself is left out.
    - **Where it shows:** the Jackpot page's day entry, for TODAY's word only ("Your CRANK shares 4
      letters with it, each in the same place.", beside the player's own card, small, which opens
      the word); Today's jackpot tile, which onchain now names today's word for the rest of the
      UTC day from the jackpot's own days (the chain game never set `jackpotRevealed`); and the
      practice game's reveal. Never on a held day (no word to compare, and "You hold CRANK" would
      give away four of a held word's letters), never for the winner, and never while the player's
      words are unread.
    - **The words:** what is shared, and nothing about the pot: never "so close", "almost", or
      "one letter away" (tested). The practice game's "So close: you held it" toast went with it.
    - **The care line** (the owner's alone), for a word they hold that is asleep now: "Nobody held
      it, staked and awake, so ... rolled over. Yours is asleep now, and an asleep word sits out the
      jackpot. Wake your words every day to keep them in the running." It says what is true now,
      never why the word sat out at the reveal: a word's sleep clock runs while it's unstaked and
      goes with it when it's sold, so a word staked or bought since may be asleep for another
      reason (Bugbot on #585). An unstaked word, or one awake again, keeps the old line ("It's yours
      now, but it wasn't staked and awake when it was revealed"): the player may have spelled or
      bought it since. The advice is for every word (a revealed word is never drawn again), and
      only where this wallet can wake the word, as its owner or its caretaker (`wordsToFeed`). The
      tile says "Yours is asleep now."
    - **Next** (parts 2 and 3): an opt-in ping at the reveal, and the X account's own posts through
      Typefully, which the owner made autonomous ("this can be autonomous... we can iterate on
      formats and stuff after the posts are live"), starting on Sepolia in test $WORD, with no
      winner named on X.

127. **The X account posts the daily reveal and a Mythic word by itself, through Typefully.**
     (starl3xx, 2026-12-05, answering the daily reveal design page's four calls: "1. this can be
     autonomous... we can iterate on formats and stuff after the posts are live, that's no problem
     2. we can start on testnet, as long as it's clear. I wanna work out kinks 3. picture test,
     then video 4. no names on X is fine".)
    - **What posts:** `/api/cron/x-posts`, every five minutes. The day's reveal, the first run after
      the keeper's that reads today's word ("Today's word: CRANE. Nobody held it staked and awake,
      so the jackpot rolls over. It's now 221.65M $WORD."), with the word's card; a win says "A
      player held it", never who; a new bounty week's theme on its first day. And each fresh claim
      of a Mythic word ("OXBOW has an owner. It's one of the game's 44 Mythic words, and 37 are
      left to claim."), with the card as its maker shows it, never naming them. Everything else on
      X still waits for the owner's go-ahead (CLAUDE.md), and nothing else moved to X: the new
      words, $WORD's moves, and the tester notes stay in Telegram.
    - **No player data goes to Typefully,** which is why no winner or maker is named: the privacy
      policy is unchanged. A held word is never named (its day's post says the word is part of an
      upcoming set; its card lies face down since #130), and a reveal whose word can't be read
      waits for a later run.
    - **The test network says so,** in every amount ("test $WORD") and in a last line ("🧪 Beta,
      on the Base Sepolia test network."). The owner chose to start on Sepolia to work out kinks.
    - **The guards are the Telegram posts':** production only (`mayPostUnasked`), the chain game
      only, a send-once mark in `reminder_marks` (owner `x:lexigotchi`, kinds `reveal` per day and
      `mythic` per claim) claimed after the card is uploaded and right before the post, given back
      when Typefully or X refuses (nothing was posted), kept after a timeout. `X_POSTS=off` mutes
      it; without `TYPEFULLY_API_KEY` it does nothing.
    - **Pictures first, video later:** the picture is the saved card (1920 by 1080, about 1 MB,
      with the wordmark), uploaded as bytes and posted once Typefully says it is ready (checked
      with a real card on 2026-12-05). The design's reveal picture with a tag beside the card is
      #130; the share video (made in a browser, so it needs a GitHub Action with headless Chrome
      and an H.264 test first) is next.
    - **Every post fits X** (`xLength`, X's weighted count): the bounty's line is dropped first,
      and the network's line never is.

128. **The daily reveal, part 3: an opt-in ping, "Today’s word is out".** (starl3xx, 2026-12-05:
     "Pick the hour once. The chain day already turns over at 00:00 UTC ... Pinging at the same
     moment the word reveals keeps it simple. The ping itself. Send at most one a day, to players
     who opted in. Farcaster mini-app notifications are rate-limited. Include the pot or the winner
     ... since that's what makes people tap.")
    - **A new kind, `reveal`, off by default** (it comes every day), in "What to tell me" as
      "Today’s word is out". `/api/cron/reveal-ping` runs every five minutes from 00:00 to 02:55
      UTC; the first run after the keeper's that reads today's word (`readRecap`, as the Telegram
      recap does) tells only the accounts that chose it, through `notifyPlayers` (Farcaster, else
      their browsers; email unless they take the weekly digest; Telegram), once a chain day.
    - **The words** (`wordRevealed`): a fixed title, then "CRANE. Nobody held it staked and awake,
      so the jackpot rolled over. It’s now 221.65M $WORD." or "CRANE: won by ann, 221.65M $WORD.
      The next jackpot starts at 5.00M $WORD." A winner by their game name, never with an "@"; a
      held day names no word; "test $WORD" on a test network; no dollar figure. It opens the
      Jackpot page, where the player's closest word is (#126). Nothing about the reader's own
      words is in the ping itself: that would mean reading every opted-in player's words.
    - **The winner is left out:** they already hear "I won the jackpot" from the keeper. Never
      kept in the game's mailbox (it comes every day, and the Jackpot page says the same).

129. **The face audit's fixes on thirteen locked faces.** (starl3xx, 2026-12-05. He asked for an audit
     of the other faces "for any small design details like this we should fix", read it as a page,
     and picked: "Fix: 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16. Skip: 1, 3. Calls: A (one
     shelf, two vanishing points): redraw the shelf sides (about 200 units deep); B (the light on
     the floor is an oval): redraw in perspective, as synthwave does; C (thin wires pass behind the
     outer insulators): run them back in depth." Skipped: Bedtime's pillows that do not meet, and
     the Zen Garden's lashing above the beam.)
    - **Small details** (each a few units; none visible at phone size): the Telephone Wire's two
      outer birds sit 8 to 9 units in, so their tails clear the upper arms (#2); one Spring grass
      tuft turns the other way, so its seed head no longer ends on a daisy (#4); Winter Hill's far
      pine is 14 units shorter, so its tip is not on the peak (#5), and the fox track starts at the
      crest with each print level (#11); the Zen Garden's pagoda stands 3 units lower, on the ridge
      (#6); Holidays 2026's right stocking keeps its shade on the right (#7) and its mantel's bead
      and reel is centred (#14); Synthwave's lit fronds are darker than the sky (#8); Night
      Rooftop's fire-escape stairs reach each landing's floor (#9); the Sea Floor's starfish is
      squashed 0.62, like everything flat on the sand (#10); the Writer's Desk's inkwell collar is
      as wide as its mouth (#12); Bedtime's book stands 4 units in from the table's edge (#13); the
      Marquee's canopy bead and reel is centred (#15); the Bookshelf's rows run under the frame,
      with only the end books widened, so no book reshuffles (#16).
    - **A: the shelf sides.** The Bookshelf's and the Trophy Case's undersides ran to (600, 409),
      their tops to (600, -234). It took three rounds. 200 deep was drawn first, as he asked, and
      he found it "way too deep"; 160 was "way too deep" too, and he asked for "shallower still"
      and to keep "the original design of the back wall". One vanishing point puts a floor under
      the depth: the underside's depth plus the shelf top's is (front height between them) x
      (side width) / 558, so narrower sides leave less of both. He was shown the original shelves
      (call A dropped) beside the shallowest one-point version, and chose the second: "Shelves:
      option 2 (116 and 124 deep)".
      - The Bookshelf's sides are 116 deep, to (600, 245.1). Its shelf's back edge is 8 units
        forward (y 428, clear of the shoes' tops at 435), leaving an underside 8 deep. The wide
        back panel is where it was (x 170 to 1030), its frame just inside each corner; the two
        narrow panels are behind the side walls (`APPROVED_SHAPES` 602 to 594).
      - The Trophy Case's sides are 124 deep, to (600, 260), its velvet's far edge 8 units forward,
        leaving an underside 10.7 deep: about the least that shows the lamps. They sit in it above
        each letter, flatter, with each cone from its lamp (count unchanged).
      - He also asked for "the green wall to be a darker green", and picked the middle of three:
        the Trophy Case's wall is the same hue about 9 points darker (#4a6c5e to #355347).
    - **B: the floor light.** Night Rooftop's and the Sea Floor's oval pools are now Synthwave's
      kind: a level gradient laid in nested lanes (four and three) whose sides run to the face's
      vanishing point, (600, 286) and (600, 316). The Rooftop's light is now brightest at the
      deck's far edge, as its header says; no letter stands in less light (`APPROVED_SHAPES` 262 to
      264 and 230 to 232).
    - **C: the thin wires, withdrawn.** Two redraws were shown: the wires from the inner pins run
      back off the card (which took away the lower thin wire over the word), then a bracket on each
      pole to carry the second wire. He chose neither: "I like two wires on the top", then "The
      original one is fine, tbh, just move the birds a little bit like you suggested. The wires
      were fine." The wires and pins are main's; only #2 changed the face.
    - **The server rounds a pattern's tile to whole pixels.** #14 and #15 first moved each
      pattern's start, and the server's pictures still did not match a browser's: the Marquee's
      24.133-unit tile came out at 24 px at 1200 and 39 px at 1920. Both mouldings are now real
      shapes (`kit` `beadReelRun`), centred, and match at every size (`APPROVED_SHAPES` 372 to 370
      and 602 to 600). This answers the open question in `drawing-faces.md` about ornaments that
      start at another point on the server.
    - Thirteen pins in `tests/face-pins.test.ts` moved, each with the hash it replaced. `CARD_LOOK`
      is 32. Five rules from it in `drawing-faces.md`: parallel planes share one vanishing point;
      two things never just touch; flat things are squashed alike; a mirrored copy keeps the
      light's side; a run of ornament has matching ends.

130. **The daily reveal's picture on X: the card beside a tag.** (starl3xx, 2026-12-05: "build the
     video test and the reveal picture", the picture drawn on the daily reveal design page.)
    - **What it is** (`app/_og/revealPicture`, its words `lib/revealPicture`): the day's word as
      its stock card, in lowercase, on the share video's dark table, and beside it a paper tag:
      "Today’s word", the chain day ("Sat, Dec 5", UTC), then "Rolled over to" or "A player won"
      over the amount in the card's serif and the game's gold, and "$WORD" or "test $WORD". 1920
      by 1080 with the corner wordmark, the earnings picture's design at a saved picture's size.
    - **Drawn in the X job, from the facts it read, never at an address:** an address that took
      the figures would let anyone make the game's picture say any amount. The job's function
      ships the fonts (`outputFileTracingIncludes` in next.config.mjs), and reads them only when
      it draws, so a missing file fails the picture, never the job. If the picture can't be
      drawn, the word's saved picture goes up in its place (the picture #127 posted).
    - **A held-back day's card lies face down** (decisions.md #97): Common's plate and the game's
      seal, drawn by `faceDownCard`, which takes no word and no rarity, as the Jackpot page's
      face-down card. Its file is "reveal.png" and its description names no word. This replaces
      #127's "with no card" for that day.
    - **What the card shows:** the word's rarity and collab look, and its number and gilding when it
      has an owner. Never its case, and never who holds it.
    - **Every fact on the card is read whole, or the post waits a run** (Bugbot on #594): X keeps a
      post for good, so a read that failed or ran late is never drawn as "no number", "not
      gilded", or a collab word in its rarity's look. The job waits for the reads (never the link
      picture's short waits; `cardNumberRead` tells a failed read from "no number yet"), and on
      `RevealFactsUnread` it claims nothing and tries again five minutes later.
    - **An unread jackpot leaves the tag's lower half off,** and the description says only the day.
    - **An amount is measured by the serif's own widths** (Source Serif 4 Bold: a figure is 0.569
      em, read from the font file): the earnings tag's half-em guess set "213.40M" past the tag.

131. **The video test: can a GitHub runner make the share video for X?** (starl3xx, 2026-12-05:
     "picture test, then video"; "build the video test and the reveal picture". The design page
     said to test one risk first: whether headless Chrome on a runner can encode H.264.)
    - **The share video is made in a browser** (WebGL and WebCodecs, `cards/loop/makeLoop`), so a
      Vercel function can't make it. A dispatched GitHub Action can run a browser.
    - **`/video-lab?w=crane`** (`src/app/video-lab`, linked from nowhere, no preview, out of
      search): the game's own maker, run on a word's three pictures from the same site, writing
      down what answers the question first (the WebGL renderer, every H.264 profile asked and the
      answer, the profile chosen), then the six seconds and how long they took. Five letters only;
      a word that isn't in the dictionary has no pictures, so its video fails.
    - **`.github/workflows/video-test.yml`** builds the game in practice mode on the runner, starts
      it, and opens the lab in headless Google Chrome (the runner's own) and in Playwright's
      Chromium (`scripts/video-test.mjs`), with WebGL in software (SwiftShader). It keeps the MP4s,
      three frames of each (a valid H.264 file can still be black), ffprobe's answer, and a report;
      the job's summary has the table. Run by hand for another word, or by a pull request that
      touches the video maker. It posts nothing and uses no secrets.
    - **Not built yet, on purpose:** the keeper's run starting it, the upload to Typefully, and a
      video on a post. They wait for the test's answer.
    - **The answer is yes** (run 47563521381, 2026-12-05): on ubuntu-latest with no GPU, Google
      Chrome 158 and Playwright's Chromium 151 each made the 1080p H.264 video (SwiftShader, about
      40 s, 6.0 MB, 180 frames), and its frames were right. #132 puts it on the reveal post.
    - **Since the mainnet launch (#637, 2026-12-22) the job takes the chain out of its own build**
      (2026-12-26). With live contracts in the registry and no keys, the build can't tell which
      words are held back, so every card picture was a 404 (#111: "can't tell" is never shown), and
      the test failed for every word. The job now empties the suite's addresses in its checkout
      before it builds, as the registry was before the launch: the practice game, the unsalted
      dictionary, nothing held. The hiding rule is unchanged, and no deployed build does this.

132. **The daily reveal's post carries the share video** (starl3xx, 2026-12-05: "you can merge
     them and move on to the daily job"; the formats are his to change once the posts are live:
     "we can iterate on formats and stuff after the posts are live"). Built on #131's answer.
    - **The X job starts a GitHub run and waits for it** (`/api/cron/x-posts`, `lib/videoRun`,
      `.github/workflows/reveal-video.yml`). The first run that reads the reveal reads the card's
      facts whole (`readRevealCard`, the picture's own reads), claims a mark (`reveal-video`, the
      day), and dispatches the workflow on main with the word, the day, the tier, and the stage.
      Later runs read it until its MP4 is there, for 20 minutes at most from the start (the mark's
      age by the database's clock, `markAgeSeconds`: the keeper's run can land late), then upload
      it to Typefully and post it in place of the picture. A dispatched run starts in seconds; a
      scheduled one runs hours late, so there is none.
    - **The picture goes instead** when there is no token, the run fails or is late, the video
      can't be fetched or uploaded, or GitHub won't start the run. **When X turns the post with its
      video down**, it goes again at once with its picture, and the day's later runs skip the video
      (`reveal-video`, `<day>:picture`): a refused video is never retried into a day with no post.
      A run GitHub wouldn't start sets the same mark (Bugbot on #596), so a later run never waits
      out the deadline for a video that isn't coming.
    - **The video is made from the live site, never a practice build** (which has no chain: the
      number, the stage, and the collab look would all come out as none). The runner opens
      `lexigotchi.fun/video-lab?w=<word>&x=1&tier=…&gild=…` in its own headless Chrome; the letters
      wear the tier and the stage the job read, and every picture is asked for with `x=1`.
    - **`x=1` on the front (`/s/<word>/card?face=1&x=1`) and the back (`/s/<word>/back?x=1`):**
      every fact read whole (the sets with `SETS_WHOLE_MS`, the number with `cardNumberRead`, the
      stage, the story, the case), or a 503 and nothing drawn, so the video fails and the picture
      goes. **The back names no player there:** its "Found by" line is left out (Typefully receives
      no player data, the rule of #127). Without `x=1` both pictures are as they were.
    - **Only a run the dispatch made is trusted:** event `workflow_dispatch`, on main, in this
      repository, titled "Reveal video, day N". Never an artifact found by its name alone: a pull
      request's run can upload one of any name, and what it holds would go on X. The file is kept
      unzipped (`archive: false`) and checked for an MP4's `ftyp` box.
    - **A held-back day's word never reaches GitHub,** where a run's inputs, logs, and artifacts
      are public: that day posts its face-down picture, and no run starts.
    - **The token is `GITHUB_VIDEO_TOKEN`,** in Vercel Production only: a fine-grained token for
      this repository alone with Actions read and write. The runner holds no secret.

133. **The beta checklist counts a Farcaster sign-in that comes with a wallet sign-in.** (starl3xx,
     2026-12-11, "1 yes", to: should the checklist count a Farcaster sign-in plus the wallet's
     profile session, as the free letters do, knowing one Farcaster account could then qualify
     several profiles for the Holidays 2026 face?)
    - **Why:** a tester signed in with Farcaster on the web, with a browser wallet that Farcaster
      had not verified, could not finish step 1. #603 made the screens say so; this lets the
      tester finish it with one free wallet sign-in.
    - **The rule** (`evaluateBetaProfile`'s `sessionWallet`): step 1 counts the signed-in account
      when it verified one of the profile's wallets, OR when the same request carries a profile
      session from one of them. The status reads send the session; the step offers the sign-in
      when that is all it lacks. Once counted, the step is kept.
    - **Not changed:** "this wallet's letters won't show in the Farcaster app" stays true on Today
      and in the profile, because the Farcaster app shows only the account's own wallets.

134. **The game sends a little test ETH for gas to Farcaster testers.** (starl3xx, 2026-12-11,
     "2 yes!", to: should the server send a little Base Sepolia ETH to Farcaster-wallet testers,
     limited per Farcaster account, until mainnet? He offered to top the relayer up if needed.)
    - **Why:** the Farcaster app's wallet pays its own gas, the public faucets kept failing
      testers (2026-12-09 and 2026-12-11), and a wallet with no ETH can't even take the free test
      $WORD: its send is refused before it reaches the chain.
    - **What:** `POST /api/faucet/gas` sends 0.0001 Base Sepolia ETH (well over fifty transactions)
      from the relayer key, with the builder code. One drip per Farcaster account a week, at most
      fifty a day, only to a wallet read as out of gas, and never below a reserve of 0.01 ETH that
      keeps paying the relayed reveals. "Get some from the game" shows under the faucet for a
      Farcaster sign-in whose wallet reads as out of gas; the public faucets stay linked beside it.
    - **Test network only:** the route answers 404 on mainnet, and the send refuses there too.

135. **Test ETH for gas also goes to a wallet signed in on its own, if it has used Base.**
     (starl3xx, 2026-12-11, "is it possible to get Sepolia ETH for testers on desktop as well? Like,
     regular wallets", then "Wallets with Base history" of three choices: that, any wallet that
     signs in, or Farcaster only.)
    - **Why:** desktop testers with an ordinary wallet and no Farcaster account had only the public
      faucets, which kept failing them. Desktop testers who sign in with Farcaster on the web
      already had #134's drip.
    - **What:** without a Farcaster sign-in, a wallet sign-in (the profile session; free, no
      transaction) asks for a drip to that wallet only. It must have used Base mainnet: sent a
      transaction there, hold ETH there, or be a smart wallet deployed there, since a new wallet
      costs nothing and each of those costs real ETH. A failed read refuses.
    - **Bounds:** one drip per wallet a week, at most 25 wallet drips a day, counted apart from
      Farcaster's 50, and a wallet drip never takes the relayer below 0.02 ETH (the reveals' 0.01
      reserve plus 0.01 kept for Farcaster testers). The weekly hold per wallet stops little on its
      own; the history check and the day's cap are what bound this path.

136. **DEYSI, MELLO, and PAXOS join the Dictionary at the mainnet deploy, and mainnet's jackpot
     draws from a new pool, V3.** (starl3xx, 2026-12-14: "can you add PAXOS to both LHAW and
     Lexigotchi dictionaries?", then, of the choices put to him, "Mainnet only" and "Build a V3
     pool"; and "open at launch is good". Then, 2026-12-16, before the PR merged: "we also need to
     add MELLO and DEYSI to the LHAW and Lexigotchi dictionaries".)
    - **Why:** Let's Have A Word adds the three from its round 42 (`ROUND_42_ADDITIONS`), and the two
      games share one list, copied byte for byte.
    - **What moved:** 4,382 words and 21,910 letter slots; the caps sum to 65,730 (a, d, i, m, p, x,
      and y gain one slot and 3 of cap each; e, l, o, and s two slots and 6 each; x to 300) and the Letterpress grail caps
      to 877 (x's 1.5× grows by 2). PAXOS is Rare; DEYSI and MELLO are Common. Against the beta's
      4,379-word dictionary, two words move one tier: MODAL (Uncommon to Common) and SCARF (Common
      to Uncommon). (PAXOS alone had moved LAWNS and HOVEL one tier down; with all three they are
      back where they were.) The Common cut, `floor(N × 0.5)`, grew by two and the Rare tier by one:
      2,191 / 1,314 / 627 / 200 / 50. The 50 Mythic and 200 Legendary words are the same 250 (QUALM
      moved below BHAJI and HIJAB inside the 50).
    - **The launch counts** (`src/lib/launchCounts.ts`): 322 words are held at launch (280 themed, 42 in
      four sponsor reserves) and 4,060 are claimable. By tier: Common 122, Uncommon 112, Rare 52,
      Legendary 30, Mythic 6. PAXOS is on offer at launch. The count was 310 (280 themed, 30
      reserved) on 2026-12-16. On launch day (2026-12-22) the owner chose two reserves' words: one's
      15 and one's 5. Two of them left themed sets, and each of those sets got another word, so it
      still has 20. Twelve more are held: eight Common, three Uncommon, and one Rare. The words
      themselves are never written here.
    - **When:** in the mainnet deploy's window only. A merge before it gives the beta's Words
      (Base Sepolia, deployed 2026-12-02 with the 4,379-word root) a dictionary it doesn't hold, and
      every claim there answers `dictionary_mismatch`. Sepolia's Letters caps stay as deployed.
    - **The pool (V3):** a frozen snapshot of the 4,382-word dictionary (`ANSWER_POOL_V3`,
      `src/lib/answerPool.ts`, sha256 `03ef0509…2abc`; the PAXOS-only draft's `3f170aad…8f75` was
      never seeded). V2 could not stay mainnet's pool: a word missing from the pool can be claimed
      but is never the day's word, so none of the three could ever be drawn. `CURRENT_ANSWER_POOL`
      is `v3`, mainnet's registry says `"answerPool": "v3"`, and Sepolia's stays `v2`, the pool its
      chain commits to. The labels carry the version, so the same seed under v3 gives a schedule
      unrelated to v2's. Mainnet's seed must come from a checkout with this change: it prints
      `answerPool: "v3"` and 4,382 days.

137. **The bot posts Market sales in the beta group: every word sale, and letters from $5.**
     (starl3xx, 2026-12-17: "is the Telegram bot set up for word and letter sales in the market?
     there should probably be a cap on letter sales (like only sales over a certain USD amount) so
     it's not spammy"; then, of the choices offered: "Nobody", "$5", and "Post every word sale".)
    - **Before:** a sale told only its seller, privately (lib/notify/sold.ts); the group heard
      nothing.
    - **What:** `lib/telegramSales.ts`, `/api/cron/telegram-sales` every five minutes: one post per
      purchase transaction, "Someone just bought CRANE, a Common word, for 10.00M test $WORD." and
      "Someone just bought 4 × Q for 8.00M test $WORD." It names nobody (as the big-buy post,
      #85), gives (test) $WORD and never a dollar figure, and posts only a sale under half an hour
      old. A sale between two wallets of one account is not posted.
    - **The floors:** each kind has its own floor in US dollars, measured on the transaction's
      total for that kind at $WORD's value now (test $WORD at real $WORD's value, as #80's figures).
      Words start at 0 (each is one of a kind, so every sale is news), letters at $5. A floor that
      can't be measured holds the sale and tries again; it is never read as "under". At most 12
      posts a day. All of it is in the console's Broadcast tab (`telegram.sales.settings` in
      `app_values`), so no migration and no redeploy.

138. **The game is closed until launch: "Coming soon" on `/play` and the homepage, and nothing goes
     out by itself.** (starl3xx, 2026-12-22: "make it so the beta game isn't playable (that there's
     "Coming Soon" on the /play page and on the Lexigotchi homepage). I want to make sure that we
     don't have any tweets or anything queued up because I'm not sure 100% when we'll actually go
     live today".)
    - **One switch, the one we had:** `NEXT_PUBLIC_PRELAUNCH=1` (lib/site). It closed `/play` only.
      Now every play link on the web pages says "Coming soon" too, the landing page names no launch
      date, and its corner of X posts is hidden (the newest ones say "opens tomorrow").
    - **What stops:** the daily reveal and Mythic posts on X, every Telegram group post the bot makes
      unasked, the reveal ping, and every player reminder (Farcaster, browser, email, Telegram).
      The senders ask the switch, not each cron, so no cron can be forgotten. A post the owner makes
      by hand from the console still goes out.
    - **What goes on:** the keeper's chain jobs (the daily word, earnings, bounty), a sent confirmation
      code, the bot's answers to a command, and `/admin`. The contracts on Base Sepolia are open to
      anyone who calls them: this closes the app.
    - **`/play` is for everyone** (starl3xx, the same day: "Looks like this at /play is only designed
      for Farcaster, not for everyone"). On the web it asks for nothing from Farcaster: follow on X,
      try a word, the free letters, how it works, and a post to share on X or Farcaster, laid out for
      a desktop as well as a phone. The checklist (add the app, share a cast) shows only inside
      Farcaster. The post no longer leads with the jackpot (`docs/messaging.md`).
    - **To open:** remove the setting before the build that opens the game (`docs/next-redeploy.md`
      section 6).

139. **The Shop opens on mainnet with the game, and mainnet keeps the wallets the test build used.**
     (starl3xx, 2026-12-22: "I'll reuse the same ones, it's fine" of the role wallets, and "yes the
     Shop should be open immediately".)
    - **The switch:** `shopOn` no longer asks for a test network. `NEXT_PUBLIC_SHOP_ENABLED` is on in
      production already, so the Shop opens with the registry PR that names it, and shows only the
      items that have a `shop_items` row.
    - **The re-scan #22 owed found one fault that every buyer would have met:** a wallet's own gas
      estimate was enough for the sale and too little for the swap inside it, so the Rewards Pool's
      20% stayed in the Shop. A purchase now needs the swap's gas (`MIN_SWAP_GAS`), or it doesn't go
      through. A sweep of waiting USDC swaps at most $100, and at most once an hour (it was up to
      $1,000, once a block), because one push of the price could meet several sweeps.
      `contracts/AUDIT.md`, fifteenth pass, has the measurements and what stays as it was.
    - **The wallets:** the signer, keeper, price keeper, relayer, and revenue wallets, and the Ledger
      as owner and treasury. The runbook had said never to reuse Sepolia's signer; the owner chose to.
      A signature made for the test build can't be used on mainnet: every voucher names its chain and
      its contract.
    - **What it sells first** (the owner, the same day): Outer Space, the Sea Floor, Night Rooftop, the
      Zen Garden, and Synthwave, 5 USDC each, no limit. The Gondola is held back.
    - **Still owed:** a sales-tax check with an accountant (#22), the owner's.

140. **TelemetryDeck counts visits, by our own request.** (starl3xx, 2026-12-22, who made the
     TelemetryDeck app and asked for the privacy page to say so.)
    - **Why:** the chain and the database know a player from the moment a wallet connects. Nothing knew
      how many people came, where from, or how many left at the wallet step. Launch traffic comes once.
    - **What:** a visit to `/`, `/play`, and a shared word's page (by kind, never which word), with the
      linking site, the campaign tags, the language, and web or Farcaster; and the steps in the
      game: the wallets list opened, a wallet connected, a pack started, a pack on the chain, and since
      2026-12-23 (starl3xx's "fix 3-7") a Farcaster sign-in or an X link, a word spelled, a word staked, and a kind of
      reminder turned on. No wallet, FID, name, email, or word. Retention stays the database's: TelemetryDeck's web counts know a visitor
      for one day.
    - **Not their script:** it loads from their server at no fixed version, on a page where people sign,
      and it sends the page's whole address. `lib/analytics.ts` sends one small request to the same
      service, with no package, cookie, or browser storage.
    - **Surfaces:** `/privacy` and its date. `/terms` says nothing about data beyond its link to the
      policy, so it stays. The player docs are Mintlify's and are not counted.
141. **The closed game counts down to its hour: 9:00pm CST on December 22 (03:00 UTC on December
    23).** (starl3xx, 2026-12-22: "can we put out something that says the game will open at 9pm cst
    [...] and a countdown on the websites".) This replaces #138's "names no date".
    - The homepage and both closed `/play` pages (the web's and Farcaster's) show one clock
      (`OpeningCountdown`), and its hour is in one place (`src/lib/opening.ts`).
    - **The clock opens nothing.** The game opens with the build that has no `NEXT_PUBLIC_PRELAUNCH`.
      At zero, while the game is still closed, it says "Opening any minute now" and asks for a refresh.
142. **After launch night: the first screens lead with the free letters.** (starl3xx, 2026-12-23:
     "fix 3-7 while I sleep please", on five suggestions.) On the first night most new wallets
     connected and stopped before their free letters.
    - **The connect screen's heading is the offer** ("Get your free letters"), with the wallet named
      as the first step. A browser that has played before reads "Welcome back".
    - **The intro isn't shown to somebody whose tab has shown the homepage:** both tell the same four
      steps (`lib/sawHome`).
    - **The homepage counts live** (`lib/sets/landingOffer`): the words on offer, and "22 of 44 Mythic
      words left to claim". The launch's own counts (#111) stay for when the live ones can't be read.
      The partner lines name no time.
    - **On a phone the X popup is one line,** the newest post: the full card covered the bottom
      quarter of the page.
143. **New Year 2027 is a gift to every wallet that has connected.** (starl3xx, 2026-12-23: "we need a
     New Year 2026 face with fireworks", then "Lock in New Year 2027 (that's the name we'll use)...
     we'll send it to any wallet that's connected to the game 6 hours before the new year ET".)
    - **The face** (`newyear2027`): midnight on a harbor jetty, with fireworks over the water. The
      owner chose the place from four sketches, and locked its second version. It is a gift-only face
      (`GIFT_SCENES`), so it is never sold. Its token id would be 1002, and none is minted: the
      mailbox gives it.
    - **The posts were redrawn the same day,** on the owner's word ("same would go for the New Year
      version as well, right"): their tops are just under the eye's height, so they are seen nearly
      edge-on, the rope turns are nearly straight, and the jetty's piles, lower down, curve a little
      more at the foot. Nothing else in the picture changed, and nobody had the face yet.
    - **The send** is one press in the console's Broadcast tab, at **6pm ET / 23:00 UTC on December
      31, 2026**. It goes to everyone who has ever connected (`everyAccount`: a wallet sighting or a
      profile, one a profile), and not only to the players of the last 30 days. A wallet that first
      connects after the send does not get it.
    - **Until it is sent it is a surprise:** no player copy names it
      (`tests/faces-not-out-yet.test.ts`). The player docs name it once it is out.

144. **The Gondola and Harbor Sunset go into the Shop, $5 each.** (starl3xx, 2026-12-23: "gondola and
     harbor sunset can go into the shop for $5".)
    - **Harbor Sunset** (`harborsunset`) is a new Shop face: the harbor of New Year 2027 on a summer
      evening, with the sun going down behind the town, two boats, and gulls. The owner asked for "same
      'location' but at sunset w/clouds and birds and 2 boats instead of 1", and locked its third
      version the same day ("harbor sunset v3 is beautiful; lock it in"). It is flat ground and a light
      face, so it is in no other list. Its pin is in `tests/face-pins.test.ts`.
    - **The Gondola** is its version 4 (#125). It was held back on 2026-12-02.
    - **No supply limit** on either, as for the Shop's other five.
    - **The order:** this code first, because a build that doesn't know a face draws the stock card for
      it; then the two `shop_items` rows; then the two listings from the Ledger; then the player docs,
      which name a face only once a player can buy it (`tests/faces-not-out-yet.test.ts`).
    - **Listed the same day** on Base mainnet from the Ledger: item 7 is the Gondola and item 8 is Harbor
      Sunset, both on sale at 5 USDC. Base Sepolia's Shop did not change.

145. **The things on the Bookshelf's and the Trophy Case's shelves stand in the cases' own perspective.**
     (starl3xx, 2026-12-23: "the top and bottom items/books aren't perspective-correct on this, now that
     i look again", then "trophy case probably needs the same fix", then "lock in both and ship them".)
     Since #129 each case has run to one vanishing point, but what stood in it was still drawn flat, from
     straight in front.
    - **The Bookshelf:** the row overhead is seen from below, so a book shows its cover over a shorter
      neighbor. The row underneath is seen from above, so every book shows its pages. The owner then
      asked for the top row "like 20%" taller "so some of the items extend beyond the top of the frame,
      including the top of the globe": the frame cuts six books and the globe (28% larger, since at 20%
      the ball only touched the frame), and every other top stands clear of the edge. They also asked for the
      books "'pushed back' on the shelves a little bit so they're not lined up perfectly with the front
      edge": each stands 18 to 27 units back, so the case's sides show in front of the end books.
    - **The Trophy Case:** cups and rosettes curve as round things seen from below, and plinths show the
      side that faces the middle. Each prize stands over the middle of its base ("the two outside trophies
      look misaligned with their bases"). Drawn from the case's own distance, the bases looked "rotated
      too far? like perspective-ly overcompensated", so the prizes are drawn from twice as far off.
    - **Nothing else in either picture changed:** the word's shelf, the light, the colors, and the order of
      the books and prizes are as they were. Both pins moved, and `CARD_LOOK` is 33.
    - **The cost in size:** the Bookshelf is 894 shapes and 134 KB (it was 594 and 72 KB), the most shapes
      of any face. It is still one still picture, drawn once.

## Pricing & launch economics (decided June 2026)

$WORD is **live** on Base — WORD/WETH pool `0xc5db…a275` (GeckoTerminal, as of 2026-06-11):
price **$2.357e-7**, **mcap/FDV ~$23.5K**, ~100B supply, **liquidity ~$21.2K**, **24h volume ~$0
(dormant)**. Paired with WETH (so the LP + every secondary trade are ETH-denominated). Team
treasury 10B+ $WORD (~$2,350).

- **USD-pegged pricing** (decision): prices are USD targets; an automated `onlyKeeper` keeper
  re-sets the on-chain $WORD amounts as the price moves (no multisig — see Launch decisions). The sim runs in USD; `priceWord()` converts. `WORD_USD_PRICE`
  is the live peg input.
- **Price ladder** (revised 2026-06-11; _daily SUPERSEDED 2026-06-22 → **FREE**, see Launch decisions_): daily **$0.05** · pack **$1.00** · roll **$0.25** ·
  claim **$0.50** · snack **$0.02**. (Was pack $0.60 / roll $0.15; raised on owner's call.) Per
  letter: pack $0.20, daily $0.05 — the FID single is 4× cheaper/letter, sharpening the habit hook.
- **Fee routing change (2026-06-11):** secondary royalty now **100% Treasury** (was 100% Pool,
  v0.2 §8) — see "Royalty & marketplace architecture". External royalties modeled as ≈0 (open
  composability); the in-house swap fee is the only enforced royalty.
- **Treasury bootstrap** (decision: bootstrap; compliance-reconciled): seed the **Rewards Pool**
  ($240) only. **`seed.jackpot = 0`** — an operator-funded chance prize is the core lottery risk
  (compliance verdict: rework). The jackpot self-funds from fee splits. Treasury's other lever
  is **LP depth** (a market op, not a faucet seed).
- **Mechanical peg** (recommended): peg off a 30-min TWAP, repeg on |Δ|>10–15% or weekly, ±25%/day
  cap — a keeper rule, NOT a discretionary or multisig lever (market-integrity crux). **DECIDED: an
  `onlyKeeper` repeg setter (see Launch decisions).** The AMM layer shows a *weekly*
  repeg already holds cost-to-play within ~10%, so this is cheap to honor.

**What the AMM/market layer found** (`npm run market` — constant-product layer; revised ladder):
- The game drives **~$27.1K** of $WORD buy-demand (>mcap) → an **~8.8× price pump** (peak mcap
  ~$207K) over the day-60–90 mint rush. Bigger than the old $0.60-pack ladder's ~6.4× — raising
  prices raises cost-to-play, so more $WORD must be bought to play, a stronger (steeper) catalyst.
- **Liquidity self-heals**: buy pressure deepens the pool **$21K → ~$63K** organically.
- **Burn ≈ 11.3% of supply** (not the ~50% a flat-peg sim implies — each $WORD is worth more as
  it's burned).
- **Peg holds**: weekly repeg keeps cost-to-play within ~1.1× even through the pump.
- **LP depth is the pump lever** ($5K LP → 6.7×, $10K → 5.5×), but treasury (~$2.4K) only funds
  ~$1.5–2K of it; real flattening needs ETH-paired liquidity.

**Structural launch risks surfaced by the 4-lens review** (`docs/pricing-review.md`) — these
matter more than the prices:
- **Compliance: rework the jackpot + get counsel BEFORE Phase 1** (not Phase 3). Add no-purchase
  free entry, geo/age-gating, official rules; stop the "lottery" language; minimize operator rake.
- **Collection completes ~day 70 → retention cliff** (active 596→138). Raising the cap multiple
  does NOT help (claim-race-gated). Needs a **renewable late-game loop** (UPPERCASE evolution
  stages / weekly bounties / seasons).
- **Market-integrity**: publish a treasury lock/vesting policy, the peg formula, seed tx links,
  a 48h sell-notice; reframe all copy from price/demand to play/collection; never publish the
  demand number.

## Contract-design corrections (June 11, 2026)

Surfaced while walking the game loop; recorded so they don't drift into the contracts.

- **Dissolution was never dropped from the design** — it lives in `Words.sol` (claim/dissolve),
  v0.1 §5.4, and the P1/Phase-4 roadmap, reaffirmed in v0.2 §6. It *was* missing from the sim
  (claims were permanent — `claims.set` with no `delete`) and from one verbal walkthrough. The
  sim now models it as a lever (below). Dissolution is the only liquidity escape hatch for a bad
  claim; "permanent, no exit" would change how boldly people claim, so keep it firmly in P1.
- **Pity must key on the WORD-OWNER address for escrowed-letter rolls — not the token holder.**
  When a letter is escrowed, the 1155 is held by `Words.sol`; keying pity on the current holder
  would collapse every player's escrowed-letter pity onto the escrow contract's *shared* counter
  (pump it cheap, harvest near-cap upgrades on anyone's word). Key on `Words.ownerOf(tokenId)`.
  Documented in `docs/reference/eggs/PATTERN.md` (property #5 + the `Rolls.sol` row).
- **Swap primitive ≠ marketplace** (reconciles the "build a marketplace" instinct with v0.2 §8's
  "integrate, don't build"). **Build** a small two-sided swap-escrow contract ("my Q for your two
  Z's, or for N $WORD"), shareable as a Farcaster/X link/cast — it solves exact-match discovery
  and doubles as the P1 mutuals-gifting loop. **Integrate** standard 1155/721 marketplaces
  (OpenSea et al.) for open price discovery, deep-linked from the Dictionary. The swap is in-house;
  open price discovery is not.

## Royalty & marketplace architecture (June 11, 2026)

- **Open composability — NO on-chain royalty enforcement.** Both token contracts are standard,
  freely transferable 1155/721 with **EIP-2981 as a signal only**. We do NOT adopt ERC721-C /
  ERC1155-C. Rationale: permissionless transfer (showcases, the swap primitive, listing on any
  venue) is worth more than defending an optional royalty. ERC721-C would restrict sales to
  LimitBreak Payment-Processor marketplaces (OpenSea + Magic Eden only) and OpenSea's
  "earnings-matching" drops the rate to whatever a non-honoring venue charges anyway.
- **Secondary royalty → Treasury, 100%** (overrides v0.2 §8's pool routing). Marketplace
  royalties arrive in ETH; Treasury holds ETH without an ETH→$WORD swap, whereas pool routing
  would force a swap on every drip. Not a compliance issue (a sales royalty isn't chance-based);
  it shifts value player-rewards → team, which the ETH-handling rationale justifies.
- **The only ENFORCED secondary-revenue rail is the in-house swap primitive.** Because it's our
  contract, it takes the 2.5% at clearing unconditionally — no marketplace goodwill needed. So
  the swap gains a second rationale beyond casual recoup: it's the enforceable royalty channel.
  `params.market.royaltyRate` should be read as the **in-house swap fee**, not an external
  royalty we can rely on.
- **Modeling consequence (implemented 2026-06-11):** the macro-royalty proxy (the trading-OFF
  path) would route `grossGMV × secondaryVolumeRatio × royaltyRate` to Treasury *as if external
  royalties are collected* — under open composability they mostly aren't. So `secondaryVolumeRatio`
  is now set to **0** in `params.ts` (external royalty ≈ 0); the in-house swap fee (the `trading`
  lever) is the sole royalty → Treasury. Applied in the live-data re-sim.

## Secondary letter market — sim experiment (June 11, 2026)

Built the lever the gate demanded *before* committing to a swap-primitive build: a SIMPLE daily
clearing (surplus duplicate letters list at a floor; blocked claimers bid for letters toward
their nearest unclaimed word; P2P $WORD, only the 2.5% royalty leaks out — to Treasury) plus
DISSOLUTION (voluntary recycle of dead low-tier claims), as two independent, default-off toggles
in `params.ts`. Run: `npm run trade-exp`. Verified: 36 tests, a daily letter-conservation guard
(held + 5×words == minted, every day), determinism, and a 5-seed robustness sweep.

**Verdict: the economic case for the swap primitive is weak; build it (lightly) for the social
case, not the numbers.** Specifically, robust across seeds:
- **Claim velocity does NOT reliably improve.** Completion sits ~day 70 and trading's effect is
  mixed across seeds — it helps some (`d70→d64`, `d83→d66`) and *delays* others (`d67→d69`).
  Reason: letter supply (55,467) hugely exceeds demand (4,438×5),
  so completion is gated by claim-race *ordering*, not letter scarcity — and the one thing
  trading can't manufacture is more *rare* letters, which is the only real per-word bottleneck.
  The "let me buy the one Z I'm missing" story is true individually but doesn't move the aggregate
  because nobody has spare Z's to sell. *Caveat:* this rests on the **flat floor** — a rarity-tiered
  floor would price spare rare letters higher and might draw more onto the market, so don't
  over-read the scarcity verdict (the tiered floor is the next refinement). Dissolution alone can
  also leave the dictionary perpetually a few words short of 100% (some always mid-recycle);
  adding trading lets it re-complete, but late.
- **Casual recoup is real but small and stable: ~4.4–4.7% of casual spend** (≈ $0.38/casual over
  270d on the revised ladder; was ~3% at the $0.60 pack — it tracks the floor, which is derived
  from pack price). NOT a windfall — it's "pulling junk letters isn't a total loss." NB: measure
  recoup from the isolated `recoup` field, never total `earned` — earned is dominated by lumpy
  yield/jackpot and swings ±100% seed-to-seed, which nearly tricked this analysis.
- **Casuals get modestly more claims (+4–11%)** with trading (buying toward near-complete words).
- **Dissolution** mechanically churns ownership (gross claims +~85%, mostly re-grabs of recycled
  commons by *active* redeploy players) and bumps casual claims ~+16% (they pick up the freed
  names). It slightly *raises* jackpot rollover (≈59% vs 57% baseline) — dissolving a live word
  opens a brief unclaimed window before re-claim. Its *headline* value — de-risking claims so
  people claim more boldly, and gifting/re-claim drama — is **behavioral and invisible to a
  greedy-claim agent model**. Treat the dissolution columns as "mechanical churn only," not a
  verdict on the feature.

**Implication for the build:** a swap-escrow is cheap (one small contract) and the social/UX case
(exact-match discovery, mutuals gifting, a psychological floor under surplus) is genuinely good —
so build it *light*. Do NOT scope or justify it as a major economic/retention lever; the sim says
it isn't one. The day-70 completion cliff still needs a *renewable late-game loop*, which neither
trading nor dissolution addresses.

**Known model limits (don't over-read):** demand detection is a bounded "nearest unclaimed word"
scan (lowercase path, ≤64 words, ≤3 letters/day bid) — deliberately conservative, so it sets a
*lower* bound on blocked-claimer demand; the floor is flat (no rarity pricing — a rarity-tiered
floor would let scarce letters clear higher and is the obvious next refinement); dissolution can't
capture the de-risking benefit. **Most important — churn is exogenous, so literal re-engagement of
churned players cannot be modeled.** "Casual recoup / +claims" measures earnings *while active*,
NOT retention of lapsed players. So the original question — *"does a letter market move
retention?"* — is **not answered here**; the sim only shows active casuals claim slightly more. A
5–10% re-engagement rate among churned casuals would reshape the case and is invisible to this
model. Making churn endogenous (success → lower churn) is the way to actually test retention.

## Jackpot architecture — decoupled from LHAW (June 11, 2026)

**Decision: Lexigotchi runs its OWN daily jackpot; LHAW becomes a bonus tie-in, not a core
dependency.** Corrects a spec misalignment — Let's Have A Word! runs on *rounds* (not daily) with
no winning word every day, so gating the core jackpot on "the daily LHAW answer" (v0.1 / v0.2 §2)
was both factually wrong and a needless external dependency. Two jackpots now:

- **Core daily jackpot (self-contained).** Lexigotchi picks one dictionary word per day from its
  OWN pre-committed sequence (its own `AnswerChain` — Lexigotchi's commit cadence, NOT LHAW-sourced).
  Resolution is unchanged: a single `keccak256(word)` lookup — claimed + staked + not-hungry → pay
  the pot, else roll over; case-agnostic. Funded by the **Jackpot** fee bucket as today. **This
  removes the v0.1/v0.2 "LHAW answer hash-chain" Phase-3 HARD dependency from core gameplay** — the
  game launches on its own clock.
- **LHAW bonus jackpot (soft tie-in).** When an LHAW *round* resolves its secret word, a Lexigotchi
  player who **owns** that word wins a bonus.
  - **Separate pool** (decision): its own accrual, so LHAW's irregular cadence can't destabilize the
    daily jackpot and each pool stays solvent-by-construction. Funded by a thin slice carved from
    the jackpot fee share (placeholder %, set when the bonus is modeled).
  - **Ownership-only** (decision): NO staked/not-hungry gate — pure ownership of the LHAW winning
    word wins (a serendipitous surprise-delight that also rewards collectors who don't stake).
  - **Read-only soft integration**: an oracle/indexer reads LHAW's resolved winning word. If it's
    down, the core daily jackpot is unaffected. LHAW is upside, never a blocker.

**Sim status:** the sim ALREADY models the core daily jackpot correctly — `answerOrder =
rng.shuffle([...WORDS])` *is* "Lexigotchi picks a word/day from its own sequence" (the old "LHAW
answer" label was a misnomer, now reframed in code/UI). The **bonus pool is NOT modeled** —
upside-only and irregular; documented as a Phase-1 addition (model it when sizing the carve %).

**Fairness/compliance unchanged:** the daily word is still a chance payout, so it stays unsteerable
via Lexigotchi's own pre-committed hash-chain, and the lottery-compliance rework (no-purchase free
entry, geo/age-gating, official rules, `seed.jackpot = 0`) applies to BOTH jackpots. Ownership-only
on the bonus doesn't change its chance nature (which word LHAW picks is the chance element).

## Renewable late-game loop — sim experiment (June 11, 2026)

The day-70 completion cliff (pricing review: active 596→138) is the biggest unresolved risk. Built
the owner-named fix as two independent **default-off levers** (mirroring trading/dissolution): run
`npm run loop-exp`; tests in `tests/loop.test.ts` (now **43 total**).

- **`prestige`** — a full-UPPERCASE staked Word ascends L1..L4 (EGGS parity). Each attempt pays the
  roll fee + burns a snack on a pity ramp; **success** bumps the level (monotonic), **failure is a
  no-op** (asset untouched — same compliance stance as rolls). Reuses the roll budget (no new assumed
  spend). Each level multiplies that word's yield + bounty weight. Solvency-neutral by construction
  (a bigger slice of the **same** `pool × rate` pot).
- **`bounty`** — a weekly featured **category** (`THEMES` in `simulate.ts`: rare-letter / repeated /
  -ING / vowel-start / -Y / Epic-or-Legendary, 0.7%–32.8% of the dict). At period end, every owner of
  a staked + not-hungry matching word shares a pool **carved zero-sum from `pool` inflow** (15%) —
  NOT from jackpot (which empties daily late-game). A claimer steers toward matching words with prob
  `chaseProbability` (the load-bearing behavioral assumption). The pro-rata split is **rarity-aware**:
  each match is weighted `TIER_WEIGHT[tier] ** rarityWeight × prestigeMult` — the **breadth ↔ rarity
  dial** (`rarityWeight` 0 = flat / max casual reach, 1 = tier-proportional like yield, default 1.0).

**Two decisions taken:** (1) **provable economics only** — the endogenous-churn / κ\* retention
instrument was deliberately **not** built (churn=f(success) would be an *assumed input*, not a
measurement — the tautology trap). Churn stays exogenous; **retention is explicitly unanswered here**
(a live cohort is the honest artifact). (2) **theme/category bounty**, not a single featured word (one
word = one owner = just a second jackpot; a theme reaches the whole base).

**What the sim CAN prove, and did (seed 1930 + 5-seed sweep):**
- **Solvency + conservation hold**, including a stress row (both on, `chaseProbability=1.0`): every
  seed solvent, `bountyPool` ~$2 residual, daily `assertSolvent` + `assertBountyConserved` held.
- **Prestige is a *modest, finite* durable sink**: fee throughput past mint-out **+3% (prestige),
  +5% (both)**; +1%–+7% across seeds. It **deepens** the post-completion economy for the ~25%
  UPPERCASE cohort — it does not transform it (4 levels × maxed words is finite, by design).
- **Bounty is *not* a fee sink** (−2% on its own): it's a zero-sum redistribution + a goal. Its real
  demand channel — acquiring matching words — is **mostly invisible post-completion** (no word
  secondary market is modeled), so the bounty's economic effect here is a **lower bound**.
- **Prestige mildly concentrates yield onto whales**: whale yield-share **48.1%** (flat-weight
  control, `mult=1.0`) → **~52%** (`mult=1.10`), i.e. ~+4pp from the boost itself (the rest is
  stream-divergence noise the control isolates). The gentle 1.10 default keeps it marginal; casuals
  get ~0% of yield either way (no UPPERCASE words).
- **Bounty reaches casuals** — the one bright result: **~18% of payouts go to casuals at the rw=1
  default (~21% flat)** (vs ~0% of yield), **~220 words eligible per period** (a broad share, not a
  single-winner jackpot). **Collectors dominate (~64–72%)** — they're the high-claim crown hunters
  holding the most matching words — so rarity weighting mostly redistributes *within* them, not away
  from casuals; the visible rarity lever is **whale share 4.4% (flat) → 8.8% (rarityWeight 2)**.
  `chaseProbability` 0.25→1.0 lifts casual bounty share 19.8%→25.4%. Net: rarity weighting costs only
  ~3pp of casual reach to add a real rare-word incentive (the secondary-acquisition driver).
- **Completion timing is noise-dominated** (d66–never across seeds, both directions) — same as the
  trading finding; do not read a velocity signal into it.

**What it does NOT prove:** retention (churn exogenous), and post-completion word-acquisition demand
(no word market). Neither lever dramatically moves the sim's economic metrics — *because the things
they exist to move (retention, re-acquisition demand) are exactly what this sim can't see.*

**Build verdict (evidence-gated):**
- **Prestige — build it, scoped honestly:** a modest finite sink + a depth/engagement goal for the
  whale/staker cohort. Keep the **gentle 1.10** multiplier (cap whale concentration). NOT a broad
  cliff fix — it doesn't reach casuals.
- **Bounty — build it as the casual-reachable renewable goal,** but justify it on **reach + the
  behavioral/social case** (a weekly reason to log in, feed, and acquire), not on the sim's economic
  deltas — which understate it (no post-completion word market), exactly like dissolution's
  de-risking was invisible to a greedy-claim model. The theme breadth and the **`rarityWeight` dial**
  (now implemented) are tuning knobs; `chaseProbability` is the assumption to pin with real data.
- **Recommended defaults:** prestige `{levels 4, fee = roll $0.25, 1.10×/level}`; bounty `{periodDays
  7, carve 15% from pool, requiresNotHungry, chaseProbability 0.5, rarityWeight 1.0}`. All default
  **off**. (`rarityWeight` 0.5 is the breadth-favouring alternative if casual reach matters more.)

## Open questions still owed

- **Cap multiple (2.5×) / mint cadence** — mint-out is ~2 months at any real scale and is
  population-driven, not price-driven; pace it with cadence (waves), not price. (A bigger cap
  does not delay *dictionary completion* — that's claim-race-gated.)
- **Secondary letter market** — ✅ now modeled (see the experiment section above). Verdict: weak
  economic lever (~4.5% casual recoup, no reliable velocity gain), strong social case → build the
  swap primitive light. Refinement owed: a rarity-tiered floor (scarce letters should clear higher).
  (2026-11-25, #30: the swap is retired; letters sell for $WORD on the Market, each at its seller's
  price, so the market itself prices scarce letters higher.)
- **Renewable late-game loop** — ✅ now modeled (prestige + theme bounty; see "Renewable late-game
  loop" above). Verdict: prestige = a modest finite durable sink + mild whale yield-concentration;
  theme bounty = the casual-reachable goal whose economic demand the sim *understates* (no
  post-completion word market). Build both light, on reach + behavioral grounds. Rarity-aware bounty
  weight ✅ now added (`rarityWeight` dial, default tier-proportional). Still owed: real
  `chaseProbability` calibration, and — the honest gap — **retention itself is unmeasured** (churn is
  exogenous; a live cohort, not this sim, is the artifact for it).
- **Demand damping in the market layer** — currently demand is held at the game-sim level; a
  fuller model would damp it by cost-to-play. (Minor while cost-to-play stays ~1.1×.)
- **Daily-word `AnswerChain`** — Lexigotchi's OWN pre-committed daily-word hash-chain (no longer
  the LHAW dependency; see "Jackpot architecture"). Still owed: commit cadence + reveal mechanics.
- **LHAW bonus integration** — the read-only oracle that reads LHAW's resolved winning word, plus
  the separate bonus-pool carve %. Phase-1, upside-only (not blocking).
