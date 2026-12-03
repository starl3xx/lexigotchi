---
paths:
  - "src/lib/sets/**/*"
  - "src/lib/db/sets.ts"
  - "src/lib/db/setVouchers.ts"
  - "src/app/api/sets/**/*"
  - "src/app/api/dictionary/**/*"
  - "src/app/api/admin/sets/**/*"
  - "src/app/api/cron/sets/**/*"
  - "src/components/admin/tabs/SetsTab.tsx"
  - "src/components/game/useSets.ts"
  - "src/components/game/heldWords.ts"
  - "src/lib/worldSnapshot.ts"
  - "src/components/game/sets.ts"
  - "src/components/game/SetsSection.tsx"
  - "src/components/game/TodaySets.tsx"
  - "src/components/game/SetChips.tsx"
  - "src/components/game/setGate.ts"
  - "src/components/game/DictionaryEntry.tsx"
  - "src/components/game/GoHost.tsx"
  - "src/lib/dictionaryList.ts"
  - "src/lib/notify/sets.ts"
  - "src/lib/gameLinks.ts"
  - "scripts/sets.ts"
  - "scripts/sets-db-check.ts"
  - "docs-site/sets.mdx"
  - "contracts/src/Words.sol"
  - "tests/sets-*"
  - "tests/set-*"
  - "tests/first-day*"
  - "src/components/game/sheets/LookupSheet.tsx"
---

