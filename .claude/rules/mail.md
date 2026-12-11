---
paths:
  - "src/components/game/mail/**/*"
  - "src/components/game/sheets/MailSheet.tsx"
  - "src/components/game/PendingReveal.tsx"
  - "src/components/game/rollCues.ts"
  - "src/components/game/ascendCues.ts"
  - "src/components/game/wordCues.ts"
  - "src/components/game/useSound.ts"
  - "src/components/game/SoundToggle.tsx"
  - "src/lib/cardArt/mail.ts"
  - "src/lib/mailbox.ts"
  - "src/lib/dailyNote.ts"
  - "src/lib/sound.ts"
  - "src/lib/onchain/dailySend.ts"
  - "src/lib/onchain/packReveal.ts"
  - "public/sfx/**/*"
  - "next.config.mjs"
  - "tests/mail-*"
  - "tests/mailbox*"
  - "tests/sound*"
  - "tests/game-cues*"
  - "tests/daily-*"
  - "scripts/pack-relay-fork-check.ts"
---

# Packs by mail: the envelope, the daily letter, sound, and unopened mail

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

  **A pack comes by mail** (decisions.md #49,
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
  (decisions.md #49 part 4, #124; `lib/sound.ts`, `mail/mailCues.ts`, `rollCues.ts`, `ascendCues.ts`,
  `wordCues.ts`, `useSound.ts`, `SoundToggle.tsx`): off until the player turns it on (More, the
  profile, since the desktop rail has no More, or the small switch under an envelope), kept per
  browser, and off means off (no file fetched, no AudioContext). **Four lazy-loaded banks (18 files)
  are in the repository** (`public/sfx/{mail,roll,ascend,word}/`; starl3xx, 2026-11-27 & 2026-12-04),
  each the take he chose, held to its SHA-256 hash and bank byte budget by `tests/sound-files.test.ts`:
  a changed or new cue changes that test in the same PR. Turning sound on prefetches `mail` (8 files);
  `roll`, `ascend`, and `word` lazy-load via `preloadBank(bank)` when their sheet, screen, or wake
  starts. Mail's `sweep` fires on every 5-letter pack count (`counted && n === 5`), silent on
  1-letter daily mail. `SOUND_READY` is worked out at build time (next.config.mjs:
  `public/sfx/mail/drop.mp3` exists, or `NEXT_PUBLIC_SOUND_BASE` is set), so a build without
  them is dark. **A new sound is the owner's to hear and approve first**, and its terms are read
  before it is committed (the sound-effects terms forbid making output available as isolated audio
  files, and this repository is public: he accepted that for these banks). Bank 5 (Jackpot win,
  Market/Shop trade, Card Face milestone, Weekend Letterpress) is deferred for a later sound session.
  A cue comes from a STEP (`cuesForStep`, `cuesForRollStep`, `cuesForAscendStep`, `cuesForPlaceStep`,
  `cuesForWakeStep`, pure), never from what a sheet shows when it appears, and letters make one cue
  a step. A new sound goes through `play` from a step function like those. A browser plays only after
  a tap: `useSoundGestures` wakes the context on every tap while sound is on, and anything that
  plays cues by itself later (an envelope, a roll, an ascension, a wake, or any busy chain action)
  keeps it awake with `holdSound` while it is on screen, then lets it rest. To check sound without
  ears, record `AudioBufferSourceNode.start` in Playwright, naming each buffer by the file it was
  decoded from (two cues are the same length).
  **Each mark on the envelope is a true step:** the sheet opens with the wallet, the stamp when the
  commit is sent, the postmark and its number (`mailNumber`: the commit id plus one, one series for
  packs, free packs, and daily letters) when the commit is on chain, and the strip tears only when
  the chain says the pack is revealed. Never show a mark early, and never print a predicted number.
  **A wallet's "sent" is not "on chain"** (2026-12-11: a tester's Farcaster wallet said sent, nothing
  reached Base Sepolia, and the envelope said "paid for and safe onchain"). So the stamp's line is
  "Sent. It's in the mail.", never "Paid", and when a pack's commit doesn't show in the 60 s wait
  (a read that fails there counts as not shown, never as "safe"), both pack flows ask the send's
  OWN result AFTER the wait (`traceNow`, one capped look, so a late landing is seen) and look once
  more (`packAfterWait`, then mailFlow's pure `packWaitPlan`): a send known to have failed with no
  commit there drops the envelope and says nothing was spent (a free pack: Mint offers it again
  in about `FREE_PACK_BACK_MINUTES`, its voucher's life plus the settling grace); one that landed with no commit seen says the game can't
  see it yet (it may be the approval alone); one the chain hasn't seen says so ("Nothing is spent
  until then"). "Safe onchain" is said only of a commit the chain shows (all Bugbot on #609). Waiting mail is
  named by its place, `MAIL_PLACE` ("Your mail, at the top of the game"), never "on Today", which
  a tester read as "later today".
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
  no-preference block, and on any loop but the pull tab's nudge and the blink. 
