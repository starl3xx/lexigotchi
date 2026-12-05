/**
 * The Writer's Desk (round four, N6). A close view of a writing desk against a papered wall: the
 * word stands on the desk's blotter, a gilt-framed sea chart hangs over it, an inkwell and its quill
 * stand at the left, a banker's lamp and a stack of blank paper at the right.
 *
 * VERSION 2 (the owner, 2026-11-29: "the writer's desk is almost perfect, with a few changes"). Three
 * things changed, his, and nothing else moved: (1) the wall is a petrol blue where version 1's was
 * a grey green (`wall`, below, says how he chose it; the paper's pattern is version 1's, and only
 * its inks changed); (2) the lamp's light is a fan from the bulb, not lines falling from the
 * shade's rim; (3) the framed landscape is an antique chart of an imaginary archipelago.
 *
 * It is the owner's draft, rebuilt on the card's measures and in the game's engraving:
 *
 * - THE GROUND IS THE DESK TOP, seen from a little above, in one-point perspective. Its far edge
 *   (where it meets the wainscot) is at y 406, above the feet; its near edge (the top of the moulded
 *   lip) is at y 528, below them. The vanishing point is (600, -150), far above the card: the splay
 *   is plain but gentle. The desk is wider than the window, so its ends run off both sides, and its
 *   front (one long drawer, two brass pulls clear of the ribbon) runs off the bottom.
 * - THE BLOTTER lies in that perspective, under the whole word (far edge y 418, near edge y 498):
 *   its two sides, the leather ends' seams, and the faint ruling on its sheet all run to the
 *   vanishing point (`P`, below, places a point on the desk, so nothing squared to the desk can run
 *   anywhere else). The sheet is PALE blotting paper, a pale sage, so the letters' dark shoes and
 *   their ruled shadows read on it; the oxblood leather of his draft is the two ends that hold the
 *   sheet, each with a gilt tooled line. The sheet is as wide as the shadows need (x 214 to 986 on
 *   the feet line), so with its ends the pad's near edge is x 136 to 1064.
 * - BEHIND THE WORD IS QUIET: the wall's paper is a low stripe, the wainscot is ONE long plain panel
 *   (its stiles stand outside x 180 to 1020), and its cap rail is one level line at y 326 to 339,
 *   between the tiles' tops and the hands.
 * - THE PICTURE hangs centred and is CUT by the card's top edge: we see its two sides, its lower
 *   rail, and the lower part of a sea chart on a light cream sheet. The chart is composed for the
 *   part that shows: a compass rose whole in its upper right (its top 13 units under the card's
 *   edge), islands with an etched coast, a dotted route, faint rhumb lines, a neatline, a scale
 *   bar. Its lower edge (y 248) is above the letters' eyes.
 * - THE LAMP THROWS ITS LIGHT DOWN, from one place: a fan of fine pale rays from the bulb under the
 *   shade's middle, widening to an oval pool of pale ruled lines on the desk and the blotter's end;
 *   and a faint warm glow on the wall under the shade that has no edge and is gone before the word.
 * - Everything that stands on the desk stands at the two sides, outside x 180 to 1020 at the
 *   word's height: the inkwell (the quill's feather rises against the wall left of x 180), the
 *   lamp's foot, the paper, and a folded letter with its seal. The paper and the letter are squared
 *   to the desk and drawn with `P`, so their sides run to the vanishing point; the inkwell and the
 *   lamp are round, and their feet are ovals as flat as the desk is seen.
 *
 * Not in his draft or his notes, and each easy to strike: the folded letter (`letter`), the sprigs
 * in the wall's paper (`wdmot`), the rope moulding on the desk's lip (`gadA`, `gadB`), the pale
 * stringing line on the drawer; and on the chart the hill marks and sand stipple inland, the shoals
 * in the sea (`sand`), the graduated band in the neatline (`band`), and the ochre wash along the coast.
 *
 * THE LIGHT comes from the lamp's side, the upper right, for every form: a lit side on the right of
 * each thing and on what faces up, a ruled shade on its left and on what faces down. Nothing is
 * mirrored, so no shade flips.
 *
 * Distance is lighter: the desk's front is the darkest wood, its top is lit, the wainscot behind is
 * a paler and cooler walnut with fainter lines, the wall fainter again.
 */
import { n1, rng } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { X0, X1, Y0, Y1, clip, lightPool, mix } from "../faceParts";
import { bandD, beadsAlong, boss, cubic, curveOf, join, offset, pathD, ticksD, type Curve, type Pt } from "../kit";

const CX = 600;
/** The vanishing point is (CX, VY): everything on the desk that runs back runs to it. */
const VY = -150;
/** How large a thing on the desk is drawn at card height y: 1 on the feet line, less behind it. */
const sc = (y: number) => (y - VY) / (FEET_Y - VY);
/** A point on the desk: X units left or right of the middle (measured on the feet line), at card height y, raised h. */
const P = (X: number, y: number, h = 0): Pt => [CX + X * sc(y), y - h * sc(y)];
const pt = (p: Pt) => `${n1(p[0])} ${n1(p[1])}`;
const poly = (...ps: Pt[]) => `M${ps.map(pt).join("L")}Z`;
const line = (a: Pt, b: Pt) => `M${pt(a)}L${pt(b)}`;
const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;

const ink = "#2e221c";
const o2 = (v: number) => Math.round(v * 100) / 100;

/**
 * The wall's inks: a petrol blue, toward teal. They are the drawing's own; it takes no argument.
 *
 * Version 1's wall was a grey green, and the owner asked for others (2026-11-29: "I'd like to see a
 * couple of different options for the wallpaper other than green ... i'm thinking in context of the
 * other faces and having variety"). The Trophy Case's wall is a green already. He was shown three
 * in its place, an old gold, a mulberry, and this petrol blue, and chose this one: "N6-C! Lock it
 * in!". It is greener and deeper than Bedtime's periwinkle and the Stage's slate. The paper's
 * PATTERN is version 1's: only its inks changed. The three walls he did not choose are not kept.
 *
 * - `ground`: the paper's ground.
 * - `stripe`, `stripeOp`: the deeper stripe, and how strongly it prints.
 * - `lite`, `liteK`: the pale ink of the pin lines, the hair lines, and the sprigs, and how strongly
 *   it prints (1 is the strength it had on version 1's wall).
 * - `rule`, `ruleOp`: the upright ruling over the whole wall, its ink and its strength.
 * - `vig`, `vigOp`: the darkening toward the card's corners, its ink and its strength at the corner.
 * - `glow`, `glowOp`: the lamp's faint glow on the wall, its tint and its strength at its middle.
 */
const WALL_GROUND = "#3d6670";
const wall = {
  ground: WALL_GROUND,
  stripe: mix(WALL_GROUND, ink, 0.34),
  stripeOp: 0.3,
  lite: mix(WALL_GROUND, "#dcebe6", 0.5),
  liteK: 1,
  rule: ink,
  ruleOp: 0.15,
  vig: ink,
  vigOp: 0.3,
  glow: "#fff1cc",
  glowOp: 0.38,
};
// the Stage's golds, for everything gilt or brass
const gold = "#c9a65c";
const goldDeep = "#a8853f";
const goldLite = "#ecd9a0";
// the wainscot: walnut, the farthest wood, so a step paler and cooler than the desk. A first, lighter tan
// (#9b7d5e) read as the Trophy Case's oak at a thumbnail's size; this is nearer his draft's dark panels.
const pan = "#8b6f59";
const panLite = "#b39a80";
const panDeep = "#6b523f";
// the desk: mahogany. Its top is lit; its front is the nearest wood and the darkest
const top = "#93603f";
const topLite = "#b98660";
const front = "#70432f";
const frontLite = "#8c593d";
// the blotter: oxblood leather ends, and a sheet of pale sage blotting paper
const ox = "#823b37";
const oxDeep = mix(ox, ink, 0.4);
const sage = "#d6dec6";
const cream = "#f4ecd6";
const creamDeep = "#d9cdaf";
// the map: a light cream sheet, its land a shade of sand with an ochre wash along the coast, and an old red ink
// for the route, the landing, and the rose's quarter points
const mapSea = "#f3ecd8";
const mapLand = "#eadfc0";
const mapWash = "#c9b684";
const mapRed = "#8f4a3d";
// the lamp's glass, and its light
const glass = "#33705d";
const glassDeep = "#24503f";
const glassLite = "#8fc0a6";
const lamp = "#fff1cc";

