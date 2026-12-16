---
paths:
  - "src/components/cards/**/*"
  - "src/app/video-lab/**/*"
  - "scripts/video-test.mjs"
  - ".github/workflows/video-test.yml"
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
  - "scripts/card-pixel-audit.ts"
  - "scripts/composite-cards.ts"
  - "src/lib/cardArt/collectionArt.ts"
  - "src/app/api/admin/card-studio/render/route.tsx"
  - "src/components/admin/tabs/CardStudioTab.tsx"
  - "src/components/admin/tabs/studioComposite.ts"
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
  - "src/lib/worldSnapshot.ts"
---

# Cards: the matte rule, word cards and their backs, and the share video

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- **Card Pixel-Perfection Law (NON-NEGOTIABLE — decisions.md #99, #100):** The cards *are* the game. Every rendered card — front and back, at every width (`160px` thumbnail/fan to `1200px` share PNG and WebGL share video), across every surface (Today, Bag, Shop, Market, Profile, WordSheet, Plastic Collector Case, FannedDeck, `/s/[text]`, `/w/[id]`, `/collab/[partner]`, OpenSea collection banners, and 3D video) — MUST obey these five pixel invariants:
  1. **Concentric corner geometry (`R_outer = R_inner + Padding`):** Front frame inset `CARD_FRAME_PAD = 13` + outer medallion arc `CARD_MEDALLION_OUTER_R = 13` (inner 3 corners `6`) = `CARD_CORNER_UNITS = 26` (`CARD_CORNER = 26 / 1200 = 2.1667%`). Back plate steps concentrically (`o = 16` → `rx = 10`, hairline `o + 6` → `rx = 4`; field `63` `rx = 8` → field hairline `57` `rx = 14`).
  2. **CSS `border-box` concentricity:** Every bordered card container (`.card-corner`, `.sc-framed .sc-face`, `.tt-card`, `.card-stand::before`, `.sc-open`, `.card-open`, `.cc-card`) computes `border-radius: calc(var(--card-rx) + var(--card-bw)) / calc(var(--card-ry) + var(--card-bw))` so the inner paper corner always stays `2.1667%` and the outer ink edge adds `+ borderWidth`.
  3. **Edge-to-edge card face fill inside bordered `16:9` boxes:** Whenever `.cf` lives inside a `16:9` `border-box` container with a visible border (`.sc-face .cf`, `.cc-card .cf`), it MUST set `position: absolute; inset: 0; height: 100%; aspect-ratio: auto;` so `border-box` never clips `1.75–2.63px` off the bottom cream margin.
  4. **Zero SVG horizontal letterboxing:** Every card-sized SVG drawn inside a bordered CSS box (`SceneFrame.tsx`, `CardBack.tsx`, `FaceDownCard.tsx`) MUST pass `fill = true` (`svgDoc(..., CARD_W, CARD_H, true)`, i.e. `preserveAspectRatio="none"`). Leaving default `xMidYMid meet` adds `+2.5px` extra margin to left/right vs top/bottom because `border-box` makes the inner box ~1.8% wider than `16:9`.
  5. **Ink border ALWAYS outside the `1200 × 675` card face:** Never paint an outline on top of the card face (which eats the cream margin). `.cc-card` puts `border: 2px` on `.cc-card` itself (never `::after`), `wordCard.tsx`, `collectionArt.ts`, and `cardComposite.ts` size outer frames to `w + 2 * bw` × `h + 2 * bw` with `innerR + bw`, and `loopRenderer.ts` expands the WebGL plane by `2 * LOOP_EDGE` with concentric `LOOP_OUTER_CORNER` and paints `uEdge` strictly outside `faceUv`.
  6. **Social & Admin Card Studio exports stay rounded:** Every Typefully, X, or Farcaster graphic (single, 2-up, or 2×2 grid) must show rounded concentric corners (`CARD_CORNER = 26 / 1200`). Compose multi-card grids through `scripts/composite-cards.ts` (`src/lib/cardArt/cardComposite.ts`). Card Studio's standalone `"Bare front"` PNG (`format: "front"`) clips to `CARD_CORNER` with transparent outer corners by default (`clipCorners: true`); only WebGL video textures pass `squareCorners: true` (since `loopRenderer.ts` clips corners in-shader).
  **Mandatory verification before merging any card geometry/CSS/renderer edit:** `tests/card-pixel-audit.test.ts` runs on every `npm test` (rasterizing real front & back SVGs with `sharp` across production sizes), and `npm run cards:audit` (`scripts/card-pixel-audit.ts`) screenshots every card shell in real headless Chromium at 2× DPR to verify `≤ 1px` Top/Bot/Left/Right margin parity and zero 45° corner pinch.

- **The cards are matte** (decisions.md #58; starl3xx, 2026-11-27: "the cards have *reflections* but
  they shouldn't be super *shiny*", in the game, the video, and every picture). A card is paper and
  ink. Light on a card is DRAWN in lines and is quiet; never a soft white wash, a hot spot, or
  glitter, and never a line over a letter. Its references are a playing card's stock and back, and
  banknote engraving. Being built in parts: **the video's light is a veil** (`loopRenderer` `VEIL`
  0.1: it lifts the inks and can't pass the paper; it was white added at 0.55). **The backs are dark engraved plates** (part 2, below under Word cards). **The front's light is a
  ruled band** (part 3; `lib/cardArt/light`, `.cf-light`): a picture of fine leaning lines the size
  of the card STANDS STILL on it, and a soft window crosses the front and shows the part under it.
  The FRONT draws it, under its letters (`SceneFrame`; the card says when through the
  `scenes/cardLit` context, since a front is handed to a card already made): never a line over a
  letter. It is two elements sliding, the window one way and the lines the other by the same
  amount: transforms only, so nothing is painted again as it crosses (never move it by a mask's
  position). **Its strength follows the face** (0.36; `.cf-dark` 0.16; `.cf-pale`, the light
  stock card, 0.79, where a light line shows only by breaking the engraving; a collab word's light
  stock card, the pinstriped collab stock, is under `.cf-pale` too, and held over its wall the band's
  lines break the pinstripes, which look lightly dashed there: quiet, and the owner's to judge, decisions.md #87): a new face joins
  `DARK_SCENES` or `PALE_SCENES` or takes the middle, and is looked at with the band HELD
  (pause both animations with a negative delay; reduced motion removes the band, it does not
  hold it). **Judge a face's class by the largest change to any one pixel as well as by the mean** (decisions.md #86): on the seven faces of 2026-11-29 every face matched its class by the largest pixel, while by the mean Winter Hill and Bedtime were the faintest of all faces and the Zen Garden the faintest of the middle class, each because of a pale part of the picture (snow, pillows, a pale sky) where a light line hardly shows on any face. No class was changed; whether those three want more is the owner's to say. Its ink is the rarity's (`LIGHT_INK`: white, warm for Legendary, for Mythic a
  spectrum printed across the card). Measured against the old white band, made to pass again and
  again: a few points of a core more while it passes, in both engines, and under one point on
  average. **The pointer moves the band, and there is no glare** (decisions.md #65; starl3xx,
  2026-11-27, of 12F and the other open choices: "these are all good"): while a mouse is over the
  card in focus the band stands under it and no timed pass plays; a phone has no pointer, so the
  band passes by itself. Never lay a round or soft white light on a card again. The card finds
  the front's band and writes two transforms to it, once a frame, with no transition while it
  follows (`useCardLight`). **Two things make that free, and both are needed** (WebKit, pointer
  moving all the time: 53% of a core without them, 25% with, and 25% with no band at all): under
  a pointer the two elements are layers of their own, and the card in focus keeps its lines as a
  BITMAP made once at the exact size shown (`scenes/useLinesBitmap`; a vector picture is drawn
  again on every frame its layer moves). **The lines are plain strokes, never a `<pattern>`**
  (`lightStrokes`): WebKit draws a turned pattern upright when a picture is drawn into a bitmap.
  **Anything else that is drawn into a canvas or a bitmap must be compared with its vector
  picture in WebKit first.** **The stock is in EVERY place a card is drawn** (starl3xx, 2026-11-27: "crosshatch isn't in the
  share cards images/videos, either... make sure those are all updated with the latest changes"):
  `lib/cardArt/stock` is its one source. The game's styles hold its tile (`weaveTile`: a test compares
  them character for character, so change the weave in the module and copy the tile into the two
  rules), and the server's pictures of a front (`app/_og/wordCard`) and a back
  (`app/s/[text]/back`) lay its sheet over the card (`weaveSheet`, in card units), under the letters;
  the share video is made of those pictures. **A change to how a card looks is not done until the
  game, the front picture, the back picture, and a real video all show it** (I left the stock out of
  the pictures because they had never carried it; that was wrong). **The stock is a playing card's weave** (part 4; `.cf-tex`, `.cb-tex`): one small picture
  of a diagonal CROSSHATCH, six pixels a repeat, on both sides, and NO random grain (the noise
  filter is gone: it was the one part of the paper that was not drawn). A picture, never a
  slanted gradient. **It must be SEEN at real size:** the first build drew the swatch he chose
  (enlarged three times) at its true size, a third of a pixel at 7%, and he said "i can't see the
  weave on any cards". Each direction is a dark hairline with a light one beside it, so both
  directions show on dark art and on pale paper. **When he approves something from an enlarged
  swatch, show it at real size too before building, and compare the build with what it replaces.** All four parts he chose are built, and
  the open choices are answered (decisions.md #65). **The rule is four sentences, and it is about
  CARDS:** (1) a card is paper and ink: nothing on it is metal, glass, or a gem, and a rarity is
  an ink and a pattern, never a material; (2) light is drawn in lines, and it is quiet: a band of
  fine ruled lines, or the card's own lines in a lighter ink, never a soft white wash over the
  card, and never a line over a letter; (3) no hot spot, no glitter, no moving rainbow; (4) the
  same in the game, the video, and every picture the server draws. **Three things are NOT cards
  and keep what they have:** the letters keep their rarity finishes for now (he decides after
  living with matte cards), the Holographic stage stays foil (earned, rare, and on the letter),
  and the plastic case keeps its shine. A back has no light of its own, Mythic's spectrum is
  printed and never moves, and the "standard" emblem is the emblem with no ring.
  `tests/matte-cards.test.ts` holds what is built.

- **Word cards** (decisions.md #25; `src/components/cards/`): every owned word is a `SceneCard`, its
  front (`SceneFrame`: the word in its scene, in the card's frame) and its story on the back (`CardBack`: an engraved plate in the rarity's inks,
  `lib/cardArt/plate`, with the lettering over it), turned by the corner button. The flip belongs to the word (a host showing another word
  gets its scene), the back mounts on the first turn, and a host holds its scene still while the
  back is up or a sheet covers it. **Only the card in focus moves** (the Today stage, an opened
  word: `WordSheetCard`); the Bag's grid (`BagWordCard`) is still and draws each card only as it
  nears the screen. **At rest the face turned away is `visibility: hidden`** (`.sc:not(.is-flipping)`):
  WebKit kept drawing the back, mirrored, over the front after a turn home. **The turn button is never in the card's 3D space:** `.sc-lean` (which holds the faces and the buttons) is flat and carries the turn's perspective itself; as `preserve-3d` it let the turning card pass in front of the button for part of every turn (`tests/scene-card.test.tsx`). `TileCharacter`'s `still` stops the whole
  character (idle bounce too); lists pass `still`
  (`WordTiles still`), and the Dictionary's 80 rows use flat `MiniTiles` (the rig there made each
  keystroke 2–4× slower). **The back's lettering** (decisions.md #35): the card's number is the
  headline in the card's serif (`cardDigits`; none while unknown), the facts are a ledger (a name in
  Söhne, a row of dots, a value in the serif), and **the game's seal is pressed into the material in
  one ink** behind them (`lib/cardArt/seal.ts`, one picture for the game's back and the server's; its
  lines stop at the eyes, and in one ink the eyeball is ink and the pupil clear with its pie cut:
  the owner's three notes, held by `tests/card-seal.test.ts`). **The holder's picture is stamped on the back** (decisions.md #48; `cards/stamp.ts`, `cards/CardStamp.tsx`, `.cb-stamp`): the player's own picture in ONE INK (the material's line colour) in an engraved ring, beside the number (in the number's own line, so it follows the digits), the top left corner on a card with no number, over the seal on a thumbnail. **The stamp's place follows the back's layout** (`cards/stamp` `stampBox`, `NUMBER_END`, the `.cb-stamp-*` styles): it stands inside the plate's field, and in the video right of the number by a MEASURED end; when the lettering or the number's type moves, move it and measure again (it was left on the lace and on the last digit once: Bugbot on #315). Under 340 px it is smaller and higher; under 296 px it is left off the opened back, since nothing fits beside the number. "Show my picture on my cards" in the profile turns it off, and the choice is kept on the device (`useCardStamp`): only the player's own browser ever draws a stamp, so no server holds the choice and none fetches a picture. The video draws it onto the back's picture itself (`makeLoop`, `stampedBack`). **One back at every size**
  (decisions.md #37; globals.css `.cb`, by container width): two columns (the rarity over the
  number, "One of one", the count, the rack; the ledger) with a line along the bottom, all of it from
  470 px; the first four facts under 470 px (an opened card's `CardMore` lists the rest: keep the two
  widths equal, `tests/scene-card.test.tsx`); a thumbnail (`mini`) is the left column alone. The
  server's back picture is laid out the same. **Both pictures of a card carry `CARD_LOOK` in their
  address** (`showcaseBackPath` too: the video drew a cached old back without it). **When a proposal
  is approved, build from its own CSS and compare the two at every size before merging** (#35 kept the
  old skeleton and didn't match). The back's facts are `lib/cardFacts.ts` (pure, tested) via
  `useCardFacts`: unknown is a dash, never "you" or "never"; the card number (`#0001`) is the order
  words were first claimed (`madeOrder`, served as `/api/world`'s `numbers`), never A to Z; "Found by" and "Yours since" read
  `/api/words/story` (the word's own Claimed and Transfer logs, staking's moves left out) only
  while a back shows; practice words carry `OwnedWord.since`. The Bag opens on Words; the Showcase
  screen is gone (Share and Face sit under an opened card; badges moved to the profile; a scene
  picked from an opened word returns to it). **A back is an engraved plate** (decisions.md #58, part 2; `lib/cardArt/plate` `backPlate`, through
  `cards/material` `materialPlate` / `collabPlate`): one still picture set on `.cb-mat`, in the rarity's
  inks (a collab set's two colors: the field in one, the border in the other, flat). A rarity is told
  by its INKS (Mythic's is blended along the card, a banknote's "rainbow printing", which is printed
  and never moves). **There are two borders and only two:** Common's plain rules, and ONE border of
  lace on every other back (starl3xx, 2026-11-27: "the 'border of lace' on uncommon and rare should
  be the border on the back of every one but common"; the first plates gave each rarity engraving
  of its own, with filigree corners for Legendary and Mythic). Never give a rarity a border, or
  any other shape, of its own on a back: he made the emblem standard the same day. **The game's emblem is the
  same on every rarity, and nothing is drawn round it** (starl3xx, 2026-11-27, of the rings the first
  plates turned round the seal for Rare and up: "I don't like the Lexigotchi emblem on the back
  getting more rings for more rarity... that should look the same on all rarities, standard"): never
  mark a rarity on, in, or around the emblem. **It replaced the backs' materials and their live WebGL drawing**
  (#25, #26: satin, foil, gold, a gem, a light under the pointer, a tilt prompt on iPhone): all of
  that code is gone, and nothing on a back moves or asks a phone for anything. The lettering and the
  seal are laid out BY THE PLATE'S MEASURES (`PLATE_BORDER`, `PLATE_SEAL`), in three places that a
  test holds equal: the styles (`.cb-body`, `.cb-foot`, `.cb-seal`), the server's picture
  (`app/s/[text]/back`), and the plate itself. **A picture that is a box's WHOLE GROUND is made with `svgDoc(…, true)`** (it is stretched to its box: a card's face is a little wider than 16:9, and a plate that kept its shape left 2 px of the ground bare down each side of a collab back). **A line on a plate is never finer than about a pixel
  where it is shown** (a 7-unit ruled ground smeared into "brushed metal" in the video; 11 at 1.5
  holds). The face-down jackpot card wears Common's plate. A back under 470 px shows four
  stats; an opened card lists the rest under it (`CardMore`). **The share loop** (decisions.md #27;
  `cards/loop/`, `cards/ShareVideo.tsx`): Share → "Make a video of the card" draws six seconds of the
  card turning (OGL; its back is `/s/<word>/back`, ONE Satori picture: the back's plate with its words
  on it: no "you", nothing from the query) **The video's letters are alive** (decisions.md #48; `loop/liveFront.tsx`, `loop/score.ts`): the front is put together again for every frame from the server's picture of the card WITHOUT its letters (`showcaseStagePath`, `?face=1&letters=0`) and the game's own rig, drawn once as one drawing (`flat still`) and cut into its layers by name (`data-layer`), each kept as a picture. The life is WRITTEN in `score.ts`, never random or clocked: every motion's time divides the six seconds, and nothing is scored while the front faces away. **A piece is a picture of its own** (`pieceOf`): it carries the drawing's definitions (a paint that points at another layer's gradient draws nothing alone: the Holographic rings), names its font outright, and takes nothing from the page; `tests/living-video.test.tsx` checks every rarity, stage, and case, and lists the classes a piece may carry, so sort a new class in the rig's drawing there. The front's letters wear the stage the GAME shows (which reads the chain); the back's picture reads the chain itself, so the back may say less (practice, a failed read), never something else. If the living front can't be drawn (a piece or the font inside it doesn't load), the still picture is used: a video is always made. **The back's picture says what the game's back says about the WORD** (decisions.md #48; `lib/backPicture` words it, `lib/backPictureFacts` reads it from the chain, the prices, and the shared world in `lib/worldSnapshot`): "Held since" for "Yours since", no earned amount, no "Staked", and a fact that can't be read is left out. It takes the world with `worldSoon`: a kept one up to a quarter of an hour old at once (a scan takes longer than a picture can wait), never `worldNow`, which waits for the scan. and encodes it in the
  browser (WebCodecs H.264 + `mp4-muxer`, deprecated but 9 kB: swap in `makeLoop.ts` only). It
  makes its own WebGL context and loses it after; OGL and the muxer load on the tap.
  Two taps (make, then share or save), offered only where the file can leave; the preview plays
  twice (`tests/share-loop.test.ts` fails on a looping `<video>`); the game's lockup in the corner of every frame, its eyes on the video's written score (`score.ts` `markEyes`; the name in type if its pictures fail to load). **The card turns in front of the engraved table, light or dark, as the player chooses** (decisions.md #83; `lib/cardArt/videoGround`, ShareVideo's "Video background"): the LINK PICTURE'S OWN drawing (`table.ts` `tableArt`, one function for both), scaled to the video's card (`loop/camera` `restingCardWidth`) so its circles and rays run past the frame's edges. Never fit it to the frame: the owner turned down ovals "squashed to fit". Quieter than the link picture (0.19 on paper, 0.32 on pewter, his "quieter on both"); dark is pewter, with a deeper shadow (`SHADOW_DARK`) and the lockup's dark-ground drawing. It is one still picture drawn behind each frame pixel for pixel (`GROUND_VERT`), never a plane in the scene. The choice is kept per browser and starts on Light. **The same choice is Save image's** (decisions.md #84; `cards/GroundChooser`, "Background", above Save image and the video, one choice for both): a saved picture names it in its address (`ground`), and a link's picture lies on the dark one (`LINK_GROUND`), so every dark picture matches. The NFT's pictures keep the navy table. **A cased word's video turns in its case** (decisions.md #110; `loop/caseSlab`, which `attachLoop` puts in the card's place when given a `slab`): a solid slab, its two faces the server's pictures at `caseVideoGeometry`'s size (`?face=1&letters=0&case=1&k=…` and `back?case=1&k=…`), and a side all the way round. The server draws the case only where it says the word is in one, else the bare card's very picture, and `makeLoop` knows each face by its SIZE: the case's video only when both came back as the case, else the bare card's, the other face asked for again bare. The letters stand on the card in the well (`caseCardFace`, `liveFront`'s `slab`, `wordLayout(n, k)` as `wordCard` does), the stamp too, and the plastic's streak of light is the shader's pass over them. **Keep every line of the bare card's path as it is**: a word in no case must make the same video, frame for frame. Check a change to the loop with real frames: render the pictures through the routes' own `GET` with the reads stubbed (a vitest file), bundle the real `makeLoop` with esbuild into a page that serves them, and in headless Chromium (`--use-angle=metal`) keep frames as a spy on `VideoEncoder.encode` gets them. They are the same bytes run after run, so compare the bare video's with main's byte for byte.
  **The video test** (decisions.md #131): `/video-lab?w=<word>` runs the real `makeLoop` on a word's
  pictures and writes `window.__videoLab` (the WebGL renderer, every H.264 profile's answer, the
  chosen one, the time); `scripts/video-test.mjs` drives it in headless Chrome and Chromium, and
  `.github/workflows/video-test.yml` runs that on a GitHub runner (a pull request that touches
  `cards/loop/` or `cards/live/` runs it too). On a Mac both browsers made the 1080p video
  (Chrome 12.2 s, Chromium 5.7 s, 6.7 MB, H.264 Baseline, 180 frames); on the runner, with no
  GPU, both did too in about 40 s. **The X post's video is the lab's `x=1` mode** (decisions.md
  #132, `shares.md`): the tier and the stage from the X job, and the pictures asked for with
  `x=1`, which read every fact whole or answer 503 (the back names no player). Keep the player's
  own video's pictures as they are: `x=1` changes nothing without the flag.
