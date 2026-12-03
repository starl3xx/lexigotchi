---
paths:
  - "src/lib/market/**/*"
  - "src/components/game/market/**/*"
  - "src/components/game/screens/MarketScreen.tsx"
  - "src/lib/onchain/letterSale.ts"
  - "src/lib/onchain/wordSale.ts"
  - "src/lib/onchain/seaport.ts"
  - "src/app/api/market/**/*"
  - "src/app/api/swap/**/*"
  - "src/lib/db/market.ts"
  - "src/lib/wordCost.ts"
  - "src/components/game/WordValue.tsx"
  - "src/components/game/useForSale.ts"
  - "src/components/game/bagView.ts"
  - "src/components/game/sheets/CelebrateSheet.tsx"
  - "src/components/game/sheets/BoughtLettersSheet.tsx"
  - "scripts/market-fork-check.ts"
  - "scripts/market-routes-check.ts"
  - "scripts/market.ts"
  - "contracts/src/SaleFees.sol"
  - "tests/market-*"
  - "tests/letter-sale*"
  - "tests/word-sale*"
  - "tests/seaport*"
  - "tests/word-cost*"
  - "tests/bag-view*"
  - "tests/bought-*"
  - "tests/practice-market*"
---

# The Market: letters and words for sale, prices and picks, and recent sales

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

  **The Market** (the `swap` view; decisions.md #30; `screens/MarketScreen.tsx`, `components/game/market/`,
  `lib/market/`): words AND letters sell for $WORD, 10% to `SaleFees`. Four parts behind one switch
  (Words, Letters, Sell, Sold), "Just sold" and the player's picks above. Both stores feed it through
  `g.market` (the practice store from a seeded stall, `market/practiceMarket.ts`). **The stall names
  no word** (decisions.md #111, step 3): its listings are rarities (`STALL`), and each takes the
  rarest word on offer of its rarity when the store has the words on offer (`marketOffer`); until
  then the Market reads "reading". Never write a word into the stall or the practice past days.
  **The Letters shelf's line is one element a row** (`.mk-rule`; decisions.md #50, part 3): the row's first slot
  draws it 7 slots wide on a phone and 13 from md, so the grid's column counts are written twice, in
  `LettersBoard` and in globals.css (`tests/market-shelf.test.ts` holds them equal). A piece under each
  letter showed a tick or a gap at every join at pixel ratios 1.25 and 1.5.
  **Letters for sale are out of play** (decisions.md #115): a listing moves nothing, so the game
  holds back what the connected wallet's own listings have unsold (`lib/market/forSale`,
  `GameState.forSale`, both stores). Anything that spends, spells, or says "you can spell" reads
  `spendLower` / `spendUpper`; only the sell forms and "how many does this wallet hold" read
  `mineLower` / `mineUpper` (a relist replaces the old listing). For the connected wallet keep
  `unsold`, never `available`: a paused listing claims the next letter that comes in. Only the
  Dictionary's `all` uses `available`, for the OTHER wallets (`freeAcrossWallets`): it is capped by
  that wallet's balance, so a paused listing never hides another wallet's copies. The player's own listings (`?mine=`) load
  on every screen, and a failed read keeps the last answer; claims and rolls read them fresh
  (`lettersNow`) and wait when they were never read. The deal and wishlist alerts subtract them too
  (`lettersLessListed`).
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
