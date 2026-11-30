# CLAUDE.md — Lexigotchi

Working notes for future sessions. Read `docs/spec/v0.2-changelog.md` first (it overrides
`docs/spec/v0.1.md` on any conflict), then `docs/decisions.md`.

**Where notes live.** This file holds what applies everywhere: the standing rules, the commands,
the mechanics, the copy rules, and an index of areas. Each area's notes are in
`.claude/rules/<area>.md`, and Claude Code loads one when a session reads or edits a file that its
`paths` names. Before you change an area, read its rule file if it hasn't loaded. **Add a new note
to its area's rule file, never here**, unless it applies to every change; a new area gets a new
rule file and a line in the index under Architecture. `tests/claude-rules.test.ts` keeps this file
under 48,000 characters and each rule file under 38,000 (Claude Code reads only the start of a
longer one), and checks that every `paths` pattern matches a real file.

## What this is

Phase 0 prototype of Lexigotchi — a standalone onchain $WORD collection game on Base: any wallet
plays on the web, and the same app runs as a Farcaster mini app. This repo de-risks fun +
solvency, ships the playable game, and now carries the full **Foundry contract suite** (code-complete + tested, not yet deployed/audited — `contracts/`).
Stack: Next.js App Router + TS + Tailwind + recharts; `@neynar/react` + `@farcaster/miniapp-sdk`
for the mini app; sim/economy core is **zero-runtime-dependency TS** (runs via `tsx`/`vitest`).
`/` is the landing page (`src/components/landing/LandingPage.tsx`, a server page with no wallet code); the game is **`/play`**, which is also the mini app's `homeUrl`. `/play` is responsive by width only (`GameApp.tsx`): the portrait app below `md` (phones, and every mini-app host, which renders ~424px wide), and a desktop page from `md` (a side rail with every destination, the page title in the header, screens in `lg` two-column grids, sheets as centered dialogs). Never branch the layout on `useViewer().environment`: it reads "loading" first. The four how-it-works steps live in `src/lib/howItWorks.ts`, shared by the landing page and the in-game onboarding. Their pictures are letters acting the step out, with no icon between letters and no letter shown at its snack (decisions.md #50, part 5; `tests/step-pictures.test.ts`); "Keep them fed" still has its trophy until the owner picks a picture.

