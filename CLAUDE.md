# CLAUDE.md — Lexigotchi

Working notes for future sessions. Read `docs/spec/v0.2-changelog.md` first (it overrides
`docs/spec/v0.1.md` on any conflict), then `docs/decisions.md`.

## What this is

Phase 0 prototype of Lexigotchi — a standalone onchain $WORD collection game on Base: any wallet
plays on the web, and the same app runs as a Farcaster mini app. This repo de-risks fun +
solvency, ships the playable game, and now carries the full **Foundry contract suite** (code-complete + tested, not yet deployed/audited — `contracts/`).
Stack: Next.js App Router + TS + Tailwind + recharts; `@neynar/react` + `@farcaster/miniapp-sdk`
for the mini app; sim/economy core is **zero-runtime-dependency TS** (runs via `tsx`/`vitest`).
`/` is the landing page (`src/components/landing/LandingPage.tsx`, a server page with no wallet code); the game is **`/play`**, which is also the mini app's `homeUrl`. `/play` is responsive by width only (`GameApp.tsx`): the portrait app below `md` (phones, and every mini-app host, which renders ~424px wide), and a desktop page from `md` (a side rail with every destination, the page title in the header, screens in `lg` two-column grids, sheets as centered dialogs). Never branch the layout on `useViewer().environment`: it reads "loading" first. The four how-it-works steps live in `src/lib/howItWorks.ts`, shared by the landing page and the in-game onboarding. Their pictures are letters acting the step out, with no icon between letters and no letter shown at its snack (decisions.md #50, part 5; `tests/step-pictures.test.ts`); "Keep them fed" still has its trophy until the owner picks a picture.

