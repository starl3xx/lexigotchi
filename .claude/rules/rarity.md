---
paths:
  - "src/lib/rarity.ts"
  - "src/lib/raritySoon.ts"
  - "src/lib/rarityFinish.ts"
  - "src/lib/tierMark.ts"
  - "src/lib/economy.ts"
  - "src/lib/keeper/tiers.ts"
  - "src/components/game/useRarity.ts"
  - "src/components/game/TileFinish.tsx"
  - "src/components/game/TierMark.tsx"
  - "tests/rarity-*"
  - "tests/tier-mark*"
  - "tests/finish-moment*"
  - "src/components/game/TileCharacter.tsx"
  - "src/app/_og/tile.tsx"
  - "tests/tile-character*"
---

# Rarity: the two tiers, the finishes, and the marks

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- **A word's rarity has two names; use the right one** (decisions.md #53, part 2; `lib/rarity.ts`).
  `wordTier(word)` is the DERIVED tier (the full dictionary's; supply, odds, the simulator).
  `tierWith(word, collab)` is the tier the game TREATS it as: a collab word is Legendary from its
  set's reveal, a higher own tier is kept. **Anything a player reads, sorts, filters, or is paid
  by asks the second:** a component calls `useTierOf()` / `useTierCounts()`
  (`components/game/useRarity.ts`), a server render that only shows a rarity `collabSoon()`
  (`lib/raritySoon.ts`, falls back to derived), and the keeper `epochTiers()`
  (`lib/keeper/tiers.ts`), which reads with `collabStrict()` (this run's own read, never the sets
  loader's kept copy) and THROWS when the sets can't be read: no epoch is opened on guessed
  rarities. **`loadSets()` answers `known: true` from a kept copy after a failure**: right for
  holding words back, wrong for anything that pays; a paying caller passes `{ strict: true }`. `tests/rarity-override.test.tsx` lists the files that may still name `wordTier`; a new
  one fails it, so add the file there with its reason or use the game's tier. The collab words
  are passed in, never read inside `rarity.ts`, and never reach `lib/economy.ts` or the sim.

- **Rarity finishes** (decisions.md #23): tiers are Common, Uncommon, Rare, **Legendary** (was Epic),
  **Mythic** (was Legendary); `MYTHICS` replaced `LEGENDARIES`. Each tier above Common wears a
  material on its tiles (`lib/rarityFinish.ts` = the table; `components/game/TileFinish.tsx` = the
  layers; pass `tier` to `TileCharacter`/`TileWord`/`WordTiles`/`SceneFrame`). **Motion is moments,
  never loops** (`useFinishMoment` adds `.rf-moment` to the word's row every tier period; globals.css
  `rf-*`; `tests/rarity-finish.test.tsx` fails on an `rf-` animation outside `.rf-moment`, on
  `infinite`, or on a dash-offset animation): only full-size words, on screen, not hungry, not under
  reduced motion, Save-Data, or 2 GB memory. **In WebKit a moving tile's light is drawn as layers**
  (decisions.md #43; `TileCharacter` `splitBody` + `useWebKit`, `TileFinish` `momentPieces`): the
  body is cut where the light sits and each moving piece is its own `<svg>`, its moment on that
  `<svg>` (a Legendary word at rest: 35% of a core with the light inside the drawing, 17% as layers).
  Every other engine keeps the one drawing, because slowed headless Chrome measured the layers
  dearer: measure BOTH engines before touching either path, and compare pictures at frozen times
  (the at-rest picture must stay pixel for pixel the same). `tests/tile-character.test.tsx` holds
  the two paths to the same pieces at the same times. Never gate motion on `hardwareConcurrency` (iOS reports
  2). Measure a change with CPU throttled 4× before shipping it (looping finishes hit 99%). The share
  card draws the still in `app/_og/tile.tsx` with Satori's rules (plain elements, shared geometry
  from TileFinish). **No name on link cards; `?saved=1` adds the game's lockup in the corner** (`app/_og/wordCard.tsx` `cornerMark`, for a word's card and the earnings picture; Save image, the
  Telegram welcome). The share loop is built (decisions.md #27; see Word cards).
  **Each tier also has a mark** (decisions.md #29; `lib/tierMark.ts` = the paths, colours, and
  corner counts; `components/game/TierMark.tsx`): a round bead for Common, then a cut stone with
  three, four, five, and six corners, so a player orders them by counting. It sits beside the tier's
  name everywhere: the card back's plate, the Bag badge, `TierBadge` pills and the tier filters, the
  landing page, and the share loop's back picture, which draws the same paths (`tierMarkPaths`, every
  attribute given, for Satori). Three flat paths, no motion. A new mark must not be a star, a tilted
  diamond, a crown, or a sparkle: those mean ascension, a raised letter, and Mint. The player docs'
  picture is `marks.svg` (`npm run docs:art`).
