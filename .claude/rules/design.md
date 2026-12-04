---
paths:
  - "src/components/**/*"
  - "src/app/globals.css"
  - "src/app/s/**/*"
  - "src/app/e/**/*"
  - "src/lib/notify/email.ts"
  - "docs-site/**/*"
  - "tailwind.config.ts"
  - "tests/type-rules*"
  - "tests/flat-tints*"
  - "tests/serif-figures*"
  - "tests/own-controls*"
  - "tests/engraved-marks*"
  - "tests/game-icons*"
  - "tests/icon-motion*"
  - "src/styles/icon-motion.css"
  - "src/lib/iconMotion.ts"
  - "src/lib/useIconMoment.ts"
  - "tests/press-box*"
  - "src/lib/engravedMark.ts"
  - "src/lib/gameIcons.ts"
---

# The design language, the game's visual system, and interaction and motion

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- **The design language: three kinds of thing, and one test** (decisions.md #66; starl3xx,
  2026-11-27, adopting the design audit's 1A). **A letter** is a character (the tile, its face,
  arms, legs, and what it wears: its gilding and its rarity's finish): flat and colourful with an
  even ink outline, moving all the time, never changing size, set in Söhne. **A card, and what is
  around a letter,** is an object (the card, its face, frame, ribbon, and back, and every effect
  that is not the letter: shadow, rays, confetti, halo, rack, table): engraved, ruled linework in
  ink on paper; it moves in moments; the serif says what is true about the word, and the word is
  Söhne. **The interface** is the desk the cards lie on, and the labels and controls beside them:
  paper and ink, flat, quiet, ruled where it needs a line, with NO engraving of its own to compete
  with a card. Colour there means something (below). It moves only when touched, or when
  something arrives. Söhne for names and controls, the serif for figures and facts, and status is
  never bold. **The test for any element is one question: is it on the letter?** Yes: flat and
  colourful. Around the letter: engraved. Neither: interface, and it stays quiet. Not adopted
  yet, because each is its own open choice: a colour that names a room, and one settling time for
  the interface. **A box is flat** (part 1): no box in the interface fades from one colour to
  another. A box that belongs to one of the meanings takes a `<Card tint="gold" | "teal" |
  "candy">` (`wash` in tailwind.config.ts: the hue thinned into the card's own colour, a SOLID
  colour that takes the place of `bg-card`). Gold is 15% and no more, because `gold.deep` display
  numbers stand on it. `tests/flat-tints.test.ts` holds it. **The star, the crown, and the
  twinkle are the game's own** (part 2; `lib/engravedMark`, `components/game/EngravedMark`): an
  ink outline, one flat gold fill, and ruled shade lines from 20 px (a line is never finer than a
  pixel on the screen, so a smaller mark is its outline and its fill). The star is ascension, the
  crown a raised letter, the twinkle "new". The game's icon set has NO Star and NO Crown: draw
  `<EngravedMark kind size>`, with `earned={false}` for a stage not yet reached. The bought
  sparkle and confetti are gone everywhere (`tests/engraved-marks.test.tsx`); Onboarding Step 4
  uses the 5F sleeping/gilded tiles, Mint uses `<GameIcon name="pack" />`, and the jackpot
  cheers with the letters' own engraved confetti. **Thirty bespoke game-object icons**
  (Parts 5 & 6; `lib/gameIcons.ts`, `components/game/GameIcon.tsx`, `tests/game-icons.test.tsx`):
  every game object (`pot`, `wordCoin`, `awake`, `sleepy`, `asleep`, `wake`, `cardFace`, `today`,
  `collection`, `pack`, `spell`, `leaderboard`, `dictionary`, `market`, `shop`, `letterpress`,
  `roll`, `bounty`, `cardCase`, `gift`, `lamp`, `lampLit`, `rulesCard`, `docs`, `stall`, and from
  the icon review of 2026-12-04, decisions.md #122: `idle`, `coins`, `wish`, `wishOn`, `burn`) draws
  in the same 24×24 box with **at most two accent hues** (starl3xx: "I'm okay with icons having 2
  accents (max)"; most carry one, `rulesCard` and `docs` two; Gold = money/rank, Teal =
  home/care/bounty, Candy = spend/urgency/gifts, Sky = letters/cards/collectibles). **Two golds,
  one meaning each: amber (`lampLit`) is light and the letters, gold is metal**, so a glow (the
  pot's shine, the press's bed, the lit lamp's pool) is the lamp's amber in two steps and counts
  as gold. **A secondary line** (a sparkle, a z, a dash, a glint, a shade line) is a hairline or a
  share of the outline, never a fixed width: no line is heavier than the outline at any size (the
  test holds both). **Which picture says what:** one coin (`wordCoin`) is the token itself, a
  balance, and the Rewards Pool; two coins (`coins`) are $WORD reaching the player (earnings, a
  payday, a sale, a payout to collect, what a word earned). `wish` / `wishOn` is the wishlist's
  heart, `burn` is $WORD burned (and the practice streak), and `idle` is a word not in play (a
  status mark's quiet tone: not staked, or for sale), never the asleep face, which asks to be woken.
  A GameIcon is `aria-hidden`: where the Phosphor sign it replaced carried a name, a wrapper keeps
  it (`role="img"` and `aria-label`). An icon takes `surface="dark"` on an active `bg-ink` ground by
  day (at night that ground is cream: `surface="light"`), and draws with zero
  `<clipPath>`/`id`/gradients/`<text>`.
  Phosphor (`ui/icons.tsx`) stays strictly monochrome utility signs + `XLogo`/`TelegramLogo`, and
  the game's own `FarcasterArch` (Phosphor has none: `public/fc-arch-icon.png` as a mask, in the
  text's colour) beside Cast. Share is `<ShareNetwork />` in the default weight, its circles open,
  never `weight="fill"` (starl3xx, 2026-11-30; `tests/share-buttons.test.tsx`).
  Player-facing navigation and copy call the player's inventory **Collection** (never Bag), while
  keeping the internal `"bag"` view key. **Tags vs. controls & shadow laws** (Part 6): read-only
  pills/tags (`Pill`, `TierBadge`, `HungerBadge`, landing/collab badges) use Option A (`1.25px`
  tinted hairline border + soft wash); interactive multi-choice chips use `<FilterChip />` /
  `.ctl-chip` (flat at rest, `-2px` vertical hover lift, muted shadow on active `bg-ink`);
  **a chip's count is `<ChipCount n active />`** (controls.tsx): in brackets after the name,
  "Mythic (46)", regular weight against the chip's medium, with a thousands comma (starl3xx,
  2026-11-30: "parenthetical instead of dot(#)", "a lighter weight"; `tests/chip-counts.test.tsx`); form
  controls (`Tick`, `Radio`, `Switch`, `Segmented`, `Select`, inputs) carry no resting cel shadow;
  solid `bg-ink` never casts a solid `#1b1714` shadow (stateful dark buttons use `.ink-latch`);
  game-verb buttons carry no leading icons (Rule 6A). **Standing all-surfaces rule:** every
  design-system, icon, control/tag, or terminology update applies across ALL surfaces at once —
  `/play`, landing (`/`), collab pages (`/collab/*`), public share/auth pages (`/s/*`, `/e/*`,
  unsubscribe, X callback), emails, Telegram bots, player docs (`docs-site/*.mdx`), and NFT
  metadata. **Figures and facts are in the card's serif**
  (part 3; globals.css): `.fig` for a FIGURE that stands as a value (a pot, a balance, a price,
  a count, a rank: bold, as the card's back sets its number) and `.fact` for a FACT in words or a
  quiet value in a ledger (regular). Two weights, and never a weight class beside them. **Never in
  the serif: a word or a letter of the game, a player's or a set's name, the bounty's theme (it
  can name a letter), a button, a tab, a chip, a heading, or a sentence.** So put the class on
  the figure ITSELF, never on a slot that several things share (the Let's Have A Word! page shows
  a WORD where it shows a figure): a ledger row asks for it with `fact`, a stat with `fig`. A
  number inside a sentence or a button stays one face with its sentence.
  `tests/serif-figures.test.tsx` holds it. **Three weights, one grey, a 12 px floor, no
  decorative capitals** (part 4; `tests/type-rules.test.ts` fails on anything else). Söhne is
  `font-normal` for reading, `font-medium` for labels and for emphasis inside a sentence, and
  `font-extrabold` for headings and buttons ONLY: never `font-bold`, `font-semibold`, or
  `font-black`. A heading is a heading tag or a title by its role (an item's name, a result); a
  button is one drawn as a button (a cel, or a press that is not a round chip). A row of the
  rail, a tab, a filter chip, a pill, a quiet text button, a link, and a toast are labels:
  medium. A `<strong>` in running text is medium by a base rule; a WORD's or a player's name in
  a sentence takes no weight at all (a word is already in capitals). **Secondary text is
  `text-ink/70` and no other strength** (`text-paper/70` on a dark ground); `text-ink/40` is
  only for what is not text (an icon, a mark not yet earned, a placeholder, a disabled control).
  Running text is never under `text-xs`; the test lists the chips, tags, and compact figures
  that may be. No `uppercase` on a label. **A letter drawn as plain text names its own face**
  (`.mini-tile`, `.need-letter`, `.lk-slot`), so it never inherits the serif. Not the interface,
  and exempt: what is on a letter, a card's own lettering, the server's pictures, the operator
  console. **When a mark is proposed large, draw it at
  every size the game shows it before building** (the twinkle was shown at 52 px and is used at
  13). **After changing tailwind.config.ts,
  touch `src/app/globals.css`:** a running dev server kept serving the old stylesheet (the new
  classes painted nothing), through a restart too. **The game draws its own tick box, radio
  button, and switch** (part 5, the audit's 6C; `components/game/controls.tsx` `Tick` / `Radio` /
  `Switch`, `.ctl-*` in globals.css): ink and paper, and ink is "on", as on the tabs and filters.
  A SWITCH for one setting that takes effect at once (sound, my picture on my cards, email me
  reminders), a TICK box for a list where several may be chosen or a choice that waits for a
  button (also move my $WORD), a RADIO button for one of a few. `Segmented` stays for views and
  filters, and an action that can fail (browser reminders ask the browser's permission) stays a
  button. Each is the real `<input>`, invisible over its drawing, so a wrapping `<label>`, the
  keyboard, and a screen reader work as before. Never a native `type="checkbox"` or `"radio"`
  or an `accent-*` tint in player-facing code: `tests/own-controls.test.tsx`. A reduced-motion
  rule must name a control as its own rule does (`.ctl-switch .ctl-mark::after`): the plainer
  `.ctl-mark::after` lost, and the knob still slid.
- **No eyebrows** (decisions.md #113; the owner, 2026-12-02: "No eyebrows (design text) on the
  homepage or anywhere else (“A word-pet game on Base” is fine)... we should be able to say what
  needs to be said in the heading and whatever text/design follows"). No small line of text stands
  above a heading anywhere a player or a partner looks: the game, `/`, the collab pages, the legal
  pages, and the player docs (Mintlify's group-name eyebrow is hidden in `docs-site/style.css`,
  since `styling.eyebrows` has no off value). The landing hero's "A word-pet game on Base" pill is
  the one exception. What an eyebrow said goes INTO the heading ("This week’s bounty: {theme}",
  "One word wins the jackpot every day.") or the line after it. Not eyebrows: a label for a value
  (a stat's name over its figure, a field's name over its control), and a step's number or a tag
  in the heading's own row. `SectionHead` takes no `kicker`; `tests/no-eyebrows.test.ts` scans for
  a small block line just above a heading.
- **The game's visual system (UI proposal, Nov 2026).** One meaning per color: teal = grow and care
  (claim, stake, feed), gold = chance (roll, jackpot), candy = spend (packs, Buy $WORD, connect),
  ink = "you are here" (active tab, switches, filters). Colored text uses the `-ink` shades and
  cream-labeled fills use `candy.deep` (tailwind.config.ts says why: contrast). `.cel` is for the one
  main card on a screen and for the player's own item in a list; repeated list items use `.cel-sm`.
  No decorative all-caps labels: capitals mean a raised letter in this game. Text floor is 12 px
  (`text-xs`), except compact chips and the header's balance line. (Both are held by a test now:
  see "The design language" above, part 4.)
  Raised surfaces (cards, list tiles, ghost buttons, chips, inputs) use `bg-card`, a shade lighter
  than the paper page; the page, sheets, and full-screen overlays stay `bg-paper`.
- **Interaction and motion (globals.css).** Anything clickable answers the pointer: `.press` (a cel
  that lifts on hover and pushes into its shadow on press; `--sh` is its shadow size),
  `.press-icon`, `.tile-press` (letter characters hop), `.round-btn`, and `<Segmented>` (a sliding
  ink thumb). Sheets animate in and out (`SheetHost` keeps a closed sheet mounted for
  `SHEET_EXIT_MS`; Escape closes; a sheet's body is its ONE scroller, and a button that must stay in
  view while a long body scrolls is the sheet's `foot`, as the face picker's Done is: the title
  bar's mirror, paper and one rule, no shadow; **a modal `<dialog>` opens through
  `showModalDialog` (primitives), never a bare `showModal()`**: that focuses the first button, and
  on an iPhone, where a tap focuses nothing, the sheet's X opened wearing the red keyboard ring
  (starl3xx, 2026-11-30; `tests/play-modern-web.test.tsx`)), screens cascade in (`.view-in`, not on first load), toasts have
  icons, hold on hover, and dismiss on click, and balances and pots count (`TweenNumber`). Hover
  styles are gated to real pointers (`hoverOnlyWhenSupported`), and all movement sits behind
  `prefers-reduced-motion: no-preference`: never cancel a transform under `reduce`, because that
  also clears resting transforms (the Segmented thumb's position, a selected tile's lift).
- **Icon moments (decisions.md #123; `lib/iconMotion.ts`, `styles/icon-motion.css`,
  `lib/useIconMoment.ts`, `components/game/MomentIcon.tsx`, `tests/icon-motion.test.tsx`).** An
  icon moves only when something happens: it is touched, its tab opens, or the thing it draws
  changes on screen. `GameIcon` names each moving part (`<g className="gi-lid">`) and draws its
  hidden parts (the falling coin, the pop's rays) only where it can move; its resting drawing
  never changes, so pictures, stickers, and server pages stay as they are (a hash snapshot holds
  it). **`place`** says where the icon sits and lands on the `<svg>` as `data-gi-place`; an icon
  with no place stays still (inline: pills, chips, word buttons, the token chip).
  | place | where | what starts it |
  | --- | --- | --- |
  | `nav` | the rail's rows, the phone dock | hover on the row; the tab opening (touch only); news (a word joining the Bag; a claim) |
  | `button` | Case, Face, Your Stall, the lamp, the wishlist heart | the action landing (the stall: a listing going live), never hover (the button lifts) |
  | `tile` | Today's pots, the quick grid, More's rows, Collection | hover on the `.press`; a pot growing (touch only) |
  | `badge` | inbox notes, the player's face | the newest note or To do arriving while the inbox is open; hover on a `.gi-host` |
  | `row` | status marks, the Cheat sheet's steps | a face changing tone; hover on a `.gi-host` |
  | `picture` | Mint's pack, the bounty, Letterpress, $WORD | the pack ripped, the bounty growing; hover on itself from 30 px |
  The rules: (1) **moments, never loops**: one play per trigger, nothing on first load or as a
  list loads; the one loop is an asleep status mark dozing at half speed (A3, picked). (2) **Only
  where it reads**: never under 18 px, muted, under reduced motion, or in a picture. (3) **The
  place decides the trigger** (`ICON_PLACES`; the test checks every `MomentIcon`). (4) **A moment
  stays in its 24-unit box**, so a label beside it never moves. (5) **The place's motion goes on a
  wrapper**: `.press-icon`'s tilt is on a span around the icon, never on the icon (tested), so
  both run at once. (6) **Cheap properties only**: transform, opacity, a fill, and
  `stroke-dashoffset`; never a filter, a path, or a size. (7) **Every step lists the same
  transform functions** in the same order (mixed lists are where browsers disagree; tested).
  (8) **Whole icon first**; move a part only when the part is the story. (9) **Three line
  weights**: a mark that shows only in motion is a hairline too (tested). (10) **Real joints**:
  joined parts stay joined, and a hanging thing swings from its pin on `--ease-swing`. (11) **The
  game's clock**: `--t-icon-quick` 420 ms, `--t-icon` 760 ms, `--t-icon-long` 1.1 s,
  `--t-icon-story` 1.5 s (plus `--t-turn` for the lamp going out) and a game ease; never a raw
  number (tested). A moment approved at another length keeps its speed: its steps are scaled to
  the token and the icon holds still for the rest. (12) **Three at most** at once. (13) **The
  exact drawing at both ends.** (14) **Good news moves money; bad news moves the face.** (15)
  **Hover is a bonus**: a moment that matters also answers a tap, a tab, or an arrival.
  How it runs: every part declares inert `--gi-anim` / `--gi-hover` / `--gi-loop`; the triggers
  apply them (`[data-gi-play]`, a host's `:hover` behind the real-pointer check, `[data-gi-loop]`),
  all inside `prefers-reduced-motion: no-preference`. `MomentIcon`'s `playOn` plays when its value
  changes; the first known value never plays (the mount value, a value in the first two frames as
  the load settles, the first after `undefined`), and a change to `false` plays nothing, so a
  toggle passes two truthy values. `touchPlayOn` plays only without hover; `arriving` plays as the
  icon appears; `useRise(n)` turns an amount into a count of rises, unknown while `n` is.
  **To add a moment:** name the part in `GameIcon`, add its block (66 keyframes, all `gi-`) to
  `icon-motion.css`, and add its line to `ICON_MOMENTS`; the test names anything missing. The
  kit's frame-by-frame reach check (Chromium, WebKit, Firefox) is a script, not CI: rerun it when
  a moment changes.
