---
paths:
  - "src/app/_og/revealPicture.tsx"
  - "src/lib/revealPicture.ts"
  - "src/lib/videoRun.ts"
  - ".github/workflows/reveal-video.yml"
  - "src/lib/showcase.ts"
  - "src/app/s/**/*"
  - "src/app/e/**/*"
  - "src/lib/earningsShare.ts"
  - "src/lib/earningsShareToken.ts"
  - "src/lib/rewards/**/*"
  - "src/lib/site.ts"
  - "src/app/embed-image/**/*"
  - "src/app/icon-image/**/*"
  - "src/app/.well-known/**/*"
  - "src/app/layout.tsx"
  - "src/app/play/**/*"
  - "src/app/page.tsx"
  - "src/components/game/useShare.ts"
  - "src/app/_og/**/*"
  - "src/lib/cardArt/docsCard.ts"
  - "src/lib/cardArt/ico.ts"
  - "src/lib/cardArt/table.ts"
  - "docs-site/docs.json"
  - "tests/showcase*"
  - "tests/earnings-share*"
  - "tests/site-card*"
  - "tests/link-titles*"
  - "tests/preview-tags*"
  - "tests/docs-card*"
  - "tests/favicon*"
  - "tests/card-picture*"
  - "src/components/cards/WordSheetCard.tsx"
  - "src/lib/onchain/cardLevel.ts"
  - "src/lib/onchain/cardNumbers.ts"
  - "public/fonts/**/*"
  - "docs-site/images/docs-card-*"
  - "next.config.mjs"
  - "src/lib/typefully.ts"
  - "src/lib/xPosts.ts"
  - "src/app/api/cron/x-posts/**/*"
  - "tests/x-posts*"
  - "src/lib/cardArt/cardComposite.ts"
  - "scripts/composite-cards.ts"
  - "src/app/api/admin/card-studio/render/route.tsx"
  - "src/components/admin/tabs/CardStudioTab.tsx"
  - "src/components/admin/tabs/studioComposite.ts"
  - "tests/card-composite*"
---

