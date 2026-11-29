/**
 * The card scenes, as still pictures (./engrave says how; decisions.md #34), and the frame every
 * card wears. Each scene returns the art for the card's window; the frame is its own picture, drawn
 * over it. The two stock faces and the frame are drawn here; each place is a file in ./faces.
 *
 * - **The letters stand with their feet on y = FEET_Y,** or, where a scene's ground is curved
 *   (GROUND), on the curve itself.
 * - **Every floor is a surface seen from a little above,** never a flat line: the letters stand ON
 *   something (starl3xx, 2026-11-25).
 * - **Nothing in a scene moves.** The only motion a card has is its own light (the card's front
 *   says how), so a scene is drawn once.
 */
import type { Tier } from "../economy";
import type { SceneId } from "../scenes";
import { tierMarkPaths } from "../tierMark";
import { CARD_H as H, CARD_W as W, beadRing, chain, guilloche, hatch, n1, rule, sunburst } from "./engrave";
import { CARD_LOOKS, CARD_PAPER, FEET_Y, GRAPHITE, NEUTRAL, WINDOW as WIN, type CardLook } from "./looks";
import { KNOLL, PLANET, SAG, WIRE, X0, X1, Y0, Y1, clip, dome, groundOf, hollow, lightPool, mix, type Footing, type Ground } from "./faceParts";
import { bedtime } from "./faces/bedtime";
import { bookshelf } from "./faces/bookshelf";
import { gondola } from "./faces/gondola";
import { holidays2026 } from "./faces/holidays2026";
import { marquee } from "./faces/marquee";
import { rooftop } from "./faces/rooftop";
import { seafloor } from "./faces/seafloor";
import { space } from "./faces/space";
import { spring } from "./faces/spring";
import { stage } from "./faces/stage";
import { synthwave } from "./faces/synthwave";
import { telephonewire } from "./faces/telephonewire";
import { trophy } from "./faces/trophy";
import { winterhill } from "./faces/winterhill";
import { writersdesk } from "./faces/writersdesk";
import { zengarden } from "./faces/zengarden";

/**
 * What the two stock faces share: where the medallion sits, where the wall meets the floor, and
 * the floor itself. One drawing, so the dark stock face is the light one's own engraving and can
 * never drift from it.
 */
/**
 * The stock card's wash of colour behind the word. A rarity's is one tint, fading out. A collab
 * set's is its two colors (lib/collabLook.ts `collabCardLook`): the first behind the word, the
 * second toward the card's edges, a little stronger there so both show. The card stays grey first.
 */
function wash(L: CardLook & { tint2?: string }): string {
  const at = (v: number) => n1(v * L.wash * 100) / 100;
  const stops = L.tint2
    ? [`<stop offset="0" stop-color="${L.tint}" stop-opacity="${at(0.28)}"/>`, `<stop offset="0.5" stop-color="${L.tint}" stop-opacity="${at(0.13)}"/>`, `<stop offset="0.72" stop-color="${L.tint2}" stop-opacity="${at(0.16)}"/>`, `<stop offset="1" stop-color="${L.tint2}" stop-opacity="${at(0.3)}"/>`]
    : [`<stop offset="0" stop-color="${L.tint}" stop-opacity="${at(0.28)}"/>`, `<stop offset="0.55" stop-color="${L.tint}" stop-opacity="${at(0.11)}"/>`, `<stop offset="1" stop-color="${L.tint}" stop-opacity="${at(0.03)}"/>`];
  return `<radialGradient id="tint" cx="0.5" cy="0.56" r="0.72">${stops.join("")}</radialGradient>`;
}

