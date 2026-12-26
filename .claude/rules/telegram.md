---
paths:
  - "src/lib/telegram.ts"
  - "src/lib/telegramAlerts.ts"
  - "src/lib/telegramCommands.ts"
  - "src/lib/telegramInline.ts"
  - "src/lib/telegramLeaderboard.ts"
  - "src/lib/boardInfo.ts"
  - "src/lib/telegramLink.ts"
  - "src/lib/telegramRecap.ts"
  - "src/lib/telegramReports.ts"
  - "src/lib/telegramWord.ts"
  - "src/lib/telegramWordSettings.ts"
  - "src/lib/telegramSales.ts"
  - "src/lib/telegramSaleSettings.ts"
  - "src/lib/telegramPacks.ts"
  - "src/lib/telegramSigns.ts"
  - "config/telegram-emoji.json"
  - "scripts/telegram-stickers.tsx"
  - "tests/telegram-packs.test.ts"
  - "tests/telegram-signs.test.ts"
  - "src/lib/onchain/blockAt.ts"
  - "src/lib/db/appValues.ts"
  - "src/lib/notify/telegram.ts"
  - "src/lib/db/testerReports.ts"
  - "src/lib/db/telegramLinks.ts"
  - "src/lib/onchain/claims.ts"
  - "src/app/api/telegram/**/*"
  - "src/app/api/cron/telegram-alerts/**/*"
  - "src/app/api/cron/telegram-recap/**/*"
  - "src/app/api/cron/telegram-word/**/*"
  - "src/app/api/cron/telegram-sales/**/*"
  - "src/app/api/admin/telegram/**/*"
  - "src/app/api/admin/reports/**/*"
  - "src/app/api/profile/telegram/**/*"
  - "src/components/admin/tabs/TelegramBroadcast.tsx"
  - "src/components/admin/tabs/ReportsTab.tsx"
  - "src/components/admin/tabs/TelegramWordAlerts.tsx"
  - "src/components/admin/tabs/TelegramSaleAlerts.tsx"
  - "src/components/game/TelegramRow.tsx"
  - "src/lib/admin/reportRows.ts"
  - "config/telegram-commands.json"
  - ".github/**/*"
  - "tests/telegram-*"
  - "tests/beta-workflows*"
  - "tests/tester-note*"
---

