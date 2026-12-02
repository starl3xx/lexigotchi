---
paths:
  - "src/lib/wordMetadata.ts"
  - "src/lib/letterMetadata.ts"
  - "src/lib/nftCard.ts"
  - "src/components/live/**/*"
  - "src/components/cards/CardTurn.tsx"
  - "src/app/w/**/*"
  - "src/app/l/**/*"
  - "src/app/api/word/**/*"
  - "src/app/api/letter/**/*"
  - "src/app/api/collection/**/*"
  - "src/lib/cardArt/collectionArt.ts"
  - "src/lib/cardArt/paper.ts"
  - "src/app/_og/letterPicture.tsx"
  - "src/lib/onchain/wordFacts.ts"
  - "public/brand/collection/**/*"
  - "public/fonts/**/*"
  - "scripts/live-card-check.mts"
  - "scripts/brand-art.tsx"
  - "next.config.mjs"
  - "contracts/src/Words.sol"
  - "contracts/src/Letters.sol"
  - "tests/live-card*"
  - "tests/collection-art*"
  - "tests/nft-metadata*"
  - "tests/word-metadata*"
  - "src/components/cards/SceneCard.tsx"
  - "src/components/scenes/SceneFrame.tsx"
---

# NFT metadata, a token's live card, and the collection art

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- **The NFTs' collection metadata** (decisions.md #73): Words is "Lexigotchi Words" (LEXIWORD) and
  Letters "Lexigotchi Letters" (LEXILETTER, constants: ERC-1155 has no name of its own); both have
  ERC-7572 `contractURI()` with the owner's `setContractURI`, and `Letters.setURI` emits ERC-1155's
  `URI` event for all 52 ids (`Letters.refreshMetadata(ids)` for a few). Contracts on a network
  deployed before it have none of this. Served: `/api/letter/{id}` (`lib/letterMetadata`, the id as
  64 hex digits or decimal), `/api/collection/{words,letters}`, and square pictures
  (`/s/<word>/card?square=1` for a word, 2048×2048 and warmed by its metadata route; `/l/{id}/card`
  for a letter, 3000×3000). The owner chose 2048 for words: a cold 3000 card took 34 to 37 seconds on
  Vercel, and a marketplace's first fetch may not wait.
  A word's traits are only ones that change with an event a marketplace sees (#73: never sleep,
  earning, or the jackpot's draw). Never set a URI at a route that doesn't answer yet (a 404 is
  cached).
  **A token's live card** (#73, part 3; `lib/nftCard`): each token's metadata names a page as
  `animation_url`, `/w/{tokenId}` for a word and `/l/{id}` for a letter, which a marketplace shows
  in a frame. It is the game's own card and letter (`components/live/`): the front is `SceneFrame`,
  the turn and the light are `cards/CardTurn` (the game's `SceneCard` is `CardTurn` with the
  game's back; **change the turn there, once**), and the back is the server's picture
  (`/s/<word>/back`), because the game's back needs a player. **A word's NFT wears Stock (light)**
  (`NFT_SCENE`; a collab word's is the collab stock card, decisions.md #87), in the still and on the live card: a face is its holder's, never the word's, and
  a picture's address with no `scene` means the Stage, so the face is always named. **One reader**
  (`lib/onchain/wordFacts` `readWord`) serves the metadata route and the page, so they cannot
  disagree; the page is dynamic and kept nowhere, and a failed read shows no card. **A marketplace's
  frame is sandboxed: a page there has no origin, no storage, and no cookies.** So nothing a live
  page runs may touch `localStorage`, `sessionStorage`, or a cookie, or import the game's state
  (`tests/live-card.test.tsx` scans for both). **The fonts give leave to a sandboxed frame and to
  no other site** (the owner, 2026-11-29: Söhne is a paid font). Vercel sends every static file
  with `Access-Control-Allow-Origin: *` by its own default; next.config.mjs `headers` replaces it,
  for `/fonts/` only, with one fixed answer, `null`: a sandboxed frame's origin, and no real
  site's. The game's own pages need no leave (same site). Chromium and Firefox refuse other
  sites; **Safari never checks** (WebKit applies no such rule to fonts, on purpose: bug 86817), so
  never write that the fonts are closed in every browser. Never give the fonts `*`, and never make
  the answer depend on who asks (a cache would hand one site another's). A new place that loads
  the fonts from ANOTHER site of ours would be refused: give it its own copy, or ask the owner. **Prove a change to a live page in a real
  sandboxed frame:** `npx tsx scripts/live-card-check.mts <site> <a held word's token id>` loads
  both pages in an `<iframe sandbox="allow-scripts">` on another origin, in Chromium, WebKit, and
  Firefox, at four frame shapes, and checks from INSIDE the frame (the card turns, the back's
  picture and the fonts load, nothing throws). The server paints the card even when the scripts
  fail, so a picture of it proves nothing. Run it against `next start`, and against production
  after a merge (Vercel serves the font rule, not `next start`). The layout is the still's, measured on the frame
  (globals.css, `.live-*`): a card at 88% of the frame's width, a letter at 46% of its shorter side.
  **The collection art** (#73, part 2; the owner chose each from a page of options):
  `lib/cardArt/collectionArt` (pure) says what each picture is, and `npm run brand:art` makes the
  four files in `public/brand/collection/`: each collection's picture is a mark the game has (A for
  Letters, B for Words: drawn pictures turned to mush at the 24 to 96 pixels a marketplace shows),
  the Letters banner is seven LOOSE letters spelling "Letters" (letters that hold hands are a
  word) on the game's paper as a stage under the card's crosshatch, and the Words banner is three
  whole card fronts on the table (QUILL, WORDS, FUZZY: real words on offer, at their true rarities; a banner never shows a word held back for a set, decisions.md #111). A banner
  is 2800×1050, and what matters stands in the middle 16:9, which is all a phone shows.
  **A letter stands on paper, never the dark table** (`lib/cardArt/paper`, `app/_og/letterPicture`):
  its limbs are dark ink. **Every one of these pictures has its look's number in its address**
  (`COLLECTION_ART_LOOK` in the file names; `LETTER_LOOK` as `?look=` on `/l/{id}/card`, its own
  number and never `CARD_LOOK`), and `tests/collection-art.test.tsx` holds each number to what the
  picture is drawn from: when it fails, raise the number and follow its message, never put new
  bytes at an old address. After a new look goes live, marketplaces read it again only when told:
  the owner's `setContractURI` (the collection's art) or `Letters.refreshMetadata` / `setURI` (the
  letters). A change to the letters' rig, the stock crosshatch, the card's look, or the three
  words' rarities can fail that test. (Look 2 since decisions.md #81: the Words banner's three cards wear the one-piece ribbon. Look 1's four files are still in the folder and nothing names them; deleting them waits for the owner's word.)
- **Token metadata** is `GET /api/word/{tokenId}` (`lib/wordMetadata.ts`; decisions.md #53):
  `Words.tokenURI` = base URI + decimal id. It follows the chain's live state (case, ascension)
  and says of a set only what any visitor may see: "Set" once released, "Collab" from the reveal,
  nothing of a draft. A new trait goes in `wordMetadata` with a test. (`/api/word` with no id is
  the $WORD token's numbers, a different route.)