function stockPlan() {
  const cx = W / 2;
  // The medallion's centre. Its outer ring is 250 units, so its top is at 84: 42 units of air under
  // the window's top edge, which is the frame's own width (the window starts 42 units in from the
  // card's edge). At 296, where it was, the ring stood 4 units under that edge. starl3xx,
  // 2026-11-28: "the half-circle in the background, the sunburst thing, is too close to the top
  // edge. It needs to come down slightly so that it feels more balanced." Shown two amounts, he
  // chose the larger for both faces: down 38 units. It is moved, never made smaller, and each
  // face's glow behind it comes down with it (decisions.md #75).
  const cy = 334;
  const yh = FEET_Y - 64; // where the wall meets the floor (the floor's horizon)
  // The floor: tiles in one-point perspective. Columns fan out from the vanishing point, so a
  // fixed number of them covers the card's width only near the front; each row takes as many as
  // reach both edges at its own depth (starl3xx, 2026-11-25: the checks ended at the word's ends).
  const TILE = 128;
  const colAt = (k: number, y: number) => cx + (k * TILE * (y - yh)) / (Y1 - yh);
  const reach = (y: number) => Math.min(90, Math.ceil(((WIN.w / 2) * (Y1 - yh)) / (TILE * (y - yh))) + 1);
  const rows = Array.from({ length: 13 }, (_, j) => yh + (Y1 + 34 - yh) / (1 + j * 0.52));
  let checks = "";
  for (let j = 0; j < rows.length - 1; j++) {
    const ya = rows[j];
    const yb = rows[j + 1];
    const n = reach(yb);
    for (let k = -n; k < n; k++) {
      if ((k + j + 1000) % 2) continue;
      checks += `M${n1(colAt(k, ya))} ${n1(ya)}L${n1(colAt(k + 1, ya))} ${n1(ya)}L${n1(colAt(k + 1, yb))} ${n1(yb)}L${n1(colAt(k, yb))} ${n1(yb)}Z`;
    }
  }
  const far = rows[rows.length - 1];
  let lines = "";
  const nFar = reach(far);
  for (let k = -nFar; k <= nFar; k++) lines += `M${n1(colAt(k, far))} ${n1(far)}L${n1(colAt(k, Y1 + 34))} ${n1(Y1 + 34)}`;
  for (const y of rows) lines += `M${X0} ${n1(y)}H${X1}`;
  return { cx, cy, yh, checks, lines, far };
}

/**
 * Stock: no place at all, and nearly no colour. A grey engraving (a sunburst, a woven medallion)
 * over a tiled floor drawn in perspective, with the rarity as an overtone: a wash of its tint
 * behind the word, and its ink on the medallion's beads and the line where wall meets floor.
 */
export function stock(L: CardLook & { tint2?: string }): string {
  const { cx, cy, yh, checks, lines, far } = stockPlan();
  const g = GRAPHITE;
  // The white glow behind the medallion is placed as a share of the wall it fills (344 units
  // tall). It came down with the medallion (stockPlan), 38 units: 0.42 + 38 / 344 = 0.53.
  return `<defs>${clip("w")}${hatch("far", 0, 4, g, 1, 0.26)}
    <radialGradient id="glow" cx="0.5" cy="0.53" r="0.55"><stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/><stop offset="0.6" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
    ${wash(L)}
    <linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${g}" stop-opacity="0.16"/><stop offset="0.5" stop-color="${g}" stop-opacity="0"/></linearGradient>
    <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${NEUTRAL.floor}" stop-opacity="0.9"/><stop offset="0.4" stop-color="${NEUTRAL.floor}" stop-opacity="0"/></linearGradient></defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${NEUTRAL.field}"/>
    <path d="${sunburst(cx, cy, 250, 900, 48, 0.5)}" fill="${g}" opacity="0.055"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${yh - Y0}" fill="url(#glow)"/>
    ${guilloche("r1", cx, cy, 194, 26, 18, 6, g, 1.1, 0.3)}
    ${guilloche("r2", cx, cy, 136, 32, 12, 5, g, 1.1, 0.22)}
    <circle cx="${cx}" cy="${cy}" r="232" fill="none" stroke="${g}" stroke-width="2" opacity="0.5"/>
    ${beadRing(cx, cy, 241, 10.1, 1.8, L.ink, 0.85)}
    <circle cx="${cx}" cy="${cy}" r="250" fill="none" stroke="${g}" stroke-width="1" opacity="0.5"/>
    <!-- the floor: far tiles blur into a ruled tone, near tiles are drawn one by one -->
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${Y1 - yh}" fill="${NEUTRAL.floor}"/>
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${n1(far - yh)}" fill="url(#far)"/>
    <path d="${checks}" fill="${g}" opacity="0.065"/>
    <path d="${lines}" fill="none" stroke="${g}" stroke-width="1" opacity="0.2"/>
    <!-- distance: the far tiles fade into the floor's own tone -->
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${Y1 - yh}" fill="url(#haze)"/>
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${Y1 - yh}" fill="url(#deep)"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#tint)"/>
    <line x1="${X0}" y1="${yh}" x2="${X1}" y2="${yh}" stroke="${L.ink}" stroke-width="3.2"/>
    <line x1="${X0}" y1="${yh + 6}" x2="${X1}" y2="${yh + 6}" stroke="${g}" stroke-width="1" opacity="0.6"/>
  </g>`;
}