`/collab/{slug}` is a company's own collab pitch page (decisions.md #69), drawn in that
company's real colors as a labeled illustration. **`components/landing/collabPitches.ts` is
the ONE file that may name a real company.** Its limits (noindex, nothing links to it, no other
company shown, the owner's `TERMS` changed only on his word) are in `.claude/rules/collab.md`.

## Standing rules

These hold everywhere, whatever file is open. The rule files hold the detail.

- **The repository is public.** Never commit, log, or paste a reserved set's name or words, a key, a
  seed, where a key is kept, the testers' Telegram invite link, a player's email, or a tester's
  report.
- **No real partner, name, logo, or color in the repository,** except the collab pitch entries in
  `components/landing/collabPitches.ts` (the owner's one exception, decisions.md #69).
- **The owner's word first** for: the whole-suite redeploy (its plan and its date), every post on X
  (through Typefully), a Shop listing, a new sound, and a change to the collab page's `TERMS`. Jake
  runs production migrations.
- **Never** make a new VAPID pair (it orphans every subscribed browser), print the answer chain's
  seed, or send a real mailbox broadcast to test (it reaches every active player at once).
- **Never write an artist's name** for the cards' style: say "neo-Victorian engraving illustration"
  or "vintage ornamental illustration".
- **A tile never changes size in an animation, and a card's letters watch the mouse:** every card a
  person looks at passes `watch` (decisions.md #79; `tests/watching-cards.test.ts`).
- **Unknown is not "no".** A read that is missing or failed is never shown or used as zero, none, or
  "no".
- **Anything a player reads, sorts, filters, or is paid by uses the game's tier** (`tierWith`,
  `useTierOf()`), never `wordTier` alone (`.claude/rules/rarity.md`).

## The next redeploy has one list

**Everything that waits for the next whole-suite redeploy is in `docs/next-redeploy.md`**, and
nowhere else (the owner, 2026-11-28: "make sure that's in a single location for us and that any
future changes make their way to wherever that info is stored"). A PR that adds such a thing adds
its line there IN THE SAME PR: a contract change (and the new fingerprint), a registry flag,
copy or a note that changes on the day, a held PR, a step or decision agreed with the owner in
chat, and anything the reset leaves behind in the database or outside settings.
`tests/next-redeploy.test.ts` fails on the parts a test can see (the contracts' fingerprint, a
registry flag still `false`, a file that names the redeploy, `docs-site/contracts.mdx`'s addresses)
and prints the fix; the rest rests on this rule. Never put a set's name or words, or where a key is
kept, in that file: the repository is public. After a redeploy, its registry PR writes the history
into `docs/web3-runtime-plan.md` and empties the list for the next one.

## Commands

- `npm run dev` — the app; `/` is the landing page, `/play` is the game (and the mini app).
- `npm run sim -- --days 365 --population 1500 --seed 7` — economy/solvency report
- `npm run derive` — regenerate `docs/economy.md`; `npm run derive:contracts` — `contracts/config/economy.json`
- `npm test` — the vitest suite: economy + solvency invariants, the game, the routes. It runs on
  Node 24 and 26 alike: `vitest.config.ts` turns off Node's own `localStorage` in the test workers
  (`--no-experimental-webstorage`), which on Node 25 and later hid jsdom's and failed 50 tests.
- `npm run build` / `npm run typecheck`
- `npm run contracts:setup` (vendor deps) → `npm run contracts:build` / `npm run contracts:test` (forge)
- `npm run keeper -- [--resolve] [--fees] [--yield] [--bounty] [--payout] [--achievements] [--notify] [--dry]`:
  the daily operator pass by hand. `/api/cron/keeper` runs the same jobs at 00:05 UTC
  (`src/lib/keeper/jobs.ts`, `KEEPER_JOBS`), strictly one at a time on one key. **`repeg`, the
  price keeper, is NOT one of its jobs:** it runs every five minutes on its own cron with its own
  key (`PRICE_KEEPER_PRIVATE_KEY`), because two runners would race one nonce. The claim proofs it
  stores (`reward_leaves`) are never deleted and can't be rebuilt: back them up. Test `payout`
  only on an Anvil fork with a throwaway database, never on the real chain. The full notes (the
  jobs, the production settings, the price rules, payout): `.claude/rules/keeper.md`.
- `npm run answerchain:generate`: the jackpot's pre-committed answer schedule. Its output is
  SECRET and can't be replaced (gitignored `*.secret.json`): back it up offline, and never print
  the seed. A drawn word is never drawn again. **The pool is versioned (`v1` 4,584 words, `v2`
  4,379 words for new chains; `answerPool` in `config/deployments*.json`, decisions.md #94).** The
  full notes (mainnet's `--new-seed`, the whole pool, the Sepolia chain, what the keeper checks):
  `.claude/rules/keeper.md`.
- `npm run db:generate` (schema → `drizzle/` migration) → `npm run db:migrate` (apply to Neon). Needs `DATABASE_URL*` in `.env.local`.
  Pull main first: a stale checkout stops at its own last migration. Jake runs production migrations.
  **A new migration must be dated after the last one** (its `when` in `drizzle/meta/_journal.json`):
  `migrate` skips an older-dated one and still says "applied successfully". Main's dates run ahead of
  the clock, so when `generate` stamps an earlier time, set `when` by hand just past the last entry.
  `tests/migrations.test.ts` fails on it. After a merge that renumbers one, check the table exists.
- **Redeploying production after a Vercel setting changes:** the dashboard's Redeploy works (the
  owner fixed it on 2026-11-28), and so does merging a PR to main (every merge builds; `vercel.json`
  skips nothing). A setting takes effect only in the NEXT build, so turning a switch off needs a
  build too (or a rollback to a deployment built without it: `npx vercel rollback <deployment>`). **This Mac reaches Vercel
  through `npx vercel`** (no installed binary; a stored login as starl3xx, and `.vercel/project.json`
  links the repo): `npx vercel env ls production` lists setting NAMES, and a value is added on
  standard input, never `--value` (`printf %s "$v" | npx vercel env add NAME production`).
  Production only: a Preview build also runs with `NODE_ENV=production`, so a flag set there would
  send from a preview. Check the result at `/api/profile/config` and similar switch endpoints.
  **To see what a cron run did, read its log, never call the cron route:**
  `npx vercel logs -e production --since <ISO time> --until <ISO time> --json` (the keeper logs at
  00:05 UTC, the daily reminder at 13:00 UTC; each line's `data.message` is the text).
- The operator console is at **`/admin`** (no separate command; part of the app).

## Architecture

Each area's notes are in its rule file in `.claude/rules/`, loaded when a session reads or edits
a file the rule names. Read the file before changing its area if it hasn't loaded.

- `keeper.md`: the keeper's jobs and schedule, `repeg` (the price keeper: its limits and its checked
  price), `payout`, the answer chain (the seed, the whole pool, `wasRevealed`), and what is set in
  production.
- `collab.md`: the collab pitch page and its limits; collab sets (a partner's name and link, two
  colors, a stamp, five words); a collab word's look. Nothing of a collab reaches a browser before
  its reveal. Never draw in its two colors as given (`collabFinish`, `collabCardLook`,
  `collabBack`). The partner's mark is only ever scaled. A collab card's ink is its set's FIRST
  color, and its Stock (light) is the collab stock card (`cardArt/collabStock`, LOCKED).
- `nft.md`: the NFTs' collection metadata, a token's live card (`/w/{id}`, `/l/{id}`: a sandboxed
  frame, so no storage, cookies, or game state), the fonts' cross-site rule (`null` for `/fonts/`,
  never `*`), the collection art and its look numbers, and token metadata (`/api/word/{tokenId}`).
- `rarity.md`: a word's two tiers (`wordTier` is derived; `tierWith` / `useTierOf()` is the game's;
  a paying caller reads the sets with `{ strict: true }`), the rarity finishes (motion in moments,
  never loops; WebKit's layers), and the tier marks.
- `sets.md`: reserved word sets. The lists are PRIVATE and live only in the database: log
  `codeOf(err)`, never a sets query's error whole. `publicSets` is the one public view. The order is
  draft, reserve root, reveal, release. Also the first-day gate (built, not deployed), vouchers,
  the game's sets screens, and set reminders.
- `backend.md`: the database (Drizzle + Neon), the campaign routes and Quick Auth, rate limits
  (fail open), sticky letter draws, the reconcile cron, wallet sightings, and the shared world
  (`/api/world`).
- `notify.md`: Farcaster notifications (three guards; an empty audience is never a broadcast; the
  service's `uuid` must be a real UUID), `notifyPlayers`, the choices per kind (`loadPrefs()` first,
  and a failed read sends nothing), sale receipts, browser push, email and its look, and the weekly
  email.
- `profile.md`: the profile sheet and its parts, profile sessions (a header token, never a cookie),
  Link X, linked wallets and Move, caretakers, the game wallet, free things once per profile, the
  free-letter policy and ledger, and the free snack. "You" is the player: read `usePlayerWallets()`.
- `market.md`: letters for sale (partial Seaport orders: every amount is per letter × qty), words for
  sale (sign `walletTypedDataJson(order)`, never `JSON.stringify`), recent sales read from the
  chain, prices and picks, the purchase celebration (`arrive`), and the fork checks to rerun.
- `shop.md`: the Shop contract and its switch (`shopOn`), test USDC, the wardrobe, picks per profile,
  the Shop screen and its categories, limited editions, an item's view, and `buyOffer` (the one rule
  for whether a thing sells). Listing an item takes three steps and the owner's word.
- `letters.md`: the letter rig: four `<svg>` layers, and a loop goes on a layer, never on a shape
  inside one; gilding; joined hands; the letters' gaze (`GAZE_MIN_TILE_PX`).
- `game.md`: the game's shell (read `useMiniApp()` from `./MiniAppHost`, never from
  `@neynar/react`), a wallet on the wrong network, the $WORD page and its swap, the LHAW page, the
  status marks and the Today stage, Today's dashboard, the Mint odds (`letterWeights` is the one
  weight), the jackpot's face-down card and page, the top bar, the mailbox, and the wake.
- `dictionary.md`: the Dictionary (each line is a promise: `lib/wordNeed.ts`), the word view
  (`LookupSheet` claims nothing), and how the Market and the Dictionary share one rule, one
  wording, one word view, and `statusOf`.
- `shares.md`: word shares (`/s/<word>`: dictionary words only; raise `CARD_LOOK` when a card's look
  changes), the earnings share (every amount from the signed token), the X account (every X share
  tags @lexigotchi and carries a card), the site's link picture (raise `SITE_CARD_LOOK`), link
  titles, the docs' link picture, and `/favicon.ico`.
- `faces.md`: a card's words (front, face, back; "scene" only in code), the card faces (the list,
  unlocks, dark faces, the Shop's faces: a face is the buyer's profile's, never the word's; the
  faces nobody can get yet), curved ground (a hollow lifts letters; a crest and a perch cut the
  shadow), the corner (`CARD_CORNER`) and `.card-stand`, the plastic case, a face change, sleepy
  and asleep cards, and saved picks.
