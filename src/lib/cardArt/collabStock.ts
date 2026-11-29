/**
 * The collab stock card: a collab word's Stock (light) face. It is the stock card with a
 * PINSTRIPED WALL in the set's two colors, under the stock's own two-color wash.
 *
 * The owner drew the direction, was shown two drawings of it, and chose the second (decisions.md #87;
 * starl3xx, 2026-11-29): "i want a modified version of the stock card for collabs. the pinstripes one"; of
 * the first drawing, which had no wash, "i like C1 v1, but I'd like to see a version with the
 * color wash reintroduced"; and of this one, "C1-B is g2g". **It is LOCKED.**
 * tests/collab-stock.test.ts holds the picture for eight made-up pairs of colors to the SHA-256
 * and the length he approved, so nothing here is tidied, rounded, or reordered without his word,
 * and then the pins change in the same commit.
 *
 * It is the stock card with a different wall, and nothing else:
 *
 * - KEPT, WORD FOR WORD, FROM `stock()` (./scenes): the plan (./stockParts `stockPlan`: where the
 *   medallion sits, where the wall meets the floor, the floor's tiles), the whole floor (its far
 *   tone, checks, lines, haze, and depth), the medallion (two woven rings, two ring lines, the
 *   beads in the look's ink), the two lines where the wall meets the floor, and the WASH
 *   (./stockParts `wash`): the same gradient, at the same strength, laid over the whole window in
 *   the same place in the drawing (after the floor, before the two lines where the wall meets the
 *   floor). So it lies over the wall, the stripes, the medallion, and the floor, as it lay over
 *   the collab card this one replaces. The same calls with the same numbers, so the two stock
 *   cards cannot drift apart.
 * - GONE: the sunburst's rays (the stripes are the wall's pattern now), and the halo of white
 *   glow round the medallion (the glow is cut to the medallion's disc: see below).
 * - NEW, THE WALL:
 *   - its ground is the stock's plain field, so under the wash it is the very wall the collab
 *     card had between two of its rays;
 *   - pinstripes from the window's top to the wall's foot, two kinds in turn, 27 units apart and
 *     mirrored about the card's centre line: a HAIRLINE (the set's first color as a quiet tone) on
 *     the centre line, then a BOLDER stripe (the set's second color), then a hairline, and so on
 *     outward (COLLAB_WALL says why 27, and why the stripes are as wide as they are);
 *   - a pale disc behind the medallion, out to its outer ring, so the stripes stop at the medallion
 *     and its woven rings stand on clean paper. The stock's white glow is cut to this disc: on the
 *     stock card it lies over the rays and fades them near the medallion; left whole here it would
 *     bleach the stripes over the first and last letters, and the stripes are one even strength up
 *     to the disc's edge;
 *   - a dado at the wall's foot: two level rules just over the line where the wall meets the
 *     floor, the second color 12 units above it and the ink 6 above it. They stop at the disc.
 *
 * ANY TWO COLORS. A partner's two colors are whatever an operator typed (two near-blacks, two
 * pastels, the same color twice, black and white), so nothing here is drawn in them as given.
 * `collabStockInks` turns a collab card's look into the wall's inks, and holds each to what must
 * stay true on the wall: see its note. The look's `ink` is the set's FIRST color (the brand's
 * primary) and `accent` its second (lib/collabLook `collabCardLook`), so the hairline is the first
 * color's tone and the bolder stripe the second's, whichever of the two is darker.
 *
 * The stripes and the dado are real lines, each kind joined into ONE path of one width (no
 * <pattern>: the server's renderer drops or beads a fine one), every opacity is on its own
 * element, and each new gradient is in the card's own units. The new ids are the disc's clip,
 * "csd", and the two stripes' paints, "csh" and "csb".
 */
import { beadRing, guilloche, hatch, n1 } from "./engrave";
import { GRAPHITE, NEUTRAL, WINDOW as WIN, type CardLook } from "./looks";
import { X0, X1, Y0, Y1, clip } from "./faceParts";
import { contrast, luminance, mixHex, moved } from "../contrast";
import { WASH, stockPlan, wash, washStops, type WashStop } from "./stockParts";

/** A collab card's look (lib/collabLook.ts `collabCardLook`). */
export type CollabStockLook = CardLook & { tint2: string; accent?: string };

