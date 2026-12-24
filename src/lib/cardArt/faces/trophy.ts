/**
 * The Trophy Case, redrawn on its own geometry. Every big outline is where the shipped face (the
 * Trophy Case the game had before this one replaced it, 2026-11-28) has it: the overhead shelf, the
 * two side walls, the velvet-topped shelf the word stands on, the two drawers, and each prize's
 * place and size. What changed is how each thing is drawn: the prizes are modelled as an engraver models metal and ribbon, the wall is buttoned
 * cloth, the shelves have moulded edges, the plate and the drawers are joinery.
 *
 * The light comes from the upper left, for everything: a lit side on the left of each form, a
 * ruled shadow on its right.
 *
 * Version 2 (the owner's three notes on version 1): five
 * puck lights in the overhead shelf's underside, one over each letter; each rosette on a stand; and
 * the wall a slightly deeper green. On 2026-12-05 he asked for the wall darker again.
 *
 * The side walls are 124 deep, where they were 44 (the owner, 2026-12-05: 200 and then 160 were
 * "way too deep"; "shallower still, like bookshelf"). At 44 the overhead shelf's underside and the
 * velvet ran to two vanishing points; now everything that runs back (the underside, the side walls
 * and their panels, the velvet's edges and nap, the shadow on the velvet) runs to one, (600, 260).
 * The underside's depth and the velvet's add up to 264 x 124 / 558 (58.7 units): the velvet is 48
 * deep (its far edge 8 units forward, still clear of the shoes, whose tops are at y 435) and the
 * underside 10.7, about the least that shows the lamps. They are set in it straight over the
 * letters, and are drawn as flat as a disc there is.
 *
 * The prizes and the bay they stand in run to that point too (the owner, 2026-12-23, after the
 * Bookshelf's books: "trophy case probably needs the same fix"). The case's side walls go on up
 * behind them. They are over the eye's height, so a round thing's near side bows up (`eyeOf`: a
 * cup's lip, girdle, flutes, and foot), and a square plinth, the shield's board, and its stand show
 * the side that faces the middle. The row is drawn in a little, so its ends stand clear of the corners.
 */
import { hatch, n1 } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { X0, X1, Y0, Y1, clip, lightPool, mix } from "../faceParts";
import { bandD, beadReel, boss, cubic, curveOf, join, offset, pathD, raysD, ticksD, type Pt } from "../kit";

const W = 1200;
const CX = W / 2;

// The shipped face's colours, as they are (all but the wall's green).
const ink = "#2b2620";
const baize = "#355347"; // the shipped face has #5d776d; version 2 took "a slightly deeper green" (#4a6c5e), and
// on 2026-12-05 he asked for "the green wall to be a darker green": the same hue, about 9 points darker
const wood = "#bf9968";
const woodTop = "#d3b487";
const woodDark = "#8d6c47";
const velvet = "#a8635d";
const gold = "#d4b062";
const lite = "#f2e2b0";
// Shades of them, for the sides turned from the light.
const goldDeep = "#a8853f";
const baizeDeep = mix(baize, ink, 0.4);
// The light of the cabinet's own lamps, warm and pale, and a lamp's lens: a step under that light,
// so no lamp is the picture's brightest spot.
const lamp = "#fff1cc";
const lens = "#f8e8be";

// The shipped face's measures, but for the side walls' width (below).
const TOP = 196; // the overhead shelf's top edge: the prizes stand on it
const YB = FEET_Y - 22; // the velvet's far edge (8 units forward of where it was, for one vanishing point)
const YF = FEET_Y + 26; // the velvet's near edge
const DY = YF + 38; // the drawers' top edge
// ONE vanishing point for everything that runs back into the case (the owner, 2026-12-05: the
// overhead shelf's underside and the velvet are parallel planes, and they ran to two points; he chose
// side walls about 200 deep, then 160, and found both "way too deep"). It is worked out from the
// walls' width and the velvet: (600, 260), under the underside and over the velvet, so one is seen
// from below and the other from above.
const D = 124; // how much narrower the case's back is than its front, each side: the side walls' width
const VY = YF - ((YF - YB) * (CX - X0)) / D;
/** The height at x of the receding line that leaves the case's front (x = X0) at height y0. */
const toV = (y0: number, x: number) => y0 + ((x - X0) * (VY - y0)) / (CX - X0);
/** How far the eye stands from the case's front, in card units: a circle lying level at height y is
 *  drawn (y - VY) / F as tall as it is wide (the pools of light at the letters' feet are drawn so). */
const F = 600;
/** The case's depth, front to back, in the front's units (about 335): the back is F / (F + DEPTH) of the front. */
const DEPTH = F * ((CX - X0) / (CX - X0 - D) - 1);
/** Where a point `deep` units back from the case's front stands on the left side wall. */
const wallX = (deep: number) => CX - ((CX - X0) * F) / (F + deep);
/** What is on the back wall is drawn smaller than it was: the back is farther off (0.64 of the
 *  front's size, where it was drawn at 0.92), so the shadows on it are 0.7 of what they were. */
const FAR = (1 - D / (CX - X0)) / 0.92;
/** Where the five letters stand: a word is always five letters, so the case has a light over each. */
const LETTERS = [290, 445, 600, 755, 910];

const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;
const o2 = (v: number) => Number(v.toFixed(2));

/**
 * The quilted wall as ONE pattern tile: the shipped diamonds (seams 58 degrees off level, about 30
 * apart), with a covered button where two seams cross, the shadow each seam's fold lays on the
 * cloth above it, and four small puckers round each button. `k` is how strongly the buttons and
 * the shading print: full above the overhead shelf, softer behind the word.
 *
 * The buttons sit a quarter of the way into the tile, never on its edge, so a tile's edge only
 * ever cuts a straight seam.
 */