/**
 * The dark stock face's plate (decisions.md #57): pewter, a warm mid grey. The owner chose it from
 * four (2026-11-27). Of the first, near-black plate: "I like A for the dark stock, but it's way too
 * dark"; then, of three lighter steps: "i actually really like pewter".
 *
 * - `field` and `floor`: the wall and the floor (a shade deeper).
 * - `line`: the engraving, pale where the light stock's is graphite. `lines` is how much stronger
 *   it is drawn than on the light stock: a pale line on a mid grey fades at the light stock's weight.
 * - `mark`: how far the rarity's tint is taken toward white for the beads and the line where the
 *   wall meets the floor (the light stock prints those in the rarity's ink, which is too dark here).
 * - `wall` and `pool`: THE LIGHT THE WORD STANDS IN. A letter's arms, legs, and shoes are dark ink,
 *   so on a dark plate they are lost unless the wall behind the word and the floor under it are
 *   lit. On the first, near-black plate the tiles seemed to float. A new dark face needs the same.
 * - `edge`: how much the corners fall off into shadow.
 */
export const PEWTER = { field: "#706b65", floor: "#615c56", line: "#efe6d2", lines: 1.4, mark: 0.4, wall: 0.18, pool: 0.26, edge: 0.13 } as const;

/**
 * Dark stock: the stock face's own engraving (stockPlan), printed on a pewter plate in pale line.
 * The rarity is still an overtone and never the plate: a glow of its tint behind the word, and its
 * tint on the medallion's beads and the line where wall meets floor. Grey first, as the light
 * stock is (starl3xx, 2026-11-25: "grayscale with rarity color overtones").
 */
export function darkStock(L: CardLook): string {
  const { cx, cy, yh, checks, lines, far } = stockPlan();
  const P = PEWTER;
  const g = P.line;
  const o = (v: number) => n1(v * P.lines * 100) / 100; // a line's strength, from the light stock's
  const mark = mix(L.tint, "#ffffff", P.mark);
  const light = mix(L.tint, "#f3ecdc", 0.72);
  // The glow follows the rarity's wash, but less steeply than the light stock's: on grey a faint
  // tint is lost, so even the lightest wash (the green) keeps a little over half. Its place is a
  // share of the wall, as the light stock's is, and it came down with the medallion (stockPlan)
  // by the same 38 units: 0.44 + 38 / 344 = 0.55.
  const glow = 0.3 * Math.min(1, 0.55 + L.wash * 0.5);
  return `<defs>${clip("w")}${hatch("far", 0, 4, g, 1, o(0.2))}
    <radialGradient id="glow" cx="0.5" cy="0.55" r="0.6"><stop offset="0" stop-color="${L.tint}" stop-opacity="${n1(glow * 100) / 100}"/><stop offset="0.45" stop-color="${L.tint}" stop-opacity="${n1(glow * 38) / 100}"/><stop offset="1" stop-color="${L.tint}" stop-opacity="0"/></radialGradient>
    ${lightPool("wall", cx, yh - 46, 640, 190, light, P.wall)}
    ${lightPool("pool", cx, FEET_Y + 4, 640, 92, light, P.pool)}
    <radialGradient id="edge" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="${P.edge}"/></radialGradient>
    <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.floor}" stop-opacity="0.92"/><stop offset="0.42" stop-color="${P.floor}" stop-opacity="0"/></linearGradient></defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${P.field}"/>
    <path d="${sunburst(cx, cy, 250, 900, 48, 0.5)}" fill="${g}" opacity="${o(0.05)}"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${yh - Y0}" fill="url(#glow)"/>
    ${guilloche("r1", cx, cy, 194, 26, 18, 6, g, 1.1, o(0.34))}
    ${guilloche("r2", cx, cy, 136, 32, 12, 5, g, 1.1, o(0.26))}
    <circle cx="${cx}" cy="${cy}" r="232" fill="none" stroke="${g}" stroke-width="2" opacity="${o(0.5)}"/>
    ${beadRing(cx, cy, 241, 10.1, 1.8, mark, 0.95)}
    <circle cx="${cx}" cy="${cy}" r="250" fill="none" stroke="${g}" stroke-width="1" opacity="${o(0.5)}"/>
    <!-- the light the word stands in, on the wall behind it -->
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${yh - Y0}" fill="url(#wall)"/>
    <!-- the floor: far tiles blur into a ruled tone, near tiles are drawn one by one -->
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${Y1 - yh}" fill="${P.floor}"/>
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${n1(far - yh)}" fill="url(#far)"/>
    <path d="${checks}" fill="${g}" opacity="${o(0.07)}"/>
    <path d="${lines}" fill="none" stroke="${g}" stroke-width="1" opacity="${o(0.2)}"/>
    <!-- distance: the far tiles fade into the floor's own tone -->
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${Y1 - yh}" fill="url(#haze)"/>
    <!-- the light the word stands in, on the floor under it -->
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${Y1 - yh}" fill="url(#pool)"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#edge)"/>
    <line x1="${X0}" y1="${yh}" x2="${X1}" y2="${yh}" stroke="${mark}" stroke-width="3.2"/>
    <line x1="${X0}" y1="${yh + 6}" x2="${X1}" y2="${yh + 6}" stroke="${g}" stroke-width="1" opacity="${o(0.55)}"/>
  </g>`;
}