/** Is this a collab card's look? Only a collab set has a second color for the wash: no rarity does. */
export const isCollabStockLook = (L: CardLook & { tint2?: string }): L is CollabStockLook => !!L.tint2;

/**
 * THE WALL'S MEASURES. A stripe's strength is its CONTRAST AGAINST THE WALL AS IT IS DRAWN (WCAG's
 * ratio, lib/contrast), because that is what an eye meets: a near-black ink at half strength rules
 * the wall in dark grey, and a pale ink at the same half is hardly there. So each ink's opacity is
 * worked out to reach a strength, for any ink.
 *
 * The owner's draft, measured on its pixels and scaled to the card's 1,200 units: wall #f3eef3; a
 * hairline 1.4 units wide, drawn #c6bdd2, which stands on that wall at 1.58; a bolder stripe 2
 * units wide, drawn #e7a594, at 1.80; 27.5 units from one stripe to the next. The game's card
 * changes those measures in two ways, each for what the card is:
 *
 * - THE STRIPES ARE WIDER, AND A STEP STRONGER (2.2 units at 1.68, and 3 at 1.9). A phone shows
 *   the card 358 px wide, where the draft's hairline is 0.4 px, and the game lays its paper's
 *   weave over every card (a crosshatch whose lines are about a pixel wide whatever the card's
 *   size), which the draft does not have. At the draft's own measures the hairlines were hard to
 *   find among the weave's lines at 358. At these, both kinds read at 358, and the bolder kind
 *   down to the Bag's 176 px. (An art's measures are in card units: it cannot be wider only when
 *   it is shown small.)
 * - 27 UNITS APART, NOT 27.5. At 27.5 a bolder stripe ran down the medallion's flank 2.5 units
 *   inside its ring, another stood 3.5 units off the seal's rim, and the last hairline 8 off the
 *   frame. At 27 no stripe is nearer than 7 units to the ring, to the seal's rim (x 52 to 184),
 *   or to a side of the first or last tile (about x 233 and 350, and their mirrors, measured on
 *   pictures of the card), and the last one stands 18 inside the frame. And every stripe is on a
 *   whole unit, so at 1,200 px (the width the server draws a card's front) every stripe of a kind
 *   is drawn the same, with none sharper than its neighbour.
 */
export const COLLAB_WALL = {
  /** how much of the ink is in the plain wall the two inks are weighed on (`weighed`), before it is taken back up to the field's lightness */
  breath: 0.08,
  /** the disc: the wall, this far toward white */
  disc: 0.3,
  /** the distance between two stripes */
  pitch: 27,
  /** the hairline: its width, and its strength on the wall */
  hairW: 2.2,
  hairAt: 1.68,
  /** how much of the second color, then of the stock's graphite, quiets the ink into the hairline's tone */
  hairSecond: 0.25,
  hairGrey: 0.3,
  /** the bolder stripe where its colour sets it apart from the hairline */
  boldW: 3,
  boldAt: 1.9,
  /** and where the two stripes are one colour, so only weight can tell them apart */
  boldWSame: 3.4,
  boldAtSame: 2.05,
  /** two inks this far apart in colour on the wall (RGB distance) need no extra weight; nearer ones take a share of it */
  apart: 50,
  /** the dado's rules: their widths, and the most each may stand at (the draft's own coral and blue stood at 2.9 and 7.2) */
  dadoAW: 1.75,
  dadoAAt: 3,
  dadoBW: 1.25,
  dadoBAt: 7.5,
} as const;

/** What the wash asks of the stripes' solve. */
export const COLLAB_WASH = {
  /**
   * Each stripe is solved this far over its floor (the hairline for 1.71, the bolder stripe for
   * 1.93 to 2.08). It is the room two things need: between two stops of its gradient a stripe's
   * opacity goes straight from one to the next, which is not quite what the wash asks for there
   * (under 0.01); and a picture's 8-bit colours move a reading by up to 0.03 either way. With it,
   * a stripe is on or over its floor and under its cap both as worked out and as 8-bit colours.
   */
  over: 0.03,
  /** how many places along the dado its two rules are held to their caps at */
  dadoPlaces: 9,
} as const;

/** A colour as it stands on a ground at an opacity. */
const drawnOn = (ground: string, ink: string, op: number) => mixHex(ground, ink, op);

/** The least opacity, in hundredths, at which `ink` stands on `ground` at `at` contrast or more (1 if it never does). */
function strength(ink: string, ground: string, at: number): number {
  for (let i = 1; i < 100; i++) if (contrast(drawnOn(ground, ink, i / 100), ground) >= at) return i / 100;
  return 1;
}