`/collab/{slug}` is a company's own collab pitch page (`src/components/landing/CollabPage.tsx`, one page a company; decisions.md #69): a page the owner sends to that company, in the landing page's own pieces. **Its card is drawn in a real company's colors as a labeled illustration. The companies are the entries of `components/landing/collabPitches.ts`, the ONE file that may name one**; that file says how to add an entry (the company's own brand guide first: its mark as supplied and only scaled, its colors as the guide writes them, and any rule the card can't keep written down for the owner). Keep the limits (`tests/collab-page.test.tsx` runs over every entry): the label is the figure's first line and every picture's description begins "Illustration only"; a page is noindex, nothing links to it, and it shows no other company; its title, description, and share picture never name the company, and it gives no canonical address; an entry is values and two files in `public/collab/`, never a set in a database. `/collab` is a passing redirect to the first entry. The front is the game's live card (`SceneFrame` with `watch`, so its letters look at the pointer with nothing to press); the back is one picture from `/s/{text}/back` with its clear corners filled, made again when the card's back or the Legendary count changes. It says "NFT", allowed in `CollabPage.tsx` because a partner reads it, never a player. The owner's terms are typed in `TERMS` as he gave them; change them only on his word. Its dictionary search says only whether a word exists, never who owns or holds it.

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
- `npm run keeper -- [--resolve] [--fees] [--yield] [--bounty] [--payout] [--achievements] [--notify] [--dry]` — the
  daily operator pass, by hand. **Scheduled** by `/api/cron/keeper` (vercel.json, 00:05 UTC): same
  jobs (`src/lib/keeper/jobs.ts`, `createKeeper({ dry })`), the ones listed in `KEEPER_JOBS` (default
  `resolve,fees,yield,bounty,payout,notify`; `fees` flushes SaleFees into the pool just before
  `yield`; a KEEPER_JOBS that lists jobs must name `payout` and `fees` too;
  achievements opt-in; the bounty settles each week on the first
  day of the next, `bountyPeriodToSettle`), strictly one at a time (one key, one
  nonce), and a failed job doesn't skip the rest. It needs `KEEPER_PRIVATE_KEY` and
  `ANSWER_CHAIN_SEED`/`ANSWER_CHAIN_DAYS` in Vercel; without a deployment or a key it does nothing.
  **All three are set in production since 2026-11-25** (the Sepolia keeper key; a seeded answer list
  committed with `AnswerChain.setHead` at block 63,341,138, before any reveal, and re-committed at the
  full pool's 4,584 days at block 63,523,610, still before any reveal, so `ANSWER_CHAIN_DAYS=4584`; the seed is in the
  gitignored `contracts/answer-chain.sepolia-seed.secret.json`, so a local `--resolve` needs
  `ANSWER_CHAIN_SEED` from it). The rehearsal schedule FILE no longer matches the Sepolia chain, and
  the keeper refuses it.
  **`repeg` is the price keeper, and it runs EVERY FIVE MINUTES on its own cron** (`/api/cron/repeg`,
  `src/lib/keeper/repegRun.ts` the run, `src/lib/keeper/repeg.ts` the rules; decisions.md #78; its
  own key `PRICE_KEEPER_PRIVATE_KEY`, Production only, never the keeper's: two runners would race
  one nonce, so it is NOT in the keeper's default jobs). Five minutes is the contracts' own floor
  (`REPEG_COOLDOWN`). It moves each onchain price toward its USD target when it drifts more than
  1%, one bps inside the contract's `maxMoveBps` per move, and at most 25% from the price 24 hours
  before (the oldest `Repegged` of the day, read in ONE log query for every contract about to move);
  only on a CHECKED price (`lib/oracle/repegPrice`: the WORD/WETH v4 pool's own price times
  Chainlink's ETH/USD, read on Base mainnet by `lib/oracle/onchainWordPrice`, agreeing with
  GeckoTerminal within 5%: GeckoTerminal alone lags ETH between $WORD trades); never below $5K of
  $WORD in the pool (the oracle's `reserveUsd` is the $WORD side, about half the pool: so a ~$10K
  pool), never a zero price. A cooldown that ends within 40 s is WAITED for in the same run
  (`cooldownWait`: a move lands seconds after its run starts, so without it each contract moved
  every other run); one further off is skipped. It simulates before sending. GeckoTerminal counts
  as the cross-check only when its answer is under two minutes old (its reader keeps a stale one
  on a 429), else DexScreener is asked.
  A no-op until its key is each contract's `priceKeeper`. `scripts/repeg-fork-check.ts` proves it
  on an Anvil fork (rerun it after touching the run or the rules). The game re-reads the prices
  every minute (`useOnchain`), and the dollar figures' live price every minute (`useWordPrice`). Loads `.env.local` itself (`--env-file-if-exists`); without it the chain
  defaults to mainnet and dies on a missing deployment. `--notify` sends the hunger warning (Farcaster,
  then browser push for wallets Farcaster can't reach) and rides the same world scan as
  `--yield`/`--bounty`.
  `--yield`/`--bounty` store each epoch's claim proofs in the `reward_leaves` table (so they need
  `DATABASE_URL`, and never open an epoch without them) BEFORE `openEpoch`; `/api/rewards/claimable`
  serves a stored leaf only while the chain says its epoch is open with that same root. Rows are
  never deleted: a rerun's rebuilt tree is stored BESIDE the first (the root is in the key), because
  an openEpoch sent but unconfirmed may still land. The rows can't be rebuilt later (the scan reads
  the latest state), so back them up like operational data.
  **`payout`** pays every opened, unpaid share itself (decisions.md #16; `src/lib/keeper/payout.ts`):
  `claim` is permissionless and pays the leaf's account, so the keeper batches claims through
  Multicall3 (150 a transaction, per-call failure allowed, 90 s budget; the rest wait a run). Players
  never collect; earnings are SHOWN instead (`/api/rewards/earnings`, `src/lib/rewards/`, the
  Earnings sheet, `components/game/earnings.ts`). "Collect" (never "Claim") is the fallback for a
  share the keeper missed. Test it on an Anvil fork with a throwaway database, never on the real
  chain: run `scripts/keeper.ts` with `tsx` directly and explicit env, so `.env.local` stays out.
- `npm run answerchain:generate` — the pre-committed jackpot answer schedule + `ANSWERCHAIN_HEAD`.
  Output is SECRET + irreplaceable (gitignored `*.secret.json`) — back it up offline; the keeper reads it daily.
  **Mainnet uses `--new-seed`**: the whole schedule re-derives from one 64-hex secret
  (`src/lib/answerChain.ts`), which the hosted keeper holds as `ANSWER_CHAIN_SEED` (+
  `ANSWER_CHAIN_DAYS`). **Every list covers the whole frozen pool by default** (`FULL_SCHEDULE_DAYS`
  = 4,584, about 12.5 years): each word is drawn exactly once, so a drawn word is never drawn again
  (starl3xx, 2026-11-25). A shorter list would run out and need a new chain, which could repeat an old
  answer. The same seed lengthened keeps its first days' answers (a partial shuffle), which is how
  Sepolia went from 730 to the full pool before its first reveal. **The contract enforces it too**
  (mainnet's AnswerChain; Sepolia's predates it): `wasRevealed` remembers every revealed word, and
  `reveal` reverts `AlreadyRevealed` on a repeat, so a list rotated in after exhaustion must leave
  out every revealed word or the jackpot stalls at the repeat (decisions.md #20). The keeper checks each derived link against the onchain `currentCommit`
  before revealing (`src/lib/keeper/answerSchedule.ts`), so a wrong seed or a re-vendored dictionary
  stops the run. The seed is printed nowhere; it is in the file's `seed` field.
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

- `data/guess_words_clean.ts` — vendored dictionary (source of truth). Do not edit; if it
  updates upstream, re-vendor and re-run tests.
- `src/lib/dictionary.ts` → canonical **4,584** deduped words (Let's Have A Word's list, re-vendored
  2026-11-21). A re-vendor moves the derived economy (`npm test` pins every number), the Merkle root
  (`npm run derive:contracts`), and, after a deploy, needs the owner's `Words.setDictionaryRoot`.
  The jackpot schedule does NOT move: it shuffles the frozen `src/lib/answerPool.ts`.
- `src/lib/economy.ts` → letter slots/odds/caps + rarity tiers. **Derived, never hardcoded.**
  Formulas: caps = `floor(slots × DEMAND_MULTIPLE)` (3.0 since decisions.md #21 → 68,760; Sepolia's
  deployed Letters keeps 2.5× → 57,294 until a redeploy); tiers = `floor` percentile cuts + alphabetical
  tiebreak. Tested against the spec.
- **Collab sets** (decisions.md #53, built in parts; part 1 is the data): a set is `standard` or
  `collab` (a partner's name and link, two colors, a stamp; exactly five words). A collab's look is
  its identity: a draft's to edit, locked at the reveal (`rules.ts` `IDENTITY_KEYS`,
  `revealProblems`), and **nothing of it reaches a browser before the reveal**, not even that the
  set is a collab. **No real partner, name, logo, or color ever ships in this repository**
  (one exception, the owner's: the labeled illustration on `/collab`, decisions.md #69), and
  "Test collab" is made only by the owner's button on a test network. **Collab reveals have a
  switch** (`rules.ts` `COLLAB_LIVE`, true since the rarity and the card shipped; false stops every
  collab reveal, by hand and on its date, and leaves drafts editable).
  The stamp is a raster picture in the database (`set_stamps`; PNG or JPEG, never an SVG, and
  typed by its own first bytes both ways); `/api/sets/{id}/stamp` answers only for a revealed set.
  **A set's first day has a rule** (`gate_rule`: every verified player, an allowlist, or a token's
  holders on Base MAINNET): `lib/sets/firstDay.ts` checks it AFTER verification, of the wallet that
  CLAIMS (never the whole profile: a listed wallet would let in every profile it is linked into),
  and it fails closed (unreadable = "try again", never "yes"). **A deploy never waits for a migration:**
  the sets must read and plain sets must save before 0023 has run (`listSets` falls back to
  0021's columns; `insertSet` uses a raw insert, because Drizzle's insert names EVERY column of
  the table). A new column on `word_sets` needs the same care, and `scripts/sets-db-check.ts`
  must pass on a database with and without the newest migration.
- **A collab word's LOOK is chosen by the word, never by its tier** (decisions.md #53, part 3;
  `lib/collabLook.ts`). `collabLooksOf` is the one lookup (word → the two colors, the stamp, the
  partner), and it is the same object as the rarity layer's collab words. In the game the
  components that draw a word (`WordTiles`, `MiniTiles`, `SceneFrame`, `SceneThumb`) look it up by
  the word (`components/game/collabLooks.tsx`), so a new screen needs nothing; a page outside the
  game passes `look` / `collab`. A tile takes the two colors where its tier goes (`TileTier`).
  **The two colors are any two colors: never draw in them as given.** Use `collabFinish` (the
  tint is thinned until the letter reads), `collabCardLook` (the ink is darkened until it reads on
  paper), `collabBack` (deepened until cream reads); `tests/collab-look.test.ts` sweeps the color
  cube. A back is drawn by three renderers (the game's CSS, the server's picture, the video's
  shader): a collab's ground is painted in the first two with the same gradient, INTO the server's
  picture, and gets no live material. The stamp stands in a SEAL (`lib/cardArt/collabSeal`: one drawing for the game's CSS and the server's picture). The seal is the card's (a scalloped rim in the frame's ink, a disc of the card's paper); **the mark in it is the partner's picture AS SUPPLIED: only ever scaled, never tinted, blended, or drawn over** (a brand's own rules say so; `tests/collab-card.test.tsx` holds it). A change to the seal raises `CARD_LOOK`, and is drawn first at every width a card shows it with a full-color mark and a one-color one. The server's pictures get the stamp as bytes (`stampDataOf`), never by fetching the stamp
  route. **Every card picture's address names the look (`c`)**, as it names the stage: a reveal
  changes a card without changing the word, and a picture is kept a week. Never give a draft's
  word a different address or cache header (it would tell which words are in a draft).
- **The NFTs' collection metadata** (decisions.md #73): Words is "Lexigotchi Words" (LEXIWORD) and
  Letters "Lexigotchi Letters" (LEXILETTER, constants: ERC-1155 has no name of its own); both have
  ERC-7572 `contractURI()` with the owner's `setContractURI`, and `Letters.setURI` emits ERC-1155's
  `URI` event for all 52 ids (`Letters.refreshMetadata(ids)` for a few). Contracts on a network
  deployed before it have none of this. Served: `/api/letter/{id}` (`lib/letterMetadata`, the id as
  64 hex digits or decimal), `/api/collection/{words,letters}`, and square pictures
  (`/s/<word>/card?square=1` for a word, 2048×2048 and warmed by its metadata route; `/l/{id}/card`
  for a letter, 3000×3000). The owner chose 2048 for words: a cold 3000 card took 34 to 37 seconds on
  Vercel, and a marketplace's first fetch may not wait.
  A word's traits are only ones that change with an event a marketplace sees (#73: never sleep,
  earning, or the jackpot's draw). Never set a URI at a route that doesn't answer yet (a 404 is
  cached).
  **A token's live card** (#73, part 3; `lib/nftCard`): each token's metadata names a page as
  `animation_url`, `/w/{tokenId}` for a word and `/l/{id}` for a letter, which a marketplace shows
  in a frame. It is the game's own card and letter (`components/live/`): the front is `SceneFrame`,
  the turn and the light are `cards/CardTurn` (the game's `SceneCard` is `CardTurn` with the
  game's back; **change the turn there, once**), and the back is the server's picture
  (`/s/<word>/back`), because the game's back needs a player. **A word's NFT wears Stock (light)**
  (`NFT_SCENE`), in the still and on the live card: a face is its holder's, never the word's, and
  a picture's address with no `scene` means the Stage, so the face is always named. **One reader**
  (`lib/onchain/wordFacts` `readWord`) serves the metadata route and the page, so they cannot
  disagree; the page is dynamic and kept nowhere, and a failed read shows no card. **A marketplace's
  frame is sandboxed: a page there has no origin, no storage, and no cookies.** So nothing a live
  page runs may touch `localStorage`, `sessionStorage`, or a cookie, or import the game's state
  (`tests/live-card.test.tsx` scans for both). **The fonts give leave to a sandboxed frame and to
  no other site** (the owner, 2026-11-29: Söhne is a paid font). Vercel sends every static file
  with `Access-Control-Allow-Origin: *` by its own default; next.config.mjs `headers` replaces it,
  for `/fonts/` only, with one fixed answer, `null`: a sandboxed frame's origin, and no real
  site's. The game's own pages need no leave (same site). Chromium and Firefox refuse other
  sites; **Safari never checks** (WebKit applies no such rule to fonts, on purpose: bug 86817), so
  never write that the fonts are closed in every browser. Never give the fonts `*`, and never make
  the answer depend on who asks (a cache would hand one site another's). A new place that loads
  the fonts from ANOTHER site of ours would be refused: give it its own copy, or ask the owner. **Prove a change to a live page in a real
  sandboxed frame:** `npx tsx scripts/live-card-check.mts <site> <a held word's token id>` loads
  both pages in an `<iframe sandbox="allow-scripts">` on another origin, in Chromium, WebKit, and
  Firefox, at four frame shapes, and checks from INSIDE the frame (the card turns, the back's
  picture and the fonts load, nothing throws). The server paints the card even when the scripts
  fail, so a picture of it proves nothing. Run it against `next start`, and against production
  after a merge (Vercel serves the font rule, not `next start`). The layout is the still's, measured on the frame
  (globals.css, `.live-*`): a card at 88% of the frame's width, a letter at 46% of its shorter side.
  **The collection art** (#73, part 2; the owner chose each from a page of options):
  `lib/cardArt/collectionArt` (pure) says what each picture is, and `npm run brand:art` makes the
  four files in `public/brand/collection/`: each collection's picture is a mark the game has (A for
  Letters, B for Words: drawn pictures turned to mush at the 24 to 96 pixels a marketplace shows),
  the Letters banner is seven LOOSE letters spelling "Letters" (letters that hold hands are a
  word) on the game's paper as a stage under the card's crosshatch, and the Words banner is three
  whole card fronts on the table (QUILL, WORDS, JAZZY: real words at their true rarities). A banner
  is 2800×1050, and what matters stands in the middle 16:9, which is all a phone shows.
  **A letter stands on paper, never the dark table** (`lib/cardArt/paper`, `app/_og/letterPicture`):
  its limbs are dark ink. **Every one of these pictures has its look's number in its address**
  (`COLLECTION_ART_LOOK` in the file names; `LETTER_LOOK` as `?look=` on `/l/{id}/card`, its own
  number and never `CARD_LOOK`), and `tests/collection-art.test.tsx` holds each number to what the
  picture is drawn from: when it fails, raise the number and follow its message, never put new
  bytes at an old address. After a new look goes live, marketplaces read it again only when told:
  the owner's `setContractURI` (the collection's art) or `Letters.refreshMetadata` / `setURI` (the
  letters). A change to the letters' rig, the stock crosshatch, the card's look, or the three
  words' rarities can fail that test. (Look 2 since decisions.md #81: the Words banner's three cards wear the one-piece ribbon. Look 1's four files are still in the folder and nothing names them; deleting them waits for the owner's word.)
- **Token metadata** is `GET /api/word/{tokenId}` (`lib/wordMetadata.ts`; decisions.md #53):
  `Words.tokenURI` = base URI + decimal id. It follows the chain's live state (case, ascension)
  and says of a set only what any visitor may see: "Set" once released, "Collab" from the reveal,
  nothing of a draft. A new trait goes in `wordMetadata` with a test. (`/api/word` with no id is
  the $WORD token's numbers, a different route.)
- **A word's rarity has two names; use the right one** (decisions.md #53, part 2; `lib/rarity.ts`).
  `wordTier(word)` is the DERIVED tier (the full dictionary's; supply, odds, the simulator).
  `tierWith(word, collab)` is the tier the game TREATS it as: a collab word is Legendary from its
  set's reveal, a higher own tier is kept. **Anything a player reads, sorts, filters, or is paid
  by asks the second:** a component calls `useTierOf()` / `useTierCounts()`
  (`components/game/useRarity.ts`), a server render that only shows a rarity `collabSoon()`
  (`lib/raritySoon.ts`, falls back to derived), and the keeper `epochTiers()`
  (`lib/keeper/tiers.ts`), which reads with `collabStrict()` (this run's own read, never the sets
  loader's kept copy) and THROWS when the sets can't be read: no epoch is opened on guessed
  rarities. **`loadSets()` answers `known: true` from a kept copy after a failure**: right for
  holding words back, wrong for anything that pays; a paying caller passes `{ strict: true }`. `tests/rarity-override.test.tsx` lists the files that may still name `wordTier`; a new
  one fails it, so add the file there with its reason or use the game's tier. The collab words
  are passed in, never read inside `rarity.ts`, and never reach `lib/economy.ts` or the sim.
- **Reserved word sets** (decisions.md #51; `src/lib/sets/`, `lib/db/sets.ts`, tables `word_sets` /
  `set_words` / `dictionary_roots`, migration 0021): themed groups of dictionary words held back
  and released later. A reserved word is one `Words.dictionaryRoot` leaves out; a release is a
  root that includes the set's words. **The lists are PRIVATE and live only in the database** (the
  repository is public): never commit, log, or paste a set's name or words, and never log a
  driver's error from a sets query whole (its text carries the statement's parameters: log
  `codeOf(err)`). `publicSets` (`rules.ts`, pure) is the ONE place a set's contents become public:
  a draft is a locked slot with nothing in it. What can't be hidden is WHICH words are held back
  (the dictionary is public and the game says "not available yet"), so that is only kept slow: one
  word a request, and `allow("proof", ip)`. **Proofs follow the chain** (`lib/sets/server.ts`
  `serving`): every root the server builds is stored with the words it leaves out BEFORE its
  transaction is shown, and `/api/dictionary/proof` serves from the tree behind the root the chain
  holds now; a word is offered only when it is in that tree AND in no unreleased set, so a draft
  edit never stops a claim (the admin says "root out of date"). **A set is revealed only once the
  chain holds its words back** (a reveal names the words, and a word the chain's root still has can
  be claimed straight from the contract): by hand a reveal is refused until the reserve root lands,
  on its date the set is passed by until then, and "can't tell" is never "held back". Both reveals
  end in `lib/db/sets` `revealSet`, which checks the set's own words against what the chain holds
  back (`lib/sets/server` `heldOnChain`) UNDER THE SET'S ROW LOCK: a check made before the lock
  let a word added meanwhile ride along (Bugbot on #312). The order is always draft, reserve root,
  reveal, release. `planReserve` moves the chain to
  what the sets hold back; `planRelease` adds exactly one revealed set's words, never removes one,
  refuses a set not fully held back on the chain, and puts `setGate` BEFORE `setDictionaryRoot`
  where the network's Words has the gate (`hasGate` asks the contract). A set is marked released
  from the chain (`reconcile`), never by hand. Admin: the **Sets** tab (`/api/admin/sets`, gated
  on the server and `no-store`, like Players); `npm run sets -- status | commitment | reserve |
  release <id> | confirm` prints the same plans and sends nothing. **Full dictionary, always:**
  caps, mint odds, tiers, token ids, the answer pool (`tests/sets-derivations.test.ts` fails if one
  of those modules imports `lib/sets`). **Released words only:** anything that says "of the
  dictionary" to a player (`releasedWordCount` / `releasedWords`: the free-letter stop, the deal
  alert, the dictionary-share achievement, the admin's numbers). No tables or no database = no
  sets and the old behavior; a failed read with nothing kept answers `try_again`, never the full
  tree. `scripts/sets-db-check.ts` proves the SQL on a throwaway local Postgres (rerun it after
  touching `lib/db/sets.ts` or `lib/db/setVouchers.ts`). The jackpot needs no special case: a
  held-back answer rolls over like any unowned word.
  **The first-day gate** (`Words.sol`: `gatedUntil`, `setGate`, `claimSigner`, and a second `claim`
  that takes a voucher; `contracts/AUDIT.md`, fifth pass): for a set's first day a claim of one of
  its words needs the server's voucher. **Built, merged, and NOT deployed: Base Sepolia's Words
  predates it, and Words can't change after deploy.** Everything asks `hasGate()` first, which reads
  the REGISTRY (`"wordsGate"` in `config/deployments*.json`, set true by the PR that records a
  redeploy with the gate), never the contract: a failed read can't tell "no gate" from an RPC
  hiccup, and reading a hiccup as "no gate" would plan a release with no gate. For the same reason
  a gate that can't be read is never "no gate": no release plan, and no mark of a release. Until
  the redeploy the voucher route answers `not_gated`, the proof route never says `gate`, and a
  release is the root alone. The redeploy is
  the whole suite and resets the test build: never run it without the owner's word on the plan and
  the date (`docs/next-redeploy.md`; the date he set on 2026-11-27: Tuesday
  2026-12-01, after the 00:05 UTC keeper run). `POST /api/sets/voucher`
  (`lib/sets/voucher.ts` pure, `lib/db/setVouchers.ts`, table `set_vouchers`, migration 0022): a
  verified profile (`resolveFreeIdentity`) that PROVES the wallet is its own (its profile session,
  or a Farcaster sign-in Farcaster ties to the profile: unlike the free snack, this voucher spends
  a scarce slot on a word the caller names), at most `per_player_limit` different words of a set
  per profile across linked wallets. **Count vouchers issued, never words held** (a voucher has no
  nonce: the audit's one note); a slot comes back only when the chain's `Claimed` history shows it
  expired unused, asked about EVERY wallet the row's vouchers named (`named`) and the profile's
  wallets, never only the latest (a renewal from a linked wallet leaves the first wallet's voucher
  spendable). One row per profile per word: the same word again renews or revives that row. The game's claim asks for the voucher when the proof route says `gate`
  (`claimCalls(..., voucher)`; without one it is the old call, byte for byte), and every refusal
  has its own sentence (`components/game/setGate.ts`). A release leaves words somebody already
  holds out of its gate (`setGate` reverts on one).
  **In the game** (`GET /api/dictionary/sets`, `components/game/useSets.ts`, `sets.ts` pure,
  `SetsSection.tsx` at the top of the Dictionary): the route gives `publicSets` and two counts, so
  the app itself knows nothing of a draft's name, grouping, or dates. It also carries `held`: the
  words held back now as ONE UNLABELED LIST (the owner's choice, 2026-11-26: the screens must leave
  them out, and which words are held back can't be secret). **One rule hides them:**
  `lib/dictionaryList` `entryStatus` answers `held` (after the owners, never `open`), so Spell, the
  Dictionary, the word view, the Market's picks, and Today's next steps (`useTakenWords`) all leave
  a held word out through the status they share; use `cantClaim(status)` where a claim is offered,
  never a list of your own. Unknown is not "none": no section while the read is loading or failed,
  and nothing is called held until the list is known. A released set's words carry its name on the card's back
  (`useCardFacts().set`, `backFoot`), a RELEASED set's only. **Reminders** (`lib/notify/sets.ts`,
  the hourly `/api/cron/sets`, kind `sets` = "A new set of words", on by default): revealed,
  unlocked, first day over; one mark per set and moment in `reminder_marks` (account "all"),
  claimed first and given back when it reached nobody; nothing older than six hours is announced;
  `SET_REMINDERS=off` mutes them. The same route reveals what is due and marks releases. The
  "A new set of words" choice shows in the profile only once a set exists. Player docs:
  `docs-site/sets.mdx` (its first-day section says the limit starts on the test build with its
  next reset: the redeploy's PR removes that sentence). Never name a reserved word in public copy.
  **A word in a set's box is the Dictionary's own entry** (`components/game/DictionaryEntry`, the
  one the list draws; decisions.md #62): the letters held and missing, "You can spell it", whose
  it is, "Yours". Never a second, simpler chip: change the entry, and both change. `compact` in a
  set's box (five small tiles must fit the card; measure it), `ahead` for a revealed set's word
  (counted, never "You can spell it"; the list passes it too, so the two agree). **The entry calls
  no hook** (the list draws 80): the screen hands in `tierOf` and `claimFee`. `sets.ts` `setStanding` says how many are claimed and,
  in a first day, that the player has their word: from the words they HOLD (the server counts
  claims and stays the judge). A word's own view says the same in a first day (`firstDayHeldNote`,
  in `LookupSheet`): three facts and no promise, and the Spell button stays.
  **A set's moments** (decisions.md #62): ONE rule says whether a set is still news, `sets.ts`
  `setPhase` (`revealed` / `firstDay` / `fresh` = unlocked under 24 h ago with no first day
  running / `old`); Today's card (`TodaySets.tsx`, two rows at most, never a locked slot) and the
  Dictionary's order and fold (`byNews`) both read it, so don't write a second test of "is it
  news". On a network without the gate a release has `gateUntil: null`: every unlock there is
  `fresh`. **Links into the game** are `lib/gameLinks.ts` only: `/play?go=<key>`, read once by
  `GoHost.tsx` and removed from the address; add a key to `GO`, never read a raw value (the
  section's name ends in a selector). The three set notices carry `goUrl("sets")`; an email uses a
  note's link only when it is on the game's own site (`ownLink`). **A revealed word** is a button,
  and `LookupSheet` counts the player's letters against it (`revealedSetOf`, `aheadLine`), with no
  Spell; a held word of an unrevealed set must stay a plain "not yet" that names no set.
- `src/lib/db/` → Drizzle + Neon Postgres — the **server-side** campaign / add-tracking backend
  (replaces the client's optimistic localStorage flags). `schema.ts` (users by FID, campaign cast
  proofs, the idempotent pack-grant ledger), `client.ts` (lazy pooled `getDb()`), `queries.ts`
  (write-once add/onboard, cast proof, status). Migrations in `drizzle/`; liveness `/api/health/db`.
- `src/app/api/campaign/` (`record-add` / `verify-cast` / `status` / `onboarded`) → the campaign API.
  Every route derives the FID from a **verified Quick Auth JWT** (`src/lib/auth/quickAuth.ts`,
  domain-pinned — never trusts a client-supplied fid). `verify-cast` confirms the share via Neynar
  (`src/lib/neynar.ts`, raw REST + `NEYNAR_API_KEY`). The client calls these through
  `src/components/game/campaignClient.ts` (`sdk.quickAuth.fetch`), wired into `useAddMiniApp` (add),
  `PreLaunchScreen` (status + share), and onboarding. The verified-share path needs `NEXT_PUBLIC_URL`'s
  host to match the manifest domain (the Quick Auth `aud`).
- `src/lib/notify/` → **Farcaster/Base push notifications**, Neynar-managed. `send.ts` (transport +
  the three guards: non-production hard-stops, `NOTIFICATIONS_ENABLED` must be `"true"`, missing key
  throws at import; an empty `targetFids` is `no-recipients`, NEVER a broadcast), `templates.ts`
  (copy — titles never interpolate so the 32-char cap is provable; variants rotate by epoch-day;
  ids are day-keyed for NUDGES and event-keyed for RECEIPTS), `triggers.ts` (pure targeting).
  `webhookUrl` in the manifest points at Neynar, **derived** from `NEXT_PUBLIC_NEYNAR_CLIENT_ID` —
  Neynar owns the whole token lifecycle, we store no tokens and send by FID. Nothing sends without
  `NOTIFICATIONS_ENABLED=true` in production: **set 2026-11-26, with the owner's word**.
  **The service's `uuid` must be a real UUID** (`notificationUuid` in `send.ts`: made from our id
  and the PLAYER, and a send with an id goes out one player a request, so a retry to a changed
  audience never tells a player twice; revisit that at some thousands of players). Our ids are words ("paid-20784"), the service refused every request with
  "Invalid body parameters", and so NO Farcaster notification went out from the day the channel
  was armed until the first armed keeper run showed it (2026-11-27). No test spoke to the service.
  To check a body against the service without notifying anyone, send it to a FID that doesn't
  exist: a good body answers 422 `NoNotificationTokens` (which the sender reads as "nobody to
  tell", never as ok).
  **A receipt to a player goes through `notifyPlayers`** (`lib/notify/players.ts`): a kind, and a
  `PlayerNote` per account (who, what, an email ledger). It asks the choices, sends to Farcaster or
  else the account's browsers, and emails under a send-once mark. A sale (`sold.ts`), a payday and
  a bounty share (`paid.ts`, fed the payout's `RewardClaimed` events and every share of the epochs
  it worked through: `toldShares` tells of a day or a week ONCE, in the run that pays the first of
  it, with the player's whole share, and says "paid" of all of it only when all of it is; its
  header names the rule's limit and the two rules dropped before it)
  use it, and the deal alert (`deals.ts`, in the keeper's `notify` job: the Market's own
  `oneLetterShort`; one alert a day and the same letter and word once a rolling week, both marks
  (`claimMarkEvery`) that `tellDeals` gives back when the alert reached nobody: `notifyPlayers`
  reports whom it reached through `onReached`). Payday and the deal alert are
  opt-in (`KIND_INFO[kind].on` is false). **One email a week** (`digest.ts`,
  `reminder_prefs.email_cadence`): a player's choice, in place of the EMAILS of `DIGESTED_KINDS`
  (daily, payday, deal); every email sender asks `prefs.emailsNow(account, kind)`, and a new kind
  that can come every day joins `DIGESTED_KINDS`. Hunger and a jackpot win never wait for it. It
  goes out in the keeper's `notify` job on a week's first day, after `payout`. New sends hang on keeper jobs that
  already run: a new job name never runs where `KEEPER_JOBS` is set.
  **A choice per kind** (decisions.md #47; `lib/notify/kinds.ts` pure, `lib/db/reminderPrefs.ts`, table
  `reminder_prefs`, migration 0018, `/api/profile/reminders`, the profile's "What to tell me"
  card): a player's ACCOUNT chooses which kinds it gets, for every channel at once. Only what was
  CHANGED is stored; the rest follows `KIND_INFO[kind].on`, so a player who changes nothing gets
  what they got before. **Migration 0018 ran in production (the Sepolia build) on 2026-11-26**
  (both tables checked with a read-only query: `migrate` can say "applied" and skip one), so the
  choices save, the new email kinds send, and the weekly email can be chosen. **Every sender asks `loadPrefs()` first**: a missing table is the defaults
  (the migration hasn't run), but a FAILED read is `known: false` and that pass sends nothing,
  because someone may have turned the kind off. A new kind is added to `REMINDER_KINDS` with its
  default (off, if it would be another daily message) and its sender asks the book. `reminder_marks`
  (same migration) is the send-once mark for any kind that has no column of its own.
  **A sale tells its seller** (decisions.md #45; `lib/notify/sold.ts`): a receipt hung on the sales
  recorder (`recordNewSales` hands a new row to the one caller that inserted it), sent by the
  Market's sales route after it answers (`lib/afterResponse.ts`) and by the keeper's `fees` job, to
  Farcaster or else the seller's browsers, and by email to a seller who keeps email on
  (`emailSold`). Recent sales only (`SOLD_TELL_WINDOW_MS`, 30 h: a backfill tells nobody, and it must
  stay wider than the keeper's daily cadence), one message per seller for a transaction's sales,
  the id per FILL (`sold-<tx>-<log index>`: a letter listing fills in parts). A row is new only
  ONCE: the reader hands rows out as it records them (`catchUpSales({ onNew })`), its callers
  start the send at once (never at the end of a pass), and a dry keeper run reads none.
  **A public route never imports a sender at its top** (each throws at import when armed without
  its keys): import it at the moment of use, inside a catch, as the sales and subscribe routes do.
  A browser's first subscribe gets one "Reminders are on" push (`remindersOn`), the channel's
  end-to-end proof. The switch-on order is in `docs/web3-runtime-plan.md` (keys first, flag last).
  **Browser push** reaches wallet-only web players: `webPush.ts` (VAPID sender, its OWN switch
  `WEB_PUSH_ENABLED`, same three guards; prunes 404/410 endpoints), `webPushSubscription.ts`
  (validation: the endpoint must be a known push-service host, or the route is an SSRF hole),
  `src/lib/db/webPush.ts` + table `web_push_subscriptions` (one row per browser, keyed by wallet,
  ≤5 per wallet; a full wallet REFUSES a new browser, never evicts, since subscribing is unsigned), `/api/push/{subscribe,unsubscribe}`, `public/sw.js` (push + click only, no
  `fetch` handler), `useWebPush.ts` + `ReminderToggle.tsx` (More, and Home's hunger card). The
  `triggers.ts` `webPush*` helpers skip anyone Farcaster already reaches. iPhone needs the Home
  Screen app (`src/app/manifest.ts`). Dark without `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (no toggle
  without it, nor in the mock game) and `WEB_PUSH_ENABLED=true` in production (no sends without it).
  **Both set 2026-11-26.** A failed turn-on says which step failed and shows the browser's own
  words (`enableFailure` in `webPushSubscription.ts`, pure, tested): the first real tap failed in
  the browser's own `pushManager.subscribe`, before any request to us, behind a generic "try
  again". Headless Chrome can't reproduce it (it refuses every push subscription); the request log
  (`npx vercel logs requests`) shows whether a POST to `/api/push/subscribe` ever arrived.
  **Proven end to end on 2026-11-26:** a real Firefox subscription on the live origin, stored
  through the live route under a made-up wallet, got production's "Reminders are on" and the live
  service worker showed it (headless Firefox with `dom.push.connection.enabled` and
  `dom.push.serverURL` set does real pushes; headless Chrome does none). The same day the owner's
  Brave failed twice over: `pushManager.subscribe` threw "push service error" until he turned on
  "Use Google services for push messaging", and then Google's push service answered **410** to the
  confirmation, twice, four seconds apart, for a subscription Brave had just made. So: the sender
  logs the status and the HOST of every push that didn't go out (never the endpoint); the
  confirmation (`lib/notify/confirmPush.ts`) drops a new row only after a second "gone"; and **the
  subscribe route WAITS for the confirmation** and answers 502 `push_refused` when it is refused,
  so "Reminders are on" means a reminder reached that browser. A browser whose row a LATER send
  drops still says "on" until its own subscription ends: nothing reconciles that yet. The VAPID pair's only copy outside Vercel is the gitignored
  `.env.vapid.local` in the owner's checkout: never make a new pair, which orphans every subscribed
  browser.
  **Profile** (`sheets/ProfileSheet.tsx`, opened by the header picture; the balance pill keeps
  "Your $WORD"). **Grouped by the question a player brings** (decisions.md #68; starl3xx,
  2026-11-28: "this is good to merge in-game"): You (picture, name, wallet, where the name comes
  from, badges), Accounts (the free letters' line, then Farcaster, X, Coinbase), Wallets (the game
  wallet first, ONE line of `gameWalletAdvice`, Link another wallet, Disconnect this wallet,
  caretakers folded), Reminders ("How to reach me": this browser, email with how often under it,
  Telegram, Farcaster; then "What to tell me"), and This device (sound, the picture stamp), in
  `components/game/profile/` with one row shape (`parts.tsx`: `Section` with the anchor
  `profile-<id>`, `Row`, `Quiet`, `Done`): parts are ruled apart, never boxed. A wide dialog in two
  columns from lg. A link names a part with `focus` ("reminders", "wallets", "move"; More's two
  "Set up in your profile" use "reminders"). **Move is offered only from a wallet that is not the
  game wallet** (or while none is chosen): to empty the game wallet, choose another first. Keep
  every key among the parts' rows distinct (three boxes once shared the wallet's address). "What
  to tell me" keeps its name: every reminder email's footer sends players to it. Linked accounts
  (Farcaster, Coinbase verification, X once switched on) give the free daily letter, and the name
  and picture, which come ONLY from a linked account (`useProfile`'s
  `resolveIdentity`: the player's choice, else Farcaster, else X). Edits need a wallet session:
  `lib/profile/session.ts` (a SIWE challenge with an HMAC nonce, checked for contract wallets too,
  then a 30-day HMAC token in the `x-lexigotchi-session` header, never a cookie, because a host
  frame drops third-party cookies), `/api/profile/{config,challenge,session,me}`, `lib/db/profiles.ts`
  + tables `profiles`, `x_link_states`, `email_codes` (migration 0006). Dark until
  `PROFILES_ENABLED=true` + `PROFILE_SESSION_SECRET` (32+ chars); a missing table answers
  `not_configured`. The email is never public; no X token is kept.
  **Link X** (`lib/profile/x.ts`): OAuth 2.0 + PKCE; `/api/x/start` (session → a single-use state row
  with the verifier → X's consent URL), `/api/x/callback` (exchange within X's 30 s, read
  /2/users/me once, drop the token; lands on `/play?x=…`, or a "go back to the game" page when a
  Farcaster host opened X in another browser), `/api/x/unlink`. One X account names one wallet: a
  new link moves it. `/api/world` merges each wallet's chosen face (`mergePublicFaces`). Dark until
  `X_CLIENT_ID` + `X_CLIENT_SECRET`; callbacks must match the console exactly (127.0.0.1 locally).
  **Linked wallets** (`lib/db/walletLinks.ts`, tables `wallet_links` + `wallet_link_codes`, migration
  0008): several wallets as one account, named by its first wallet (≤5). One bag, one profile (the
  profile routes act on `sessionAccountOf`, the session wallet's account), one free daily letter
  (`relatedDailyKeys` walks the account's wallets; the daily is always signed under a FID, X, or a
  Coinbase-verified wallet's own key, so linking never adds a letter). Link: the account's session
  makes a single-use code (`/api/profile/wallets/code`), the joining wallet signs a link message
  naming the account with the code as its nonce (`…/message`, then `…/link`; a sign-in message never
  passes for a link or the reverse). Refused: a wallet in another account or heading one, a full
  account, a wallet with its own X or email (nothing is merged). Unlink (`DELETE /api/profile/wallets`)
  waits for tomorrow on a day the account took its letter (`accountClaimedToday`, fails closed).
  Links are public (the public view carries `wallets`), like X. Every read treats a missing table as
  "no links". Letters stay in the wallet that holds them: only the connected wallet acts. **Move
  here** (`lib/onchain/move.ts`, `moveToWallet` in the game API): the HOLDING wallet sends its loose
  letters (one `safeBatchTransferFrom`, all 52 ids) and held words (`safeTransferFrom` each) to a
  wallet in its account, the account read fresh at click time (never from a link or stored value);
  staked words stay; it waits while a loose roll on a moved letter is open (`readOpenRolls`). Account
  wide: the leaderboard sums an account into one row (`buildLeaderboards(…, accountOf)`), and
  reminders resolve by account (`loadLinkMap` reads every link once; `accountFidLookup`; the daily
  cron uses `relatedDailyKeysMany`, the same walk the daily route refuses on). **"You" is the
  player, everywhere** (starl3xx, 2026-11-24: "everything should be profile-based"): read
  `usePlayerWallets()` (connected + Farcaster-verified + profile wallets) for any "yours", total, or
  list; name a single wallet only for a verb only that wallet can do (sign, cancel, fill, move).
  Server lists of players resolve faces with `playerFaces` (lib/profile/faces.ts). **Farcaster
  wallets join on their own** (`lib/profile/farcasterWallets.ts`, migration 0009 `via`/`fid`;
  `POST /api/profile/farcaster` once per page load with a wallet session or Quick Auth): a wallet
  joins when one FID verified it AND a seed (the first wallet or a signature link); Farcaster rows
  never vouch (no chaining), never merge accounts, prune only on a positive Neynar answer and never
  on a claimed day; one advisory lock serializes writes. The core link reads never select `via`/`fid`,
  so a database without 0009 still resolves accounts. **Game wallet** (`lib/db/gameWallet.ts`, table
  `game_wallets`, migration 0010; its own table because `getProfile` selects every profiles column):
  the wallet the player keeps everything in; a stored wallet that left the account reads as none.
  `gameWalletAdvice` (pure, tested) decides the notice on Today and the Bag (GameWalletNotice);
  its × hides it in this browser on both screens (`useHiddenWalletNotices`), one key per wallet it
  names (`adviceKeys`: kind, connected wallet, that wallet; never counts): it stays hidden with less
  to say (a named wallet emptied or unlinked) and returns only for a wallet it never named, and
  "none" (also said while holdings load) never clears one;
  `useWalletHoldings` reads each wallet's letters and $WORD; Move can carry $WORD (opt-in).
  **Caretakers** (contracts: `Staking.setCaretaker`, design `docs/linked-wallets-onchain.md`): a
  staker names its other wallets, which may feed, roll, and ascend its STAKED words (the caller pays;
  the free snack is the staker's profile's; commits name the staker; only the staker unstakes). Game words carry
  `care` (the connected wallet cares for the staker); word rolls and ascensions look up commits by the
  staker; the profile's Wallets part sets them per wallet (`readCaretakers`, `setCaretakerCalls`).
  **Free things, once per PROFILE** (`lib/db/freeClaims.ts`, table `free_claims`, migration 0013;
  starl3xx: "only one wallet per profile should get a free anything"): the free daily (kind "daily",
  per chain day) and the free pack (kind "pack", once) record the account and the key they sign
  under, first key wins, before signing; another key is refused unless the first voucher expired
  unused; a DB error refuses; no table = the onchain checks alone. daily-status adds the recorded key
  to its walk. **The free-letter policy** (decisions.md #21; `lib/freeLetters.ts` pure + tested,
  `lib/onchain/freeLedger.ts`, `lib/onchain/freeIdentity.ts`): every verified profile gets a free pack
  of 5 plus 10 free daily letters (params `freeLetters.freeDailyLimit`), all from one budget
  (`FREE_LETTER_BUDGET`, else params 30,000), and free grants stop at `freeStopClaimedFraction` 0.95
  of the dictionary claimed (`claimedWordCount`, the Claimed scan, cached 5 minutes). `free_claims`
  is the LEDGER (migration 0015: `letters`, `expires_at`, `used`): a grant counts from signing; once
  its voucher expires it is settled against the chain (`freePackClaimed` / `dailyUsed`), and an unused
  one gives its letters back and its day stops counting. Settle BEFORE reading the profile's own grant
  (a re-issue is only of a grant that still counts). **A FID counts only for a profile it belongs to**
  (`resolveFreeIdentity`): it verified one of the profile's wallets (Neynar; an outage counts), or the
  request carries that wallet's profile session (`x-lexigotchi-session`, sent by `openPostJson`).
  Otherwise the request falls through to the profile's X and Coinbase keys, then is refused
  `farcaster_wallet_unverified`. So every grant lives on the profile: no stranger can record on or hold
  someone else's letters, and nobody gets a second set under a key the profile never sees (Bugbot on
  #178 and #199; an `fid:` ledger with cross-wallet counting was tried and dropped for this). Both
  routes share `resolveFreeIdentity` (FID,
  then X, then Coinbase); the pack takes any `uint256` key, so no contract change. daily-status
  returns `dailyTaken`/`done`/`packTaken`/`stop`/`packStop`/`dictionaryFull` (GameApi
  `freeLetters`); the daily reminder skips finished profiles (`dailiesDone`) and everyone once free
  letters stop. A missing 0015 reads as "can't count" and those rules are skipped: run it at merge. **The free snack, once per profile** (live since Sepolia rehearsal #4, block 63,309,448):
  `Staking.feedWithSnack(ids, staker, profile, deadline, sig)` frees `ids[0]` when the signer vouched
  for (caller, staker, profile = the staker's account, UTC day) and `freeSnackDayPlusOne[profile]`
  isn't today; otherwise it pays, no revert. Plain `feed`/`feedMany` always pay. No database record:
  the onchain key is the cap. App: `POST /api/care/free-snack {wallet, staker}` signs it (no sign-in:
  the voucher is the caller's only), refusing `used_today` when the profile OR any of its wallets as
  a key used today (a wallet that joined after spending its own), and `try_again` on a DB error
  (`accountWalletsStrict` throws; `accountWallets` would read the staker as its own profile). The
  feed flows ask first and feed paid on null; approvals are always sized as if nothing were free.
  `accountClaimedToday` also holds Unlink and the Farcaster prune on a snack day.
  **The Market** (the `swap` view; decisions.md #30; `screens/MarketScreen.tsx`, `components/game/market/`,
  `lib/market/`): words AND letters sell for $WORD, 10% to `SaleFees`. Four parts behind one switch
  (Words, Letters, Sell, Sold), "Just sold" and the player's picks above. Both stores feed it through
  `g.market` (the practice store from a seeded stall, `market/practiceMarket.ts`).
  **The Letters shelf's line is one element a row** (`.mk-rule`; decisions.md #50, part 3): the row's first slot
  draws it 7 slots wide on a phone and 13 from md, so the grid's column counts are written twice, in
  `LettersBoard` and in globals.css (`tests/market-shelf.test.ts` holds them equal). A piece under each
  letter showed a tick or a gap at every join at pixel ratios 1.25 and 1.5.
  **Letters for sale** (`lib/onchain/letterSale.ts`, `/api/market/letters`, table `letter_listings`,
  migration 0017): one Seaport order offers `qty` of one letter id at a price each, PARTIAL_OPEN,
  filled k of qty with `fulfillAdvancedOrder` (`fulfillPartCalls`). **Every amount is a per-letter
  amount × qty** (the fee is split per letter, then multiplied): Seaport reverts a part whose share
  isn't whole, and the route refuses such an order (`uneven_price`) and any price that isn't whole
  $WORD. Letters have only approve-for-all, which never clears, so a stale order would fill again at
  its old price when the seller next held that letter: one live order per seller per letter
  (`cancel_first`), a relist cancels the old one in the same send (`prepareLetterListingCalls`,
  `GET ?stale=maker:letterId`), and Sell shows the seller every order of theirs, paused ones too
  (`GET ?mine=`). What a row offers now = the order's unsold part (`unsoldLetters` from
  `getOrderStatus`) capped by the seller's balance, shared across that seller's rows cheapest first
  (`lib/market/letterBoard.ts`). The board reads only the cheapest `BOOK_DEPTH` rows of each letter
  (`letterBookTops`, a window over the numeric price index), keeps the answer 8 s, and carries no
  orders: `GET ?order=<hash>` serves one when the player buys or cancels (words the same,
  `/api/swap/words?order=`). **Recent sales** (`lib/market/sales.ts`, `/api/market/sales`, table
  `market_sales`): read from the chain, never from a client: $WORD `Transfer`s into SaleFees find
  each sale's transaction, and Seaport's `OrderFulfilled` in it says what sold (`saleOfFill`, pure,
  tested). The cursor is a row in `shop_index` under the SaleFees address; the route catches up at
  most every 20 s (`?fresh=1` after a purchase: 3 s), and the keeper's `fees` job does too.
  **Prices and picks** (`lib/market/deals.ts`, pure, tested): `letterMakeCost` (a pack's share,
  plus the average rolls for UPPERCASE), `letterPriceIdeas`/`wordPriceIdeas` for the sell forms,
  `oneLetterShort` (words nobody owns that the player is one letter short of, counted by the
  Dictionary's rule: see "The Market and the Dictionary" below), and `pickDeals` (a
  letter that finishes a word first; one place always kept for a price ≥10% under its cost).
  **A purchase celebrates** (`sheets/CelebrateSheet` with `bought`: the word in its scene, what was
  paid, Stake, "See its card"; `sheets/BoughtLettersSheet`: the letters, and the claim of the word
  they newly finish, `newlySpellable`, in `oneLetterShort`'s order so a pick ends on its own word;
  "newly" is measured from `had`, what the wallet held before, and nothing is named until the bag
  shows `had + count`, nor while the world's owners load).
  Both stores open it with the reducer's `arrive` action, only once the purchase shows: a sheet
  already open stays, and a toast says it instead. Send any new "it arrived" moment through `arrive`.
  **The letter swap is retired**: `/api/swap/orders` POST answers 410, and its GET serves only a
  maker's own old offers, for Sell's Cancel. Proofs to rerun after touching any of this:
  `scripts/market-fork-check.ts` (the order against Seaport on an Anvil fork) and
  `scripts/market-routes-check.ts` (the routes against that fork and a throwaway local database;
  it refuses any database or RPC not on this machine). Each needs a fresh fork. Migration 0017 ran in
  production (the Sepolia build) on 2026-11-25; before it, `/api/market/letters` answers `open: false`
  and Sell says letters open shortly (`marketTables`, asked again every 30 s while a table is missing).
  **Words for sale** (decisions.md #18; `lib/onchain/wordSale.ts`, `/api/swap/words`, table
  `word_listings`, migration 0014): Seaport orders offering one Word for $WORD, 90% to the seller and
  10% (`params.market.wordSaleFee`, rounded up) to `SaleFees`, which the keeper's `fees` job flushes
  into the pool before `yield`. The route checks the SHAPE (`checkWordSaleOrder`: kind from content,
  fee ≥ 10% to SaleFees), the SIGNATURE (`verifyTypedData`, smart wallets too), ownership, a per-token
  approval, and the counter, and allows one live listing per word per seller (`cancel_first`). Rows
  that can't fill right now are hidden, not pruned: a signed order would fill again if the word came
  back approved, so listing again cancels them onchain in the same send as the approval
  (`prepareListingCalls`, `GET ?stale=maker:tokenId`). Buying approves exactly the price. Staked
  words can't be listed. Word state on the board is read live, never from the listing. A listed word is
  `useForSale()` (the board ∩ the bag): Next steps skip it (`nextSteps({ forSale })`), the Today stage
  shows it last in mood `forSale` ("…is for sale in the Market."), and its Bag card shows the price.
  The Bag's filters and sorts are `bagView.ts` (pure, tested), remembered per browser
  (`useStoredChoice`). **Cost to make** (`lib/wordCost.ts`, pure, tested; `WordValue.tsx`): the sell
  form and every listing show about what the word costs to build now at the live prices and average
  tries (letters at `pack ÷ 5 ÷ (26 × odds)`, so a pack's draws average its price; raises; the claim;
  each ascension stage reached), price ideas (`market/SellWord.tsx`, the one sell form, under an opened word and on the Market), what it would earn a day
  (`/api/world`'s `yieldToday`: today's pot and the keeper's summed `yieldWeight`, the same weight
  `yieldLeaves` uses), and whether the jackpot already drew it (`drawn`, from `WordRevealed`). **Wallets sign
  `walletTypedDataJson(order)`, never `JSON.stringify(orderTypedData(order))`:** eth-sig-util wallets
  read a missing `EIP712Domain` as empty and sign another digest (every MetaMask listing failed
  bad_signature until #187); viem fills it in, so a viem-signed test can't catch this.
  **The Shop** (decisions.md #22; one real item on Base Sepolia since 2026-11-27, the Outer Space scene: see "The Shop's scenes"): cosmetics for USDC on
  Base, `contracts/src/Shop.sol` (registry EMPTY at deploy; a sale sends 80% straight to the revenue
  wallet and swaps the rest to $WORD through `adapters/UniV4UsdcWordAdapter` into ROYALTY, in the same
  transaction; a failed swap waits in the Shop for `sweep`, which the keeper's `fees` job runs; the
  floor reads Letters' `packPrice` peg; the adapter and the peg change only through `proposeRoute` →
  `acceptRoute` after 2 days; no withdraw path, pinned by `tests/shop-abi.test.ts`). Registry: the
  `shop` block of `config/deployments*.json` (`shopAddress`/`usdcAddress`), NOT in `contracts`, so
  `isSuiteDeployed` never waits on it; the admin keeps `SUITE_KEYS` apart from `CONTRACT_KEYS` the
  same way. App: **SHOP_ENABLED** = `NEXT_PUBLIC_SHOP_ENABLED=true` AND a test network AND the Shop
  deployed (`lib/shop/rules.ts` `shopOn`; mainnet is off whatever the setting says); `/api/shop` (the
  registry + `shop_items` metadata), `screens/ShopScreen` (the `shop` view: a screen of its own since
  decisions.md #55, in the rail's Collect group and under More on a phone, no entry while off; one of
  the `PUBLIC_VIEWS`, so anyone can look), `buyShopItem` (batched approve + buy where `wallet_getCapabilities` answers, else a USDC
  permit, typed data WITH `EIP712Domain`, else approve, wait, buy; never sponsored until the CDP policy
  covers the Shop). An item shows only with a `shop_items` row; on a test network one without shows as
  a plain "Test item" card (a rule about networks, never a stored name). **Wardrobe** = table
  `wardrobe` (migration 0016), one row per `Purchased` (idempotent on chain, tx, log index), read by
  profile: `/api/shop/record` right after a buy, and `lib/shop/indexer.ts` `catchUp` (wardrobe reads,
  the keeper) from `shop_index`'s cursor, halving its range when an RPC refuses a wide `getLogs` (the
  public Base RPCs allow 200 blocks). **Picks are per profile** (`word_picks`, `lib/db/wordPicks.ts`,
  migration 0016 copies `word_scenes` in under each wallet's account; `kind` "scene" today, a slot
  for "costume"): `/api/scenes` still speaks wallets and maps them to profiles; before 0016 it falls
  back to `word_scenes`; the keeper clears picks off words that left the profile (staking and Move
  keep them). The Market says "Card faces, cases, and costumes stay with the seller" only while SHOP_ENABLED.
  **Test USDC** (Base Sepolia only): `MockUSDC` (Circle's permit domain "USD Coin" / "2", 6 decimals),
  25 a profile a UTC day through a signer voucher (`/api/faucet/usdc`, `usdcFaucetDigest`, the free
  snack's pattern), "Get test USDC" beside "Get test $WORD" (`TestFaucets`: Your $WORD and the $WORD
  page), and on the Shop's screen when a tester can't afford an item; it never shows as dollars. The
  Sepolia route is `MockUsdcWordAdapter` (the peg's rate; it mints test $WORD, so it needs no
  funding; its owner can `setBroken` to exercise a deferred swap). Admin: the Shop tab (revenue to
  date, $WORD to the pool, waiting USDC, sales per item, settings, the transaction builders;
  `/api/admin/shop`) and the System switch list. **Switched on in production (the Sepolia build) by
  #208**, with `NEXT_PUBLIC_SHOP_ENABLED=true` in Vercel Production; unset it and merge to hide it.
  **The email's look is the card's** (decisions.md #47; `layout` in `lib/notify/email.ts`): the card's
  paper, a rule and a dotted line for the frame, the game's lockup, facts as a ledger
  (`reminderEmail(..., facts)`), one ink button; tables and inline styles, ONE picture (the lockup,
  decisions.md #56 part 2: a file the site serves, `public/brand/lockup-email.png`, with the card's
  paper in it, its size given, and the name as its alt text lettered as the old header was), font stacks
  only, "light only". A new email kind uses `reminderEmail`, asks the choices, and takes its
  send-once mark first (`lib/db/reminderMarks.ts` `claimMark`, released if the send fails; no mark
  table = no send).
  **Email** (`lib/notify/email.ts`, Resend REST, no SDK; a User-Agent is required): a 6-digit code
  (HMAC stored, 10 min, 5 tries, 5 codes an hour per wallet) confirms the address
  (`/api/profile/email{,/verify}`), then hunger (keeper), daily-letter (notify-daily cron), and
  jackpot-win reminders go by email to opted-in wallets, each with RFC 8058 one-click unsubscribe
  (`/api/email/unsubscribe`, an HMAC of the wallet; GET shows a button, POST unsubscribes). The
  address is never public or logged. Dark until `EMAIL_ENABLED=true` + `RESEND_API_KEY` +
  `EMAIL_FROM`. Switched on in production 2026-11-24 with profiles and X; the landing page reads
  `xEnabled()`/`emailEnabled()` on the server, so its X door and "email optional" copy follow the
  switches, while `docs-site/` describes them as on.
- **Letter draws are sticky** (`src/lib/onchain/stickyDraw.ts` + table `letter_draws`): the first draw
  served for a pack commit (`c:<letters>:<commitId>`, the Letters address lowercased) or an identity's
  daily (`d:<key>:<day>`) is served again while it can still be minted. Every draw's HMAC also names
  the issuing contract (`signer.ts`): commit ids restart on a redeploy, and old outcomes are public. A draw depends on which letters are uncapped, so without this a
  cap-out could hand one unrevealed commit two valid signed draws. `/api/mint/reveal` and the
  free-daily bundle share the daily key. Fails open (plain draw) on a DB outage, so paid commits
  stay revealable.
- `src/lib/{redis,ratelimit}.ts` → Upstash Redis sliding-window rate limits on the campaign routes,
  keyed by the verified FID (applied after auth). **Fails open** if Upstash is unset/unreachable.
  Creds resolve from `KV_REST_API_*` / `UPSTASH_REDIS_REST_*` / Vercel's prefixed `lexigotchi_KV_*`.
- `src/app/api/cron/reconcile-campaign` (hourly via `vercel.json`; auth `CRON_SECRET`, fails closed in
  prod) → re-runs `verify-cast` for recent share-attempters whose proof missed the Neynar-lag window
  (`reconcileShares` in `queries.ts`, gated by `users.share_attempted_at`, set on a verify-cast miss).
  The campaign's eligibility backstop so nobody who shared is dropped.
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
- `src/components/game/TileCharacter.tsx` → the vaudeville tile rig for all 52 characters (both cases + gild stages); its shapes are numbers in `tileShapes.ts`, which the share card's Satori letter (`src/app/_og/tile.tsx`) draws from too, so change a shape there, once (decisions.md #28).
  **The drawing is four stacked `<svg>` layers (floor, legs, body, top), and a loop goes on a LAYER, never on a shape inside one.** A transform inside an `<svg>` makes WebKit (every iPhone browser and mini-app host) redraw the whole letter each frame: one word at rest cost 47% of a core that way and 6.5% on layers. The loops are the `tc-*` keyframes in `tailwind.config.ts`, with distances in the drawing's units through `--ux` / `--uy`. Anything inside a layer moves in a MOMENT (a blink, a glance, a twinkle: `useWordLife`, one timer for a word; the classes are in globals.css), never forever. A sleeping (hungry) letter's three z's are a layer each for that reason: looping inside the top layer they cost 44% of a core on Today, where a hungry word shows first, and 5% as layers. A nervous (rolling) letter's two beads of sweat are a layer each too (a bead's point is at its bottom, toward the tile, and its round end leads: starl3xx, 2026-11-27, "so it looks like its coming from the tile, not from above"): five letters wait together in the ascend sheet, and the beads inside their top layers were 27 of a nervous word's 45 points (about 20% as layers). The peeking eye stays inside the body layer: it swaps in steps and costs nothing. `tests/tile-character.test.tsx` holds the rule. **A tile's size never changes in an animation** (decisions.md #48; starl3xx: "it breaks the character illusion"): a letter is moved and turned, never scaled, by its loops, by a press, or by a box around it as it arrives (`animate-drop`, never `animate-pop`, on anything with a letter in it). The legs may stretch (that keeps the feet down), and a card may lift as it turns. `tests/tile-size.test.tsx` holds it, and makes every new `tc*` loop be sorted as body, legs, or off the tile. **A cheering letter's confetti is sixteen small drawings of their own** (`Confetti`: each piece an `<svg>` its own size, placed by percent over the letter, its fall in percent of its own box): looping inside the top layer they cost a cheering word 47% of a core in WebKit, and 13% this way. A whole-letter layer for each piece would keep sixteen letters' worth of store: never make an off-the-tile piece a full-size layer when there are many. **The cards' style is called "neo-Victorian engraving illustration" or "vintage ornamental illustration", and no artist's name is ever written** (starl3xx, 2026-11-26): not in the docs, the code, a comment, a test, a pull request, or a page. **What is on a letter is flat and colourful; what is around a letter is drawn like the cards** (the same decision): the ground shadow is ruled lines (`tileShapes`, `SHADOW_LINES`, shared with the share letter; on a face where the word stands on a crest it stops at the line the shoes rest on: "Curved ground" below), the rack on a card's back is ruled line work in the material's line colour (`lib/cardArt/rack`, one set of shapes for the game and the server's picture), the table under a card in a link picture is engraved (`lib/cardArt/table`), the shadow under the video's card is ruled lines (the shader in `loop/loopRenderer`), the glow behind a Legendary or Mythic tile is an engraved halo of fine rays (`tileShapes` `haloPath`, 3 units off whatever the tile wears and never past 28, so two letters' halos never cross in a word), confetti is engraved in ink and gold, the ascend sheet's rays are an engraved picture (`lib/cardArt/glory`, turned as one element), and a raised letter's rays are an engraved "glory" on a layer of their own, cut off at the ground by a box that stands still (turning inside the floor's drawing, the old star cost 11% to 20% of a core in WebKit; under 2% now). **The gilding** (the same decision, part 2; shapes in `tileShapes`): slim rings (`GILD`: 8 to 13.5 units outside the blue border; the ring says gilded, doubled from Gilded 4, and foil at Holographic, and no longer counts the stage), black diamond pips (solid ink where earned at every stage, Holographic too; a faint outline where not; no plate), and laurels from Gilded 4 on a whole character. **An UPPERCASE letter with legs draws its rings on a layer of their own under the legs** (floor, rings, legs, body), so the legs come over the gilding as the arms do; the owner ruled out any shortcut ("has to be a layer in front of the gilding"). Measured alone, the layer costs about nothing in WebKit. `tests/gilding.test.tsx` holds all four. In a word the letters hold hands (`linkLeft` / `linkRight`: one clasp a pair, drawn by the letter on the right, on the still top layer) and each leans up to 2° (`leanFor`). `flat` draws one `<svg>` for a picture in a single file (`scripts/docs-art.tsx`). On the Today stage the word perks up and looks at the pointer (`.tc-perks`): no glow (a `filter` over moving drawings is redone every frame). **A card's letters watch the mouse, a standing rule** (decisions.md #79; starl3xx, 2026-11-28: "make sure this is saved as a rule moving forward so that it never gets dropped or lost again"): every card a person looks at passes SceneFrame's `watch` (the Today stage looks by `onWord`). Outside the game: the landing page's hero, a word's share page, the collab pitch page, a token's live card. In the game (part 2: "they should, if the card is big enough; whatever you decide that threshold should be"): an opened word, the face picker, a celebration, a Shop item or a gift on a word, the jackpot winner. A large word standing alone does the same with TileWord's `watch` (HEYOO on the landing and collab pages, a claimed word's celebration). Only the eyes, only while a mouse is over the letters, and only on letters at least `GAZE_MIN_TILE_PX` (44 px) wide, where a pupil can move a whole pixel: that size is ONE rule, in `useGaze`, for every watcher. A thumbnail (`small`) and a still card (`animated={false}`) don't watch. `tests/watching-cards.test.ts` fails on any card in the app without it. Never remove `watch` from one of them, and give a new card it.
- `src/components/game/` → the playable mini app: `GameApp.tsx` (shell), `state.tsx` (mock store +
  reducer + seeded RNG), `Providers.tsx` (`MiniAppHost` + wagmi + RainbowKit; the
  connect modal is themed in `walletTheme.ts`). **A Farcaster host is one that answers**
  (`lib/miniAppHost.ts`): React Native wallet browsers (Rainbow, MetaMask Mobile) have the same
  `window.ReactNativeWebView` the SDK uses to reach the Farcaster and Base apps, but nobody answers
  there, and Neynar's MiniAppProvider rendered nothing while it waited, so /play was blank
  (2026-11-25). `MiniAppHost` waits 1 s, then plays as the web; a late answer still switches to the
  host. It mounts Neynar's provider only in a host, so read `useMiniApp()` from `./MiniAppHost`,
  never from `@neynar/react` (that one throws on the web). The Farcaster wallet connector has no
  provider outside a host (`farcasterWhereHosted`), or wagmi's reconnect waits on it forever.
  **A wallet on a network the screen can't use** gets `WalletNetworkNotice` above every screen
  (`lib/onchain/walletNetwork.ts`: the game's network, Base Sepolia now and Base at launch; on the
  $WORD page, whose swap is on Base mainnet, Base or the game's; the Market is the game's). Its Switch runs sendCalls' `ensureChain` (wagmi's `switchChain`
  never returns from a wallet that stays put); its Disconnect is wagmi's. RainbowKit's account
  modal, which held the only Disconnect, isn't offered on a network RainbowKit doesn't know, so
  Rainbow's browser on Base had no way out (2026-11-25). Disconnect also sits under the profile's
  Wallets ("Disconnect this wallet") and in Your $WORD. Known gap: RainbowKit asks for the switch during connect, and a wallet
  that accepts it and stays put never finishes connecting (wagmi waits for a change event).
  `ConnectPanel.tsx` (the web front door: wallet required,
  via the RainbowKit modal or "Sign in with Coinbase Wallet" in `SignInWithCoinbaseWallet.tsx`, our own button for the Base Account connector under Coinbase's new name, decisions.md #13; Farcaster an optional
  link — decisions.md #9), `useViewer.ts` (FID/identity),
  `useShare.ts` (`usePostToX` first, then composeCast), `screens/`, `sheets/` (incl. `BalanceSheet.tsx` and `CheatSheet.tsx`: the core loop on one screen, behind the rail's "Cheat sheet" on desktop and the header's "?" on phones; the docs and the intro replay are one tap inside it). The old in-game FAQ is gone: the player docs at lexigotchi.fun/docs (`docs-site/`) replace it, opened with `useOpenUrl` (`useShare.ts`; `DOCS_URL` in `site.ts`) so a mini-app host keeps the game.
- `/api/word` + `WordScreen` → the in-game **$WORD** page (rail: "$WORD universe", above LHAW): the
  real token on Base mainnet whatever NETWORK is (`lib/onchain/mainnet.ts`). Price and market cap from
  the app's oracle (one price source per page), supply and both kinds of burn (`lib/wordStats.ts`:
  destroyed = 100B minted − totalSupply; the dead address holds LHAW's old V2 "burns"), the deepest
  pool from GeckoTerminal (its token-level `total_reserve_in_usd` is only the $WORD side; the pool's
  `reserve_in_usd` is both), and LHAW's staked total and burn counter. `useBuyWord` is the shared Buy.
  **Swap** (`SwapCard`, web only; Farcaster uses the host's swapToken): KyberSwap quotes and calldata
  via `/api/swap/{quote,build,balances}` with the rules in `lib/swap/kyber.ts` (ETH/USDC ⇄ $WORD
  only, router pinned to `KYBER_ROUTER` and refused otherwise, recipient = sender, exact-amount
  approvals, no paymaster). Sent through `sendCallsAttributed(..., { network: BASE, sponsored: false })`
  so it carries the builder suffix and must be on Base mainnet even on a testnet build.
- `/api/lhaw` + `LhawScreen` → the in-game **Let's Have A Word!** page (rail: "$WORD universe"): LHAW's
  live round, last round, rounds played, and $WORD supply, read server-side from LHAW's public API
  (cached a minute), plus how to play (from LHAW's FAQ.md; keep in step if LHAW changes a rule).
  It, the Leaderboard, the Dictionary, More, and the Shop are `PUBLIC_VIEWS` in GameApp: no wallet needed.
- **The Dictionary** (decisions.md #31; `screens/DictionaryScreen.tsx`, `useDictionary.ts`): each
  word is a card (flat `MiniTiles`, never the rig: 80 words a page) showing the word as it would
  be claimed, with a dashed slot for a letter the player lacks, and one line: "You can spell it",
  "Needs a q", or who has it. **That line is a promise** (`lib/wordNeed.ts`, pure, tested against
  Spell's `canSpell` for every word): only the connected wallet's letters count (`mineLower` /
  `mineUpper`, as on Spell), a linked wallet's letter is "away" (move it, don't mint it), doubles
  count, and nothing is counted until the owners are known (`ownersKnown`) or for a player with no
  letters. A word someone else holds and isn't selling is faded; unclaimed and for-sale words are
  not. A tap opens `sheets/LookupSheet` (sheet kind `lookup`): the letter characters, still, with a
  slot per missing letter, what's needed, how to get it, and the word's facts; the player's own
  words open their card. **It claims nothing:** "Spell X" queues the word (`spellHandoff.ts`) and
  navigates to Spell, which loads it on the rack. "Mint a pack" hides when the chain says the
  letter is minted out (`readLetterSupply`, read by the sheet). "Closest first" and the quick
  filters are `lib/dictionaryList.ts` (pure, tested; "Can spell" is exactly Spell's list).
  **The Market and the Dictionary think alike** (decisions.md #32). (1) *One rule* for "this
  letter finishes this word": `lib/wordNeed` `finishingLetter` (exactly one letter held nowhere,
  nothing to move). The Market's picks (`oneLetterShort`), the Dictionary's "Only needs a q" filter
  (`listDictionary`'s `letter`), and the word view's "would also finish" (`finishedBy`) all read
  it, so the Market's "and 45 more words" is the number of cards its link shows; tests hold them
  equal. Never count the connected wallet alone: a letter in a linked wallet is a move, and the
  Market once offered to sell it. (2) *One wording*: `finishTokens` ("An x finishes UNBOX"; "One
  more o…" only when one is held). (3) *One word view*: any word in a list opens with
  `useOpenWord` (the player's own → its card, any other → `LookupSheet`), and a word for sale is
  bought there (Buy closes the sheet; no Buy without a wallet or on the player's own listing).
  (4) *A listed word has an owner, its seller* (`lib/dictionaryList` `entryStatus`, pure, tested;
  `useDictionary` `statusOf`): the board is live and the world read is a minute old, and the
  practice stall's sellers are in no world read. Spell filters with the same `statusOf`
  (`isTaken`), which is what keeps "Can spell" exactly Spell's list: never test `owners[w]` alone.
  **Both can show one set** (decisions.md #70; `SetChips`, `sets.ts` `filterSets`): Spell
  released sets, the Dictionary revealed ones too, whose words are the ONLY held words its list
  shows (under that set's own chip, never counted as open). Spell's search is `spellList` (pure):
  it narrows the list only, and a whole word it can't find says why.
  Today's next steps and the bought-letters sheet read `useTakenWords`, which counts the board's
  words too. Every list that names "the word a letter finishes" sorts with `rarestFirst`
  (lib/market/deals), or two screens name different words for one letter.
  (5) *Links are state*: `nav(view, section)` with `letter:q` (the Market's Letters shelf, q's
  sellers open), `needs:q` (the Dictionary on the words a q finishes), `words`, `letters`; read
  the letter with `sectionLetter` (state.tsx). Not a take-once handoff like `spellHandoff`: the
  word view can be open on the screen the link points at. A screen that acts on a section keys
  its effect on `state.navSeq` too, or the same link followed twice does nothing. Rarity chips read rarest first on Spell,
  the Dictionary, and the Market. Two chip shapes remain (the Dictionary's and Spell's pill; the
  Bag's and the Market's taller press chip): one chip for all four is its own change.
- `src/lib/world.ts` + `/api/world` → **the shared world** for the Leaderboard and the Dictionary's
  owners: every claimed word's beneficial owner (the keeper's scan), each wallet's loose letters
  rebuilt from the Letters transfer events (the game's own contracts excluded), jackpot wins
  (`JackpotWon`), and Farcaster names and pictures by address (`profilesByAddress`). Cached for a
  minute in memory and at the edge; it reads every event since deploy, so it moves to the indexer
  later (decisions.md #10). Client: `useWorld()` / `useMyWallets()` / `PlayerChip`.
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
- `src/lib/showcase.ts` + `src/app/s/[text]/` → **Word shares, X first** (decisions.md #13; still named "showcase" in the code, though the Showcase screen folded into the word cards): a
  share links to `/s/<word>?scene=<id>` (the case in the path is each tile's case), whose `og:image`
  is `/s/<word>/card`: the word's card on a dark table (1200×630 for X; `?ratio=3x2` for the
  `fc:miniapp` embed; `?face=1` is the card's front alone, 1200×675, which the share video turns
  over). **A link with no `scene` means the Stage** (`LINK_DEFAULT_SCENE`: links made before the stock
  card existed are posted for good), so every other scene is named in its link, the stock card too
  (`parseLinkScene`). The ribbon's number on the picture is the chain's (`lib/onchain/cardNumbers`),
  never the link's. **The letters on every picture wear the word's gilding, and the stage is the chain's too** (decisions.md #48; `lib/onchain/cardLevel`). A link and every picture's address name the stage (`g`), only so that they change when the stage does (X and Farcaster keep a picture by its address for good): nothing in the query is drawn, and `cardPictureCache` keeps a picture for long only when its address names the stage it shows. Pass the stage to `showcaseUrl` / `showcaseCardPath` / `showcaseFacePath` / `showcaseBackPath` wherever the game knows it. Its lettering is the card's serif, Source Serif 4, as in the game (`public/fonts/sourceserif4-bold.ttf`, SIL Open Font License beside it):
  the server has no fonts, so each picture route loads that file. **Only the player's
  own words** (decisions.md #15): the page and card draw dictionary words only (`parseShowcase`), plus
  `HOUSE_CARDS` (the Telegram HEYOO welcome); anything else is a 404, so a link can't put free text
  on the game's card. **Raise `CARD_LOOK` (lib/showcase.ts) whenever the card picture's look changes**
  (the letters, a scene, the frame): it is the `v` in every card picture's address, and the picture
  is cached for a day in browsers, a week at the edge, and for good by X and Farcaster. Without it
  the share video drew the old letters for a day after #215. **X's composer shows no card for a link X hasn't read yet** (tested 2026-11-24:
  a never-posted link with a fast static image showed none either; a second paste later did). It is
  not our card's speed, so Share (under an opened word's card, `cards/WordSheetCard.tsx`) says "X adds the picture once it reads the link." **Save
  image** (`useSaveImage` in `useShare.ts`, the same-origin `showcaseCardPath`) keeps the X card: the
  share sheet on phones (bytes fetched ahead, since iOS opens the sheet only from the tap itself), a
  download on computers, the browser (press and hold) in a host with no share sheet.
- **The Shop is a screen with categories** (decisions.md #55; starl3xx, 2026-11-27: "the Shop should be
  its own tab instead of a popup, since we'll eventually add more things and categories (card faces
  and accessories for now)"). `screens/ShopScreen.tsx` is the old sheet's body with its guards kept
  (nothing listed while `metaKnown` is false; a face sold only on a positive "you don't have it").
  The categories are a pure rule (`lib/shop/rules`: `SHOP_CATEGORIES`, `categoryOf`, `byCategory`,
  tested): kind `scene` is Card faces, everything else (a case, a costume) is Accessories, and the
  test network's placeholder is in neither (it sits under "Try paying"; Base Sepolia's own, item 1,
  is switched off since 2026-11-27 with the owner's word, so that section shows only if an item is
  ever listed again with no `shop_items` row). A NEW kind needs its
  category chosen in `categoryOf`. One switch for the categories, as the Market has for its parts;
  a link lands on one with `nav("shop", "faces")` (the face picker's tile for a face on sale) or
  `nav("shop", "accessories")` (an opened word's Case button). There is no `shop` sheet any more:
  `nav` closes whatever sheet the link was in. On a phone the Shop is under More (the bottom bar
  has no free place: my reading). **A limited edition** is an item with a supply limit
  (`Shop.maxSupply`, set with `addItem` or later with `updateItem`, which RESENDS the price and
  the dates with it): its card says "Limited edition of 25. 24 left." (`edition`, `editionLine`),
  the contract refuses a purchase past it (`SoldOut`), and the picker stops offering a sold-out
  face. Three things the words never promise: the owner can raise a limit later, the limit counts
  purchases and not players (the game sells a face once to a profile; the contract would sell it
  twice), and a sold-out item stays with everyone who has it. The player docs have a Shop page
  (`docs-site/shop.mdx`): when an accessory is listed, its "None are in the Shop yet" goes.
  **An item opens** (the same decision; starl3xx: "I should be able to click items and see more
  info about them, see them at higher size, etc"): one tap on its card opens
  `sheets/ShopItemSheet` (sheet kind `shopItem`, a `wide` dialog on a computer): the thing large,
  "Look closer" (twice the width in a box that pans: a cut, never an animated scale), a card face
  shown on any of the player's own words (a preview: it saves nothing, and with no words the face
  shows alone), its facts, the card's own Buy, and "Put it on WORD" for a face they have.
  **Whether a thing sells is ONE rule** (`lib/shop/offer` `buyOffer`, tested), drawn by ONE
  component (`shop/ShopBuy`) and read from ONE place (`useShopView`): never give a new surface a
  Buy ladder of its own, and never start a purchase but through `useShopBuy`, which tells every
  Buy on the page that one is in flight (the view can be closed mid-purchase). The view reads the
  item live by id, and an item that has gone says so: it never falls back to a placeholder card.
  The face picker's tile for a face on sale opens that item, on the word being dressed
  (`nav("shop", "faces")`, then `openSheet`: `nav` closes the picker first).
- **A card's words: front, face, back** (decisions.md #54; starl3xx, 2026-11-27: "the *front* of the
  card is its front regardless of the scene/face... the *face* (not scene) is the background on the
  front of the card. the back is the back"). The FRONT is the side with the word on it, whatever it
  wears. The FACE (a "card face" where the sentence needs it) is the picture on the front, behind
  the word: the thing a player picks, unlocks, or buys. The BACK is the back. Every surface a player
  reads says so, and `tests/copy-rules.test.ts` fails on "scene" in the app and the player docs.
  The two stock faces are "Stock (light)" and "Stock (dark)" in the picker (the owner's names,
  2026-11-27), and a sentence a player reads names them the same way ("its new owner gets it on
  Stock (light)"). **The code still
  says "scene" for a face** (`SceneId`, `lib/scenes.ts`, `SceneFrame`, `useWordScene`, the `scene`
  sheet, and these notes below), and so does everything stored or posted, which can never change:
  `?scene=` in share links, kind `scene` in `shop_items` and `word_picks`, `/api/scenes`, the
  `lexigotchi:scene:` key in a browser. **Two older code names use "face" for something else:**
  `?face=1` and `showcaseFacePath` are the card's FRONT alone, and `playerFaces` /
  `mergePublicFaces` are a player's name and picture. "Face down" (the jackpot's secret card)
  stays: it is plain English for a card lying on its front. Never write a new player-facing
  "scene", and name a new thing in code by the player's word.
- **Scenes and the card's front** (decisions.md #15 and #34; `src/lib/scenes.ts` = the list and the
  unlock; `src/lib/cardArt/` = the pictures; `src/components/scenes/`): a word's card front is
  `SceneFrame` (`TodayStage` → `SceneCard` → `SceneFrame`, 16:9; also the Bag, the scene sheet, the
  purchase celebration, the share page). **A card's corner is 2.6% of its width, everywhere** (decisions.md #48; `lib/cardArt/looks` `CARD_CORNER` says where the number comes from): in the game, `--card-r` / `.card-corner` (two percentages of the box itself, so no container is needed); in the server's pictures and the video's shader, `CARD_CORNER`. Anything that clips a card takes it, never a pixel radius or a `rounded-*` class, and the back's frame lines run parallel to it (`tests/card-corner.test.ts`). **A card that stands on the page takes `.card-stand` for its block shadow, never a `box-shadow` or `shadow-[…]` of its own** (decisions.md #50). A `box-shadow` is hollow under the box that casts it, and Today's card leans toward the pointer: its edge pulled in and the page showed between the card and the shadow ("two borders, one for the card and one underneath it"). `.card-stand` puts a SOLID shadow under the card, a shape of its own (the card's size and corner, moved 4 and 5 px), and makes it hollow only while the card turns over (`.is-flipping`), when a solid shape would stand as a dark slab. So everything on a `.card-stand` must be opaque to its edge, and the class goes on a box of its own around the card: never on one that clips or carries the border (`tests/card-stand.test.ts`). **To judge a report about the card, put the pointer where the player's was:** my first fix (#272) looked at the card at rest and closed a corner hairline, which was not what the owner saw. `.cel` boxes and buttons still use a `box-shadow` (none of them leans): not changed yet. **`.press` goes only on a box with an edge** (a cel, a border, or a shadow of its own): its lift and block shadow on a bare row stood alone as a black corner (decisions.md #62). A row or a faint outline answers the pointer with a tint, as the rail's items do (`tests/press-box.test.ts`). The ink outline stays the game's own 3 px (2 px on a thumbnail). **The card is an object:** its own paper, the scene's art in
  a window, a frame in the rarity's ink with the rarity's mark in its corners, and a ribbon ("one of
  one", the card's number from `cards/useCardNumber` and `/api/words/numbers`, the rarity; no ribbon
  on a `small` card). **The ribbon is ONE piece, and its marks stand on the lettering's baseline** (decisions.md #81; starl3xx, 2026-11-28; globals.css from "The ribbon's measures", `SceneFrame`'s `fold`, and the server's `ribbonMeasures` in `app/_og/wordCard.tsx`): the band turns back into each flag at a FOLD (a dark triangle with no outline of its own; a child of `.cf-ribbon` BESIDE the band, never inside it, where the diamonds' rule would size and turn it), its corners are a little round, and a gap is ALWAYS left under the flags (`--rb-g`, never under 0.3% of the card's width: "the flags under the ribbon should *always* be slightly higher than the card's border, in every size"). The band is slimmer by exactly what it was raised, so its top edge is where it was and no face lost room under it. The diamonds are ONE grey on every card (`RIBBON_DIAMOND`, graphite `#3a3734`, `--cf-diamond`): the rarity's ink is for the lettering, and a `CardLook` has no `accent` any more (only a collab look has one, for the line round its seal). **A small mark is lined up with lettering from the BASELINE, by the capitals' height, never centred on the text's box:** a browser rounds a font's box to whole pixels (the diamonds sat 0.9 px low on a card 610 px wide and 0.45 px high on one 352 px wide). `--rb-cap` is half the capitals' height, and each diamond and the rarity's mark is moved from the baseline to the capitals' middle. **The server's renderer rounds each line's BASELINE to a whole pixel**, so there a mark is placed by `ribbonCapsMiddle(line, size)` and drawn inside an SVG of its own (a layout position is whole pixels; a shape inside an SVG is not). `tests/card-ribbon.test.tsx` holds the rules, and `tests/card-ribbon-picture.test.ts` draws a real picture and measures it by colour. **Words are only ever set in Söhne** (starl3xx, 2026-11-25): the card's serif
  (`--font-card`: **Source Serif 4, shipped**, the same face for every player and on the server's pictures: decisions.md #52; `public/fonts/sourceserif4-*`, two variable web files for the game and one plain bold file for the picture routes, named once in `app/_og/wordCard.tsx` as `CARD_SERIF` / `CARD_SERIF_FILE`; `tests/card-serif.test.ts`) letters what a card says
  ABOUT a word, never the word. **Scenes, and who has which** (decisions.md #81, the owner's plan of 2026-11-28; `lib/scenes.ts` is the rule, pure and tested): every word starts on the stock card (`DEFAULT_SCENE`:
  grey, the rarity as an overtone), and every player has it and the dark stock face (`FREE_SCENES`). **The Stage and the Bookshelf open at 3 words SPELLED, Spring at 5, the Trophy Case and the Marquee at 10** (`SCENE_WORDS`, `wordsToOpen`), and stay open. **The count is the words the player spelled themselves** (`state.wordsSpelled`; the owner: "bought words shouldn't count"): the claims that name one of the player's wallets as the claimer, each word once, a dissolved or sold one still counted, a bought or sent one never. The chain game reads it from the `Claimed` scan that `readWordsHeld` already makes (`spelled`; `lib/onchain/unionBag` `spelledBy`, `unionSpelled`); the practice game counts in its own store, and its four starter words count. It is read from the network's CURRENT Words contract, so a redeploy starts everyone at zero. **Outer Space, the Sea Floor, and Night Rooftop are the Shop's** (`SHOP_SCENES`: "The Shop's scenes" below). **Holidays 2026 is only ever GIVEN** (`GIFT_SCENES`: sent to mailboxes from the console, never sold, and no Shop item can grant it). `needsRecord(id)` is the one question for both kinds: a profile's only on a record. `canUseScene` / `sceneShows` / `shownScene` say what a card draws: a pick the player can't use yet is KEPT and drawn as the stock card; a gift is a gift (a profile given the Bookshelf while it was the Shop's has it at any count); a pick shows while the WORDS are unknown, but a player short of the words is not shown the face while only the GIFTS read is unknown (that would hand the Stage to everyone under 3 words whenever that read is slow). The picker's line names the next count only (`wordsNotice`: "Spell 5 words to unlock Spring for good. You’ve spelled 4."), and each locked tile says its own. **Until the owner sends Holidays 2026 and lists the Sea Floor and Night Rooftop, nothing a player reads names the first or says the other two can be bought** (not the docs, a tester note, or the cheat sheet; the picker shows one of the three only to a profile that has it). `tests/faces-not-out-yet.test.ts` holds the plain words (the docs, the cheat sheet, the intro, the website, and what the game sends): a face leaves its `NOT_OUT_YET` list in the pull request that puts it in the docs. A face's id is forever (`seafloor`, `marquee`, `rooftop`, `holidays2026` are new): share links and saved picks carry it.
  **The dark stock face** (decisions.md #57; id `darkstock`, never to change: links and saved picks
  carry it) is the light stock's own engraving (`stockPlan`, shared, so the two can't drift) on the
  pewter plate (`PEWTER` in `lib/cardArt/scenes.ts`). The owner chose pewter after calling the first,
  near-black plate "way too dark": **when drawing something dark for him, start lighter than seems
  right.** **A dark face needs two things** (`DARK_SCENES`: the dark stock face, Outer Space, Night Rooftop, and the Marquee, a lit sign on a dark wall: the owner, "dark face for marquee is good"):
  (1) light where the word stands, on the wall behind it and the floor under it, because a letter's
  arms, legs, and shoes are dark ink and vanish on a dark plate; (2) a hungry word's face fades LESS
  (globals.css, `.cf-dark .scene-hungry`: 0.6 against 0.34, and peckish 0.82 against 0.66), because
  at the full amount a dark plate stops being dark. A new dark face joins `DARK_SCENES` and is looked at hungry.
  Picture Day, Summer, Fall, and Winter are retired: a pick or link that names one reads
  as the stock card. **A scene is a still picture and never moves** (starl3xx: "the only animation
  for still scenes should be something that makes the card itself look cool"). Its art and the frame
  are SVG documents built as strings (`lib/cardArt/engrave.ts` and `kit.ts` = the engraver's kit and its rules;
  `faces/<id>.ts` = one file a face, nine of them; `faceParts.ts` = the measures and the two curved grounds the faces and `scenes.ts` share; `scenes.ts` = the two stock faces, the frame, the lists (`DARK_SCENES`, `PALE_SCENES`, `CREST_SCENES`, `GROUND`), and the registry, `cardArt`; `tests/scenes.test.tsx` holds the rules: no text, filters, masks, or fetches, every
  number finite, ids unique), shown as background images in the game and placed as `<img>` on the
  share picture: no shapes in the page (a scene was 1,000 elements; Today at rest with a fed word
  on stage went from about 53% of a core to 8% in WebKit). **The nine faces are LOCKED** (decisions.md #81; the owner, 2026-11-28: "lock it in"): `tests/face-pins.test.ts` holds each to the SHA-256 and the length of the picture he approved, so a drawing changes only on his word, with its pin in the same commit. Never tidy, round, or reorder one. Each face's shape count is held to its approved picture's (`APPROVED_SHAPES`; four are over 400, the limit the two stock faces and the frame still keep): a face is one still picture shown as an image, so its shapes cost one drawing, never a page of elements. **A new face is run through the SERVER's renderer and compared with the browser before it is called final.** That renderer (resvg, through next/og) draws an INHERITED opacity as 1: a `stroke-opacity` or `fill-opacity` that a shape only inherits from its `<g>` comes out solid (the Marquee's glow was a cream block in the share picture). An opacity goes on the element itself. **The letters stand on `FEET_Y`** (two thirds down), sized by
  `scenes/layout.ts` (`wordLayout`, shared with the share picture). **The Shop's scenes** (decisions.md #41, #81): Outer Space, the Sea Floor, and Night Rooftop (`SHOP_SCENES`) are a
  player's only when their profile's wardrobe holds an item whose `shop_items` row is kind "scene"
  with `art` = the scene id (`lib/shop/scenes.ts`), or when the face was GIVEN to the profile
  (decisions.md #77, part 4: table `gift_faces`, `lib/db/gifts`). Every reader asks both: the
  server's save check (`lib/shop/owned` `facesOf`) and the game's `useShopScenes`, so a gifted face
  is "have" wherever Buy is asked; never ask the wardrobe alone. `useShopScenes`
  (`game/useShop.ts`) gives `bought`, `onSale`, and `known`: **unknown is not "no"** (a saved Shop scene
  keeps showing while the wardrobe is loading, failed, or the Shop is off), and the picker offers one
  only on a positive answer, and for sale only when `known` (`shopSceneOffer`; the Shop screen's Buy
  for a scene the same, `sceneSale`: a scene is bought once). `/api/shop`'s `metaKnown: false` (the
  database couldn't say what the items are) is "unknown" too, and the Shop screen lists nothing then.
  `/api/scenes` won't save one for a profile that hasn't bought it. Listing
  is the owner's (`Shop.addItem`, then the `shop_items` row). **Outer Space is listed on Base Sepolia**
  (starl3xx, 2026-11-27: "i want to introduce it as a Shop item on Testnet for $5 USDC"): item 2,
  5 test USDC, no end, its row `kind` "scene", `art` "space". **It is a limited edition of 5** since
  the same day (the owner: "cap outer space at 5"; `updateItem(2, 5000000, 0, 0, 5)`, the price and
  dates resent unchanged, read from the chain first). The Sea Floor and Night Rooftop are
  not listed, so nobody has them and no picker shows them (his plan prices each at 5 USDC; a listing is his word and his transaction: `docs/next-redeploy.md`). The Bookshelf was the Shop's, never listed, until 2026-11-28: it opens by words now. **List an item in three steps, so it never shows as a "Test item" card:** `addItem`
  with `active` false (take the id from `ItemAdded`), then the `shop_items` row (`shop` in
  LOWERCASE: the reader matches on it), then `setActive(id, true)`; check `/api/shop` after each.
  **A scene is the buyer's profile's, never the word's** (the same day: "it doesn't travel with a
  card"): one purchase is for every word they hold, a pick comes off when the word leaves the
  profile, and a buyer's card starts on the stock card. Nothing a buyer sees draws a seller's
  scene: the Market and the word view show letters. The seller's own Today, Bag, and opened card
  keep their scene while the word is for sale (asked, and the owner chose to change nothing).
  **The plastic case** (decisions.md #42;
  `cards/CardCase.tsx`, `lib/shop/cases.ts`, `lib/db/wordCases.ts`, `/api/cases`): a Shop item of
  kind "case". **One case holds one word** (my reading; the strict one, loosened later at no
  buyer's cost), and the server is the one place that counts: a cased word is a `word_picks` row of
  kind "case", written only by `PUT /api/cases` under a profile session after counting the wardrobe.
  The game shows a case only for a word the server lists (`useWordCases`), and **a read that is
  missing is never read as zero** (`casesState` / `caseOffer`, pure, tested: an unknown list offers
  nothing, an unknown count keeps every listed case and offers none); once the count is known a case
  shows for at most that many words, the oldest first (`casesShown`). `scripts/case-db-check.ts`
  proves the SQL on a throwaway local Postgres (rerun it after touching `wordCases.ts`). The case stands in for
  `SceneCard` on an opened word (turned by a drag too) and on Today (the button only), and it is
  the card's one turn (a host keeps "turned over" with `cards/useFlipOf`, derived while rendering,
  never reset in an effect: that showed a back for a frame). **Every angle is written straight to the element, a frame at a time, and
  the side that shows is chosen from the angle, never by `backface-visibility`** (WebKit drew the
  back mirrored); `tests/card-case.test.tsx` holds it, and that the label never names the word. Not
  listed yet (the owner's: `Shop.addItem`, then a `shop_items` row of kind "case"). **Curved ground is one rule:** a
  scene gives its ground's height across the card (`GROUND` in `cardArt/scenes.ts`) and each letter
  is lowered to it and turned to its slope (`wordFootings`); keep a slope under about 12° so hands
  stay joined. **On a CREST a letter's ground shadow stops at the line its shoes rest on** (decisions.md #81; the owner, 2026-11-28, of Spring: "the shadows shouldn't go above the arc. There's nothing for the shadow to land on."): `CREST_SCENES` (Spring's hill, Outer Space's little world) is NAMED, never worked out from `GROUND` (a bridge's deck curves too, and its floor runs on behind the feet, so there the shadow stays whole). `tileShapes` `shadowLines(crest)` is the one list (`SHADOW_LINES_CREST`: the four of the seven lines at or below the line the shoes rest on; which lines are drawn, never a clip), the rig's `TileCharacter` and the server's `OgTile` take it as a `crest` prop, and the three callers that stand a word on a face each ask `CREST_SCENES.has(scene)`: `SceneFrame`, `app/_og/wordCard`, and `cards/loop/liveFront` (the video). **While a face change is in flight the game asks BOTH faces** (`SceneFrame`: the shadow is a crest's if the new face OR the old one still drawn under it is a crest, and the three upper lines come back only when the change has ended; no timer of its own): the letters stand on the old ground until they have glided, and asked of the new face alone, a change away from Outer Space stood the upper lines in the sky for a quarter of a second. `tests/crest-shadow.test.tsx` holds it. **The card's own light** (`cards/useCardLight`, `.cf-light`/`.sc-lean`) is
  the only motion: a faint band of RULED LINES in moments (decisions.md #58, part 3: see "The cards
  are matte"), and a lean toward a mouse pointer, on the card in
  focus only, never for a hungry word; the lean's transform is written directly with no transition
  while it follows (a transition restarted each frame cost a third of a core). **There is no glare
  under the pointer: the pointer moves the band** (decisions.md #65; see "The cards are matte"). Keep such effects
  faint (the owner: "much more subtle/transparent"). The Today stage walks the player's words with
  ← and → (and swipe and arrow keys; `stageLineup`, staked neediest first, then unstaked), with the
  next three as cards and a My Bag tile. **A hungry word's card: the ink runs low** (decisions.md #61; `toneOf`,
  `.scene-tone` / `.scene-peckish` / `.scene-hungry` in globals.css): the face's art is printed fainter
  over the card's own paper and loses its colour, a little when peckish and most of the way when
  hungry, and feeding eases it back. Only the art: the frame and the ribbon keep their ink, and the
  letters are never covered. **There is no fog** (it was three drifting banks of random noise over
  the scene and the word; starl3xx, 2026-11-27: "fog doesn't feel right anymore"): never lay
  anything over a card to show hunger. **The game only:** a share picture or a video never shows
  hunger ("no hunger states in any share cards"). No noise filter is left in the stylesheet, and a
  test holds that. To see real states in the practice game: CRANE starts peckish, the header's
  "Skip a day" twice makes it hungry, and Feed makes it fed.
  **A face change** (decisions.md #59): a new face comes in over the old one, which is kept under
  it until it is in (`SceneFrame`; which face was showing is worked out WHILE rendering, never in
  an effect, which is one render late: a render with the new face in place and nothing under it). It fades in everywhere but the
  face picker, which passes `change="slide"`: there it slides in over the old face from the side
  it sits on in the picker (`lib/scenes` `swapSide`), each face one still picture moved whole,
  while each letter glides to its place on the new ground (`.cf-stand`). It covers the old face
  and never pushes it: a push slides the ground under still feet. **A face's picture is drawn
  only inside the card's window: the paper border is the card's own ground and the frame is
  line work over it.** So anything that moves a face must clip it to the window with a clip that
  stands still (the slide's keyframes do: `clip-path` as seen from the picture's own place), or
  a dark face shows through the side border. **A letter's stance is written in units of the
  card's width**, so a transition on it must exist only while a face change is in flight
  (`.cf-changing`): always on, it sets the letters drifting on every resize. Its curve is its
  own (`--ease-swap`; the house ease-out is nearly done in a third of its time, so a slide on it
  reads as a jump). `tests/face-change.test.tsx` holds it. **To judge any change that lasts under
  a second from held frames, stall the timer that ends it first**: a held frame takes longer to
  capture than the change lasts, and every frame after the first then shows it finished.
  **A pick is saved** in the browser always, and in table `word_scenes` (migration
  0011, `/api/scenes`, `lib/db/wordScenes.ts`, `lib/sceneSaves.ts`) under a profile session the
  player already has: keyed by the wallet holding the word, writable by any wallet in the session's
  profile account, never prompting a sign-in (`useWordScene`, `useSceneSync` uploads waiting picks);
  the newer pick wins. Dark with profiles; until migration 0011 runs, everything stays in the browser.
- **The cards are matte** (decisions.md #58; starl3xx, 2026-11-27: "the cards have *reflections* but
  they shouldn't be super *shiny*", in the game, the video, and every picture). A card is paper and
  ink. Light on a card is DRAWN in lines and is quiet; never a soft white wash, a hot spot, or
  glitter, and never a line over a letter. Its references are a playing card's stock and back, and
  banknote engraving. Being built in parts: **the video's light is a veil** (`loopRenderer` `VEIL`
  0.1: it lifts the inks and can't pass the paper; it was white added at 0.55). **The backs are dark engraved plates** (part 2, below under Word cards). **The front's light is a
  ruled band** (part 3; `lib/cardArt/light`, `.cf-light`): a picture of fine leaning lines the size
  of the card STANDS STILL on it, and a soft window crosses the front and shows the part under it.
  The FRONT draws it, under its letters (`SceneFrame`; the card says when through the
  `scenes/cardLit` context, since a front is handed to a card already made): never a line over a
  letter. It is two elements sliding, the window one way and the lines the other by the same
  amount: transforms only, so nothing is painted again as it crosses (never move it by a mask's
  position). **Its strength follows the face** (0.36; `.cf-dark` 0.16; `.cf-pale`, the light
  stock card, 0.79, where a light line shows only by breaking the engraving): a new face joins
  `DARK_SCENES` or `PALE_SCENES` or takes the middle, and is looked at with the band HELD
  (pause both animations with a negative delay; reduced motion removes the band, it does not
  hold it). Its ink is the rarity's (`LIGHT_INK`: white, warm for Legendary, for Mythic a
  spectrum printed across the card). Measured against the old white band, made to pass again and
  again: a few points of a core more while it passes, in both engines, and under one point on
  average. **The pointer moves the band, and there is no glare** (decisions.md #65; starl3xx,
  2026-11-27, of 12F and the other open choices: "these are all good"): while a mouse is over the
  card in focus the band stands under it and no timed pass plays; a phone has no pointer, so the
  band passes by itself. Never lay a round or soft white light on a card again. The card finds
  the front's band and writes two transforms to it, once a frame, with no transition while it
  follows (`useCardLight`). **Two things make that free, and both are needed** (WebKit, pointer
  moving all the time: 53% of a core without them, 25% with, and 25% with no band at all): under
  a pointer the two elements are layers of their own, and the card in focus keeps its lines as a
  BITMAP made once at the exact size shown (`scenes/useLinesBitmap`; a vector picture is drawn
  again on every frame its layer moves). **The lines are plain strokes, never a `<pattern>`**
  (`lightStrokes`): WebKit draws a turned pattern upright when a picture is drawn into a bitmap.
  **Anything else that is drawn into a canvas or a bitmap must be compared with its vector
  picture in WebKit first.** **The stock is in EVERY place a card is drawn** (starl3xx, 2026-11-27: "crosshatch isn't in the
  share cards images/videos, either... make sure those are all updated with the latest changes"):
  `lib/cardArt/stock` is its one source. The game's styles hold its tile (`weaveTile`: a test compares
  them character for character, so change the weave in the module and copy the tile into the two
  rules), and the server's pictures of a front (`app/_og/wordCard`) and a back
  (`app/s/[text]/back`) lay its sheet over the card (`weaveSheet`, in card units), under the letters;
  the share video is made of those pictures. **A change to how a card looks is not done until the
  game, the front picture, the back picture, and a real video all show it** (I left the stock out of
  the pictures because they had never carried it; that was wrong). **The stock is a playing card's weave** (part 4; `.cf-tex`, `.cb-tex`): one small picture
  of a diagonal CROSSHATCH, six pixels a repeat, on both sides, and NO random grain (the noise
  filter is gone: it was the one part of the paper that was not drawn). A picture, never a
  slanted gradient. **It must be SEEN at real size:** the first build drew the swatch he chose
  (enlarged three times) at its true size, a third of a pixel at 7%, and he said "i can't see the
  weave on any cards". Each direction is a dark hairline with a light one beside it, so both
  directions show on dark art and on pale paper. **When he approves something from an enlarged
  swatch, show it at real size too before building, and compare the build with what it replaces.** All four parts he chose are built, and
  the open choices are answered (decisions.md #65). **The rule is four sentences, and it is about
  CARDS:** (1) a card is paper and ink: nothing on it is metal, glass, or a gem, and a rarity is
  an ink and a pattern, never a material; (2) light is drawn in lines, and it is quiet: a band of
  fine ruled lines, or the card's own lines in a lighter ink, never a soft white wash over the
  card, and never a line over a letter; (3) no hot spot, no glitter, no moving rainbow; (4) the
  same in the game, the video, and every picture the server draws. **Three things are NOT cards
  and keep what they have:** the letters keep their rarity finishes for now (he decides after
  living with matte cards), the Holographic stage stays foil (earned, rare, and on the letter),
  and the plastic case keeps its shine. A back has no light of its own, Mythic's spectrum is
  printed and never moves, and the "standard" emblem is the emblem with no ring.
  `tests/matte-cards.test.ts` holds what is built.
- **Rarity finishes** (decisions.md #23): tiers are Common, Uncommon, Rare, **Legendary** (was Epic),
  **Mythic** (was Legendary); `MYTHICS` replaced `LEGENDARIES`. Each tier above Common wears a
  material on its tiles (`lib/rarityFinish.ts` = the table; `components/game/TileFinish.tsx` = the
  layers; pass `tier` to `TileCharacter`/`TileWord`/`WordTiles`/`SceneFrame`). **Motion is moments,
  never loops** (`useFinishMoment` adds `.rf-moment` to the word's row every tier period; globals.css
  `rf-*`; `tests/rarity-finish.test.tsx` fails on an `rf-` animation outside `.rf-moment`, on
  `infinite`, or on a dash-offset animation): only full-size words, on screen, not hungry, not under
  reduced motion, Save-Data, or 2 GB memory. **In WebKit a moving tile's light is drawn as layers**
  (decisions.md #43; `TileCharacter` `splitBody` + `useWebKit`, `TileFinish` `momentPieces`): the
  body is cut where the light sits and each moving piece is its own `<svg>`, its moment on that
  `<svg>` (a Legendary word at rest: 35% of a core with the light inside the drawing, 17% as layers).
  Every other engine keeps the one drawing, because slowed headless Chrome measured the layers
  dearer: measure BOTH engines before touching either path, and compare pictures at frozen times
  (the at-rest picture must stay pixel for pixel the same). `tests/tile-character.test.tsx` holds
  the two paths to the same pieces at the same times. Never gate motion on `hardwareConcurrency` (iOS reports
  2). Measure a change with CPU throttled 4× before shipping it (looping finishes hit 99%). The share
  card draws the still in `app/_og/tile.tsx` with Satori's rules (plain elements, shared geometry
  from TileFinish). **No name on link cards; `?saved=1` adds the game's lockup in the corner** (`app/_og/wordCard.tsx` `cornerMark`, for a word's card and the earnings picture; Save image, the
  Telegram welcome). The share loop is built (decisions.md #27; see Word cards).
  **Each tier also has a mark** (decisions.md #29; `lib/tierMark.ts` = the paths, colours, and
  corner counts; `components/game/TierMark.tsx`): a round bead for Common, then a cut stone with
  three, four, five, and six corners, so a player orders them by counting. It sits beside the tier's
  name everywhere: the card back's plate, the Bag badge, `TierBadge` pills and the tier filters, the
  landing page, and the share loop's back picture, which draws the same paths (`tierMarkPaths`, every
  attribute given, for Satori). Three flat paths, no motion. A new mark must not be a star, a tilted
  diamond, a crown, or a sparkle: those mean ascension, a raised letter, and Mint. The player docs'
  picture is `marks.svg` (`npm run docs:art`).
- **Word cards** (decisions.md #25; `src/components/cards/`): every owned word is a `SceneCard`, its
  front (`SceneFrame`: the word in its scene, in the card's frame) and its story on the back (`CardBack`: an engraved plate in the rarity's inks,
  `lib/cardArt/plate`, with the lettering over it), turned by the corner button. The flip belongs to the word (a host showing another word
  gets its scene), the back mounts on the first turn, and a host holds its scene still while the
  back is up or a sheet covers it. **Only the card in focus moves** (the Today stage, an opened
  word: `WordSheetCard`); the Bag's grid (`BagWordCard`) is still and draws each card only as it
  nears the screen. **At rest the face turned away is `visibility: hidden`** (`.sc:not(.is-flipping)`):
  WebKit kept drawing the back, mirrored, over the front after a turn home. **The turn button is never in the card's 3D space:** `.sc-lean` (which holds the faces and the buttons) is flat and carries the turn's perspective itself; as `preserve-3d` it let the turning card pass in front of the button for part of every turn (`tests/scene-card.test.tsx`). `TileCharacter`'s `still` stops the whole
  character (idle bounce too); lists pass `still`
  (`WordTiles still`), and the Dictionary's 80 rows use flat `MiniTiles` (the rig there made each
  keystroke 2–4× slower). **The back's lettering** (decisions.md #35): the card's number is the
  headline in the card's serif (`cardDigits`; none while unknown), the facts are a ledger (a name in
  Söhne, a row of dots, a value in the serif), and **the game's seal is pressed into the material in
  one ink** behind them (`lib/cardArt/seal.ts`, one picture for the game's back and the server's; its
  lines stop at the eyes, and in one ink the eyeball is ink and the pupil clear with its pie cut:
  the owner's three notes, held by `tests/card-seal.test.ts`). **The holder's picture is stamped on the back** (decisions.md #48; `cards/stamp.ts`, `cards/CardStamp.tsx`, `.cb-stamp`): the player's own picture in ONE INK (the material's line colour) in an engraved ring, beside the number (in the number's own line, so it follows the digits), the top left corner on a card with no number, over the seal on a thumbnail. **The stamp's place follows the back's layout** (`cards/stamp` `stampBox`, `NUMBER_END`, the `.cb-stamp-*` styles): it stands inside the plate's field, and in the video right of the number by a MEASURED end; when the lettering or the number's type moves, move it and measure again (it was left on the lace and on the last digit once: Bugbot on #315). Under 340 px it is smaller and higher; under 296 px it is left off the opened back, since nothing fits beside the number. "Show my picture on my cards" in the profile turns it off, and the choice is kept on the device (`useCardStamp`): only the player's own browser ever draws a stamp, so no server holds the choice and none fetches a picture. The video draws it onto the back's picture itself (`makeLoop`, `stampedBack`). **One back at every size**
  (decisions.md #37; globals.css `.cb`, by container width): two columns (the rarity over the
  number, "One of one", the count, the rack; the ledger) with a line along the bottom, all of it from
  470 px; the first four facts under 470 px (an opened card's `CardMore` lists the rest: keep the two
  widths equal, `tests/scene-card.test.tsx`); a thumbnail (`mini`) is the left column alone. The
  server's back picture is laid out the same. **Both pictures of a card carry `CARD_LOOK` in their
  address** (`showcaseBackPath` too: the video drew a cached old back without it). **When a proposal
  is approved, build from its own CSS and compare the two at every size before merging** (#35 kept the
  old skeleton and didn't match). The back's facts are `lib/cardFacts.ts` (pure, tested) via
  `useCardFacts`: unknown is a dash, never "you" or "never"; the card number (`#0001`) is the order
  words were first claimed (`madeOrder`, served as `/api/world`'s `numbers`), never A to Z; "Found by" and "Yours since" read
  `/api/words/story` (the word's own Claimed and Transfer logs, staking's moves left out) only
  while a back shows; practice words carry `OwnedWord.since`. The Bag opens on Words; the Showcase
  screen is gone (Share and Face sit under an opened card; badges moved to the profile; a scene
  picked from an opened word returns to it). **A back is an engraved plate** (decisions.md #58, part 2; `lib/cardArt/plate` `backPlate`, through
  `cards/material` `materialPlate` / `collabPlate`): one still picture set on `.cb-mat`, in the rarity's
  inks (a collab set's two colors: the field in one, the border in the other, flat). A rarity is told
  by its INKS (Mythic's is blended along the card, a banknote's "rainbow printing", which is printed
  and never moves). **There are two borders and only two:** Common's plain rules, and ONE border of
  lace on every other back (starl3xx, 2026-11-27: "the 'border of lace' on uncommon and rare should
  be the border on the back of every one but common"; the first plates gave each rarity engraving
  of its own, with filigree corners for Legendary and Mythic). Never give a rarity a border, or
  any other shape, of its own on a back: he made the emblem standard the same day. **The game's emblem is the
  same on every rarity, and nothing is drawn round it** (starl3xx, 2026-11-27, of the rings the first
  plates turned round the seal for Rare and up: "I don't like the Lexigotchi emblem on the back
  getting more rings for more rarity... that should look the same on all rarities, standard"): never
  mark a rarity on, in, or around the emblem. **It replaced the backs' materials and their live WebGL drawing**
  (#25, #26: satin, foil, gold, a gem, a light under the pointer, a tilt prompt on iPhone): all of
  that code is gone, and nothing on a back moves or asks a phone for anything. The lettering and the
  seal are laid out BY THE PLATE'S MEASURES (`PLATE_BORDER`, `PLATE_SEAL`), in three places that a
  test holds equal: the styles (`.cb-body`, `.cb-foot`, `.cb-seal`), the server's picture
  (`app/s/[text]/back`), and the plate itself. **A picture that is a box's WHOLE GROUND is made with `svgDoc(…, true)`** (it is stretched to its box: a card's face is a little wider than 16:9, and a plate that kept its shape left 2 px of the ground bare down each side of a collab back). **A line on a plate is never finer than about a pixel
  where it is shown** (a 7-unit ruled ground smeared into "brushed metal" in the video; 11 at 1.5
  holds). The face-down jackpot card wears Common's plate. A back under 470 px shows four
  stats; an opened card lists the rest under it (`CardMore`). **The share loop** (decisions.md #27;
  `cards/loop/`, `cards/ShareVideo.tsx`): Share → "Make a video of the card" draws six seconds of the
  card turning (OGL; its back is `/s/<word>/back`, ONE Satori picture: the back's plate with its words
  on it: no "you", nothing from the query) **The video's letters are alive** (decisions.md #48; `loop/liveFront.tsx`, `loop/score.ts`): the front is put together again for every frame from the server's picture of the card WITHOUT its letters (`showcaseStagePath`, `?face=1&letters=0`) and the game's own rig, drawn once as one drawing (`flat still`) and cut into its layers by name (`data-layer`), each kept as a picture. The life is WRITTEN in `score.ts`, never random or clocked: every motion's time divides the six seconds, and nothing is scored while the front faces away. **A piece is a picture of its own** (`pieceOf`): it carries the drawing's definitions (a paint that points at another layer's gradient draws nothing alone: the Holographic rings), names its font outright, and takes nothing from the page; `tests/living-video.test.tsx` checks every rarity, stage, and case, and lists the classes a piece may carry, so sort a new class in the rig's drawing there. The front's letters wear the stage the GAME shows (which reads the chain); the back's picture reads the chain itself, so the back may say less (practice, a failed read), never something else. If the living front can't be drawn (a piece or the font inside it doesn't load), the still picture is used: a video is always made. **The back's picture says what the game's back says about the WORD** (decisions.md #48; `lib/backPicture` words it, `lib/backPictureFacts` reads it from the chain, the prices, and the shared world in `lib/worldSnapshot`): "Held since" for "Yours since", no earned amount, no "Staked", and a fact that can't be read is left out. It takes the world with `worldSoon`: a kept one up to a quarter of an hour old at once (a scan takes longer than a picture can wait), never `worldNow`, which waits for the scan. and encodes it in the
  browser (WebCodecs H.264 + `mp4-muxer`, deprecated but 9 kB: swap in `makeLoop.ts` only). It
  makes its own WebGL context and loses it after; OGL and the muxer load on the tap.
  Two taps (make, then share or save), offered only where the file can leave; the preview plays
  twice (`tests/share-loop.test.ts` fails on a looping `<video>`); the game's lockup in the corner of every frame, its eyes on the video's written score (`score.ts` `markEyes`; the name in type if its pictures fail to load).
- **A word's status is three marks** (decisions.md #39; `components/game/stageMarks.ts` pure + tested,
  `StatusMarks.tsx`): **Fed, Jackpot, Earns**, always in that order, each in the colour of its meaning.
  In full on the Today placard and the word's sheet; as three icons beside the name in the Bag
  (`compact`). Add a status fact as a mark's wording, never as a new badge or a sentence on the art.
  **Status is never bold** (the owner's rule; decisions.md #66, part 3): a mark's value is a fact,
  in the card's serif at regular weight (`.tm-val`), and the mark's own name is Söhne, medium.
  **The Today stage is a clean card and a placard under it** (`.tt`, `.tt-plate`): the marks, the one
  thing to do, the earnings line, and a pager with the arrows. **The placard never names the word**
  (starl3xx: "seeing JAZZY immediately underneath the card is redundant"); the action's label does.
  Nothing is drawn over a card's art but its letters (and, on a collab word's card, its set's stamp in its one place: decisions.md #53). The Jackpot mark says "In the running", never a
  draw or a ticket (docs/messaging.md).
- **Today is the player's dashboard** (`screens/HomeScreen.tsx`; starl3xx, 2026-11-24): their words on
  stage (`TodayStage`) top left, their letters (`TodayLetters`: the free daily letter, loose letters
  UPPERCASE first to a limit, Spell, Mint) top right, next steps under the letters, then **the three
  pots** in one row of equal tiles across both columns (decisions.md #46; `TodayPots`, rules in
  `todayPots.ts`): the jackpot, the bounty, and the Rewards Pool, each its $WORD amount, "about $X"
  (the test game: "≈$X" in "test $WORD", under the row's `UsdNote`; neither without a live price:
  decisions.md #80, see "Dollar figures" below), and a line of its own; a pot not read yet is a dash
  (`potsKnown`). Then the quick actions. Two free-flowing columns on lg; a phone stacks them in that
  order, the pots still three across (two layouts picked by `useWide`, each in reading order). Every card speaks to the player in
  front of it: the empty stage per `emptyStageCase` (loading, words only in a linked wallet, can
  spell, needs more letters, brand new), one loud "get letters" button at a time, the jackpot saying
  how to get in, and `state.wordsLoading` (chain store) so a returning player never sees the
  newcomer's invitation while their words load (Today, Bag).
- **"Your earnings" shares like a word** (decisions.md #38; `lib/earningsShare.ts` pure,
  `lib/earningsShareToken.ts` server, `lib/rewards/share.ts`, `app/e/[token]/`): the Earnings sheet's
  Share posts `/e/<token>`, whose picture is the player's top word's card beside a tag with what
  their words have earned. **Every amount on that picture comes from the token,** a snapshot
  `/api/rewards/earnings` signs (for the first wallet's account only, and only above zero). Never add an
  amount, a name, or free text to that link's query: the word (`w`), its scene, and `tz` are the only
  unsigned parts, and cosmetic. The picture route reads no chain and no database. The key is
  `EARNINGS_SHARE_SECRET`, else derived from `PROFILE_SESSION_SECRET` (a read accepts either, so a
  posted link outlives the first; rotating the session secret ends the links it signed); with
  neither there is no Share. "test $WORD" on a test network, no Share in practice. **The token
  (version 2) also signs each named word's ascension stage and what the total was worth**
  (`usdCentsOf`: US cents at a LIVE, recent price; none on a test network): the pictured word wears
  its gilding at that stage, and the tag says "about $X" (the owner, 2026-11-26; the post's words
  still say no dollars). Neither is ever the link's, and the picture still reads no chain: X keeps
  what it fetches for good, so a read that timed out would leave it ungilded for ever. A version 1
  token still reads and draws without either. The tag is lettered as the card's back is: names in
  Söhne, figures in the card's serif, a WORD never in the serif. Raise
  `EARNINGS_CARD_LOOK` when the picture's own look changes (its address also carries `CARD_LOOK`). A word's card is drawn by
  `app/_og/wordCard.tsx` for both pictures: change the card there, once.
- **The Mint tab lists every letter's actual odds** (decisions.md #33; `components/game/LetterOdds.tsx`,
  `lib/letterOdds.ts`): the whole alphabet, A to Z, not a card. `letterWeights` is the ONE weight: the
  signer's `drawLetters` draws by it and the list shows it normalized, so never give the draw or the
  screen its own copy, and never change the draw's arithmetic (`tests/draw-pinned.test.ts` holds its
  letters for fixed seeds; a paid commit's letters depend on them). The chain game reads supply
  (`useLetterSupply`, shared with the lookup sheet): a sold-out letter shows "Sold out" and the rest
  rise; "N left" shows only at a tenth of the chain's cap or less (`LOW_SHARE`). The docs' odds table
  (`docs-site/letters.mdx`) is pinned to the code by `tests/letter-odds.test.ts`.
- **The jackpot's secret word is a card** (decisions.md #50, part 4; starl3xx: "a card has to be held, not
  individual letters"): face down until it is revealed (`cards/FaceDownCard`: a back's stock and the seal;
  it takes NO word and NO rarity, so nothing about the word can show, and its material is always
  Common's), then face up (the winner's own card, or the word in the plain scene). Never show a word as
  loose letters where a card would do. `tests/face-down-card.test.tsx` holds it.
- **The Jackpot page carries the bounty** (starl3xx, 2026-11-25): one tab (the phone's "Win", the
  rail's "Jackpot"), the daily jackpot then the weekly bounty (`screens/BountySection.tsx`), side by
  side from `lg`. There is no `bounty` view. Today keeps both cards; its bounty card links with
  `nav("jackpot", "bounty")`, and GameApp scrolls `main` to that `data-section` (a section already
  near the top, as in the second column, leaves the page at its top). A new link into part of a
  screen adds a `ViewSection` the same way.
- **The game's X account is [@lexigotchi](https://x.com/lexigotchi)** (`X_HANDLE`/`X_URL` in `site.ts`): the
  landing footer, the docs footer, More, and `twitter:site` point at it. Posts go out through
  **Typefully social set 372033**, never the X API, and only with starl3xx's go-ahead for each post.
  **Every X share tags @lexigotchi and carries a card of what's shared** (starl3xx, 2026-11-24): the
  text names `@lexigotchi` (`showcaseXText`; `xIntentUrl` appends it to any text that doesn't, and a
  test holds it), and the shared `url` is a page whose og:image pictures the thing (a showcase's own
  letter card at `/s/<letters>/card`), never just the generic game card. Cast text never says
  "@lexigotchi" (on Farcaster that's someone else). A share with no card of its own (a Market listing has none yet) stays
  Farcaster-only until it gets one.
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
  **New members get a welcome**: Telegram calls `/api/telegram/webhook` (`src/lib/telegram.ts`), which
  greets anyone who joins by their @username (else their first name, as a mention of their account,
  so both notify) with the HEYOO card
  (`/s/HEYOO/card`, uploaded by the route) and a caption pointing at the pinned message. Vercel needs `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and
  `TELEGRAM_WEBHOOK_SECRET` (dark without them; the secret header is checked in constant time); the
  "Telegram webhook" workflow registers the URL and secret with Telegram. Rerun it after the token or
  secret changes. A basic group upgraded to a supergroup gets a new id; the route logs it.
  **The bot answers commands** (`src/lib/telegramCommands.ts`; `commandOf` in `lib/telegram.ts`):
  `/help`, `/status`, `/jackpot`, `/bounty`, and `/word CRANE`, in the beta group or a private chat
  with the bot, as a reply to the message that asked (after the webhook's 200: Telegram resends a
  slow update). The list is `config/telegram-commands.json`, which `/help` reads and the "Telegram
  webhook" workflow sends as the "/" menu: rerun it after adding a command. **The bot is a group
  administrator, so Telegram sends it every message there.** Only a join and a command are acted
  on; never read, store, or log a message's words anywhere else. Answers are public game facts only
  (`/status` is not the System tab), sent with no parse mode, a fact that couldn't be read is left
  out (never zero or "nobody"), and a player's name is never written with an "@" (in Telegram that
  mentions someone else). 10 commands a minute per person (`allow("telegram", …)`).
  **`/bug what went wrong` files a report** (`lib/telegramReports.ts`, table `tester_reports`,
  migration 0019, `lib/db/testerReports.ts`): the words after the command, the reporter's Telegram
  name (never with an "@"), and Telegram's id of the screenshot it was typed under, if any. It is
  the one command that keeps what was typed. **Reports are PRIVATE: the repository is public, so
  they never go to GitHub by themselves.** They show in the console's **Reports** tab
  (`/api/admin/reports`, gated like Players; `lib/admin/reportRows.ts`), where "Mark fixed and tell
  them" makes the bot reply to the report where it was filed, ONCE (`setReportStatus` is one
  statement that only the first caller wins), with an optional note; "Close quietly" tells nobody;
  the screenshot is fetched through the bot (`/api/admin/reports/photo`, never a public address);
  and "Open as a public GitHub issue" fills in the report's words and number and never the
  reporter's name. In a private chat only someone in the beta group now may file one
  (`inBetaGroup`); 6 reports per 10 minutes per person; a report's words are never logged. Before
  0019 runs the bot answers that it couldn't save the report, and the tab says the migration is owed.
  **A player can link Telegram to their profile, and get reminders there** (`lib/telegramLink.ts`,
  `lib/db/telegramLinks.ts`, tables `telegram_links` + `telegram_link_codes`, migration 0020;
  `components/game/TelegramRow.tsx`, a row of the profile's Reminders). "Link Telegram" makes a single-use code
  under the profile's session (`POST /api/profile/telegram`, 15 minutes) and shows "Open Telegram",
  its OWN tap (a browser opens another app only from the tap itself); the link is
  `t.me/<bot>?start=<code>`, and the bot's `/start <code>` links whoever presses Start. The code is
  the proof, so GET never returns one. One Telegram account names one profile and a profile has
  one: a new link replaces the old on both sides, in one transaction. `/unlink` (or Unlink in the
  profile) stops it. Never public. **Telegram is a fourth reminder channel**
  (`lib/notify/telegram.ts`): like email it goes to a linked player whatever else reached them,
  under a send-once mark of its own (`telegram:<kind>` in `reminder_marks`, claimed BEFORE the send,
  given back only on Telegram's clear refusal). Wired into `notifyPlayers` (sold, payday, bounty,
  deal), the keeper's hunger warning and jackpot win, and the daily-letter cron; every caller has
  already dropped players who turned the kind off. A player who blocked the bot is unlinked.
  Armed on the production deployment with the bot's token; `TELEGRAM_REMINDERS=off` mutes it. The
  profile offers the card only where the bot is set up AND the tables exist
  (`/api/profile/config` `telegram`, `telegramLinksReady`), so nothing shows before 0020 runs. The
  Players tab says WHETHER a wallet's account linked Telegram, never which account.
  **Migrations 0019 and 0020 ran in production (the Sepolia build) on 2026-11-27** (all three
  tables checked with a read-only query, and drizzle's own table holds 21 entries, as the journal
  does: `migrate` can say "applied" and skip one), so `/bug` saves reports and the profile offers
  Link Telegram (`/api/profile/config` says `"telegram": true`).
  **The operator can post as the bot** from the console's Broadcast tab (`tabs/TelegramBroadcast.tsx`,
  `POST /api/admin/telegram`, gated on the server like Players): the composer's text as a message,
  or a poll. Every send is typed-to-confirm, goes out as typed (no parse mode, no link preview),
  and is tried once (after a timeout it may be in the group). `pollError` in `lib/telegram.ts` is
  the app's twin of the workflows' `pollProblem` (plain JavaScript, so they can't share code):
  `tests/telegram-broadcast.test.ts` holds the two to the same answers.
  **The bot posts game news by itself**, from two Vercel crons (vercel.json):
  the **daily recap** (`lib/telegramRecap.ts`, `/api/cron/telegram-recap`, 00:20 UTC and again at
  02:20 for a late draw): how the day's jackpot draw went, the pot now, the words made the day
  before, and a new bounty theme on a week's first day; and the **Mythic-word alert** (starl3xx,
  2026-11-26; `lib/telegramAlerts.ts`, `/api/cron/telegram-alerts`, every five minutes): a post
  with the word's card when someone makes a Mythic word (`ALERT_TIERS`), only while the claim is
  under half an hour old, so nothing is announced late. Both post to real people unasked, so both:
  run on the production deployment only (`mayPostUnasked` in `lib/telegram.ts`: a Vercel preview
  build has NODE_ENV "production" too, so VERCEL_ENV must agree), CLAIM a send-once mark in
  `reminder_marks` before sending (the chain day; the claim's own event) and post nothing when no
  mark can be kept, give the mark back only on Telegram's clear refusal, and are muted by
  `TELEGRAM_RECAP=off` / `TELEGRAM_ALERTS=off` (a setting needs a deploy to take effect). The alert
  claims its mark LAST, after the name and the card are fetched (`hasMark` skips what was told), so
  a run that dies mid-fetch loses nothing. The
  recap waits for the day's draw (no draw, no recap). `lib/onchain/claims.ts` reads the words made
  in a stretch of time (a log has a block number, not a time: it measures the chain's pace, checks
  its start block, and times each claim's block exactly). A heading is bold by an entity
  (`SendOptions.bold`), never a parse mode, over a line of hyphens measured as the update posts' are.
- **The lockup** (decisions.md #56; `lib/cardArt/logo` `lockup`, `components/brand/Lockup.tsx`): A's
  tile standing where the name's L would, then EXIGOTCHI, as outlines (no font). **No seal in a
  lockup** (starl3xx, 2026-11-27). It is ALIVE where it is drawn live (the rail, the phone header,
  the intro, pre-launch, the landing header; the landing footer is still, and so is the game's own
  while the intro is up: one living mark at a time): the eyes blink and glance in MOMENTS from one timer (a class on the drawing for a moment,
  `.lk` in globals.css), never a loop inside the drawing, and never for a lockup nobody sees, under
  reduced motion, or on a low-power device. A blink is the letters' own swap of two drawings.
  **Each drawing on a page has its own ids** (`prefix`): the rail's and the header's are both in the
  page, and a gradient named twice can resolve to the hidden one and paint nothing. **The phone
  header's lockup gives way** (down to 91 px wide, the old plain name's width, and under 360 px to
  its tile alone, cut from the same drawing; under 390 px in the practice game): at full size it
  pushed the profile button off a 390 px screen, so check the header at 320 to 424 px after
  touching it, in the practice game (its header is the fullest) AND the testnet game.
  **The top bar** (decisions.md #77; `TopBar`, `PurseButton`, `ViewerChip` in GameApp): the page
  (the lockup on a phone), then the player's corner, their picture standing on the end of the
  balance's plate. The balance is a plate with small corners, never a round chip, its figure to
  the tenth (`fmtWordTenth`: the bar's alone; `fmtWord` keeps two places for prices and pictures);
  the picture is 44 px (48 from md) with a 3 px ring, the largest round thing in the bar; the
  Testnet chip and the practice streak chip show from md only. A new item in the bar is measured
  in both games at 320, 360, 390, 424, 768, and wide, with "999.9B", "$WORD (~$1.2K USD)", and
  the longest page title ("Let’s Have A Word!"): nothing off the edge, nothing overlapping.
  **The mailbox** (decisions.md #77, parts 2 to 4; `components/game/inbox/`, called "inbox" in
  the code because `mail` and `lib/mailbox` are a pack's envelope): our own drawn mailbox in the
  bar, its count in ink, a panel from md and the `inbox` sheet on a phone. Its To do is worked
  out live from the game (`inbox.ts` `todosOf`, pure), never stored: a new kind of thing a player
  must act on joins `todosOf`, `todoText`, and a row in `InboxList`, and acts through the game's
  own action (never a second copy of it). The count is only what is new since the player last
  opened it (`newCount`, a record in the browser), and there is no count while anything it reads
  is unknown, never a 0. **Its notes** (part 3; `lib/inbox/notes.ts`, `lib/db/gameNotes.ts`,
  table `game_notes`, migration 0024, `/api/inbox/notes`): the reminders keep the news kinds
  (`KEPT_KINDS`) as a channel of their own, once by the event's id, by build (network and Words
  contract). Reading is unsigned: a note may only say what anyone could work out from the chain
  or what every player is told. A new news kind joins `KEPT_KINDS`; sleep and the daily letter
  never do (To do says them). `scripts/notes-db-check.ts` proves the SQL on a throwaway local
  Postgres: rerun it after touching `gameNotes.ts`. **Sending to every mailbox** (part 4; the
  console's Broadcast tab, `/api/admin/inbox`, gated like Players; `lib/inbox/gifts.ts`,
  `lib/db/gifts.ts`, table `gift_faces`, migration 0025): a note to everyone ("news"), or a note and
  a card face to every ACTIVE profile (a wallet seen in the last 30 days, grouped by profile with
  the strict link read), in one transaction, once per send id. It can give the faces of `GIVABLE_FACES` (`lib/inbox/gifts`): a gift-only face (`GIFT_SCENES`: Holidays 2026) always, and a Shop face only while the Shop doesn't list it. `giftableFaces`, `mailingProblem`, and `mailingOf` all read that one list (`mailingOf` once read `SHOP_SCENES` alone, which would have sent a gift-only face out as a plain note to everyone). The
  face is the profile's from the send (G-A); opening it in the mailbox is ceremony in the browser
  (an "opened" mark beside the seen record). The tab lists what was sent and deletes one
  (typed-to-confirm; a gift's faces stay given unless taken back; never a reminder's note).
  `scripts/gifts-db-check.ts` proves the SQL. Never send
  a real one to test: the send reaches every active player at once. **Migrations 0024 and 0025 ran
  in production (the Sepolia build) on 2026-11-28** (both tables checked with a read-only query,
  and drizzle's own table holds 26 entries, as the journal does). Notes follow "What to tell me",
  so payday and the deal alert, OFF by default, are kept only for players who turned them on. **The eyes never invert** (the same
  day): on any ground an eye is a light eyeball with a dark pupil, so one ink has a drawing for a
  light ground and one for a dark ground, and what is clear is CUT OUT with a mask, never painted
  in a ground's colour. Where a mark must be square, use A. `tests/lockup.test.tsx` holds it.
  **It is also everywhere the name was set in type** (part 2; `tests/lockup-everywhere.test.ts`): the
  share video's corner (four still pictures, `lockup({ pose })`, picked by `score.ts` `markEyes`),
  a SAVED picture's corner (`cornerMark`; a link card still carries no name), the game's link
  picture (`/embed-image`: the lockup alone, since under the LEXI letters the L tile showed twice),
  the emails' header (a picture, see the email notes), the docs' logo (`docs-site/logo`, still
  files), and the four pages a player lands on outside the game (part 3): a word's share page and
  the earnings page (alive, at their head, linking home), the page after linking X and the
  unsubscribe page (still, `lockupTag`: they are strings and run no script). `Lockup` asks the two
  motion hooks from `components/game/motionPrefs.ts`, never from the letter rig, so a page that
  draws no letters stays light. The operator console's heading and the repository's README carry
  it too. `docs/brand/README.md` lists every place: keep that list true. `npm run brand:art` makes the email's picture and the docs' files too. **A file is never
  alive:** no looping SVG, no animated picture in email, unless the owner asks and it can be checked.
  A new place that names the game draws the lockup: never set LEXIGOTCHI in type again.
- **The logos** (decisions.md #40): **A** is the primary logo and the app icon (the tile on paper,
  with the letters' eyes); **B** is the seal (a gilded tile on engraved blue; in one ink it is pressed
  into every card's back). One source draws them: `src/lib/cardArt/logo.ts` (`logoA`, `logoB`) and
  `seal.ts`. **`npm run brand:art`** (`scripts/brand-art.tsx`) makes `public/icon*.png`,
  `docs-site/favicon.png`, and the exports in `docs/brand/` (the lockup's too) from it. Never edit those files by hand:
  change the source and run the script (`tests/logo.test.ts` fails when they differ, and holds the
  grain mask in `docs/icon/make_grain.py` to the logo's measures). The letter is Söhne Fett's "L" as
  an outline, so no font is needed.
- `src/lib/site.ts` → mini-app manifest + `fc:miniapp` embed (served at `/.well-known/farcaster.json`,
  `/embed-image`, `/icon-image`). Identity/keys via env (`NEXT_PUBLIC_NEYNAR_CLIENT_ID`, `NEYNAR_API_KEY`).
  **The game's own link picture is asked for by an address that names its look**
  (`SITE_CARD_LOOK`, the `v` in `/embed-image?v=2`; `SITE_CARD_PATH` / `SITE_CARD_URL` /
  `SITE_CARD_IMAGE` are the only spellings): it is the picture of every link with none of its own
  (the landing page, `/play`, the collab pitch, a 404). **Raise `SITE_CARD_LOOK` whenever that
  picture changes**, as `CARD_LOOK` is raised for a word's card: X, Farcaster, and Telegram keep a
  picture by its address for good. It became the lockup on 2026-11-27 at the address it had since
  June, and a day later a link to a NEW page still drew June's four LEXI letters in Telegram
  (starl3xx, 2026-11-28: "some of them are out of date"). `tests/site-card.test.ts` fails when the
  picture's source changes and the number doesn't. A new address reaches a kept copy only when
  the app reads the PAGE again: Telegram keeps a page's preview too (its @WebpageBot asks it to
  read a link again), and a post already made on X or Farcaster keeps its old picture. The
  manifest's icon (`/icon-image`) has no number: it is served to be checked again each time
  (`max-age=0`), and a manifest address is not changed without the validator at hand.
  **What a link says of its page** (decisions.md #74; `tests/link-titles.test.ts`): a word's link
  is titled by `showcaseTitle` ("CRANE · a word on Lexigotchi"; never "showcase", a screen that is
  gone); `/play` names its own title and address; the operator console and the tile lab give no
  preview (`openGraph: null`, `twitter: null`). **A page's `openGraph` replaces the root layout's
  whole**, and a page with none takes the layout's whole (the landing page's title and address):
  a new page that should preview as itself names its title, its address, `siteName`, and
  `SITE_CARD_IMAGE`.
  **The player docs have one link picture of their own** (decisions.md #74, 3B;
  `lib/cardArt/docsCard`, `docs-site/images/docs-card-1.png`, named by `seo.metatags` in
  docs.json): paper, the lockup, and "Docs" on an ink pill, made by `npm run brand:art`. Its
  look's number is in its NAME: to change the picture, raise `DOCS_CARD_LOOK`, run the script,
  and docs.json follows by `tests/docs-card.test.ts`. Never put new bytes in a shipped file.
  **`/favicon.ico` is a file in `public/`** (decisions.md #74, 6A; `lib/cardArt/ico`, made by
  `npm run brand:art`): for readers that ask for that address by habit. Never add a favicon to
  the app folder: there it is a route of its own, with its own tag.
- `contracts/` → Foundry suite mirroring the sim's 4-bucket ledger: `FeeRouter` (solvency hub),
  `Letters`/`Words`/`Rolls`/`Staking`/`Prestige`/`Jackpot`/`AnswerChain`/`YieldDistributor`/`Bounty`.
  Deps are gitignored — run `npm run contracts:setup`. Trust seams (signer/keeper) documented in
  `contracts/README.md`. Full mechanics reference: `GAME_DOCUMENTATION.md`; player docs: `docs-site/`.
- `src/app/admin/` + `src/components/admin/` → the **operator console** (`/admin`), modeled on the
  Griddle admin UI in Lexigotchi's design language. **Every time the console shows is on the
  DEVICE's own clock, with the zone's name (`components/admin/time`: `when`, `dayOf`, `clockOf`,
  `UtcClock`, `localized`; decisions.md #72).** Never format a time in a tab, never print UTC there,
  and never write a zone in the code; `tests/admin-time.test.tsx` scans for it. The game's DAY stays
  UTC, and so does whatever leaves the console (a `cast` command, the Safe JSON). Shell: `AdminConsole.tsx` (sectioned tabs) gated by
  `AdminGate.tsx`. Lib in `src/lib/admin/`: `metrics.ts` (memoized `runSim` → Pulse/Economy API payloads,
  served by `src/app/api/admin/{pulse,economy}`), `contracts.ts` (the typed operator surface — every
  owner/keeper fn + ctor, drives Parameters/Keeper/Access/Launch), `tx.ts` (`TxIntent` → `cast` cmd +
  Safe batch; no viem), `deployments.ts` (address registry,
  baseline `config/deployments.json` + localStorage overrides), `auth.ts` (allowlist via
  `NEXT_PUBLIC_ADMIN_*`, dev-open when unset), `format.ts` (USD↔$WORD-wei peg). Tabs in
  `src/components/admin/tabs/`.
  **Execute in wallet** (`ExecuteButton`, `useAdminExecute`; `lib/admin/encode.ts` turns a `TxIntent`
  into calldata, `lib/admin/execute.ts` holds the rules): every transaction form, the Treasury seed
  (approve and seed as one batch, typed "seed" first), and the Parameters tab's **price keeper card**
  (`PriceKeeperCard`: `setPriceKeeper` on all five `PRICED_CONTRACTS` in one send, the address filled
  in only from the System route's `PRICE_KEEPER_PRIVATE_KEY` address, each contract read again after)
  send from the CONNECTED wallet through `sendCallsAttributed`, never sponsored. Before the wallet
  opens it reads the contract's `owner()` (or `keeper()`, or `pendingOwner()` for
  `acceptOwnership`) and names the right wallet when the connected one isn't it, and dry-runs each
  call from that wallet (`eth_call`); a call after an approve in the same batch is not dry-run and
  the button says so. It shows every target's FULL address, marked when it isn't the committed
  registry's, and refuses when the registry is for another chain. **One send at a time for the
  whole console, and nothing more after a send that may still land** (pending, unseen, nobody could
  say: `verdictOf` "unsure") until the page is reloaded; "Check again" asks the chain and sends
  nothing. A wallet error once the send began (anything but a decline) locks too: in the
  one-transaction-a-call fallback the first calls may be out and their hashes are lost. The records
  live in the module, so a tab switch keeps the lock. A seed sent twice is the failure this guards.
  A wallet without batches gets each transaction only after the one before it landed
  (`sendCallsAttributed`'s `waitBetween`, the console's alone), so a seed is estimated after its
  approve; a step that reverts or doesn't land in time stops the rest, and the hashes sent so far
  are traced as usual (a revert is "failed" with its link, retry safe; one still out is "unsure").
  A stopped batch whose sent part landed is "failed", never "done": the rest was not sent. The role read is only a view the contract has (`roleOf`: a repeg is `priceKeeper()`;
  SaleFees.flush and Shop.sweep are anyone's), held for every registry function by the test. `tests/admin-encode.test.ts` holds every registry signature to the
  contract's real ABI (a typo now sends a call no contract answers); `tests/admin-execute.test.tsx`
  the button; `scripts/admin-execute-fork-check.ts` proves the price keeper batch and approve + seed
  against the deployed contracts on an Anvil fork with 2-second blocks. The first real send is the owner's.
  **Live tabs.** Pulse and Treasury read the live game first (`/api/admin/live`: the FeeRouter's pots,
  the treasury, letters minted, words claimed, holders; public chain data, open and edge-cached) and
  label the sim below as "Projection"; Broadcast's templates quote the same live numbers and this
  week's bounty theme (`lib/themes.ts`), never the sim. **Players** (`/api/admin/players`, `lib/admin/playersData.ts`
  → pure `playerRows.ts`): every wallet seen, from the contracts' events since deploy (faucet on
  testnet only; packs and dailies from `Committed`'s count; reveals, claims, rolls, stakes, feeds),
  `scanWorld` holdings, and the database (sightings, profile flags, push browsers, swap listings,
  Farcaster users), plus the beta group's Telegram member count; a funnel and new-player counts that
  leave out the TEAM's wallets (the allowlist, `TEAM_WALLETS`, registry roles, server keys, and any
  wallet linked into a team account). **One row per PLAYER** (`groupPlayers`; starl3xx, 2026-11-27:
  "this is one player"): an account's wallets are listed in its row and added up, and the funnel
  counts players. **Reminders and accounts** (`playerReach.ts` pure, `tabs/PlayerReach.tsx`), per
  player: linked accounts (Farcaster ids from Neynar, X, a confirmed email, Telegram, Coinbase
  verification in two time-capped mainnet multicalls), reminder channels (Farcaster = an id that
  added the mini app, as `reachableFid` decides; browsers; email reminders and the weekly email;
  Telegram, struck through while a channel is off for everyone), and the kinds changed from the
  defaults (`effectiveKinds`). Whether, never which. Every read has its own state, and one that
  failed shows "?" (never "no"): `loadPrefs` answers all-off on a failure, so the tab reads the rows
  itself. **System** (`/api/admin/system`, `systemStatus.ts`): game mode,
  every server key as its public address (`serverKeys.ts`, never the key) with gas and onchain wiring,
  the keeper's last resolve, every feature switch with the setting NAMES it still needs
  (`switches.ts`, shared with Notifications), and applied migrations (drizzle's own table against the
  journal). Notifications shows all three reminder channels. **Players and System are GATED on the
  server** (`lib/admin/serverAuth.ts`): a wallet session (the profile's SIWE token) for a wallet in
  `NEXT_PUBLIC_ADMIN_WALLETS`, or a Quick Auth FID in `NEXT_PUBLIC_ADMIN_FIDS`; `NEXT_PUBLIC_ADMIN_OPEN`
  does NOT open them in production, and they're `no-store`. The client sends the session through
  `useAdminApi` and offers a sign-in on 401. Never import a server module (db, `systemStatus`) VALUE
  into a tab: types only, or the Postgres driver lands in the browser bundle.
- **Wallet sightings** (`lib/sightings.ts`, `lib/db/sightings.ts`, table `wallet_sightings`, migration
  0012): the game posts `/api/players/seen` once per wallet per UTC day (`useWalletSighting`, mounted
  in GameApp) so Players can count wallets that connect and do nothing onchain. Unsigned by design, so
  the count is labelled unverified; rate-limited by IP; a FID only from a verified Quick Auth token.
  Dark (503, no client retry storm: the day is marked only on success) until 0012 is applied.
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
- `src/lib/onchain/builderCode.ts` → **Base Builder Code attribution (ERC-8021)**. Our code
  `bc_bu1cyzms` (base.dev) → `Attribution.toDataSuffix` (the `ox` lib) → a calldata suffix that credits
  our txs on Base. **Every on-chain write the app originates MUST carry it**: ERC-5792 wallets via
  `builderCapabilities()` on `wallet_sendCalls` (wagmi `useSendCalls` or the mini-app EIP-1193
  provider), raw `eth_sendTransaction` via `appendBuilderSuffix(data)`. The single write chokepoint that
  injects it is `src/lib/onchain/sendCalls.ts` (`sendCallsAttributed`) — every contract write routes
  through it. **Every player action also runs through the action gate**
  (`src/lib/onchain/actionGate.ts`, `track()` in `ChainGameProvider`): the BusyPill shows it from the
  tap (preparing → confirm in your wallet → waiting for the chain), and a second tap while one is in
  flight sends nothing. Wrap any new action in `track`, or its tap looks ignored during the
  proof/voucher/read work before the wallet opens, and send with the `run` it hands the flow (each
  action's own, so an action abandoned with Hide can't drive a newer one's status). Claim, stake, unstake, and feed then **re-read the words until the change shows** (`sendAndSettle`, `src/lib/onchain/settle.ts`: reads at 0, 2, 5, 10, and 20 s) and announce it with the word; one read right after a send misses it, because a send returns when the wallet accepts and the words are a log scan. The testnet **faucet**
  settles on the mint's OWN result, on the same schedule (`settleSend` in `src/lib/onchain/traceSend.ts`:
  the receipt on Base Sepolia, or `wallet_getCallsStatus` for a batch, whose "failed" beats a
  bundler receipt that succeeded), and names any other outcome: never reached Base Sepolia, another
  network, reverted, or pending. The balance is only the fallback for a send nobody can trace, from a
  fresh read (a cached baseline both missed real mints and passed off earlier ones). Every read is
  capped, since the action gate waits on them. "Sent" proved nothing: a tester's wallet said sent
  and broadcast nothing (2026-11-24). **Rolls (and ascension attempts, see the word ladder below) are
  finished by the server** (decisions.md #14): `revealRoll` posts `{ relay: true }` and
  `/api/roll/reveal` sends `Rolls.reveal` from `RELAYER_PRIVATE_KEY` (`src/lib/onchain/relayer.ts`),
  so the wallet never previews the result; the answer's `relayed` field says what happened, and only
  "nothing broadcast" returns a signature for the wallet to send. **The server opens packs too**
  (decisions.md #49; `revealCommit`, `/api/mint/reveal` with `{ relay: true }`, `relayLettersReveal`):
  a pack, a free pack, and a daily letter whose reveal didn't ride its commit are ONE wallet
  confirmation. What the game does with each answer is `lib/onchain/packReveal.ts` (pure, tested):
  **only an answer with no `relayed` field reaches the wallet**; "mined" and "already" name the
  letters the CHAIN minted (the reveal's own `Revealed` event, `relayOutcome`), never the stored draw
  (which is served again only while it can still mint, so it can name different letters for a pack
  long since opened); "pending" and "reverted" name none, and the game waits for
  `commits(id).revealed`, then asks once more. A lost answer is "ask the chain" (`answerLost`). A
  commit seen revealed goes in `revealedPacks` and is skipped by every search for an open pack
  (`openPacks`): a lagging node would hand the old pack back as the new one. The free daily's bundle
  (commit + reveal in one send) is NOT relayed, and a paid pack can never be bundled: a pre-signed
  reveal would show the letters before the price is paid. Without `relay: true` the route answers
  exactly as before (`tests/mint-relay-route.test.ts`). `scripts/pack-relay-fork-check.ts` proves it
  against the deployed Letters on an Anvil fork (no real keys, no `DATABASE_URL`): rerun it after
  touching the route, the relayer, or `Letters.reveal`. **A pack comes by mail** (decisions.md #49,
  part 2; `sheets/MailSheet.tsx`, sheet kind `mail`; rules in `mail/mailFlow.ts`, pure, tested; art
  in `lib/cardArt/mail.ts`, the cards' engraving, each piece a still picture moved whole): a paid
  pack, the free pack, and the daily letter (one letter: "Contents: 1 letter", never "Paid"). The
  piece in hand is `g.mail` (both stores), because the purchase outlives the sheet. **The daily
  letter is NOT the pack's flow with a count of one** (part 3): its commit and reveal ride one send
  with a PREDICTED commit id, and the wallet's "sent" can't say which of them landed. Its marks
  follow `lib/onchain/dailySend` (`dailyPlan`, pure, tested): the number only once the chain says
  that id is this wallet's one-letter commit (never print the predicted id), the tear only once
  the chain says "revealed", the letter from the route's "already" answer (the chain's), the
  server asked to open it only when the wallet's own reveal can no longer land (two reveals for
  one commit means one reverts), and the envelope leaves only when `dailyUsed` says nothing was
  committed AND the send is known to have failed (a send that is only slow is "unsure": the note
  stays). **Hiding the daily's letter is a DISPLAY rule** (`lib/dailyNote` `dailySealed`, pure,
  tested): the letter goes on the stored note at the send, and the tile beside "claimed" is
  hidden only while a sealed one-letter envelope stands in this browser (in hand, kept as mail,
  or a one-letter commit still to be opened). Never bring back "a note with no letter must find
  its envelope": it took five rounds of fixes and was removed. An envelope lost to a reload costs
  the ceremony only. **Mail opened late says
  less** (`Mail.plain`, `hadFor`): a commit that was already revealed when the card opened it, or
  letters that went to a linked wallet, get no tags, no "new", and no word named. **Sound**
  (part 4; `lib/sound.ts`, `mail/mailCues.ts`, `useSound.ts`, `SoundToggle.tsx`): off until the
  player turns it on (More, the profile, since the desktop rail has no More, or the small switch
  under an envelope), kept per browser, and off
  means off (no file fetched, no AudioContext). **The eight files are in the repository**
  (`public/sfx/mail/`; starl3xx, 2026-11-27: "you can incorporate the sounds"), each the take he
  chose, held to its hash by `tests/sound-files.test.ts`: a changed or new cue changes that test
  in the same PR. `SOUND_READY` is worked out at build time (next.config.mjs:
  `public/sfx/mail/drop.mp3` exists, or `NEXT_PUBLIC_SOUND_BASE` is set), so a build without
  them is dark. **A new sound is the owner's to hear and approve first**, and its terms are read
  before it is committed (the sound-effects terms forbid making output available as isolated audio
  files, and this repository is public: he accepted that for these eight). A cue comes from a
  STEP (`cuesForStep`, pure),
  never from what the envelope shows when it appears, and letters make one cue a step. A new
  sound goes through `play` from a step function like that one. A browser plays only after a
  tap: `useSoundGestures` wakes the context on every tap while sound is on, and anything that
  plays cues by itself later (an envelope: its stamp lands when the chain says so) keeps it
  awake with `holdSound` while it is on screen, then lets it rest. To check sound without ears,
  record `AudioBufferSourceNode.start` in Playwright, naming each buffer by the file it was
  decoded from (two cues are the same length).
  **Each mark on the envelope is a true step:** the sheet opens with the wallet, the stamp when the
  commit is sent, the postmark and its number (`mailNumber`: the commit id plus one, one series for
  packs, free packs, and daily letters) when the commit is on chain, and the strip tears only when
  the chain says the pack is revealed. Never show a mark early, and never print a predicted number.
  The best letter comes out last (`revealOrder`); the count names newly spellable words with
  `newlySpellableWith` (the bought-letters rule: nothing named until the bag shows every letter).
  **Unopened mail is two things** (`pendingReveals`, the "Your mail is waiting" card on Today and
  Mint): a commit the server still has to open, and an envelope that arrived and was never torn,
  which is a record in the browser only (`lib/mailbox`, per chain, Letters address, and wallet):
  ceremony, never state, since those letters are in the bag. `settleMail` takes each pack's own
  `had` and `mine` (another envelope may be in hand when it lands) and writes to the box of the
  wallet that bought it. **Every flow that opens an envelope runs inside `mailGuard`**: a throw
  before the commit is sent drops the envelope ("nothing was spent"); after, the envelope says the
  pack is safe and waits, and the open commits are re-read on a stagger so the card shows it. An
  envelope left on "Minting your letters…" is the bug it prevents. **The bag's read lags a reveal
  by seconds**, so the order and tags come from `bagWithMail` (what the bag held plus the piece's
  letters), the next piece's `had` from `bagBefore` (never less than the last piece left, for
  60 s), and only the count's claim waits for the bag itself. To run the real-wallet path with no
  real key or database: an Anvil fork, the fork's Letters told to trust a test signer (as
  `scripts/pack-relay-fork-check.ts` does), a dev server with `NEXT_PUBLIC_RPC_URL` at the fork and
  every `.env.local` secret overridden EMPTY on the command line (`/api/health/db` must answer
  `ok: false`), and a browser wallet that forwards to the fork; `evm_setIntervalMining` makes
  the steps slow enough to see. Say "mail", never "post" (docs/messaging.md). Letters from the Market
  never come by mail. Its styles sit ABOVE the cards' section in globals.css (a card test reads the
  file's tail), and `tests/mail-sheet.test.tsx` fails on a scale, on travel outside the
  no-preference block, and on any loop but the pull tab's nudge and the blink. **Which game runs** (`src/lib/onchain/gameMode.ts`): the chain store wherever this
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
  **A try is made in the ascend sheet** (decisions.md #36; `sheets/AscendSheet.tsx`, sheet kind
  `ascend`, rules in `components/game/ascendFlow.ts`, pure, tested): the word at full size, its
  letters nervous while a try is out (the rig's `rolling` state, out of step), then the result
  passing along the word letter by letter (`TileWord`'s `states` / `gilds`), and "Try again" or
  "Try for" the next stage on the result. **A try in flight is "Attempting ascension", never
  "Ascending"** (starl3xx, 2026-11-25: it may miss), and the act is a "try"; `tests/ascend-sheet.test.tsx`
  holds it. The button's price is the stage's fee plus the snack the try burns: what the wallet pays.
  **The server finishes the attempt** (decisions.md #44, as it does rolls, #14): the game posts
  `{ commitId, relay: true }` to `/api/prestige/reveal`, which sends `Prestige.reveal` from
  `RELAYER_PRIVATE_KEY` (`lib/onchain/relayer.ts`, `relayPrestigeReveal`) and answers with what
  the CHAIN did, read from the reveal's own event (`lib/onchain/relayOutcome.ts`, tested on real
  Sepolia logs): a hit's new level, or a miss's pity plus the level read AT the reveal's block (the
  event doesn't carry it; the same word may stand stages higher later). One wallet confirmation an
  attempt. `revealPlan` (`lib/onchain/ascendResult.ts`) says what the game does with each answer:
  **only an answer with no `relayed` field ever reaches the wallet** (no relayer key, or its send
  was refused); once anything is broadcast (`pending`, `reverted`), or was done already
  (`already`), the game reads the chain and never sends a second reveal. The route without
  `relay: true` answers exactly as before (an old client bundle keeps working through a deploy).
  The relayer's in-flight sends are keyed by contract AND commit (`roll:7`, `prestige:7`): each
  contract counts its own commits. **A lost answer is the usual way to end unfinished now** (the
  route holds the request up to 20 s for the block): on a failed fetch or a 5xx the game asks the
  chain before calling anything unfinished (`answerLost`), the unfinished mark keeps its commit
  id so "Finish your attempt" asks the server about THAT commit and says its result, and a mark
  whose reveal lands later on its own is dropped with its result said in a toast (the words
  effect; a word with an action in flight is left to that action).
  **The result is the chain's, not the signature's:** when the game reads it itself,
  `settleAscension` waits for `commits(id).revealed` and reads the word's stage and pity in the
  same multicall (`readPrestigeAttempt`); `lib/onchain/ascendResult.ts` decides what that is (a
  result, a "foreign" earlier attempt → ready again, or unfinished → stranded, no try offered);
  and `lib/onchain/stageOverlay.ts` shows the new stage over the slower words read (60 s at most).
  Every path that learns a reveal landed ends in `noteAscension` (never open again, stage noted,
  mark cleared, words re-read). Attempts read as revealed are skipped by every later search for an
  open one (`revealedAttempts`), as `revealedRolls` are. The outcome carries the chain's own
  `stage` (level, pity), and the sheet shows that, never one worked out from hit or miss. **How a
  try ends is said once, and always:** by the sheet it was made in, or, if that sheet has gone
  (the same sheet OBJECT, not any ascend sheet), by a toast (`resultToast`, `strandedToast`); a try
  that ended unfinished also marks its word for the session (`unfinishedAscents`, cleared by
  `pruneUnfinished` or the next reveal read back), which the word sheet and the ascend sheet say.
  **A paid, unfinished attempt is finished with no price and no gate:** the ascend sheet's button
  becomes "Finish your attempt" (`prestige(word, { finishOnly: true })`: sends that attempt's
  reveal, never pays for a new one, and says so when none is open), and it never checks the
  balance or the stake; the word sheet's button into the sheet always opens for such a word
  (`ascendDoor`). Any new gate on trying must leave finishing alone.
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
  card face, and its back (never scene: see "A card's words" above).
- **Never write:** price, pump, moon, invest, investment, "number go up", or a dollar figure for
  $WORD or the jackpot. USD prices of game actions ("a pack is $1") are fine, and so are the
  functional uses: a word's sale price on the Market and the $WORD page's own data. One exception
  (decisions.md #46): Today's three pot tiles show "about $X" beside each pot, never for test
  $WORD. A second (decisions.md #38, amended): the earnings share PICTURE says "about $X" under
  the player's total, signed by the server at a live price, never for test $WORD. A third
  (decisions.md #77): the top bar's balance says "85.4M $WORD (~$15 USD)" from lg (the owner's
  line), never for test $WORD. Nowhere else
  (a post's own words, reminders, landing, docs, bot posts) gets a dollar figure for $WORD.
- **Waking a word is an act** (decisions.md #64; `components/game/wake/`): the wake passes along
  the word a letter at a time as the card's ink comes back, the word raises its joined hands, and
  it bows. **Nothing looks awake before the chain says so:** while a wake is on its way a card
  HOLDS the look it had (the words list can turn awake a moment before the card is told), and the
  letters do the waiting (one sleeper at a time half opens its eyes). `wake/wakeFlow.ts` is the
  rules, pure and tested (`tests/wake-flow.test.ts`); `wake/wakeRun.ts` is the wake in hand,
  outside any screen, since a wake outlives the screen it was started on; `wake/useWakeAct.ts` is
  one card's part. **Every Wake button calls `useWake`, never `g.feed` / `g.feedAll` on its own**
  (those answer `landed`, `pending`, or `none`, which is how a card knows a wake came to nothing).
  The card in focus plays the whole act; a small card is a still picture and hops once at its
  turn. No tile is scaled: `.wk-rise` / `.wk-bow` are moments on the box around a letter, in the
  hover's own way; the raised hands are a second drawing of the arms (`armsUp`); a small card's
  hop is the `translate` property on the tile, never a `transform` (the stance is the box's
  transform). The rig's state for a woken letter is `glad`. No sound, and no hook for one.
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
  `CLAUDE.md`/`docs/web3-runtime-plan.md`. Copy about a switchable feature reads the switch
  (`usePublicProfile().xEnabled`/`emailEnabled` in the app, `xEnabled()`/`emailEnabled()` on the
  server) so it can't run ahead of production; `docs-site/` can't, so change it with the switch.
  Say in the PR which surfaces you checked. Refresh the screenshots (`npm run docs:shots -- <names>`)
  when a pictured screen changes.
- **Player-facing copy follows the house rules, and `tests/copy-rules.test.ts` enforces them** on
  every rendered string in `src/components/game`, `src/components/landing`, `howItWorks.ts`, and the
  notification templates: no em dashes (pick the mark the sentence needs: colon, comma, period, or
  brackets; a missing value shows an en dash "–"), curly apostrophes and quotes, and "onchain" as one
  word. Code comments are exempt.
- **The design language: three kinds of thing, and one test** (decisions.md #66; starl3xx,
  2026-11-27, adopting the design audit's 1A). **A letter** is a character (the tile, its face,
  arms, legs, and what it wears: its gilding and its rarity's finish): flat and colourful with an
  even ink outline, moving all the time, never changing size, set in Söhne. **A card, and what is
  around a letter,** is an object (the card, its face, frame, ribbon, and back, and every effect
  that is not the letter: shadow, rays, confetti, halo, rack, table): engraved, ruled linework in
  ink on paper; it moves in moments; the serif says what is true about the word, and the word is
  Söhne. **The interface** is the desk the cards lie on, and the labels and controls beside them:
  paper and ink, flat, quiet, ruled where it needs a line, with NO engraving of its own to compete
  with a card. Colour there means something (below). It moves only when touched, or when
  something arrives. Söhne for names and controls, the serif for figures and facts, and status is
  never bold. **The test for any element is one question: is it on the letter?** Yes: flat and
  colourful. Around the letter: engraved. Neither: interface, and it stays quiet. Not adopted
  yet, because each is its own open choice: a colour that names a room, and one settling time for
  the interface. **A box is flat** (part 1): no box in the interface fades from one colour to
  another. A box that belongs to one of the meanings takes a `<Card tint="gold" | "teal" |
  "candy">` (`wash` in tailwind.config.ts: the hue thinned into the card's own colour, a SOLID
  colour that takes the place of `bg-card`). Gold is 15% and no more, because `gold.deep` display
  numbers stand on it. `tests/flat-tints.test.ts` holds it. **The star, the crown, and the
  twinkle are the game's own** (part 2; `lib/engravedMark`, `components/game/EngravedMark`): an
  ink outline, one flat gold fill, and ruled shade lines from 20 px (a line is never finer than a
  pixel on the screen, so a smaller mark is its outline and its fill). The star is ascension, the
  crown a raised letter, the twinkle "new". The game's icon set has NO Star and NO Crown: draw
  `<EngravedMark kind size>`, with `earned={false}` for a stage not yet reached. The bought
  sparkle is left only where it means Mint, and the bought confetti only in the "Wake them every
  day" step picture: both wait for the owner (the audit's parts 5 and 6, and 5F or 5G), and
  `tests/engraved-marks.test.tsx` lists the files. The jackpot has no burst: the winner's card
  cheers with the letters' own engraved confetti. **Figures and facts are in the card's serif**
  (part 3; globals.css): `.fig` for a FIGURE that stands as a value (a pot, a balance, a price,
  a count, a rank: bold, as the card's back sets its number) and `.fact` for a FACT in words or a
  quiet value in a ledger (regular). Two weights, and never a weight class beside them. **Never in
  the serif: a word or a letter of the game, a player's or a set's name, the bounty's theme (it
  can name a letter), a button, a tab, a chip, a heading, or a sentence.** So put the class on
  the figure ITSELF, never on a slot that several things share (the Let's Have A Word! page shows
  a WORD where it shows a figure): a ledger row asks for it with `fact`, a stat with `fig`. A
  number inside a sentence or a button stays one face with its sentence.
  `tests/serif-figures.test.tsx` holds it. **Three weights, one grey, a 12 px floor, no
  decorative capitals** (part 4; `tests/type-rules.test.ts` fails on anything else). Söhne is
  `font-normal` for reading, `font-medium` for labels and for emphasis inside a sentence, and
  `font-extrabold` for headings and buttons ONLY: never `font-bold`, `font-semibold`, or
  `font-black`. A heading is a heading tag or a title by its role (an item's name, a result); a
  button is one drawn as a button (a cel, or a press that is not a round chip). A row of the
  rail, a tab, a filter chip, a pill, a quiet text button, a link, and a toast are labels:
  medium. A `<strong>` in running text is medium by a base rule; a WORD's or a player's name in
  a sentence takes no weight at all (a word is already in capitals). **Secondary text is
  `text-ink/70` and no other strength** (`text-paper/70` on a dark ground); `text-ink/40` is
  only for what is not text (an icon, a mark not yet earned, a placeholder, a disabled control).
  Running text is never under `text-xs`; the test lists the chips, tags, and compact figures
  that may be. No `uppercase` on a label. **A letter drawn as plain text names its own face**
  (`.mini-tile`, `.need-letter`, `.lk-slot`), so it never inherits the serif. Not the interface,
  and exempt: what is on a letter, a card's own lettering, the server's pictures, the operator
  console. **When a mark is proposed large, draw it at
  every size the game shows it before building** (the twinkle was shown at 52 px and is used at
  13). **After changing tailwind.config.ts,
  touch `src/app/globals.css`:** a running dev server kept serving the old stylesheet (the new
  classes painted nothing), through a restart too. **The game draws its own tick box, radio
  button, and switch** (part 5, the audit's 6C; `components/game/controls.tsx` `Tick` / `Radio` /
  `Switch`, `.ctl-*` in globals.css): ink and paper, and ink is "on", as on the tabs and filters.
  A SWITCH for one setting that takes effect at once (sound, my picture on my cards, email me
  reminders), a TICK box for a list where several may be chosen or a choice that waits for a
  button (also move my $WORD), a RADIO button for one of a few. `Segmented` stays for views and
  filters, and an action that can fail (browser reminders ask the browser's permission) stays a
  button. Each is the real `<input>`, invisible over its drawing, so a wrapping `<label>`, the
  keyboard, and a screen reader work as before. Never a native `type="checkbox"` or `"radio"`
  or an `accent-*` tint in player-facing code: `tests/own-controls.test.tsx`. A reduced-motion
  rule must name a control as its own rule does (`.ctl-switch .ctl-mark::after`): the plainer
  `.ctl-mark::after` lost, and the knob still slid.
- **The game's visual system (UI proposal, Nov 2026).** One meaning per color: teal = grow and care
  (claim, stake, feed), gold = chance (roll, jackpot), candy = spend (packs, Buy $WORD, connect),
  ink = "you are here" (active tab, switches, filters). Colored text uses the `-ink` shades and
  cream-labeled fills use `candy.deep` (tailwind.config.ts says why: contrast). `.cel` is for the one
  main card on a screen and for the player's own item in a list; repeated list items use `.cel-sm`.
  No decorative all-caps labels: capitals mean a raised letter in this game. Text floor is 12 px
  (`text-xs`), except compact chips and the header's balance line. (Both are held by a test now:
  see "The design language" above, part 4.)
  Raised surfaces (cards, list tiles, ghost buttons, chips, inputs) use `bg-card`, a shade lighter
  than the paper page; the page, sheets, and full-screen overlays stay `bg-paper`.
- **Interaction and motion (globals.css).** Anything clickable answers the pointer: `.press` (a cel
  that lifts on hover and pushes into its shadow on press; `--sh` is its shadow size),
  `.press-icon`, `.tile-press` (letter characters hop), `.round-btn`, and `<Segmented>` (a sliding
  ink thumb). Sheets animate in and out (`SheetHost` keeps a closed sheet mounted for
  `SHEET_EXIT_MS`; Escape closes; a sheet's body is its ONE scroller, and a button that must stay in
  view while a long body scrolls is the sheet's `foot`, as the face picker's Done is: the title
  bar's mirror, paper and one rule, no shadow), screens cascade in (`.view-in`, not on first load), toasts have
  icons, hold on hover, and dismiss on click, and balances and pots count (`TweenNumber`). Hover
  styles are gated to real pointers (`hoverOnlyWhenSupported`), and all movement sits behind
  `prefers-reduced-motion: no-preference`: never cancel a transform under `reduce`, because that
  also clears resting transforms (the Segmented thumb's position, a selected tile's lift).
- **Builder-code attribution is mandatory**: every on-chain action routes through
  `src/lib/onchain/builderCode.ts` (ERC-8021 suffix) or we silently forfeit Base builder rewards —
  the tx still sends, it's just uncredited. `tests/builder-code.test.ts` is the round-trip guardrail.

This codebase is yours: what it's for and how it's built are your call, and you'll keep building on it.