- `drawing-faces.md`: the guide for drawing a NEW card face: the card's measures, the owner's
  rules for the picture in his own words, what the server's renderer cannot draw, and the checks
  that prove a face. Read it before you brief or draw one.
- `cards.md`: the matte rule (a card is paper and ink; light is drawn in lines; the same in the
  game, the video, and every picture), the stock's crosshatch, word cards and their backs, and the
  share video. A card's look is done only when the game, both pictures, and a real video show it.
- `telegram.md`: the bot: the welcome, commands, `/bug` reports (PRIVATE: never sent to GitHub by
  themselves), Telegram links and reminders, the console's broadcasts, the daily recap, the
  Mythic alert, and the $WORD posts (moves and big buys; their settings in the console). The bot acts only on a join and a command, and keeps only a report's words.
- `brand.md`: the lockup (A's tile, then EXIGOTCHI as outlines; alive in moments; the eyes never
  invert; never set LEXIGOTCHI in type again), every place it is drawn (`docs/brand/README.md`), and
  the logos A and B (made by `npm run brand:art`; never edit those files by hand).
- `admin.md`: the operator console: every time on the device's clock, Execute in wallet (one send
  at a time, and a lock after a send that may still land), the live tabs, Players and System (gated
  on the server), and never a server module's value in a tab.
- `onchain.md`: the Base builder code (every write goes through `sendCallsAttributed`), the action
  gate (`track()`), settling after a send, the testnet faucet, and the rolls and packs the server
  finishes (only an answer with no `relayed` field reaches the wallet).
- `mail.md`: packs by mail: the envelope, each mark a true step, the daily letter's own flow
  (`dailyPlan`), sound (off by default), unopened mail, and `mailGuard`.
- `ascension.md`: the ascend sheet, and the attempt the server finishes.
- `design.md`: the design language, the game's visual system, and interaction and motion.

**Kept here, because nearly every change leans on them:**

- `data/guess_words_clean.ts` — vendored dictionary (source of truth). Do not edit; if it
  updates upstream, re-vendor and re-run tests.
