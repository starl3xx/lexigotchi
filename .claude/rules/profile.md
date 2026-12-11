---
paths:
  - "src/lib/profile/**/*"
  - "src/components/game/profile/**/*"
  - "src/components/game/sheets/ProfileSheet.tsx"
  - "src/app/api/profile/**/*"
  - "src/app/api/x/**/*"
  - "src/app/api/care/**/*"
  - "src/app/api/mint/**/*"
  - "src/lib/db/profiles.ts"
  - "src/lib/db/walletLinks.ts"
  - "src/lib/db/gameWallet.ts"
  - "src/lib/db/freeClaims.ts"
  - "src/lib/freeLetters.ts"
  - "src/lib/onchain/freeLedger.ts"
  - "src/lib/onchain/freeIdentity.ts"
  - "src/lib/onchain/verifications.ts"
  - "src/lib/onchain/move.ts"
  - "src/lib/onchain/dailyIdentity.ts"
  - "src/components/game/useProfile.ts"
  - "src/components/game/usePlayerWallets.ts"
  - "src/components/game/useWalletHoldings.ts"
  - "src/components/game/GameWalletNotice.tsx"
  - "src/components/game/useHiddenWalletNotices.ts"
  - "src/components/game/DailyUnlock.tsx"
  - "src/components/game/useFarcasterVouch.ts"
  - "src/components/game/WalletMismatch.tsx"
  - "contracts/src/Staking.sol"
  - "docs/linked-wallets-onchain.md"
  - "tests/profile-*"
  - "tests/linked-wallets*"
  - "tests/farcaster-wallets*"
  - "tests/farcaster-vouch*"
  - "tests/free-*"
  - "tests/game-wallet-*"
  - "tests/move*"
  - "tests/daily-keys*"
  - "tests/verifications*"
---

# The profile, linked accounts and wallets, caretakers, and free letters

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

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
  isn't today; otherwise it pays, no revert. Plain `feed`/`feedMany` always pay. App:
  `POST /api/care/free-snack {wallet, staker}` signs it (no sign-in needed: the voucher is the
  caller's only), refusing `used_today` when the profile OR any of its wallets as a key used today (a
  wallet that joined after spending its own), and `try_again` on a DB error (`accountWalletsStrict`
  throws; `accountWallets` would read the staker as its own profile). **Only for a profile with a
  linked account** (decisions.md #119): then `resolveFreeIdentity` for the STAKER's profile (its
  refusals pass through), and a hold of (identity key, day) → profile in Upstash for two days
  (`lib/onchain/snackIdentity.ts`; SET NX, refused when another profile holds it, `try_again` when
  Redis is unset or fails), because the contract caps per profile and one Farcaster account can
  vouch for many. The feed flows ask with `openPostJson` (the identity needs its token and session),
  feed paid on null, and say once a session why (`snackRefusalLine`); approvals are always sized as
  if nothing were free.
  `accountClaimedToday` also holds Unlink and the Farcaster prune on a snack day.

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

- **"Is this Farcaster account this profile's?" has one answer** (`lib/profile/farcasterVouch.ts`,
  `useFarcasterVouch`): it counts once it has verified (custody or verified address) a wallet IN
  THE PROFILE (`fidOwnsAnyWallet`). A web sign-in alone proves the account, not that it is this
  profile's. The profile's Farcaster row, the checklist's first step, and Today's `WalletMismatch`
  all read it: on 2026-12-11 a tester saw the row say "Linked", the checklist not count it, and
  Today warn, all at once, because the three asked three questions. On "no", each names both
  fixes (verify this wallet in Farcaster, "Settings, then Verified addresses", as the docs say; or
  link the Farcaster wallet under Wallets, only where profiles are on) and opens Wallets;
  "unknown" says nothing. **The beta checklist also counts a sign-in that comes with a profile
  session** from one of the profile's wallets, as the free letters do (`evaluateBetaProfile`'s
  `sessionWallet`; decisions.md #133, knowing one Farcaster account can then verify several
  profiles). The status reads send the session (`useBetaCampaign`), the first step offers one free
  wallet sign-in when that is all it lacks (`betaSignHint`), and the copy about the checklist
  reads `checklistCounts`, never `answer`: the Farcaster app still shows only the account's own
  wallets, so Today's "won't show in the Farcaster app" stays true. Once counted, step 1 is kept
  (the progress row only ever fills in), and the FID's other steps (its cast, its Farcaster
  reminders) count for that profile too.