// The measures.
const CAP = 326; // the wainscot's cap rail: its top (between the tiles' tops, y 290, and the hands, y 370)
const YB = 406; // the desk top's far edge, where the wainscot meets it
const YF = 528; // its near edge: the top of the moulded lip
const LIP = 18;
const [BF, BN] = [418, 498]; // the blotter's far and near edges
const SHEET = 386; // half the pale sheet's width, on the feet line
const END = 44; // a leather end's width, on the feet line
const PAD = SHEET + END;

// ---------------------------------------------------------------------------------------------
// EVERY RULING IN THIS FACE IS REAL LINES, NOT A <pattern>. The server's renderer drops or beads a
// fine pattern when it draws the card smaller than 1,200 units wide (the X link picture draws it
// 960 wide: there the mountain's hatching came out flat, the sky's ruling was gone, and the wall's
// stripes and sprigs moved). It draws real lines right at every size. So each ruling is ONE path of
// lines, of one colour, width, and opacity, cut to the shape it shades by a clip path where the
// shape is not a plain box. The three pieces below rule the lines exactly where the kit's `hatch()`
// pattern would put them (the same angle, gap, and place), so the browser's picture is the same.
// ---------------------------------------------------------------------------------------------
/** Level lines `gap` apart across a box, where `hatch(id, 0, gap)` rules them: at y = gap/2, gap/2 + gap, and so on. */
function levelD(gap: number, x0: number, x1: number, y0: number, y1: number): string {
  let d = "";
  for (let y = Math.ceil((y0 - gap / 2) / gap) * gap + gap / 2; y <= y1; y += gap) d += `M${n1(x0)} ${n1(y)}H${n1(x1)}`;
  return d;
}
/** Upright lines `gap` apart across a box, where `hatch(id, 90, gap)` rules them. */
function uprightD(gap: number, x0: number, x1: number, y0: number, y1: number): string {
  let d = "";
  for (let x = Math.ceil((x0 - gap / 2) / gap) * gap + gap / 2; x <= x1; x += gap) d += `M${n1(x)} ${n1(y0)}V${n1(y1)}`;
  return d;
}
/** Slanted lines across a box, where `hatch(id, deg, gap)` rules them: a line is every point with y·cos − x·sin = gap/2 + gap·m. */
function ruleD(deg: number, gap: number, x0: number, y0: number, x1: number, y1: number): string {
  const a = (deg * Math.PI) / 180;
  const [c, sn] = [Math.cos(a), Math.sin(a)];
  const vs = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => y * c - x * sn);
  let d = "";
  for (let m = Math.ceil((Math.min(...vs) - gap / 2) / gap); gap / 2 + gap * m <= Math.max(...vs); m++) {
    const v = gap / 2 + gap * m;
    // the line is (−v·sin, v·cos) + t·(cos, sin): keep the part of it inside the box
    const tx = [(x0 + v * sn) / c, (x1 + v * sn) / c];
    const ty = [(y0 - v * c) / sn, (y1 - v * c) / sn];
    const [t0, t1] = [Math.max(Math.min(...tx), Math.min(...ty)), Math.min(Math.max(...tx), Math.max(...ty))];
    if (t1 - t0 > 0.5) d += `M${n1(-v * sn + t0 * c)} ${n1(v * c + t0 * sn)}L${n1(-v * sn + t1 * c)} ${n1(v * c + t1 * sn)}`;
  }
  return d;
}
/** Lines cut to a shape: the shape is the clip path `id`. */
const ruled = (id: string, d: string, w: number, op: number) => `<g clip-path="url(#${id})"><path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" opacity="${op}"/></g>`;
const use = (id: string, x: number, y: number) => `<use href="#${id}" xlink:href="#${id}" x="${x}" y="${y}"/>`;

/** A closed coast through `pts`: a smooth curve as real Bézier pieces (`d`), and the same coast as points to draw along (`c`). */
function coast(pts: Pt[]): { d: string; c: Curve } {
  const n = pts.length;
  let d = `M${pt(pts[0])}`;
  const walked: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
    walked.push(...cubic(p1, c1, c2, p2, 6).slice(i ? 1 : 0));
  }
  return { d: d + "Z", c: curveOf(walked) };
}

/** A shadow on the desk, ruled as the game rules the shadow under each letter: level lines that fill an oval. ONE path. */
function ruledOval(cx: number, cy: number, rx: number, ry: number, gap: number): string {
  let d = "";
  for (let dy = -ry + gap / 2; dy < ry; dy += gap) {
    const f = Math.sqrt(1 - (dy / ry) ** 2);
    d += `M${n1(cx - rx * f)} ${n1(cy + dy)}H${n1(cx + rx * f)}`;
  }
  return d;
}
const shadow = (d: string) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round" opacity="0.5"/>`;