function quilt(id: string, k: number): string {
  const [w, h] = [36, 58];
  let seams = "";
  for (let j = -1; j <= 2; j++) seams += `M0 ${j * h}L${w} ${(j + 1) * h}M0 ${29 + j * h}L${w} ${29 + (j - 1) * h}`;
  let under = "";
  let btn = "";
  let hi = "";
  let puck = "";
  for (const [x, y] of [[9, 14.5], [27, 43.5]]) {
    under += dot(x + 1, y + 1.3, 3);
    btn += dot(x, y, 2.5);
    hi += dot(x - 0.8, y - 0.9, 0.8);
    puck += `M${x} ${y - 4.4}v-3.4M${x} ${y + 5}v3M${x - 4.6} ${y}h-2.8M${x + 4.8} ${y}h2.8`;
  }
  return `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse" patternTransform="translate(15 43)">
    ${k < 1 ? "" : `<path d="${seams}" transform="translate(0 -2.4)" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.2"/>`}
    <path d="${seams}" fill="none" stroke="${lite}" stroke-width="1.4" opacity="0.3"/>
    <g opacity="${k}"><path d="${puck}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-linecap="round" opacity="0.26"/>
    <path d="${under}" fill="${ink}" opacity="0.3"/><path d="${btn}" fill="${baizeDeep}" stroke="${ink}" stroke-width="0.7"/><path d="${hi}" fill="${lite}" opacity="0.8"/></g></pattern>`;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
/** A five-point star's ten corners round (cx, cy): its points at R, the notches between them at r. */
function starPts(cx: number, cy: number, R: number, r: number): Pt[] {
  return Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const q = i % 2 ? r : R;
    return [cx + q * Math.cos(a), cy + q * Math.sin(a)] as Pt;
  });
}
const poly = (pts: readonly Pt[]) => pts.map((p) => `${n1(p[0])},${n1(p[1])}`).join(" ");

/**
 * Every prize is drawn standing on y = 0 in its own units and then placed and scaled, so its
 * outline widths are divided by its scale (`s`): a 2.2 outline stays 2.2 on the card.
 */
const widths = (k: number) => (v: number) => o2(v / k);

/** How far the eye stands from the prizes. Farther than `F`: at 600 a plinth's side came out nearly half
 *  as wide as its front, and the owner read it as "rotated too far ... overcompensated" (2026-12-23).
 *  Everything still runs to the one point; a prize only shows less of its side and bows less. */
const EYE = 1200;

/**
 * The eye, in a prize's own units. A prize stands at (x, b) on the card, drawn k times its size, and
 * every one is over the eye's height, so it is seen from a little below. `up(y)` is how far a level
 * circle of radius 1 at height y rises in the middle of its near side (always negative: up), and
 * `back(u, v, z)` is the point z behind (u, v). `side` is the side that faces the middle of the case,
 * the one we see: 1 right, -1 left, 0 neither (the cup in the middle).
 */
function eyeOf(x: number, b: number, k: number) {
  const up = (y: number) => (b + k * y - VY) / EYE;
  const back = (u: number, v: number, z: number): Pt => {
    const q = EYE / (EYE + z * k);
    return [(CX + (x + k * u - CX) * q - x) / k, (VY + (b + k * v - VY) * q - b) / k];
  };
  const side = x < CX - 1 ? 1 : x > CX + 1 ? -1 : 0;
  /** The side of a square-cut block of half width w, from height y0 to y1 and z deep. */
  const flank = (w: number, y0: number, y1: number, z: number, fill: string, sw: number) => {
    if (!side) return "";
    const d = `${pathD([[side * w, y0], back(side * w, y0, z), back(side * w, y1, z), [side * w, y1]])}Z`;
    // the light is from the left: a side that faces right is in shade
    return `<path d="${d}" fill="${side > 0 ? mix(fill, ink, 0.34) : fill}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  };
  /** A turned disc seen from below: its upper edge bows up, and what it stands on hides its foot. */
  const disc = (w: number, y0: number, y1: number, sw: number) =>
    `<path d="M${-w} ${y1}V${y0}A${w} ${n1(-w * up(y0))} 0 0 1 ${w} ${y0}V${y1}Z" fill="${gold}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  /** What stands on a square block stands over its middle, `z` behind its front, so it is seen nearer the middle of the case. */
  const over = (z: number, y: number, svg: string) => (side ? `<g transform="translate(${n1(back(0, y, z)[0])} 0)">${svg}</g>` : svg);
  return { up, back, side, flank, disc, over };
}
type Eye = ReturnType<typeof eyeOf>;

/** A prize's wooden plinth, `hw` half as wide: a cap, a body with its shaded side, a base, and (where `plate`) a small brass plate. */
function plinth(hw: number, s: (v: number) => number, plate: boolean, e: Eye): string {
  const b = hw - 2;
  return `${e.flank(b, -19, -3.5, b * 2, woodDark, s(1.8))}${e.flank(hw, -22, -18.4, hw * 2, wood, s(1.6))}${e.flank(hw, -4.2, 0, hw * 2, wood, s(1.6))}
    <rect x="${-b}" y="-19" width="${b * 2}" height="15.5" fill="${woodDark}" stroke="${ink}" stroke-width="${s(2)}"/>
    <rect x="${n1(b * 0.3)}" y="-19" width="${n1(b * 0.7)}" height="15.5" fill="url(#shade)"/><path d="M${n1(-b + 2.2)} -15.4V-6.6" stroke="${wood}" stroke-width="${s(1.4)}" opacity="0.75"/>
    <rect x="${-hw}" y="-22" width="${hw * 2}" height="3.6" rx="1.2" fill="${wood}" stroke="${ink}" stroke-width="${s(1.8)}"/><rect x="${-hw}" y="-4.2" width="${hw * 2}" height="4.2" rx="1.2" fill="${wood}" stroke="${ink}" stroke-width="${s(1.8)}"/>
    <path d="M${-hw + 2} -20.6H${n1(hw * 0.3)}M${-hw + 2} -2.8H${n1(hw * 0.3)}" stroke="${lite}" stroke-width="${s(0.9)}" opacity="0.7"/>
    ${plate ? `<rect x="-12.5" y="-15.4" width="25" height="8" rx="1.2" fill="${gold}" stroke="${ink}" stroke-width="${s(1.2)}"/><path d="M-8.6 -11.4H8.6" stroke="${ink}" stroke-width="${s(0.8)}" opacity="0.55"/><path d="M-11 -14.1H5" stroke="${lite}" stroke-width="${s(0.9)}"/>` : ""}`;
}

/**
 * A cup: a lip, a bowl, a knop, a spreading foot, a plinth, and two scrolled handles. The big cup's
 * bowl is plain above a girdle, with a laurel wreath engraved on it, and gadrooned below; a small
 * cup's bowl is fluted from under a plain band. Every line on a bowl follows the bowl: it is the
 * bowl's own profile, drawn nearer the middle (`run`), so the lobes close up toward the sides as a
 * round thing's do.
 */
function cup(x: number, b: number, k: number, big: boolean): string {
  const s = widths(k);
  const e = eyeOf(x, b, k);
  const prof = join(cubic([23.4, -89.6], [23.8, -76], [22, -64], [14, -56], 8), cubic([14, -56], [10, -52.2], [6.5, -50], [4, -49], 4));
  const hw = (y: number) => {
    let i = 1;
    while (i < prof.length - 1 && prof[i][1] < y) i++;
    const [p, q] = [prof[i - 1], prof[i]];
    return p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1] || 1);
  };
  // the near side of the bowl, a share f of the way out, is over its own edge: the bowl is round, and seen from below
  const on = (f: number, y: number): Pt => [hw(y) * f, y + hw(y) * e.up(y) * Math.sqrt(1 - f * f)];
  const run = (f: number, y0: number, y1: number): Pt[] => [on(f, y0), ...prof.filter((p) => p[1] > y0 + 0.5 && p[1] < y1 - 0.5).map((p) => on(f, p[1])), on(f, y1)];
  /** The near side of a level ring of half width w at height y, from its left edge to its right. */
  const arc = (w: number, y: number, back = false) => `A${n1(w)} ${n1(-w * e.up(y))} 0 0 ${back ? 0 : 1} ${n1(back ? -w : w)} ${y}`;
  const strip = (f0: number, f1: number, y0: number, y1: number) => `${pathD(run(f0, y0, y1))}${pathD([...run(f1, y0, y1)].reverse(), "L")}Z`;
  const bowl = `M-23.4 -89.6${arc(23.4, -89.6)}C23.8 -76 22 -64 14 -56C10 -52.2 6.5 -50 4 -49H-4C-6.5 -50 -10 -52.2 -14 -56C-22 -64 -23.8 -76 -23.4 -89.6Z`;

  // the lobes (gadroons or flutes) between two heights: lit on the left, in shade on the right
  const lobes = (F: number[], yt: number, yl: number) => {
    let lines = "";
    let tops = "";
    for (let i = 0; i < F.length - 1; i++) {
      if (i) lines += pathD(run(F[i], yt, yl));
      const [p, m, q] = [on(F[i], yt), on((F[i] + F[i + 1]) / 2, yt - 3.6), on(F[i + 1], yt)];
      tops += `M${n1(p[0])} ${n1(p[1])}Q${n1(m[0])} ${n1(m[1])} ${n1(q[0])} ${n1(q[1])}`;
    }
    const n = F.length;
    return `<path d="${strip(F[2], F[3], yt, yl)}" fill="${lite}" opacity="0.9"/><path d="${strip(F[3], F[4], yt, yl)}" fill="${lite}" opacity="0.42"/>
      <path d="${strip(F[n - 4], F[n - 3], yt, yl)}" fill="${goldDeep}" opacity="0.32"/><path d="${strip(F[n - 3], F[n - 2], yt, yl)}" fill="${goldDeep}" opacity="0.7"/><path d="${strip(F[n - 2], 1, yt, yl)}" fill="${goldDeep}" opacity="0.92"/><path d="${strip(F[n - 3], 1, yt, yl)}" fill="url(#shade)" opacity="0.55"/>
      <path d="${lines}" fill="none" stroke="${ink}" stroke-width="${s(0.9)}" opacity="0.5"/><path d="${tops}" fill="none" stroke="${ink}" stroke-width="${s(0.9)}" opacity="0.55"/>`;
  };
  const band = (y0: number, y1: number) => `<path d="M${n1(-hw(y0))} ${y0}${arc(hw(y0), y0)}L${n1(hw(y1))} ${y1}${arc(hw(y1), y1, true)}Z" fill="${lite}" stroke="${ink}" stroke-width="${s(1)}" stroke-linejoin="round"/>`;

  /** A stretch of the lip's near side, from a share f0 of the way out to f1. */
  const lip = (f0: number, f1: number, y: number): Pt[] => Array.from({ length: 9 }, (_, i) => f0 + ((f1 - f0) * i) / 8).map((f) => [25 * f, y + 25 * e.up(y) * Math.sqrt(1 - f * f)]);

  let dress = "";
  if (big) {
    let ruled = "";
    for (const f of [0.64, 0.75, 0.84, 0.905, 0.95]) ruled += pathD(run(f, -88.4, -69.4));
    // the laurel: two sprays that leave a knot at the foot of the wreath and nearly meet at its head
    const [wx, wy, R] = [0, on(0, -78.8)[1], 6.4];
    let leaves = "";
    for (const side of [1, -1])
      for (const deg of [78, 50, 22, -6, -34, -60]) {
        const [c, sn] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
        const [px, py] = [wx + side * R * c, wy + R * sn];
        const [tx, ty] = [side * sn, -c]; // the way the spray grows
        for (const out of deg === -60 ? [0] : [1, -1]) {
          const [dx, dy] = [tx * 0.8 + side * c * 0.6 * out, ty * 0.8 + sn * 0.6 * out];
          const [L, wd] = [4.6, 1.5];
          const [mx, my] = [px + dx * L * 0.5, py + dy * L * 0.5];
          leaves += `M${n1(px)} ${n1(py)}Q${n1(mx - dy * wd)} ${n1(my + dx * wd)} ${n1(px + dx * L)} ${n1(py + dy * L)}Q${n1(mx + dy * wd)} ${n1(my - dx * wd)} ${n1(px)} ${n1(py)}Z`;
        }
      }
    const tip = (side: number) => `${n1(wx + side * R * Math.cos(rad(-60)))} ${n1(wy + R * Math.sin(rad(-60)))}`;
    dress = `<path d="${ruled}" fill="none" stroke="${ink}" stroke-width="${s(0.9)}" opacity="0.4"/>
      <path d="${pathD(run(-0.68, -87.2, -70.4))}" fill="none" stroke="${lite}" stroke-width="3.4" stroke-linecap="round"/><path d="${pathD(run(-0.86, -86.4, -71))}" fill="none" stroke="${lite}" stroke-width="1" stroke-linecap="round" opacity="0.8"/>
      <path d="M${tip(-1)}A${R} ${R} 0 1 0 ${tip(1)}" fill="none" stroke="${ink}" stroke-width="${s(0.8)}" opacity="0.8"/>
      <path d="${leaves}" fill="${goldDeep}" stroke="${ink}" stroke-width="${s(0.7)}" stroke-opacity="0.6" stroke-linejoin="round"/><path d="${dot(wx, n1(wy + R + 0.2), 1.3)}" fill="${ink}"/>
      ${lobes([-1, -0.94, -0.766, -0.5, -0.174, 0.174, 0.5, 0.766, 0.94, 1], -62.2, -49.6)}${band(-68.6, -65.6)}`;
  } else {
    dress = `${lobes([-1, -0.97, -0.83, -0.56, -0.2, 0.2, 0.56, 0.83, 0.97, 1], -81.6, -50)}
      <path d="${strip(0.6, 1, -89.6, -85.4)}" fill="${goldDeep}" opacity="0.6"/><path d="${pathD([-0.84, -0.7, -0.55, -0.4, -0.26].map((f) => on(f, -87.4)))}" fill="none" stroke="${lite}" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M${n1(-hw(-85.2))} -85.2${arc(hw(-85.2), -85.2)}" fill="none" stroke="${ink}" stroke-width="${s(1)}" opacity="0.75"/>`;
  }

  // a handle: a band that tapers as it comes round, and curls where it meets the bowl again
  const upper = curveOf(cubic([22.6, -84.5], [30, -93], [40.5, -88], [39.5, -75], 9));
  const lower = curveOf(cubic([39.5, -75], [38.6, -64], [30, -58.6], [19.4, -61], 9));
  const hc = curveOf(join(upper.p, lower.p));
  const wid = (t: number) => 3 - 1.6 * t;
  const hd = bandD(offset(hc, wid), offset(hc, (t) => -wid(t)));
  const curl = `<circle cx="20.4" cy="-59.4" r="3" fill="${gold}" stroke="${ink}" stroke-width="${s(1.5)}"/><circle cx="25.6" cy="-85.2" r="2.6" fill="${gold}" stroke="${ink}" stroke-width="${s(1.4)}"/>`;
  const handle = (lit: boolean) =>
    `<path d="${hd}" fill="${gold}" stroke="${ink}" stroke-width="${s(1.8)}" stroke-linejoin="round"/>${lit ? `<path d="${pathD(offset(upper, -1).p.slice(2))}" fill="none" stroke="${lite}" stroke-width="1.2" stroke-linecap="round"/>` : `<path d="${hd}" fill="${goldDeep}" opacity="0.5"/>`}
     <path d="${ticksD(lower, 2.3, -0.2, 1.5, 0, 2)}" fill="none" stroke="${ink}" stroke-width="${s(0.8)}" opacity="0.55"/>`;

  return `<g transform="translate(${x} ${b}) scale(${k})">${e.over(23, -22, `<g transform="scale(-1 1)">${handle(true)}</g>${handle(false)}
    <path d="M-3 -42.5L-3.4 -36.5C-4.4 -30.5 -13.5 -31.5 -17.4 -26.4H17.4C13.5 -31.5 4.4 -30.5 3.4 -36.5L3 -42.5Z" fill="${gold}" stroke="${ink}" stroke-width="${s(1.8)}" stroke-linejoin="round"/>
    <path d="M1.2 -42.5L1.5 -36.5C2.4 -31.5 9 -31.6 12.6 -26.4H17.4C13.5 -31.5 4.4 -30.5 3.4 -36.5L3 -42.5Z" fill="${goldDeep}" opacity="0.75"/>
    <path d="M-1.6 -35C-2.6 -31.6 -8 -30.6 -11.6 -27.6M0.2 -34.6C0.3 -31.4 3 -30 5 -27.6" fill="none" stroke="${ink}" stroke-width="${s(0.8)}" opacity="0.5"/><path d="M-2.4 -40V-36.4C-3.2 -32.6 -7.4 -31.8 -10 -30" fill="none" stroke="${lite}" stroke-width="1.1" stroke-linecap="round"/>
    ${e.disc(17.4, -26.2, -20, s(1.8))}<path d="M-14.6 -25.6Q-9 -27 -2 -27.2" fill="none" stroke="${lite}" stroke-width="1" stroke-linecap="round"/><path d="M6 -26.8Q12 -26.4 16.2 -24.8V-22.8H6Z" fill="${goldDeep}" opacity="0.75"/>
    <ellipse cx="0" cy="-45.4" rx="6.4" ry="3.6" fill="${gold}" stroke="${ink}" stroke-width="${s(1.6)}"/><path d="M1.6 -48.6A6.4 3.6 0 0 1 1.6 -42.2A9 3.6 0 0 0 1.6 -48.6Z" fill="${goldDeep}" opacity="0.8"/><path d="M-4.2 -46.2Q-2.6 -47.6 -0.6 -47.6" fill="none" stroke="${lite}" stroke-width="1" stroke-linecap="round"/>
    <path d="${bowl}" fill="${gold}" stroke="${ink}" stroke-width="${s(2.2)}" stroke-linejoin="round"/>${dress}<path d="${bowl}" fill="none" stroke="${ink}" stroke-width="${s(2.2)}" stroke-linejoin="round"/>
    ${curl}<g transform="scale(-1 1)">${curl}</g><path d="${dot(-21.2, -60.2, 0.9)}${dot(-26.4, -85.9, 0.8)}${dot(19.6, -60.2, 0.8)}${dot(24.8, -85.9, 0.7)}" fill="${lite}"/>
    <path d="M-25 -93.4${arc(25, -93.4)}V-89.4${arc(25, -89.4, true)}Z" fill="${gold}" stroke="${ink}" stroke-width="${s(2)}" stroke-linejoin="round"/><path d="${pathD(lip(-0.88, 0.1, -91.9))}" fill="none" stroke="${lite}" stroke-width="1.1" stroke-linecap="round"/><path d="${pathD(lip(0.46, 0.93, -91.3))}" fill="none" stroke="${goldDeep}" stroke-width="2.6" opacity="0.75"/>`)}
    ${plinth(23, s, true, e)}</g>`;
}