/** How far apart two colours are: the distance between them in RGB, 0 to 441. */
function apart(a: string, b: string): number {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/**
 * The two stripes' inks, and the bolder one's weight. Built from `L.ink` and `L.accent` alone,
 * which lib/collabLook has already moved until they read and show on paper: `tint` and `tint2`,
 * the two colors as typed, reach the wall only through the wash.
 *
 * The two inks are WEIGHED ON A PLAIN WALL, with no wash on it: the stock's field with a breath of
 * the ink in it, taken back toward white until it is as light as that field (the wall of the first
 * drawing of this card, the one with no wash). The wash is not one colour (it differs from the
 * medallion to the corners), and how much weight a pair's bolder stripe needs must not: it is a
 * fact about the two inks. So how near the two come IN COLOUR is measured there, both at one
 * strength (the hairline's), which makes it a measure of colour alone and never of weight. **These
 * numbers are part of the locked drawing:** another plain wall gives some pairs another weight.
 */
function weighed(L: CollabStockLook) {
  const K = COLLAB_WALL;
  const second = L.accent ?? L.ink;
  const field = luminance(NEUTRAL.field);
  const plain = moved(mixHex(NEUTRAL.field, L.ink, K.breath), "#ffffff", (c) => luminance(c) >= field) ?? "#ffffff";
  // The hairline: the ink as a tone, quieted by a share of the second color and of the stock's graphite.
  const hair = mixHex(mixHex(L.ink, second, K.hairSecond), GRAPHITE, K.hairGrey);
  // The bolder stripe: the second color. How near its colour comes to the hairline's says how much
  // of the extra weight it takes: none from `apart` on, all of it where the two are one colour.
  const near = Math.max(0, 1 - apart(drawnOn(plain, hair, strength(hair, plain, K.hairAt)), drawnOn(plain, second, strength(second, plain, K.hairAt))) / K.apart);
  return {
    plain,
    hair,
    bold: second,
    /** the bolder stripe's width, and the strength it is given under the wash: each rises as the two colours come together, with no step */
    boldW: n1(K.boldW + (K.boldWSame - K.boldW) * near),
    boldAt: K.boldAt + (K.boldAtSame - K.boldAt) * near,
  };
}

// ---------------------------------------------------------------------------------------------
// THE STRIPES FOLLOW THE WASH. The wash is not one colour on the wall: the first color behind the
// word, thinning outward, then the second color, strongest in the top corners. A stripe under it at
// ONE opacity changes strength across the wall (measured for the made-up pairs: the hairline moved
// up to 0.16 of contrast, and its whole window is 0.07 wide), and the bolder stripe fades most in
// the corners, where it lies under its own color. So each kind of stripe is stroked with a gradient
// of its own that has the wash's shape: its ink at every stop, at the opacity that gives the stripe
// its strength UNDER THE WASH AT THAT STOP. Each stripe then stands at one even strength from the
// medallion to the corners.
// ---------------------------------------------------------------------------------------------

/** The stock's wash on the card: its centre and its two radii in card units, and its stops. (The wash is given in the window's own box, so its circle is an ellipse on the card: `rx` and `ry`.) */
export interface WashPlan {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  stops: WashStop[];
}

/**
 * The stock's wash for a look, as numbers: the very numbers `wash` prints (./stockParts `WASH` and
 * `washStops`), so the stripes are solved against the wash the game really lays, and a change to
 * the wash there is a change here.
 */
function washPlan(L: CollabStockLook): WashPlan {
  return { cx: X0 + WASH.cx * WIN.w, cy: Y0 + WASH.cy * WIN.h, rx: WASH.r * WIN.w, ry: WASH.r * WIN.h, stops: washStops(L) };
}

// Colour arithmetic WITHOUT rounding to 8 bits, for the solve under the wash. On a plain wall a
// stripe is one flat colour on one flat ground, and its contrast is one number. Under the wash
// every place has its own colours, and a picture rounds each to 8 bits at each layer (the stripe on
// the wall, then the wash on both), which moves a reading by up to about 0.03 either way from one
// place to the next: nearly half the hairline's whole window. A solve on rounded colours would
// chase the rounding, so the stripes are solved on colours as they are worked out, and
// COLLAB_WASH.over leaves the rounding its room. (The formulas are WCAG's, as lib/contrast has them.)
type Rgb = readonly [number, number, number];
const rgbOf = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const linear = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const lumRgb = (c: Rgb) => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);
const contrastRgb = (x: Rgb, y: Rgb) => (Math.max(lumRgb(x), lumRgb(y)) + 0.05) / (Math.min(lumRgb(x), lumRgb(y)) + 0.05);
/** The wash at `t` of its radius, unrounded, by a gradient's own arithmetic: colour and strength each go straight from one stop to the next. */
function washRgb(stops: readonly WashStop[], t: number): { color: Rgb; op: number } {
  const at = (s: WashStop) => ({ color: rgbOf(s.color), op: s.op });
  if (t <= stops[0].at) return at(stops[0]);
  for (let i = 1; i < stops.length; i++) {
    const [p, q] = [stops[i - 1], stops[i]];
    const u = (t - p.at) / (q.at - p.at);
    if (t <= q.at) return { color: mixRgb(rgbOf(p.color), rgbOf(q.color), u), op: p.op + (q.op - p.op) * u };
  }
  return at(stops[stops.length - 1]);
}