// ---------------------------------------------------------------------------------------------
// The places: sixteen faces, each a drawing of its own in ./faces. The owner locked each as a
// final design, and tests/face-pins.test.ts holds each to the picture he approved, character for
// character. So a drawing there changes only with his word, and then its pin changes in the same
// commit.
//
// The first nine (starl3xx, 2026-11-28: "lock it in", "is locked!", "is perfect; lock it in"):
// five replaced the faces the game had (the Stage, the Trophy Case, Spring, Outer Space, the
// Bookshelf: each redrawn on its own layout, every big outline where it was), and four were new
// (the Sea Floor, the Marquee, Night Rooftop, Holidays 2026).
//
// Seven more, each locked on its own a day later (2026-11-29; the pins quote him face by face):
// the Writer's Desk, Bedtime, Winter Hill, the Telephone Wire, the Zen Garden, Synthwave, and the
// Gondola. lib/scenes says who has which.
// ---------------------------------------------------------------------------------------------

// Standing on a curve (./faceParts says how). Each face draws its ground as the very circle the
// word stands on here, so a letter's shoes rest on the drawn line wherever it stands.
// - Two DOMES the word stands on top of: Spring's knoll, which Winter Hill's snow shares exactly,
//   and Outer Space's little planet. The middle letter is highest; the others are lowered.
// - Two HOLLOWS the word stands in: the sag of a deck (the Zen Garden's rope bridge, the
//   Gondola's boat) and the deeper sag of a wire (the Telephone Wire). The middle letter is
//   lowest, on the feet line, and the others are LIFTED above it: a hollow's `drop` is negative.
//   Everything that stands a letter on a face must take a negative drop as it takes a positive one.
// No other face has curved ground.
export { groundOf, type Footing, type Ground } from "./faceParts";
export const GROUND: Partial<Record<SceneId, Ground>> = {
  spring: groundOf(dome(KNOLL)),
  space: groundOf(dome(PLANET)),
  winterhill: groundOf(dome(KNOLL)),
  zengarden: groundOf(hollow(SAG)),
  telephonewire: groundOf(hollow(WIRE)),
  gondola: groundOf(hollow(SAG)),
};


/**
 * The frame every card wears, over its art: an edge rule, a chain border in the rarity's ink, and
 * the window's rule. The rarity's mark is set into each corner, the way a note carries its number
 * in its corners, so the rarity is part of the frame and needs no box of its own.
 */
