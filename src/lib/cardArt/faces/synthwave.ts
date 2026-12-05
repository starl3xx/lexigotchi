/**
 * Synthwave. A dusk in print inks: a striped sun going down behind the word, a neon grid running to
 * the horizon, mountains and palms at the two sides, stars over all of it.
 *
 * The owner's draft is a screen's neon (magenta, cyan, a hot yellow). This is the same picture as
 * a print: aubergine, plum, pale gold, a muted teal, and one hot pink, with the tone made of line.
 * What it IS stays: the striped sun, the grid to the horizon, the palms, the dusk.
 *
 * THIS IS VERSION 2. The owner on version 1 (2026-11-29): "For Synthwave I like it a lot actually."
 * Then five notes, and nothing else moved: the composition, the sun's place and size, the mountains
 * and their teal ridge lines, the stars, the sun's rays, the horizon, the vanishing point, and the
 * floor's colour are version 1's (every star, ray, and mountain element is the same markup). All
 * five notes point one way: more plainly an '80s picture, still a print. His words, and what each
 * became (the code beside each thing says more):
 *
 * 1. "I think that the grid on the ground can be a little more neon." A grid line is drawn as a
 *    neon tube is drawn in ink: a light pink core, and under it a hot pink halo in two nested
 *    layers. Far lines are thin and pale and have no halo; the halo begins under the feet line.
 *    One number, NEON, steps it up or down.
 * 2. "It also feels to me a little bit like the light underneath the letters doesn't quite match
 *    the perspective of the ground. I think that can be fixed." Version 1 had an oval pool of light
 *    under the word, and nothing that lies on a floor in one-point perspective is a free oval. Now
 *    every edge of the light is LEVEL or RUNS TO THE VANISHING POINT: a glow along the horizon
 *    across the plane's width, and the sun's reflection as a lane between the grid's own lines.
 * 3. "The palm trees can be more polygonal. I like that they include line work but I think
 *    generally they can be more polygonal." The palms are faceted, in the mountains' own language:
 *    straight edges, a plane toward the sun and a plane turned from it, line work on the plane in
 *    shade. Their feet, crowns, sizes, and the way each frond leaves the crown are version 1's
 *    (less one short frond a palm, which hung behind the trunk's head and, as a faceted shape,
 *    only made a knot there).
 * 4. "The sun in the background can have a little more obvious or definite horizontal lines, like
 *    line gradations, in a more obvious '80s reference." Seven gaps cut the disc, thin high up and
 *    thicker toward the horizon, three of them above the letters' heads; the sky shows through
 *    them; and the disc's colour steps from slab to slab.
 * 5. "I also wouldn't mind seeing the gradation on the sky have clear delineations between colors
 *    in the gradient, not in your face but clear." Seven flat bands with a clean level edge between
 *    each two, in version 1's colours. The top band is the tallest.
 *
 * THE GROUND is the grid plane in one-point perspective. The horizon is at HZ (y 405), above the
 * feet (y 450), and the vanishing point is on it at the card's middle (VX). The lines that run back
 * all run to that point; one passes under each letter's middle and four between each pair. The cross
 * lines are spaced as distance spaces them (their depth under the horizon is GRID / n), so they
 * crowd toward the horizon. Only 45 units lie between the feet and the horizon, and the cross lines
 * there would be 3 units apart and closer: they fade out at the feet line, and the far plane is haze
 * and light. Each line that runs back is a thin wedge, about 2.3 units and strong near you, under 1
 * and faint far off (they start 11 units under the horizon: all of them meet at one point, behind
 * the middle letter). Distance is lighter.
 *
 * A DARK face, so the word stands in light (../scenes, DARK_SCENES, says why):
 * - behind it, the sun, pale gold to coral, with no dark outline (its rim runs behind the second
 *   and fourth letters), and the sky's lightest bands. A gap in the sun is the sky's own colour at
 *   its height, never darker than a mid tone: the letters' dark arms stand before the low gaps.
 * - under it, the horizon's glow on the plane (the word stands only 45 units under the horizon)
 *   and the sun's lane. The floor beside the first and last letters' shoes is measured against
 *   version 1 and is no darker (the mean grey of the same patch of floor in a picture of each).
 * The dark things (the palms, the near hills) stand at the two sides, outside the word's width.
 *
 * THE MOUNTAINS are two planes: the tall range is far (lighter, hazed toward the sun), the low
 * hills at the card's edges are near (darker). The draft's cyan edge is a thin pale teal line along
 * each ridge. Each peak sends an arete down toward you: the face on the sun's side of it is lit,
 * the other is hatched in shade, and hachures run down the fall line from the ridge as an old map
 * draws a mountain. No peak stands behind a letter. THE PALMS: a tall one leaves through the bottom
 * edge at each side (near: dark), and a small pale one stands farther back on the grid at the left,
 * its shadow on the plane, as the draft has two at the left and one at the right. In the band of
 * the word's height (y 283 to 452) no part of a palm is nearer the word than x 172 at the left and
 * x 1098 at the right (measured from the markup, not judged by eye: version 1 claimed it by eye and
 * was wrong once).
 *
 * ADDED to the draft, and easy to strike (each is one line in the return, or one list entry): the
 * fine rays round the sun (`rays`: the neon's glow, as an engraver rules it), the far palm's shadow,
 * the coconuts (`nut`), the hachures on the mountains.
 *
 * NO `<pattern>` IN THIS FACE. Every hatch is real lines (`ruled`, below, says why: the server's
 * renderer breaks the lines of a turned pattern into dots).
 */
import { n1, rng, star } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { X0, X1, Y0, Y1, clip, lightPool, mix } from "../faceParts";
import { at, cubic, curveOf, pathD, quad, type Pt } from "../kit";