/**
 * The least opacity, in thousandths, at which `ink` on `ground` stands at `at` contrast or more
 * when BOTH lie under the wash `w` (1 if it never does). A stripe darkens steadily with its
 * opacity, so the least one is found by halving.
 */
function strengthUnder(ink: Rgb, ground: Rgb, w: { color: Rgb; op: number }, at: number): number {
  const base = mixRgb(ground, w.color, w.op);
  const ok = (i: number) => contrastRgb(mixRgb(mixRgb(ground, ink, i / 1000), w.color, w.op), base) >= at;
  if (!ok(1000)) return 1;
  let [lo, hi] = [0, 1000];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return hi / 1000;
}

/** The stock's plan (the medallion's place, the wall's foot, the floor), made once: the inks need its measures, and the drawing the whole of it. */
let PLAN: ReturnType<typeof stockPlan> | undefined;
const planOnce = () => (PLAN ??= stockPlan());
/** The medallion's outer ring (stock). */
const RING = 250;

/** The wall's inks: what `collabStock` draws with. */
export interface CollabStockInks {
  /** the wall's ground under the wash (the stock's plain field), and the pale disc */
  wall: string;
  disc: string;
  /**
   * Each stripe: its ink and width, and its opacity, in thousandths, at each stop of its
   * gradient. `stripeAt` is where those stops are, as shares of the wash's radius: the wash's own
   * stops, and one halfway between each two.
   */
  stripeAt: number[];
  hair: string;
  hairW: number;
  hairStops: number[];
  bold: string;
  boldW: number;
  boldStops: number[];
  /** the dado's upper rule (the second color) and its lower rule (the ink), and the part of the wash they lie under (from the medallion's flank to the window's edge) */
  dadoA: string;
  dadoAOp: number;
  dadoB: string;
  dadoBOp: number;
  dadoSpan: [number, number];
  /** the wash the stripes were solved for */
  wash: WashPlan;
  /** the plain wall the two inks were weighed on (`weighed`): never drawn */
  plain: string;
}

/**
 * The wall's inks, for ANY two colors. What holds for every pair (tests/collab-look.test.ts holds
 * each bound over its own hard pairs and its grid of the color cube; the whole sweep, 92,590 pairs
 * each measured at 64 places from the wash's centre to past its last stop, was run before this
 * shipped, and every bound held):
 *
 * 1. each stripe SHOWS and 2. none SHOUTS: under the wash, everywhere on it, the hairline stands on
 *    the washed wall at 1.68 to 1.75 and the bolder stripe at 1.9 to 2.15. So a black pair rules
 *    the wall in grey, never in black, and the stripes behind the first and last letters stay
 *    tone. That holds twice: on colours as they are worked out, and on the same colours rounded to
 *    8 bits at each layer, as a picture has them. The dado's rules stand at no more than 3.15 and
 *    7.9, where they lie (the line under them, the stock's own, is the ink at full strength);
 * 3. the wall stays LIGHT: it is the stock's own field under the stock's own wash, which is what
 *    the collab card's wall was between two of its rays before this drawing (the same pixels, read
 *    off both pictures), and lighter than those rays. ONE PLACE IS DARKER THAN IT WAS: that card's
 *    white glow spilled past the medallion over its upper flanks, and here the glow is cut to the
 *    disc (so the stripes are one strength up to it). There, over the heads, this wall is about
 *    0.02 of lightness under the old one (read off pictures of the two). That is by construction,
 *    so no sweep can test it; what holds for every pair is that the letters' dark ink stands at 10
 *    or more on the washed wall and at 4.9 or more on a bolder stripe;
 * 4. the two kinds are plainly TWO. The bolder stripe always carries 1.7 times the hairline's
 *    weight or more (width times its contrast over 1). Where the two inks differ in colour on the
 *    wall, colour tells them apart as well. Where they do not (the same color twice, two
 *    near-blacks, black and white: all thin to greys), only weight can, so the bolder stripe's
 *    width and strength rise as the two colours come together, with no step: one colour gives the
 *    same ink at 2.1 times the hairline's weight or more.
 *
 * The opacities are found by stepping to the first that reaches the strength, which is why each
 * bound has a floor that is exact and a cap a step above it.
 */
