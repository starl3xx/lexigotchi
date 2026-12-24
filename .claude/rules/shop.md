---
paths:
  - "src/lib/shop/**/*"
  - "src/components/game/shop/**/*"
  - "src/components/game/screens/ShopScreen.tsx"
  - "src/components/game/sheets/ShopItemSheet.tsx"
  - "src/components/game/useShop.ts"
  - "src/components/game/TestFaucets.tsx"
  - "src/app/api/shop/**/*"
  - "src/app/api/faucet/**/*"
  - "src/app/api/admin/shop/**/*"
  - "src/lib/db/shop.ts"
  - "src/lib/db/wordPicks.ts"
  - "src/lib/db/gifts.ts"
  - "src/components/admin/tabs/ShopTab.tsx"
  - "contracts/src/Shop.sol"
  - "contracts/src/ItemFees.sol"
  - "contracts/src/adapters/**/*"
  - "docs-site/shop.mdx"
  - "tests/shop*"
---

# The Shop, test USDC, the wardrobe, and the Shop screen

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

  **The Shop** (decisions.md #22; live on Base mainnet with all seven faces (decisions.md #144), and on Base Sepolia with five, the Gondola switched off there (#86): see "The Shop's scenes" in `faces.md`): cosmetics for USDC on
  Base, `contracts/src/Shop.sol` (a sale sends 80% straight to the revenue
  wallet and swaps the rest to $WORD through `adapters/UniV4UsdcWordAdapter` into ROYALTY, in the same
  transaction; a failed swap waits in the Shop for `sweep`, which the keeper's `fees` job runs; the
  floor reads Letters' `packPrice` peg; a purchase must hold `MIN_SWAP_GAS` for its swap, or a wallet's
  own estimate would defer every one, and a sweep swaps at most $100 an hour (#139; the Shop on Base
  Sepolia predates both); the adapter and the peg change only through `proposeRoute` →
  `acceptRoute` after 2 days; no withdraw path, pinned by `tests/shop-abi.test.ts`). Registry: the
  `shop` block of `config/deployments*.json` (`shopAddress`/`usdcAddress`), NOT in `contracts`, so
  `isSuiteDeployed` never waits on it; the admin keeps `SUITE_KEYS` apart from `CONTRACT_KEYS` the
  same way. App: **SHOP_ENABLED** = `NEXT_PUBLIC_SHOP_ENABLED=true` AND the Shop
  deployed (`lib/shop/rules.ts` `shopOn`; on mainnet it opens with the registry PR that names it, decisions.md #139); `/api/shop` (the
  registry + `shop_items` metadata), `screens/ShopScreen` (the `shop` view: a screen of its own since
  decisions.md #55, in the rail's Collect group and under More on a phone, no entry while off; one of
  the `PUBLIC_VIEWS`, so anyone can look), `buyShopItem` (batched approve + buy where `wallet_getCapabilities` answers, else a USDC
  permit, typed data WITH `EIP712Domain`, else approve, wait, buy; never sponsored until the CDP policy
  covers the Shop). An item shows only with a `shop_items` row; on a test network one without shows as
  a plain "Test item" card (a rule about networks, never a stored name). **Wardrobe** = table
  `wardrobe` (migration 0016), one row per `Purchased` (idempotent on chain, tx, log index), read by
  profile: `/api/shop/record` right after a buy, and `lib/shop/indexer.ts` `catchUp` (wardrobe reads,
  the keeper) from `shop_index`'s cursor, halving its range when an RPC refuses a wide `getLogs` (the
  public Base RPCs allow 200 blocks). **Picks are per profile** (`word_picks`, `lib/db/wordPicks.ts`,
  migration 0016 copies `word_scenes` in under each wallet's account; `kind` "scene" today, a slot
  for "costume"): `/api/scenes` still speaks wallets and maps them to profiles; before 0016 it falls
  back to `word_scenes`; the keeper clears picks off words that left the profile (staking and Move
  keep them). The Market says "Card faces, cases, and costumes stay with the seller" only while SHOP_ENABLED.
  **Test USDC** (Base Sepolia only): `MockUSDC` (Circle's permit domain "USD Coin" / "2", 6 decimals),
  25 a profile a UTC day through a signer voucher (`/api/faucet/usdc`, `usdcFaucetDigest`, the free
  snack's pattern), "Get test USDC" beside "Get test $WORD" (`TestFaucets`: Your $WORD and the $WORD
  page), and on the Shop's screen when a tester can't afford an item; it never shows as dollars. The
  Sepolia route is `MockUsdcWordAdapter` (the peg's rate; it mints test $WORD, so it needs no
  funding; its owner can `setBroken` to exercise a deferred swap). Admin: the Shop tab (revenue to
  date, $WORD to the pool, waiting USDC, sales per item, settings, the transaction builders;
  `/api/admin/shop`) and the System switch list. **Its sales leave out what the team bought** (the owner,
  2026-12-23; `teamWallet`, by who paid, linked wallets included; from the gated
  `/api/admin/shop/players`, never the open route, where a players-only sum would point at the team's wallets) until "Count the team's purchases" is on; the $WORD
  to the pool and the USDC waiting stay everyone's, since a sweep mixes them. Finances still counts every sale. **Switched on in production**, with `NEXT_PUBLIC_SHOP_ENABLED=true` in Vercel Production; unset it and merge to hide it.

- **The Shop is a screen with categories** (decisions.md #55; starl3xx, 2026-11-27: "the Shop should be
  its own tab instead of a popup, since we'll eventually add more things and categories (card faces
  and accessories for now)"). `screens/ShopScreen.tsx` is the old sheet's body with its guards kept
  (nothing listed while `metaKnown` is false; a face sold only on a positive "you don't have it").
  The categories are a pure rule (`lib/shop/rules`: `SHOP_CATEGORIES`, `categoryOf`, `byCategory`,
  tested): kind `scene` is Card faces, everything else (a case, a costume) is Accessories, and the
  test network's placeholder is in neither (it sits under "Try paying"; Base Sepolia's own, item 1,
  is switched off since 2026-11-27 with the owner's word, so that section shows only if an item is
  ever listed again with no `shop_items` row). A NEW kind needs its
  category chosen in `categoryOf`. One switch for the categories, as the Market has for its parts;
  a link lands on one with `nav("shop", "faces")` (the face picker's tile for a face on sale) or
  `nav("shop", "accessories")` (an opened word's Case button). There is no `shop` sheet any more:
  `nav` closes whatever sheet the link was in. On a phone the Shop is under More (the bottom bar
  has no free place: my reading). **A limited edition** is an item with a supply limit
  (`Shop.maxSupply`, set with `addItem` or later with `updateItem`, which RESENDS the price and
  the dates with it): its card says "Limited edition of 25. 24 left." (`edition`, `editionLine`),
  the contract refuses a purchase past it (`SoldOut`), and the picker stops offering a sold-out
  face. Three things the words never promise: the owner can raise a limit later, the limit counts
  purchases and not players (the game sells a face once to a profile; the contract would sell it
  twice), and a sold-out item stays with everyone who has it. The player docs have a Shop page
  (`docs-site/shop.mdx`): the Collector’s case is its first accessory (decisions.md #90: item 6 on Base mainnet and item 7 on Base Sepolia, its $1 a word through ItemFees, the registry's `shop.itemFees`). It names the faces the Shop lists (Outer Space, the Sea Floor, Night Rooftop, the Zen Garden, Synthwave): a newly listed face joins that sentence, and one nobody can get yet is never named there (`tests/faces-not-out-yet.test.ts`).
  **An item opens** (the same decision; starl3xx: "I should be able to click items and see more
  info about them, see them at higher size, etc"): one tap on its card opens
  `sheets/ShopItemSheet` (sheet kind `shopItem`, a `wide` dialog on a computer): the thing large,
  "Look closer" (twice the width in a box that pans: a cut, never an animated scale), a card face
  shown on any of the player's own words (a preview: it saves nothing, and with no words the face
  shows alone), its facts, the card's own Buy, and "Put it on WORD" for a face they have.
  **Whether a thing sells is ONE rule** (`lib/shop/offer` `buyOffer`, tested), drawn by ONE
  component (`shop/ShopBuy`) and read from ONE place (`useShopView`): never give a new surface a
  Buy ladder of its own, and never start a purchase but through `useShopBuy`, which tells every
  Buy on the page that one is in flight (the view can be closed mid-purchase). The view reads the
  item live by id, and an item that has gone says so: it never falls back to a placeholder card.
  The face picker's tile for a face on sale opens that item, on the word being dressed
  (`nav("shop", "faces")`, then `openSheet`: `nav` closes the picker first).
- **A Shop item's one-time $WORD fee: ItemFees** (decisions.md #90; `contracts/src/ItemFees.sol`,
  `script/DeployItemFees.s.sol`). The case is bought once ($5 USDC), and each word it goes on costs
  a one-time $1 in $WORD, split like a pack; taking a word out and putting it back is free after
  that. The contract is meant for other items too: per item id, a dollar price and a FeeRouter
  source (`setFee`), paid at Letters' peg with the payer's `maxWordIn`, recorded as
  `paid[item][target][payer]` for good. It checks nobody's holdings, so the GAME's rule decides:
  a case shows only while the player holds the case NFT AND one of the profile's wallets paid
  that word's fee (read from the chain, never stored). It is deployed beside the suite after a
  redeploy (it points at the new FeeRouter and Letters) and registered with
  `FeeRouter.setCollector`; until the registry names it, nothing offers the fee.
