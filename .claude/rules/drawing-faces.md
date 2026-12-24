---
paths:
  - "src/lib/cardArt/**/*"
  - "tests/face-pins*"
  - "tests/scenes*"
  - "tests/crest-shadow*"
---

# Drawing a new card face: the card's measures, the owner's rules for the picture, what the server cannot draw, and the checks that prove a face

Written on 2026-11-29, after the owner had reviewed sixteen faces one at a time and asked: "have
you saved all these rules and insights for future reference on any new faces?" Until then they
were in private notes. Claude Code loads this file only when a session reads or edits a file that
matches `paths` above, so the root's index names it too. **Read it before you brief or draw any
new face, and add what the next review teaches here.** Keep the file under 38,000 characters:
Claude Code reads only the start of a longer one (`tests/claude-rules.test.ts`). The rules for a
face once it is in the game (who has it, the Shop, a face change, sleep) are in `faces.md`; the
card's light and the matte rule are in `cards.md`. Every measure below was read from the code or
measured in the game on 2026-11-29: check one again before you lean on it.

## 1. What a face is

- **The card is 1200 × 675 units** (`lib/cardArt/engrave` `CARD_W`, `CARD_H`), and the face is the
  picture in its window: x 42 to 1158, y 42 to 633 (`looks` `WINDOW`; `faceParts` `X0`, `X1`,
  `Y0`, `Y1`). A face clips its art to the window with `faceParts` `clip(id)`, and the card's own
  paper and frame show around it.
- **Five letters stand in it, holding hands** (every word has five letters; `scenes/layout`
  `wordLayout`). Their shoes rest on y 450 (`looks` `FEET_Y`). Each letter's box is 180 units wide
  (its tile about 112), and the centres are at x 290, 445, 600, 755, and 910 (the row of boxes
  runs from x 200 to x 1000). A tile's own top edge is at about y 299; an UPPERCASE tile's ring reaches about y 287, and
  gilding a little higher. The eyes stand on the tile's top, from about y 285. Joined hands are
  at about y 379, and the two outer hands at about x 219 and x 981.
- **Under each letter is a ruled shadow**: seven lines from about y 445 to y 457, the widest 129
  units long (`components/game/tileShapes` `SHADOW_LINES`). Three of the seven are ABOVE the
  feet line. That is why a face whose ground ends at the feet line needs a rule (see "Curved
  ground" below).
- **The ribbon lies over the face's foot.** Measured in the game, at its widest (a Legendary
  word with its number): on a phone's card the band covers about x 280 to 920 below about y 570,
  and its flags reach about x 235 and x 965. On a computer's card the band starts lower (about
  y 595) and is a little wider (about x 250 to 950: it adds "one of one"). A small card has no
  ribbon.