/** The star: cut in facets, each point with a side to the light and a side away from it, on a turned post. */
function starCup(x: number, b: number): string {
  const s = widths(1);
  const e = eyeOf(x, b, 1);
  const [cy, R, r] = [-66, 28, 12];
  const pts = starPts(0, cy, R, r);
  const LIGHT = [-0.6, -0.8];
  let lit = "";
  let dark = "";
  let dim = "";
  let ruled = "";
  let ridges = "";
  for (let i = 0; i < 5; i++) {
    const tip = pts[i * 2];
    const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    ridges += `M0 ${cy}L${n1(tip[0])} ${n1(tip[1])}`;
    for (const side of [-1, 1]) {
      const inner = pts[(i * 2 + side + 10) % 10];
      const face = a + (side * Math.PI) / 2; // the way this facet is turned
      const light = Math.cos(face) * LIGHT[0] + Math.sin(face) * LIGHT[1];
      const d = `M0 ${cy}L${n1(tip[0])} ${n1(tip[1])}L${n1(inner[0])} ${n1(inner[1])}Z`;
      if (light > 0.4) lit += d;
      else if (light < -0.4) {
        dark += d;
        for (const f of [0.36, 0.7]) ruled += `M${n1(tip[0])} ${n1(tip[1])}L${n1(inner[0] * f)} ${n1(cy + (inner[1] - cy) * f)}`;
      } else if (light < 0) dim += d;
    }
  }
  let valleys = "";
  for (let i = 0; i < 5; i++) valleys += `M0 ${cy}L${n1(pts[i * 2 + 1][0])} ${n1(pts[i * 2 + 1][1])}`;
  return `<g transform="translate(${x} ${b})">${e.over(21, -22, `<path d="M-2.7 -56V-44.6H2.7V-56Z" fill="${gold}" stroke="${ink}" stroke-width="${s(1.6)}"/><path d="M0.8 -55V-44.6H2.7V-55Z" fill="${goldDeep}" opacity="0.8"/>
    <path d="M-2.7 -39C-3 -34 -5.4 -31 -6.6 -26.6H6.6C5.4 -31 3 -34 2.7 -39Z" fill="${gold}" stroke="${ink}" stroke-width="${s(1.6)}" stroke-linejoin="round"/><path d="M0.8 -39C1 -34 2.6 -31 3.4 -26.6H6.6C5.4 -31 3 -34 2.7 -39Z" fill="${goldDeep}" opacity="0.8"/>
    <ellipse cx="0" cy="-41.8" rx="5.8" ry="3.3" fill="${gold}" stroke="${ink}" stroke-width="${s(1.5)}"/><path d="M1.4 -44.8A5.8 3.3 0 0 1 1.4 -38.8A8 3.3 0 0 0 1.4 -44.8Z" fill="${goldDeep}" opacity="0.8"/><path d="M-3.8 -42.6Q-2.4 -43.9 -0.6 -43.9" fill="none" stroke="${lite}" stroke-width="1" stroke-linecap="round"/>
    ${e.disc(10.4, -26.2, -20, s(1.7))}<path d="M-8 -25.4L-1 -26" stroke="${lite}" stroke-width="1" stroke-linecap="round"/><rect x="3.4" y="-26" width="6" height="3" rx="1.3" fill="${goldDeep}" opacity="0.75"/>
    <polygon points="${poly(pts)}" fill="${gold}" stroke="${ink}" stroke-width="${s(2.2)}" stroke-linejoin="round"/>
    <path d="${lit}" fill="${lite}"/><path d="${dim}" fill="${goldDeep}" opacity="0.4"/><path d="${dark}" fill="${goldDeep}"/><path d="${ruled}" fill="none" stroke="${ink}" stroke-width="${s(0.8)}" opacity="0.4"/>
    <path d="${ridges}" fill="none" stroke="${ink}" stroke-width="${s(1.1)}" opacity="0.8" stroke-linejoin="round"/><path d="${valleys}" fill="none" stroke="${ink}" stroke-width="${s(0.8)}" opacity="0.55"/>
    <polygon points="${poly(pts)}" fill="none" stroke="${ink}" stroke-width="${s(2.2)}" stroke-linejoin="round"/>`)}
    ${plinth(21, s, false, e)}</g>`;
}

