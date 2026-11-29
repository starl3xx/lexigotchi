---
paths:
  - "src/lib/cardArt/logo.ts"
  - "src/lib/cardArt/seal.ts"
  - "src/components/brand/**/*"
  - "src/components/game/motionPrefs.ts"
  - "scripts/brand-art.tsx"
  - "public/brand/**/*"
  - "public/icon*"
  - "docs/brand/**/*"
  - "docs/icon/**/*"
  - "docs-site/logo/**/*"
  - "docs-site/favicon.png"
  - "src/app/embed-image/**/*"
  - "tests/lockup*"
  - "tests/logo*"
---

# The lockup and the logos

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- **The lockup** (decisions.md #56; `lib/cardArt/logo` `lockup`, `components/brand/Lockup.tsx`): A's
  tile standing where the name's L would, then EXIGOTCHI, as outlines (no font). **No seal in a
  lockup** (starl3xx, 2026-11-27). It is ALIVE where it is drawn live (the rail, the phone header,
  the intro, pre-launch, the landing header; the landing footer is still, and so is the game's own
  while the intro is up: one living mark at a time): the eyes blink and glance in MOMENTS from one timer (a class on the drawing for a moment,
  `.lk` in globals.css), never a loop inside the drawing, and never for a lockup nobody sees, under
  reduced motion, or on a low-power device. A blink is the letters' own swap of two drawings.
  **Each drawing on a page has its own ids** (`prefix`): the rail's and the header's are both in the
  page, and a gradient named twice can resolve to the hidden one and paint nothing. **The phone
  header's lockup gives way** (down to 91 px wide, the old plain name's width, and under 360 px to
  its tile alone, cut from the same drawing; under 390 px in the practice game): at full size it
  pushed the profile button off a 390 px screen, so check the header at 320 to 424 px after
  touching it, in the practice game (its header is the fullest) AND the testnet game.

  **The eyes never invert** (the same
  day): on any ground an eye is a light eyeball with a dark pupil, so one ink has a drawing for a
  light ground and one for a dark ground, and what is clear is CUT OUT with a mask, never painted
  in a ground's colour. Where a mark must be square, use A. `tests/lockup.test.tsx` holds it.
  **It is also everywhere the name was set in type** (part 2; `tests/lockup-everywhere.test.ts`): the
  share video's corner (four still pictures, `lockup({ pose })`, picked by `score.ts` `markEyes`; on the video's dark background, the dark-ground drawing: decisions.md #83),
  a SAVED picture's corner (`cornerMark`; a link card still carries no name), the game's link
  picture (`/embed-image`: the lockup alone, since under the LEXI letters the L tile showed twice),
  the emails' header (a picture, see the email notes), the docs' logo (`docs-site/logo`, still
  files), and the four pages a player lands on outside the game (part 3): a word's share page and
  the earnings page (alive, at their head, linking home), the page after linking X and the
  unsubscribe page (still, `lockupTag`: they are strings and run no script). `Lockup` asks the two
  motion hooks from `components/game/motionPrefs.ts`, never from the letter rig, so a page that
  draws no letters stays light. The operator console's heading and the repository's README carry
  it too. `docs/brand/README.md` lists every place: keep that list true. `npm run brand:art` makes the email's picture and the docs' files too. **A file is never
  alive:** no looping SVG, no animated picture in email, unless the owner asks and it can be checked.
  A new place that names the game draws the lockup: never set LEXIGOTCHI in type again.
- **The logos** (decisions.md #40): **A** is the primary logo and the app icon (the tile on paper,
  with the letters' eyes); **B** is the seal (a gilded tile on engraved blue; in one ink it is pressed
  into every card's back). One source draws them: `src/lib/cardArt/logo.ts` (`logoA`, `logoB`) and
  `seal.ts`. **`npm run brand:art`** (`scripts/brand-art.tsx`) makes `public/icon*.png`,
  `docs-site/favicon.png`, and the exports in `docs/brand/` (the lockup's too) from it. Never edit those files by hand:
  change the source and run the script (`tests/logo.test.ts` fails when they differ, and holds the
  grain mask in `docs/icon/make_grain.py` to the logo's measures). The letter is Söhne Fett's "L" as
  an outline, so no font is needed.
