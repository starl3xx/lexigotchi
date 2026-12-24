---
paths:
  - "src/components/game/GameApp.tsx"
  - "src/components/game/state.tsx"
  - "src/components/game/Providers.tsx"
  - "src/components/game/MiniAppHost.tsx"
  - "src/lib/miniAppHost.ts"
  - "src/components/game/ConnectPanel.tsx"
  - "src/components/game/SignInWithCoinbaseWallet.tsx"
  - "src/components/game/useViewer.ts"
  - "src/components/game/useShare.ts"
  - "src/components/game/WalletNetworkNotice.tsx"
  - "src/lib/onchain/walletNetwork.ts"
  - "src/components/game/screens/**/*"
  - "src/components/game/sheets/CheatSheet.tsx"
  - "src/components/game/CheatLink.tsx"
  - "src/components/game/sheets/BalanceSheet.tsx"
  - "src/components/game/inbox/**/*"
  - "src/lib/inbox/**/*"
  - "src/lib/db/gameNotes.ts"
  - "src/app/api/inbox/**/*"
  - "src/components/game/wake/**/*"
  - "src/components/game/wakeCost.ts"
  - "src/components/game/useWakeCost.ts"
  - "src/components/game/StatusMarks.tsx"
  - "src/components/game/stageMarks.ts"
  - "src/components/game/TodayStage.tsx"
  - "src/components/game/TodayLetters.tsx"
  - "src/components/game/todayPots.ts"
  - "src/components/game/LetterOdds.tsx"
  - "src/lib/letterOdds.ts"
  - "src/components/cards/FaceDownCard.tsx"
  - "src/components/cards/WaitingFaceDown.tsx"
  - "src/components/game/RunningWords.tsx"
  - "src/components/game/inTheRunning.ts"
  - "src/components/game/usePastWords.ts"
  - "src/lib/jackpotDraws.ts"
  - "tests/jackpot-*"
  - "tests/running-words*"
  - "tests/spell-bounty*"
  - "src/app/api/word/**/*"
  - "src/app/api/lhaw/**/*"
  - "src/lib/wordStats.ts"
  - "src/lib/swap/**/*"
  - "src/components/game/SwapCard.tsx"
  - "src/components/game/useBuyWord.ts"
  - "src/lib/onchain/mainnet.ts"
  - "tests/top-bar*"
  - "tests/inbox*"
  - "tests/wake-*"
  - "tests/stage-marks*"
  - "tests/today-*"
  - "tests/letter-odds*"
  - "tests/face-down-card*"
  - "tests/mini-app-host*"
  - "tests/wallet-network*"
  - "tests/swap*"
  - "tests/draw-pinned*"
  - "scripts/gifts-db-check.ts"
  - "scripts/notes-db-check.ts"
  - "src/components/game/UsdNote.tsx"
  - "tests/cheat-sheet*"
  - "tests/usd-figures*"
  - "src/components/game/walletTheme.ts"
  - "src/lib/db/gifts.ts"
  - "src/lib/howItWorks.ts"
  - "src/components/game/Onboarding.tsx"
  - "src/components/landing/LandingPage.tsx"
  - "tests/step-pictures*"
---

