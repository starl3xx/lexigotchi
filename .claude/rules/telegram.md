---
paths:
  - "src/lib/telegram.ts"
  - "src/lib/telegramAlerts.ts"
  - "src/lib/telegramCommands.ts"
  - "src/lib/telegramLink.ts"
  - "src/lib/telegramRecap.ts"
  - "src/lib/telegramReports.ts"
  - "src/lib/notify/telegram.ts"
  - "src/lib/db/testerReports.ts"
  - "src/lib/db/telegramLinks.ts"
  - "src/lib/onchain/claims.ts"
  - "src/app/api/telegram/**/*"
  - "src/app/api/cron/telegram-alerts/**/*"
  - "src/app/api/cron/telegram-recap/**/*"
  - "src/app/api/admin/telegram/**/*"
  - "src/app/api/admin/reports/**/*"
  - "src/app/api/profile/telegram/**/*"
  - "src/components/admin/tabs/TelegramBroadcast.tsx"
  - "src/components/admin/tabs/ReportsTab.tsx"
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