# The Telegram bot: welcome, commands, reports, links, reminders, broadcasts, and news posts

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

  **New members get a welcome**: Telegram calls `/api/telegram/webhook` (`src/lib/telegram.ts`), which
  greets anyone who joins by their @username (else their first name, as a mention of their account,
  so both notify) with the HEYOO card
  (`/s/HEYOO/card`, uploaded by the route) and a caption pointing at the pinned message. Vercel needs `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and
  `TELEGRAM_WEBHOOK_SECRET` (dark without them; the secret header is checked in constant time); the
  "Telegram webhook" workflow registers the URL and secret with Telegram. Rerun it after the token or
  secret changes. A basic group upgraded to a supergroup gets a new id; the route logs it.
  **The bot answers commands** (`src/lib/telegramCommands.ts`; `commandOf` in `lib/telegram.ts`):
  `/help`, `/status`, `/jackpot`, `/bounty`, `/word CRANE`, and `/leaderboard` (below), in the home group, any external group or supergroup where the bot has been added, or a private chat
  with the bot, as a reply to the message that asked (after the webhook's 200: Telegram resends a
  slow update). Privileged home-group features (member-join HEYOO welcomes, `/leaderboard` Telegram
  @-tagging via `inGroup: true`, and `/bug` report filing) remain strictly scoped to
  `TELEGRAM_CHAT_ID`; external groups receive public game facts only, omit `/bug` from `/help`, stay
  silent on `/bug`/`/unlink`/`/start`, and add a per-chat rate-limit bucket. **Inline Mode**
  (`src/lib/telegramInline.ts`, `answerInlineQuery` in `lib/telegram.ts`) lets anyone in any
  Telegram chat type `@lexigotchi_bot <WORD>` to drop a live engraved word card (`InlineQueryResultArticle`
  with Telegram `link_preview_options` pointing at `/s/[WORD]` with `prefer_large_media` and
  `show_above_text` so Telegram renders the PNG card cleanly above the text without JPEG-only photo
  rejection, plus live availability and `/play?word=` / `/s/` buttons; prefix suggestions for 1–4
  letters; strictly `heldLine` with zero card/rarity/status for held-back words; dedicated
  `allow("telegram-inline", …)` 60/min bucket so typing never spends the slash-command limit).
  `.github/workflows/telegram-webhook.yml` subscribes to `["message","inline_query"]`. The list is `config/telegram-commands.json`, which `/help` reads and the "Telegram
  webhook" workflow sends as the "/" menu: rerun it after adding a command. **The bot is a group
  administrator, so Telegram sends it every message there.** Only a join and a command are acted
  on; never read, store, or log a message's words anywhere else. Answers are public game facts only
  (`/status` is not the System tab), sent with no parse mode, a fact that couldn't be read is left
  out (never zero or "nobody"), and a player's name is never written with an "@" (in Telegram that
  mentions someone else). 10 commands a minute per person (`allow("telegram", …)`).
  **`/bounty` ends on who is in** and what one more Common word would get (starl3xx, 2026-12-23):
  `lib/bountyField`, the bounty card's own lines, from the kept world (`worldSoon`).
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
  profile) stops it. Never public, with ONE exception: a tag in the beta group, on a `/leaderboard`
  or a post of the bot's that names them (decisions.md #91 and #116, below), which the player can
  turn off. **Telegram is a fourth reminder channel**
  (`lib/notify/telegram.ts`): like email it goes to a linked player whatever else reached them,
  under a send-once mark of its own (`telegram:<kind>` in `reminder_marks`, claimed BEFORE the send,
  given back only on Telegram's clear refusal). **Each message opens with its kind's emoji and its title in
  bold** (starl3xx, 2026-11-30: "emoji for what kind of notification they are (like 🏷 for sales) and
  formatting like bold for headlines"; `TELEGRAM_EMOJI`, a Record over the kinds, so a new kind needs
  one; `telegramMessage`; the bold is an entity, never a parse mode). Wired into `notifyPlayers` (sold, payday, bounty,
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
  or a poll. Every send is typed-to-confirm, goes out as typed (no parse mode, no link preview; `marked` turns a message's
  `**bold**` and `` `code` `` into entities, for the operator's words only),
  and is tried once (after a timeout it may be in the group). `pollError` in `lib/telegram.ts` is
  the app's twin of the workflows' `pollProblem` (plain JavaScript, so they can't share code):
  `tests/telegram-broadcast.test.ts` holds the two to the same answers.
  **The bot posts game news by itself**, from two Vercel crons (vercel.json):
  the **daily recap** (`lib/telegramRecap.ts`, `/api/cron/telegram-recap`, 00:20 UTC and again at
  02:20 for a late draw): how the day's jackpot draw went, the pot now, the words made the day
  before, and a new bounty theme on a week's first day; and the **Mythic-word alert** (starl3xx,
  2026-11-26; `lib/telegramAlerts.ts`, `/api/cron/telegram-alerts`, every five minutes): a post
  with the word's card when someone makes a Mythic word (`ALERT_TIERS`), only while the claim is
  under half an hour old, so nothing is announced late. **Every count the bot gives is of the
  words on offer** (decisions.md #111; the owner, 2026-12-02: the alert "still shows 50 words"):
  "one of the game's 44 Mythic words" (`tierCountsIn` over `raritySoon` `offeredSoon`), and no
  number when they can't be read, never the dictionary's. The alert adds how many of its tier are
  left to claim ("37 are left to claim.", "That was the last one left to claim."): the words on
  offer nobody holds, Words `exists` read once a run (`readOfferFacts`, `claimedAmong`), each post
  counting the later claims of its run whose word is still held as left at its moment (`leftAt`: a
  later word dissolved again is already left, so never twice); no sentence when the chain can't say. `/word` gives a held word nobody holds
  the game's ONE line (`heldLine`: no rarity, set, or date), and while the words on offer can't
  be read it shows nobody's word (`OFFER_UNREAD`). Both post to real people unasked, so both:
  run on the production deployment only (`mayPostUnasked` in `lib/telegram.ts`: a Vercel preview
  build has NODE_ENV "production" too, so VERCEL_ENV must agree), CLAIM a send-once mark in
  `reminder_marks` before sending (the chain day; the claim's own event) and post nothing when no
  mark can be kept, give the mark back only on Telegram's clear refusal, and are muted by
  `TELEGRAM_RECAP=off` / `TELEGRAM_ALERTS=off` (a setting needs a deploy to take effect). The alert
  claims its mark LAST, after the name and the card are fetched (`hasMark` skips what was told), so
  a run that dies mid-fetch loses nothing. **It waits up to `ALERT_CARD_WAIT_MS` (45 s) for the card:**
  the saved picture is 1920 px since #536 and a claimed word's takes about 12.5 s to draw, so the old
  15 s sent WHIZZ, WOJAK, and ZIPPY without cards (2026-12-02). A missing card is logged with its
  reason, and no alert starts past `ALERT_RUN_BUDGET_MS`, so `maxDuration` (300) holds the last one. The
  recap waits for the day's draw (no draw, no recap). `lib/onchain/claims.ts` reads the words made
  in a stretch of time (a log has a block number, not a time: it measures the chain's pace, checks
  its start block, and times each claim's block exactly). A heading is bold by an entity
  (`SendOptions.bold`), never a parse mode, over a line of hyphens measured as the update posts' are.
  **A picture's caption goes in a form, and a form sends each line break as "\r\n"**: Telegram counts
  entities on the words as they arrive, so `sendPhoto` sends the caption that way and moves its
  entities onto it (`entitiesAsSent`); callers count on the caption as written, as for
  `sendMessage`. Before, every entity after a line break landed one character early per break
  (KUDZU's link on "e KUD", 2026-12-03). Tests read a form as it is sent (`new Response(form)`),
  never its fields (`tests/telegram-captions.test.ts`).
  **The bot posts when $WORD moves** (starl3xx, 2026-11-26: "$WORD price alerts (+10%, -10%, huge
  buy, etc)"; 2026-11-29: choice A, "movement alerts first, big buys second", and every setting in
  the console; decisions.md #85; `lib/telegramWord.ts` says the rule, `/api/cron/telegram-word` every
  five minutes). The bot remembers where $WORD stood at its last post (the "watch", in
  `app_values`), and posts when $WORD has moved `movePct` from there, the reading `holdMinutes`
  ago was past the line on the same side too, and fewer than `perDay` posts went out in 24 hours;
  each post moves the watch. **Never "the change in the last 24 hours":** a spike that is posted and
  falls back would show a day later as a fall of the same size. The post gives the move as a
  percent over the true span and what it did to a pack's cost in the game in (test) $WORD, and
  NEVER a dollar figure or the word "price" (docs/messaging.md; the copy test has no pattern for
  "price", so the post's own test checks it). $WORD's value is the price keeper's own onchain read
  (`readOnchainWordPrice`: the pool times Chainlink), and the earlier reading is taken at the block
  made then (`lib/onchain/blockAt`: Base mainnet makes a block about every 0.2 s, so a time is never
  turned into blocks by a typed pace), with THAT block's time as the feed's clock, or every past
  reading reads as a stopped feed. Its guards are the recap's (production only, a send-once claim
  before the send, given back only on Telegram's clear refusal), and the claim is the watch itself:
  `swapValue` writes it only if its `rev` is the one read, so of two runs one posts. **Nothing
  posts without readable settings** (no table, or a failed read): the operator may have turned it
  off, so migration 0026 is what starts it, and there is no env switch: the console's is the mute,
  from the next run. **The settings** (`lib/telegramWordSettings.ts`, pure, so the card imports
  its bounds; `/api/admin/telegram/word`, gated like Players; `tabs/TelegramWordAlerts.tsx` in the
  Broadcast tab): on or off, the move (3% to 50%: a floor, because about $800 of buying moves the
  pool 10%), the hold (0 to 60 minutes), and posts a day (1 to 12), saved whole. The card shows
  the watch and how far $WORD has moved since, and every run logs what it measured, because a 10%
  move came about once in nine days (2026-10 to 2026-11): a quiet group must be told apart from a
  broken read in the log (`npx vercel logs`; the lines start `[cron/telegram-word]`).
  **And when someone makes a big buy** (decisions.md #85, part 2; the same route, the same
  settings card): each buy of the pool since the last read whose ETH is worth at least
  `bigBuyUsd` at Chainlink's ETH/USD now, at most `buysPerDay` a day: "Someone just bought
  115.01M $WORD for 0.018 ETH." It names NOBODY (a buyer is an address, and a purchase is theirs),
  and gives no dollar figure. The swaps are the v4 PoolManager's `Swap` logs filtered by the
  pool's id (`readPoolSwaps`, through `getLogsAdaptive` with `args`, which halves a stretch the
  RPC refuses), whose amounts
  are the SWAPPER's side: a buy is amount0 > 0 with amount1 < 0 (checked against real
  transactions' $WORD transfers). A transaction's swaps are ADDED UP first (`buysOf`): a purchase
  carries a hook's small fee swap too. The cursor (`telegram.word.buys` in `app_values`: the last
  block read and the day's posts) never reaches back past half an hour (`BUY_WINDOW_S`), so
  nothing is posted late; each buy's send-once mark is its transaction (`reminder_marks`, kind
  "word-buy"), and a send Telegram clearly refuses, or a mark that can't be kept, leaves the
  cursor before that buy, so the next run tries it again.
  **And when something sells on the Market** (decisions.md #137; starl3xx, 2026-12-17, "a cap on
  letter sales... so it's not spammy"; `lib/telegramSales.ts`, `/api/cron/telegram-sales` every
  five minutes): one post per purchase TRANSACTION (`saleTxs`), its words on one line and its
  letters on the next, "Someone just bought CRANE, a Common word, for 10.00M test $WORD." It names
  NOBODY and gives no dollar figure, as the big-buy post. Each kind has a floor in US dollars on
  the transaction's TOTAL for that kind at `readOnchainWordPrice` now (`saleCall`): words 0 (every
  sale), letters $5, at most 12 posts a day, all in the console (`lib/telegramSaleSettings.ts`,
  `/api/admin/telegram/sales`, `tabs/TelegramSaleAlerts.tsx`; `telegram.sales.settings`, the day's
  posts in `telegram.sales.posts`). A floor that can't be measured HOLDS the whole transaction
  unmarked (its mark is one per transaction, so a part posted alone could never follow); a floor of
  0 needs no value. It reads `market_sales` (`salesSince`, by `sold_at`, the last half hour,
  `SALE_WINDOW_S`), never the chain: the buyer's browser records a sale seconds after it, and the
  recorder must tell the seller as it records (lib/notify/sold.ts). So a sale only the keeper's
  daily pass records is never posted. A sale between two wallets of one account is skipped, by the
  links read strictly (`loadLinkMapStrict`: unread, nothing posts). At most `SALES_PER_RUN` (12) a
  run, enough that the 4 runs a sale is sure of (of a window's 6) post `perDay`'s max (48). The
  rarity is `tierWith` with the collab sets, left out when they can't be read. Guards as the
  big-buy post: production only, nothing without readable settings, a `reminder_marks` claim per
  transaction (kind "market-sale") before the send, given back only on Telegram's clear refusal,
  and no post when the day's count can't be read.
  **`/leaderboard` gives the game's own boards, top 10, and tags linked players in the group**
  (starl3xx, 2026-11-30: "a /leaderboard command into the bot that tags the people in TG (if it's
  connected) and uses their player usernames if not"; decisions.md #91; `lib/telegramLeaderboard.ts`).
  `/leaderboard`, `/leaderboard letters`, `/leaderboard all time wins`, `/leaderboard month words`:
  words in any order, words and all time when it says nothing (the screen's own start), and an
  unknown word gets the list of boards, never what was typed. The boards and their words are the
  game's: the shared world's (`worldSoon`, so a kept world up to a quarter of an hour old answers
  at once) and `lib/boardInfo.ts`, which the Leaderboard screen reads too. A player is named by
  their game name, never with an "@". **A tag shows which Telegram account plays which profile,
  so it is given only where ALL of these hold:** the answer goes to THE beta group (never a
  private chat, where anyone on Telegram can ask); the player's account linked Telegram; it left
  "Tag me on leaderboards and bot posts" on (the profile's Telegram row; kept in `reminder_prefs.kinds` under
  `TELEGRAM_TAG_KEY`, which is no reminder kind: `parseChoices` skips it, `mergeStored` keeps it,
  and `saveTelegramTag` takes `savePrefs`'s lock); Telegram says they are in the group now
  (`groupMember`, which also gives their name there today); and they weren't pinged by a
  leaderboard in the last 10 minutes (`tg:board-tag:<id>` in Redis, set before the send; no Redis
  is no ping). Inside those 10 minutes they show by their Telegram name with no "@" (`plainName`),
  which notifies nobody. A tag is "@username" (Telegram's own mention) or, with no username, the
  first name as a `text_mention`. Every read that fails is never a tag: no links, unread links or
  choices (`telegramTagsOff` null), or no answer from Telegram leave the game name. If Telegram
  refuses a tag ("Bad Request"), the webhook sends the same words untagged. The player docs
  (`docs-site/profile.mdx`, "Telegram reminders") say all of this; they promised "never shown to
  anyone" before, so a change to who is tagged changes that page in the same PR, and the privacy
  page's list of what others see (`legal.md`).
  **The bot's posts tag the same way** (decisions.md #116; the owner, 2026-12-02: "can this be 'Tag
  me on leaderboards and bot posts' so it includes Mythic words finds and anything else we might
  decide to add later?"). `lib/telegramTags` `tagStates` is the ONE rule (linked, the switch left
  on, in the group now; a failed read tags nobody), which `/leaderboard` and the Mythic-word post
  both call; the leaderboard adds its 10 minutes of quiet, and a post, which comes once per claim,
  has none. A new post that names a player tags them through `tagStates` too, and its
  words go in the switch's line, the docs, and the privacy page. The Mythic post tags its maker
  (`readMakerTag`), and a post Telegram refuses with the tag goes once more with the game name.
  **Its word links to the card** (the owner, the same day: "like ZIPPY links to
  https://lexigotchi.fun/s/zippy?scene=space or whatever I have it set as"): a `text_link`
  (`SendOptions.links`) to the link the game's Share gives, on the face the maker picked when the
  post goes out, and the picture shows the same face (`readFace`: no pick is Stock (light), the
  owner's "yeah show stock light", where the picture had drawn the Stage; unread names none). A
  face picked after the post is not followed: the link names the face, as a shared link
  does. `tagStates` reads each wallet as its profile's account first (`accountsOf`): the link and
  the switch are kept by the account, and a claim names whichever wallet made the word. Each alert logs one line: tagged or why not, and the face (never a name or an id).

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

- **The game's Telegram packs** (starl3xx, 2026-12-02: "We should have emoji of all of the letter
  tiles plain plus the logo in both versions and stickers of a handful of moving words like HEYOO
  GRAIL"; `lib/telegramPacks.ts` is the plan, `scripts/telegram-stickers.tsx` draws and uploads,
  `npm run telegram:stickers`, `tests/telegram-packs.test.ts`). An EMOJI pack (logo A, the round
  seal B, then every letter tile with no rarity or gilding, a to z and A to Z, then the game's 38
  icons, `ICONS`, drawn for 32 px on a thin paper edge: still, 100 × 100)
  and a STICKER pack (moving words as VP9 WebM, then the two logos still). Files go to
  `out/telegram-stickers/` (gitignored). A letter is the rig (`components/brand/flatLetter`) with
  Söhne Fett in the page, recorded a frame at a time: every loop is paused and set, and run at the
  speed that ends the clip where it began (`loopRate`; the raised letter's rays repeat every
  twelfth of a turn, `RAY_SYMMETRY`). A moving word stands on ONE still die-cut of the card's paper
  with an ink line, cut round everywhere its letters reach (the confetti and rays fly past it),
  because the rig's arms, legs, and shoes are ink and vanish on a dark chat. Every video is read
  back after it is made (under 3 s, at most 256,000 bytes, no sound, the clear ground decoded with libvpx,
  its last frame against its first) and the run stops on a fault. **A sticker word is never a
  dictionary word the owner didn't name** (`OWNER_WORDS`): held words are private (decisions.md
  #97). **Uploading is the owner's word**, every time (`--upload --owner <his Telegram user id>`):
  the packs are his account's, his id is never written in the repository, and the token is in every
  request's address, so no address or whole error is printed. It never moves or removes a sticker in
  a pack, and leaves a pack alone if someone rearranged it: a rerun only adds what is missing from a
  pack's end (a run that stopped part way is finished by running it again), and `uploaded.json` is
  written as each pack is done. A changed drawing is swapped with `--replace icon-pot,…` (`fileOf`'s
  names): `replaceStickerInSet` keeps its place, and its new id is recorded with the rest. The token is a Vercel Secret: `vercel env pull`
  writes "[SENSITIVE]" in its place, and a Claude session is not allowed to read it anyway. So the
  owner runs the upload himself, with the token copied from @BotFather and read from the clipboard
  (`"$(pbpaste)"`), never typed (the script's comment has the line). **Both packs were made on 2026-12-02** on his word ("you're
  good to upload"; the tile with its eyes, and the paper edge): their links are in
  `docs/brand/README.md`. **A new emoji goes at the pack's END** (`EMOJI`'s order is the pack's):
  the upload adds only past the pack's last, matches each id to its item by place, and records the
  ids in `config/telegram-emoji.json` (committed) only after Telegram's first emoji for every place
  matches the plan's (each icon opens with one no other item has).

- **The bot's messages wear the game's icons** (decisions.md #109; `lib/telegramSigns`, starl3xx,
  2026-12-02: "Heck yeah bot messages with them! Maybe custom emoji/icons from our in-game set?").
  A heading the bot writes itself opens with its kind's emoji, and with `SendOptions.sign` the bot
  lays the game's icon over it as a custom emoji (`SIGN_ICONS`: ⏰ the alarm clock, ✉️ the envelope,
  🎉 and 📅 the pot, 🏷️ the tag, 🎯 the rosette, 💰 and 🐋 the coin, 🛒 the stall, 📚 the book,
  💎 the Mythic mark, 🏆 the podium, 💛 the wishlist's heart; `PLAIN` keeps 📈 📉 with their reason). The plain emoji
  stays under it: Telegram shows it where an icon can't be (a notification), so no words change.
  `sign` is on for the reminders, the recap, the Mythic alert, the $WORD posts, and the commands'
  answers, and NEVER on what someone typed: the Broadcast goes out as typed, the welcome is left
  alone, `/word` repeats only plain letters, and only the emoji a text OPENS with is covered.
  Allowed because the bot's owner has Premium (Bot API 9.4); proven in his chat 2026-12-02 (kept
  over its own emoji, over ✉️, and in a caption). A send Telegram refuses ("Bad Request") with the
  icon goes once more without it; never after a timeout or a server error. An icon with no id in
  `config/telegram-emoji.json` leaves the plain emoji, and `tests/telegram-signs.test.ts` fails on
  it, on a heading emoji that is neither an icon nor plain for a reason, and on ids out of the
  pack's order. The tester notes (`.github/scripts/tester-note.mjs`) stay plain.
