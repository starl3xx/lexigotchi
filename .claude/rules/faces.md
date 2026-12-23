---
paths:
  - "src/components/cards/**/*"
  - "src/components/scenes/**/*"
  - "src/lib/cardArt/**/*"
  - "src/lib/scenes.ts"
  - "src/lib/cardFacts.ts"
  - "src/lib/backPicture.ts"
  - "src/lib/backPictureFacts.ts"
  - "src/lib/sceneSaves.ts"
  - "src/lib/shop/cases.ts"
  - "src/lib/shop/scenes.ts"
  - "src/lib/db/wordCases.ts"
  - "src/lib/db/wordScenes.ts"
  - "src/lib/db/wordPicks.ts"
  - "src/app/api/cases/**/*"
  - "src/app/api/scenes/**/*"
  - "src/app/api/words/**/*"
  - "src/app/_og/**/*"
  - "src/app/s/**/*"
  - "src/app/globals.css"
  - "src/components/game/sheets/SceneSheet.tsx"
  - "src/components/game/sheets/WordSheet.tsx"
  - "src/components/game/screens/BagScreen.tsx"
  - "src/components/game/TodayStage.tsx"
  - "scripts/case-db-check.ts"
  - "tests/card-*"
  - "tests/scene*"
  - "tests/matte-cards*"
  - "tests/face-*"
  - "tests/living-video*"
  - "tests/share-loop*"
  - "tests/loop*"
  - "tests/back-picture*"
  - "tests/crest-shadow*"
  - "tests/watching-cards*"
  - "tests/shop-scenes*"
  - "tests/shop-cases*"
  - "src/components/game/useShop.ts"
  - "src/lib/db/gifts.ts"
  - "src/lib/shop/owned.ts"
  - "tests/faces-*"
  - "tests/press-box*"
---

# Card faces: a card's words, the faces and their unlocks, the corner and the stand, the plastic case, a face change, and saved picks

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

**Drawing or changing a face's picture? Read `drawing-faces.md` first:** the card's measures, the owner's rules for the picture, what the server's renderer cannot draw, and the checks that prove a face.

- **A card's words: front, face, back** (decisions.md #54; starl3xx, 2026-11-27: "the *front* of the
  card is its front regardless of the scene/face... the *face* (not scene) is the background on the
  front of the card. the back is the back"). The FRONT is the side with the word on it, whatever it
  wears. The FACE (a "card face" where the sentence needs it) is the picture on the front, behind
  the word: the thing a player picks, unlocks, or buys. The BACK is the back. Every surface a player
  reads says so, and `tests/copy-rules.test.ts` fails on "scene" in the app and the player docs.
  The two stock faces are "Stock (light)" and "Stock (dark)" in the picker (the owner's names,
  2026-11-27), and a sentence a player reads names them the same way ("its new owner gets it on
  Stock (light)"). **The code still
  says "scene" for a face** (`SceneId`, `lib/scenes.ts`, `SceneFrame`, `useWordScene`, the `scene`
  sheet, and these notes below), and so does everything stored or posted, which can never change:
  `?scene=` in share links, kind `scene` in `shop_items` and `word_picks`, `/api/scenes`, the
  `lexigotchi:scene:` key in a browser. **Two older code names use "face" for something else:**
  `?face=1` and `showcaseFacePath` are the card's FRONT alone, and `playerFaces` /
  `mergePublicFaces` are a player's name and picture. "Face down" (the jackpot's secret card)
  stays: it is plain English for a card lying on its front. Never write a new player-facing
  "scene", and name a new thing in code by the player's word.