export function collabStockInks(L: CollabStockLook): CollabStockInks {
  const K = COLLAB_WALL;
  const A = weighed(L);
  const W = washPlan(L);
  const wall = NEUTRAL.field;
  const [ground, hair, bold, inkA, inkB] = [rgbOf(wall), rgbOf(A.hair), rgbOf(A.bold), rgbOf(A.bold), rgbOf(L.ink)];
  // Where each stripe's gradient has a stop: at each of the wash's, and halfway between each two.
  const stripeAt = W.stops.flatMap((s, i) => (i ? [Number(((W.stops[i - 1].at + s.at) / 2).toFixed(3)), s.at] : [s.at]));
  // The dado's rules are level, from the medallion's flank to the window's edge: the part of the
  // wash they lie under. Each is given the LEAST opacity that any place along it asks for to reach
  // its cap, so it is at its cap in one place and under it everywhere else. (A wash of another hue
  // can deepen a line as well as thin it: a magenta rule under a green wash grows darker.)
  const { cx, cy, yh } = planOnce();
  const y = yh - 9; // between the two rules
  const flank = cx - Math.sqrt(RING * RING - (y - cy) * (y - cy));
  const share = (x: number) => Math.hypot((x - W.cx) / W.rx, (y - W.cy) / W.ry);
  const dadoSpan: [number, number] = [share(flank), share(X0)];
  const along = Array.from({ length: COLLAB_WASH.dadoPlaces }, (_, i) => washRgb(W.stops, dadoSpan[0] + ((dadoSpan[1] - dadoSpan[0]) * i) / (COLLAB_WASH.dadoPlaces - 1)));
  const capped = (ink: Rgb, at: number) => Math.min(...along.map((w) => strengthUnder(ink, ground, w, at)));
  return {
    wall,
    disc: mixHex(wall, "#ffffff", K.disc),
    stripeAt,
    hair: A.hair,
    hairW: K.hairW,
    hairStops: stripeAt.map((t) => strengthUnder(hair, ground, washRgb(W.stops, t), K.hairAt + COLLAB_WASH.over)),
    bold: A.bold,
    boldW: A.boldW,
    boldStops: stripeAt.map((t) => strengthUnder(bold, ground, washRgb(W.stops, t), A.boldAt + COLLAB_WASH.over)),
    dadoA: A.bold,
    dadoAOp: capped(inkA, K.dadoAAt),
    dadoB: L.ink,
    dadoBOp: capped(inkB, K.dadoBAt),
    dadoSpan,
    wash: W,
    plain: A.plain,
  };
}