export function frame(L: CardLook, tier: Tier): string {
  const o = 13; // the edge rule
  const c = 33; // a corner piece's side
  const b0 = 17.5; // the border's band
  const bh = 20;
  const hx = o + c;
  const hw = W - 2 * hx;
  const vy = o + c;
  const vh = H - 2 * vy;
  const hl = hw / Math.round(hw / 23);
  const vl = vh / Math.round(vh / 23);
  // the game's own mark (lib/tierMark: three flat paths in a 20 × 20 box), set into the piece
  const m = 23;
  const mark = tierMarkPaths(tier)
    .map((q) => `<path d="${q.d}" fill="${q.fill}" opacity="${q.opacity}" stroke="${q.stroke}" stroke-width="${q.strokeWidth}" stroke-linejoin="round"/>`)
    .join("");
  const corner = (x: number, y: number) => `<rect x="${x}" y="${y}" width="${c}" height="${c}" rx="8" fill="${CARD_PAPER}" stroke="${L.ink}" stroke-width="2.2"/><g transform="translate(${n1(x + (c - m) / 2)} ${n1(y + (c - m) / 2)}) scale(${m / 20})">${mark}</g>`;
  return `<defs>
    ${chain("ct", hl, bh, L.ink, `translate(${hx} ${b0})`)}${chain("cb", hl, bh, L.ink, `translate(${hx} ${H - b0 - bh})`)}
    ${chain("cl", vl, bh, L.ink, `translate(${b0 + bh} ${vy}) rotate(90)`)}${chain("cr", vl, bh, L.ink, `translate(${W - b0} ${vy}) rotate(90)`)}</defs>
    ${rule(o, o, W - 2 * o, H - 2 * o, 18, L.ink, 2.4)}
    <rect x="${hx}" y="${b0}" width="${hw}" height="${bh}" fill="url(#ct)"/><rect x="${hx}" y="${H - b0 - bh}" width="${hw}" height="${bh}" fill="url(#cb)"/>
    <rect x="${b0}" y="${vy}" width="${bh}" height="${vh}" fill="url(#cl)"/><rect x="${W - b0 - bh}" y="${vy}" width="${bh}" height="${vh}" fill="url(#cr)"/>
    ${rule(WIN.x, WIN.y, WIN.w, WIN.h, WIN.r, L.ink, 3)}
    ${corner(o, o)}${corner(W - o - c, o)}${corner(o, H - o - c)}${corner(W - o - c, H - o - c)}`;
}


/** Faces printed on a dark plate: the card's own light is shown fainter over them (white shows far
 *  more on navy or pewter than on a pale face), and a hungry word's face fades less (at the full
 *  amount a dark plate would stop being dark): globals.css, .cf-dark. Night Rooftop is a night sky.
 *  The Marquee is a lit sign on a dark wall: faded as a plain face is, its wall and its sign washed
 *  out to one pale fog (the owner, 2026-11-28: "dark face for marquee is good"). Three of the seven
 *  faces of 2026-11-29 are night pictures, each drawn as a dark face with the word standing in
 *  light (its own file says where the light is): Bedtime (a night-blue wall and a window with the
 *  moon in it), Winter Hill (a navy sky under the northern lights), and Synthwave (an aubergine
 *  dusk over a dark plane). */
export const DARK_SCENES: ReadonlySet<SceneId> = new Set<SceneId>(["darkstock", "space", "rooftop", "marquee", "bedtime", "winterhill", "synthwave"]);

/** Faces that are pale all over (the light stock card: grey engraving on paper). The card's light
 *  is drawn in light lines (./light), which show on such a face only by breaking the engraving
 *  under them, so there they are drawn stronger, and are still the quietest of all: globals.css,
 *  .cf-pale. A face in neither list has colour, and takes the middle strength. */
export const PALE_SCENES: ReadonlySet<SceneId> = new Set<SceneId>(["stock"]);

/**
 * Faces where the word stands on a CREST: the ground's top edge is the very line the shoes rest
 * on, and behind it is sky (Spring's hill, Outer Space's little world, Winter Hill's hill of snow,
 * which is Spring's own circle under a night sky). There only the part of a letter's ground shadow
 * at or below that line is drawn (components/game/tileShapes, SHADOW_LINES_CREST), because the
 * rest would lie on the sky. The owner, 2026-11-28, of Spring: "the shadows shouldn't go above the
 * arc. There's nothing for the shadow to land on."; and "It's the same for anything else that's
 * curved, like the outer space one".
 *
 * **Named on purpose, never worked out from GROUND.** A curved ground is not always a crest: a
 * bridge's deck seen from above curves too, and its floor runs on behind the feet, so there the
 * shadow stays whole, as it does on every flat floor. **The Zen Garden and the Gondola are exactly
 * that:** each has a curved GROUND (the sag of a rope bridge, and of a boat) and a deck drawn with
 * depth, its far edge above the shoes' line and its near edge below it, so a letter's whole shadow
 * lies on boards. Neither is in this list, and neither is to join it. A new face joins this list
 * only when its ground ends at the feet line with nothing behind it to take a shadow. Every face
 * here has a GROUND (a crest is a curve), and a test holds that.
 *
 * All three renderers of a card's front ask this one list: the game (scenes/SceneFrame), the
 * server's pictures (app/_og/wordCard), and the share video (cards/loop/liveFront).
 */
