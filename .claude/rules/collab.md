---
paths:
  - "src/lib/sets/**/*"
  - "src/lib/collabLook.ts"
  - "src/components/game/collabLooks.tsx"
  - "src/components/game/collabLooksContext.ts"
  - "src/lib/cardArt/collabSeal.ts"
  - "src/lib/cardArt/collabStock.ts"
  - "src/lib/cardArt/stockParts.ts"
  - "src/components/landing/CollabPage.tsx"
  - "src/components/landing/CollabWordsExplorer.tsx"
  - "src/components/landing/WordSearch.tsx"
  - "src/components/landing/collabPitches.ts"
  - "src/app/collab/**/*"
  - "public/collab/**/*"
  - "public/partners/**/*"
  - "src/app/api/sets/**/*"
  - "tests/collab-*"
  - "scripts/sets-db-check.ts"
  - "src/lib/db/sets.ts"
  - "src/lib/db/schema.ts"
  - "src/components/scenes/SceneFrame.tsx"
  - "src/components/game/MiniTiles.tsx"
  - "src/components/game/LetterTile.tsx"
  - "src/components/game/TileCharacter.tsx"
---

# Collab sets, a collab word's look, and the collab pitch page

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

`/collab/{slug}` is a company's own collab pitch page (`src/components/landing/CollabPage.tsx`, one page a company; decisions.md #69, #93): a page the owner sends to that company, in the landing page's own pieces. **Its card is drawn in a real company's colors as a labeled illustration. The prospective companies are the entries of `components/landing/collabPitches.ts`** (the ONE file that may name an unconfirmed pitch illustration); that file says how to add an entry (the company's own brand guide first: its mark as supplied and only scaled, its colors as the guide writes them, and any rule the card can't keep written down for the owner). Keep the limits (`tests/collab-page.test.tsx` runs over every entry): the label is the figure's first line and every picture's description begins "Illustration only"; a page is noindex, nothing links to it, and it shows no other pitch's card; its title, description, and share picture never name the company, and it gives no canonical address; an entry is values and two files in `public/collab/`, never a set in a database. `/collab` is a passing redirect to the first entry. The route is `force-dynamic` (`app/collab/[partner]/page.tsx`) so it reads live founding-slot counts, opt-in confirmed partner names, and sponsor-held reserved words from Postgres (`app_values` `admin.dictionary.plan` via `loadPitchAvailability`) without committing private commitments or reserved words to this public repo. `WordSearch` searches only the words the game offers (`useOfferedWords`, decisions.md #111), so a held word is never found and a typed one says `heldLine`; `pitchAvailabilityOf` (`lib/admin/dictionaryPlan.ts`) is the one boundary and structurally excludes all `themed` plans, bucket names, and notes. The front is the game's live card (`SceneFrame` with `watch`, so its letters look at the pointer with nothing to press), **standing on Stock (light), the face every word starts on, so a page shows the collab stock card** (decisions.md #87; the owner, 2026-11-29: "make sure the collab pages are updates as well"; both live fronts, the hero's and the words' preview, stood on the Stage before, and `tests/collab-page.test.tsx` holds them to `scene="stock"`). **An entry's note says what the wall does against its company's guide** (a faint wash from one of its colors to the other; stripes that are tones of its colors, not the guide's own values), for the owner to weigh, and a new entry gets that note too. The back is one picture from `/s/{text}/back` with its clear corners filled, made again when the card's back or the Legendary count changes. It says "NFT", allowed in `CollabPage.tsx` because a partner reads it, never a player. The owner's terms are typed in `TERMS` as he gave them; change them only on his word.

- **Public Founding Partners on `/`** (decisions.md #93): confirmed partners who explicitly approve public placement appear in the **Founding Partner** strip right below the 4-stat bar on `/` (`LandingPage.tsx`, official supplied marks in `public/partners/`). **Clanker** (`public/partners/clanker-mark.png`, `#8A63D2` Brand Logo Mark, scaled only, linking to `https://clanker.world`) is Founding Partner #1 and **Doodles** (`public/partners/doodles-mark.png`) is Founding Partner #2; their five-word collab sets stay private in Postgres (`app_values`) until reveal and must never be committed or revealed in public code or copy.


- **Collab sets** (decisions.md #53, built in parts; part 1 is the data): a set is `standard` or
  `collab` (a partner's name and link, two colors, a stamp; exactly five words). A collab's look is
  its identity: a draft's to edit, locked at the reveal (`rules.ts` `IDENTITY_KEYS`,
  `revealProblems`), and **nothing of it reaches a browser before the reveal**, not even that the
  set is a collab. **No unapproved partner, name, logo, or color ever ships in this repository**
  (exceptions: the labeled pitch illustrations in `collabPitches.ts`, decisions.md #69, and
  confirmed public Founding Partners on `/` in `LandingPage.tsx` + `public/partners/`, decisions.md
  #93), and "Test collab" is made only by the owner's button on a test network. **Collab reveals have a
  switch** (`rules.ts` `COLLAB_LIVE`, true since the rarity and the card shipped; false stops every
  collab reveal, by hand and on its date, and leaves drafts editable).
  The stamp is a raster picture in the database (`set_stamps`; PNG or JPEG, never an SVG, and
  typed by its own first bytes both ways); `/api/sets/{id}/stamp` answers only for a revealed set.
  **A set's first day has a rule** (`gate_rule`: every verified player, an allowlist, or a token's
  holders on Base MAINNET): `lib/sets/firstDay.ts` checks it AFTER verification, of the wallet that
  CLAIMS (never the whole profile: a listed wallet would let in every profile it is linked into),
  and it fails closed (unreadable = "try again", never "yes"). **A deploy never waits for a migration:**
  the sets must read and plain sets must save before 0023 has run (`listSets` falls back to
  0021's columns; `insertSet` uses a raw insert, because Drizzle's insert names EVERY column of
  the table). A new column on `word_sets` needs the same care, and `scripts/sets-db-check.ts`
  must pass on a database with and without the newest migration.
- **A collab word's LOOK is chosen by the word, never by its tier** (decisions.md #53, part 3;
  `lib/collabLook.ts`). `collabLooksOf` is the one lookup (word → the two colors, the stamp, the
  partner), and it is the same object as the rarity layer's collab words. In the game the
  components that draw a word (`WordTiles`, `MiniTiles`, `SceneFrame`, `SceneThumb`) look it up by
  the word (`components/game/collabLooks.tsx`), so a new screen needs nothing; a page outside the
  game passes `look` / `collab`. A tile takes the two colors where its tier goes (`TileTier`).
  **The two colors are any two colors: never draw in them as given.** Use `collabFinish` (the
  tint is thinned until the letter reads), `collabCardLook` (the ink is the set's FIRST color, darkened until it reads on
  paper: the last note here), `collabBack` (deepened until cream reads); `tests/collab-look.test.ts` sweeps the color
  cube. A back is drawn by three renderers (the game's CSS, the server's picture, the video's
  shader): a collab's ground is painted in the first two with the same gradient, INTO the server's
  picture, and gets no live material. The stamp stands in a SEAL (`lib/cardArt/collabSeal`: one drawing for the game's CSS and the server's picture). The seal is the card's (a scalloped rim in the frame's ink, a disc of the card's paper); **the mark in it is the partner's picture AS SUPPLIED: only ever scaled, never tinted, blended, or drawn over** (a brand's own rules say so; `tests/collab-card.test.tsx` holds it). A change to the seal raises `CARD_LOOK`, and is drawn first at every width a card shows it with a full-color mark and a one-color one. The server's pictures get the stamp as bytes (`stampDataOf`), never by fetching the stamp
  route. **Every card picture's address names the look (`c`)**, as it names the stage: a reveal
  changes a card without changing the word, and a picture is kept a week. Never give a draft's
  word a different address or cache header (it would tell which words are in a draft).
- **A collab card's ink is its set's FIRST color, and its stock card is a drawing of its own**
  (decisions.md #87; starl3xx, 2026-11-29). **The first-color rule** (`collabCardLook`): "the brand's primary
  color should be the color of the border and ribbon". The frame's border, the ribbon's outline
  and lettering, and the seal's rim take the set's first color (`ink`: darkened only until
  lettering reads on the card's paper, and graphite if it never does). The ribbon's tails
  (`ground`) are a pale shade of the SECOND color ("maybe the tails should take secondary?":
  they do), and the seal's line (`accent`) is the second color too. Until then the ink was the
  DARKER of the two, whichever was typed first, so a brand whose primary is its lighter color got
  its second color as its border. The rule is one function, so it reaches a collab word's card
  on EVERY face, in the game, the server's pictures, the plastic case, the pitch page, and the
  console's preview: never choose a collab card's ink anywhere else. **So the order the two
  colors are typed in decides the border** (the console's Sets tab says so under the two
  fields), and a set typed lighter color first changed its border the day this shipped; the Test
  collab is darker first and did not. The BACK is not under this rule: its field is the first
  color and its border band the second, by order, and its line ink is the lighter of the two
  (`collabBack`). The tile's glow and shade pick by lightness too (`rarityFinish`).
  **The collab stock card** (`lib/cardArt/collabStock`; "i want a modified version of the stock
  card for collabs. the pinstripes one", and of the drawing with the wash, "C1-B is g2g"): a
  collab word's Stock (light) art is the stock card with a PINSTRIPED WALL, under the stock's own
  two-color wash. `scenes.ts` `stock(L)` hands a look that has a second color to
  `collabStock(L)`. It is no `SceneId` and no file in `faces/` (a face is a place, the same for
  every rarity and with no look), and what the two stock drawings share, the plan and the wash
  AS NUMBERS, is in `cardArt/stockParts`, which neither imports back. Kept from the stock card,
  call for call: the plan, the floor, the medallion, and the wash. Gone: the sunburst's rays, and
  the white glow outside the medallion's ring (left whole it bleached the stripes over the first
  and last letters). New: hairlines in the first color's tone and bolder stripes in the second,
  27 units apart and mirrored about the centre line, a pale disc behind the medallion, and a
  dado of two rules at the wall's foot. **It is LOCKED, as the sixteen places are:**
  `tests/collab-stock.test.ts` holds `cardArt("stock", "Legendary", collabCardLook({ a, b }))`
  for eight made-up pairs to the SHA-256 and the length he approved. Never tidy, round, or
  reorder it: a change is his word, with the pins in the same commit. The comments INSIDE the
  picture's markup are part of those bytes (one still says "as on today's card": leave it).
  **The stripes are solved, never typed** (`collabStockInks`): the wash is not one color across
  the wall, so a stripe at one opacity would change strength from the medallion to the corners.
  Each kind is stroked with a gradient of the wash's own shape, its opacity worked out at every
  stop, so it stands at one even strength for ANY two colors: the hairline at 1.68 to 1.75 of
  contrast against the wall, the bolder stripe at 1.9 to 2.15, the dado's rules at no more than
  3.15 and 7.9, and the letters' dark ink still at 10 or more on the wall and 4.9 on a bolder
  stripe. `tests/collab-look.test.ts` holds those bounds over its own pairs, with arithmetic of
  its own; a one-time sweep of 92,590 pairs held every one before the drawing shipped. **So a
  change to the stock's wash, plan, floor, or medallion (`stockParts`, `scenes.ts`) moves the
  collab stock's pins too.** A test pins only made-up pairs: one that needs real ones iterates
  `PITCHES`. The dark stock card with a collab look is as it was (the set's first color where a
  rarity's tint goes). The collab stock is still a pale face (`PALE_SCENES` names `stock`), so
  the card's band of light crosses the wall at the pale strength (`cards.md`).