- `src/lib/dictionary.ts` → canonical **4,379** deduped words (Let's Have A Word's list, re-vendored
  2026-11-28 after its round-41 cleanup: 509 out, 304 in, decisions.md #75). A re-vendor moves the
  derived economy (`npm test` pins every number, and the tiers: list every word whose tier moves in
  the PR), the Merkle root (`npm run derive:contracts`), and, after a deploy, needs the owner's
  `Words.setDictionaryRoot`. It does not move an existing jackpot chain, which shuffles its own
  frozen pool (`src/lib/answerPool.ts`), but a pool that has lost words is replaced for NEW chains
  by a new version (V2 after the cleanup, #78). **A re-vendor PR merges only in a redeploy's window**
  (after that day's 00:05 UTC keeper run, before the deploy) while a deployed Words holds the old
  root: before then it refuses claims (`dictionary_mismatch`) and moves the old suite's weights.
- `src/lib/economy.ts` → letter slots/odds/caps + rarity tiers. **Derived, never hardcoded.**
  Formulas: caps = `floor(slots × DEMAND_MULTIPLE)` (3.0 since decisions.md #21 → 65,685; Sepolia's
  deployed Letters keeps 2.5× → 57,294 until a redeploy); tiers rank by score with an alphabetical
  tiebreak: Common the least rare `floor(N × 0.5)`, Uncommon to `floor(N × 0.8)`, **the 50 rarest
  Mythic and the next 200 Legendary** (`MYTHIC_COUNT`, `LEGENDARY_COUNT`, decisions.md #92), Rare
  between. **`wordTier` is the one function every consumer asks** (tree and proofs, claim fee,
  keeper weights, cards, docs, admin; `tierWith` adds the collab layer). **Mainnet freezes its
  tiers at its deploy** (#93: `npm run tiers:freeze -- --network base`, then derive:contracts):
  `src/lib/tierTables/` holds the frozen table, and from then on a frozen word never changes tier
  and a new word takes its tier from the table's thresholds. None is frozen yet. Tested against the spec.
- `src/lib/params.ts` → the **only** place to tune economics (prices/splits/odds/pity/hunger).
  Prices are placeholders; mechanics are v0.2-decided. `WORD_USD_PRICE` is now the **fallback**
  peg only — the live price comes from `src/lib/oracle/wordPrice.ts` (GeckoTerminal token
  endpoint, 60s cache) via `/api/oracle/word`, pushed into params' **call-time peg cell**
  (`currentWordUsd`/`setLiveWordUsd`, mounted via `useWordPrice` in GameApp + AdminConsole).
  USD↔$WORD conversions read the cell at call time; the **sim stays on the constant** for
  determinism. Never let the cell feed the sim.
  **Dollar figures** (decisions.md #80; starl3xx, 2026-11-29): "≈$1.00" beside a $WORD amount, in
  the test game too, ALWAYS read "at current $WORD price" on the same screen (`lib/usdFigure`:
  `approxUsd`, `USD_NOTE`; the game's `usdApprox`, `wordAndUsd`, and `UsdNote` / `UsdLine` /
  `UsdFig` in `components/game/UsdNote.tsx`). No figure without the oracle's LIVE price
  (`liveWordPrice`: the cell starts at June's constant) or with one over ten minutes old. The words
  are drawn, never a title (phones show none): a figure says them itself (`UsdLine`) or its view
  shows `UsdNote` once. The UNIT is a separate question (`isTestWord`, `wordUnit`: "test $WORD"
  in the test game); `showsUsd` answered both and is gone. A new screen that shows a $WORD amount
  uses these, and the real-token screens (the $WORD page, the swap, Buy real $WORD) and everything
  outside the game (share pictures, posts, Telegram, email) keep docs/messaging.md's rule.
- `src/lib/rng.ts` → seeded mulberry32 (determinism).
- `src/lib/sim/` → `ledger.ts` (4-bucket solvency core), `simulate.ts` (agents + day loop),
  `types.ts`. `runSim(config)` returns daily metrics + ROI + findings.
- `docs-site/` → **the player docs** (Mintlify project `lexigotchi`, synced from this folder), served
  at **lexigotchi.fun/docs** by the Mintlify rewrites in `vercel.json` (proxy target
  `lexigotchi.mintlify.site`; `/_mintlify/*`, `/api/request`, and `/mintlify-assets/*` must stay at the
  root). They replace the old in-game FAQ and `FAQ.md`. Keep every number in step with `params.ts`
  and `economy.ts` (prices, odds, hunger days, splits, tier counts); the copy-rules test covers
  the pages, including the rule that a dollar sign in body text is written `\$` (Mintlify reads
  `$…$` as math). Pictures in `docs-site/images/` come from `npm run docs:art` (`tests/docs-art.test.ts` fails when one
  no longer matches what the rig draws: a change to the rig, the rig's keyframes, or the fee splits
  needs the script rerun in the same PR)
  (`scripts/docs-art.tsx`, the real character rig and `params.ts` splits): rerun it after changing
  either. Screenshots (`screen-*.jpg`) come from `npm run docs:shots` against a practice-mode dev
  server: never a wallet, so no real address is pictured. Its share shot puts CRANE on a face the practice player HAS (the Bookshelf: the practice game starts at 4 words spelled, so a face that takes 5 is locked there and its radio can't be clicked). Separate from `docs/`, which is internal.
- **Beta testers' updates** (a private Telegram group; never put its invite link anywhere public): a PR
  that changes something testers would notice adds a `## Tester note (KIND)` section right after
  Summary, one or two plain sentences in player language (house copy rules). Everything up to the next
  heading, rule, or code fence is posted, so nothing else goes in that section (#208 posted its
  diagram and file list). **KIND says what sort of
  update it is** (starl3xx, 2026-11-24), and the post opens with it: `new` (🆕 New feature), `fix`
  (🐛 Bug fix), `qol` (✨ Quality of life), `change` (🔄 Change, such as a price or a rule), or
  `heads-up` (⚠️ Heads up, such as a testnet reset). A note without a kind, or with one the formatter
  doesn't know, still posts, as 📣 Update, so always name one. The label says "New feature", so the
  note shouldn't open with "New:". It may use **bold**, `code`, and
  [links](https://…), which show as formatting in Telegram (`.github/scripts/tester-note.mjs` turns
  them into Telegram's HTML; anything else shows as typed, and a note Telegram can't read goes out as
  typed; notes too long for one message go out one by one). `.github/workflows/beta-updates.yml`
  posts it as @lexigotchi_bot when Vercel's Production deploy of that commit succeeds, then labels the
  PR `beta-posted` (no repost on a redeploy). No section, no post. Secrets `TELEGRAM_BOT_TOKEN` and
  `TELEGRAM_CHAT_ID`; "Run workflow" on it checks the bot can reach the group and the formatter
  loads, and never posts.
  **A PR can ask the testers a question** (starl3xx, 2026-11-26): a `## Tester poll` section, a
  question and then its answers as a list (2 to 12, each at most 100 characters; the question at
  most 300). It goes out as a Telegram poll, as a reply to the post that carries the PR's note, so
  no note, no poll. Anonymous unless the heading says `(named)`; `(multiple)` lets a tester pick
  several. `testerPoll` in `tester-note.mjs` reads it; a poll Telegram would refuse is a warning on
  the run with the reason, and a poll that fails NEVER stops its note being labelled (the note
  would post again on every deploy). The results are in the group; nothing is stored. **Once a
  week** (`.github/workflows/beta-pulse.yml`, Fridays 16:00 UTC) the bot asks "How was Lexigotchi
  this week?" (`PULSE_POLL`, the same every week so the weeks compare; anonymous). Pause it by
  disabling the workflow in GitHub; a manual run only shows the poll unless "send" is ticked.
  `tests/beta-workflows.test.ts` runs both workflows' scripts as GitHub would, with Telegram replaced.
- `contracts/` → Foundry suite mirroring the sim's 4-bucket ledger: `FeeRouter` (solvency hub),
  `Letters`/`Words`/`Rolls`/`Staking`/`Prestige`/`Jackpot`/`AnswerChain`/`YieldDistributor`/`Bounty`.
  Deps are gitignored — run `npm run contracts:setup`. Trust seams (signer/keeper) documented in
  `contracts/README.md`. Full mechanics reference: `GAME_DOCUMENTATION.md`; player docs: `docs-site/`.
- **`FeeRouter.seed(uint8 bucket, uint256 amount)`** (owner-only) was added so the admin can fund the
  Rewards Pool (bucket 0) / Bounty (bucket 2) — pulls $WORD from the owner, credits the bucket, solvency
  invariant intact. Jackpot (bucket 1) reverts (`JackpotNotSeedable`) — it self-funds (lottery
  compliance, `params.ts`). The only non-`route` way $WORD enters a bucket.
- `src/lib/onchain/network.ts` → **the chain single-source-of-truth** (id / hex / explorer / CAIP-2),
  selected by `NEXT_PUBLIC_CHAIN_ID`: Base mainnet (8453) when unset, Base Sepolia (84532) opt-in. An
  unrecognised id **throws at boot** rather than falling back — a silent fallback would point a signed
  tx at a chain nobody chose. Nothing may hardcode a chain id or explorer again. The deployment
  registry follows it (`config/deployments.json` / `config/deployments.base-sepolia.json`) and the
  admin's localStorage overrides are namespaced per chain. Deliberate exception: `BalanceSheet.tsx`
  stays pinned to mainnet — it's the buy funnel for the real $WORD token.
- **Which game runs** (`src/lib/onchain/gameMode.ts`): the chain store wherever this
  network's registry has the whole suite, the practice (mock) store otherwise. Mainnet's registry is
  empty until the deploy, so production flips to the real game in the same deploy that commits the
  mainnet addresses; `NEXT_PUBLIC_CHAIN_GAME=0` is the emergency brake back to practice. In the
  chain game the prototype buttons are gone (no skip-a-day; the faucet only on testnet), and
  ascension hides while `Prestige.maxLevel` is 0. **`docs/web3-runtime-plan.md`** is the launch runbook.

## v0.2 mechanics (the ones easy to get wrong)

- Mints are **100% lowercase**; uppercase exists **only** via rolls. Daily single is gated on
  a Farcaster FID, a linked X account older than 90 days (while X is switched on), **or** a
  Coinbase-Verified wallet (EAS attestation on Base mainnet), checked server-side in that order
  (`src/lib/onchain/verifications.ts`, `/api/mint/free-daily`). Key ranges in the one on-chain
  `dailyUsed` mapping (the contract never interprets the key; the offsets keep them apart): FIDs
  < 2^32, verified wallets `2^160 | uint160(address)`, Base Verify reserved at 2^161, X
  `2^162 | xUserId` — **always bigint, never a JS number**. **One letter a day per player**:
  `dailyKeysFor` lists every key a request can see, and the server refuses (and the client shows
  "claimed") if any was used today. 10 free dailies per profile in all (decisions.md #21), so a
  skipped day isn't lost. The free pack signs under the same three key namespaces (X and Coinbase keys
  reach `freePackClaimed`, which never reads the key). Packs of 5 for everyone. ETH accepted via
  auto-swap → all accounting in $WORD.
- Rolls: **40% base, +15pp pity, cap 85%** (decisions.md #19), reset on success. Pity per
  `(owner, letterId)`. Failure never burns/downgrades the asset.
- **Rewards first** (decisions.md #19): every paid action (pack, daily, roll, claim, ascension)
  splits **75% pool / 10% jackpot / 10% burn / 5% treasury**; snacks stay 100% burned. The admin
  console's split table derives from `params.ts`, and `Deploy.s.sol` sets the same table.
- **Ascension is the word ladder, ON at launch** (#19): Gilded 1–4, then **Holographic** (stage 5,
  iridescent foil in the tile rig). A stage-N attempt costs N × `prestigeFee` (`Prestige.stageFee`;
  `params.prestigeStageFeeUsd`) and draws at `prestige.baseByLevel[level]` (40/35/30/25/20%) + 10pp
  per miss; each commit records its `level`, which `/api/prestige/reveal` reads. Stage names and the
  fee multiple live in `src/lib/ascension.ts`; never write "Gilded L4"-style copy by hand.
  **The ascend sheet, and the server that finishes each attempt:** `.claude/rules/ascension.md`.
  A try in flight is "Attempting ascension", never "Ascending". Only an answer with no `relayed`
  field reaches the wallet. A paid, unfinished attempt is finished with no price and no gate.
- Staking split: **yield is UPPERCASE-only**; **any** staked non-hungry word (any case) is
  **jackpot-eligible**. Hunger gates both (a player reads sleep: sleepy, asleep): peckish (1–2d) halves yield; hungry (3+d) zeroes
  yield AND drops jackpot eligibility.
- One word = one NFT, `tokenId = keccak256(word)`, case **derived** from escrow (never stored).
- **The claim fee follows the word's rarity** (decisions.md #60, the "gentle ladder"): the base
  (`Words.claimPrice`, a Common word's $0.50, moved by the price keeper) × the tier's multiplier
  (`Words.tierMultiplierBps`: 1×, 2×, 3×, 5×, 8×; owner-set within 1× to 20×). **The claim ladder
  is NOT the earning weights** (decisions.md #67): `TIERS[].claimMultiple` (1, 2, 3, 5, 8) and
  `TIERS[].weight` (1, 1.25, 1.75, 2.5, 4, which the keeper applies off chain to the yield and the
  bounty) are two fields, and a change to one never moves the other (`tests/claim-fee.test.ts` pins
  both ladders; `tests/tier-weights-docs.test.ts` holds the player docs to the weights). Derived
  from `claimMultiple`: `CLAIM_MULTIPLE` / `CLAIM_MULTIPLE_BPS` (`lib/economy.ts`) feed
  params (`claimMultiple`, `claimFeeUsd`), `config/economy.json` (`claimTierMultiplierBps`, which
  `Deploy.s.sol` reads), and the sim (`--claim-flat` reruns the old flat fee). **Each dictionary leaf
  is (word, tier)** (`lib/onchain/dictionaryTree`, format `"tiered"`, OZ types `["string","uint8"]`,
  tier = `TIER_INDEX`), and `Words.claim(word, tier, upperMask, proof)` names it, so the proof checks
  it. The leaf's tier is the GAME's (`tierWith`: a collab word is Legendary), because every tree the
  server serves or plans is built by `lib/sets/server` `treeFor` with the revealed collab words; the
  plan builders read the sets strictly. **The claim names the tier the proof route returned**
  (`tierName`), never the client's lookup. The app prices a word with `g.claimFee(word)` /
  `g.tierClaimFee(tier)`, never `price("claim")` (the base). **Base Sepolia's Words predates it**:
  the registry's `"claimTiers"` (`wordsHaveClaimTiers`) is false there, so the tree is word-only,
  the call is `LEGACY_CLAIM_ABI`'s three-argument claim byte for byte, `GameParams.claimTierBps` is
  null, and every fee is the base. Copy about the ladder in general asks `claimLadderLive()` (true
  in the practice game). Each claim emits `ClaimFeePaid` beside the unchanged `Claimed`; the
  console's Treasury tab sums it by tier (`lib/onchain/claimRevenue`). The redeploy that switches it
  on is rehearsal #5 (`docs/next-redeploy.md`).
- **A claim may mix cases** (decisions.md #17): `Words.claim(word, tier, upperMask, proof)` names
  each letter's case (bit k ⇒ position k UPPERCASE); in the app, `claim(word, cases)` with
  `claimCase` / `canSpellAs` / `caseMask` (`state.tsx`). Spell has one tray and no case switch: the
  rack claims exactly the tiles picked, and the word list and Today's next steps claim UPPERCASE
  first. The `Claimed` event that the bag (`onchain/reads.ts`) and the keeper (`keeper/scan.ts`)
  scan comes from the generated ABI (`getAbiItem`), never a hand copy: a copy kept the old `bool`
  shape, and a log filter on a changed signature silently matches nothing.
- Snacks 100% burn. The `ROYALTY` FeeSource is the word-sale fee (10%, `SaleFees.flush()`) → 100%
  Rewards Pool (decisions.md #18; the bounty carve applies); both token
  contracts also carry an ERC-2981 royalty **signal** (2.5% → Treasury, unenforced — open
  composability, decisions.md "Royalty & marketplace architecture").

## Copy and messaging

**`docs/messaging.md` is the source of truth for every word a player reads** (decisions.md #24):
Lexigotchi is a word-pet game: collect living letters, raise them, and spell words nobody else can
own. Read it before writing any copy (the app, the landing page, the docs, reminders, share text,
bot posts). The hard rules:

- **Never name Tamagotchi or Pokémon** in player-facing copy, nor near-quote them ("gotta spell 'em
  all", "Pokédex"). The comparison stays internal.
- **Say / instead of:** letters, words (not NFTs, tokens, assets); yours, one owner, onchain (not
  Web3, decentralized); raise, roll (not gamble, bet, upgrade); spell, claim a word (not mint a
  word); wake, awake, sleepy, asleep (not feed, fed, snack, peckish, hungry, and not maintain or
  upkeep: see "Care is sleep" below); the daily word, the jackpot, in the running (not
  lottery, draw as a noun, ticket); earns $WORD every day (not yield, APR, returns, passive income);
  Dictionary (not Lexidex); the Market (not marketplace, exchange); a card's front, its face or
  card face, and its back (never scene: see "A card's words" in `.claude/rules/faces.md`).
- **Never write:** price, pump, moon, invest, investment, "number go up", or a dollar figure for
  $WORD or the jackpot. USD prices of game actions ("a pack is $1") are fine, and so are the
  functional uses: a word's sale price on the Market and the $WORD page's own data. One exception
  (decisions.md #46): Today's three pot tiles show "about $X" beside each pot, never for test
  $WORD. A second (decisions.md #38, amended): the earnings share PICTURE says "about $X" under
  the player's total, signed by the server at a live price, never for test $WORD. A third
  (decisions.md #77): the top bar's balance says "85.4M $WORD (~$15 USD)" from lg (the owner's
  line), never for test $WORD. Nowhere else
  (a post's own words, reminders, landing, docs, bot posts) gets a dollar figure for $WORD.
- **Waking a word is an act** (decisions.md #64; `components/game/wake/`; the full notes are in
  `.claude/rules/game.md`). Every Wake button calls `useWake`, never `g.feed` / `g.feedAll` on
  its own. Nothing looks awake before the chain says so, and no tile is scaled.
- **The jackpot always carries "staked and awake".**
- **Care is sleep** (decisions.md #63; starl3xx, 2026-11-27: "what if instead of *feeding* them, we
  need to *wake* them? they get sleepy and then asleep - then we don't need an image or anything to
  *give* them?"). A staked word is **awake**, then **sleepy** (after a day: still in the jackpot,
  half its earnings), then **asleep** (after three: out of the jackpot, earns nothing), and the
  player **wakes** it. **Nothing is given, so nothing is named: there is no snack.** Say what
  happens: "Waking a word costs $0.02 in $WORD. The first word you wake each day is free. What you
  pay is burned." An ascension try "also burns $0.02 in $WORD". Never use "wake" as a noun ("a free
  wake" reads as a vigil), and never write "keep them awake" (it reads as the opposite of care):
  "wake them every day". The care icon is an alarm clock (the owner: "the icon for it could be an
  alarm clock"). **The code and the contracts keep their names**, as the code says "scene" for a
  face: `feed`, `feedAll`, `snack`, `hunger()`, the states `"fed"` / `"peckish"` / `"hungry"`, the
  mark key `fed`, the reminder kind `hunger`, `Staking.feed`. `tests/copy-rules.test.ts` bans the old
  words in every string a player reads and in the player docs; the operator console keeps the
  contracts' words, and what it POSTS (the Broadcast tab) does not.
- **Lead with a pet, a word, or a rare letter, never with earning.** Letters are characters, written
  in their case ("your q is asleep"); a reminder names the letter or word ("FUNKY is sleepy").
- **Numbers are derived, never typed** (`src/lib/howItWorks.ts`: `WORDS`, `TOP_TIER`,
  `RAREST_LETTER`, `FREE_PACK`/`FREE_DAILIES`/`FREE_TO_START`, `LADDER`, `days`). The top tier's name
  comes from `TIERS`, so a tier rename flows through on its own (it reads Mythic since #23).
- **`tests/copy-rules.test.ts` guards it**: the banned words fail the build in player-facing code
  (`src/components` except the operator console, `src/app`, and the copy-bearing `src/lib` files) and
  the player docs (except `contracts.mdx` and `fairness.mdx`, which keep token standards). An
  exception goes in `VOCAB_ALLOW` with its reason.

## Gotchas / conventions

- **`htmlLimitedBots: /.*/` in next.config.mjs is load-bearing** (decisions.md #71). Without it
  Next writes a slow page's preview tags (`og:image`, `fc:miniapp`) at the END of the body for
  every visitor but the robots it knows by name, and a claimed word's share page is slow (it reads
  the chain). To check it, make the metadata slow first: a local build reads fast and shows the
  tags in the head either way. `tests/preview-tags.test.ts` holds the switch.

- **`package.json` `overrides: { cuer: "0.0.4" }` is load-bearing.** RainbowKit 2.2.11 pins `cuer`
  0.0.3, which asks the `qr` library for `border: 0`. `qr` ≥ 0.6 (cuer allows `~0`) throws on that,
  so tapping WalletConnect crashed the page (`RangeError: invalid border=0`). cuer 0.0.4 asks for
  `border: 1` and trims it. Drop the override only once RainbowKit ships cuer ≥ 0.0.4.

- The sim's **absolute** numbers depend on placeholder budgets — trust the **relative**
  dynamics (see `docs/decisions.md` findings). Key insight: the mint sink is finite; the
  durable economy runs on rolls + snacks.
- The sim now models secondary letter trading as a **default-off lever** (enable it to study
  low-budget players' options); a rarity-tiered letter floor is still owed (`docs/decisions.md`).
  Don't draw casual-retention conclusions with the lever left off.
- Match the surrounding style; keep the economy derivation pure + tested. If you touch
  `economy.ts`, run `npm test` — the spec assertions are the guardrail.
- **Before adding code, ask whether it needs to exist.** In order: does the codebase already do
  this? the stdlib? the platform? a dependency we already ship? Prefer deleting over adding, and
  boring over clever. Jake gates builds on evidence, not enthusiasm — see `docs/decisions.md` on
  the swap primitive, which started as "build a marketplace" and ended as a swap escrow.
  **Two things this does NOT license cutting**, because both looked like surplus structure right
  up until they weren't: (1) guards, validation, and the tests that prove them — the empty-audience
  check in `src/lib/notify/send.ts` is three lines standing between us and pushing "your words are
  hungry" to every player; (2) the explanatory comments. In `contracts/` the NatSpec is an audit
  deliverable someone pays to read, and elsewhere the comment carrying the *why* is usually the
  part that stops the next person reintroducing the bug.
- **A feature change updates every surface that describes it, in the same PR** (starl3xx,
  2026-11-24: "update FAQ, cheat sheet, in-app UI, docs, etc on any feature changes"). #140 switched
  X on and updated the docs and the landing page but missed the cheat sheet and the connect panel.
  Search for the claim's words (e.g. `Coinbase`, `daily letter`, `no email`), not for files, across:
  `docs-site/` (every page, and `faq.mdx`), `sheets/CheatSheet.tsx`, `src/lib/howItWorks.ts` and
  `Onboarding.tsx`, the feature's own cards and sheets (`DailyUnlock`, `ProfileSheet`,
  `BalanceSheet`, `ConnectPanel`, `MoreScreen`, `NextSteps`, locked and empty states),
  `src/components/landing/LandingPage.tsx` (and its FAQ), `src/lib/notify/templates.ts` and
  `src/lib/notify/email.ts`, share/OG copy (`src/lib/showcase.ts`, `src/lib/site.ts`), and
  `CLAUDE.md` and its `.claude/rules/`, and `docs/web3-runtime-plan.md`. Copy about a switchable feature reads the switch
  (`usePublicProfile().xEnabled`/`emailEnabled` in the app, `xEnabled()`/`emailEnabled()` on the
  server) so it can't run ahead of production; `docs-site/` can't, so change it with the switch.
  Say in the PR which surfaces you checked. Refresh the screenshots (`npm run docs:shots -- <names>`)
  when a pictured screen changes.
- **Player-facing copy follows the house rules, and `tests/copy-rules.test.ts` enforces them** on
  every rendered string in `src/components/game`, `src/components/landing`, `howItWorks.ts`, and the
  notification templates: no em dashes (pick the mark the sentence needs: colon, comma, period, or
  brackets; a missing value shows an en dash "–"), curly apostrophes and quotes, and "onchain" as one
  word. Code comments are exempt.
- **The design language** (decisions.md #66; the full rules, with the visual system and
  interaction and motion, are in `.claude/rules/design.md`, which loads with every component).
  Three kinds of thing, and one test: **is it on the letter?** A letter is flat and colourful,
  moves all the time, and never changes size. A card, and anything around a letter, is engraved
  line work in ink on paper and moves in moments. The interface is quiet paper and ink: no
  engraving of its own, and it moves only when touched or when something arrives. Each colour
  means one thing: teal = grow and care, gold = chance, candy = spend, ink = "you are here".
  Söhne for names and controls; the card's serif for figures (`.fig`) and facts (`.fact`), never
  for a word, a letter, or a name; status is never bold. Three weights only (`font-normal`,
  `font-medium`, and `font-extrabold` for headings and buttons), secondary text `text-ink/70`, a
  12 px floor, no decorative capitals, and the game's own `Tick` / `Radio` / `Switch`.
- **Builder-code attribution is mandatory**: every on-chain action routes through
  `src/lib/onchain/builderCode.ts` (ERC-8021 suffix) or we silently forfeit Base builder rewards —
  the tx still sends, it's just uncredited. `tests/builder-code.test.ts` is the round-trip guardrail.

This codebase is yours: what it's for and how it's built are your call, and you'll keep building on it.