# Shares and link pictures: word shares, the earnings share, the X account, and the site's link card

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- `src/lib/showcase.ts` + `src/app/s/[text]/` → **Word shares, X first** (decisions.md #13; still named "showcase" in the code, though the Showcase screen folded into the word cards): a
  share links to `/s/<word>?scene=<id>` (the case in the path is each tile's case), whose `og:image`
  is `/s/<word>/card`: the word's card on the share video's dark table, pewter and quiet (decisions.md #84; `lib/cardArt/videoGround` `GROUND_INK`, `LINK_GROUND`; a SAVED picture, `?saved=1`, lies on the player's choice, `&ground=light|dark`, dark when the address names none; the NFT's square keeps the navy `NAVY_TABLE`) (1200×630 for X; `?ratio=3x2` for the
  `fc:miniapp` embed; `?face=1` is the card's front alone, 1200×675, which the share video turns
  over). **A link with no `scene` means the Stage** (`LINK_DEFAULT_SCENE`: links made before the stock
  card existed are posted for good), so every other scene is named in its link, the stock card too
  (`parseLinkScene`). The ribbon's number on the picture is the chain's (`lib/onchain/cardNumbers`),
  never the link's. **The letters on every picture wear the word's gilding, and the stage is the chain's too** (decisions.md #48; `lib/onchain/cardLevel`). A link and every picture's address name the stage (`g`), only so that they change when the stage does (X and Farcaster keep a picture by its address for good): nothing in the query is drawn, and `cardPictureCache` keeps a picture for long only when its address names the stage it shows. Pass the stage to `showcaseUrl` / `showcaseCardPath` / `showcaseFacePath` / `showcaseBackPath` wherever the game knows it. Its lettering is the card's serif, Source Serif 4, as in the game (`public/fonts/sourceserif4-bold.ttf`, SIL Open Font License beside it):
  the server has no fonts, so each picture route loads that file. **A word in its Collector's case is pictured in it**
  (decisions.md #110), and the link's and the saved picture's addresses name the day it went in
  (`k`, UTC yyyymmdd, `caseDayOf`), as `g` names the stage: only compared, never drawn (the server
  reads the case itself, `lib/shop/caseSoon`), and a picture is kept long only when its address
  names the case it shows. Pass the game's case day to `showcaseUrl` and `showcaseCardPath`
  wherever the game shows the word cased (`WordSheetCard`'s `ShareWord`, and the video's share
  text through its `link`), and to `showcaseFacePath`, `showcaseStagePath`, and `showcaseBackPath`
  for the video's own pictures, which then ask for the case (`case=1`; `cards.md`). The Telegram pictures name none: a cased word's picture there is drawn
  cased and kept for minutes. **Only the player's
  own words** (decisions.md #15): the page and card draw dictionary words only (`parseShowcase`), plus
  `HOUSE_CARDS` (the Telegram HEYOO welcome); anything else is a 404, so a link can't put free text
  on the game's card. **Raise `CARD_LOOK` (lib/showcase.ts) whenever the card picture's look changes**
  (the letters, a scene, the frame): it is the `v` in every card picture's address, and the picture
  is cached for a day in browsers, a week at the edge, and for good by X and Farcaster. Without it
  the share video drew the old letters for a day after #215. **X's composer shows no card for a link X hasn't read yet** (tested 2026-11-24:
  a never-posted link with a fast static image showed none either; a second paste later did). It is
  not our card's speed, so Share (under an opened word's card, `cards/WordSheetCard.tsx`) says "X adds the picture once it reads the link."
  **Copy link stands beside Post on X** (`game/CopyLink.tsx`; starl3xx, 2026-11-30: "In case they just
  want to share the URL"), on a word's share, the earnings share, and `CelebrateSheet` (freshly
  claimed and Market-bought words), and copies the SAME link the post carries; where the clipboard
  is refused it shows the link in a box. Cast wears the Farcaster arch (`FarcasterArch`), never the
  share icon. Rare pulls on `MailSheet` offer `Cast` + `Save image` (`/l/<id>/card?look=LETTER_LOOK`,
  using zero-import `lib/letterLook.ts` so `dictionary.ts` never enters the browser bundle) and stay
  Farcaster-only for X until letters have a dedicated share page with `og:image`. **`/s/<word>`
  share pages and the `/` card playground show live availability** (`lib/wordAvailabilityServer.ts`,
  `GET /api/dictionary/word?w=<WORD>&live=1`): live `Words.exists` + warm world/Market snapshots
  with collector `/c/<account>` links, Grail scarcity facts, context-aware `/play?word=<WORD>` CTAs
  (handled by `GoHost`), `CreativeWork` + `BreadcrumbList` JSON-LD for claimed words, and an inline
  `WordAvailabilityChecker` on `/s/<word>`. Held-back words are checked first and never leak live
  availability or rarity. **Save
  image** (`useSaveImage` in `useShare.ts`, the same-origin `showcaseCardPath`) keeps the X card: the
  share sheet on phones (bytes fetched ahead, since iOS opens the sheet only from the tap itself), a
  download on computers, the browser (press and hold) in a host with no share sheet.

- **"Your earnings" shares like a word** (decisions.md #38; `lib/earningsShare.ts` pure,
  `lib/earningsShareToken.ts` server, `lib/rewards/share.ts`, `app/e/[token]/`): the Earnings sheet's
  Share posts `/e/<token>`, whose picture is the player's top word's card beside a tag with what
  their words have earned. **Every amount on that picture comes from the token,** a snapshot
  `/api/rewards/earnings` signs (for the first wallet's account only, and only above zero). Never add an
  amount, a name, or free text to that link's query: the word (`w`), its scene, and `tz` are the only
  unsigned parts, and cosmetic. The picture route reads no chain and no database. The key is
  `EARNINGS_SHARE_SECRET`, else derived from `PROFILE_SESSION_SECRET` (a read accepts either, so a
  posted link outlives the first; rotating the session secret ends the links it signed); with
  neither there is no Share. "test $WORD" on a test network, no Share in practice. **The token
  (version 2) also signs each named word's ascension stage and what the total was worth**
  (`usdCentsOf`: US cents at a LIVE, recent price; none on a test network): the pictured word wears
  its gilding at that stage, and the tag says "about $X" (the owner, 2026-11-26; the post's words
  still say no dollars). Neither is ever the link's, and the picture still reads no chain: X keeps
  what it fetches for good, so a read that timed out would leave it ungilded for ever. A version 1
  token still reads and draws without either. The tag is lettered as the card's back is: names in
  Söhne, figures in the card's serif, a WORD never in the serif. Raise
  `EARNINGS_CARD_LOOK` when the picture's own look changes (its address also carries `CARD_LOOK`). A word's card is drawn by
  `app/_og/wordCard.tsx` for both pictures: change the card there, once.

- **The game's X account is [@lexigotchi](https://x.com/lexigotchi)** (`X_HANDLE`/`X_URL` in `site.ts`): the
  landing footer, the docs footer, More, and `twitter:site` point at it. Posts go out through
  **Typefully social set 372033**, never the X API, and only with starl3xx's go-ahead for each post,
  but for two that post by themselves (decisions.md #127): **the daily reveal and a Mythic word**
  (`/api/cron/x-posts` every five minutes, `lib/xPosts` for the words, `lib/typefully` for the API,
  `TYPEFULLY_API_KEY` in Production only, `X_POSTS=off` to mute). They keep the Telegram posts'
  guards (production only, a send-once mark claimed last, a refusal gives it back), name no player
  ("A player held it": no player data goes to Typefully), never name a held word, fit X's 280
  (`xLength`: the bounty's line goes first), and on a test network say "test $WORD" and end on
  `TESTNET_LINE`. **The reveal's picture is drawn in the job** (decisions.md #130;
  `app/_og/revealPicture`, its words `lib/revealPicture`): the stock card beside a tag with the day
  and the jackpot, 1920 by 1080, never served at an address (one would let anyone put any amount
  on the game's picture); a held-back day's card lies face down (`faceDownCard`: no word, no
  rarity). Every fact on the card is read whole or the post waits a run (`RevealFactsUnread`: X
  keeps a post for good, so never a guess). The job's function ships the fonts (`outputFileTracingIncludes`). If it can't be drawn,
  the saved card goes up instead (`showcaseCardUrl(…, saved)`, about 1 MB), as it does for a Mythic
  word. Upload BYTES to Typefully, never a Blob: fetch sends a Blob's type as a Content-Type, which
  breaks the upload address's signature. **Every automated post keeps its native media on Tweet 1
  and attaches a self-reply (`posts[1]`, `shareCardReply`)** carrying the word's clickable
  share card link (`/s/<word>?scene=<face>`, or `/play` on a held-back reveal day, never naming a
  held word), so Tweet 1 keeps native-media reach and the floating X popup (`xFeed.ts`, which reads
  `posts[0]`) stays clean while readers on X still get a direct tap into the word. **A post with a link is scheduled 90 seconds ahead, never
  sent "now"** (`publishPost`, `LINK_LEAD_MS`): X's rules make Typefully refuse a link in a post sent
  "now" (403; it stopped six Mythic posts on launch night, #650), and refuse any `reply_to_url`. If
  the scheduled one is refused, the post goes at once without its link; if it fails when it is due,
  a later run sends it again without it (`resendWithoutLinks`; again at the next run after a plain no). Never send a link "now".
  **The reveal carries the share video when it can** (decisions.md #132; `lib/videoRun`,
  `.github/workflows/reveal-video.yml`): the job reads the card's facts whole, dispatches the
  "Reveal video" run (the word, the day, the tier, the stage), and waits up to 20 minutes for its
  MP4, made in the runner's headless Chrome from the live site's `/video-lab?…&x=1`. Every picture
  it asks for with `x=1` reads its facts whole or answers 503, and the back's "Found by" is left
  out. Anything that goes wrong posts the picture instead, and a post X refuses with the video goes
  again at once with its picture. Trust only the dispatched run on main titled with the day, never
  an artifact by its name (a pull request's run can make one). Never dispatch a held-back day: a
  run is public. `GITHUB_VIDEO_TOKEN` (Production only, Actions read and write on this repository)
  turns it on; without it, the picture.
  **Every X share tags @lexigotchi and carries a card of what's shared** (starl3xx, 2026-11-24): the
  text names `@lexigotchi` (`showcaseXText`; `xIntentUrl` appends it to any text that doesn't, and a
  test holds it), and the shared `url` is a page whose og:image pictures the thing (a showcase's own
  letter card at `/s/<letters>/card`), never just the generic game card. Cast text never says
  "@lexigotchi" (on Farcaster that's someone else). A share with no card of its own (a Market listing has none yet) stays
  Farcaster-only until it gets one.
  **Every card in a Typefully, X, or Farcaster graphic MUST have rounded corners** (starl3xx,
  2026-12-14): never paste raw square 90° bare card PNGs onto a canvas. Any multi-card social
  graphic (2-up side-by-side or 2×2 four-card grid on `1920×1080`) MUST be built through
  `scripts/composite-cards.ts` (`src/lib/cardArt/cardComposite.ts`), which clips every card to
  `CARD_CORNER` (`26 / 1200`) and wraps it in the concentric `CARD_EDGE` border and `CARD_SHADOW`
  offset shadow. Admin Card Studio's standalone `"Bare front"` export (`format: "front"`, both
  server Satori and client `studioComposite.ts`) clips its corners concentrically with transparent
  outer pixels by default (matching `"Card back"`); only the WebGL 3D video pipeline passes
  `squareCorners: true` because `loopRenderer.ts` clips `LOOP_CORNER` in its fragment shader.
  **Visually verify every Typefully / X / Farcaster attachment against its copy before scheduling
  or publishing** (starl3xx, 2026-12-16): never trust a filename, `alt_text`, or recycled
  `media_id` without opening and inspecting the actual rendered pixels. Every visual claim in the
  post copy MUST appear in the attached media: (1) **ascension & finish** — a Holographic post
  MUST show a `gild = 5` card (iridescent rainbow rings, 5 diamonds, laurel crowns), never a
  `gild = 0` card, and Gilded 1–4 posts must match their exact stage; (2) **named faces &
  comparisons** — if copy names two card faces (e.g., Night Rooftop + Synthwave) or a contrast
  (lowercase vs. UPPERCASE, front vs. back), compose both via `scripts/composite-cards.ts`, and
  if copy celebrates a specific face (e.g., Holidays 2026), show that face; (3) **network & copy
  hygiene** — never attach a Base Sepolia testnet screenshot to a mainnet draft (leave
  `media_ids: []` until a live mainnet screenshot is ready), and avoid screenshots containing
  banned house copy (`NFT`, `yield`, `fed`, `scene`); (4) **concentric rounded corners** on every
  card.
  **Promo & Typefully video design language and X voice** (starl3xx, 2026-12-22): apply across all
  future Lexigotchi promo videos, Remotion cuts, and Typefully/X social videos:
  (1) **Real game art & honest mechanics** — use the game’s own `TileCharacter` rig, Satori card
  fronts (`wordCard`), `FaceDownCard`, envelope (`lib/cardArt/mail`), and lockup
  (`lib/cardArt/logo`); step visibly through all ascension stages (`UPPERCASE` -> `Gilded 1-4` ->
  `Holographic`) when showing ascension, show real examples across all five rarities (`Common`,
  `Uncommon`, `Rare`, `Legendary`, `Mythic`) when introducing rarity, and never show unlaunched
  features or held partner/themed set words;
  (2) **Typography, color & brand marks** — no trailing periods at the end of caption lines or
  social paragraphs; **never render Söhne’s square dots/bullets/periods** — render ALL ellipses
  (`...`), middle dots/bullets (`·`, `•`), and periods (`.`, including domain dots like
  `lexigotchi.fun`) as crisp round SVG circles (`<circle>`); highlight `$WORD` in Lexigotchi
  display gold (`#b07d20`, `gold.deep`) wherever it appears in captions; pair `Base` on end cards
  with the official Base Blue (`#0000ff`) rounded square mark; style CTA `lexigotchi.fun` pills in
  Lexigotchi candy red (`#bd3d35`, `candy.deep`) with cream text (`#fbf4e3`), crisp ink border
  (`#1b1714`), and hard cel offset shadow; **concentric card corners in every video** — always build
  video card fronts from the live repo’s concentric corner geometry (`CARD_CORNER = 26 / 1200`,
  `CARD_MEDALLION_OUTER_R = 13`, never stale `0.026` snapshots) and wrap every card in a full
  `#1b1714` outer ink border with `outerR = innerR + bw` matching `.card-stand`’s `--card-r` on all
  four corners; align any card highlight outlines concentrically to the card’s exact `(w, h)` box
  with equal padding on all four sides and clean spacing between adjacent cards;
  (3) **Sound & mastering** — use real in-game `public/sfx/` sounds transient-aligned to visual
  frames (high-passed at 60 Hz) over a beat-locked, zero-vocal instrumental groove (no vocal/choir
  stabs in music, and avoid overusing `mail/rare.mp3` or `ascend/holo.mp3` choir swells in promo
  cuts — reach for `ascend/gilded.mp3`, `roll/win.mp3`, `word/claim.mp3`, and `word/wake.mp3`
  instead), start standalone cutdowns on a recognizable beat-locked groove entry (e.g. Option B
  `music2-b.mp3` bass pickup `4.04s` / beat-8 drop `4.55s`, never mid-chord past the drop),
  extend/resolve on 4-beat bar boundaries with no sidechain ducks, and master to `-14 LUFS` /
  `-1 dBTP` (H.264 High `yuv420p` BT.709, AAC 192 kbps 48 kHz stereo, `+faststart`). Whenever a
  visual or audio fix lands, apply and visually verify it across all cutdowns and upcoming
  Typefully drafts, not just the hero cut;
  (4) **X / Typefully copy voice** — `👀` is Lexigotchi’s signature emoji (light emojis and `✦`
  bullets are welcome), no trailing periods at the end of lines/paragraphs, zero em dashes, curly
  apostrophes (`’`), and on launch/pillar threads keep the hero video on Tweet 1 only;
  (5) **Typefully API upload & draft-status safety** — when PUTting media bytes to Typefully’s
  presigned `upload_url`, send zero `Content-Type` header (`curl -fsS -X PUT -T <file> <url>` or
  raw bytes — Python `urllib.request` injects `application/x-www-form-urlencoded` and gets `403`,
  same as JS `Blob`). When `PATCH`ing an existing draft, only include `publish_at` when
  `cur.status === "scheduled"`; passing `scheduled_date` on a `"planned"` draft silently promotes
  it to `"scheduled"`.

- `src/lib/site.ts` → mini-app manifest + `fc:miniapp` embed (served at `/.well-known/farcaster.json`,
  `/embed-image`, `/icon-image`). Identity/keys via env (`NEXT_PUBLIC_NEYNAR_CLIENT_ID`, `NEYNAR_API_KEY`).
  **The game's own link picture is asked for by an address that names its look**
  (`SITE_CARD_LOOK`, the `v` in `/embed-image?v=2`; `SITE_CARD_PATH` / `SITE_CARD_URL` /
  `SITE_CARD_IMAGE` are the only spellings): it is the picture of every link with none of its own
  (the landing page, `/play`, the collab pitch, a 404). **Raise `SITE_CARD_LOOK` whenever that
  picture changes**, as `CARD_LOOK` is raised for a word's card: X, Farcaster, and Telegram keep a
  picture by its address for good. It became the lockup on 2026-11-27 at the address it had since
  June, and a day later a link to a NEW page still drew June's four LEXI letters in Telegram
  (starl3xx, 2026-11-28: "some of them are out of date"). `tests/site-card.test.ts` fails when the
  picture's source changes and the number doesn't. A new address reaches a kept copy only when
  the app reads the PAGE again: Telegram keeps a page's preview too (its @WebpageBot asks it to
  read a link again), and a post already made on X or Farcaster keeps its old picture. The
  manifest's icon (`/icon-image`) has no number: it is served to be checked again each time
  (`max-age=0`), and a manifest address is not changed without the validator at hand.
  **What a link says of its page** (decisions.md #74; `tests/link-titles.test.ts`): a word's link
  is titled by `showcaseTitle` ("CRANE · a word on Lexigotchi"; never "showcase", a screen that is
  gone); `/play` names its own title and address; the operator console and the tile lab give no
  preview (`openGraph: null`, `twitter: null`). **A page's `openGraph` replaces the root layout's
  whole**, and a page with none takes the layout's whole (the landing page's title and address):
  a new page that should preview as itself names its title, its address, `siteName`, and
  `SITE_CARD_IMAGE`.
  **The player docs have one link picture of their own** (decisions.md #74, 3B;
  `lib/cardArt/docsCard`, `docs-site/images/docs-card-2.png`, named by `seo.metatags` in
  docs.json): paper, the lockup, and "Docs" on an ink pill, made by `npm run brand:art`. Its
  look's number is in its NAME: to change the picture, raise `DOCS_CARD_LOOK`, run the script,
  and docs.json follows by `tests/docs-card.test.ts`. Never put new bytes in a shipped file.
  **`/favicon.ico` is a file in `public/`** (decisions.md #74, 6A; `lib/cardArt/ico`, made by
  `npm run brand:art`): for readers that ask for that address by habit. Never add a favicon to
  the app folder: there it is a route of its own, with its own tag.

- **`htmlLimitedBots: /.*/` in next.config.mjs is load-bearing** (decisions.md #71). Without it
  Next writes a slow page's preview tags (`og:image`, `fc:miniapp`) at the END of the body for
  every visitor but the robots it knows by name, and a claimed word's share page is slow (it reads
  the chain). To check it, make the metadata slow first: a local build reads fast and shows the
  tags in the head either way. `tests/preview-tags.test.ts` holds the switch.