/** The Writer's Desk, as the owner locked it (2026-11-29: "N6-C! Lock it in!"): the petrol blue wall (`wall`, above). */
export function writersdesk(): string {
  const G = rng(7); // the desk top's grain

  // ---- the wall: a striped paper, ruled. One tile is a deeper stripe with a pin line each side, and a small sprig in the paler stripe. ----
  const sprig = "M0 -8.4Q3.2 -3.6 0 0.8Q-3.2 -3.6 0 -8.4ZM0.6 0.8Q6 -0.8 7.4 -5.6Q2.4 -4.4 0.6 0.8ZM-0.6 0.8Q-6 -0.8 -7.4 -5.6Q-2.4 -4.4 -0.6 0.8ZM0 3.4Q3.6 4 4.8 7.6Q1 6.8 0 3.4ZM0 3.4Q-3.6 4 -4.8 7.6Q-1 6.8 0 3.4Z";
  const five = `${dot(0, 0, 1.5)}${dot(-4.4, 0, 0.9)}${dot(4.4, 0, 0.9)}${dot(0, -4.4, 0.9)}${dot(0, 4.4, 0.9)}`;
  // The paper repeats every 62 units across and 76 down, from (60, 18). One repeat's ornaments are drawn once
  // (`wdmot`), a column of four of them once (`wdcol`), and the column is placed nineteen times; the stripes, the
  // pin lines, and the wall's upright ruling are each one path.
  const motif = `<g id="wdmot"><path d="${sprig}" transform="translate(44 20)" fill="${wall.lite}" fill-opacity="${o2(0.3 * wall.liteK)}"/><path d="${five}" transform="translate(44 58)" fill="${wall.lite}" fill-opacity="${o2(0.26 * wall.liteK)}"/><path d="M13 55.2l2.4 2.8l-2.4 2.8l-2.4 -2.8Z${dot(13, 20, 1.3)}" fill="${wall.lite}" fill-opacity="${o2(0.24 * wall.liteK)}"/></g>
    <g id="wdcol">${[0, 1, 2, 3].map((j) => use("wdmot", 0, 76 * j)).join("")}</g>`;
  let [stripes, pins, hairs, cols] = ["", "", "", ""];
  for (let k = -1; k < 18; k++) {
    const x = 60 + 62 * k;
    cols += use("wdcol", x, 18);
    if (k < 0) continue;
    stripes += `M${x} ${Y0}h26V${CAP}h-26Z`;
    pins += `M${n1(x + 0.7)} ${Y0}V${CAP}M${n1(x + 25.3)} ${Y0}V${CAP}`;
    hairs += `M${n1(x + 4.6)} ${Y0}V${CAP}M${n1(x + 21.4)} ${Y0}V${CAP}`;
  }
  const paper = `<path d="${stripes}" fill="${wall.stripe}" fill-opacity="${wall.stripeOp}"/><path d="${pins}" fill="none" stroke="${wall.lite}" stroke-width="1.1" stroke-opacity="${o2(0.3 * wall.liteK)}"/><path d="${hairs}" fill="none" stroke="${wall.lite}" stroke-width="0.8" stroke-opacity="${o2(0.16 * wall.liteK)}"/>${cols}
    <path d="${uprightD(4, X0, X1, Y0, CAP)}" fill="none" stroke="${wall.rule}" stroke-width="0.9" opacity="${wall.ruleOp}"/>`;

  // ---- the picture: a gilt frame with a real moulding (a back edge, an ogee, a torus set with pearls, a cove, a sight slip), cut by the card's top ----
  const [FX0, FX1, FYB] = [404, 796, 248];
  // The frame's sides, and the picture in it, stop exactly AT the window's top edge (and the drawer's shapes exactly
  // at its bottom edge): the border cuts them there. When the card is drawn 960 wide the window's edge falls inside
  // a row of pixels, and along that one row the browser and the server mix a pile of solid shapes differently (the
  // server's row is paler). Ending the shapes on the edge took that row out of the drawer's foot. It is still there
  // across the frame's top, where five mouldings lie one over another (about 310 pixels of the gate's count), and it
  // is left there on purpose: on a card that row is under the card's own 3-unit window rule (./scenes, `frame`), so
  // it is never seen, and laying the mouldings side by side to remove it let the paper show faintly down the
  // frame's sides in the browser.
  const FT = Y0;
  const U = (i: number) => `M${FX0 + i} ${FT}V${FYB - i}H${FX1 - i}V${FT}`;
  const rail = (side: "l" | "r" | "b", a: number, b: number) =>
    side === "l" ? `M${FX0 + a} ${FT}V${FYB - a}L${FX0 + b} ${FYB - b}V${FT}Z` : side === "r" ? `M${FX1 - a} ${FT}V${FYB - a}L${FX1 - b} ${FYB - b}V${FT}Z` : `M${FX0 + a} ${FYB - a}H${FX1 - a}L${FX1 - b} ${FYB - b}H${FX0 + b}Z`;
  const [SX0, SX1, SYB] = [FX0 + 32, FX1 - 32, FYB - 32]; // the sight: what shows of the picture
  const pearls = [curveOf([[FX0 + 17, Y0 + 5], [FX0 + 17, FYB - 30]]), curveOf([[FX0 + 30, FYB - 17], [FX1 - 30, FYB - 17]]), curveOf([[FX1 - 17, Y0 + 5], [FX1 - 17, FYB - 30]])];
  // the shadow the frame lays on the wall, to its left and under it: ruled, each line fainter than the one before
  let cast = "";
  [3.2, 6.8, 10.8, 15.4].forEach((d, i) => {
    cast += `<path d="M${n1(FX0 - d)} ${Y0}V${n1(FYB + d)}H${n1(FX1 - 14)}" fill="none" stroke="${ink}" stroke-width="1.2" opacity="${n1((0.34 - i * 0.07) * 100) / 100}"/>`;
  });
  // ---- THE MAP (version 2; the owner: "the picture behind the desk is too generic ... An antique map /
  // imaginary archipelago: Etched coastline, dotted sea route, subtle rhumb lines, and a crisp compass rose in the
  // upper-right corner"). A sea chart on a light cream sheet, composed for the part of the sheet that shows under
  // the card's top edge: the rose stands whole in the upper right of it, the islands and the route fill the rest.
  // No place on it is a real one, and nothing on it is lettering.
  const M = rng(43); // the map's small marks
  // the islands, each a list of points round its coast (clockwise on the card)
  const ISLES: Pt[][] = [
    // the main island: a north cape, a peninsula to the east that hooks round a bay, a cape at the south-west
    [[478, 118], [486, 100], [506, 90], [522, 96], [536, 84], [552, 92], [562, 108], [584, 112], [596, 124], [588, 136], [570, 132], [556, 144], [560, 160], [544, 170], [520, 164], [506, 172], [488, 160], [492, 142], [480, 134]],
    // the second island, under the rose
    [[628, 168], [640, 156], [660, 152], [676, 160], [692, 156], [700, 170], [690, 186], [668, 192], [650, 186], [636, 192], [626, 182]],
    // a small one to the north, and one that the card's top edge cuts (the chart goes on above)
    [[596, 66], [610, 58], [626, 62], [632, 74], [620, 82], [604, 80]],
    [[452, 40], [470, 32], [488, 40], [492, 54], [478, 64], [460, 60], [450, 50]],
    // islets
    [[585, 168], [592, 162], [600, 166], [601, 174], [593, 178], [586, 175]],
    [[604, 188], [610, 184], [616, 188], [613, 194], [606, 194]],
    [[724, 178], [731, 173], [738, 177], [737, 185], [729, 187]],
  ];
  const isles = ISLES.map(coast);
  const landD = isles.map((i) => i.d).join("");
  // the engraver's shore: short strokes off each coast into the sea, and a second, sparser and fainter row beyond them
  let [shoreA, shoreB] = ["", ""];
  isles.forEach((i, k) => {
    const big = k < 2;
    shoreA += ticksD(i.c, 2.7, -0.9, () => -(big ? 3.2 : 2.4) - 2.2 * M());
    shoreB += ticksD(i.c, 5.4, big ? -7.4 : -5.8, () => -1.6 - 1.6 * M(), 0, 1.4);
  });
  // inland: a few hills (a hump with its shaded side to the left, away from the lamp's light), and a stipple of sand
  const hill = (x: number, y: number, k: number) => `M${n1(x - 4.6 * k)} ${n1(y)}q${n1(2.6 * k)} ${n1(-1 * k)} ${n1(4.6 * k)} ${n1(-6.4 * k)}q${n1(1.6 * k)} ${n1(4.4 * k)} ${n1(5 * k)} ${n1(6.4 * k)}M${n1(x - 2.2 * k)} ${n1(y - 1.2 * k)}l${n1(1.5 * k)} ${n1(-2.6 * k)}M${n1(x - 0.6 * k)} ${n1(y - 0.9 * k)}l${n1(0.9 * k)} ${n1(-1.9 * k)}`;
  let hills = "";
  for (const [x, y, k] of [[500, 118, 1], [512, 112, 1.15], [525, 118, 1], [538, 110, 1.2], [550, 118, 0.95], [536, 96, 0.8], [530, 150, 0.9], [544, 156, 0.8], [576, 124, 0.75], [652, 172, 1], [664, 166, 1.1], [677, 174, 0.9]]) hills += hill(x, y, k);
  let sand = "";
  for (const [cx, cy, rx, ry, n] of [[498, 150, 9, 7, 9], [514, 138, 8, 5, 6], [684, 178, 7, 5, 7], [612, 70, 7, 5, 6], [648, 110, 9, 5, 7], [742, 196, 6, 4, 5], [566, 196, 8, 3, 6]]) {
    for (let i = 0; i < n; i++) {
      const [a, r] = [M() * Math.PI * 2, Math.sqrt(M())];
      sand += dot(cx + rx * r * Math.cos(a), cy + ry * r * Math.sin(a), 0.7);
    }
  }
  // the rhumb lines: sixteen winds from the rose's middle, and from two other points of the chart (one of them above
  // the part that shows), very fine and faint, behind everything
  const [RX, RY] = [710, 106];
  let rhumbs = "";
  for (const [x, y, from, to] of [[RX, RY, 0, 16], [524, 202, 8, 16], [592, 8, 1, 8]]) for (let k = from; k < (to as number); k++) rhumbs += `M${x} ${y}L${n1(x + 420 * Math.cos((k * Math.PI) / 8))} ${n1(y + 420 * Math.sin((k * Math.PI) / 8))}`;
  // the sea route: round dots from the island the top edge cuts, down the west of the main island, round its cape,
  // between the islets, to a landing on the second island, where a small cross marks the place
  const route = curveOf(join(cubic([470, 66], [456, 96], [452, 138], [476, 172], 14), cubic([476, 172], [500, 198], [562, 190], [600, 181], 14), cubic([600, 181], [612, 178], [618, 176], [627, 176], 4)));
  const [MX, MY] = [662, 177];
  // the rose: a ring with thirty-two marks, eight small points, four that stand between the winds, the four winds
  // over them (the north one longest, under a fleur), each point lit on its right half and inked on its left
  const at = (r: number, deg: number): Pt => [RX + r * Math.sin((deg * Math.PI) / 180), RY - r * Math.cos((deg * Math.PI) / 180)];
  const rosePoints = (tips: number[], len: (deg: number) => number, waist: number, half: number) => {
    let [lit, inked] = ["", ""];
    for (const a of tips) {
      lit += `M${RX} ${RY}L${pt(at(len(a), a))}L${pt(at(waist, a + half))}Z`;
      inked += `M${RX} ${RY}L${pt(at(len(a), a))}L${pt(at(waist, a - half))}Z`;
    }
    return { lit, inked };
  };
  const small = rosePoints([22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5], () => 16, 5.2, 22.5);
  const quarters = rosePoints([45, 135, 225, 315], () => 23, 6.4, 45);
  const winds = rosePoints([0, 90, 180, 270], (a) => (a ? 31 : 37), 7.4, 45);
  let marks = "";
  for (let k = 0; k < 32; k++) marks += `M${pt(at(23.6, k * 11.25))}L${pt(at(k % 4 ? 25.4 : 27, k * 11.25))}`;
  const star = (q: { lit: string; inked: string }, dark: string) => `<path d="${q.lit}" fill="#f8f2df" stroke="${ink}" stroke-width="0.9" stroke-linejoin="round"/><path d="${q.inked}" fill="${dark}" stroke="${ink}" stroke-width="0.9" stroke-linejoin="round"/>`;
  const fleur = `M0 -11.5Q3 -6 0 -0.6Q-3 -6 0 -11.5ZM1 -1Q5.8 -1.6 6.4 -6.4Q6.6 -8.6 4.6 -8.8Q5.2 -6.6 3.4 -5Q1.8 -3.4 1 -1ZM-1 -1Q-5.8 -1.6 -6.4 -6.4Q-6.6 -8.6 -4.6 -8.8Q-5.2 -6.6 -3.4 -5Q-1.8 -3.4 -1 -1ZM-3.6 0H3.6V1.6H-3.6Z`;
  const rose = `<circle cx="${RX}" cy="${RY}" r="27" fill="none" stroke="${ink}" stroke-width="1.4"/><circle cx="${RX}" cy="${RY}" r="23.6" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.8"/><path d="${marks}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.8"/>
    ${star(small, "#9a8f78")}${star(quarters, mapRed)}${star(winds, ink)}
    <circle cx="${RX}" cy="${RY}" r="2.4" fill="#f8f2df" stroke="${ink}" stroke-width="1"/>
    <path d="${fleur}" transform="translate(${RX} ${n1(RY - 39.4)})" fill="${ink}"/>`;
  // the neatline: two rules round the sheet with a graduated band between them, and a scale bar low at the left
  let band = `M${SX0 + 5} ${SYB - 9}h4v4h-4ZM${SX1 - 9} ${SYB - 9}h4v4h-4Z`;
  for (let k = 0; k < 17; k += 2) band += `M${SX0 + 5} ${SYB - 19 - 10 * k}h4v10h-4ZM${SX1 - 9} ${SYB - 19 - 10 * k}h4v10h-4Z`;
  for (let k = 1; k < 31; k += 2) band += `M${SX0 + 9 + 10 * k} ${SYB - 9}h10v4h-10Z`;
  const [BX, BY] = [454, 196];
  const chart = `<rect x="${SX0}" y="${Y0}" width="${SX1 - SX0}" height="${SYB - Y0}" fill="${mapSea}"/><rect x="${SX0}" y="${Y0}" width="${SX1 - SX0}" height="${SYB - Y0}" fill="url(#wdage)"/>
    <path d="${rhumbs}" fill="none" stroke="${ink}" stroke-width="0.6" opacity="0.2"/>
    <path d="${shoreA}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.5"/><path d="${shoreB}" fill="none" stroke="${ink}" stroke-width="0.7" opacity="0.26"/>
    <path d="${landD}" fill="${mapLand}"/><g clip-path="url(#wdland)"><path d="${landD}" fill="none" stroke="${mapWash}" stroke-width="7" opacity="0.5"/></g>
    <path d="${hills}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.7" stroke-linecap="round" stroke-linejoin="round"/><path d="${sand}" fill="${ink}" opacity="0.5"/>
    <path d="${landD}" fill="none" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>
    ${beadsAlong(route, 6.4, 1.2, mapRed, 0.9)}<path d="M${MX - 3.4} ${MY - 3.4}l6.8 6.8M${MX + 3.4} ${MY - 3.4}l-6.8 6.8" fill="none" stroke="${mapRed}" stroke-width="1.6" stroke-linecap="round"/>
    ${rose}
    <path d="M${BX} ${BY}h50v4h-50Z" fill="#f8f2df" stroke="${ink}" stroke-width="0.9"/><path d="M${BX} ${BY}h10v4h-10ZM${BX + 20} ${BY}h10v4h-10ZM${BX + 40} ${BY}h10v4h-10Z" fill="${ink}" opacity="0.85"/><path d="M${BX} ${BY - 2.4}v-2.4M${BX + 50} ${BY - 2.4}v-2.4M${BX + 25} ${BY - 2.4}v-1.6" fill="none" stroke="${ink}" stroke-width="0.8"/>
    <path d="${band}" fill="${ink}" opacity="0.62"/><path d="M${SX0 + 5} ${Y0}V${SYB - 5}H${SX1 - 5}V${Y0}" fill="none" stroke="${ink}" stroke-width="1.3"/><path d="M${SX0 + 9} ${Y0}V${SYB - 9}H${SX1 - 9}V${Y0}" fill="none" stroke="${ink}" stroke-width="0.8"/>
    <rect x="${SX1 - 9}" y="${Y0}" width="9" height="${SYB - Y0}" fill="url(#wdsight)"/>`;
  const frame = `${cast}
    <path d="${U(0)}Z" fill="${goldDeep}"/><path d="${U(0)}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="${U(4.5)}Z" fill="${gold}"/><path d="${rail("l", 4.5, 13)}${rail("b", 4.5, 13)}" fill="${goldDeep}" opacity="0.8"/><path d="${rail("r", 4.5, 13)}" fill="${goldLite}" opacity="0.6"/>
    <path d="${ticksD(curveOf([[FX0 + 4.5, Y0], [FX0 + 4.5, FYB - 13]]), 5.2, -0.6, -7.4, 5)}${ticksD(curveOf([[FX0 + 13, FYB - 4.5], [FX1 - 13, FYB - 4.5]]), 5.2, -0.6, -7.4, 5)}${ticksD(curveOf([[FX1 - 4.5, FYB - 13], [FX1 - 4.5, Y0]]), 5.2, -0.6, -7.4, 5)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.4"/>
    <path d="${U(13)}Z" fill="${gold}"/><path d="M${FX1 - 14.6} ${FT}V${FYB - 30}" fill="none" stroke="${goldLite}" stroke-width="1.4" opacity="0.9"/><path d="M${FX0 + 30} ${n1(FYB - 19.6)}H${FX1 - 30}" fill="none" stroke="${goldLite}" stroke-width="1.2" opacity="0.7"/>
    ${pearls.map((c) => `${beadsAlong(c, 7.6, 2.5, ink, 0.8)}${beadsAlong(c, 7.6, 1.6, goldLite)}`).join("")}
    <path d="${U(21)}Z" fill="${gold}"/><path d="${rail("r", 21, 28)}" fill="${goldDeep}" opacity="0.85"/>${ruled("wdrc", ruleD(58, 2.6, FX1 - 28, Y0, FX1 - 21, FYB - 21), 0.8, 0.36)}<path d="${rail("l", 21, 28)}${rail("b", 21, 28)}" fill="${goldLite}" opacity="0.55"/>
    <path d="${U(28)}Z" fill="${goldLite}"/>
    <g clip-path="url(#wdpic)">${chart}</g>
    <path d="${U(4.5)}M${FX0} ${FYB}L${SX0} ${SYB}M${FX1} ${FYB}L${SX1} ${SYB}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.6"/><path d="${U(13)}${U(21)}" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.7"/><path d="${U(28)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.55"/>
    <path d="${U(32)}" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linejoin="round"/>
    ${boss(FX0 + 17, FYB - 17, 8.4, gold, ink, goldLite, 8)}${boss(FX1 - 17, FYB - 17, 8.4, gold, ink, goldLite, 8)}`;

  // ---- the wainscot: a cap rail, ONE long plain panel behind the word, a stile and a small panel at each side ----
  const [SL, SR] = [172, 1028]; // the long panel's two ends: outside the word's quiet zone
  const sidePanel = (a: number, b: number) =>
    `<rect x="${a}" y="${CAP + 30}" width="${b - a}" height="${YB - CAP}" fill="${panDeep}" opacity="0.26"/><rect x="${a}" y="${CAP + 30}" width="${b - a}" height="12" fill="url(#wdrec)"/>
     <rect x="${a}" y="${CAP + 30}" width="${b - a}" height="${YB - CAP}" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.6"/><rect x="${a + 5.5}" y="${n1(CAP + 35.5)}" width="${b - a - 11}" height="${YB - CAP}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.3"/>`;
  // the long panel's figure: a few slow waves in the walnut's grain, faint enough to be tone
  const F = rng(19);
  let figure = "";
  for (let k = 0; k < 6; k++) {
    let x = SL + 10;
    figure += `M${x} ${n1(CAP + 22 + k * 10.6 + 3 * F())}`;
    while (x < SR - 10) {
      const w = Math.min(SR - 10 - x, 80 + 120 * F());
      figure += `q${n1(w / 2)} ${n1((F() - 0.5) * 8)} ${n1(w)} 0`;
      x += w;
    }
  }
  const wainscot = `<rect x="${X0}" y="${CAP}" width="${WIN.w}" height="${YB - CAP}" fill="${pan}"/><path d="${levelD(6, X0, X1, CAP + 12, YB)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.17"/><path d="${figure}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.15"/>
    <rect x="${SL - 26}" y="${CAP}" width="26" height="${YB - CAP}" fill="${panLite}" opacity="0.3"/><rect x="${SR}" y="${CAP}" width="26" height="${YB - CAP}" fill="${panLite}" opacity="0.3"/>
    ${sidePanel(X0 + 12, SL - 38)}${sidePanel(SR + 38, X1 - 12)}
    <path d="M${SL - 26} ${CAP + 13}V${YB}M${SR + 26} ${CAP + 13}V${YB}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.4"/>
    <path d="M${SL} ${CAP + 13}V${YB}M${SR} ${CAP + 13}V${YB}" fill="none" stroke="${ink}" stroke-width="1.4" opacity="0.6"/><path d="M${n1(SL + 5.5)} ${CAP + 13}V${YB}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.26"/><path d="M${n1(SR - 5.5)} ${CAP + 13}V${YB}" fill="none" stroke="${panLite}" stroke-width="1.1" opacity="0.5"/>
    <rect x="${X0}" y="${CAP + 13}" width="${WIN.w}" height="16" fill="url(#wdrec)"/>
    <rect x="${X0}" y="${CAP}" width="${WIN.w}" height="13" fill="${pan}"/><rect x="${X0}" y="${CAP}" width="${WIN.w}" height="4" fill="${panLite}"/><rect x="${X0}" y="${CAP + 9}" width="${WIN.w}" height="4" fill="${panDeep}" opacity="0.7"/>
    <path d="M${X0} ${CAP + 4}H${X1}M${X0} ${CAP + 9}H${X1}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.5"/><path d="M${X0} ${CAP}H${X1}" fill="none" stroke="${ink}" stroke-width="2.2"/><path d="M${X0} ${CAP + 13}H${X1}" fill="none" stroke="${ink}" stroke-width="1.6" opacity="0.8"/>`;

  // ---- the desk top: mahogany, its grain running along it (level lines, closer toward the back, broken as a board's figure is) ----
  let grain = "";
  for (let y = YB + 4; y < YF - 3; y += 2.2 + (y - YB) * 0.045) {
    let x = X0 - 40 * G();
    while (x < X1) {
      const run = 150 + 380 * G();
      grain += `M${n1(x)} ${n1(y)}H${n1(Math.min(X1, x + run))}`;
      x += run + 30 + 90 * G();
    }
  }
  const deskTop = `<rect x="${X0}" y="${YB}" width="${WIN.w}" height="${YF - YB}" fill="${top}"/><path d="${grain}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.2"/>
    <rect x="${X0}" y="${YB}" width="${WIN.w}" height="${YF - YB}" fill="url(#wdsheen)"/><rect x="${X0}" y="${YB}" width="${WIN.w}" height="26" fill="url(#wdcontact)"/>
    <path d="M${X0} ${YB}H${X1}" fill="none" stroke="${ink}" stroke-width="2.4"/>
    <path d="M${X0} ${YF - 9}H${X1}" fill="none" stroke="${topLite}" stroke-width="1.5" opacity="0.6"/><path d="M${X0} ${n1(YF - 7.4)}H${X1}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.3"/>`;

  // ---- the blotter: a pad in the desk's own perspective. Leather ends, a pale sheet ruled to the vanishing point. ----
  const padD = poly(P(-PAD, BF), P(PAD, BF), P(PAD, BN), P(-PAD, BN));
  const sheetD = poly(P(-SHEET, BF), P(SHEET, BF), P(SHEET, BN), P(-SHEET, BN));
  let ruling = "";
  for (let i = -20; i <= 20; i++) if (i) ruling += line(P((i / 21) * SHEET, BF + 1), P((i / 21) * SHEET, BN - 1));
  let tooled = "";
  let fine = "";
  let points = "";
  let seam = "";
  for (const s of [-1, 1]) {
    const [a, b] = [s * (SHEET + 9), s * (PAD - 9)];
    tooled += poly(P(a, BF + 6.5), P(b, BF + 6.5), P(b, BN - 7.5), P(a, BN - 7.5));
    fine += poly(P(a + s * 4.4, BF + 10), P(b - s * 4.4, BF + 10), P(b - s * 4.4, BN - 11.6), P(a + s * 4.4, BN - 11.6));
    for (const [X, y] of [[a + s * 9.4, BF + 15], [b - s * 9.4, BF + 15], [b - s * 9.4, BN - 17.6], [a + s * 9.4, BN - 17.6]]) points += dot(...P(X, y), 1.5);
    seam += line(P(s * SHEET, BF), P(s * SHEET, BN));
  }
  const endL = poly(P(-PAD, BF), P(-SHEET, BF), P(-SHEET, BN), P(-PAD, BN));
  const blotter = `<path d="${poly(P(-PAD - 5, BF + 2), P(PAD + 1, BF + 2), P(PAD + 1, BN + 5), P(-PAD - 5, BN + 5))}" fill="${ink}" opacity="0.3"/>
    <path d="${padD}" fill="${ox}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>${ruled("wdoc", ruleD(62, 3, 134, BF, 236, BN), 0.8, 0.3)}
    <path d="${sheetD}" fill="${sage}"/><path d="${ruling}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.13"/><path d="${sheetD}" fill="url(#wdfar)"/><path d="${sheetD}" fill="url(#wdpool)"/>
    <path d="${seam}" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.8"/><path d="${tooled}" fill="none" stroke="${goldLite}" stroke-width="1.3" opacity="0.85" stroke-linejoin="round"/><path d="${fine}" fill="none" stroke="${goldLite}" stroke-width="0.8" opacity="0.5" stroke-linejoin="round"/><path d="${points}" fill="${goldLite}" opacity="0.8"/>
    <path d="${line(P(-PAD, BN), P(PAD, BN))}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;

  // ---- THE LAMP'S LIGHT (version 2; the owner, of version 1's lines that fell straight down from the shade's rim:
  // "it looks a little off (the vertical ones coming down from the shade)"). The light leaves ONE place, the bulb
  // inside the shade over its middle, and spreads. Two things draw it, as the Stage's spotlight is drawn:
  // - a soft cone of tone that leaves from under the shade (TOP units each side of its middle, two thirds of the
  //   shade's opening) and widens to the pool; it is three cones, one inside another, so it is palest at its sides;
  // - a fan of nine fine pale rays from the bulb, brightest under the shade and fading as they fall. The shade is
  //   drawn over the light, so the rays are seen coming out from under its middle, never from a bare point.
  // Both end on the near rim of an oval pool of pale ruled lines on the desk, so the cone and the pool read as one
  // light. The pool lies a little before the lamp, as a banker's shade throws it; its left end (x 1009) stops short
  // of the last letter's own ruled shadow (which ends at about x 975), and the cone's left side stays right of
  // x 1021 everywhere above the desk, clear of the last letter's hand.
  const [lx, ly] = [1088, 432]; // where the lamp's foot stands
  const bulb: Pt = [lx, ly - 140];
  const [px, py, prx, pry] = [1100, 456, 91, 36];
  const [TOP, rimY] = [42, ly - 122];
  /** a point on the pool's near rim: t = -1 its left end, 0 its nearest point, 1 its right end */
  const onRim = (t: number): Pt => [px + prx * Math.sin((t * Math.PI) / 2), py + pry * Math.cos((t * Math.PI) / 2)];
  const cone = (f: number) => `M${n1(lx - TOP * f)} ${rimY}${pathD(Array.from({ length: 13 }, (_, i) => onRim(f * (i / 6 - 1))), "L")}L${n1(lx + TOP * f)} ${rimY}Z`;
  let rays = "";
  for (let i = 0; i <= 8; i++) rays += line(bulb, onRim(i / 4 - 1));
  let pool = "";
  for (let i = -5; i <= 5; i++) {
    const dy = i * 6;
    const f = Math.sqrt(1 - (dy / pry) ** 2);
    pool += `<path d="M${n1(px - prx * f)} ${py + dy}H${n1(Math.min(X1, px + prx * f))}" fill="none" stroke="${lamp}" stroke-width="${n1(1.1 + 0.8 * f * f)}" stroke-linecap="round" opacity="0.36"/>`;
  }
  const light = `<path d="${cone(1)}" fill="url(#wdcone)"/><path d="${cone(0.66)}" fill="url(#wdcone)"/><path d="${cone(0.33)}" fill="url(#wdcone)"/>
    <path d="${rays}" fill="none" stroke="url(#wdray)" stroke-width="1.2"/>
    <ellipse cx="${lx}" cy="${ly - 116}" rx="44" ry="24" fill="url(#wdbulb)"/>`;

  // ---- the inkwell: thick glass full of ink, a brass collar; and the quill that stands in it ----
  const [ix, iy] = [108, 442];
  const well = "M-40 0C-43 -14 -42 -26 -36 -33C-30 -40 -17 -42 -15 -50V-55H15V-50C17 -42 30 -40 36 -33C42 -26 43 -14 40 0A40 10.5 0 0 1 -40 0Z";
  const inkIn = "M-33 -2C-36 -13 -35 -23 -30 -29C-24 -35 -11 -37 -9.5 -46H9.5C11 -37 24 -35 30 -29C35 -23 36 -13 33 -2A33 8 0 0 1 -33 -2Z";
  const inkwell = `${shadow(ruledOval(ix - 16, iy + 3.4, 54, 10.4, 3))}<g transform="translate(${ix} ${iy})">
    <path d="${well}" fill="#6f7c86" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/><path d="${inkIn}" fill="#262a35"/>
    <path d="M-27 -28C-31 -20 -31 -11 -29 -3M-21 -30C-24 -21 -24 -11 -22.6 -1M-15 -31C-17 -22 -17 -11 -16 0" fill="none" stroke="#0f1016" stroke-width="1" opacity="0.6"/>
    <path d="M25 -27.6C29.6 -22 30.6 -14 29.6 -6" fill="none" stroke="#e6edf0" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/><path d="M19 -30.6L21.4 -29.4" fill="none" stroke="#e6edf0" stroke-width="2" stroke-linecap="round" opacity="0.8"/>
    <path d="M-38.4 -22C-40.4 -14 -40 -8 -38.8 -2" fill="none" stroke="#c3ced4" stroke-width="1.1" stroke-linecap="round" opacity="0.6"/>
    <rect x="-15.5" y="-62" width="31" height="9" rx="2.6" fill="${gold}" stroke="${ink}" stroke-width="1.8"/><rect x="-14" y="-61" width="10" height="7" rx="2" fill="${goldDeep}" opacity="0.8"/><path d="M4 -59.4H13" fill="none" stroke="${goldLite}" stroke-width="1.4" stroke-linecap="round"/>
    <ellipse cx="0" cy="-62" rx="15.5" ry="4.2" fill="#17181e" stroke="${ink}" stroke-width="1.4"/><path d="M-15.5 -62A15.5 4.2 0 0 0 15.5 -62" fill="none" stroke="${goldLite}" stroke-width="1" opacity="0.7"/></g>`;
  const shaft = cubic([ix + 3, iy - 62], [ix + 5, 326], [ix + 30, 262], [ix + 58, 198], 40);
  const vaneC = curveOf(shaft.slice(10));
  const feather = (w: number, nicks: number[]) => (t: number) => {
    let v = w * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.66)), 0.72);
    for (const k of nicks) if (Math.abs(t - k) < 0.02) v *= 0.5;
    return Math.max(0.6, v);
  };
  const wr = feather(24, [10 / 30, 20 / 30]);
  const wl = feather(15, [15 / 30]);
  const vaneR = offset(vaneC, wr);
  const vaneL = offset(vaneC, (t) => -wl(t));
  const quill = `<path d="${bandD(vaneR, vaneL)}" fill="${cream}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="${bandD(vaneC, vaneL)}" fill="${creamDeep}" opacity="0.7"/>
    <path d="${ticksD(vaneC, 5.2, 1, (t) => Math.max(0, wr(t) - 2.6), 9, 6)}${ticksD(vaneC, 5.2, -1, (t) => -Math.max(0, wl(t) - 2.2), 7, 6)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.4"/>
    <path d="${bandD(vaneR, vaneL)}" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="${pathD(shaft)}" fill="none" stroke="${ink}" stroke-width="4.2" stroke-linecap="round"/><path d="${pathD(shaft)}" fill="none" stroke="${cream}" stroke-width="1.6" stroke-linecap="round"/>`;

  // ---- the banker's lamp: a brass foot on the desk, two rods, a green glass shade, a pull chain ----
  const foot = "M-40 0C-40 -7 -26 -11 -13 -12.5C-11 -17 -8 -20 -6 -22H6C8 -20 11 -17 13 -12.5C26 -11 40 -7 40 0V3.5A40 11 0 0 1 -40 3.5Z";
  const shadeD = "M-60 -126C-58 -144 -33 -162 0 -162C33 -162 58 -144 60 -126Q0 -116 -60 -126Z";
  const shadeDark = "M-60 -126C-58 -144 -33 -162 0 -162C-21 -155 -33 -143 -35 -122.6Q-48 -124 -60 -126Z";
  const chain = curveOf([[24, -118], [24.6, -98]]);
  const lampArt = `${shadow(ruledOval(lx - 7, ly + 5.6, 50, 11.6, 3))}${light}<g transform="translate(${lx} ${ly})">
    <path d="${foot}" fill="${gold}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M-40 0C-40 -7 -26 -11 -13 -12.5C-11 -17 -8 -20 -6 -22H-1.6V14.4A40 11 0 0 1 -40 3.5Z" fill="${goldDeep}" opacity="0.6"/>
    <path d="M-40 0A40 11 0 0 0 40 0M-30 -6C-14 -1.4 14 -1.4 30 -6" fill="none" stroke="${ink}" stroke-width="1" opacity="0.55"/><path d="M9 -9.4C17 -8.4 27 -6.4 34 -3" fill="none" stroke="${goldLite}" stroke-width="1.7" stroke-linecap="round"/>
    <rect x="-5.4" y="-148" width="3.8" height="127" fill="${goldDeep}" stroke="${ink}" stroke-width="1.2"/><rect x="1.6" y="-148" width="3.8" height="127" fill="${gold}" stroke="${ink}" stroke-width="1.2"/><path d="M4.2 -120V-26" fill="none" stroke="${goldLite}" stroke-width="1" opacity="0.9"/>
    <rect x="-8" y="-31" width="16" height="6.5" rx="2.4" fill="${gold}" stroke="${ink}" stroke-width="1.5"/><rect x="-8" y="-110" width="16" height="6" rx="2.4" fill="${gold}" stroke="${ink}" stroke-width="1.5"/>
    <circle cx="0" cy="-70" r="5.6" fill="${gold}" stroke="${ink}" stroke-width="1.5"/><path d="M0.6 -74A4 4 0 0 1 4 -70.6" fill="none" stroke="${goldLite}" stroke-width="1.3" stroke-linecap="round"/>
    ${beadsAlong(chain, 3.7, 1.25, ink, 0.85)}<circle cx="24.8" cy="-93.6" r="3.1" fill="${gold}" stroke="${ink}" stroke-width="1.2"/>
    <rect x="-3.6" y="-170" width="7.2" height="9" rx="2" fill="${gold}" stroke="${ink}" stroke-width="1.4"/><circle cx="0" cy="-172.6" r="4.4" fill="${gold}" stroke="${ink}" stroke-width="1.5"/><path d="M0.4 -175.4A3 3 0 0 1 3 -172.8" fill="none" stroke="${goldLite}" stroke-width="1.1" stroke-linecap="round"/>
    <path d="${shadeD}" fill="${glass}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="${shadeDark}" fill="${glassDeep}" opacity="0.7"/>${ruled("wdlc", ruleD(62, 3, -61, -163, 1, -121), 0.8, 0.4)}
    <path d="M-56 -128.6Q0 -118.6 56 -128.6L54.6 -134Q0 -124.6 -54.6 -134Z" fill="${glassLite}" opacity="0.5"/>
    <path d="M10 -155.6C29 -152.6 44 -143 50 -132" fill="none" stroke="${glassLite}" stroke-width="2.6" stroke-linecap="round" opacity="0.9"/><path d="M12 -149C25 -147 35 -141 40 -134.6" fill="none" stroke="${glassLite}" stroke-width="1.2" stroke-linecap="round" opacity="0.7"/>
    <path d="M-60 -126Q0 -116 60 -126" fill="none" stroke="${ink}" stroke-width="5.8" stroke-linecap="round"/><path d="M-60 -126Q0 -116 60 -126" fill="none" stroke="${gold}" stroke-width="3.2" stroke-linecap="round"/><path d="M6 -121.4Q33 -122.4 56 -126" fill="none" stroke="${goldLite}" stroke-width="1.1" stroke-linecap="round"/>
    <path d="${shadeD}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/></g>`;

  // ---- the blank paper: a stack squared to the desk, so its sides run to the vanishing point; the border cuts it ----
  const [qa, qb, qn, qf, qh] = [437, 580, 512, 476, 22]; // its left and right (on the feet line), its near and far edges, its height
  const J = rng(31); // where each leaf's edge begins: a ream is never quite square
  let leaves = "";
  for (let k = 1; k < 9; k++) leaves += line(P(qa + 5 * J() * (k % 3 ? 0 : 1), qn, (qh * k) / 9), P(qb, qn, (qh * k) / 9)) + line(P(qa, qn, (qh * k) / 9), P(qa, qf, (qh * k) / 9));
  const stack = `<path d="${poly(P(qa - 9, qf + 3), P(qb, qf + 3), P(qb, qn + 4), P(qa - 9, qn + 4))}" fill="${ink}" opacity="0.28"/>
    <path d="${poly(P(qa, qf, qh), P(qa, qn, qh), P(qa, qn), P(qa, qf))}" fill="${creamDeep}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>${ruled("wdsc", ruleD(58, 2.6, P(qa, qf)[0] - 1, P(qa, qf, qh)[1] - 1, P(qa, qn)[0] + 1, qn + 1), 0.8, 0.36)}
    <path d="${poly(P(qa, qn, qh), P(qb, qn, qh), P(qb, qn), P(qa, qn))}" fill="${mix(cream, creamDeep, 0.5)}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="${leaves}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.42"/>
    <path d="${poly(P(qa, qf, qh), P(qb, qf, qh), P(qb, qn, qh), P(qa, qn, qh))}" fill="${cream}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="${poly(P(qa - 5, qf + 8, qh + 1.4), P(qb, qf + 2, qh + 1.4), P(qb, qn - 5, qh + 1.4), P(qa + 6, qn + 1, qh + 1.4))}" fill="#fbf6e6" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>`;

  // ---- a folded letter with its seal, at the left front: squared to the desk too, and cut by the border ----
  const [ea, eb, en, ef] = [-520, -440, 518, 486];
  const tip = P((ea + eb) / 2, ef + (en - ef) * 0.6);
  const flap = `M${pt(P(ea, ef))}L${pt(tip)}L${pt(P(eb, ef))}`;
  const letter = `<path d="${poly(P(ea - 6, ef + 2), P(eb, ef + 2), P(eb, en + 3.5), P(ea - 6, en + 3.5))}" fill="${ink}" opacity="0.28"/>
    <path d="${poly(P(ea, ef), P(eb, ef), P(eb, en), P(ea, en))}" fill="${cream}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="${flap}Z" fill="${creamDeep}" opacity="0.55"/><path d="${flap}" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.7" stroke-linejoin="round"/>
    <path d="${line(P(ea, en - 5), P(eb - 3, en - 5))}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.3"/>
    <ellipse cx="${n1(tip[0])}" cy="${n1(tip[1])}" rx="8.6" ry="5.8" fill="${ox}" stroke="${ink}" stroke-width="1.6"/><ellipse cx="${n1(tip[0])}" cy="${n1(tip[1])}" rx="4.8" ry="3.1" fill="none" stroke="${oxDeep}" stroke-width="1.1"/>
    <path d="M${n1(tip[0] + 2)} ${n1(tip[1] - 4.3)}A7 4.6 0 0 1 ${n1(tip[0] + 6.6)} ${n1(tip[1] - 1.4)}" fill="none" stroke="#e7b3a4" stroke-width="1.2" stroke-linecap="round" opacity="0.9"/>`;

  // ---- the desk's front: a moulded lip, and one long drawer with two brass pulls, clear of the ribbon ----
  const [DX0, DX1, DY] = [128, 1072, YF + LIP + 14];
  const pull = (x: number) => {
    const y = DY + 30;
    const bail = `M${x - 30} ${y + 2}C${x - 30} ${y + 19} ${x - 18} ${y + 23} ${x} ${y + 23}C${x + 18} ${y + 23} ${x + 30} ${y + 19} ${x + 30} ${y + 2}`;
    return `<path d="${bail}" transform="translate(-2.4 2.8)" fill="none" stroke="${ink}" stroke-width="4.6" stroke-linecap="round" opacity="0.24"/>
      <path d="${bail}" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round"/><path d="${bail}" fill="none" stroke="${gold}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M${x + 7} ${n1(y + 21.8)}C${x + 19} ${n1(y + 21.4)} ${n1(x + 28.6)} ${y + 17} ${x + 29} ${y + 7}" fill="none" stroke="${goldLite}" stroke-width="1.4" stroke-linecap="round"/>
      ${boss(x - 30, y, 7.8, gold, ink, goldLite, 8)}${boss(x + 30, y, 7.8, gold, ink, goldLite, 8)}`;
  };
  const drawerD = `M${DX0} ${Y1}V${DY + 3}a3 3 0 0 1 3 -3H${DX1 - 3}a3 3 0 0 1 3 3V${Y1}`;
  // the lip's rope: a dark and a pale slanted line every 9 units, between the two fillets
  let [gadA, gadB] = ["", ""];
  for (let x = X0; x < X1; x += 9) {
    gadA += `M${n1(x + 0.8)} ${YF + 14}l4 -9`;
    gadB += `M${n1(x + 3.6)} ${YF + 14}l4 -9`;
  }
  const deskFront = `<rect x="${X0}" y="${YF + LIP}" width="${WIN.w}" height="${Y1 - YF - LIP}" fill="${front}"/><path d="${levelD(5, X0, X1, YF + LIP, Y1)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.28"/>
    <path d="${drawerD}Z" fill="${mix(front, frontLite, 0.55)}"/><path d="${drawerD}" fill="none" stroke="${ink}" stroke-width="2.2"/><path d="${levelD(5, DX0, DX1, DY, Y1)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.28"/>
    <path d="M${n1(DX0 + 3.4)} ${n1(DY + 3.4)}H${n1(DX1 - 3.4)}V${Y1}" fill="none" stroke="${topLite}" stroke-width="1.5" opacity="0.6"/><path d="M${n1(DX0 + 3.4)} ${n1(DY + 3.4)}V${Y1}" fill="none" stroke="${ink}" stroke-width="1.4" opacity="0.4"/>
    <path d="M${DX0 + 8} ${Y1}V${DY + 8}H${DX1 - 8}V${Y1}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.5"/>
    <path d="M${DX0 + 15} ${Y1}V${DY + 22}a7 7 0 0 1 7 -7H${DX1 - 22}a7 7 0 0 1 7 7V${Y1}" fill="none" stroke="#dcbb8d" stroke-width="1.3" opacity="0.42"/>
    <rect x="${X0}" y="${YF + LIP}" width="${WIN.w}" height="16" fill="url(#wdunder)"/>
    <rect x="${X0}" y="${YF}" width="${WIN.w}" height="${LIP}" fill="${frontLite}"/><rect x="${X0}" y="${YF}" width="${WIN.w}" height="5" fill="${topLite}"/><path d="${gadA}" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.5"/><path d="${gadB}" fill="none" stroke="#e2bd94" stroke-width="1.3" opacity="0.55"/><rect x="${X0}" y="${YF + 14}" width="${WIN.w}" height="4" fill="${front}"/>
    <path d="M${X0} ${n1(YF + 1.9)}H${X1}" fill="none" stroke="#e2bd94" stroke-width="1.2" opacity="0.7"/><path d="M${X0} ${YF + 5}H${X1}M${X0} ${YF + 14}H${X1}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.7"/>
    <rect x="${X0}" y="${YF}" width="${WIN.w}" height="${LIP}" fill="none" stroke="${ink}" stroke-width="2.6"/>
    ${pull(206)}${pull(994)}`;

  const v = (id: string, a: number, b: number, c = ink) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="${a}"/><stop offset="1" stop-color="${c}" stop-opacity="${b}"/></linearGradient>`;
  return `<defs>${clip("wdw")}${motif}
    <!-- the map's land (its coast wash is cut to it), and the shapes that are shaded with ruled lines: the frame's right cove, the blotter's left end, the paper's side, and (in the lamp's own units) the shade's dark side -->
    <clipPath id="wdland"><path d="${landD}"/></clipPath><clipPath id="wdrc"><path d="${rail("r", 21, 28)}"/></clipPath>
    <clipPath id="wdoc"><path d="${endL}"/></clipPath><clipPath id="wdsc"><path d="${poly(P(qa, qf, qh), P(qa, qn, qh), P(qa, qn), P(qa, qf))}"/></clipPath><clipPath id="wdlc"><path d="${shadeDark}"/></clipPath>
    <clipPath id="wdpic"><rect x="${SX0}" y="${Y0}" width="${SX1 - SX0}" height="${SYB - Y0}"/></clipPath>
    ${v("wdrec", 0.24, 0)}${v("wdcontact", 0.3, 0)}${v("wdunder", 0.42, 0)}${v("wdsheen", 0, 0.1, "#ffe9c8")}${v("wdfar", 0.12, 0)}
    <linearGradient id="wdray" gradientUnits="userSpaceOnUse" x1="0" y1="${ly - 120}" x2="0" y2="${py + pry}"><stop offset="0" stop-color="${lamp}" stop-opacity="0.46"/><stop offset="1" stop-color="${lamp}" stop-opacity="0.1"/></linearGradient>
    <linearGradient id="wdcone" gradientUnits="userSpaceOnUse" x1="0" y1="${ly - 120}" x2="0" y2="${py + pry}"><stop offset="0" stop-color="${lamp}" stop-opacity="0.13"/><stop offset="0.5" stop-color="${lamp}" stop-opacity="0.07"/><stop offset="1" stop-color="${lamp}" stop-opacity="0.02"/></linearGradient>
    <radialGradient id="wdbulb"><stop offset="0" stop-color="${lamp}" stop-opacity="0.3"/><stop offset="0.5" stop-color="${lamp}" stop-opacity="0.12"/><stop offset="1" stop-color="${lamp}" stop-opacity="0"/></radialGradient>
    <radialGradient id="wdage" gradientUnits="userSpaceOnUse" cx="600" cy="126" r="200" gradientTransform="translate(0 126) scale(1 0.62) translate(0 -126)"><stop offset="0.5" stop-color="#b59c66" stop-opacity="0"/><stop offset="1" stop-color="#b59c66" stop-opacity="0.24"/></radialGradient>
    <linearGradient id="wdsight" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${ink}" stop-opacity="0"/><stop offset="1" stop-color="${ink}" stop-opacity="0.26"/></linearGradient>
    <radialGradient id="wdvig" gradientUnits="userSpaceOnUse" cx="${CX}" cy="250" r="660" gradientTransform="translate(0 250) scale(1 0.5) translate(0 -250)"><stop offset="0.55" stop-color="${wall.vig}" stop-opacity="0"/><stop offset="1" stop-color="${wall.vig}" stop-opacity="${wall.vigOp}"/></radialGradient>
    ${lightPool("wdwglow", CX, 344, 480, 120, "#fff6e0", 0.3)}${lightPool("wdglow", lx, 372, 110, 88, wall.glow, wall.glowOp)}${lightPool("wdpool", CX, FEET_Y + 6, 425, 34, "#fffbe9", 0.5)}${lightPool("wddesk", px, py, 120, 45, lamp, 0.26)}</defs>
  <g clip-path="url(#wdw)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${wall.ground}"/>${paper}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${CAP - Y0}" fill="url(#wdvig)"/>
    ${frame}
    ${wainscot}
    <rect x="${X0}" y="${Y0 + 160}" width="${WIN.w}" height="${YB - Y0 - 160}" fill="url(#wdwglow)"/><rect x="${lx - 112}" y="282" width="224" height="${YB - 282}" fill="url(#wdglow)"/>
    ${deskTop}
    ${blotter}
    <rect x="${X0}" y="${YB}" width="${WIN.w}" height="${YF - YB}" fill="url(#wddesk)"/>${pool}
    ${inkwell}${quill}
    ${lampArt}
    ${stack}${letter}
    ${deskFront}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.07"/>
  </g>`;
}