- **Scenes and the card's front** (decisions.md #15 and #34; `src/lib/scenes.ts` = the list and the
  unlock; `src/lib/cardArt/` = the pictures; `src/components/scenes/`): a word's card front is
  `SceneFrame` (`TodayStage` → `SceneCard` → `SceneFrame`, 16:9; also the Bag, the scene sheet, the
  purchase celebration, the share page). **A card's corner is 26/1200 of its width (about 2.17%), everywhere** (decisions.md #48, and #99 since 2026-12-01, which took it from 2.6% to make the corners concentric; `lib/cardArt/looks` `CARD_CORNER` says where the number comes from): in the game, `--card-r` / `.card-corner` (two percentages of the box itself, so no container is needed); in the server's pictures and the video's shader, `CARD_CORNER`. Anything that clips a card takes it, never a pixel radius or a `rounded-*` class, and the back's frame lines run parallel to it (`tests/card-corner.test.ts`). **A card that stands on the page takes `.card-stand` for its block shadow, never a `box-shadow` or `shadow-[…]` of its own** (decisions.md #50). A `box-shadow` is hollow under the box that casts it, and Today's card leans toward the pointer: its edge pulled in and the page showed between the card and the shadow ("two borders, one for the card and one underneath it"). `.card-stand` puts a SOLID shadow under the card, a shape of its own (the card's size and corner, moved 4 and 5 px), and makes it hollow only while the card turns over (`.is-flipping`), when a solid shape would stand as a dark slab. So everything on a `.card-stand` must be opaque to its edge, and the class goes on a box of its own around the card: never on one that clips or carries the border (`tests/card-stand.test.ts`). **To judge a report about the card, put the pointer where the player's was:** my first fix (#272) looked at the card at rest and closed a corner hairline, which was not what the owner saw. `.cel` boxes and buttons still use a `box-shadow` (none of them leans): not changed yet. **`.press` goes only on a box with an edge** (a cel, a border, or a shadow of its own): its lift and block shadow on a bare row stood alone as a black corner (decisions.md #62). A row or a faint outline answers the pointer with a tint, as the rail's items do (`tests/press-box.test.ts`). The ink outline stays the game's own 3 px (2 px on a thumbnail). **The card is an object:** its own paper, the scene's art in
  a window, a frame in the rarity's ink with the rarity's mark in its corners, and a ribbon ("one of
  one", the card's number from `cards/useCardNumber` and `/api/words/numbers`, the rarity; no ribbon
  on a `small` card). **The ribbon is ONE piece, and its marks stand on the lettering's baseline** (decisions.md #81; starl3xx, 2026-11-28; globals.css from "The ribbon's measures", `SceneFrame`'s `fold`, and the server's `ribbonMeasures` in `app/_og/wordCard.tsx`): the band turns back into each flag at a FOLD (a dark triangle with no outline of its own; a child of `.cf-ribbon` BESIDE the band, never inside it, where the diamonds' rule would size and turn it), its corners are a little round, and a gap is ALWAYS left under the flags (`--rb-g`, never under 0.3% of the card's width: "the flags under the ribbon should *always* be slightly higher than the card's border, in every size"). The band is slimmer by exactly what it was raised, so its top edge is where it was and no face lost room under it. The diamonds are ONE grey on every card (`RIBBON_DIAMOND`, graphite `#3a3734`, `--cf-diamond`): the rarity's ink is for the lettering, and a `CardLook` has no `accent` any more (only a collab look has one, for the line round its seal). **A small mark is lined up with lettering from the BASELINE, by the capitals' height, never centred on the text's box:** a browser rounds a font's box to whole pixels (the diamonds sat 0.9 px low on a card 610 px wide and 0.45 px high on one 352 px wide). `--rb-cap` is half the capitals' height, and each diamond and the rarity's mark is moved from the baseline to the capitals' middle. **The server's renderer rounds each line's BASELINE to a whole pixel**, so there a mark is placed by `ribbonCapsMiddle(line, size)` and drawn inside an SVG of its own (a layout position is whole pixels; a shape inside an SVG is not). `tests/card-ribbon.test.tsx` holds the rules, and `tests/card-ribbon-picture.test.ts` draws a real picture and measures it by colour. **Words are only ever set in Söhne** (starl3xx, 2026-11-25): the card's serif
  (`--font-card`: **Source Serif 4, shipped**, the same face for every player and on the server's pictures: decisions.md #52; `public/fonts/sourceserif4-*`, two variable web files for the game and one plain bold file for the picture routes, named once in `app/_og/wordCard.tsx` as `CARD_SERIF` / `CARD_SERIF_FILE`; `tests/card-serif.test.ts`) letters what a card says
  ABOUT a word, never the word. **Scenes, and who has which** (decisions.md #81 and #86, the owner's plan of 2026-11-28, said again on 2026-11-29 with every face drawn; `lib/scenes.ts` is the rule, pure and tested, and its header quotes the plan): every word starts on the stock card (`DEFAULT_SCENE`:
  grey, the rarity as an overtone), and every player has it and the dark stock face (`FREE_SCENES`). **The Stage, the Bookshelf, and the Writer's Desk open at 3 words SPELLED; Bedtime, Spring, and Winter Hill at 5; the Trophy Case, the Marquee, and the Telephone Wire at 10** (`SCENE_WORDS`, `wordsToOpen`), and stay open. **The count is the words the player spelled themselves** (`state.wordsSpelled`; the owner: "bought words shouldn't count"): the claims that name one of the player's wallets as the claimer, each word once, a dissolved or sold one still counted, a bought or sent one never. The chain game reads it from the `Claimed` scan that `readWordsHeld` already makes (`spelled`; `lib/onchain/unionBag` `spelledBy`, `unionSpelled`); the practice game counts in its own store, and its four starter words count. It is read from the network's CURRENT Words contract, so a redeploy starts everyone at zero. **Outer Space, the Sea Floor, Night Rooftop, the Zen Garden, Synthwave, the Gondola, and Harbor Sunset are the Shop's** (`SHOP_SCENES`: "The Shop's scenes" below). **Holidays 2026 and New Year 2027 are only ever GIVEN** (`GIFT_SCENES`: sent to mailboxes from the console, never sold, and no Shop item can grant one; a new one goes at the END of the list, since its place is its token id). `needsRecord(id)` is the one question for both kinds: a profile's only on a record. `canUseScene` / `sceneShows` / `shownScene` say what a card draws: a pick the player can't use yet is KEPT and drawn as the stock card; a gift is a gift (a profile given the Bookshelf while it was the Shop's has it at any count); a pick shows while the WORDS are unknown, but a player short of the words is not shown the face while only the GIFTS read is unknown (that would hand the Stage to everyone under 3 words whenever that read is slow). The picker's line names the next count only (`wordsNotice`: "Spell 5 words to unlock Bedtime, Spring, and Winter Hill for good. You’ve spelled 4."), and each locked tile says its own. **Milestone celebration & Mailbox (decisions.md #117):** `FACE_MILESTONES` / `milestoneAt` / `reachedMilestones` (`lib/scenes.ts`) drive an inline 3-face strip inside `CelebrateSheet` on the 3rd, 5th, and 10th word spelled, a non-sticky Mailbox note in `InboxList` (unread on top, settled below recent notes once opened; 3-card `FaceFan` icon), and `FaceMilestoneSheet` (`kind: "faceMilestone"`) to preview all 3 faces live and equip one in a tap (marking the milestone seen and tried). **Three faces are in the code and nobody can get them yet:** New Year 2027 (decisions.md #143: a surprise until it is sent on December 31, 2026), and the Gondola and Harbor Sunset (decisions.md #86, #144: Shop faces, $5 each on the owner's word of 2026-12-23, until their listings are signed; Night Rooftop & Zen Garden are listed in the Shop, and Holidays 2026 was gifted Dec 22, #647). **Nothing a player reads names an unreleased face or says it can be bought** (not the docs, a tester note, or the cheat sheet; the picker shows one only to a profile that has it). `tests/faces-not-out-yet.test.ts` holds the plain words (the docs, the cheat sheet, the intro, the website, and what the game sends), and that its `NOT_OUT_YET` list is strictly enforced: a face leaves the list in the pull request that puts it in the docs. **One gap is known and left as it is:** a share link draws whatever face it names, whoever looks, and the page's picture names the face in its alt text, so a hand-typed link to an unreleased face names it. Nobody can make such a link from the game. A face's id is forever (the seven of 2026-11-29 are `writersdesk`, `bedtime`, `winterhill`, `telephonewire`, `zengarden`, `synthwave`, and `gondola`; `winter` is a RETIRED id and is not `winterhill`): share links and saved picks carry it.
  **The dark stock face** (decisions.md #57; id `darkstock`, never to change: links and saved picks
  carry it) is the light stock's own engraving (`stockPlan`, in `cardArt/stockParts`, shared, so the two can't drift; a collab word's light stock card stands on it too) on the
  pewter plate (`PEWTER` in `lib/cardArt/scenes.ts`). The owner chose pewter after calling the first,
  near-black plate "way too dark": **when drawing something dark for him, start lighter than seems
  right.** **A dark face needs two things** (`DARK_SCENES`: the dark stock face, Outer Space, Night Rooftop, the Marquee, a lit sign on a dark wall: the owner, "dark face for marquee is good"; three night pictures of 2026-11-29, Bedtime, Winter Hill, and Synthwave; and New Year 2027):
  (1) light where the word stands, on the wall behind it and the floor under it, because a letter's
  arms, legs, and shoes are dark ink and vanish on a dark plate; (2) a hungry word's face fades LESS
  (globals.css, `.cf-dark .scene-hungry`: 0.6 against 0.34, and peckish 0.82 against 0.66), because
  at the full amount a dark plate stops being dark. A new dark face joins `DARK_SCENES` and is looked at hungry.
  Picture Day, Summer, Fall, and Winter are retired: a pick or link that names one reads
  as the stock card. **A scene is a still picture and never moves** (starl3xx: "the only animation
  for still scenes should be something that makes the card itself look cool"). Its art and the frame
  are SVG documents built as strings (`lib/cardArt/engrave.ts` and `kit.ts` = the engraver's kit and its rules;
  `faces/<id>.ts` = one file a face, eighteen of them; `faceParts.ts` = the measures and the curved grounds the faces and `scenes.ts` share (`dome`, `hollow`, and the circles `KNOLL`, `PLANET`, `SAG`, `WIRE`); `scenes.ts` = the two stock faces, the frame, the lists (`DARK_SCENES`, `PALE_SCENES`, `CREST_SCENES`, `PERCH_SCENES`, `GROUND`), and the registry, `cardArt`; `stockParts.ts` = what the stock drawings share (the plan, `stockPlan`, and the wash as numbers); `collabStock.ts` = a collab word's Stock (light), the stock card with a pinstriped wall, which `stock(L)` hands a collab look to (decisions.md #87: it is no `SceneId` and no file in `faces/`, and it is LOCKED too, by `tests/collab-stock.test.ts`; `collab.md` has its note); `tests/scenes.test.tsx` holds the rules: no text, filters, masks, or fetches, every
  number finite, ids unique), shown as background images in the game and placed as `<img>` on the
  share picture: no shapes in the page (a scene was 1,000 elements; Today at rest with a fed word
  on stage went from about 53% of a core to 8% in WebKit). **The eighteen faces are LOCKED** (decisions.md #81 for nine, #86 for seven, #143 for New Year 2027, #144 for Harbor Sunset; the owner, 2026-11-28 and 2026-11-29, of each: "lock it in"): `tests/face-pins.test.ts` holds each to the SHA-256 and the length of the picture he approved, so a drawing changes only on his word, with its pin in the same commit. Never tidy, round, or reorder one. **The Marquee's frame has a red of its own** (decisions.md #82; the owner, 2026-11-29: "it doesn't look red enough to me"): `frameRed` `#bc362f` and `frameLite` `#d8756b` in `faces/marquee.ts`, for the frame, its two lit strokes, and the crest's half-disc. The house red `#a9564f` stays on the Marquee's brick, the Stage, and Holidays 2026: never make the two reds one. Each face's shape count is held to its approved picture's (`APPROVED_SHAPES`; five are over 400, the limit the two stock faces, the frame, and any face not yet locked still keep): a face is one still picture shown as an image, so its shapes cost one drawing, never a page of elements. **Measured (decisions.md #86):** a flat face costs the same as Stock (light) however large its drawing, and a CURVED ground costs 2 to 6 points of one core more in Playwright's headless Chromium, which draws in software, on every curved face measured (Spring, which shipped before, among them), with nothing clear in WebKit. Measure a face's cost BESIDE Stock (light) at the same time, never one run after another: on a busy machine a starved browser reads lower (`drawing-faces.md`, check 5). **A new face is run through the SERVER's renderer and compared with the browser before it is called final.** That renderer (resvg, through next/og) draws an INHERITED opacity as 1: a `stroke-opacity` or `fill-opacity` that a shape only inherits from its `<g>` comes out solid (the Marquee's glow was a cream block in the share picture). An opacity goes on the element itself. **The letters stand on `FEET_Y`** (two thirds down), sized by
  `scenes/layout.ts` (`wordLayout`, shared with the share picture). **The Shop's scenes** (decisions.md #41, #81, #86, #144): the seven of `SHOP_SCENES` (Outer Space, the Sea Floor, Night Rooftop, the Zen Garden, Synthwave, the Gondola, Harbor Sunset) are a
  player's only when their profile's wardrobe holds an item whose `shop_items` row is kind "scene"
  with `art` = the scene id (`lib/shop/scenes.ts`), or when the face was GIVEN to the profile
  (decisions.md #77, part 4: table `gift_faces`, `lib/db/gifts`). Every reader asks both: the
  server's save check (`lib/shop/owned` `facesOf`) and the game's `useShopScenes`, so a gifted face
  is "have" wherever Buy is asked; never ask the wardrobe alone. `useShopScenes`
  (`game/useShop.ts`) gives `bought`, `onSale`, and `known`: **unknown is not "no"** (a saved Shop scene
  keeps showing while the wardrobe is loading, failed, or the Shop is off), and the picker offers one
  only on a positive answer, and for sale only when `known` (`shopSceneOffer`; the Shop screen's Buy
  for a scene the same, `sceneSale`: a scene is bought once). `/api/shop`'s `metaKnown: false` (the
  database couldn't say what the items are) is "unknown" too, and the Shop screen lists nothing then.
  `/api/scenes` won't save one for a profile that hasn't bought it. Listing
  is the owner's (`Shop.addItem`, then the `shop_items` row). **Which of the seven the Shop lists is his, a step at a time.** On the old Shop: Outer Space from 2026-11-27 (a limited edition of 5), the Sea Floor and Synthwave from 2026-11-29. **Since the reset of 2026-12-02, the new Shop lists five of the six** (items 1 to 6 in the order Outer Space, the Sea Floor, Night Rooftop, the Zen Garden, Synthwave, the Gondola; 5 test USDC each, no supply limit, each with its `shop_items` row), and **the Gondola is switched off** (the owner, the same day: "let's not release gondola in the shop yet"; `setActive(6, false)` from the Ledger), so nobody can get it and nothing a player reads names it. Outer Space's edition of 5 ended with the old Shop. Each purchase is a Cosmetics token, and the game reads a player's faces from those tokens across their linked wallets (`lib/shop/onchainWardrobe`). The Bookshelf was the Shop's, never listed, until 2026-11-28: it opens by words now. **List an item in three steps, so it never shows as a "Test item" card:** `addItem`
  with `active` false (take the id from `ItemAdded`), then the `shop_items` row (`shop` in
  LOWERCASE: the reader matches on it), then `setActive(id, true)`; check `/api/shop` after each.
  **A scene is the buyer's profile's, never the word's** (the same day: "it doesn't travel with a
  card"): one purchase is for every word they hold, a pick comes off when the word leaves the
  profile, and a buyer's card starts on the stock card. Nothing a buyer sees draws a seller's
  scene: the Market and the word view show letters. The seller's own Today, Bag, and opened card
  keep their scene while the word is for sale (asked, and the owner chose to change nothing).
  **The plastic case** (decisions.md #42 and #89;
  `cards/CardCase.tsx`, `lib/shop/cases.ts`, `lib/db/wordCases.ts`, `/api/cases`): a Shop item of
  kind "case". **Its sticker says nothing the card says** (decisions.md #89; starl3xx, 2026-11-30):
  the game's seal, "Authenticated" and the day the word was cased (left out while unknown), a
  made-up barcode drawn from the word (`barcodeBars`), and lexigotchi.fun, set in Söhne
  (sentence case: Söhne capitals are a word). Never the word, its number, or its rarity. The seal is sized by the sticker's height (`--cc-lh`, `--cc-in`), so it
  always stands inside the inner rule. **The back has no label:** the front's sticker shows
  through the plastic, mirrored. **The side is closed all the way round:** four straight runs,
  and each rounded corner in chords (`caseCorners`), every piece a `.cc-edge`. **A case is bought once, and each word it goes on costs a one-time fee in $WORD**
  (decisions.md #90, which replaced "one case holds one word"; ItemFees, `lib/shop/caseFee`): after
  that the word goes in and out for free. A cased word is a `word_picks` row of kind "case", written
  only by `PUT /api/cases` under a profile session once the profile HOLDS a case (409 `no_case`) and
  one of its wallets has paid that word's fee on the chain (409 `not_paid`; read every time, never
  stored). The game shows a case only for a word the server lists (`useWordCases`), and **a read that
  is missing is never read as zero** (`casesState` / `caseOffer`, pure, tested: an unknown list
  offers nothing, an unknown count or fee keeps every listed case and offers no new one); a profile
  that holds no case shows none (`casesShown`). `scripts/case-db-check.ts`
  proves the SQL on a throwaway local Postgres (rerun it after touching `wordCases.ts`). The case stands in for
  `SceneCard` on an opened word (turned by a drag too) and on Today (the button only), and it is
  the card's one turn (a host keeps "turned over" with `cards/useFlipOf`, derived while rendering,
  never reset in an effect: that showed a back for a frame). **Every angle is written straight to the element, a frame at a time, and
  the side that shows is chosen from the angle, never by `backface-visibility`** (WebKit drew the
  back mirrored); `tests/card-case.test.tsx` holds it, and that the sticker never names the word. Listed on Base mainnet as Shop item 6 (`#645`) and on Base Sepolia as item 7. **A cased word is shared in its case** (decisions.md #110): its link's picture, the
  saved one, and the share video draw the slab (`app/_og/caseCard`, `lib/cardArt/caseArt`; the
  video's in `cards.md`), never the NFT's square. Its measures are the `.cc-*` formulas evaluated at the slab's width, written
  out in `caseGeometry` (its `px` draws the video's finer than it is shown): **a change to the case's CSS changes them there too**, and its corners
  stay one concentric chain from `cardBox` outward (`tests/card-case-picture.test.tsx`). The
  barcode is `caseArt`'s, which `CardCase` re-exports. Whether a word is cased is the server's
  answer (`caseOfWord`, `lib/shop/caseSoon`), never the link's. **Curved ground is one rule:** a
  scene gives its ground's height across the card (`GROUND` in `cardArt/scenes.ts`) and each letter
  is lowered to it and turned to its slope (`wordFootings`); keep a slope under about 12° so hands
  stay joined. **A ground can LIFT letters** (decisions.md #86): on a HOLLOW (`faceParts` `hollow(r)`, the opposite of `dome(r)`: the Zen Garden's rope bridge and the Gondola's deck on `SAG`, the Telephone Wire's cable on `WIRE`) the middle letter is the lowest, on the feet line, and every other letter stands ABOVE the feet line and leans in. So a footing's `drop` is NEGATIVE there, and each renderer writes it signed (`SceneFrame`'s `translateY`, `wordCard`'s, `liveFront`'s `translate`): never clamp a drop at zero, and never clip the letters at the feet line. (`hollow(r)(0)` is `-0`: a test compares a footing with `toBeCloseTo`.) The slope is held under 12° on an eight-letter row for every face but the wire, the tightest curve (a circle of 1,600 units), which is held at the five letters every word has (11.17°). **On a CREST a letter's ground shadow stops at the line its shoes rest on** (decisions.md #81; the owner, 2026-11-28, of Spring: "the shadows shouldn't go above the arc. There's nothing for the shadow to land on."): `CREST_SCENES` (Spring's hill, Outer Space's little world, Winter Hill's hill of snow) is NAMED, never worked out from `GROUND` (a bridge's deck curves too, and its floor runs on behind the feet, so there the shadow stays whole: the Zen Garden and the Gondola are exactly that, and are in no list). **A letter that PERCHES has NO ground shadow at all** (decisions.md #86; `PERCH_SCENES`, today the Telephone Wire; approved with that face, 2026-11-29: "omfg telephone wire is PERFECT... lock it in"): it is the crest's rule taken to its end, since under a wire there is only air. A perch is NAMED too (the two decks are hollows, and keep a whole shadow), and a face is never both a crest and a perch. Only the shadow's lines go: the shoes stay, and the shadow's group stays in the drawing, empty. `tileShapes` `shadowLines(crest, perch)` is the one list (`SHADOW_LINES_CREST`: the four of the seven lines at or below the line the shoes rest on; `SHADOW_LINES_PERCH`: none; which lines are drawn, never a clip; **a perch wins over a crest**), the rig's `TileCharacter` and the server's `OgTile` take them as two props, `crest` and `perch` (two yes-or-no questions, never one name: during a face change both can be true of one card), and the three callers that stand a word on a face each ask `CREST_SCENES.has(scene)` and `PERCH_SCENES.has(scene)`: `SceneFrame`, `app/_og/wordCard`, and `cards/loop/liveFront` (the video). **While a face change is in flight the game asks BOTH faces** (`SceneFrame`: the shadow is a crest's if the new face OR the old one still drawn under it is a crest, and the three upper lines come back only when the change has ended; no timer of its own): the letters stand on the old ground until they have glided, and asked of the new face alone, a change away from Outer Space stood the upper lines in the sky for a quarter of a second. A perch is asked of both faces the same way: in a change TO the wire the shadow goes at once, and in a change AWAY from it each letter stands on the new floor with no shadow until the change ends (540 ms), then has its whole shadow at once. `tests/crest-shadow.test.tsx` holds it. **The card's own light** (`cards/useCardLight`, `.cf-light`/`.sc-lean`) is
  the only motion: a faint band of RULED LINES in moments (decisions.md #58, part 3: see "The cards
  are matte"), and a lean toward a mouse pointer, on the card in
  focus only, never for a hungry word; the lean's transform is written directly with no transition
  while it follows (a transition restarted each frame cost a third of a core). **There is no glare
  under the pointer: the pointer moves the band** (decisions.md #65; see "The cards are matte"). Keep such effects
  faint (the owner: "much more subtle/transparent"). The Today stage walks the player's words with
  ← and → (and swipe and arrow keys; `stageLineup`, staked neediest first, then unstaked), with the
  next three as cards and a My Bag tile. **A hungry word's card: the ink runs low** (decisions.md #61; `toneOf`,
  `.scene-tone` / `.scene-peckish` / `.scene-hungry` in globals.css): the face's art is printed fainter
  over the card's own paper and loses its colour, a little when peckish and most of the way when
  hungry, and feeding eases it back. Only the art: the frame and the ribbon keep their ink, and the
  letters are never covered. **There is no fog** (it was three drifting banks of random noise over
  the scene and the word; starl3xx, 2026-11-27: "fog doesn't feel right anymore"): never lay
  anything over a card to show hunger. **The game only:** a share picture or a video never shows
  hunger ("no hunger states in any share cards"). No noise filter is left in the stylesheet, and a
  test holds that. To see real states in the practice game: CRANE starts peckish, the header's
  "Skip a day" twice makes it hungry, and Feed makes it fed.
  **A face change** (decisions.md #59): a new face comes in over the old one, which is kept under
  it until it is in (`SceneFrame`; which face was showing is worked out WHILE rendering, never in
  an effect, which is one render late: a render with the new face in place and nothing under it). It fades in everywhere but the
  face picker, which passes `change="slide"`: there it slides in over the old face from the side
  it sits on in the picker (`lib/scenes` `swapSide`), each face one still picture moved whole,
  while each letter glides to its place on the new ground (`.cf-stand`). It covers the old face
  and never pushes it: a push slides the ground under still feet. **A face's picture is drawn
  only inside the card's window: the paper border is the card's own ground and the frame is
  line work over it.** So anything that moves a face must clip it to the window with a clip that
  stands still (the slide's keyframes do: `clip-path` as seen from the picture's own place), or
  a dark face shows through the side border. **A letter's stance is written in units of the
  card's width**, so a transition on it must exist only while a face change is in flight
  (`.cf-changing`): always on, it sets the letters drifting on every resize. Its curve is its
  own (`--ease-swap`; the house ease-out is nearly done in a third of its time, so a slide on it
  reads as a jump). `tests/face-change.test.tsx` holds it. **To judge any change that lasts under
  a second from held frames, stall the timer that ends it first**: a held frame takes longer to
  capture than the change lasts, and every frame after the first then shows it finished.
  **A pick is saved** in the browser always, and in table `word_scenes` (migration
  0011, `/api/scenes`, `lib/db/wordScenes.ts`, `lib/sceneSaves.ts`) under a profile session the
  player already has: keyed by the wallet holding the word, writable by any wallet in the session's
  profile account, never prompting a sign-in (`useWordScene`, `useSceneSync` uploads waiting picks);
  the newer pick wins. Dark with profiles; until migration 0011 runs, everything stays in the browser.