/** The shield: a bevelled board with a gilt escutcheon screwed to it (a ruled chief, a chevron, and a star; its far side ruled), held in a moulded stand. */
function shield(x: number, b: number): string {
  const s = widths(1);
  const e = eyeOf(x, b, 1);
  const y = -58;
  const right = (w: number, t: number) => `V${n1(y + t * 0.2)}C${w} ${n1(y + t * 0.8)} ${n1(w * 0.4)} ${n1(y + t * 1.15)} 0 ${n1(y + t * 1.3)}`;
  const left = (w: number, t: number) => `C${n1(-w * 0.4)} ${n1(y + t * 1.15)} ${-w} ${n1(y + t * 0.8)} ${-w} ${n1(y + t * 0.2)}`;
  const sh = (w: number, t: number) => `M${-w} ${n1(y - t)}H${w}${right(w, t)}${left(w, t)}Z`;
  let ruled = "";
  for (let i = 0; i < 6; i++) ruled += `M${n1(2.6 + i * 2.7)} -82V-26`;
  // the board's thickness and the stand's depth: the side that faces the middle of the case
  const p = (u: number, v: number, z: number) => e.back(u, v, z).map(n1).join(" ");
  const run = (z: number, a: Pt, c1: Pt, c2: Pt, c: Pt) => `M${p(...a, 0)}C${p(...c1, 0)} ${p(...c2, 0)} ${p(...c, 0)}L${p(...c, z)}C${p(...c2, z)} ${p(...c1, z)} ${p(...a, z)}Z`;
  const m = e.side;
  const edge = `M${p(m * 27, y - 34, 0)}L${p(m * 27, y - 34, 9)}L${p(m * 27, y + 6.8, 9)}C${p(m * 27, y + 27.2, 9)} ${p(m * 10.8, y + 39.1, 9)} ${p(0, y + 44.2, 9)}L${p(0, y + 44.2, 0)}C${p(m * 10.8, y + 39.1, 0)} ${p(m * 27, y + 27.2, 0)} ${p(m * 27, y + 6.8, 0)}Z`;
  const D2 = 26; // the stand's depth: the board is held in the middle of it
  const depth = `${e.flank(20, -3.6, 0, D2 + 4, wood, s(1.6))}<path d="${run(D2, [m * 17, -3.6], [m * 16.4, -9], [m * 11.6, -10.6], [m * 10, -16.4])}" fill="${mix(woodDark, ink, m > 0 ? 0.34 : 0)}" stroke="${ink}" stroke-width="${s(1.8)}" stroke-linejoin="round"/>`;
  const board = `<path d="${edge}" fill="${mix(woodDark, ink, m > 0 ? 0.4 : 0)}" stroke="${ink}" stroke-width="${s(1.8)}" stroke-linejoin="round"/>
    <path d="${sh(27, 34)}" fill="${woodDark}" stroke="${ink}" stroke-width="${s(2.2)}" stroke-linejoin="round"/><path d="${sh(27, 34)}" fill="url(#grainv)"/>
    <path d="M-24.6 ${n1(y + 6)}V${n1(y - 31.4)}H24.6" fill="none" stroke="${wood}" stroke-width="2" opacity="0.9"/>
    <path d="M24.6 ${n1(y - 31.4)}${right(24.6, 31.4)}${left(24.6, 31.4)}" fill="none" stroke="${ink}" stroke-width="2" opacity="0.32"/>
    <path d="${sh(22.6, 29.2)}" fill="none" stroke="${ink}" stroke-width="${s(0.9)}" opacity="0.55"/>
    <path d="${sh(18, 24)}" fill="${gold}" stroke="${ink}" stroke-width="${s(1.6)}" stroke-linejoin="round"/>
    <g clip-path="url(#esc)"><rect x="0" y="-84" width="20" height="60" fill="${goldDeep}" opacity="0.45"/><path d="${ruled}" fill="none" stroke="${ink}" stroke-width="${s(0.8)}" opacity="0.42"/></g>
    <path d="M-15.6 -79.6V${n1(y + 3)}" stroke="${lite}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="${sh(14.4, 19.6)}" fill="none" stroke="${ink}" stroke-width="${s(0.9)}" opacity="0.7"/>
    <path d="M-14.4 -70.2H14.4" stroke="${ink}" stroke-width="${s(1)}" opacity="0.75"/><path d="M-13.4 -75.6H13.4M-13.4 -73.8H13.4M-13.4 -72H13.4" stroke="${ink}" stroke-width="${s(0.8)}" opacity="0.42"/>
    <path d="M-11.2 -54.6L0 -65.2L11.2 -54.6V-49.4L0 -60L-11.2 -49.4Z" fill="${lite}" stroke="${ink}" stroke-width="${s(1)}" stroke-linejoin="round"/>
    <polygon points="${poly(starPts(0, -43, 5, 2.1))}" fill="${lite}" stroke="${ink}" stroke-width="${s(0.9)}" stroke-linejoin="round"/>
    <path d="${dot(-22.6, -87.4, 1.5)}${dot(22.6, -87.4, 1.5)}" fill="${gold}" stroke="${ink}" stroke-width="${s(0.8)}"/>
    <path d="${sh(27, 34)}" fill="none" stroke="${ink}" stroke-width="${s(2.2)}" stroke-linejoin="round"/>`;
  return `<g transform="translate(${x} ${b})">${e.over(D2 / 2 - 4, -16, board)}${depth}
    <path d="M-20 0H20V-3.6H-20Z" fill="${wood}" stroke="${ink}" stroke-width="${s(1.8)}" stroke-linejoin="round"/>
    <path d="M-17 -3.6C-16.4 -9 -11.6 -10.6 -10 -16.4H10C11.6 -10.6 16.4 -9 17 -3.6Z" fill="${woodDark}" stroke="${ink}" stroke-width="${s(2)}" stroke-linejoin="round"/>
    <path d="M3 -16.4C4 -10.6 8 -9 9 -3.6H17C16.4 -9 11.6 -10.6 10 -16.4Z" fill="url(#shade)"/><path d="M-14.4 -6.4C-12.6 -10 -9.6 -11.4 -8.4 -14.6" fill="none" stroke="${wood}" stroke-width="1.3" stroke-linecap="round" opacity="0.8"/><path d="M-18 -2.2H2" stroke="${lite}" stroke-width="0.9" opacity="0.7"/></g>`;
}

