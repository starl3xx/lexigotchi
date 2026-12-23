---
paths:
  - "src/lib/db/**/*"
  - "drizzle/**/*"
  - "src/app/api/campaign/**/*"
  - "src/app/api/cron/reconcile-campaign/**/*"
  - "src/app/api/health/**/*"
  - "src/app/api/world/**/*"
  - "src/app/api/players/**/*"
  - "src/lib/auth/**/*"
  - "src/lib/neynar.ts"
  - "src/lib/redis.ts"
  - "src/lib/ratelimit.ts"
  - "src/lib/onchain/stickyDraw.ts"
  - "src/lib/sightings.ts"
  - "src/lib/world.ts"
  - "src/lib/worldSnapshot.ts"
  - "src/components/game/useWorld.ts"
  - "src/components/game/useWalletSighting.ts"
  - "src/components/game/campaignClient.ts"
  - "tests/sticky-draw*"
  - "tests/world*"
  - "tests/wallet-sighting*"
  - "tests/migrations*"
  - "tests/quick-auth*"
  - "src/components/game/PlayerChip.tsx"
  - "src/components/game/screens/PreLaunchScreen.tsx"
  - "src/lib/onchain/signer.ts"
  - "vercel.json"
  - "src/app/api/cron/cleanup/**/*"
  - "tests/cleanup*"
---

# The database, the campaign routes, rate limits, sticky draws, sightings, and the shared world

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- `src/lib/db/` → Drizzle + Neon Postgres — the **server-side** campaign / add-tracking backend
  (replaces the client's optimistic localStorage flags). `schema.ts` (users by FID, campaign cast
  proofs, the idempotent pack-grant ledger), `client.ts` (lazy pooled `getDb()`), `queries.ts`
  (write-once add/onboard, cast proof, status). Migrations in `drizzle/`; liveness `/api/health/db`.
  **`app_values`** (migration 0026, `lib/db/appValues.ts`): small values kept by name, as JSON
  that the name's owner checks on read: the console's settings and what a sender remembers
  between runs (the $WORD move post's, `.claude/rules/telegram.md`, `admin.dictionary.plan` for
  private launch holds and live collab pitch slots, and `admin.finances.ledger` for operator upkeep
  and P&L, `.claude/rules/admin.md`). `swapValue` writes
  only if the row's `rev` is the one read, so it can serve as a send-once claim or optimistic lock.
  A missing table and a failed read are told apart, and neither is "no value". Add a new setting
  here rather than a new table.
- **The game can be closed** (decisions.md #138): `NEXT_PUBLIC_PRELAUNCH=1` shows
  `PreLaunchScreen` ("Coming soon") at `/play` (`PreLaunchWeb`, which asks for no Farcaster, for
  everyone on the web; the add-and-share checklist only inside Farcaster), turns every play link on the web pages into "Coming
  soon", puts the opening hour's countdown on `/` and `/play` (`lib/opening.ts`, `OpeningCountdown`,
  decisions.md #141), hides the landing page's X corner, and stops everything the game sends by itself. Pages read
  `PRELAUNCH` (built in); senders ask `isPrelaunch()`, inside the four senders (`sendNotification`,
  `sendWebPush`, `sendEmails`, `telegramRemindersOn`) and `mayPostUnasked`, so a new cron is quiet
  too. A NEW sender must ask it. The keeper's chain jobs, the confirmation code, and `/admin` go on.
- `src/app/api/campaign/` (`record-add` / `verify-cast` / `status` / `onboarded`) → the campaign API.
  Every route derives the FID from a **verified Quick Auth JWT** (`src/lib/auth/quickAuth.ts`,
  domain-pinned — never trusts a client-supplied fid). `verify-cast` confirms the share via Neynar
  (`src/lib/neynar.ts`, raw REST + `NEYNAR_API_KEY`). The client calls these through
  `src/components/game/campaignClient.ts` (`sdk.quickAuth.fetch`), wired into `useAddMiniApp` (add),
  `PreLaunchScreen` (status + share), and onboarding. The verified-share path needs `NEXT_PUBLIC_URL`'s
  host to match the manifest domain (the Quick Auth `aud`).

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

- `src/lib/world.ts` + `/api/world` → **the shared world** for the Leaderboard and the Dictionary's
  owners: every claimed word's beneficial owner (the keeper's scan), each wallet's loose letters
  rebuilt from the Letters transfer events (the game's own contracts excluded), jackpot wins
  (`JackpotWon`), the jackpot's newest 30 days (`draws`: `scanDraws`, each day's word paired with
  its result by `lib/jackpotDraws`, and every winner's face added; an extra, so a failed read
  leaves it out, never the world), this week's bounty field (`bounty`, lib/bountyField; absent when
  the theme can't be read), and Farcaster names and pictures by address (`profilesByAddress`). Cached for a
  minute in memory and at the edge; it reads every event since deploy, so it moves to the indexer
  later (decisions.md #10). Client: `useWorld()` / `useMyWallets()` / `PlayerChip`.

- **Wallet sightings** (`lib/sightings.ts`, `lib/db/sightings.ts`, table `wallet_sightings`, migration
  0012): the game posts `/api/players/seen` once per wallet per UTC day (`useWalletSighting`, mounted
  in GameApp) so Players can count wallets that connect and do nothing onchain. Unsigned by design, so
  the count is labelled unverified; rate-limited by IP; a FID only from a verified Quick Auth token.
  Dark (503, no client retry storm: the day is marked only on success) until 0012 is applied.

- `npm run db:generate` (schema → `drizzle/` migration) → `npm run db:migrate` (apply to Neon). Needs `DATABASE_URL*` in `.env.local`.
  Pull main first: a stale checkout stops at its own last migration. Jake runs production migrations.
  **A new migration must be dated after the last one** (its `when` in `drizzle/meta/_journal.json`):
  `migrate` skips an older-dated one and still says "applied successfully". Main's dates run ahead of
  the clock, so when `generate` stamps an earlier time, set `when` by hand just past the last entry.
  `tests/migrations.test.ts` fails on it. After a merge that renumbers one, check the table exists.

- **The daily cleanup** (`lib/db/cleanup.ts`, `/api/cron/cleanup` at 03:40 UTC; the owner,
  2026-12-01, "cleanup first", so the privacy policy names only periods the code enforces): deletes
  a row of the single-use code tables (`email_codes`, `x_link_states`, `wallet_link_codes`,
  `telegram_link_codes`) a day after it expires, so a code and the email it went to last at most two
  days (`CODE_ROW_MAX_HOURS`, which /privacy imports). **A new table with an `expires_at` goes in
  `CODE_TABLES` or in `KEPT_WITH_EXPIRY` with its reason** (`free_claims` is kept: it IS the
  free-letter ledger); `tests/cleanup.test.ts` fails otherwise. Never delete a wallet's email codes
  sooner (on removing the email, say): `codesSentSince` caps sends per wallet per hour, and an
  emptied table would reset the cap. **A change to what is stored, for how long, or who receives
  it changes `/privacy` in the same PR.**
