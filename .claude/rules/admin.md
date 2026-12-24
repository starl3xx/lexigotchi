---
paths:
  - "src/app/admin/**/*"
  - "src/components/admin/**/*"
  - "src/lib/admin/**/*"
  - "src/app/api/admin/**/*"
  - "scripts/admin-execute-fork-check.ts"
  - "tests/admin-*"
  - "src/lib/themes.ts"
  - "config/deployments*.json"
---

# The operator console (/admin)

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- `src/app/admin/` + `src/components/admin/` → the **operator console** (`/admin`), modeled on the
  Griddle admin UI in Lexigotchi's design language. **Every time the console shows is on the
  DEVICE's own clock, with the zone's name (`components/admin/time`: `when`, `dayOf`, `clockOf`,
  `UtcClock`, `localized`, `dateValueOf` for a date field; decisions.md #72).** Never format a time in a tab, never print UTC there,
  and never write a zone in the code; `tests/admin-time.test.tsx` scans for it. The game's DAY stays
  UTC, and so does whatever leaves the console (a `cast` command, the Safe JSON). Shell: `AdminConsole.tsx` (sectioned tabs) gated by
  `AdminGate.tsx`. **Every tab has its own address** (`/admin/<tab>`, `/admin` is Pulse; `lib/admin/tabs.ts`
  holds the slugs, order, and titles, `app/admin/[[...tab]]/page.tsx` builds one page a tab and 404s
  any other). The gate and console live in `app/admin/layout.tsx`, and a tab switch is
  `history.pushState` read back through `usePathname`, so it never remounts the console, a form, or
  Execute in wallet's lock. Never rename a slug: the owner saves these links (`tests/admin-tabs.test.ts`). Lib in `src/lib/admin/`: `metrics.ts` (memoized `runSim` → Pulse/Economy API payloads,
  served by `src/app/api/admin/{pulse,economy}`), `contracts.ts` (the typed operator surface — every
  owner/keeper fn + ctor, drives Parameters/Keeper/Access/Launch), `tx.ts` (`TxIntent` → `cast` cmd +
  Safe batch; no viem; the cast signer is `castSigner.ts`: `--ledger` by default, set per browser in
  Deployments), `deployments.ts` (address registry: the committed `config/deployments*.json`, its
  Shop block as the `shop`, `cosmetics`, and `itemFees` keys, and a browser's saved fields), `auth.ts` (allowlist via
  `NEXT_PUBLIC_ADMIN_*`, dev-open when unset), `format.ts` (USD↔$WORD-wei peg). Tabs in
  `src/components/admin/tabs/`. **A browser saves only the registry fields that differ, stamped
  with the committed suite** (`BASE_STAMP`: chain, deploy block, FeeRouter); a save for another
  suite is dropped, and the status strip names every saved field with a button back to the
  committed file. The export IS the committed file with the addresses put in (flags, deploy block,
  comments, Shop block kept): `tests/admin-registry.test.ts`. **A $WORD amount never defaults to a
  price worked out at load**: a priced argument has `usd`, filled by `argDefault` at the peg as it
  is, and once more when the live price first lands, never on a later refresh (an amount must not
  move while it is checked). No default on `setDictionaryRoot` or `updateItem`, and a new item is
  added off. **Access & Safety reads the chain**: every owner and pending owner, and the wiring in
  `wiring.ts` (one multicall, judged against the registry; a failed read is "?").
  **Execute in wallet** (`ExecuteButton`, `useAdminExecute`; `lib/admin/encode.ts` turns a `TxIntent`
  into calldata, `lib/admin/execute.ts` holds the rules): every transaction form, the Treasury seed
  (approve and seed as one batch, typed "seed" first), and the Parameters tab's **price keeper card**
  (`PriceKeeperCard`: `setPriceKeeper` on all five `PRICED_CONTRACTS` in one send, the address filled
  in only from the System route's `PRICE_KEEPER_PRIVATE_KEY` address, each contract read again after)
  send from the CONNECTED wallet through `sendCallsAttributed`, never sponsored. Before the wallet
  opens it reads the contract's `owner()` (or `keeper()`, or `pendingOwner()` for
  `acceptOwnership`) and names the right wallet when the connected one isn't it, and dry-runs each
  call from that wallet (`eth_call`); a call after an approve in the same batch is not dry-run and
  the button says so. **When only the owner's wallet can send it, "Connect that wallet" changes to it** (`useWrongWallet`,
  `walletSwitch.ts`): it disconnects, opens the wallet list, and AdminGate keeps the console and its forms up
  meanwhile. It shows after the check refuses; `early` (the gift card alone) shows it before. Never `early` on a form
  that is always on show (a whole tab turned red), and never for a keeper's role, whose key is the server's. It shows every target's FULL address, marked when it isn't the committed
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
  `scanWorld` holdings, and the database (sightings, profile flags, push browsers, Market listings
  that offer THIS network's contracts,
  Farcaster users), plus the Telegram group's member count; a funnel and new-player counts that
  leave out the TEAM's wallets (the allowlist, `TEAM_WALLETS`, registry roles, server keys, and any
  wallet linked into a team account). **On Base the tab is mainnet only** (the owner, 2026-12-22:
  "i don't really care about beta players anymore"): a sighting names no chain, so only visits from `lib/opening`'s
  hour count (`sightingsSince`), and a player needs a visit, an action, a holding, or a listing since then
  (`hasTrace`: a profile or a reminder kept from the beta is not one). **One row per PLAYER** (`groupPlayers`; starl3xx, 2026-11-27:
  "this is one player"): an account's wallets are listed in its row and added up, and the funnel
  counts players. **Reminders and accounts** (`playerReach.ts` pure, `tabs/PlayerReach.tsx`), per
  player: linked accounts (Farcaster ids from Neynar, X, a confirmed email, Telegram, Coinbase
  verification in two time-capped mainnet multicalls), reminder channels (Farcaster = an id that
  added the mini app, as `reachableFid` decides; browsers; email reminders and the weekly email;
  Telegram, struck through while a channel is off for everyone), and the kinds changed from the
  defaults (`effectiveKinds`). Whether, never which. Every read has its own state, and one that
  failed shows "?" (never "no"): `loadPrefs` answers all-off on a failure, so the tab reads the rows
  itself. **System** (`/api/admin/system`, `systemStatus.ts`): game mode, whether the game is closed (`isPrelaunch`),
  every server key as its public address (`serverKeys.ts`, never the key) with gas and onchain wiring,
  the keeper's last resolve, every feature switch with the setting NAMES it still needs
  (`switches.ts`, shared with Notifications), and applied migrations (drizzle's own table against the
  journal). Notifications shows all three reminder channels. **Dictionary** (`tabs/DictionaryTab.tsx`,
  `/api/admin/dictionary`, pure `lib/admin/dictionaryPlan.ts`, server helpers
  `lib/admin/dictionaryPlanServer.ts` and `dictionaryPlanCheck.ts`; decisions.md #93): full-dictionary catalog browser with
  rarity/category/status filters, candidate word-list checker (against sponsor holds, themed plans,
  active `word_sets`, and onchain claims), private launch hold buckets (`sponsor` and `themed`),
  Sets-JSON export for mainnet, and live collab pitch founding-slot controls. Stored in `app_values`
  (`admin.dictionary.plan`, optimistic concurrency on `rev` via `swapValue`), completely separate
  from testnet `word_sets` and Merkle roots, never logs words, and `themed` buckets have
  `blockOnPitch` structurally forced `false`. **Card Studio** (`tabs/CardStudioTab.tsx`,
  `/api/admin/card-studio/render`, pure `lib/admin/cardStudio.ts`): marketing/promo card builder
  supporting any 1–10 letter word (dictionary or custom), per-letter casing, all 20 card faces,
  any rarity or plain house card, ascension 0–5, moods/poses, custom collab colors + seal stamp,
  custom card back details, PNG downloads (X, Farcaster, Square, Bare Front, Card Back), and
  6-second 3D MP4 videos via `makeLoop`. Its collab presets read `/api/admin/sets?view=looks` (each
  collab set's colors and stamp, nothing else), and Randomize never picks a face nobody can get yet
  (`STUDIO_RANDOM_SKIP`, held equal to `tests/faces-not-out-yet.test.ts`'s list). **Gift a card face** (`GiftFacesCard`
  in the Shop tab, pure `lib/admin/giftFaces.ts`; the owner, 2026-12-22): any face that is a token (a bonus one,
  1001 and up, or any Shop face, on sale or not) to a list of players' names, pasted wallets, or both, by
  `Cosmetics.mintGift` from the owner's wallet. **A name** (the owner, 2026-12-23; `RecipientBox` offers players as
  it is typed, `resolveRecipients` decides) counts only when it is exactly one player's shown name or X name, and
  goes to `PlayerGroup.mainWallet`: the game wallet they chose, else the one with their words, NOT the account's
  first wallet, which may hold nothing. Names come from the Players route and only while its `findable` is true; until then a
  name waits, never "nobody". One gift a PLAYER: a known player who has the face in any linked wallet is left out. `mintGift` checks nothing, so the card does, on the chain, before it offers a send: a wallet
  that has the face is left out, and so is a contract that can't take it (one reverts the whole batch); a read
  that fails sends nothing, and one transaction (100 wallets) goes at a time, so none lands in part. The mailbox's gift (Broadcast) is the other path: a database row, to every active
  player, with a note, and never a face the Shop lists. **Finances** (`tabs/FinancesTab.tsx`,
  `/api/admin/finances`, pure `lib/admin/finances.ts`, server loader `lib/admin/financesServer.ts`): operator P&L
  panel tracking administrative upkeep/costs (recurring monthly/yearly subscriptions and one-time expenses,
  pre-seeded with X Premium `@lexigotchi` at $32.10/mo ($30 + $2.10 tax) and stored in `app_values` under `admin.finances.ledger` with
  optimistic `rev` locking via `swapValue`, with JSON import/export) against real Base mainnet revenue (`$WORD`'s live Clanker v4 swap fees
  from Clanker's token fees API, defaulting to `since-baseline` so pre-Lexigotchi Clanker history is excluded from P&L (the API's `claimed` is LIFETIME fees and already holds `uncollected`: never add the two; Clanker's own fee is on top of the creator's, not out of it), live Base mainnet USDC Shop studio share from `config/deployments.json` —
  never testnet MockUSDC — and optional manual revenue/realized-claim entries), plus break-even and 6-month
  cashflow views. Its header names two times (live figures, costs last edited), and a failed refresh or an old Clanker answer says so. **Players, System, Sets, Dictionary, Finances, and Card Studio render
  are GATED on the server** (`lib/admin/serverAuth.ts`): a wallet session (the profile's SIWE token) for a wallet
  in `NEXT_PUBLIC_ADMIN_WALLETS`, or a Quick Auth FID in `NEXT_PUBLIC_ADMIN_FIDS`;
  `NEXT_PUBLIC_ADMIN_OPEN` does NOT open them in production, and they're `no-store`. The client
  sends the session through `useAdminApi` and offers a sign-in on 401. Never import a server module
  (db, `systemStatus`, `dictionaryPlanServer`, `financesServer`) VALUE into a tab: types only, or the Postgres driver
  lands in the browser bundle. **No tab imports the word list** (`lib/dictionary`, `lib/ranking`,
  `dictionaryPlanCheck`; decisions.md #111): the console's chunks are public files, so a tab that
  checks, browses, or counts dictionary words asks the gated `/api/admin/words` through
  `useAdminWords` (null while it loads or is refused: say so, never "not a word").
