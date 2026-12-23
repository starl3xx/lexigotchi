# Lexigotchi — Game Documentation

A complete, self-contained reference to Lexigotchi: every mechanic, every number, the economy, and
the on-chain architecture. Written to be fed to an LLM (or a new contributor) as ground truth.

- **What it is:** a tamagotchi-style $WORD collection game on **Base**, a Farcaster Mini App + web
  app, in the *Let's Have A Word!* (LHAW) ecosystem.
- **Status:** Live on **Base mainnet** (`config/deployments.json`, chain ID 8453, launched December 22, 2026) with the full Solidity suite, internally audited (`contracts/AUDIT.md`), hosted keeper/signer, Shop, Collector’s case, and weekend Letterpress. The off-chain economy sim (`src/lib/sim`) remains available for modeling and solvency invariants.
- **Specs of record:** `docs/spec/v0.1.md` + `docs/spec/v0.2-changelog.md` (v0.2 wins any conflict),
  with decisions logged in `docs/decisions.md`. Economy values are **derived in code** from the
  vendored dictionary and asserted against the spec in tests — they never drift.
- **How the game talks about itself:** `docs/messaging.md` (decisions.md #24) is the source of truth
  for every player-facing word; this document describes mechanics, not copy.

---

## 1. The core loop

| Step | Action | Outcome |
|---|---|---|
| **Mint** | Pull lowercase letters — free for verified players (a pack of 5 plus 10 daily letters, once per profile: Farcaster, X, or a Coinbase-verified wallet) or packs of 5 | Letter NFTs (ERC-1155), 100% lowercase |
| **Raise** | Roll a lowercase letter toward UPPERCASE | A capital letter (40% base, pity to 85%); failure is harmless |
| **Claim** | Spell a dictionary word with 5 letters, any mix of cases | One Word NFT (ERC-721); the 5 letters are escrowed inside it |
| **Stake & Snack** | Stake a Word to earn; feed it snacks | UPPERCASE words draw yield; any staked, fed word is a jackpot ticket |
| **Win** | Hold the day's secret word, staked & fed | The whole jackpot pot |

Two renewable late-game loops sit on top: a **weekly theme bounty** (broad, casual-reachable) and
**prestige/ascension** (deep, for maxed words).

---

## 2. Letters & the letter economy

- Letters are an **ERC-1155** with **52 ids**: lowercase letter `i` is id `i` (0–25), uppercase
  letter `i` is id `26 + i`. The 26 lowercase ids are the only ones ever minted; uppercase ids only
  appear via a successful roll, which **burns the lowercase and mints the uppercase**, conserving
  total per-letter supply.
- **Mint odds are demand-mirrored** (spec Appendix A): a letter's probability of being pulled equals
  its share of all letter slots in the dictionary. The dictionary has **21,910 slots** (= 5 × 4,382
  words). Common letters (S, E, A, …) are frequent; **Q, Z, X, J** are the grails. A letter that has
  sold out leaves the draw, and the others rise. The Mint tab lists every letter's odds, A to Z, from
  the weights the draw itself uses (`src/lib/letterOdds.ts`, decisions.md #33).
- **Per-letter supply caps** = `floor(slots × 3.0)` (the demand multiple, 3.0 since decisions.md #21;
  on Sepolia too since its reset of 2026-12-02). They sum to a global cap of **65,730 letters** (Sepolia's
  Letters, deployed before DEYSI, MELLO, and PAXOS joined, has 65,685). The sim
  (1,500 players, a year) shows 99% of the dictionary claimed around day 50 and all letters minted
  out around day 59; after that the durable economy runs on rolls + snacks, not minting.

Most common → rarest letter order: **S E A … J Q**.

---

## 3. Minting

| Path | Cadence | Price (USD target) | Notes |
|---|---|---|---|
| **Daily single** | 1 per identity per UTC day — a Farcaster **FID**, or a **Coinbase-verified wallet** (EAS attestation, KYC-backed) | **Free** | The zero-friction habit loop. Both identities resolve off-chain (Quick-Auth JWT / mainnet attestation read) into a backend-signed allowance; verified wallets use a disjoint `2^160 + address` key namespace in the same on-chain gate. |
| **Pack of 5** | Unlimited, anytime | **$1.00** (~4.22M $WORD) | The volume loop. $0.20/letter — the only paid mint path (the daily single is free). |

- **Payment:** **$WORD-only at launch** — ETH-only players buy $WORD first (the in-app swap +
  DexScreener). The contracts also carry an **ETH auto-swap** mint path (Uniswap v3 / aggregator,
  slippage-bounded), deferred until $WORD liquidity is deeper. All internal accounting is in $WORD.
- **Free vouchers:** besides the paid paths, the backend signer can authorize **zero-cost** mints for
  every verified profile (Farcaster, X older than 90 days, or a Coinbase-verified wallet;
  decisions.md #21): a **one-time free 5-pack** and **10 free daily letters** (at most one a chain
  day), from a **30,000-letter budget** (`FREE_LETTER_BUDGET`), stopping when the dictionary is about
  **95% claimed**. Enforced by the server (`free_claims`, migration 0015), not the contracts: both
  vouchers take any `uint256` key. Both skip fees entirely and reveal the same demand-mirrored draw.
- **Randomness:** the EGGS commit→server-signed reveal (same model as rolls). The buyer commits +
  pays, then the backend signer reveals a fair demand-mirrored draw; per-letter caps are enforced
  on-chain. There is no expiry window, so a paid commit is always revealable — a fee is never
  forfeited and the buyer can't grind the draw by aborting an unfavorable one.
- **Supply is reserved at commit** (`Letters.unreservedSupply` = Σ(cap − minted) − letters owed to
  open commits). A commit that asks for more than is left reverts `SoldOut` before any fee moves, so
  a sell-out never strands a paid commit (internal audit, 2026-11-21).

---

## 4. Rolls (raising letters)

The single value-bearing upgrade. Capitals are **raised, never pulled**.

- **Odds:** **40% base**, **+15 percentage points** per consecutive failure on that `(owner, letter)`
  pair, **capped at 85%**, **reset to base on success**. Expected ~**2 rolls** (1.97) per success; the
  worst realistic drought is ~5.
- **Failure is an explicit no-op** — the letter is never burned or downgraded (hard compliance rule).
  Only the pity streak advances.
- **Price:** **$0.25** per roll (~1.06M $WORD) — the core durable sink. ~$0.48 per UPPERCASE letter
  at expectation.
- **On-chain:** EGGS-style commit→**server-signed** reveal (the trusted "superHen" signer decides the
  fair outcome on the live pity-adjusted odds). Pity is keyed on the **beneficial owner**, resolved
  through staking custody — so a letter escrowed inside a staked Word can't share or pump a counter.
- **One open roll per `(owner, letter)`** (`Rolls.rollOpen`). Pity is snapshotted at commit and reset
  only by a success reveal, so several open rolls would let a player reveal the misses, hold the
  signed successes, and keep every later roll at the 85% cap. A new roll on that letter reverts
  `RollOpen` until the open one is revealed (by anyone: the reveal is permissionless).
- **A round: several letters at once** (decisions.md #94; `Rolls.commitLooseRolls` for loose letters
  behind `rollRounds`, and inline word multi-roll in `WordSheet` using batched `commitWordRoll` calls
  now and native `Rolls.commitWordRolls` once `wordRollRounds` is deployed). One ordinary roll per
  letter: each pays the full price, gets its own commit, snapshots its own pity, and is revealed on
  its own, so a round changes no odds (three fresh letters: all three raised 6.4% of the time). One
  copy of each letter a round (a repeat reverts `RollOpen`, including duplicate letters inside a word
  like `APPLE`), at most 5 letters in the game (`params.roll.roundMax`). A round names one letter's
  price as its most (decisions.md #118), checked once a letter. The server finishes a
  round's reveals in one Multicall3 transaction.

---

## 5. Words & claiming

- **One ERC-721 per dictionary word**, for the word's lifetime: `tokenId = uint256(keccak256(word))`.
  The "who owns CRANE if lowercase and UPPERCASE have different owners?" problem is **unrepresentable**.
- **Claim** by escrowing **exactly 5 letters, each in either case** (any mix: all lowercase, all
  uppercase, or Mixed; the claim names each letter's case, decisions.md #17) that spell a word
  proven to be in the canonical dictionary (a Merkle proof against the published root).
- **Case is derived, never stored:** 5 lowercase = `lowercase`, 5 uppercase = `UPPERCASE`, anything in
  between = `Mixed`. Upgrade rolls mutate the escrow in place, walking a word lowercase → Mixed →
  UPPERCASE.
- **Claim fee, by rarity** (decisions.md #60, the "gentle ladder"): the base fee, a Common word's
  **$0.50** (~2.11M $WORD), times the tier's claim multiple. Claims are permanent.

  | Tier | Multiple | Claim fee |
  |---|---|---|
  | Common | 1× | $0.50 |
  | Uncommon | 2× | $1.00 |
  | Rare | 3× | $1.50 |
  | Legendary | 5× | $2.50 |
  | Mythic | 8× | $4.00 |

  The multiples are each tier's own `claimMultiple` (`TIERS` → `CLAIM_MULTIPLE` in
  `src/lib/economy.ts`), independent of the earning weights since decisions.md #67 (until then they
  were `TIER_WEIGHT` over Common's). A new player's first word, a Common one, still costs $0.50. A collab set's words are Legendary from
  its reveal, so they pay $2.50 (a word whose own tier is higher keeps it). The whole 4,382-word dictionary pays
  $4,050.00 to claim once at these prices; the flat $0.50 was $2,191.00. Dissolving and claiming
  a word again pays its tier's fee again. On chain: `Words.claimFee(tier)` = `claimPrice ×
  tierMultiplierBps[tier] / 10,000`; the price keeper moves the base (`claimPrice`), so every tier moves
  with it (live on Base mainnet and Base Sepolia).
- **Dissolution:** burn the Word, recover its 5 escrowed letters (in their current case), and free the
  name for re-claim. Trophy history persists by word. The only liquidity escape hatch for a claim you
  regret — so people claim boldly.
- The canonical claimable set is **4,382 words** (deduped): Let’s Have A Word’s list, re-vendored
  2026-11-28 after its round-41 cleanup (LHAW #338: 509 words out, 66 of them now banned, and 304 in;
  decisions.md #104), then again for DEYSI, MELLO, and PAXOS, which LHAW adds from its round 42
  (decisions.md #136).
  It was 4,584 after LHAW's round-36 additions.
- **Reserved word sets** (decisions.md #51): some of those words are held back at launch in themed
  **sets** and released later. A held-back word is one the published root leaves out, so it can’t
  be claimed; a release is a new root that includes the set’s words (never one that removes a
  word). A set goes draft → revealed (its name and words show, and lock) → released. **A set is
  revealed only once the published root already leaves every one of its words out** (the reserve
  root comes before any reveal: a reveal names the words, and a word still under the root could
  be claimed straight from the contract), so a set past its reveal date waits as a draft until
  then. The lists are
  private until a set is revealed and live only in the database; which words are held back can’t
  be hidden (the dictionary is public, and the game says “not available yet”).
  - **Always from the full dictionary:** letter supply caps, mint odds, rarity tiers, and token
    ids. A held-back word’s letters exist from day one, and it arrives with the tier it always had.
  - **Counted over released words only:** “of the dictionary” anywhere a player reads it (the
    free-letter stop at 95%, Spell, the Dictionary, the Market’s picks, the deal alert).
  - **The first-day gate** (in `Words`; live on a network only once its Words is deployed with it):
    for a set’s first day (its `gate_hours`, 24 by default, 7 days at most) claiming one of its
    words also needs a voucher from the game’s server. A verified player (Farcaster, X older than
    90 days, or a Coinbase-verified wallet, as for the free letters) gets vouchers for one word of
    the set (its `per_player_limit`), per profile across linked wallets. After the gate, anyone
    claims as usual. The gate is set in the same batch as the release, before the root.
  - **A first day can have a rule of its own** (decisions.md #53): open to every verified player
    (the default), to the wallets on a list the operator imports, or to holders of a minimum
    balance of one token on Base, read when the voucher is asked for. The rule adds to
    “verified”; it never replaces it. The wallet that claims must be the one on the list, or the
    one that holds the token. The Dictionary says who the day is open to.
  - **Where a player meets a set** (decisions.md #62). The Dictionary’s Sets section lists every
    set: what is open to claim first, then what is revealed, then old sets folded to their names.
    **Today** has a Sets card while a set is news: revealed, in its first day, or unlocked in the
    last 24 hours (where a network has no first day, that day of news is all an unlock gets). A
    tap opens the Dictionary at its Sets section, and so does a tap on any of the three set
    reminders (`/play?go=sets`). **A revealed word can be got ready for:** it opens its word
    view, which counts the player’s letters against it, offers the ways to get what is missing,
    and says which set it is in and when that unlocks. It can’t be spelled until the unlock. A
    held-back word of a set nobody has seen still says only “not available yet”.
- **Collab sets** (decisions.md #53, built in parts): a set made with a partner. It has exactly
  five words, the partner’s name and link, and a card look of its own (two colors and a stamp).
  Collab changes how the card looks, and its words are Legendary rarity from the set’s reveal (a
  word whose own rarity is higher keeps it); the word itself is the same word. A revealed or
  released collab set shows in the Dictionary as a collaboration, with the partner’s name and
  link. Nothing of a collab is shown before its reveal. The Legendary rarity is a layer on top
  of the word’s own (derived) tier: it applies to what a card shows, to earnings and the bounty,
  to filters, sort order, and tier counts, and to the tier a sale is recorded at. It does not
  change letter supply, mint odds, or the word’s rank. It takes effect from the next daily yield
  and bounty the keeper opens after the reveal. A collab word’s card wears its set’s look in place of its rarity’s: its two colors on the tiles,
  the frame, the stock card, and the back, and the set’s stamp in a seal at the front’s
  upper left. The frame’s border, the ribbon’s outline and lettering, and the seal’s rim take the
  set’s FIRST color, the brand’s primary, on every face (decisions.md #87; it was the darker of the two
  before), and the ribbon’s tails and the seal’s line come from the second. A collab word’s
  Stock (light) is a drawing of its own, the collab stock card: the stock card with a pinstriped
  wall in the set’s two colors, under the stock card’s two-color wash (`lib/cardArt/collabStock`,
  held to the picture the owner approved by `tests/collab-stock.test.ts`). The colors are thinned,
  darkened, or deepened where needed so letters and type always read. Case still owns a tile’s
  border, and ascension its rings and rainbow.

---

## 6. Rarity tiers

Each word's rarity score is `−Σ log₁₀(letterFrequency)` over its 5 letters (rarer letters → higher
score). Words are ranked ascending, with an alphabetical tiebreak. The bottom two tiers are floor
shares of the dictionary; the top two are fixed counts (decisions.md #105), so "50 Mythic words" holds
however the dictionary changes; Rare is everything between.

| Tier | Cut | Count | Stake weight | Claim fee |
|---|---|---|---|---|
| Common | the least rare `floor(N × 0.5)` | 2,191 | 1 | 1× |
| Uncommon | up to `floor(N × 0.8)` | 1,314 | 1.25 | 2× |
| Rare | everything between | 627 | 1.75 | 3× |
| Legendary | the 200 below the Mythics | 200 | 2.5 | 5× |
| Mythic | the 50 rarest words | 50 | 4 | 8× |

The stake weight (a word's share of the daily yield and the weekly bounty) and the claim fee's
multiple of the base are two ladders, set apart by decisions.md #67: the weights were 1/2/3/5/8,
the same numbers as the fee, until then.

(Each count is exact for 4,382 words, and `npm test` pins all five; 4,379 words had two Commons and one Rare fewer. Percentile cuts at 50/80/95/99%
gave 2,292/1,375/687/184/46 for 4,584 words until #105; the spec's Appendix B was written for 4,438
words.) **Mainnet's tiers are frozen** (decisions.md #106, `npm run tiers:freeze`; `base.v1`, the
4,382-word dictionary, 2026-12-21): a word's tier never changes, and a word added later takes its tier from the frozen score
thresholds, so the counts may drift above 50 and 200. Base Sepolia derives them. **JAZZY** is
the apex crown — the only word combining two distinct ultra-rares with a double letter.

---

## 7. Staking & yield

- Stake a Word (it's custodied by the staking contract). **Daily yield is UPPERCASE-only**, paid from
  the **Rewards Pool** and weighted by tier (Common 1, Uncommon 1.25, Rare 1.75, Legendary 2.5,
  Mythic 4: decisions.md #67) × prestige (1.10^level), with
  peckish words at half.
- **Yield is a self-scaling fraction of the pool** — `pool × dailyDistributionRate` with
  `dailyDistributionRate = 1%`. It finds an equilibrium `pool* ≈ dailyInflow / rate` and never drains.
- **Paid automatically** (decisions.md #16). Each day at 00:05 UTC the keeper opens the day's
  yield epoch (one Merkle share per earning word), then its `payout` job sends every unpaid share's
  `claim` itself, batched through Multicall3. `claim` is permissionless and always pays the share's
  baked-in account, so players never sign, pay gas, or race the 90-day claim window. A share the
  keeper misses waits for the next run, and the player can collect it from the Earnings sheet.
- **Shared like a word** (decisions.md #38): the Earnings sheet's Share posts `/e/<token>`, a
  picture of the player's top word's card beside a tag with what their words have earned. The
  amounts come from a snapshot the earnings route signs (`src/lib/earningsShareToken.ts`), never
  from the link.
- **Shown everywhere a word is** (`/api/rewards/earnings`, `components/game/earnings.ts`): the
  Earnings sheet (each word's total and latest payout, and what would make it earn more), a line
  under the Today stage and the Bag's words, the featured word's Earns mark (its three status marks
  are Fed, Jackpot, Earns: `components/game/stageMarks.ts`), the word sheet, the Bag card's marks, the
  balance sheet, and a toast once per payout.
- Separately, **any staked word of any case** (as long as it's not hungry) is a **jackpot ticket**.
- Early on, with few UPPERCASE words, payouts are tiny and the pool grows; as upgrades accumulate,
  outflow rises and the pool settles. This is intended — no "top-ups."

---

## 8. Hunger & snacks

A staked word's care state is a function of days since last fed:

| State | Days unfed | Yield | Jackpot ticket |
|---|---|---|---|
| Fed | 0 | full | yes |
| Peckish | 1–2 | ×0.5 | yes |
| Hungry | 3+ | 0 | **no** |

- **Feed** a snack to reset the clock. **Snacks are 100% burned**. One **free snack per day per
  profile** (a retention hook), however many of the profile's wallets stake: the server signs a
  voucher for it (`Staking.feedWithSnack`), because only the server knows which wallets share a
  profile; a plain `feed` always pays. Only a profile with a linked account gets it (a Farcaster
  account, an X account older than 90 days, or a Coinbase-verified wallet, as for the free letters),
  and one such account gets one a day however many profiles it is in (decisions.md #119). Snack
  price: **$0.02** (~84K $WORD).
- **The clock keeps running while a word is unstaked.** Only a word's first stake after it is
  claimed starts fed (`Words.claimedAt`: a word dissolved and claimed again is a new word, but one
  passed to another wallet is not); after that only `feed` resets the clock, so unstake + stake can't stand in for a snack (internal
  audit, 2026-11-21). A paused clock was tried first and failed: staking for a few minutes around
  the daily snapshot never accrued any hunger.
- Hunger is a first-order faucet gate: a held-but-hungry word is jackpot-ineligible, which keeps the
  pot escalating even at saturation.

---

## 9. The daily jackpot

- Lexigotchi picks **one secret word per day from its own pre-committed sequence** — an on-chain
  reverse **hash-chain** (`AnswerChain`), so the answer can't be steered by anyone, including the team.
  This is **decoupled from LHAW** (which runs on irregular rounds, not days), removing the old Phase-3
  dependency: the game runs the jackpot on its own clock.
- **A word is drawn at most once, ever** (decisions.md #20): the committed list holds every word in
  the frozen pool once (4,382 days for the v3 pool every new chain uses, mainnet first; the Sepolia
  chain of 2026-12-02 commits to v2's 4,379, and that of 2026-11-25 to v1's 4,584, decisions.md #107
  and #136), and `AnswerChain` refuses to reveal a word it has revealed
  before (`wasRevealed`), even in a list rotated in later.
- **Resolution is a single lookup:** does `keccak256(todaysWord)` exist, is it staked, and is it not
  hungry? If yes → its owner wins the **entire pot**. If no → it **rolls over** and grows. **Case is
  irrelevant** to the jackpot (only to yield).
- **A held-back word can be the day’s word.** The list was committed before launch and takes no
  account of sets. Nobody can hold a word that can’t be claimed, so that day’s pot rolls over, as
  for any unowned word: no special case in the contract or the keeper. Because a word is drawn
  once, a set word drawn before its release has had its draw.
- **Funding:** the jackpot bucket fills only from fee splits. The operator never seeds it
  (`seed.jackpot = 0`) — an operator-funded chance prize is the core lottery-compliance risk.
- **LHAW bonus (soft tie-in):** when an LHAW round resolves, a player who simply **owns** that winning
  word wins a separate bonus (ownership-only, no stake/feed gate). Read-only; if LHAW is down, the core
  jackpot is unaffected.

---

## 10. The weekly bounty (renewable loop #1)

- Every **7-day period** features a **theme/category** of words — e.g. *contains a rare letter*, *has a
  double letter*, *ends in -ING*, *starts with a vowel*, *ends in Y*.
- At period end, every player holding a **staked + not-hungry matching word** shares a bounty pool
  **pro-rata**, weighted `tierWeight^rarityWeight × prestige`. `rarityWeight = 1.0` (tier-proportional)
  by default; `0` = flat (max casual reach).
- **Funding is zero-sum:** a `carveFraction` (default **15%**) of the day's *pool* inflow is skimmed
  into a side bounty bucket — a redistribution from passive yield to the active goal, never touching
  jackpot/burn/treasury. An unsatisfied period rolls forward.
- It's the casual-reachable loop: ~18–21% of bounty payouts reach casual players (vs ~0% of UPPERCASE
  yield) in the sim, with ~220 words eligible per period.

---

## 11. Prestige / ascension: the word ladder (renewable loop #2)

- A **full-UPPERCASE staked Word** climbs **5 stages**: Gilded 1–4, then **Holographic** (the gold
  turns to iridescent foil). ON at launch (decisions.md #19). Each stage multiplies that word's
  **yield and bounty weight by 1.10** (gentle, to cap whale concentration).
- Each stage is harder and costs more: first-try odds **40 / 35 / 30 / 25 / 20%**, then **+10pp per
  miss** on that word (cap 85%); a stage-N attempt costs **N × $0.50** ($0.50 … $2.50,
  `Prestige.stageFee`) plus a burned snack. About 12 attempts and $20 from UPPERCASE to Holographic.
  **Success** bumps the stage (monotonic, never decremented); **failure is a no-op** — stage, case,
  and letters untouched. One open attempt per word (`Prestige.attemptOpen`), for the same reason as
  rolls; each commit records its stage, so the signer draws at that stage's odds.
- It's solvency-neutral: an ascended word takes a bigger slice of the **same** fixed yield pot, never
  enlarging it. A finite depth sink (5 stages × your maxed words) for the UPPERCASE cohort.

---

## 12. Cards, Sharing, the Market, Dissolution

- **Word cards:** every owned word is a card (`src/components/cards/`): a front, with the word
  on its face (the picture behind it), and a back in its rarity's material, turned over by the button in the top
  right corner. The back tells the word's story: its rarity (one of N) and dictionary number, its
  case and ascension stage, "Yours since" (the day it reached the player's profile; moves between
  their own wallets keep it), staked and mood, what it has earned, earns a day, and costs to make,
  its points, "Found by" (the first player ever to claim it, kept through a dissolve and re-spell),
  whether the jackpot has drawn it, and its token. The two history facts come from the word's own
  Claimed and Transfer events (`/api/words/story`, `src/lib/cardFacts.ts`); staking's moves aren't
  changes of hands. The Bag opens on Words, as a grid of still cards; the Today stage and an opened
  word are the cards that move.
- **Sharing:** open one of your own words and tap Share under its card, to post it on X first or
  cast it on Farcaster, or to save its picture. Each share links to `/s/<word>?scene=<id>`
  (the link still says `scene`: it names the card's face), whose picture is the front of the word's
  card, on that face, on a dark table (1200×630 for X's large card,
  3:2 for the Farcaster embed). The page and card draw dictionary words only, never free text (decisions.md
  #15). Offchain, read-only vanity: no NFT, no fee. The primary organic growth loop (every shared
  word is an ad). The Showcase screen that did this folded into the cards.
- **Card faces and the card's front** (decisions.md #34, #54): a card's FRONT is the side with the
  word on it, its FACE is the picture on the front behind the word (the code still calls it a
  scene), and its BACK is the back. A word's card is an object: its own paper,
  its face in a window, a frame in the rarity's ink with the rarity's mark in its corners, and a
  ribbon in one piece ("one of one", the card's number, the rarity; its small diamonds are one
  grey on every card: decisions.md #81). It shows on the Today stage, in the Bag,
  and on the share picture (`src/lib/scenes.ts`, `src/lib/cardArt/`, `src/components/scenes/`).
  Every word starts on the light stock face ("Stock (light)": pale grey, the rarity as an overtone),
  and every player has the dark stock face too ("Stock (dark)", decisions.md #57: the same engraving
  on a pewter plate). The other faces open as a player spells (decisions.md #81, #86): the Stage, the
  Bookshelf, and the Writer's Desk at 3 words; Bedtime, Spring, and Winter Hill at 5; the Trophy
  Case, the Marquee, and the Telephone Wire at 10; and they stay open. The
  count is the words the player spelled themselves, across their profile's wallets, each word once:
  a bought word never counts, and a spelled word still counts after it is dissolved or sold.
  Picture Day, Summer, Fall, and Winter are retired (the retired id `winter` is not Winter Hill's
  `winterhill`). Six faces are the Shop's (decisions.md #41, #86): Outer Space, the Sea Floor, Night
  Rooftop, the Zen Garden, Synthwave, and the Gondola. One is a player's only once their profile buys
  it, for every word they hold, and never the word's (a sold word reaches its buyer on the stock
  face). Base mainnet's Shop lists five of them (5 USDC each, no supply limit); the Gondola is
  switched off, so nobody can get it and nothing a player reads names it. A bought face is a
  Cosmetics token in the buyer's wallet (`tests/faces-not-out-yet.test.ts`). Holidays 2026
  is gift-only: minted as Cosmetics token ID 1001 to qualifying beta testers on December 22, 2026
  (decisions.md #77) and never sold in the Shop. The sixteen faces that are
  places are locked drawings, each held to the picture the owner approved
  (`tests/face-pins.test.ts`). Three of them have ground that curves UP to both sides (the Zen
  Garden's bridge, the Gondola's deck, the Telephone Wire's cable), so the outer letters stand
  above the feet line and lean in; and on the Telephone Wire the letters perch, so they have no
  ground shadow at all (decisions.md #86). The Shop is a screen of its own (decisions.md #55), with two categories
  (Card faces, Accessories), and an item with a supply limit is a limited edition: its card says
  how many were made and how many are left. The Shop can
  also sell a plastic case for a word's card (decisions.md #42, #90): it is bought once, and each word
  it goes on costs a one-time fee in $WORD (the owner's $1, paid through ItemFees and split like a
  pack), after which the word goes in and out for free. The word shows in it on Today and when
  opened, and it turns with a drag. The case is the player's, not the word's (Shop item 6 on Base mainnet).
  A face is a still engraving and
  never moves; the card in focus catches a faint light and leans a little toward a pointer.
  A face fades toward the card's paper as its word gets sleepy, and most of the way when it is
  asleep (decisions.md #61: there is no fog; it fades less on the dark faces, the dark stock face,
  Outer Space, Night Rooftop, the Marquee, Bedtime, Winter Hill, and Synthwave, so the plate stays
  dark). Cosmetic and offchain: each word's pick
  is saved in the browser, and to the player's profile when they're signed in (table `word_scenes`,
  keyed by the wallet holding the word; decisions.md #15).
- **The Market** (decisions.md #18, #30): words and letters sell for $WORD through Seaport orders
  (`src/lib/onchain/wordSale.ts`, `letterSale.ts`), each with a **10% fee to the Rewards Pool**
  (`SaleFees` → the `ROYALTY` split); OpenSea stays open. A letter listing holds several of one letter
  at a price each, and a buyer takes any number of them. The old one-for-one letter swap is retired.
  **Letters for sale are out of play** (decisions.md #115): a listing moves nothing until it fills, so
  the game leaves what the connected wallet's listings have unsold out of every word and roll
  (`src/lib/market/forSale.ts`; `GameState.forSale`, read through `spendLower` / `spendUpper`). The
  sell forms still read what the wallet holds (`mineLower` / `mineUpper`): a new listing replaces the old.
  Recent sales are read from the chain (`src/lib/market/sales.ts`). The Market suggests prices and
  picks listings for each player (`src/lib/market/deals.ts`). A purchase celebrates once it shows: a
  bought word on its card (`sheets/CelebrateSheet`), bought letters over the word they newly finish
  (`sheets/BoughtLettersSheet`). The sell form and
  each listing show the word's **cost to make** (`src/lib/wordCost.ts`: letters at
  `pack ÷ 5 ÷ (26 × odds)`, the expected rolls for each UPPERCASE letter, the claim, and the expected
  attempts at each ascension stage reached, at the live prices), what it would earn a day staked from
  today's pot, and whether the jackpot has already drawn it.
- **Dissolution:** see §5.

---

## 13. Fees & the four-bucket ledger

Every $WORD fee splits into four buckets. **Solvency is by construction:** the pool / jackpot / bounty
buckets can never pay out more than they hold; burn and treasury shares leave immediately.

| Source | Pool | Jackpot | Burn | Treasury |
|---|---|---|---|---|
| Pack mint | 75% | 10% | 10% | 5% |
| Daily mint | 75% | 10% | 10% | 5% |
| Roll | 75% | 10% | 10% | 5% |
| Claim | 75% | 10% | 10% | 5% |
| Prestige (ascension) | 75% | 10% | 10% | 5% |
| Snack | 0% | 0% | **100%** | 0% |
| Royalty (the 10% word-sale fee, SaleFees) | 100% | 0% | 0% | 0% |

**Rewards first** (decisions.md #19): every paid action sends 75% to the Rewards Pool, whose daily
yield is the one reward that needs the whole loop (buy, raise, stake, feed). The jackpot keeps its
**10%** (operator-rake minimization for lottery compliance, #3). The treasury takes 5% and never
sells. The **bounty carve** (15%, on at launch) diverts a slice of the *pool* share into the bounty
bucket. Each week's bounty pays when the week ends, to every staked, not-hungry word matching that
week's theme. Burn comes from snacks (100%) plus 10% of every paid action, about 39% of all spending
in the simulation.

---

## 14. Pricing

- **USD-pegged, auto-repegged every five minutes** (decisions.md #78). Prices are USD targets; an
  automated **`priceKeeper`** hot key re-sets the on-chain $WORD amounts as $WORD moves
  (`/api/cron/repeg`, every five minutes: the contracts' own cooldown, so as close to real time as
  they allow). It moves a price once it is more than 1% off, at most 20% a move (`maxMoveBps`) and
  25% a day, and only on a price two sources agree on: the WORD/WETH pool's own price times
  Chainlink's ETH/USD, read on Base mainnet, checked against GeckoTerminal within 5%. The 25% is
  the contracts' own since decisions.md #118 (`REPEG_DAY_CAP_BPS`: measured from where the price
  stood when its day's window opened, `repegDay(priceId)`; an owner price setter clears the
  window), and the keeper plans inside that window (`bandRefsFrom`). Base mainnet runs with both
  `repegDayCaps: true` and `feeCaps: true`; on older suites (like Base Sepolia's `repegDayCaps: false`),
  the keeper keeps the 25% cap offchain from the price 24 hours before. No multisig; the owner keeps an unclamped override, and the keeper can never cross zero.
  **A purchase names its most** (#118): every paid $WORD call carries the price the player was
  shown (`maxPrice` / `maxFee`, the last argument) and reverts `PriceAboveMax` if the price rose
  since; the game says the cost went up, nothing was charged, and reads the prices again. A suite
  from before the caps (`feeCaps` false) takes the older calls, which pay the price the contract
  holds when they land. The sim runs in USD; `priceWord(usd)` converts at the live peg.
- **$WORD:** ERC-20 on Base, `0x304e649e69979298bd1aee63e175adf07885fb4b`. ~100B supply, micro-cap
  (~$23.5K FDV, ~$21K liquidity as of June 2026), paired with WETH.
- **Price ladder:** daily **free** · pack **$1.00** · roll **$0.25** · claim **from $0.50, by
  rarity** ($0.50 Common … $4.00 Mythic, §5) · snack **$0.02** · ascension **$0.50 × the stage**
  ($0.50 … $2.50).
- **Treasury bootstrap:** seed the **Rewards Pool** only (~$240); **never the jackpot**. The other
  lever is LP depth, not a faucet seed.

---

## 15. Parameter reference (`src/lib/params.ts`)

Every value below is a storage variable behind the owner (a single hardware-wallet EOA — no multisig)
on-chain (the mechanic is fixed; the number can be tuned).

```
prices:   pack $1.00 · dailyMint $0 (free) · roll $0.25 · claim $0.50 (the base: Common) · snack $0.02
claimMultiple: Common 1 · Uncommon 2 · Rare 3 · Legendary 5 · Mythic 8  (TIERS[].claimMultiple, its own ladder; decisions.md #60, #67)
tierWeight:    Common 1 · Uncommon 1.25 · Rare 1.75 · Legendary 2.5 · Mythic 4  (TIERS[].weight; yield and bounty; decisions.md #67)
roll:     baseSuccess 0.40 · pityStep +0.15 · pityCap 0.85
staking:  dailyDistributionRate 0.01 · yieldRequiresUppercase true
care:     peckishAfterDays 1 · hungryAfterDays 3 · peckishYieldFactor 0.5 · freeDailySnack true
jackpot:  eligibilityRequiresNotHungry true
supply:   demandMultiple 3.0  (→ 65,730 total cap; Sepolia’s Letters of 2026-12-02 has 65,685)
prestige: levels 5 · commitFee $0.50 × stage · baseByLevel 0.40/0.35/0.30/0.25/0.20 / +0.10 / cap 0.85 · 1.10× per stage  (sim lever OFF; game ON)
bounty:   periodDays 7 · carveFraction 0.15 · chaseProbability 0.5 · rarityWeight 1.0  (default OFF)
```

Prestige and bounty are default-off **sim levers** with experiments (`npm run loop-exp`). At launch the
bounty is on (`BOUNTY_CARVE_BPS=1500`, decisions.md #11) and ascension is on (`PRESTIGE_MAX_LEVEL=5`,
decisions.md #19).

---

## 16. Smart contracts (`contracts/`)

Foundry, OpenZeppelin, Solidity 0.8.28. See `contracts/README.md` for the architecture diagram, the
trust model, and the deploy + pre-mainnet checklist.

| Contract | Responsibility |
|---|---|
| `FeeRouter` | The four-bucket ledger: split fees, hold pool/jackpot/bounty, cap every payout at balance |
| `Letters` | 52-id ERC-1155: demand-mirrored capped draws, commit/reveal, FID daily + free vouchers (free daily / free-pack airdrop), ETH swap, clamped `priceKeeper` repeg, `upgrade` |
| `Words` | One ERC-721 per word, Merkle dictionary (the owner’s root decides which words are claimable: reserved sets), letter escrow, case-as-state, dissolve, prestige level, the first-day gate (`setGate`, `gatedUntil`, a `claim` form that takes the `claimSigner`’s voucher), and the claim fee by rarity (decisions.md #60): each leaf is (word, tier, salt), OpenZeppelin leaf types `["string","uint8","bytes32"]`, tiers 0 Common … 4 Mythic, the salt an HMAC under the backend's secret so a public proof can't tell which words the root leaves out (decisions.md #108); `claim(word, tier, salt, upperMask, proof, maxFee)` names the tier and the salt and the proof checks both, and `maxFee` is the most the player agreed to pay (decisions.md #118); the fee is `claimFee(tier)` = `claimPrice × tierMultiplierBps[tier] / 10,000` (owner-set, 1× to 20×, `TierMultiplierSet`), and every claim emits `ClaimFeePaid(tokenId, payer, tier, fee)` beside an unchanged `Claimed`. The token id never involves the tier |
| `Rolls` | Commit→signed-reveal upgrades; fail no-op; pity per `(beneficialOwner, letter)` |
| `Staking` | Word custody + hunger clock + snack feed; the eligibility truth read by Jackpot |
| `Prestige` | Ascension of full-UPPERCASE staked words (signed reveal, monotonic, fail no-op) |
| `AnswerChain` | Pre-committed daily-word reverse hash-chain (unsteerable jackpot answer) |
| `Jackpot` | Single keccak(word) lookup → pay the staked, fed holder or roll over |
| `YieldDistributor` / `Bounty` | Per-epoch Merkle distributors funded from the pool / bounty buckets |
| `SaleFees` | Routes the 10% Seaport Market sale fee into the Rewards Pool |
| `Shop` / `Cosmetics` / `ItemFees` | USDC Shop for ERC-1155 card faces & Collector’s case (80% studio / 20% $WORD pool swap) plus per-word $WORD case seal fees |
| `Letterpress` | Weekend 48-hour letter forge turning 5 lowercase letters + $2 in $WORD into a targeted letter (separate Grail reserve) |

**Trust seams (documented):** a backend `signer` decides roll/prestige outcomes (EGGS model)
and authorizes the FID daily; a `keeper` reveals the daily word, posts the yield/bounty Merkle
roots, and pays every share out (its `payout` job; anyone may, since `claim` pays the leaf's account). Both are trusted for *fairness only* — never for solvency (every payout is bucket-capped) and
never to harm an asset (failures are no-ops). The same `signer` is Words’ `claimSigner`: it decides
who gets a first-day voucher for a newly released set (the server counts one word per profile), and
the `owner` decides which words the dictionary root admits and which are gated, for at most 7 days
at a time and never a word somebody holds. A distinct `priceKeeper` hot key may auto-repeg prices
within a clamped band (solvency-irrelevant, can't cross zero). The `owner` is a single hardware-wallet
EOA — **no multisig**.

---

## 17. What the off-chain sim proved

Run `npm run sim` (and `npm test` for the spec assertions + solvency invariants). Key findings:

1. **Solvency is structural** — yield is a fraction of the pool, the jackpot pays only what it holds;
   no bucket goes negative. Asserted every simulated day.
2. **The mint sink is finite** — all letters mint out ~day 69; the dictionary claims out ~day 70. The
   durable economy then runs on **rolls + snacks**.
3. **The Rewards Pool finds an equilibrium**, not an ever-rising balance.
4. **Jackpot escalation is driven by neglect** — held-but-hungry words can't win, so the pot keeps
   rolling over (~57% of days at saturation).
5. **Strongly deflationary** — net $WORD burned over a run.
6. **Casual reach is the open risk** — high-budget archetypes win the claim race; the bounty + a real
   letter market are what give casuals an economic role. Retention itself is unmeasured (churn is
   exogenous) — a live cohort is the honest artifact for it.

---

## 18. Glossary

- **$WORD** — the game's ERC-20 on Base; all accounting is denominated in it.
- **Pity** — a per-`(owner, letter)` streak that raises roll odds after each failure.
- **Case-as-state** — a Word's case is derived from its escrowed letters, never stored.
- **Escrow** — the 5 letters locked inside a Word NFT when claimed.
- **AnswerChain** — the pre-committed daily-word hash-chain that makes the jackpot unsteerable.
- **Carve** — the zero-sum slice of pool inflow diverted to the bounty bucket.
- **superHen / signer** — the trusted backend key that signs fair roll/prestige outcomes (EGGS term).
- **Keeper** — the operator role that reveals the daily word and posts yield/bounty Merkle roots.
- **Dictionary** — the in-app word browser (every claimable word + its tier + ownership).