/** The window's picture for a collab card's look: the stock card, its wall in pinstripes, under the stock's two-color wash. */
export function collabStock(L: CollabStockLook): string {
  const { cx, cy, yh, checks, lines, far } = planOnce();
  const g = GRAPHITE;
  const K = COLLAB_WALL;
  const ink = collabStockInks(L);
  const W = ink.wash;
  // The stripes: a hairline on the centre line, then outward in turn, the same on both sides.
  let hairs = "";
  let bolds = "";
  for (let k = 0; cx + k * K.pitch < X1; k++) {
    for (const x of k ? [cx - k * K.pitch, cx + k * K.pitch] : [cx]) {
      const d = `M${n1(x)} ${Y0}V${yh}`;
      if (k % 2) bolds += d;
      else hairs += d;
    }
  }
  // The dado's two rules, the width of the wall: the disc, drawn after them, is where they stop.
  const level = (y: number) => `M${X0} ${y}H${X1}`;
  const R = RING;
  // A stripe's paint: its ink, at the opacity the wash asks for at each stop, in a gradient of the
  // wash's own shape (in the card's units: the wash's ellipse is its shorter radius, widened).
  const widen = Number((W.rx / W.ry).toFixed(3));
  const follow = (id: string, color: string, ops: number[]) =>
    `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${n1(W.cx)}" cy="${n1(W.cy)}" r="${n1(W.ry)}" gradientTransform="translate(${n1(W.cx)} 0) scale(${widen} 1) translate(${n1(-W.cx)} 0)">${ink.stripeAt.map((at, i) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${ops[i]}"/>`).join("")}</radialGradient>`;
  // The order is the stock's own: the wall and what is on it, the medallion (a pale disc, the
  // stock's white glow cut to it, and the stock's own engraving), the floor, and the wash over all
  // of it; then the two lines where the wall meets the floor. The picture's own comments are part
  // of the locked drawing, like everything else between these backticks.
  return `<defs>${clip("w")}${hatch("far", 0, 4, g, 1, 0.26)}
    <clipPath id="csd"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>
    <radialGradient id="glow" cx="0.5" cy="0.53" r="0.55"><stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/><stop offset="0.6" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
    ${wash(L)}
    ${follow("csh", ink.hair, ink.hairStops)}
    ${follow("csb", ink.bold, ink.boldStops)}
    <linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${g}" stop-opacity="0.16"/><stop offset="0.5" stop-color="${g}" stop-opacity="0"/></linearGradient>
    <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${NEUTRAL.floor}" stop-opacity="0.9"/><stop offset="0.4" stop-color="${NEUTRAL.floor}" stop-opacity="0"/></linearGradient></defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${ink.wall}"/>
    <!-- the wall: pinstripes, each kind's strength following the wash, and the dado at its foot -->
    <path d="${hairs}" fill="none" stroke="url(#csh)" stroke-width="${ink.hairW}"/>
    <path d="${bolds}" fill="none" stroke="url(#csb)" stroke-width="${ink.boldW}"/>
    <path d="${level(yh - 12)}" fill="none" stroke="${ink.dadoA}" stroke-width="${K.dadoAW}" stroke-opacity="${ink.dadoAOp}"/>
    <path d="${level(yh - 6)}" fill="none" stroke="${ink.dadoB}" stroke-width="${K.dadoBW}" stroke-opacity="${ink.dadoBOp}"/>
    <!-- the medallion, under the wash with everything else (as on today's card) -->
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="${ink.disc}"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${yh - Y0}" fill="url(#glow)" clip-path="url(#csd)"/>
    ${guilloche("r1", cx, cy, 194, 26, 18, 6, g, 1.1, 0.3)}
    ${guilloche("r2", cx, cy, 136, 32, 12, 5, g, 1.1, 0.22)}
    <circle cx="${cx}" cy="${cy}" r="232" fill="none" stroke="${g}" stroke-width="2" opacity="0.5"/>
    ${beadRing(cx, cy, 241, 10.1, 1.8, L.ink, 0.85)}
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${g}" stroke-width="1" opacity="0.5"/>
    <!-- the floor: far tiles blur into a ruled tone, near tiles are drawn one by one -->
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${Y1 - yh}" fill="${NEUTRAL.floor}"/>
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${n1(far - yh)}" fill="url(#far)"/>
    <path d="${checks}" fill="${g}" opacity="0.065"/>
    <path d="${lines}" fill="none" stroke="${g}" stroke-width="1" opacity="0.2"/>
    <!-- distance: the far tiles fade into the floor's own tone -->
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${Y1 - yh}" fill="url(#haze)"/>
    <rect x="${X0}" y="${yh}" width="${WIN.w}" height="${Y1 - yh}" fill="url(#deep)"/>
    <!-- the stock's two-color wash, over the whole window, where the stock lays it -->
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#tint)"/>
    <line x1="${X0}" y1="${yh}" x2="${X1}" y2="${yh}" stroke="${L.ink}" stroke-width="3.2"/>
    <line x1="${X0}" y1="${yh + 6}" x2="${X1}" y2="${yh + 6}" stroke="${g}" stroke-width="1" opacity="0.6"/>
  </g>`;
}
