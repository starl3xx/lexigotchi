# CLAUDE.md — Lexigotchi

Read `docs/spec/v0.2-changelog.md` first (it overrides `docs/spec/v0.1.md`), then
`docs/decisions.md`.

**Where notes live.** This file holds only what every change needs. Each area's notes are in
`.claude/rules/<area>.md` (the index under Architecture), which Claude Code loads when a session
reads or edits a file that its `paths` names. Read an area's file before changing the area if it
hasn't loaded. **Add a new note to its area's rule file, never here**, unless it applies to every
change; a new area gets a new rule file and a line in the index. `tests/claude-rules.test.ts`
holds the sizes, the `paths` patterns, and the index.

## What this is

Lexigotchi is a word-pet game live on **Base mainnet** (`config/deployments.json`, chain ID 8453): collect living letters, raise them, and spell
words nobody else can own. Any wallet plays on the web, and the same app runs as a Farcaster mini
app. Next.js App Router + TS + Tailwind; `@neynar/react` + `@farcaster/miniapp-sdk` for the mini
app; the sim and economy core are zero-runtime-dependency TS (`tsx`, `vitest`). `contracts/` is
the Foundry suite, live on Base mainnet (and rehearsed on Base Sepolia). `/` is the landing
page (no wallet code); `/play` is the game and the mini app's `homeUrl`, laid out by width only
(`game.md`); `/admin` is the operator console; `/collab/{slug}` is a company's pitch page
(`collab.md`).

## Standing rules

- **The repository is public.** Never commit, log, or paste a reserved set's name or words, a key,
  a seed, where a key is kept, the testers' Telegram invite link, a player's email, or a tester's
  report.