/**
 * A rosette: two tiers of pleated ribbon round a gilt button, and two tails with a fold down each.
 * Each pleat is shaded by the way it is turned: the side to the light is pale, the other is deep.
 * It is displayed on a stand (the owner: "they're floating -- they need stands or some way for them
 * to be standing up and displayed"): a turned wooden foot on the shelf and a slim brass post.
 */
function rosette(x: number, b: number, k: number, fill: string, star: boolean): string {
  const s = widths(k);
  const e = eyeOf(x, b, k);
  const deep = mix(fill, ink, 0.36);
  const pale = mix(fill, "#ffffff", 0.34);
  const cy = -72;
  const pt = (r: number, deg: number) => `${n1(r * Math.cos(rad(deg)))} ${n1(cy + r * Math.sin(rad(deg)))}`;
  const ring = (R0: number, Rc: number, n: number, turn: number) => {
    let d = `M${pt(R0, turn)}`;
    for (let i = 0; i < n; i++) d += `Q${pt(Rc, turn + ((i + 0.5) * 360) / n)} ${pt(R0, turn + ((i + 1) * 360) / n)}`;
    return d + "Z";
  };
  const N = 20;
  let folds = "";
  let lights = "";
  let darks = "";
  for (let i = 0; i < N; i++) {
    const a = (i * 360) / N;
    folds += `M${pt(19, a + 7)}L${pt(25.2, a)}`;
    const turned = 0.6 * Math.sin(rad(a)) - 0.8 * Math.cos(rad(a)); // how far the pleat's clockwise side faces the light
    const wd = 6.4 * (0.3 + 0.7 * Math.abs(turned));
    const wedge = (dir: number) => `M${pt(19, a + 7)}L${pt(25.4, a)}L${pt(26.5, a + dir * wd)}L${pt(19, a + 7 + dir * wd * 0.8)}Z`;
    lights += wedge(turned > 0 ? 1 : -1);
    darks += wedge(turned > 0 ? -1 : 1);
  }
  const M = 14;
  let folds2 = "";
  for (let i = 0; i < M; i++) folds2 += `M${pt(13.4, 6 + (i * 360) / M + 9)}L${pt(19.4, 6 + (i * 360) / M)}`;
  // the tails: each is folded down its middle, the half to the light pale, the other ruled. They
  // end above the stand's foot and part over its post, so the stand is seen holding the rosette up.
  const tail = "M4 -60L-10 -60L-18.6 -15L-12.6 -23.6L-6.8 -13.5Z";
  const far = (m: number) => (m < 0 ? "M-10 -60L-18.6 -15L-12.6 -23.6L-3 -60Z" : "M-3 -60L4 -60L-6.8 -13.5L-12.6 -23.6Z");
  // the stand: a turned wooden foot on the shelf, and a slim brass post the rosette is pinned to
  const stand = `<rect x="-2" y="-60" width="4" height="48" fill="${gold}" stroke="${ink}" stroke-width="${s(1.4)}"/><rect x="0.4" y="-60" width="1.6" height="48" fill="${goldDeep}" opacity="0.85"/><path d="M-0.9 -36V-14" stroke="${lite}" stroke-width="0.8" stroke-linecap="round"/>
    <ellipse cx="0" cy="-23" rx="4.2" ry="2.3" fill="${gold}" stroke="${ink}" stroke-width="${s(1.2)}"/><path d="M-2.6 -23.6Q-1.4 -24.6 0 -24.6" fill="none" stroke="${lite}" stroke-width="0.8" stroke-linecap="round"/>
    <path d="M-16.4 -3.8C-15.6 -8.2 -8.6 -8.4 -6.8 -12.2H6.8C8.6 -8.4 15.6 -8.2 16.4 -3.8Z" fill="${woodDark}" stroke="${ink}" stroke-width="${s(1.8)}" stroke-linejoin="round"/>
    <path d="M2 -12.2C2.6 -8.4 5 -8.2 5.6 -3.8H16.4C15.6 -8.2 8.6 -8.4 6.8 -12.2Z" fill="url(#shade)"/><path d="M-13.4 -5.4C-11.6 -7.8 -8.4 -8.4 -6.8 -10.6" fill="none" stroke="${wood}" stroke-width="1.3" stroke-linecap="round" opacity="0.85"/>
    ${e.disc(5.6, -14.6, -11.6, s(1.3))}<path d="M-3.8 -13.8H0" stroke="${lite}" stroke-width="0.9" stroke-linecap="round"/>
    ${e.disc(19, -3.4, 0, s(1.8)).replace(`fill="${gold}"`, `fill="${wood}"`)}<path d="M-17 -2.6Q-9 -4.2 2 -4.2" fill="none" stroke="${lite}" stroke-width="${s(0.9)}" opacity="0.7"/>`;
  const tails = [-1, 1]
    .map(
      (m) => `<g${m < 0 ? ' transform="scale(-1 1)"' : ""}><path d="${tail}" fill="${fill}" stroke="${ink}" stroke-width="${s(2)}" stroke-linejoin="round"/>
      <path d="${far(m)}" fill="${deep}" opacity="0.5"/>${m < 0 ? `<path d="${far(m)}" fill="url(#shade)" opacity="0.7"/>` : ""}
      <path d="${m < 0 ? "M-3.4 -44L-8.4 -22" : "M-10.1 -44L-15 -22"}" fill="none" stroke="${pale}" stroke-width="1.5" stroke-linecap="round" opacity="0.85"/>
      <path d="M-3 -60L-12.6 -23.6" fill="none" stroke="${ink}" stroke-width="${s(1)}" opacity="0.6"/><path d="${tail}" fill="none" stroke="${ink}" stroke-width="${s(2)}" stroke-linejoin="round"/></g>`,
    )
    .join("");
  const centre = star
    ? `<polygon points="${poly(starPts(0, cy, 6.8, 2.9))}" fill="${lite}" stroke="${ink}" stroke-width="${s(0.9)}" stroke-linejoin="round"/>`
    : boss(0, cy, 4.6, lite, ink, gold, 8);
  return `<g transform="translate(${x} ${b}) scale(${k})">${stand}${tails}
    <path d="M-12.5 -47H12.5L13.8 -40H-13.8Z" fill="${ink}" opacity="0.22"/>
    <path d="${ring(25.2, 30, N, 0)}" fill="${fill}" stroke="${ink}" stroke-width="${s(2.2)}" stroke-linejoin="round"/>
    <path d="${lights}" fill="${pale}" opacity="0.8"/><path d="${darks}" fill="${deep}" opacity="0.8"/><path d="${folds}" fill="none" stroke="${ink}" stroke-width="${s(1)}" opacity="0.6"/>
    <path d="M${pt(22, -12)}A22 22 0 0 1 ${pt(22, 104)}M${pt(24.2, -4)}A24.2 24.2 0 0 1 ${pt(24.2, 96)}" fill="none" stroke="${ink}" stroke-width="${s(0.9)}" opacity="0.3"/>
    <path d="${ring(19.4, 23, M, 6)}" fill="${mix(fill, "#ffffff", 0.18)}" stroke="${ink}" stroke-width="${s(1.3)}" stroke-linejoin="round"/><path d="${folds2}" fill="none" stroke="${ink}" stroke-width="${s(0.9)}" opacity="0.55"/>
    <path d="M${pt(17, -8)}A17 17 0 0 1 ${pt(17, 100)}" fill="none" stroke="${ink}" stroke-width="${s(0.9)}" opacity="0.3"/>
    <circle cx="0" cy="${cy}" r="13.5" fill="${gold}" stroke="${ink}" stroke-width="${s(1.8)}"/>
    <path d="M${pt(11.6, -28)}A11.6 11.6 0 0 1 ${pt(11.6, 88)}" fill="none" stroke="${goldDeep}" stroke-width="2.2" stroke-linecap="round"/><path d="M${pt(11.6, 152)}A11.6 11.6 0 0 1 ${pt(11.6, 256)}" fill="none" stroke="${lite}" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="0" cy="${cy}" r="9.4" fill="none" stroke="${ink}" stroke-width="${s(0.8)}" opacity="0.6"/>${centre}</g>`;
}

