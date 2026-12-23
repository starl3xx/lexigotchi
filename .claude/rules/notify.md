---
paths:
  - "src/lib/notify/**/*"
  - "src/app/api/push/**/*"
  - "src/app/api/email/**/*"
  - "src/app/api/cron/notify-daily/**/*"
  - "src/app/api/cron/reveal-ping/**/*"
  - "src/app/api/profile/reminders/**/*"
  - "src/app/api/profile/email/**/*"
  - "src/lib/db/webPush.ts"
  - "src/lib/db/reminderPrefs.ts"
  - "src/lib/db/reminderMarks.ts"
  - "src/lib/afterResponse.ts"
  - "public/sw.js"
  - "src/app/manifest.ts"
  - "src/components/game/useWebPush.ts"
  - "src/components/game/ReminderToggle.tsx"
  - "src/components/game/AddAppHost.tsx"
  - "src/components/game/WebRemindersHost.tsx"
  - "src/components/game/ReminderChoices.tsx"
  - "tests/notify*"
  - "tests/web-push*"
  - "tests/confirm-push*"
  - "tests/reminder-*"
  - "tests/profile-email*"
  - "public/brand/lockup-email.png"
---

# Notifications: Farcaster, browser push, email, and the choices per kind

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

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
  opt-in (`KIND_INFO[kind].on` is false). **The wishlist alert** (kind `wish`, ON by default: the
  owner's "Own reminder, on"; `lib/notify/wishes.ts`, decisions.md #92) is the deal alert's twin
  in the same job, run FIRST: a wished word for sale (the Market's own board, `lib/market/wordBoard`,
  never the player's own listing) or the letter that finishes a wished word nobody owns
  (`rankedDeals` with the wishlist); one a day (`wish-day`), a word once a week (`wish-seen`), and a
  letter under the deal alert's own `deal-seen` mark, so the two never tell of one letter for one
  word twice; with the choices unreadable it sends nothing (it is on by default). **It is PRIVATE:**
  never a mailbox note (`KEPT_KINDS` leaves it out: notes are public), and a dry run never logs
  the word. **One email a week** (`digest.ts`,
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
  default (off, if it would be another daily message) and its sender asks the book. **The same row
  keeps one thing that is no kind:** the Telegram row's "Tag me on leaderboards and bot posts"
  (`TELEGRAM_TAG_KEY`, only `false` stored; decisions.md #91 and #116, `.claude/rules/telegram.md`). It
  never shows under "What to tell me"; a reminder save keeps it (`mergeStored` keeps a key it
  doesn't know), and its own writer takes the row's one lock (`lockKey`). `reminder_marks`
  (same migration) is the send-once mark for any kind that has no column of its own.
- **"Today’s word is out"** (kind `reveal`, OFF by default; decisions.md #128):
  `/api/cron/reveal-ping`, every five minutes from 00:00 to 02:55 UTC, tells the accounts that
  CHOSE it (`prefs.chose("reveal", true)`, never everyone not opted out: `tellEveryone` in the sets
  cron would be wrong for an opt-in kind) through `notifyPlayers`, once a chain day (mark `all` /
  `reveal` / day, claimed before the send and kept). Words: `templates.ts` `wordRevealed`, a fixed
  title and the pot or the winner (game name, no "@"), never a held word, "test $WORD" on a test
  network. The winner is left out (they get "I won the jackpot"). Never kept in the mailbox; a
  weekly-digest player isn't emailed it (`DIGESTED_KINDS`). It opens the Jackpot page (`go=jackpot`).
  `REVEAL_PINGS=off` mutes it.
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
- **The add-the-app nudge in Farcaster** (`components/game/AddAppHost.tsx`; `WebRemindersHost` is the
  open web's): after the first mint, and once more on a later visit, when they
  have a staked word and none is left to wake (from the words on screen, never from whether an action landed)
  (starl3xx, 2026-12-23). Twice at most, ever, never twice in a visit, and never to a player who has
  added it (`tests/add-app-host.test.tsx`).
