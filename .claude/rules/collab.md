---
paths:
  - "src/lib/sets/**/*"
  - "src/lib/collabLook.ts"
  - "src/components/game/collabLooks.tsx"
  - "src/components/game/collabLooksContext.ts"
  - "src/lib/cardArt/collabSeal.ts"
  - "src/components/landing/CollabPage.tsx"
  - "src/components/landing/collabPitches.ts"
  - "src/app/collab/**/*"
  - "public/collab/**/*"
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

`/collab/{slug}` is a company's own collab pitch page (`src/components/landing/CollabPage.tsx`, one page a company; decisions.md #69): a page the owner sends to that company, in the landing page's own pieces. **Its card is drawn in a real company's colors as a labeled illustration. The companies are the entries of `components/landing/collabPitches.ts`, the ONE file that may name one**; that file says how to add an entry (the company's own brand guide first: its mark as supplied and only scaled, its colors as the guide writes them, and any rule the card can't keep written down for the owner). Keep the limits (`tests/collab-page.test.tsx` runs over every entry): the label is the figure's first line and every picture's description begins "Illustration only"; a page is noindex, nothing links to it, and it shows no other company; its title, description, and share picture never name the company, and it gives no canonical address; an entry is values and two files in `public/collab/`, never a set in a database. `/collab` is a passing redirect to the first entry. The front is the game's live card (`SceneFrame` with `watch`, so its letters look at the pointer with nothing to press); the back is one picture from `/s/{text}/back` with its clear corners filled, made again when the card's back or the Legendary count changes. It says "NFT", allowed in `CollabPage.tsx` because a partner reads it, never a player. The owner's terms are typed in `TERMS` as he gave them; change them only on his word. Its dictionary search says only whether a word exists, never who owns or holds it.


- **Collab sets** (decisions.md #53, built in parts; part 1 is the data): a set is `standard` or
  `collab` (a partner's name and link, two colors, a stamp; exactly five words). A collab's look is
  its identity: a draft's to edit, locked at the reveal (`rules.ts` `IDENTITY_KEYS`,
  `revealProblems`), and **nothing of it reaches a browser before the reveal**, not even that the
  set is a collab. **No real partner, name, logo, or color ever ships in this repository**
  (one exception, the owner's: the labeled illustration on `/collab`, decisions.md #69), and
  "Test collab" is made only by the owner's button on a test network. **Collab reveals have a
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
  tint is thinned until the letter reads), `collabCardLook` (the ink is darkened until it reads on
  paper), `collabBack` (deepened until cream reads); `tests/collab-look.test.ts` sweeps the color
  cube. A back is drawn by three renderers (the game's CSS, the server's picture, the video's
  shader): a collab's ground is painted in the first two with the same gradient, INTO the server's
  picture, and gets no live material. The stamp stands in a SEAL (`lib/cardArt/collabSeal`: one drawing for the game's CSS and the server's picture). The seal is the card's (a scalloped rim in the frame's ink, a disc of the card's paper); **the mark in it is the partner's picture AS SUPPLIED: only ever scaled, never tinted, blended, or drawn over** (a brand's own rules say so; `tests/collab-card.test.tsx` holds it). A change to the seal raises `CARD_LOOK`, and is drawn first at every width a card shows it with a full-color mark and a one-color one. The server's pictures get the stamp as bytes (`stampDataOf`), never by fetching the stamp
  route. **Every card picture's address names the look (`c`)**, as it names the stage: a reveal
  changes a card without changing the word, and a picture is kept a week. Never give a draft's
  word a different address or cache header (it would tell which words are in a draft).