export function trophy(): string {
  const d = D;
  const topY = TOP;
  const yb = YB;
  const yf = YF;
  const dy = DY;

  // ---- the prizes: the shipped face's row, drawn in a little (0.96) so the two end ones stand clear
  // of the case's corners ----
  const prizes = `${shield(215, topY)}${cup(348, topY, 0.86, false)}${starCup(473, topY)}${cup(600, topY, 1.18, true)}${rosette(731, topY, 0.92, "#6d8fc0", true)}${cup(857, topY, 0.86, false)}${rosette(984, topY, 0.92, "#b97a72", false)}`;

  // ---- the overhead shelf: a moulded front edge (a fillet, a bead and reel in its channel, a fillet), and its underside ----
  const wallTop = n1(toV(topY + 16, X0 + d)); // the underside's back edge, where the back wall shows from
  const underD = `M${X0} ${topY + 16}H${X1}L${X1 - d} ${wallTop}H${X0 + d}Z`;
  const over = `<path d="${underD}" fill="${woodDark}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
    <path d="${underD}" fill="url(#rule)"/><path d="${underD}" fill="url(#deepen)"/>
    <rect x="${X0}" y="${topY}" width="${WIN.w}" height="16" fill="${wood}"/><rect x="${X0}" y="${topY}" width="${WIN.w}" height="16" fill="url(#grain)"/>
    <rect x="${X0}" y="${topY}" width="${WIN.w}" height="4.2" fill="${woodTop}"/><path d="M${X0} ${topY + 1.6}H${X1}" stroke="${lite}" stroke-width="1.2" opacity="0.8"/>
    <rect x="${X0}" y="${topY + 4.2}" width="${WIN.w}" height="8" fill="${woodDark}" opacity="0.4"/><rect x="${X0}" y="${topY + 4.2}" width="${WIN.w}" height="8" fill="url(#br1)"/>
    <path d="M${X0} ${topY + 4.2}H${X1}M${X0} ${topY + 12.2}H${X1}" stroke="${ink}" stroke-width="1.1" opacity="0.75"/>
    <rect x="${X0}" y="${topY}" width="${WIN.w}" height="16" fill="none" stroke="${ink}" stroke-width="2.6"/>`;

  // ---- five puck lights set into the shelf's underside, one over each letter (the owner: "subtle
  // puck lights on the underside of the shelf above the letters ... one for each letter"). The
  // underside is seen from below, so each is a flattened disc: a brass trim ring and a warm pale
  // lens. Each lamp is set straight over its letter (at the letters' own depth), and drawn as flat
  // as a circle there is: (VY - py) / F as tall as it is wide. Each throws a faint cone down toward
  // its letter, drawn as an engraver draws light: the ruled shadow under the shelf stops at the
  // cone's edge, a few fine pale rays run down it, and all of it is gone well above the letters'
  // heads. Lamp, cone, and the pool at the feet stand in one upright line. ----
  const py = n1(VY + ((topY + 16 - VY) * (FEET_Y - VY)) / (yf - VY));
  const h = (15 * (VY - py)) / F; // the trim ring's half height
  const pv = (v: number) => n1(py + (v * h) / 4.3); // a height in the lamp, as it was drawn when the ring was 4.3 high
  const pucks = LETTERS.map(
    (x) => `<ellipse cx="${x}" cy="${pv(0.9)}" rx="16.8" ry="${n1((h * 5.2) / 4.3)}" fill="${ink}" opacity="0.36"/>
    <ellipse cx="${x}" cy="${py}" rx="15" ry="${n1(h)}" fill="${gold}" stroke="${ink}" stroke-width="1.2"/>
    <ellipse cx="${x}" cy="${pv(0.3)}" rx="11.2" ry="${n1((h * 2.8) / 4.3)}" fill="${lens}" stroke="${ink}" stroke-width="0.8" stroke-opacity="0.7"/>
    <path d="M${x - 9} ${pv(1.6)}Q${x} ${pv(3.4)} ${x + 9} ${pv(1.6)}" fill="none" stroke="${goldDeep}" stroke-width="0.9" opacity="0.5"/>
    <path d="M${n1(x - 13.4)} ${pv(-1.5)}Q${x - 9} ${pv(-3.5)} ${x - 2} ${pv(-3.8)}" fill="none" stroke="${lite}" stroke-width="1" stroke-linecap="round"/>`,
  ).join("");
  const c0 = n1(py + 1); // a cone leaves its lamp's lens
  const lit = (y: number) => 12 + (y - c0) * 0.9; // half the width of a light's cone at height y
  const reach = n1(268 - c0); // how far a cone runs before it has faded out: to y 268, as it always has
  const cones = LETTERS.map((x) => `<path d="M${x - 12} ${c0}H${x + 12}L${n1(x + lit(c0 + reach))} ${n1(c0 + reach)}H${n1(x - lit(c0 + reach))}Z" fill="url(#cone)"/>`).join("");
  const rays = LETTERS.map((x) => raysD(x, c0, 9, c0 + reach - 4, 40, 7)).join("");
  const pools = LETTERS.map((x) => `<ellipse cx="${x}" cy="${FEET_Y + 5}" rx="60" ry="13" fill="url(#ppool)"/>`).join("");

  // ---- the side walls: the left one is turned from the light ----
  // (the same wall behind the word and behind the prizes, each from its top to its foot at the case's front)
  const wallOf = (y0: number, y1: number) => `M${X0} ${n1(y0)}L${X0 + d} ${n1(toV(y0, X0 + d))}V${n1(toV(y1, X0 + d))}L${X0} ${n1(y1)}Z`;
  // a panel on the wall, `m` in from each of its four edges (front and back by depth, so the far
  // stile is drawn narrower), its top and foot running to the vanishing point
  const sideAt = (m: number, y0: number, y1: number) => {
    const [xa, xb] = [n1(wallX(m)), n1(wallX(DEPTH - m))];
    const top = (x: number) => n1(toV(y0 + m, x));
    const foot = (x: number) => n1(toV(y1 - m * 1.15, x));
    return `M${xa} ${top(xa)}L${xb} ${top(xb)}V${foot(xb)}L${xa} ${foot(xa)}Z`;
  };
  const sideWall = (shade: boolean, y0: number, y1: number) => {
    const sideD = wallOf(y0, y1);
    return `<path d="${sideD}" fill="${woodDark}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><path d="${sideD}" fill="url(#grainv)"/><path d="${sideD}" fill="url(#back)"/>${shade ? `<path d="${sideD}" fill="url(#sideh)"/>` : ""}
     <path d="${sideAt(13, y0, y1)}" fill="${ink}" opacity="0.1"/><path d="${sideAt(13, y0, y1)}" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.6" stroke-linejoin="round"/>
     <path d="${sideAt(17.4, y0, y1)}" fill="none" stroke="${shade ? wood : lite}" stroke-width="1.1" opacity="${shade ? 0.5 : 0.4}" stroke-linejoin="round"/>
     <path d="${sideD}" fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>`;
  };
  /** Both walls of one bay of the case. The bay overhead runs up past the card, as tall as the word's. */
  const walls = (y0: number, y1: number) => `${sideWall(true, y0, y1)}<g transform="translate(${W} 0) scale(-1 1)">${sideWall(false, y0, y1)}</g>`;

  // ---- the shadows the case lays on its own wall: under the overhead shelf, and beside the left
  // wall. The wall is farther off than it was drawn, so each is ruled at FAR of its old spacing. ----
  let cast = "";
  for (const o of [3, 5.8, 8.9, 12.4, 16.4, 21, 26.3, 32.5]) {
    const y = n1(wallTop + o * FAR);
    // the shadow is ruled between the lights' cones and left clear inside them; under the cones'
    // ends (y 268), where their light has gone, it runs on unbroken
    let x = X0 + d;
    if (y < c0 + reach)
      for (const lx of LETTERS) {
        cast += `M${n1(x)} ${y}H${n1(lx - lit(y))}`;
        x = lx + lit(y);
      }
    cast += `M${n1(x)} ${y}H${X1 - d}`;
  }
  let castL = "";
  for (const o of [3, 6.2, 10, 14.6, 20.2]) castL += `M${n1(X0 + d + o * FAR)} ${wallTop}V${yb}M${n1(X0 + d + o * FAR)} ${Y0}V${topY}`;
  let castR = "";
  for (const o of [3, 6.4, 10.6]) castR += `M${n1(X1 - d - o * FAR)} ${wallTop}V${yb}M${n1(X1 - d - o * FAR)} ${Y0}V${topY}`;

  // ---- the velvet top: its nap ruled to the shelf's own vanishing point, darker at the back, a pool of light under the word ----
  const topD = `M${X0 + d} ${yb}H${X1 - d}L${X1} ${yf}H${X0}Z`;
  let nap = "";
  const N = 104;
  for (let i = -N; i <= N; i++) nap += `M${n1(CX + (i / N) * (WIN.w / 2 - d))} ${yb}L${n1(CX + (i / N) * (WIN.w / 2))} ${yf}`;
  // the shadow the left wall lays across the velvet (a band along the wall's foot, its inner edge
  // running to the vanishing point, fading across the band), and the roll of cloth over the front edge
  const fx = n1(CX + (1 - d / (CX - X0)) * (X0 + 96 - CX));
  const fall = `M${X0 + d} ${yb}L${fx} ${yb}L${X0 + 96} ${yf}H${X0}Z`;
  const [ftx, fty] = [(X0 + d + fx) / 2 - (X0 + 48), yb - yf]; // the band's own direction, back to front
  const ftl = Math.hypot(ftx, fty);
  const [fgx, fgy] = [X0 + d / 2, (yb + yf) / 2]; // the middle of the wall's foot, where the fade starts
  const roll = 6.5;
  const rx = (edge: number, s: 1 | -1) => n1(edge + (s * d * roll) / (yf - yb));
  const shelfTop = `<path d="${topD}" fill="${velvet}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="${nap}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.15"/><path d="${topD}" fill="url(#lit)"/><path d="${fall}" fill="url(#fallg)"/>
    <path d="${topD}" fill="url(#pool)"/>${pools}
    <path d="M${rx(X0, 1)} ${yf - roll}H${rx(X1, -1)}L${X1} ${yf}H${X0}Z" fill="${lite}" opacity="0.16"/><path d="M${rx(X0, 1)} ${yf - roll}H${rx(X1, -1)}" stroke="${ink}" stroke-width="1" opacity="0.28"/>
    <path d="${topD}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>`;

  // ---- the shelf's front: a rounded nosing, a flat face that carries the plate, a bead and reel, and the shadow under its overhang ----
  const [px0, px1, py0, py1] = [CX - 104, CX + 104, yf + 6, yf + 24];
  const pr = 3.4;
  const plateD = (x0: number, y0: number, x1: number, y1: number, r: number) =>
    `M${n1(x0 + r)} ${n1(y0)}H${n1(x1 - r)}A${r} ${r} 0 0 0 ${n1(x1)} ${n1(y0 + r)}V${n1(y1 - r)}A${r} ${r} 0 0 0 ${n1(x1 - r)} ${n1(y1)}H${n1(x0 + r)}A${r} ${r} 0 0 0 ${n1(x0)} ${n1(y1 - r)}V${n1(y0 + r)}A${r} ${r} 0 0 0 ${n1(x0 + r)} ${n1(y0)}Z`;
  const pm = yf + 15; // the plate's middle line
  // one half of the plate's engraving: one unbroken running scroll that ends in a curl (never a row
  // of dashes, which reads as lettering); the other half is its mirror, and a lozenge joins them
  const scroll = `M5.5 0C11 -5 18 -5 24 0S37 5 43 0S55 -4.6 60 -1.2C63.4 1.2 61.6 5.2 58.4 4.2C56.2 3.5 56.6 0.9 58.4 1.2`;
  const screw = (x: number, a: number) =>
    `<circle cx="${x}" cy="${pm}" r="3.3" fill="${goldDeep}" stroke="${ink}" stroke-width="1.1"/><path d="M${n1(x - 2.6 * Math.cos(a))} ${n1(pm - 2.6 * Math.sin(a))}L${n1(x + 2.6 * Math.cos(a))} ${n1(pm + 2.6 * Math.sin(a))}" stroke="${ink}" stroke-width="1.1"/><path d="M${n1(x - 2)} ${n1(pm - 0.9)}A2.2 2.2 0 0 1 ${n1(x - 0.2)} ${n1(pm - 2.2)}" fill="none" stroke="${lite}" stroke-width="0.9" stroke-linecap="round"/>`;
  const plate = `<path d="${plateD(px0 + 1.4, py0 + 1.8, px1 + 1.4, py1 + 1.8, pr)}" fill="${ink}" opacity="0.32"/>
    <path d="${plateD(px0, py0, px1, py1, pr)}" fill="${gold}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M${px0 + 5} ${py0 + 1.5}H${px1 - 5}" stroke="${lite}" stroke-width="1.2" opacity="0.9"/><path d="M${px0 + 5} ${py1 - 1.4}H${px1 - 5}" stroke="${goldDeep}" stroke-width="1.2"/>
    <path d="${plateD(px0 + 3, py0 + 3, px1 - 3, py1 - 3, 2)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.7"/>
    <g fill="none" stroke="${ink}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"><path d="${scroll}" transform="translate(${CX} ${pm})"/><path d="${scroll}" transform="translate(${CX} ${pm}) scale(-1 1)"/></g>
    <path d="M${CX} ${pm - 3.4}l3.4 3.4l-3.4 3.4l-3.4 -3.4Z" fill="${ink}" opacity="0.8"/>
    <path d="M${CX + 70} ${pm}h10M${CX - 70} ${pm}h-10" stroke="${ink}" stroke-width="0.9" opacity="0.6" stroke-linecap="round"/>
    ${screw(CX - 93, 0.6)}${screw(CX + 93, -0.5)}`;
  const front = `<rect x="${X0}" y="${yf}" width="${WIN.w}" height="30" fill="${wood}"/><rect x="${X0}" y="${yf}" width="${WIN.w}" height="30" fill="url(#grain)"/>
    <rect x="${X0}" y="${yf}" width="${WIN.w}" height="5.4" fill="${woodTop}"/><path d="M${X0} ${yf + 1.9}H${X1}" stroke="${lite}" stroke-width="1.3" opacity="0.85"/><path d="M${X0} ${yf + 5.4}H${X1}" stroke="${ink}" stroke-width="1.1" opacity="0.7"/>
    <rect x="${X0}" y="${yf + 24.2}" width="${WIN.w}" height="5.8" fill="${woodDark}" opacity="0.4"/><rect x="${X0}" y="${yf + 24.2}" width="${WIN.w}" height="5.8" fill="url(#br2)"/><path d="M${X0} ${yf + 24.2}H${X1}" stroke="${ink}" stroke-width="1.1" opacity="0.7"/>
    <rect x="${X0}" y="${yf}" width="${WIN.w}" height="30" fill="none" stroke="${ink}" stroke-width="2.8"/>
    ${plate}`;

  // ---- the drawers: a mitred panel moulding, a grain, a drop ring on a rose ----
  const half = (WIN.w - 42) / 2;
  const drawer = (x: number, w: number) => {
    const [a, b] = [8, 16]; // the moulding's outer and inner lines, in from the drawer's edge
    const px = x + w / 2;
    const ry = dy + 29; // the rose
    const cy = ry + 13.5; // the ring's middle
    const R = 10.5;
    return `<rect x="${x}" y="${dy}" width="${w}" height="${Y1 - dy + 20}" rx="5" fill="${woodTop}" stroke="${ink}" stroke-width="2.2"/>
      <rect x="${x + b}" y="${dy + b}" width="${w - b * 2}" height="${Y1 - dy}" fill="url(#grain2)"/>
      <path d="M${x + a} ${Y1 + 4}V${dy + a}H${x + w - a}V${Y1 + 4}H${x + w - b}V${dy + b}H${x + b}V${Y1 + 4}Z" fill="${wood}"/>
      <path d="M${x + a + 2.6} ${Y1 + 4}V${dy + a + 2.6}H${x + w - a - 2.6}" fill="none" stroke="${lite}" stroke-width="1.5" opacity="0.7"/>
      <path d="M${x + w - b + 2.4} ${Y1 + 4}V${dy + b - 2.4}H${x + b - 2.4}" fill="none" stroke="${ink}" stroke-width="1.6" opacity="0.3"/>
      <path d="M${x + a} ${Y1 + 4}V${dy + a}H${x + w - a}V${Y1 + 4}M${x + b} ${Y1 + 4}V${dy + b}H${x + w - b}V${Y1 + 4}" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.75"/>
      <path d="M${x + a} ${dy + a}l${b - a} ${b - a}M${x + w - a} ${dy + a}l${a - b} ${b - a}" stroke="${ink}" stroke-width="1" opacity="0.6"/>
      <rect x="${x + 2}" y="${dy + 1.5}" width="${w - 4}" height="7" fill="url(#under)"/>
      <circle cx="${px + 2}" cy="${cy + 2.6}" r="${R}" fill="none" stroke="${ink}" stroke-width="4.4" opacity="0.2"/>
      <circle cx="${px}" cy="${cy}" r="${R}" fill="none" stroke="${ink}" stroke-width="6.6"/><circle cx="${px}" cy="${cy}" r="${R}" fill="none" stroke="${gold}" stroke-width="3.8"/>
      <path d="M${n1(px - R * 0.94)} ${n1(cy - R * 0.34)}A${R} ${R} 0 0 1 ${n1(px - R * 0.34)} ${n1(cy - R * 0.94)}" fill="none" stroke="${lite}" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M${n1(px + R * 0.5)} ${n1(cy + R * 0.87)}A${R} ${R} 0 0 0 ${n1(px + R)} ${cy}" fill="none" stroke="${goldDeep}" stroke-width="1.6" stroke-linecap="round"/>
      ${boss(px, ry, 7.4, gold, ink, lite, 8)}`;
  };

  return `<defs>${clip("w")}${quilt("qa", 1)}${quilt("qb", 0.55)}${hatch("grain", 0, 5, ink, 1, 0.3)}${hatch("grainv", 90, 5, ink, 1, 0.26)}${hatch("grain2", 0, 6, ink, 1, 0.12)}${hatch("rule", 0, 3.4, ink, 1, 0.3)}${hatch("sideh", 58, 4, ink, 1, 0.26)}${hatch("shade", 58, 2.6, ink, 0.8, 0.4)}
    <!-- the shield's escutcheon, in the shield's own units: its ruled side is cut to it -->
    <clipPath id="esc"><path d="M-18 -82H18V-53.2C18 -38.8 7.2 -30.4 0 -26.8C-7.2 -30.4 -18 -38.8 -18 -53.2Z"/></clipPath>
    ${beadReel("br1", 18, 8, ink, lite, `translate(${X0} ${topY + 4.2})`)}${beadReel("br2", 13, 5.8, ink, lite, `translate(${X0} ${yf + 24.2})`)}
    <linearGradient id="lit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.3"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <linearGradient id="under" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.34"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <linearGradient id="deepen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0"/><stop offset="1" stop-color="${ink}" stop-opacity="0.3"/></linearGradient>
    <linearGradient id="back" gradientUnits="userSpaceOnUse" x1="${X0}" y1="0" x2="${X0 + d}" y2="0"><stop offset="0" stop-color="${ink}" stop-opacity="0"/><stop offset="1" stop-color="${ink}" stop-opacity="0.26"/></linearGradient>
    <linearGradient id="castg" gradientUnits="userSpaceOnUse" x1="0" y1="${wallTop}" x2="0" y2="${n1(wallTop + 34 * FAR)}"><stop offset="0" stop-color="${ink}" stop-opacity="0.5"/><stop offset="1" stop-color="${ink}" stop-opacity="0.04"/></linearGradient>
    <linearGradient id="castl" gradientUnits="userSpaceOnUse" x1="${X0 + d}" y1="0" x2="${n1(X0 + d + 30 * FAR)}" y2="0"><stop offset="0" stop-color="${ink}" stop-opacity="0.5"/><stop offset="1" stop-color="${ink}" stop-opacity="0.04"/></linearGradient>
    <linearGradient id="fallg" gradientUnits="userSpaceOnUse" x1="${fgx}" y1="${fgy}" x2="${n1(fgx - (fty / ftl) * 24)}" y2="${n1(fgy + (ftx / ftl) * 24)}"><stop offset="0" stop-color="${ink}" stop-opacity="0.26"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <linearGradient id="ends" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${ink}" stop-opacity="0.2"/><stop offset="0.14" stop-color="${ink}" stop-opacity="0"/><stop offset="0.86" stop-color="${ink}" stop-opacity="0"/><stop offset="1" stop-color="${ink}" stop-opacity="0.2"/></linearGradient>
    <linearGradient id="tops" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.17"/><stop offset="0.7" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <radialGradient id="vig" gradientUnits="userSpaceOnUse" cx="${CX}" cy="323" r="640" gradientTransform="translate(0 323) scale(1 0.42) translate(0 -323)"><stop offset="0.6" stop-color="${ink}" stop-opacity="0"/><stop offset="1" stop-color="${ink}" stop-opacity="0.3"/></radialGradient>
    ${lightPool("pool", CX, FEET_Y + 5, 500, 32, "#ffe3d2", 0.3)}
    <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lamp}" stop-opacity="0.24"/><stop offset="1" stop-color="${lamp}" stop-opacity="0"/></linearGradient>
    <linearGradient id="rayg" gradientUnits="userSpaceOnUse" x1="0" y1="${c0}" x2="0" y2="${n1(c0 + reach - 2)}"><stop offset="0" stop-color="${lamp}" stop-opacity="0.44"/><stop offset="1" stop-color="${lamp}" stop-opacity="0"/></linearGradient>
    <radialGradient id="ppool"><stop offset="0" stop-color="${lamp}" stop-opacity="0.3"/><stop offset="0.5" stop-color="${lamp}" stop-opacity="0.14"/><stop offset="1" stop-color="${lamp}" stop-opacity="0"/></radialGradient>
    <!-- the light behind the word: the shipped glow, raised a little (0.42 to 0.47) now the wall is deeper, so the letters' dark arms read as they did -->
    <radialGradient id="wglow" cx="0.5" cy="0.62" r="0.62"><stop offset="0" stop-color="#ffffff" stop-opacity="0.47"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${baize}"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${topY - Y0}" fill="url(#qa)"/><rect x="${X0}" y="${topY}" width="${WIN.w}" height="${yb - topY}" fill="url(#qb)"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${topY - Y0}" fill="url(#tops)"/><rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${topY - Y0}" fill="url(#ends)"/>
    <rect x="${X0}" y="${topY}" width="${WIN.w}" height="${yb - topY}" fill="url(#wglow)"/>
    <rect x="${X0}" y="${topY}" width="${WIN.w}" height="${yb - topY}" fill="url(#vig)"/>
    <path d="${cast}" fill="none" stroke="url(#castg)" stroke-width="1.1"/><path d="${castL}" fill="none" stroke="url(#castl)" stroke-width="1.1"/><path d="${castR}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.2"/>
    ${walls(topY - (yf - topY - 16), topY)}${prizes}${over}
    ${cones}<path d="${rays}" fill="none" stroke="url(#rayg)" stroke-width="1"/>${pucks}
    ${walls(topY + 16, yf)}
    ${shelfTop}
    <rect x="${X0}" y="${dy - 8}" width="${WIN.w}" height="${Y1 - dy + 8}" fill="${woodDark}"/><rect x="${X0}" y="${dy - 8}" width="${WIN.w}" height="9" fill="url(#rule)"/>
    ${front}
    ${drawer(X0 + 14, half)}${drawer(X0 + 28 + half, half)}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.07"/>
  </g>`;
}