const W = 1200;
const VX = W / 2;
const HZ = 405; // the horizon, and the eye's height
/** Two decimals, for an opacity (n1 alone would flatten 0.36 to 0.4). */
const o2 = (v: number) => Number(v.toFixed(2));
const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;
const poly = (p: readonly Pt[]) => `${pathD(p)}Z`;

/**
 * A hatch as REAL LINES: parallel strokes at `deg`, `gap` apart, across the box that holds `pts`.
 * The caller clips them to the shape. Never a turned `<pattern>` in this face: the server's renderer
 * (resvg, which draws the share pictures and the video's card) breaks each line of a turned pattern
 * into dots at every tile, so a hatch came out as a woven mesh there while a browser drew it whole.
 * The first comparison of the two renderers did not show it (it printed 0.00% for every face,
 * whatever was drawn); a plain count of the pixels that differ did.
 */
function ruled(pts: readonly Pt[], deg: number, gap: number): string {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const a = (deg * Math.PI) / 180;
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  const [nx, ny] = [-uy, ux];
  const across = [x0 * nx + y0 * ny, x1 * nx + y0 * ny, x0 * nx + y1 * ny, x1 * nx + y1 * ny];
  let d = "";
  for (let c = Math.min(...across) + gap / 2; c < Math.max(...across); c += gap) {
    // the stretch of this line that lies inside the box
    const [px, py] = [nx * c, ny * c];
    let [t0, t1] = [-1e9, 1e9];
    for (const [p, u, lo, hi] of [[px, ux, x0, x1], [py, uy, y0, y1]]) {
      if (Math.abs(u) < 1e-9) {
        if (p < lo || p > hi) t1 = -1e9;
        continue;
      }
      t0 = Math.max(t0, Math.min((lo - p) / u, (hi - p) / u));
      t1 = Math.min(t1, Math.max((lo - p) / u, (hi - p) / u));
    }
    if (t1 - t0 < 1) continue;
    d += `M${n1(px + ux * t0)} ${n1(py + uy * t0)}L${n1(px + ux * t1)} ${n1(py + uy * t1)}`;
  }
  return d;
}

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** The corners of a regular polygon, the first at `deg` (0 = right, 90 = down). */
const corners = (cx: number, cy: number, r: number, n: number, deg: number): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const a = ((deg + (360 * i) / n) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as Pt;
  });

/**
 * A palm, FACETED (version 2; the owner: "The palm trees can be more polygonal. I like that they
 * include line work"). The same language as the mountains: straight edges, flat planes, a plane
 * toward the sun and a plane turned from it, and the line work on the plane in shade.
 */
interface Palm {
  base: Pt;
  c1: Pt;
  c2: Pt;
  top: Pt;
  /** its size: 1 is a near palm */
  k: number;
  /** how many straight segments its trunk has */
  joints: number;
  /** the plane turned from the sun, and the plane turned to it */
  fill: string;
  lit: string;
  ink: string;
  /** the pale line, and how strong it is */
  lite: string;
  op: number;
  /** which side the sun is on: 1 to its right, -1 to its left */
  sun: 1 | -1;
  /** each frond, back to front: the way it leaves the crown (degrees, 0 = right, -90 = up), its length, how far its tip hangs, how high it arches */
  fronds: number[][];
}

/**
 * One frond: its rib is a strip bent in four straight runs, and its blade is two planes that meet
 * along the rib. Each plane has a saw edge of triangular leaflets that lean toward the tip. One
 * plane is lit and flat; the other is in shade and hatched along its leaflets.
 */
function frond(o: Palm, deg: number, len: number, droop: number, lift: number): string {
  const { k, top } = o;
  const a = (deg * Math.PI) / 180;
  const L = len * k;
  const b: Pt = [top[0] + L * Math.cos(a), top[1] + L * Math.sin(a) + droop * k];
  const q: Pt = [top[0] + 0.5 * L * Math.cos(a), top[1] + 0.5 * L * Math.sin(a) - lift * k];
  const rib = curveOf(quad(top, q, b, 4));
  const M = Math.max(4, Math.round(rib.len / (18 * Math.sqrt(k))));
  const wide = (u: number) => 21 * k * (0.3 + 0.7 * Math.sin(Math.PI * Math.pow(u, 0.85))) * Math.min(1, (1 - u) / 0.2);
  /** A point beside the rib: a share u of the way along it, `off` units out on the side s. */
  const beside = (u: number, off: number, s: number): Pt => {
    const p = at(rib, u * rib.len);
    return [p.x - p.ty * off * s, p.y + p.tx * off * s];
  };
  // the lit plane is the one that faces up, or toward the sun where the frond stands upright
  const mid = at(rib, rib.len / 2);
  const faces = (s: number) => -(mid.tx * s) + 0.5 * o.sun * (-mid.ty * s);
  const litSide = faces(1) >= faces(-1) ? 1 : -1;
  const plane = (s: number) => {
    const edge: Pt[] = [];
    let hatchD = "";
    for (let j = 0; j < M; j++) {
      const valley = beside(j / M, wide(j / M) * 0.4, s);
      const tip = beside((j + 0.85) / M, wide((j + 0.5) / M), s);
      edge.push(valley, tip);
      // the hatch: two strokes a leaflet, parallel, along the leaflet's own lean (from its foot on
      // the rib to its point)
      if (s !== litSide) {
        const foot = beside(j / M, 0, s);
        for (const [u, share] of [[0.3, 0.5], [0.6, 0.26]]) {
          const from = beside((j + u) / M, 0, s);
          hatchD += pathD([from, [from[0] + (tip[0] - foot[0]) * share, from[1] + (tip[1] - foot[1]) * share]]);
        }
      }
    }
    return { d: `${pathD([rib.p[0], ...edge, ...[...rib.p].reverse()])}Z`, hatchD, saw: pathD(edge.slice(1)) };
  };
  const [lit, shade] = [plane(litSide), plane(-litSide)];
  // The line work. On a plane this dark an ink line is lost, so the hatch on the plane in shade is
  // drawn in the lit plane's own colour (a pale line on a dark plate, as the Night Rooftop draws).
  // The rib is a pale line, and on a near palm the lit plane's saw edge carries a faint one.
  return `<path d="${shade.d}" fill="${o.fill}"/><path d="${lit.d}" fill="${o.lit}"/>
    <path d="${shade.hatchD}" fill="none" stroke="${mix(o.lit, o.lite, 0.24)}" stroke-width="${n1(1.1 * Math.sqrt(k))}" opacity="0.8"/>
    ${k > 0.7 ? `<path d="${lit.saw}" fill="none" stroke="${o.lite}" stroke-width="0.9" opacity="${o2(o.op * 0.36)}" stroke-linejoin="round"/>` : ""}
    <path d="${pathD(rib.p)}" fill="none" stroke="${o.lite}" stroke-width="${n1(1.3 * Math.sqrt(k))}" opacity="${o.op}"/>`;
}