# Reserved word sets

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- **Reserved word sets** (decisions.md #51; `src/lib/sets/`, `lib/db/sets.ts`, tables `word_sets` /
  `set_words` / `dictionary_roots`, migration 0021): themed groups of dictionary words held back
  and released later. A reserved word is one `Words.dictionaryRoot` leaves out; a release is a
  root that includes the set's words. **The lists are PRIVATE and live only in the database** (the
  repository is public): never commit, log, or paste a set's name or words, and never log a
  driver's error from a sets query whole (its text carries the statement's parameters: log
  `codeOf(err)`). `publicSets` (`rules.ts`, pure) is the ONE place a set's contents become public:
  a draft is a locked slot with nothing in it, a RESERVE is nothing at all, and a revealed THEMED
  set is its name and headliners only (`more: true`; a collab shows its five). **No held word is
  ever SHOWN, and the browser is sent only the words on offer** (decisions.md #111, which reversed
  #97's "a held word reads as unclaimed"): `GET /api/dictionary/words` (`releasedWords()`; 503
  when it can't tell, never the whole dictionary) is the one list a browser gets, and no route, a
  page's props, or a picture carries a held word. The dictionary is public, so comparing names the
  held words: the owner chose that (#111). A set's name, grouping, headliners, and dates stay
  private. #108's salted leaves keep a claim's proof from telling more (see claims.md). **A set's
  kind** (the import's `kind`, the table's `type`): `themed` = `standard`, `collab`, `reserve`
  (never revealed, no dates, no slot, no reminder). **The browser has no word list** (#111): a whole typed word missing from the words on offer is
  asked of `GET /api/dictionary/word` (`useWordLookup`: on offer with its rank, held, or no word;
  one word a request, its own `word` limit), which never says more of a held word than the
  proof route does. **`isHeld(word, at?)`** (`server.ts`) is the
  one question for any path that claims, spells, features, draws, or counts a word; null is
  "can't tell", which a path that SHOWS a word treats as held. **Proofs follow the chain** (`lib/sets/server.ts`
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
  touching `lib/db/sets.ts` or `lib/db/setVouchers.ts`). The CONTRACTS need no special case for
  the jackpot: a held-back answer rolls over like any unowned word (and the chain names it on its
  day). The GAME hides it until its set is released (#97): `lib/sets/sealed` `sealDraws` in the
  world read (`held: true`, no word; `drop` = the set's name once released), the bot's
  `readLastDraw` (`held`), copy in `lib/sets/copy` (`HELD_DAY`, `dropNote`); sets that can't be
  read hide every rolled-over word. The admin counts held-word rollovers (`lib/sets/rollovers`).
  A test network tries a release on `npm run sets -- test-drop` (once; never prints its words).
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
  holds out of its gate (`setGate` reverts on one), and **a gated release is planned only when
  `Words.claimSigner()` is this server's `SIGNER_PRIVATE_KEY` address** (`gate_signer` otherwise:
  every voucher would be refused for the whole first day). `npm run sets -- release` runs on the
  owner's machine, which signs no vouchers: it passes `signsVouchersHere: false` and prints the
  claim signer to check against `/admin/system` instead. **Before a deploy** (no suite on the
  network) `planReserve` builds the deploy's `DICTIONARY_ROOT` from the sets alone, with nothing
  to send (`predeploy`), and only when the registry says `"claimTiers": true`
  (`predeploy_untiered` otherwise: the root's format follows the flag).
  **In the game** (`GET /api/dictionary/sets`, `components/game/useSets.ts`, `sets.ts` pure,
  `SetsSection.tsx` inside the Dictionary's **Sets** tab; decisions.md #113): the route gives
  `publicSets` and two counts (`released`, `total`), so the app itself knows nothing of a draft's
  name, grouping, or dates. Never render one dashed box per forthcoming draft: when no set is
  public yet, `DictionaryScreen` shows no Sets tab and quietly notes held-back words in its top
  stats line (with a shortcut to Profile reminders); once at least one set is public, the
  Dictionary offers a `Words | Sets` segmented view (`Words` stays pure with a slim 1-line callout
  when a drop is live, and `Sets` groups `Live & upcoming` above `Unlocked sets` plus one single
  `More coming` footer when drafts remain). **The words on offer**
  (`useSets().offeredWords` / `offered`, read again when the count of offered words changes) are
  what EVERY list draws from (#111): `useDictionary().words` (the offered words, a revealed set's
  public words for its chip, the player's own), `useWordPool()` for Today, the bounty, Quick Jump,
  and the bought-letters sheet, and `components/landing/useOfferedWords` outside the game. Never
  list or search `WORDS` in a browser (`tests/offered-words.test.ts`). **One rule hides a held
  word:** `lib/dictionaryList` `entryStatus` with `offered` answers `held` for a word nobody holds
  that isn't offered (after the owners, never `open`), and `unknown` for every such word while the
  list isn't known, so nothing is offered then and screens say they are opening; use
  `cantClaim(status)` where a claim is offered, never a list of your own. A held word typed in or
  linked to is ONE line (`heldLine`, `lib/sets/copy.ts`: "X joins the game in an upcoming themed
  set.", never "not a word", never a set or a date): the word view is that line alone (no letters,
  rarity, heart, or claim), `/s/<word>` the same with no card, and its pictures a 404
  (`lib/sets/pageHidden`). `/api/wishes` refuses a held word (409 `not_offered`). **An example word on a page outside the game
  is a word on offer** (#111): `/` takes every one from `lib/sets/landingExamples` (server, kept a
  minute, the house card when it can't tell), never a word typed into the page; add a new example
  slot to `ExampleSlots`, and never swap only some example words by hand (the diff names them).
  The pool is `lib/examplePool`, SERVER ONLY (step 3): the playground's picks come with the page,
  or from `GET /api/dictionary/examples` when the page had none. Unknown is not
  "none": no section while the read is loading or failed. A released set's words carry its name on the card's back
  (`useCardFacts().set`, `backFoot`), a RELEASED set's only. **Reminders** (`lib/notify/sets.ts`,
  the hourly `/api/cron/sets`, kind `sets` = "A new set of words", on by default): revealed,
  unlocked, first day over; one mark per set and moment in `reminder_marks` (account "all"),
  claimed first and given back when it reached nobody; nothing older than six hours is announced;
  `SET_REMINDERS=off` mutes them. The same route reveals what is due and marks releases. The
  "A new set of words" choice shows in the profile only once a set exists. Player docs:
  `docs-site/sets.mdx` (its first-day section explains the limit; the test build has it since
  the reset of 2026-12-02). Never name a reserved word in public copy.
  **A word in a set's box is the Dictionary's own entry** (`components/game/DictionaryEntry`, the
  one the list draws; decisions.md #62): the letters held and missing, "You can spell it", whose
  it is, "Yours". Never a second, simpler chip: change the entry, and both change. `compact` in a
  set's box (five small tiles must fit the card; measure it), `ahead` for a revealed set's word
  (counted, never "You can spell it"; the list passes it too, so the two agree). **The entry calls
  no hook** (the list draws 80): the screen hands in `tierOf` and `claimFee`. `sets.ts` `setStanding` says how many are claimed and,
  in a first day, that the player has their word: from the words they HOLD (the server counts
  claims and stays the judge). A word's own view says the same in a first day (`firstDayHeldNote`,
  in `LookupSheet`): three facts and no promise, and the Claim button stays.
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
  Spell; a held word of an unrevealed set must stay `heldLine`, which names no set.
  **The import** (Sets tab, `parseSetsFile` + `replaceDrafts(..., { byName: true })`, #97) replaces
  only the drafts its file names and adds the rest; every other draft stays, so two files go in one
  after the other. A themed set of other than 20 words is a warning; the summary is counts by kind
  and by the FULL dictionary's tier, never a word. **The collab pitch pages carry no held word**
  (`pitchAvailabilityOf`): a server component's props reach the browser.