- **The sizes a card is shown at**, measured in the game: on a phone 390 px wide, Today's card is
  352 px (0.29 px a unit), an opened word's 346 px, and a Bag card 170 px; on a computer 1280 px
  wide they are 474, 516, and 315 px. A word's share page shows the card 352 px wide on that phone
  and 762 px on that computer. The server's pictures draw the card 680 and 800 px wide (the
  earnings picture), 960 (a link's picture for X, and a saved picture), 1080 (the 3:2 picture),
  1200 (the front alone, and the video's stage), and 1802 (the square). The review's own sheets
  used 358, 610, and 176 px.
- **The style is "neo-Victorian engraving illustration":** tone is made with line, colours are a
  print's inks, and a face is a still picture. No artist's name is ever written.
- **What a new face touches in the code:** its drawing, `lib/cardArt/faces/<id>.ts` (one file a
  face); its entry in `lib/cardArt/scenes` `ART`, and in `GROUND`, `DARK_SCENES`, `PALE_SCENES`,
  `CREST_SCENES`, or `PERCH_SCENES` where one applies; `lib/scenes` (`SCENE_IDS`, `SCENES`, and
  one of `SCENE_WORDS`, `SHOP_SCENES`, `GIFT_SCENES`); its pin in `tests/face-pins.test.ts` once
  the owner locks it; its count in `tests/scenes.test.tsx` (`APPROVED_SHAPES`); and
  `tests/faces-not-out-yet.test.ts` while nobody can get it. An id is forever. `CARD_LOOK` goes up.

## 2. The owner's rules for the picture (each from his own notes)

**The view**

- **A close view that runs off the card.** Never a whole room or building with a band along the
  top and a band of floor. "It should just continue up like it's going past the border." No
  horizontal band along a card's top edge, on any face.
- **Things at the edges are CUT by the frame, never shrunk to fit.** "The window doesn't have to
  fit in the frame"; "don't have to be squeezed to fit inside the frame"; "can also go just a
  little bit off of the frame".
  - *Exception:* a matched PAIR matches, whole. "The pole on the right should be the same as the
    pole on the left"; "the gondola's ends should both look like the left one."
- **One eye and one light for the whole picture** (decisions.md #125, #143: the harbor's posts
  "seem subtly off somehow"; "these are the kinds of details that really matter"). A level circle
  opens by ry / rx = (y - eye line) / k, with ONE k in a face: nearly flat near the eye line, and
  bowed the other way above it. Rims, feet, collars, bands, and ropes all follow it. Every lit side
  and shadow comes from the one light, and a reflection is the whole thing turned over at the
  waterline. Check it from the file's own numbers before you call it wrong by eye.
- **Modest space over the letters' heads,** balanced across the width. He reads empty or heavy
  space above the word as imbalance.

**The ground**

- **The word stands ON something:** a surface seen from a little above, in real perspective,
  with one vanishing point for everything that runs back. Never a flat line or band.
- **Things that stand on a surface MEET it,** at the same points. A thing on a ledge is no wider
  than the ledge's back edge. When he says two things "don't meet", make them meet exactly.
- **A thing that hangs from a line MEETS the line and FOLLOWS it** (decisions.md #125: Night
  Rooftop's bulbs "don't meet the wire" and "are all completely horizontal, rather than tracking
  the arc of the wire"). Draw each one in the line's own frame at its place (`kit` `at` gives the
  tangent): its top on the line's centre, its body square to the line. A highlight stays the
  light's and does not turn with it.
- **Light lies on the surface it falls on.** A free oval of light on a floor in perspective is
  wrong: every edge of a light on a plane is level or runs to the vanishing point. Draw it as
  Synthwave does: a level gradient laid in nested lanes whose sides run to the vanishing point
  (decisions.md #129: Night Rooftop's and the Sea Floor's ovals). Choose lane widths so that no
  lane's side crosses the feet line under a letter.
- **Parallel planes share ONE vanishing point,** a shelf's underside and its top as well as the
  floor (decisions.md #129: the Bookshelf's and the Trophy Case's undersides ran to (600, 409) and
  their tops to (600, -234); their sides now run 116 and 124 deep, after 200 and 160 were "way too
  deep"). Work the depth out from the geometry, and check it by extending the drawn lines. The
  depth has a floor: the underside's depth plus the shelf top's is (front height between them) x
  (side width) / (half the window's width), so narrower sides leave less of both. Show the owner
  that trade in pictures before choosing a depth for him.
- **What stands on a shelf is in the shelf's perspective too** (decisions.md #145: the Bookshelf's
  books and the Trophy Case's prizes were flat fronts in a case with one vanishing point). Over the
  eye's height a thing shows its underside's curve and never its top; under it, its top. Off to one
  side, it shows the side that faces the middle, and a neighbor nearer the middle hides that.
  - *Do not overdo it.* True perspective from a near eye still looked "rotated too far" on small
    square bases: draw small things from an eye about twice as far off, to the same vanishing point.
  - *A thing on a base stands over the MIDDLE of the base's top,* not over its front face.
  - *A row stands back from the shelf's edge,* each thing by a slightly different amount ("pushed
    back ... so they're not lined up perfectly with the front edge"), with the case's sides showing
    in front of its ends. Keep the difference small (about 9 units), or a neighbor covers a label.
  - *Some tops go past the frame, and none ends at it:* a thing is cut clearly or stands 8 units clear.
- **Curved ground: one curve, and one answer about the shadow.** A face gives its ground's height
  across the card (`scenes` `GROUND`), and each letter is moved to it and turned to its slope.
  - *The curve* is a dome or a hollow (`faceParts`). On a DOME (`dome(r)`: Spring's and Winter
    Hill's `KNOLL`, Outer Space's `PLANET`) the outer letters stand lower and lean out. On a
    HOLLOW (`hollow(r)`: `SAG` for the Zen Garden's bridge and the Gondola's deck, `WIRE` for the
    Telephone Wire's cable) the middle letter is the lowest, on the feet line, and the outer
    letters stand ABOVE the feet line and lean in. A hollow's `drop` is negative, and every
    renderer writes it signed.
  - *The shadow* follows what is behind the shoes, and each kind is a NAMED list, never worked
    out from the curve. A CREST (`CREST_SCENES`: a hill or a small world, with sky behind the
    feet line): the letters' shadows stop at the line, "There's nothing for the shadow to land
    on." A deck that sags (the Zen Garden, the Gondola: in no list): the letters keep a whole
    shadow, because the deck runs on behind the feet. A PERCH (`PERCH_SCENES`: a wire): no
    shadow at all.
  - Keep any lean under about 12 degrees so hands stay joined, and no curve tighter than a circle
    of about 1,500 units (`tests/scenes.test.tsx` holds both; the wire, at 1,600 units and
    11.17 degrees under a five-letter word, is the nearest to both limits). Try five letters on the bare curve
    before drawing.
- **A line to stand on is drawn as a real object** (a wire is a twisted cable thick enough to
  read on a phone, tied off where it meets its pole).

**Depth**

- **Keep a thing at the depth he asks for, and size and ink it for that depth** (decisions.md
  #125: the Gondola's poles moved from the foreground to the water by the sidewalk, "behind the
  boat"). Size it beside what stands at the same distance (a door, a step), not by a vanishing
  point alone, and draw it before what stands in front of it.
- **Size means distance.** A near thing is LARGE. Never a small upright thing in the foreground:
  "They're way too small." Scattered things (leaves, snow, ripples) come in sizes by depth: "some
  being closer to the foreground and some being farther away."
- **Distance is lighter:** each plane farther off is lighter, cooler, fainter in line. Two ranges
  in one shade "hurts perspective".
- **A far thing near eye level is seen straight on,** its level lines level, not from above at
  an angle.

**Behind the word**

- **Quiet by default** (x 180 to 1020, y 275 to 462): tone, soft light, calm line. No strong
  outline, bright object, or busy pattern crossing the letters.
  - *Exception:* a row of buildings is built like real buildings. "The windows (+doors?) ... can
    be behind the words and be structured like 'normal' buildings." Before applying a rule from
    another face, ask what he would call wrong about this as a real place.
- **Never bend a real object's design around the letters** (a rug's pattern, a quilt's squares,
  a house's floors). No mark keyed to where a letter stands: the face is also shown with no
  letters.

**Things**

- **A thing reads as what it is at a glance,** at phone size: pillows that "don't look like
  pillows", slippers not "slipper-like enough", a sidewalk not "recognizable as a sidewalk".
- **Soft things look soft:** round corners, plump forms, seams that bow, edges that round over;
  no ruled crease. A bed's top drawn as a ruled grid "looks incredibly flat, not like a soft bed".
- **Draw a thing ONCE,** as nested layers of one shape; two shifted copies "look like a mistake".
- **Do not repeat a motif inside one face** (a moon lamp beside a moon in the window).
- **Two things never just touch, and never pass behind a thing at their own depth** (decisions.md
  #129): a pine's tip on a peak, a book's corner on a table's edge, a seed head ending on a
  flower, a bird's tail behind the arm it sits beside. They meet on purpose, or one stands a few
  units clear. Look enlarged wherever two outlines come within 2 units. One kept exception: the
  Telephone Wire's thin wires pass the glass on their own arms, and the owner kept them after
  seeing two redraws ("The wires were fine"), so leave them.
- **Everything lying flat on one plane is squashed alike, and lies level** (the Sea Floor's
  starfish at 0.8 among pebbles at 0.62 read as tipped up; Winter Hill's prints, turned along the
  track, stood upright).
- **A mirrored copy keeps the light's side** (Holidays 2026's right stocking, drawn with
  `scale(-1)`, had its shade on its lit side): inside a mirrored drawing, put a shade or a
  highlight at `x * dir`.
- **A run of ornament has matching ends:** whole units, centred, so the first and last sit the
  same distance from their ends (`kit` `beadReelRun`).
- **Keep what he drew, and add little.** A removed thing he liked reads as a loss. Every addition
  is noticed: he struck a stone lantern and three small firs, and kept one print. Add at most two
  or three things, at the sides, and list each as easy to strike.

**Light and colour**

- **A dark face** lights the wall or sky behind the word and the ground under it (the letters'
  arms, legs, and shoes are dark ink), and STARTS LIGHTER than seems right ("way too dark"). It
  joins `DARK_SCENES`, and is looked at with a sleeping word (`faces.md`).
- **Light is soft and drawn in lines.** "The light coming from it is too intense." Glows are low
  with no edge; no burst of rays; ruled light is thin and faint (widths about 1.1 to 2.3 units,
  opacity about 0.6 or less).
- **Gradation, gentle but present.** "I love how subtle and pale it is but I think there can be
  a little bit more gradation there."
- **Banded colour in clear steps:** "clear delineations between colors in the gradient, not in
  your face but clear": flat bands, clean level edges, neighbours close in tone, the top band
  the tallest.
- **When a face IS a genre** (Synthwave), keep its signature marks definite (a neon grid, a sun
  with gaps, faceted palms) and translate only the inks into a print's. Over-quieting it was my
  error.
- **A colour is chosen against the whole SET** of faces, for variety. A red must read as red
  ("more of a true red").

**Size on screen**

- **Judge at real size first:** a phone's card, then smaller ones down to a Bag card, then a
  computer's card, then enlarged for line quality. A fine thing he approves enlarged must also be
  SEEN at real size ("i can't see the weave on any cards"). A 2-unit line is 0.6 px on a phone.

## 3. What the server's renderer cannot draw (it makes every share picture and the video's card)

The game draws a face in a browser. The server draws it through next/og: the picture is laid out
by Satori and the face's SVG is drawn by resvg. They differ, and a face is not done until both
agree. **Only the first group below is held by a test.** The rest was learned in review, and is
kept by looking and by comparing the two renderers (section 4).

- **Held by `tests/scenes.test.tsx`, for every face in every rarity:**
  - no `<text>`, `<filter>`, `<mask>`, `<style>`, `<image>`, `<script>`, `<foreignObject>`, or
    animation, no `class` or `style` attribute, and nothing fetched;
  - every number is a number (a `NaN` in a path drops the path without a word);
  - each id is made once, and every `url(#…)` names an id the picture made;
  - a row of beads is circles, never zero-length dashes (`stroke-dasharray="0 …"`);
  - the same picture every time: seeded randomness only (`engrave` `rng`);
  - exactly one clip that is the window's box, and the art's first group is drawn through it;
  - under 400 shapes, until the owner locks the face: then its own count is held
    (`APPROVED_SHAPES`), and `tests/face-pins.test.ts` holds the whole picture to a SHA-256 and a
    length. Never tidy, round, or reorder a locked drawing.
- **No `<pattern>`** for a hatch, a ruling, or a fine repeat. In review, the server drew a turned
  pattern's lines as beads at 1200 px and DROPPED the hatch at 960 px (the X link picture). Draw
  the real lines, joined into ONE `<path>` of one colour, width, and opacity, inside a clip path
  of the shape they shade. No test forbids a pattern. The seven faces of 2026-11-29 and Spring
  use none. The frame and ten older faces do. A comparison at ship flagged the frame and seven of
  those faces: at the spots that were looked at, a repeating ornament started at another point
  of its repeat on the server than in a browser, and nothing was missing. **The cause** (found
  2026-12-05, decisions.md #129): the server draws a pattern's tile at a whole number of PIXELS at
  the picture's size, so a repeat drifts along its length, by a different amount at each size (the
  Marquee's 24.133-unit bead and reel came out at 24 px at 1200 and 39 px at 1920, and its last
  bead moved up to 6 units). No one pitch is whole at every size. A bead and reel is
  `kit` `beadReelRun`: real shapes, centred.
- **Opacity on the element itself,** never inherited from a `<g>` (the server draws an inherited
  one as 1: the Marquee's glow came out as a cream block).
- **`stroke-opacity`, not `opacity`,** on a stroke-only element (in review, a level line with
  `opacity` came out faint at 960 px).
- **A gradient in the card's own units** (`gradientUnits="userSpaceOnUse"`), one for each shape.
  In review, two shapes shared one bounding-box gradient and the server left one of them
  undrawn. The cause was not pinned down: locked faces do share such gradients (the Writer's
  Desk's shades three shapes), and the comparison at ship found nothing missing in them. Of the
  seven faces' 61 gradients, 51 are in the card's units. A gradient on a stroke is fine.
- **Look at the BUILT site's picture** (`npm run build`, `next start`, `/s/HEYOO/card?scene=<id>`), not
  only the source's. The build's minifier can cut a drawing's markup in the server's code: Harbor
  Sunset came out as blank paper there with every test green, because three shapes with the same
  constants were written out one after another. `npm run check:bundle` fails such a build
  (`scripts/check-bundle-art.ts`); the cure is to draw them through one function.
- **At most about three faint layers stacked** on one area: eight drifted in tone on the server.
- **Lines that crowd toward a horizon turn to moire:** let far furrows and grid lines fade out
  or drop out with distance.
- **Also:** no blend modes; ids with a prefix a face (`wd…`, `zg…`); numbers rounded (`engrave`
  `n1`); under about 120 KB (aim for 60 to 100). The seven are 59 to 108 KB. Three older faces are
  larger (the Sea Floor 131 KB, the Bookshelf 134 KB, Holidays 2026 147 KB), and no test holds a size.

## 4. The checks that prove a face

1. **The art's own rules:** the tests of section 3's first group. They cannot see a hatch the
   server drops, so they are never the whole proof.
2. **The server against a browser, at 1200 AND 960 px wide.** Draw the face's art alone through
   the server's renderer and in a browser, placed the same way, and compare them twice: by a
   plain count of the pixels that differ (by more than about 32 of 255), and by a count of where
   the TONE differs after averaging small blocks (a line a fraction of a pixel away keeps its
   block's tone; a hatch that was not drawn does not). Then by eye on both sheets: nothing ruled
   or hatched in the browser is flat, dotted, or missing on the server. **Never trust a check
   that cannot fail:** the first comparison asked ImageMagick for a metric that prints no count
   on this Mac, and reported 0.00% for everything. Show that the comparison fails on a known case
   first (the card's frame is one: it is flagged).
3. **On the game's own card:** at a phone's size, a computer's, and a Bag card; without letters;
   with a sleeping word; with Legendary and Mythic words, in capitals and in lowercase; and in
   WebKit as well as Chromium.
4. **On curved ground:** every shoe on the line from the first letter to the last, every hand
   joined, and the shadow its kind asks for (a crest's four lines, a deck's seven, a perch's
   none), in all three renderers: the game, the server's picture, and the video's front
   (`tests/crest-shadow.test.tsx` holds the lists; the look is still looked at).
5. **At ship:** the real picture routes at every size, a real video frame, the cost against
   Stock (light) in both engines, and the card's band of light held on the face (`cards.md`).
   **Measure the cost BESIDE Stock (light), at the same time** (two browsers of one engine, one
   on the face and one on Stock (light), with Stock (light) against itself as the control), never
   one run after another: on a busy machine a starved browser reads LOWER (decisions.md #86).
   Known from that: a flat face's size does not show in the cost, and a CURVED ground costs a
   few points of one core more in Playwright's headless Chromium, which draws in software, on
   every curved face measured (Spring, which shipped before, among them), and nothing clear in
   WebKit.
6. **Two things that cost time on this Mac:** its file system keeps `CRANE.png` and `crane.png`
   as ONE file, so a picture's name says the case in words; and on a `next dev` server a sheet
   may shut by itself, so look at the face picker on a production build (`next start`).