# The game's shell and screens: the host, wallets, Today, Mint, the jackpot, the top bar, the mailbox, the $WORD and LHAW pages, and the wake

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- `/` is the landing page (`src/components/landing/LandingPage.tsx`, a server page with no wallet code); the game is **`/play`**, which is also the mini app's `homeUrl`. `/play` is responsive by width only (`GameApp.tsx`): the portrait app below `md` (phones, and every mini-app host, which renders ~424px wide), and a desktop page from `md` (a side rail with every destination, the page title in the header, screens in `lg` two-column grids, sheets as centered dialogs). Never branch the layout on `useViewer().environment`: it reads "loading" first. The four how-it-works steps live in `src/lib/howItWorks.ts`, shared by the landing page and the in-game onboarding. Their pictures are letters acting the step out, with no icon between letters and no letter shown at its snack (decisions.md #50, part 5; `tests/step-pictures.test.ts`).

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
  (`lib/onchain/walletNetwork.ts`: the game's network, Base mainnet in production and Base Sepolia on test builds; on the
  $WORD page, whose swap is on Base mainnet, Base or the game's; the Market is the game's). Its Switch runs sendCalls' `ensureChain` (wagmi's `switchChain`
  never returns from a wallet that stays put); its Disconnect is wagmi's. RainbowKit's account
  modal, which held the only Disconnect, isn't offered on a network RainbowKit doesn't know, so
  Rainbow's browser on Base had no way out (2026-11-25). Disconnect also sits under the profile's
  Wallets ("Disconnect this wallet") and in Your $WORD. Known gap: RainbowKit asks for the switch during connect, and a wallet
  that accepts it and stays put never finishes connecting (wagmi waits for a change event).
  `ConnectPanel.tsx` (the web front door: wallet required,
  via the RainbowKit modal or "Sign in with Coinbase Wallet" in `SignInWithCoinbaseWallet.tsx`, our own button for the Base Account connector under Coinbase's new name, decisions.md #13; Farcaster an optional
  link — decisions.md #9; **it opens with the free letters** (starl3xx, 2026-12-23), and with "Welcome
  back" where the browser holds a sighting mark; a visitor whose tab has shown `/` skips the intro,
  whose four steps `/` has just told, `lib/sawHome`), `useViewer.ts` (FID/identity),
  `useShare.ts` (`usePostToX` first, then composeCast), `screens/`, `sheets/` (incl. `BalanceSheet.tsx` and `CheatSheet.tsx`: a two-tab reference behind the rail's "Cheat sheet" on desktop and the header's "?" on phones — **How to play** + **Prices & odds** with live prices, rarity weights, roll/ascension ladders, Grail pull summary + Mint jump, fee splits, and the canonical `UsdNote`; the docs and intro replay are one tap inside it). **Contextual `?` jump pills (`CheatLink.tsx`, decisions.md #120):** place them sparingly — only where players genuinely have a mid-flow question (~4–5 spots across the app as guidance, not a hard cap) so screens stay calm instead of sprouting `?` pills on every card. The old in-game FAQ is gone: the player docs at lexigotchi.fun/docs (`docs-site/`) replace it, opened with `useOpenUrl` (`useShare.ts`; `DOCS_URL` in `site.ts`) so a mini-app host keeps the game.
- `/api/word` + `WordScreen` → the in-game **$WORD** page (rail: "$WORD universe", above LHAW): the
  real token on Base mainnet whatever NETWORK is (`lib/onchain/mainnet.ts`). Price and market cap from
  the app's oracle (one price source per page), supply and both kinds of burn (`lib/wordStats.ts`:
  destroyed = 100B minted − totalSupply; the dead address holds LHAW's old V2 "burns"), the deepest
  pool from GeckoTerminal (its token-level `total_reserve_in_usd` is only the $WORD side; the pool's
  `reserve_in_usd` is both), and LHAW's staked total and burn counter. `useBuyWord` is Farcaster's Buy; on the web
  a Buy button shows `SwapCard` where it stands (Your $WORD's sheet too), never an outside swap: only ours carries the builder code.
  **Swap** (`SwapCard`, web only; Farcaster uses the host's swapToken): KyberSwap quotes and calldata
  via `/api/swap/{quote,build,balances}` with the rules in `lib/swap/kyber.ts` (ETH/USDC ⇄ $WORD
  only, router pinned to `KYBER_ROUTER` and refused otherwise, recipient = sender, exact-amount
  approvals, no paymaster). Sent through `sendCallsAttributed(..., { network: BASE, sponsored: false })`
  so it carries the builder suffix and must be on Base mainnet even on a testnet build.
- `/api/lhaw` + `LhawScreen` → the in-game **Let's Have A Word!** page (rail: "$WORD universe"): LHAW's
  live round, last round, rounds played, and $WORD supply, read server-side from LHAW's public API
  (cached a minute), plus how to play (from LHAW's FAQ.md; keep in step if LHAW changes a rule).
  It, Jackpot, Market, the Leaderboard, the Dictionary, Shop, Letterpress, `$WORD`, and More are
  `PUBLIC_VIEWS` in GameApp: no wallet needed. When `status === "no-wallet"` in the chain game
  (`signedOut.ts`), only the four wallet-only views (`home`, `bag`, `mint`, `claim`) stay behind
  `ConnectPanel` (with a quiet lock cue in the rail, Quick Jump, and `QuickGrid`, and a tailored
  1-line hook above `ConnectPanel` on `bag`/`mint`/`claim`, plus a 3-card peek strip under Today's
  `ConnectPanel`). The top bar replaces Mailbox + Purse + Avatar with one Connect button (ghost on
  gated views, candy on public views), and mobile `BottomNav` swaps to `Today · Win · Market ·
  Words · More` until connected.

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
  UPPERCASE first to a limit, Spell, Mint) top right, next steps under the letters (`todaySteps.ts`: collect,
  stake, ONE word to spell with a count of the others that opens Spell, ONE word to ascend, roll, three rows before "Show more"; the ascend row skips a try
  still to finish, which the mailbox offers), then **the three
  pots** in one row of equal tiles across both columns (decisions.md #46; `TodayPots`, rules in
  `todayPots.ts`): the jackpot, the bounty, and the Rewards Pool, each its $WORD amount, "about $X"
  (the test game: "≈$X" in "test $WORD"; neither without a live price: decisions.md #80, #120), and a line of its own; a pot not read yet is a dash
  (`potsKnown`). Then the quick actions. Two free-flowing columns on lg; a phone stacks them in that
  order, the pots still three across (two layouts picked by `useWide`, each in reading order). Every card speaks to the player in
  front of it: the empty stage per `emptyStageCase` (loading, words only in a linked wallet, can
  spell, needs more letters, brand new), one loud "get letters" button at a time, the jackpot saying
  how to get in, and `state.wordsLoading` (chain store) so a returning player never sees the
  newcomer's invitation while their words load (Today, Bag).

- **The Mint tab uses the Collector’s Counter & Printer’s Specimen Tray** (decisions.md #33, #101;
  `screens/MintScreen.tsx`, `components/game/LetterOdds.tsx`, `lib/letterOdds.ts`): asymmetric 7/5
  top counter (focal cel-bordered Pack of 5 card, no eyebrow above its heading since decisions.md #113, beside an
  open-tabletop Daily Desk) above the 28-cell engraved Specimen Tray (`7×4` desktop / `4×7` phone:
  26 letter compartments + 2-slot Rarest Pull colophon, open on the tabletop, never a card).
  `letterWeights` is the ONE weight: the signer's `drawLetters` draws by it and the tray shows it
  normalized (`letterOdds`, `packOdds`, `packsPer`), so never give the draw or the screen its own
  copy, and never change the draw's arithmetic (`tests/draw-pinned.test.ts` holds its letters for
  fixed seeds; a paid commit's letters depend on them). Includes M1–M5: Per pull / Per pack switch,
  A–Z (default) / Rarest sort, Grail diamond + wash on `GRAILS` (`v, z, x, j, q`), tap-a-letter
  Specimen Inspector (with Market, Dictionary, and Letterpress jumps), and quiet `×N` / `need` bag
  counts shown only when the player holds at least one letter. The chain game reads supply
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
  screen adds a `ViewSection` the same way. **The card says who is in so far** (starl3xx,
  2026-12-23) and about what the player's words, or one more Common word, would get:
  `lib/bountyField`, from `/api/world`'s `bounty`, weighed by the keeper's own `bountyWeight`. It
  shows nothing while that count is unread or is about another week or theme, and no estimate on a
  week's first day until last week is paid (`bountyPotOf`: the bucket is still last week's money).
- **Today's word and the player's own words** (decisions.md #126; `lib/closestWord.ts`, pure and
  tested): once today's word is out, the Jackpot page's day entry and Today's jackpot tile name the
  player's closest word ("Your CRANK shares 4 letters with it, each in the same place.": in place,
  then shared, then rarer, then A to Z; under 2 shared, nothing). Word play, never a near win
  (`docs/messaging.md`), and the player's alone. Never on a held day, for the winner, or while the
  words are unread. A player who holds the day's word asleep gets the care line, said as it is NOW
  (never why it sat out: the sleep clock runs unstaked and goes with a sale), with advice for every
  word, only where this wallet can wake it (`wordsToFeed`: owner or caretaker); unstaked keeps the
  plain line. The tile reads
  today's word onchain from `usePastWords` (the latest day, if it is today and not held), since the
  chain game never sets `jackpotRevealed`. One rule for the page, the tile, and the practice reveal.
- **The Jackpot page is in the order a player asks** (decisions.md #88): how big and when (the
  pot, the next word face down, the countdown), am I in (`RunningWords`), what happened (the
  recent jackpot words). **Onchain nothing is pressed:** the keeper's run reveals the word and
  pays or rolls the pot over in one transaction (`Jackpot.resolve`), so "Reveal it now" is the
  PRACTICE game's alone, the face-down card is the NEXT word, and after midnight before the run
  lands the page says so (`drawState` in `lib/jackpotDraws`, the bot's rule too). **The card
  peeks** (`cards/WaitingFaceDown`): a moment on a fixed beat, never the rarity's (that would
  tell the rarity), only the face turning. **`RunningWords` serves the jackpot and the bounty**
  (they count the same words: staked, not asleep; rules in `inTheRunning.ts`, pure): every word
  shows, the ones out dimmed, and the fixes are one tap (Wake through `useWake`; Stake for the
  connected wallet's own unstaked words, never one for sale; no batch stake exists). **"Wake all"
  only where it is all** (`wakeAllCovers`): `feedAll` wakes EVERY sleepy word the player has,
  whatever list its button stood under, so a card listing some of them wakes each by itself. **The past
  days are the chain's** (`usePastWords` ← /api/world `draws` ← lib/world `scanDraws`): a day is
  the JACKPOT event's UTC day, never AnswerChain's counter, and a word is paired with its result
  only through `drawsOf`. A missing `draws` is unknown, an empty one is "no reveal yet". **Every face-up card on the page opens its word** (`FaceUp`): the card is INSIDE the button, never under one laid over it (the Bag's `.sc-open`), or the winner's letters lose the pointer they watch. The
  bounty's "You could spell" opens Spell with its bounty filter on (`nav("claim", "bounty")`).

  **The top bar** (decisions.md #77; `TopBar`, `PurseButton`, `ViewerChip` in GameApp): the page
  (the lockup on a phone), then the player's corner, their picture standing on the end of the
  balance's plate. The balance is a rounded plate (12 px corners, `rounded-l-xl`, matching the
  tabletop controls), never a round chip, its figure to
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
  the strict link read), or to EVERY profile that ever connected (`everyone`, `everyAccount`: a
  wallet sighting or a profile row; decisions.md #143), in one transaction, once per send id. It can give the faces of `GIVABLE_FACES` (`lib/inbox/gifts`): a gift-only face (`GIFT_SCENES`: Holidays 2026, New Year 2027) always, and a Shop face only while the Shop doesn't list it. `giftableFaces`, `mailingProblem`, and `mailingOf` all read that one list (`mailingOf` once read `SHOP_SCENES` alone, which would have sent a gift-only face out as a plain note to everyone). The
  face is the profile's from the send (G-A); opening it in the mailbox is ceremony in the browser
  (an "opened" mark beside the seen record). The tab lists what was sent and deletes one
  (typed-to-confirm; a gift's faces stay given unless taken back; never a reminder's note).
  `scripts/gifts-db-check.ts` proves the SQL. Never send
  a real one to test: the send reaches every active player at once. **Migrations 0024 and 0025 ran
  in production (the Sepolia build) on 2026-11-28** (both tables checked with a read-only query,
  and drizzle's own table holds 26 entries, as the journal does). Notes follow "What to tell me",
  so payday and the deal alert, OFF by default, are kept only for players who turned them on. 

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
  transform). The rig's state for a woken letter is `glad`. Landing a wake plays `word/wake.mp3`
  once via `useWakeCues` (`wordCues.ts`, mounted in `GameApp`'s `SoundSync`).
- **The Tabletop Delight & Motion System** (decisions.md #98; `tests/delight-motion.test.tsx` holds all
  eight). Zero extra motion libraries: every interaction uses pure CSS springs + lightweight React
  hooks, supports both Daylight & Night Table themes, respects `prefers-reduced-motion: reduce`, and
  never scales a letter tile. Reuse these primitives on every future screen, button, counter, sheet,
  toast, or showcase instead of building ad-hoc replacements:
  1. **Traveling nav highlights** (`GameApp.tsx`, `globals.css`): mobile `BottomNav` glides `.nav-dock-thumb`
     across its 5 columns with a `-2px` active icon settle (`.nav-dock-ic`); desktop `SideRail` glides
     `.rail-thumb` inside `.tray-scroll` measured via `useLayoutEffect` + `ResizeObserver`. New rail
     items inside `.tray-scroll` keep `data-rail-active={active ? "true" : undefined}` so the pill follows.
  2. **Rolling odometer digits** (`TweenNumber` in `primitives.tsx`, `.odo-slot` / `.odo-in-up` /
     `.odo-in-down`): use `TweenNumber` for every live balance, pot, or payout counter. It renders pure
     text at rest (copy-paste & screen-reader clean) and rolls only digits that changed when `value` moves.
  3. **Morphing copy-to-check** (`CopyMorph.tsx`: `CopyMorphIcon`, `useCopied`): use on every copy button
     (`CopyLink`, contract/address copy buttons) so the copy icon springs smoothly into a teal checkmark
     instead of swapping abruptly.
  4. **Swipe-down-to-dismiss mobile sheets** (`Sheet` in `primitives.tsx`, `.sheet-grab-bar`,
     `.sheet-panel-spring`): every `Sheet` gets the grab handle and pointer-drag dismiss on phone widths
     automatically; never build custom modal shells that bypass `Sheet`.
  5. **Stacked index-card toasts** (`Toaster` in `primitives.tsx`, `.toast-stack`): multiple toasts fan
     into a tight index-card stack (`w-fit`), expand on hover or focus, and dismiss on horizontal swipe.
  6. **Tactile hold-to-confirm** (`HoldButton` in `controls.tsx`, `.hold-btn` / `.hold-fill-overlay`):
     use for every irreversible/destructive confirmation (e.g. `WordSheet` Dissolve). Pointer users hold
     800ms while a clipped candy-on-cream fill sweeps left-to-right; quick taps, keyboard Enter/Space, and
     assistive tech use a clean 2-step arm → confirm flow with repeat-key and late-click guards.
  7. **Tabletop tooltips & `⌘K` Quick Jump** (`Tooltip.tsx` + `QuickJump.tsx`): wrap every icon-only
     desktop toolbar button in `<Tooltip label="…" side="…">` (with `aria-hidden="true"`, no native `title`
     double-tooltip). Register any new top-level room or desktop shortcut in `QuickJump.tsx` (opened via
     `⌘K` / `Ctrl+K` or the `SideRail` trigger; opens owned words in `WordSheet`, unowned in `LookupSheet`).
  8. **Screen settle & fanned collectible cards** (`.view-in` in `GameApp.tsx`/`globals.css`, `FannedDeck`
     in `components/landing/FannedDeck.tsx`): keep every game screen wrapped in one root container so
     `.view-in > * > *` cascades on room switches (`animation-fill-mode: backwards`, never `both`); on
     showcases, fan outer card wrappers with translate/rotate only (`.fan-card`), never scaling letter tiles.
- **Concentric card corners (`R_outer = R_inner + Padding`)** (decisions.md #99; `tests/card-corner.test.ts`
  and `tests/card-stand.test.ts` hold it): `CARD_CORNER = 26 / 1200` (`2.1667%`) is the INNER paper corner
  (`13` frame pad + `13` outer medallion arc). Every CSS card wrapper uses `.card-corner` (never Tailwind
  `rounded-*`), which automatically adds `+ var(--card-bw)` (`3px` full, `2px` thumbnail, `1px` thin) so
  both edges of the ink outline stay concentric at every size, matching `wordCard.tsx` (`innerR + bw`),
  `plate.ts` (`rx=10`/`4`, `14`/`8`), and `CardCase` (`.cc-well` / `--cc-r`; the label plate in the top corners takes the well's radius,
  `calc(3.11cqw + 2px)`, since 2026-12-02).