- **No unapproved partner, name, logo, or color in the repository,** except the labeled pitch
  illustrations in `components/landing/collabPitches.ts` (decisions.md #69) and the Founding
  Partners both sides approved for `/` (`LandingPage.tsx`, `public/partners/`; #93), whose sets
  stay private in Postgres until reveal.
- **The owner's word first** for: the whole-suite redeploy (its plan and its date), every post on X
  (through Typefully) but the two that post by themselves (the daily reveal and a Mythic word,
  decisions.md #127), a Shop listing, a new sound, and the collab page's `TERMS`. starl3xx runs
  production migrations.
- **Never** make a new VAPID pair (it orphans every subscribed browser), print the answer chain's
  seed, or send a real mailbox broadcast to test (it reaches every active player at once).
- **Never write an artist's name** for the cards' style: say "neo-Victorian engraving
  illustration" or "vintage ornamental illustration".
- **A tile never changes size in an animation, and every card a person looks at passes `watch`**
  (decisions.md #79; `tests/watching-cards.test.ts`).
- **Unknown is not "no".** A missing or failed read is never shown or used as zero, none, or "no".
- **Anything a player reads, sorts, filters, or is paid by uses the game's tier** (`tierWith`,
  `useTierOf()`), never `wordTier` alone (`rarity.md`).
- **Every onchain write carries the builder code** (ERC-8021, `src/lib/onchain/builderCode.ts`,
  through `sendCallsAttributed`). Without it the transaction still sends, but Base credits nobody
  (`tests/builder-code.test.ts`).
- **A change updates every surface that describes it, in the same PR** (starl3xx, 2026-11-24).
  Search for the claim's words, not for files, across: the game (`/play` in Daylight and Night
  Table, phone and desktop, its sheets, the intro, `CheatSheet`, `ConnectPanel`, `MoreScreen`,
  locked and empty states), `/` and
  the other pages outside the game, shares and pictures (`/s/`, `/w/`, `/l/`, `/e/`, `_og/`, saved
  images and video), `/admin`, notifications and the bot (email, Farcaster, browser push,
  Telegram, the mailbox), `docs-site/`, and the records (`docs/decisions.md`, this file,
  `.claude/rules/`, `schema.ts`, `docs/web3-runtime-plan.md`). Copy about a switchable feature
  reads its switch (`xEnabled()` / `emailEnabled()`; `usePublicProfile()` in the app), and
  `docs-site/` changes with the switch. Say in the PR which surfaces you checked, and rerun
  `npm run docs:shots -- <names>` when a pictured screen changes.

## The next redeploy has one list

Everything that waits for the next whole-suite redeploy is in `docs/next-redeploy.md`, and nowhere
else (the owner, 2026-11-28). A PR that adds such a thing adds its line there in the same PR: a
contract change and the new fingerprint, a registry flag, copy that changes on the day, a held PR,
a step agreed with the owner in chat, and anything the reset leaves behind.
`tests/next-redeploy.test.ts` checks what a test can see; the rest rests on this rule. After a
redeploy, its registry PR writes the history into `docs/web3-runtime-plan.md` and empties the list.
**The mainnet day itself** is the run sheet in `docs/mainnet-run-sheet/`: the order, who signs, and
the commands, each step citing this list. Its README says how to find the owner's page, read the
owner's ticks, and update it.

## Commands

- `npm run dev` (the app), `npm run build`, `npm run typecheck`, and `npm test` (the vitest suite:
  economy and solvency invariants, the game, the routes).
  `.github/workflows/tests.yml` runs `typecheck` and `npm test` on every pull request and on `main`;
  a red Tests check blocks a merge, as Bugbot's findings do. `npm ci` needs the lock file in step
  with `package.json`: after changing dependencies, run `npm install` and commit both.
- `npm run sim -- --days 365 --population 1500 --seed 7`: the economy and solvency report. Trust its
  relative dynamics, not its absolute numbers (`economy.md`).
- `npm run derive` → `docs/economy.md`; `npm run derive:contracts` → `contracts/config/economy.json`.
- `npm run contracts:setup` (vendors the gitignored deps), then `npm run contracts:build` /
  `npm run contracts:test`.
- `npm run keeper -- [--resolve] [--fees] [--yield] [--bounty] [--payout] [--achievements] [--notify] [--dry]`:
  the daily operator pass by hand; `/api/cron/keeper` runs it at 00:05 UTC. `repeg`, the price
  keeper, is NOT one of its jobs: it has its own cron and key. Test `payout` only on an Anvil fork
  with a throwaway database, and back up `reward_leaves`, which can't be rebuilt (`keeper.md`).
- `npm run answerchain:generate`: the jackpot's answer schedule. Its output is SECRET and can't be
  replaced (gitignored `*.secret.json`): back it up offline, and never print the seed (`keeper.md`).
  **The pool is versioned** (`v1` 4,584 words, `v2` 4,379 words for Sepolia's chain of 2026-12-02,
  `v3` 4,382 words for new chains, mainnet first; `answerPool` in `config/deployments*.json`,
  decisions.md #107 and #136).
- `npm run db:generate` → `npm run db:migrate` (needs `DATABASE_URL*` in `.env.local`; pull main
  first). **A new migration must be dated after the last one**, or `migrate` skips it and still
  says "applied" (`tests/migrations.test.ts`; `backend.md`).
- **Vercel**, through `npx vercel` (`.vercel/project.json` links the repo). A setting takes effect
  only in the NEXT build: a merge to main or the dashboard's Redeploy (`npx vercel rollback
  <deployment>` goes back to one built without it). `npx vercel env ls production` lists setting
  names. Add a value on standard input and to Production only (a Preview build also runs with
  `NODE_ENV=production`): `printf %s "$v" | npx vercel env add NAME production`, never `--value`.
  Check a switch at `/api/profile/config` and similar. To see what a cron run did, read its log and
  never call the route: `npx vercel logs -e production --since <ISO time> --until <ISO time> --json`
  (the keeper at 00:05 UTC, the daily reminder at 13:00 UTC; each line's text is `data.message`).

## Architecture

The area notes, each loaded when a session reads or edits a file it names:

- `game.md`: the shell and screens (layout by width, the host, wallets, Today, Mint, the jackpot,
  the top bar, the mailbox, the $WORD and LHAW pages), care is sleep, and the wake.
- `letters.md`: the letter rig (four `<svg>` layers; a loop goes on a layer), gilding, the gaze.
- `design.md`: the design language, the visual system, and interaction and motion.
- `cards.md`: matte cards, the crosshatch stock, card backs, and the share video.
- `faces.md`: front, face, and back; the card faces and who has which; curved ground; the case.
- `drawing-faces.md`: the guide for drawing a NEW card face. Read it before you brief or draw one.
- `rarity.md`: a word's two tiers, the rarity finishes, and the tier marks.
- `dictionary.md`: the Dictionary, the word view, the wishlist, and the rules shared with the Market.
- `claims.md`: the claim fee by rarity, and claims that mix cases.
- `market.md`: letters and words for sale, recent sales, prices and picks.
- `shop.md`: the Shop, test USDC, the wardrobe, limited editions, and `buyOffer`.
- `mail.md`: packs by mail, the daily letter's own flow, and sound.
- `ascension.md`: the word ladder's numbers, the ascend sheet, and the attempt the server finishes.
- `onchain.md`: the chain (`network.ts`), which game runs, the action gate, settling, the faucet,
  and the reveals the server sends.
- `profile.md`: the profile, sessions, linked accounts and wallets, caretakers, free letters, and
  the daily letter's keys.
- `sets.md`: reserved word sets (PRIVATE: log `codeOf(err)`), the first-day gate, set reminders.
- `collab.md`: the collab pitch pages, collab sets, and a collab word's look.
- `nft.md`: collection metadata, a token's live card (a sandboxed frame), and the fonts' rule.
- `shares.md`: word and earnings shares, the X account, link pictures and titles, `htmlLimitedBots`.
- `brand.md`: the lockup and the logos (made by `npm run brand:art`, never by hand).
- `notify.md`: Farcaster, browser push, email, the choices per kind, and receipts.
- `telegram.md`: the bot, `/bug` reports (PRIVATE), reminders, news posts, tester notes and polls.
- `keeper.md`: the keeper's jobs, `repeg`, `payout`, and the answer chain.
- `backend.md`: the database and migrations, the campaign routes, rate limits, sticky draws, and
  the shared world.
- `admin.md`: the operator console (the device's clock, Execute in wallet, the gated tabs).
- `economy.md`: the dictionary, derived numbers, params and the live price, dollar figures, the
  sim, and seeding a pot.
- `player-docs.md`: the player docs (`docs-site/`): numbers in step, pictures, and screenshots.
- `legal.md`: the Terms of Service and the Privacy Policy (Starl3xx Labs LLC's). A change to what is
  stored about a player, who receives it, a price, or an owner power changes them in the same PR.

**Core files:** `data/guess_words_clean.ts` (the vendored dictionary: never edit it; re-vendor and
rerun the tests), `src/lib/dictionary.ts` (the canonical **4,382** words), `src/lib/params.ts`
(the **only** place to tune economics; the live $WORD price feeds a call-time peg cell, and the sim
stays on the constant), `src/lib/rng.ts` (seeded, for determinism), `src/lib/sim/` (the 4-bucket
solvency ledger and the agents), `contracts/` (`contracts/README.md` for the trust seams,
`GAME_DOCUMENTATION.md` for every mechanic), and `docs-site/` (the player docs; `docs/` is internal).

- `src/lib/economy.ts` → letter slots/odds/caps + rarity tiers. **Derived, never hardcoded.**
  Formulas: caps = `floor(slots × DEMAND_MULTIPLE)` (3.0 since decisions.md #21 → 65,730 for 4,382
  words; Sepolia's Letters of 2026-12-02 was deployed with 65,685, from 4,379); tiers rank by score with an alphabetical
  tiebreak: Common the least rare `floor(N × 0.5)`, Uncommon to `floor(N × 0.8)`, **the 50 rarest
  Mythic and the next 200 Legendary** (`MYTHIC_COUNT`, `LEGENDARY_COUNT`, decisions.md #105), Rare
  between. **`wordTier` is the one function every consumer asks** (tree and proofs, claim fee,
  keeper weights, cards, docs, admin; `tierWith` adds the collab layer). **Mainnet freezes its
  tiers at its deploy** (#106: `npm run tiers:freeze -- --network base`, then derive:contracts):
  `src/lib/tierTables/` holds the frozen table (its words in a server-only file), and from then on
  a frozen word never changes tier and a new word takes its tier from the table's thresholds. Base
  mainnet's is frozen (`base.v1`, 4,382 words, 2026-12-21); Base Sepolia derives its tiers. Tested
  against the spec.
- **Nothing hardcodes a chain id or explorer:** `src/lib/onchain/network.ts` picks the chain from
  `NEXT_PUBLIC_CHAIN_ID` (Base mainnet when unset) and throws on an unknown one. The game is the
  chain store wherever the network's registry has the whole suite, else the practice store
  (`gameMode.ts`; `onchain.md`). `docs/web3-runtime-plan.md` is the launch runbook.
- **Dollar figures** beside a $WORD amount in the game use `lib/usdFigure` and `UsdNote` (decisions.md #80, #120): a live
  price only, shown quietly (`≈$X`) at decision points/pots/Market (omitted from dense Dictionary grids), with the canonical
  `"Dollar figures (≈) are at current $WORD price."` explanation centralized in `CheatSheet` ("Prices & odds" tab) and
  `BalanceSheet` (`<UsdLine withNote>`). Contextual `CheatLink` (`?`) jump pills into the Cheat sheet are placed sparingly
  (~4–5 high-value spots as guidance, not a hard cap).

## v0.2 mechanics (the ones easy to get wrong)

- Mints are **100% lowercase**; UPPERCASE comes **only** from rolls. Packs of 5 for everyone. One
  free daily letter a player, gated on a Farcaster FID, an X account, or a Coinbase-verified
  wallet; its keys are **bigint, never a JS number** (`profile.md`). ETH is swapped, so all
  accounting is in $WORD.
- Rolls: **40% base, +15pp pity, cap 85%** (decisions.md #19), reset on success; pity per
  `(owner, letterId)`. A failure never burns or downgrades the letter.
- **Rewards first** (#19): every paid action (pack, daily, roll, claim, ascension) splits **75% pool
  / 10% jackpot / 10% burn / 5% treasury**, from `params.ts` (the console's table and
  `Deploy.s.sol` match it). Snacks burn 100%. The word-sale fee (10%, `SaleFees.flush()`) goes 100%
  to the Rewards Pool (#18); the 2.5% ERC-2981 royalty is a signal only.
- **Ascension is the word ladder, ON at launch**: Gilded 1–4, then **Holographic**. Stage names
  and the fee multiple come from `src/lib/ascension.ts`, never typed by hand (`ascension.md`).
- Staking: **only UPPERCASE words earn**; **any** staked awake word is in the jackpot. Sleepy (the
  code's peckish, 1–2 days) halves earnings; asleep (hungry, 3+ days) earns nothing and is out of
  the jackpot.
- One word = one NFT, `tokenId = keccak256(word)`; its case is **derived** from escrow, never stored.
- **The claim fee follows the word's rarity** (decisions.md #60): the base × the tier's multiple
  (1×, 2×, 3×, 5×, 8×), which is NOT the earning weights (#67). Price a word with
  `g.claimFee(word)`, never `price("claim")`; a claim names its tier and may mix cases
  (`claims.md`). **A Words from before it** (Base Sepolia's until 2026-12-02): where the registry's
  `"claimTiers"` (`wordsHaveClaimTiers`) is false, the tree is word-only, the call is
  `LEGACY_CLAIM_ABI`'s three-argument claim byte for byte, `GameParams.claimTierBps` is null, and
  every fee is the base. Sepolia has had the ladder, with salted leaves (decisions.md #108), since its
  reset of 2026-12-02.

## Copy and messaging

**`docs/messaging.md` is the source of truth for every word a player reads** (decisions.md #24).
Read it before writing any copy: the app, the landing page, the docs, reminders, share text, and
bot posts. The hard rules:

- **Never name Tamagotchi or Pokémon** in player-facing copy, nor near-quote them.
- **Say / instead of:** letters, words (not NFTs, tokens, assets); yours, one owner, onchain (not
  Web3, decentralized); raise, roll (not gamble, bet, upgrade); spell, claim a word (not mint a
  word); wake, awake, sleepy, asleep (not feed, fed, snack, peckish, hungry, maintain, upkeep); the
  daily word, the jackpot, in the running (not lottery, draw as a noun, ticket); earns $WORD every
  day (not yield, APR, returns, passive income); Dictionary (not Lexidex); the Market (not
  marketplace, exchange); a card's front, its face, and its back (never scene).
- **Care is sleep** (#63): a staked word is awake, then sleepy, then asleep, and the player wakes
  it. Nothing is given, so there is no snack. Never use "wake" as a noun, and never write "keep
  them awake" (say "wake them every day"). The code and the contracts keep `feed`, `snack`,
  `hunger()`, and the states `"fed"` / `"peckish"` / `"hungry"` (`game.md`).
- **Never write:** price, pump, moon, invest, investment, "number go up", or a dollar figure for
  $WORD or the jackpot. USD prices of game actions ("a pack is $1") are fine, and so are a word's
  sale price on the Market and the $WORD page's own data. A dollar figure for $WORD appears only
  where the owner allowed it: Today's pot tiles (#46), the earnings share picture (#38), the top
  bar's balance from lg (#77: "85.4M $WORD (~$15 USD)"), and "≈$X" beside an amount in the game
  (#80). Test $WORD gets only #80's figures. Never in a post's own words, reminders, the landing
  page, the docs, or bot posts.
- **The jackpot always carries "staked and awake".** Lead with a pet, a word, or a rare letter,
  never with earning. A letter is written in its case ("your q is asleep").
- **Numbers are derived, never typed** (`src/lib/howItWorks.ts`: `WORDS`, `TOP_TIER`, `LADDER`, …).
- **House style:** no em dashes (a missing value shows an en dash "–"), curly apostrophes and
  quotes, and "onchain" as one word. `tests/copy-rules.test.ts` enforces all of this in
  player-facing code and the player docs; an exception goes in `VOCAB_ALLOW` with its reason.

## Conventions

- **Before adding code, ask whether it needs to exist**: the codebase, the stdlib, the platform, or
  a dependency we ship may already do it. Prefer deleting over adding, and boring over clever; Jake
  gates builds on evidence (see decisions.md on the swap primitive). **This never licenses
  cutting** guards, validation, and the tests that prove them (the empty-audience check in
  `src/lib/notify/send.ts` stands between us and messaging every player), or the comments that
  carry the *why* (in `contracts/` the NatSpec is an audit deliverable).
- Match the surrounding style. Keep derivations pure and tested, and run `npm test` after touching
  `economy.ts`.
- **The design language** (decisions.md #66; `design.md` loads with every component). Ask "is it on
  the letter?" A letter is flat and colourful and never changes size. A card, and anything around a
  letter, is engraved ink on paper and moves in moments. The interface is quiet paper and ink. Teal
  = grow and care, gold = chance, candy = spend, ink = "you are here". Söhne for words and
  controls, the card's serif for figures and facts, and status is never bold.
- **Load-bearing settings:** `htmlLimitedBots: /.*/` in `next.config.mjs` keeps preview tags in the
  head (decisions.md #71; `shares.md`). `package.json`'s `overrides: { cuer: "0.0.4" }` keeps
  WalletConnect from crashing: RainbowKit 2.2.11 pins cuer 0.0.3, whose `border: 0` makes `qr` ≥
  0.6 throw `RangeError: invalid border=0`. Drop it only once RainbowKit ships cuer ≥ 0.0.4.
- **A PR that changes something testers would notice** adds `## Tester note (KIND)` right after
  Summary: one or two plain sentences in player language, and nothing else in that section (all of
  it is posted to the testers' Telegram group). KIND is `new`, `fix`, `qol`, `change`, or
  `heads-up`: always name one. A `## Tester poll` (a question, then 2 to 12 answers as a list) goes
  out as a poll under the note. The details: `telegram.md`.

This codebase is yours: what it's for and how it's built are your call, and you'll keep building on it.