function palm(o: Palm): string {
  const { k, top } = o;
  const N = o.joints;
  // the trunk: straight segments, each narrow at its foot and wider at its head (so the two sides
  // step in and out), each in two planes that meet at an arris toward the sun's side
  const spine = cubic(o.base, o.c1, o.c2, top, N);
  const hw = (t: number) => (12.5 - 5.5 * t) * k;
  let lit = "";
  let shade = "";
  let hatchD = "";
  let joints = "";
  let edge = "";
  let glint = "";
  for (let j = 0; j < N; j++) {
    const [a, b] = [spine[j], spine[j + 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [tx, ty] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const [rx, ry] = [-ty * o.sun, tx * o.sun]; // across the trunk, toward the sun's side
    const [wa, wb] = [hw(j / N) * 0.84, hw((j + 1) / N) * 1.16];
    // a joint is a chevron: it points up above the horizon and down below it, as a round trunk's
    // rings bow to an eye at the horizon's height
    const [bowA, bowB] = [hw(j / N) * 0.9 * clamp1((HZ - a[1]) / 170), hw((j + 1) / N) * 0.9 * clamp1((HZ - b[1]) / 170)];
    const pt = (o0: Pt, side: number, along: number): Pt => [o0[0] + rx * side + tx * along, o0[1] + ry * side + ty * along];
    const [aSun, aMid, aFar] = [pt(a, wa, 0), pt(a, wa * 0.3, bowA), pt(a, -wa, 0)];
    const [bSun, bMid, bFar] = [pt(b, wb, 0), pt(b, wb * 0.3, bowB), pt(b, -wb, 0)];
    lit += poly([aSun, aMid, bMid, bSun]);
    shade += poly([aMid, aFar, bFar, bMid]);
    const n = Math.max(2, Math.round(len / (5.2 * Math.sqrt(k))));
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      hatchD += pathD([lerp(aMid, bMid, f), lerp(lerp(aMid, bMid, f), lerp(aFar, bFar, f), 0.9)]);
    }
    joints += pathD([bSun, bMid, bFar]);
    edge += pathD([lerp(aSun, bSun, 0.08), lerp(aSun, bSun, 0.94)]);
    glint += pathD([lerp(bSun, bMid, 0.12), lerp(bSun, bMid, 0.92)]);
  }
  const hub = corners(top[0], top[1] + 2 * k, 9 * k, 6, 0);
  const nut = (dx: number, dy: number) => {
    const c = corners(top[0] + dx * k, top[1] + dy * k, 5.8 * k, 6, 30);
    const half = o.sun > 0 ? [c[4], c[5], c[0], c[1]] : [c[1], c[2], c[3], c[4]];
    return `<path d="${poly(c)}" fill="${o.fill}" stroke="${o.ink}" stroke-width="${n1(1.3 * k)}" stroke-linejoin="round"/><path d="${poly(half)}" fill="${o.lit}"/>`;
  };
  return `<path d="${shade}" fill="${o.fill}"/><path d="${lit}" fill="${o.lit}"/>
    <path d="${hatchD}" fill="none" stroke="${mix(o.lit, o.lite, 0.16)}" stroke-width="${n1(Math.sqrt(k))}" opacity="0.85"/>
    <path d="${joints}" fill="none" stroke="${o.ink}" stroke-width="${n1(1.5 * Math.sqrt(k))}" opacity="0.85" stroke-linejoin="round"/>
    <path d="${glint}" fill="none" stroke="${o.lite}" stroke-width="${n1(1.1 * Math.sqrt(k))}" opacity="${o2(o.op * 0.8)}"/>
    <path d="${edge}" fill="none" stroke="${o.lite}" stroke-width="${n1(1.4 * Math.sqrt(k))}" opacity="${o.op}"/>
    ${o.fronds.map(([deg, len, droop, lift]) => frond(o, deg, len, droop, lift)).join("")}
    <path d="${poly(hub)}" fill="${o.fill}"/>${nut(-7, 9)}${nut(5, 11)}${nut(-1, 15)}`;
}

export function synthwave(): string {
  const ink = "#2a1d47"; // aubergine: the shade ink
  const skyTop = "#3d3166";
  const cream = "#f6e9cd"; // the pale line, and the stars
  const goldLite = "#ecd9a0"; // the Stage's pale gold: the sun's top, and the gold stars
  const sienna = "#b0553f"; // the sun's ruling
  const neon = "#e2408f"; // the grid's halo: a hot pink, as an ink (version 1's lines were a muted rose, #e9a7b7)
  const tube = "#ffe3ee"; // a grid line's core near you: nearly white-pink
  const tubeFar = "#f3a3c4"; // and far off
  const teal = "#a5d2c7";
  const glow = "#ffe7c2"; // the sun's light on the plane
  const far = "#765887"; // the far range
  const farLit = "#b3869c"; // and its foot, in the haze
  const near = "#4f3d6c"; // the near hills
  // A near palm's two planes. Both are darker than the darkest band of the sky (#3d3166), so the
  // palm keeps its silhouette: a lit plane as light as the sky behind it reads as a hole in the palm.
  const leaf = "#211936"; // the planes turned from the sun
  const leafLit = "#2c2247"; // and the planes turned to it (once #3a2d58: with the sky's lines and the
  // leaf's cream edges it measured as light as the top band, and the upright fronds read as holes)

  // ---- the sky: ruled in bands, the lines thinning toward the sun's light -------------------------
  // VERSION 2: seven flat bands with a clean level edge between each two (the owner: "clear
  // delineations between colors in the gradient, not in your face but clear"). The colours are
  // version 1's, made flat. The top band is the tallest (no band along the card's top edge) and the
  // bands grow narrower toward the horizon. Each band is still ruled at its own weight and spacing.
  // Each band is PAINTED FROM ITS TOP DOWN TO THE HORIZON, so the next band covers it: two bands that
  // only met edge to edge let the card's paper show through the joint as a pale line, of a different
  // strength at each edge and each size (a renderer smooths each edge against what is under it).
  // [the band's foot, the gap between its lines, their weight, their strength, its colour]
  const BANDS: [number, number, number, number, string][] = [[134, 4.6, 1.5, 0.34, skyTop], [204, 5, 1.3, 0.3, "#4c3a74"], [260, 5.4, 1.15, 0.24, "#634379"], [306, 6, 1, 0.18, "#844d7f"], [344, 6.8, 0.9, 0.12, "#aa6080"], [376, 7.4, 0.8, 0.08, "#c4747f"], [HZ, 8, 0.7, 0.05, "#e6aa8e"]];
  let rules = "";
  let sky = "";
  BANDS.forEach(([to, gap, w, op, c], i) => {
    const from = i ? BANDS[i - 1][0] : Y0;
    sky += `<rect x="${X0}" y="${from}" width="${WIN.w}" height="${HZ + 2 - from}" fill="${c}"/>`;
    let d = "";
    for (let y = from + gap * 0.6; y < to - 1.5; y += gap) d += `M${X0} ${n1(y)}H${X1}`;
    rules += `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" opacity="${op}"/>`;
  });

  // ---- the sun ------------------------------------------------------------------------------------
  // VERSION 2 (the owner: "a little more obvious or definite horizontal lines, like line gradations,
  // in a more obvious '80s reference"): the disc is cut by seven GAPS that the sky shows through,
  // thin high in the disc and thicker toward the horizon. The tiles cover the disc's lower half, so
  // the first three gaps are above the letters' heads (the eyes reach y 283). A gap is a real
  // opening: the disc is drawn as the slabs between the gaps, so each gap is the sky's own colour at
  // its height, and no band of the sky has its foot inside a gap (BANDS, above). The disc's colour
  // steps from slab to slab, pale gold at the top to coral at the horizon; the top slab is whole.
  const [SX, SY, SR] = [VX, 352, 180];
  const chord = (y: number, r = SR) => Math.sqrt(Math.max(0, r * r - (y - SY) ** 2));
  // [a gap's top, its height]
  const GAPS = [[228, 4], [249.5, 5.5], [272, 7], [295.5, 9], [320.5, 11.5], [347.5, 14], [376, 17]];
  const SLABS: [number, number][] = [];
  let slabTop = SY - SR;
  for (const [gy, gh] of GAPS) {
    SLABS.push([slabTop, gy]);
    slabTop = gy + gh;
  }
  SLABS.push([slabTop, HZ]);
  /** The disc's colour at a share t of the way from its top to the horizon (version 1's own gradient, with a deeper coral at its foot so the low gaps read). */
  const SUN_STOPS: [number, string][] = [[0, goldLite], [0.3, "#ebc87e"], [0.65, "#ebb074"], [1, "#e4876b"]];
  const sunAt = (t: number) => {
    let k = 1;
    while (k < SUN_STOPS.length - 1 && SUN_STOPS[k][0] < t) k++;
    const [[ta, ca], [tb, cb]] = [SUN_STOPS[k - 1], SUN_STOPS[k]];
    return mix(ca, cb, Math.max(0, Math.min(1, (t - ta) / (tb - ta))));
  };
  /** The part of a circle of radius r (about the sun's centre) between two heights: its two sides are arcs. */
  const slabD = (ya: number, yb: number, r = SR) => {
    const [ca, cb] = [chord(ya, r), chord(yb, r)];
    if (ca < 1) return `M${n1(SX - cb)} ${yb}A${r} ${r} 0 0 1 ${n1(SX + cb)} ${yb}Z`;
    return `M${n1(SX - cb)} ${yb}A${r} ${r} 0 0 1 ${n1(SX - ca)} ${ya}H${n1(SX + ca)}A${r} ${r} 0 0 1 ${n1(SX + cb)} ${yb}Z`;
  };
  let slabs = "";
  let rim = ""; // a pale line just inside the disc's edge, on the slabs only
  // each slab's ruling: fine lines, heavier in the lower slabs, and always finer than the thinnest gap
  const sunRules = ["", "", "", ""];
  SLABS.forEach(([ya, yb], i) => {
    slabs += `<path d="${slabD(ya, yb)}" fill="${sunAt(i / (SLABS.length - 1))}"/>`;
    const rr = SR - 2.2;
    const [ca, cb] = [chord(ya, rr), chord(yb, rr)];
    rim += ca < 1 ? `M${n1(SX - cb)} ${yb}A${rr} ${rr} 0 0 1 ${n1(SX + cb)} ${yb}` : `M${n1(SX - cb)} ${yb}A${rr} ${rr} 0 0 1 ${n1(SX - ca)} ${ya}M${n1(SX + ca)} ${ya}A${rr} ${rr} 0 0 1 ${n1(SX + cb)} ${yb}`;
    const count = Math.max(1, Math.round((yb - ya) / 5.8));
    for (let k = i ? 0 : 1; k < count; k++) {
      const y = ya + ((k + 0.5) * (yb - ya)) / count;
      const c = chord(y, SR - 2.5);
      if (c > 6) sunRules[Math.min(3, Math.floor(i / 2))] += `M${n1(SX - c)} ${n1(y)}H${n1(SX + c)}`;
    }
  });
  // its light in the sky: fine rays, long and short in turn (the neon's glow, as an engraver rules it)
  const rays = ["", ""];
  const NR = 84;
  for (let i = 1; i < NR; i++) {
    const a = Math.PI + (i / NR) * Math.PI;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [r0, r1] = [SR + 11, SR + (i % 2 ? 46 : 84)];
    if (SY + r0 * s > HZ - 60) continue; // none low at the two sides, where the word's outer letters stand
    rays[i % 2] += `M${n1(SX + r0 * c)} ${n1(SY + r0 * s)}L${n1(SX + r1 * c)} ${n1(SY + r1 * s)}`;
  }
  const sunRays = `<path d="${rays[0]}" fill="none" stroke="${cream}" stroke-width="1.2" opacity="0.2" stroke-linecap="round"/><path d="${rays[1]}" fill="none" stroke="${cream}" stroke-width="1.1" opacity="0.16" stroke-linecap="round"/>`;
  const sun = `${slabs}
    ${sunRules.map((d, i) => `<path d="${d}" fill="none" stroke="${sienna}" stroke-width="${[0.7, 0.9, 1.1, 1.3][i]}" opacity="${[0.26, 0.3, 0.34, 0.38][i]}"/>`).join("")}
    <path d="${rim}" fill="none" stroke="#fff3cf" stroke-width="1.5" opacity="0.6"/>`;

  // ---- the stars: the large ones placed by hand, [x, y, size, 1 for a gold one] -------------------
  const BIG = [[262, 94, 8.5, 0], [352, 168, 5.5, 1], [436, 78, 6.5, 0], [530, 132, 5, 0], [612, 86, 7.5, 1], [706, 136, 5.5, 0], [790, 74, 7, 0], [872, 150, 6, 1], [946, 70, 5, 0], [300, 236, 4.5, 0], [908, 228, 5, 0]];
  const big = BIG.map(([x, y, k, g]) => star(x, y, k, g ? goldLite : cream)).join("");
  const r = rng(84);
  let dotsFar = "";
  let dotsNear = "";
  for (let k = 0; k < 150; k++) {
    const x = X0 + 12 + r() * (WIN.w - 24);
    const y = Y0 + 9 + r() * 300;
    const v = r();
    const size = r();
    if (r() < (y - Y0) / 330) continue; // fewer toward the sun's light
    if (Math.hypot(x - SX, y - SY) < SR + 16) continue;
    if (BIG.some(([bx, by]) => Math.hypot(x - bx, y - by) < 18)) continue;
    const quiet = x > 170 && x < 1030 && y > 262;
    if (quiet && (v > 0.3 || size > 0.5)) continue; // behind the word: a few tiny dots, no more
    if (v > 0.5 && !quiet) dotsNear += dot(x, y, n1(1.2 + size * 0.9));
    else dotsFar += dot(x, y, n1(0.8 + size * 0.6));
  }
  const stars = `<path d="${dotsFar}" fill="${cream}" opacity="0.55"/><path d="${dotsNear}" fill="${cream}" opacity="0.9"/>${big}`;

  // ---- the mountains: a far range at each side, and a low near hill at each edge -------------------
  const ridgeL: Pt[] = [[X0 - 2, 322], [66, 300], [84, 306], [124, 258], [146, 280], [160, 276], [196, 310], [228, 330], [290, 370], [352, HZ]];
  const ridgeR: Pt[] = [[X1 + 2, 300], [1128, 282], [1112, 290], [1078, 244], [1052, 270], [1040, 266], [1004, 300], [972, 322], [908, 368], [850, HZ]];
  // Each peak sends an arete down toward you: the face on the sun's side of it is lit, the face on
  // the other side is in shade as far as the next gully. [the arete, the gully beyond its shade]
  const cutsL: Pt[][] = [[[124, 258], [112, 300], [104, 350], [92, HZ]], [[160, 276], [176, 318], [196, 362], [214, HZ]]];
  const gullyL: Pt[] = [[146, 280], [150, 330], [160, HZ]];
  const cutsR: Pt[][] = [[[1078, 244], [1090, 290], [1098, 345], [1110, HZ]], [[1040, 266], [1024, 312], [1004, 360], [986, HZ]]];
  const gullyR: Pt[] = [[1052, 270], [1048, 326], [1038, HZ]];
  const shadeL: Pt[][] = [[...ridgeL.slice(0, 4), ...cutsL[0].slice(1), [X0 - 2, HZ]], [...cutsL[1], ...[...gullyL].reverse()]];
  const shadeR: Pt[][] = [[...ridgeR.slice(0, 4), ...cutsR[0].slice(1), [X1 + 2, HZ]], [...cutsR[1], ...[...gullyR].reverse()]];
  const hillL: Pt[] = [[X0 - 2, 338], [70, 328], [118, 356], [160, 388], [182, HZ]];
  const hillR: Pt[] = [[X1 + 2, 330], [1136, 322], [1090, 352], [1044, 388], [1022, HZ]];
  const shut = (p: Pt[]) => `${pathD(p)}L${p[0][0]} ${HZ}Z`;
  /**
   * Hachures, as an old map draws a mountain: strokes down the fall line from a ridge, of many
   * lengths in a set order (never a comb). `lean` is how far a stroke runs sideways for each unit down.
   */
  const RHYTHM = [1, 0.32, 0.6, 0.22, 0.82, 0.42, 0.7, 0.28];
  const hachures = (ridge: Pt[], gap: number, len: number, lean: number) => {
    const c = curveOf(ridge);
    let d = "";
    const count = Math.round(c.len / gap);
    for (let i = 1; i < count; i++) {
      const p = at(c, (i / count) * c.len);
      const l = Math.min(len * RHYTHM[i % 8], HZ - 4 - p.y);
      if (l < 4) continue;
      d += `M${n1(p.x + lean * 3)} ${n1(p.y + 3)}l${n1(lean * l)} ${n1(l)}`;
    }
    return d;
  };
  // The hatches are real lines inside a clip (`ruled`, above, says why they are never a pattern):
  // a faint one along the lit slope over the whole range, a closer one down the faces in shade.
  // `side` is 1 at the card's left (the sun to the right of the range) and -1 at its right.
  const mClips: string[] = [];
  const clipped = (id: string, shape: string, lines: string, w: number, op: number, stroke = ink) => {
    mClips.push(`<clipPath id="${id}"><path d="${shape}"/></clipPath>`);
    return `<g clip-path="url(#${id})"><path d="${lines}" fill="none" stroke="${stroke}" stroke-width="${w}" opacity="${op}"/></g>`;
  };
  const range = (ridge: Pt[], shade: Pt[][], cuts: Pt[][], gully: Pt[], fill: string, id: string, side: 1 | -1) =>
    `<path d="${shut(ridge)}" fill="url(#${fill})"/>${clipped(`${id}a`, shut(ridge), ruled([...ridge, [ridge[0][0], HZ]], side * 31, 5), 0.9, 0.14)}
    <path d="${shade.map(poly).join("")}" fill="${ink}" opacity="0.13"/>${clipped(`${id}s`, shade.map(poly).join(""), ruled(shade.flat(), 90 + side * 22, 3.6), 1.1, 0.46)}
    <path d="${hachures(ridge, 7.5, 44, side * 0.3)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.28" stroke-linecap="round"/>
    <path d="${pathD(gully)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.3"/>
    <path d="${cuts.map((s) => pathD(s)).join("")}" fill="none" stroke="${teal}" stroke-width="1" opacity="0.45"/>
    <path d="${pathD(ridge)}" fill="none" stroke="${teal}" stroke-width="1.3" opacity="0.85" stroke-linejoin="round"/>`;
  const hill = (p: Pt[], id: string, side: 1 | -1) =>
    `<path d="${shut(p)}" fill="${near}"/>${clipped(id, shut(p), ruled([...p, [p[0][0], HZ]], 90 + side * 22, 3.6), 1.1, 0.46)}
    <path d="${hachures(p, 6, 22, side * 0.3)}" fill="none" stroke="#170f2b" stroke-width="1" opacity="0.4" stroke-linecap="round"/>
    <path d="${pathD(p)}" fill="none" stroke="${teal}" stroke-width="1.2" opacity="0.6" stroke-linejoin="round"/>`;
  const mountains = `${range(ridgeL, shadeL, cutsL, gullyL, "swml", "swl", 1)}${range(ridgeR, shadeR, cutsR, gullyR, "swmr", "swr", -1)}${hill(hillL, "swhl", 1)}${hill(hillR, "swhr", -1)}`;

  // ---- the plane -------------------------------------------------------------------------------------
  // The lines that run back: x = VX + i * RUN * depth. Each is a wedge, thin far off and wider near.
  const RUN = 155 / 5 / (FEET_Y - HZ);
  const FAR = 11; // they start this far under the horizon: all of them meet at one point behind the word
  const DEEP = Y1 - HZ;
  const sat = (v: number) => Math.max(0, Math.min(1, v));
  /**
   * Every line that runs back, as wedges that start `from` under the horizon `wa` half-wide and are
   * `wa + grow` half-wide at the window's foot. In three groups: the lines near the middle, and two
   * groups toward the sides, which are drawn fainter (they lie nearly level, and crowd).
   */
  const fanOf = (from: number, wa: number, grow: number) => {
    const out = ["", "", ""];
    for (let i = -18; i <= 18; i++) {
      const m = i * RUN;
      const d1 = Math.min(DEEP, m ? WIN.w / 2 / Math.abs(m) : 1e9) + 4;
      if (d1 - from < 10) continue;
      const L = Math.hypot(m, 1);
      const [nx, ny] = [1 / L, -m / L];
      const wb = wa + grow * (d1 / DEEP);
      const [ax, ay, bx, by] = [VX + m * from, HZ + from, VX + m * d1, HZ + d1];
      out[Math.abs(i) < 12 ? 0 : Math.abs(i) < 15 ? 1 : 2] += `M${n1(ax - nx * wa)} ${n1(ay - ny * wa)}L${n1(bx - nx * wb)} ${n1(by - ny * wb)}L${n1(bx + nx * wb)} ${n1(by + ny * wb)}L${n1(ax + nx * wa)} ${n1(ay + ny * wa)}Z`;
    }
    return out;
  };
  // VERSION 2, THE NEON (the owner: "the grid on the ground can be a little more neon"). A line is
  // drawn as a neon tube is drawn in ink: a core in a light pink, nearly white-pink near you, and
  // under it two wider strokes in a hot pink at low strength (its halo: one shape in nested layers).
  // Distance still rules: far off a line is thin and pale and has no halo at all. The halo begins
  // under the feet line, so the shoes and the letters' ruled shadows stand on a plain floor.
  // NEON is the one number that steps the whole effect up or down (1 = as drawn; 0 = no halo).
  const NEON = 1;
  const HALO_FROM = 54; // no halo above this depth (the feet are 45 under the horizon)
  const core = fanOf(FAR, 0.45, 0.7);
  const haloIn = fanOf(HALO_FROM, 0.5, 2.1);
  const haloOut = fanOf(HALO_FROM, 0.5, 4.6);
  // The cross lines: at the depths GRID / n. They fade out at the feet line.
  const GRID = 600;
  let cross = "";
  for (let n = 2.7; n < 14; n++) {
    const d = GRID / n;
    const f = sat((d - 46) / 26);
    if (f < 0.12) continue;
    const nearness = d / DEEP;
    const w = 0.9 + 1.4 * nearness;
    const line = `<path d="M${X0} ${n1(HZ + d)}H${X1}" fill="none"`;
    const h = NEON * f * sat((d - 60) / 60);
    if (h > 0.05) cross += `${line} stroke="${neon}" stroke-width="${n1(w + 7.4 * nearness)}" opacity="${o2(0.15 * h)}"/>${line} stroke="${neon}" stroke-width="${n1(w + 3 * nearness)}" opacity="${o2(0.3 * h)}"/>`;
    cross += `${line} stroke="${mix(tubeFar, tube, nearness)}" stroke-width="${n1(w)}" opacity="${o2(f * (0.5 + 0.5 * Math.pow(nearness, 0.7)))}"/>`;
  }
  // The plane's own tone: ruled in ink, wider apart as it nears you.
  //
  // VERSION 2, THE LIGHT ON THE PLANE (the owner: "the light underneath the letters doesn't quite
  // match the perspective of the ground"). Version 1 put an oval pool under the word, and nothing
  // that lies on a floor in one-point perspective is a free oval. Now every edge of the light is
  // either LEVEL (parallel to the horizon) or a line that RUNS TO THE VANISHING POINT:
  // - the horizon's glow: across the plane's whole width, brightest at the horizon and fading
  //   toward you. A level gradient, and a pale line between each two of the plane's own ink lines
  //   (the rows open toward you as the ink lines do), fainter row by row.
  // - the sun's reflection: a lane of light that runs from you to the sun. Its two sides are the
  //   grid's own lines, LANE lines either side of the middle one, so at the feet line it is as wide
  //   as the sun, and it narrows to the vanishing point. Inside it the same pale rows are drawn
  //   stronger, and it is laid in three nested lanes (1, 3, and LANE lines wide), brightest in the
  //   middle. It fades as it comes toward you and ends above the ribbon's place.
  const LANE = 5;
  const LANE_END = 166;
  const tone = ["", "", ""];
  const glowRows = ["", "", "", ""];
  const laneRows = ["", "", ""];
  for (let y = HZ + 4.5; y < Y1; ) {
    const d = y - HZ;
    const step = 3.8 + 0.062 * d;
    tone[d < 60 ? 0 : d < 130 ? 1 : 2] += `M${X0} ${n1(y)}H${X1}`;
    const m = y + step / 2;
    const dm = m - HZ;
    if (dm < 150) glowRows[dm < 26 ? 0 : dm < 62 ? 1 : dm < 104 ? 2 : 3] += `M${X0} ${n1(m)}H${X1}`;
    if (dm > 9 && dm < LANE_END) {
      const e = Math.min(WIN.w / 2, LANE * RUN * dm);
      laneRows[dm < 62 ? 0 : dm < 112 ? 1 : 2] += `M${n1(VX - e)} ${n1(m)}H${n1(VX + e)}`;
    }
    y += step;
  }
  const lanes = [1, 3, LANE].map((i) => `<path d="M${VX} ${HZ}L${n1(VX - i * RUN * LANE_END)} ${HZ + LANE_END}H${n1(VX + i * RUN * LANE_END)}Z" fill="url(#swlane)"/>`).join("");
  const floor = `<rect x="${X0}" y="${HZ}" width="${WIN.w}" height="${DEEP}" fill="url(#swfloor)"/>
    ${tone.map((d, i) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${[0.9, 1.1, 1.3][i]}" opacity="${[0.12, 0.16, 0.2][i]}"/>`).join("")}
    <rect x="${X0}" y="${HZ}" width="${WIN.w}" height="150" fill="url(#swglow)"/>
    ${lanes}
    ${glowRows.map((d, i) => `<path d="${d}" fill="none" stroke="${glow}" stroke-width="${[1.1, 1.3, 1.2, 1.1][i]}" opacity="${[0.42, 0.32, 0.2, 0.1][i]}"/>`).join("")}
    ${laneRows.map((d, i) => `<path d="${d}" fill="none" stroke="${glow}" stroke-width="${[1.6, 1.5, 1.3][i]}" opacity="${[0.5, 0.34, 0.18][i]}"/>`).join("")}
    ${haloOut.map((d, i) => (d ? `<path d="${d}" fill="url(#swhalo)" fill-opacity="${o2(NEON * [0.5, 0.3, 0.15][i])}"/>` : "")).join("")}
    ${haloIn.map((d, i) => (d ? `<path d="${d}" fill="url(#swhalo)" fill-opacity="${o2(NEON * [1, 0.6, 0.3][i])}"/>` : "")).join("")}
    ${cross}
    ${core.map((d, i) => `<path d="${d}" fill="url(#swrun)" fill-opacity="${[1, 0.6, 0.3][i]}"/>`).join("")}
    <path d="M${X0} ${HZ}H${X1}" fill="none" stroke="${glow}" stroke-width="1.4" opacity="0.5"/>`;

  // ---- the palms ---------------------------------------------------------------------------------------
  // Each palm's feet, crown, size, and fronds are version 1's (where each frond leaves the crown,
  // how long it is, how it hangs): only the drawing changed, and one short frond a palm is gone
  // (version 1's tenth, 54 and 56 units long, which hung behind the trunk's head: as a faceted
  // shape it only made a knot there). The fronds are listed back to front: the upright ones first,
  // the hanging ones last.
  const LEFT = [[-78, 92, 0, 14], [-116, 96, 0, 18], [-42, 106, 8, 28], [-152, 104, 12, 30], [-10, 96, 26, 36], [168, 120, 30, 34], [34, 78, 34, 26], [146, 100, 46, 24], [104, 66, 16, 4]];
  const RIGHT = [[-74, 90, 0, 14], [-112, 98, 0, 18], [-36, 104, 10, 26], [-150, 106, 10, 30], [-8, 118, 30, 34], [170, 98, 26, 36], [32, 86, 36, 24], [148, 80, 36, 26], [78, 64, 16, 4]].map(([d, l, dr, li]) => [180 - d, l, dr, li]);
  const farFill = mix(leaf, far, 0.55);
  // The far palm stands at x 132, outside the word's width (x 180), as the two near palms do.
  // Its shadow lies on the plane, on the line from the sun through its foot.
  const palms = `<path d="M116 489L42 502.2M115 492L42 505M118 494.5L56 505.5" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.3"/>
    ${palm({ base: [122, 490], c1: [122, 440], c2: [126, 390], top: [132, 338], k: 0.42, joints: 9, fill: farFill, lit: mix(farFill, cream, 0.2), ink, lite: cream, op: 0.4, sun: 1, fronds: LEFT })}
    ${palm({ base: [60, 640], c1: [58, 500], c2: [84, 346], top: [104, 212], k: 1, joints: 16, fill: leaf, lit: leafLit, ink: "#170f2b", lite: cream, op: 0.5, sun: 1, fronds: LEFT })}
    ${palm({ base: [1134, 640], c1: [1140, 500], c2: [1112, 320], top: [1092, 178], k: 1, joints: 16, fill: leaf, lit: leafLit, ink: "#170f2b", lite: cream, op: 0.5, sun: -1, fronds: RIGHT })}`;

  return `<defs>${clip("sww")}
    ${mClips.join("")}
    <linearGradient id="swfloor" gradientUnits="userSpaceOnUse" x1="0" y1="${HZ}" x2="0" y2="${Y1}"><stop offset="0" stop-color="#bda0b7"/><stop offset="0.2" stop-color="#9f88aa"/><stop offset="0.6" stop-color="#806c97"/><stop offset="1" stop-color="#6a5888"/></linearGradient>
    <linearGradient id="swrun" gradientUnits="userSpaceOnUse" x1="0" y1="${HZ}" x2="0" y2="${Y1}"><stop offset="0.04" stop-color="${tubeFar}" stop-opacity="0"/><stop offset="0.12" stop-color="${tubeFar}" stop-opacity="0.4"/><stop offset="0.25" stop-color="${mix(tubeFar, tube, 0.35)}" stop-opacity="0.68"/><stop offset="0.55" stop-color="${mix(tubeFar, tube, 0.75)}" stop-opacity="0.9"/><stop offset="1" stop-color="${tube}" stop-opacity="1"/></linearGradient>
    <linearGradient id="swhalo" gradientUnits="userSpaceOnUse" x1="0" y1="${HZ}" x2="0" y2="${Y1}"><stop offset="${o2(HALO_FROM / DEEP)}" stop-color="${neon}" stop-opacity="0"/><stop offset="0.55" stop-color="${neon}" stop-opacity="0.3"/><stop offset="1" stop-color="${neon}" stop-opacity="0.4"/></linearGradient>
    <linearGradient id="swglow" gradientUnits="userSpaceOnUse" x1="0" y1="${HZ}" x2="0" y2="${HZ + 150}"><stop offset="0" stop-color="${glow}" stop-opacity="0.5"/><stop offset="0.3" stop-color="${glow}" stop-opacity="0.3"/><stop offset="0.62" stop-color="${glow}" stop-opacity="0.12"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></linearGradient>
    <linearGradient id="swlane" gradientUnits="userSpaceOnUse" x1="0" y1="${HZ}" x2="0" y2="${HZ + LANE_END}"><stop offset="0" stop-color="${glow}" stop-opacity="0.12"/><stop offset="0.3" stop-color="${glow}" stop-opacity="0.1"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></linearGradient>
    <linearGradient id="swml" gradientUnits="userSpaceOnUse" x1="${X0}" y1="270" x2="352" y2="${HZ}"><stop offset="0" stop-color="${far}"/><stop offset="1" stop-color="${farLit}"/></linearGradient>
    <linearGradient id="swmr" gradientUnits="userSpaceOnUse" x1="${X1}" y1="270" x2="850" y2="${HZ}"><stop offset="0" stop-color="${far}"/><stop offset="1" stop-color="${farLit}"/></linearGradient>
    ${lightPool("swhaze", VX, HZ, 640, 224, "#f7c9a0", 0.34)}${lightPool("swlow", VX, HZ, 600, 45, "#ffdcb4", 0.48)}
    <radialGradient id="swedge" cx="0.5" cy="0.56" r="0.78"><stop offset="0.62" stop-color="#1a1030" stop-opacity="0"/><stop offset="1" stop-color="#1a1030" stop-opacity="0.2"/></radialGradient></defs>
  <g clip-path="url(#sww)">
    ${sky}
    ${rules}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${HZ - Y0}" fill="url(#swhaze)"/>
    ${stars}
    ${sunRays}
    ${mountains}
    <rect x="${X0}" y="${HZ - 50}" width="${WIN.w}" height="50" fill="url(#swlow)"/>
    ${sun}
    ${floor}
    ${palms}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#swedge)"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.05"/>
  </g>`;
}