export const CREST_SCENES: ReadonlySet<SceneId> = new Set<SceneId>(["spring", "space", "winterhill"]);

/**
 * Faces where the word PERCHES (decisions.md #86): the letters stand on a line with only air
 * behind it and under it (the Telephone Wire's cable between two poles). **A letter that
 * perches has NO ground shadow at all.** It is the crest's rule taken to its end. On a crest
 * the owner cut the shadow at the line
 * the shoes rest on ("the shadows shouldn't go above the arc. There's nothing for the shadow to
 * land on.", 2026-11-28); under a wire there is nothing for any part of it to land on. He approved
 * the rule with the face that needs it (2026-11-29: "omfg telephone wire is PERFECT... lock it
 * in").
 *
 * **Named on purpose, as CREST_SCENES is, and never worked out from GROUND:** the Zen Garden's
 * bridge and the Gondola's boat are hollows too, and their letters keep a whole shadow. A face is
 * a perch or a crest, never both (a crest keeps the shadow's lower lines; a perch keeps none), and
 * every perch has a GROUND (a wire hangs in a curve). A test holds both.
 *
 * All three renderers of a card's front ask this one list, as they ask the crest's: the game
 * (scenes/SceneFrame, which asks it of BOTH faces while a face change is in flight, so no shadow
 * hangs in the air or comes back under a letter still on the wire), the server's pictures
 * (app/_og/wordCard), and the share video (cards/loop/liveFront). Each tells its letters with the
 * `perch` prop (the rig's TileCharacter, the server's OgTile), and the lines themselves are
 * components/game/tileShapes `shadowLines`: a perch wins over a crest. Only the shadow goes; a
 * perched letter keeps its shoes. tests/crest-shadow.test.tsx holds all three to the list.
 */
export const PERCH_SCENES: ReadonlySet<SceneId> = new Set<SceneId>(["telephonewire"]);

/**
 * The faces printed in the word's rarity: the two stock faces. Every other face is a place with
 * inks of its own, the same picture for every word. **Anything that keeps a face's picture must
 * keep these per rarity** (SceneFrame's `sceneArtImage` does): the cache once named the light stock
 * alone, and every dark stock card on a page took the colour of the first rarity drawn (Bugbot on
 * #303). A new face that takes the rarity joins this list, and a test holds the list to the drawings.
 */
export const RARITY_FACES: ReadonlySet<SceneId> = new Set<SceneId>(["stock", "darkstock"]);

/** Each face's art for the window. Only the faces in RARITY_FACES take the rarity. */
const ART: Record<SceneId, (L: CardLook) => string> = {
  stock,
  darkstock: darkStock,
  stage: () => stage(),
  bookshelf: () => bookshelf(),
  writersdesk: () => writersdesk(),
  bedtime: () => bedtime(),
  spring: () => spring(),
  winterhill: () => winterhill(),
  trophy: () => trophy(),
  marquee: () => marquee(),
  telephonewire: () => telephonewire(),
  space: () => space(),
  seafloor: () => seafloor(),
  rooftop: () => rooftop(),
  zengarden: () => zengarden(),
  synthwave: () => synthwave(),
  gondola: () => gondola(),
  holidays2026: () => holidays2026(),
};

/**
 * A scene's art (the window's picture) for a word of this rarity, as SVG markup for svgDoc. `look`
 * is a collab word's own look in place of its rarity's (lib/collabLook.ts): the stock card is then
 * the collab stock, in the set's two colors.
 */
export function cardArt(scene: SceneId, tier: Tier, look?: CardLook & { tint2?: string }): string {
  return ART[scene](look ?? CARD_LOOKS[tier]);
}

/** The frame for a word of this rarity, as SVG markup for svgDoc. A collab word's is printed in its look's ink; its corners still carry its rarity's mark. */
export function cardFrame(tier: Tier, look?: CardLook): string {
  return frame(look ?? CARD_LOOKS[tier], tier);
}

/**
 * Where a letter stands: `s` is its centre, in card units from the card's centre. On level ground
 * that is the feet line, upright. On curved ground it is lowered to the curve and turned to it,
 * about its own feet.
 */
export function footingFor(scene: SceneId, s: number): Footing {
  return GROUND[scene]?.(s) ?? { drop: 0, deg: 0 };
}
