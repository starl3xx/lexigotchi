/**
 * The Zen Garden. A rope bridge hangs between two tall posts over a garden of raked sand, in a warm
 * and pale evening. The word stands on the bridge's deck, which sags: the middle letter is lowest.
 *
 * The idea is the owner's own draft. How it is built on the game's card:
 *
 * - THE DECK IS THE GROUND, AND IT IS ONE CIRCLE. The shoes rest on `FEET_Y + hollow(SAG)`
 *   (../faceParts; ../scenes GROUND.zengarden stands the word on the same circle). The deck is seen
 *   from a little above, so it has depth: its far edge is 13 units above the shoes' line at the
 *   card's middle and its near edge 24 below. Both edges are that same circle made smaller and
 *   larger about ONE vanishing point, (600, -50), above the card's middle (the Marquee's ledge has
 *   its own in about the same place). Every plank's seam, each end beam, and the posts' inner
 *   faces run to that point, so a plank stands upright under the middle letter and leans more and
 *   more toward the posts.
 * - THE POSTS STAND IN THE SAND, and the deck MEETS them: a beam lies across each post at the
 *   deck's height, bound to the post by three turns of rope; the last plank lies against the beam,
 *   and the deck's two edge ropes are bound round the beam's two ends.
 * - THE HAND ROPES come from each post's lashing under its cap, pass behind the outer hand of the
 *   first and of the last letter, and are tied to the deck's far rope behind that letter's outer
 *   shoe. The first letter's outer hand is at about x 229, y 355 (measured on the card, on a ruled
 *   grid); the last letter's is taken as its mirror, about x 971, and was checked by eye on four
 *   words. The rope is drawn through (229, 362) and its mirror, so a hand rests on it. A rope from there
 *   to the deck is steep, which is why the posts are as tall as they are: `lashY` is worked out
 *   from the hand and the tie, and the cap sits on it. Three hangers a side, between the post and
 *   the word. No rope and no hanger is drawn between two letters.
 * - BEHIND THE WORD IT IS QUIET: sky, and mountains in three planes, each farther one lighter,
 *   cooler, and fainter in line (the far one has strokes only; the two nearer ones a ruled tone as
 *   well, the nearest the closer). Their ridges are soft. The far ridge stays over the heads and has
 *   no top between two letters; the middle one is low behind the word; the nearest plane is two
 *   foothills under the bridge's two ends, so no ridge runs along the deck. Pale rules of mist lie
 *   along the mountains' feet.
 * - OVER THE HEADS: the sun at the upper right (a ring, ruled inside, and a fine ring round it),
 *   the maple bough at the upper left (limbs, twigs, and leaves of seven points in the draft's red,
 *   cut off by the card's edge), and the pagoda small and pale on the middle plane's shoulder at
 *   the right, with a few small pines on that plane's ridges.
 * - THE GARDEN lies below and behind the bridge: its far edge is a verge of low moss behind the
 *   deck, its rake lines lie across the view and come closer together with distance, and they go
 *   round the two mossy rocks and the posts' feet in rings. The rocks are cut in planes, and keep
 *   clear of the ribbon (only the rings' outer turns pass under its ends).
 *
 * The light comes from the sun's side, the right: a form's left side is ruled. Nothing is mirrored
 * but the bridge's own geometry, so no shade flips.
 *
 * NO <pattern> ANYWHERE: every tone is real lines (`ruleIn`), cut to its shape. The server's
 * renderer draws a fine pattern as dots at 1200 wide and drops it at 960, the link picture's width.
 *
 * Version 2 (the owner's notes on version 1, 2026-11-29: "Zen Garden is almost perfect as it is,
 * with a couple of updates"). Three things changed, and nothing else moved:
 * - "The falling leaves: some of them can be larger. The sizes can be different to give a sense of
 *   some being closer to the foreground and some being farther away. The leaves on the sand on the
 *   bottom can also be larger." So a loose leaf's width says how near it is: the note at `loose`
 *   has the sizes, and why they are not the rake lines' measure.
 * - "The sky above the mountains can use a little more contrast I think. I love how subtle and pale
 *   it is but I think there can be a little bit more gradation there." So the sky runs from a
 *   warmer top through its pale middle to a rosier band over the mountains, and its ruling is a
 *   little heavier at the top, with rose rules in the low band. A small step: it is still pale.
 * - "Just to the right of the bridge, on the right side in the background, there's a little
 *   building or statue or something. I don't think that needs to be there." That was a stone
 *   lantern beyond the right post, which this drawing had added to his draft. It is gone, and that
 *   corner is raked sand. (The pagoda is his own, and stays.)
 */
import { n1, rng } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { SAG, X0, X1, Y0, Y1, clip, mix } from "../faceParts";
import { bandD, cubic, curveOf, offset, pathD, ticksD, type Curve, type Pt } from "../kit";

const W = 1200;
const CX = W / 2;
const RAD = Math.PI / 180;
/** Two decimals, for an opacity or a scale (n1 alone would flatten 0.36 to 0.4). */
const o2 = (v: number) => Number(v.toFixed(2));
const use = (id: string, tf: string) => `<use href="#${id}" xlink:href="#${id}" transform="${tf}"/>`;
/** A round shape as a piece of a path. */
const oval = (x: number, y: number, rx: number, ry: number) => `M${n1(x - rx)} ${n1(y)}a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(rx * 2)} 0a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(-rx * 2)} 0Z`;
/** A smooth line through points (each piece a cubic). */
function smooth(p: readonly Pt[], move = "M"): string {
  let d = `${move}${n1(p[0][0])} ${n1(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    d += `C${n1(b[0] + (c[0] - a[0]) / 6)} ${n1(b[1] + (c[1] - a[1]) / 6)} ${n1(c[0] - (e[0] - b[0]) / 6)} ${n1(c[1] - (e[1] - b[1]) / 6)} ${n1(c[0])} ${n1(c[1])}`;
  }
  return d;
}
/** A smooth closed shape through points. */
function blob(p: readonly Pt[]): string {
  const n = p.length;
  let d = `M${n1(p[0][0])} ${n1(p[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [a, b, c, e] = [p[(i - 1 + n) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]];
    d += `C${n1(b[0] + (c[0] - a[0]) / 6)} ${n1(b[1] + (c[1] - a[1]) / 6)} ${n1(c[0] - (e[0] - b[0]) / 6)} ${n1(c[1] - (e[1] - b[1]) / 6)} ${n1(c[0])} ${n1(c[1])}`;
  }
  return d + "Z";
}
const poly = (p: readonly Pt[]) => `${pathD(p)}Z`;
/** The same smooth line as points, to measure along it (`steps` to a piece). */
function sampled(p: readonly Pt[], steps = 5): Pt[] {
  const out: Pt[] = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    const [c1x, c1y, c2x, c2y] = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6];
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      const u = 1 - t;
      out.push([u * u * u * b[0] + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * c[0], u * u * u * b[1] + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * c[1]]);
    }
  }
  return out;
}
/** The height of a sampled line at x (the line runs left to right). */
function yOn(p: readonly Pt[], x: number): number {
  let k = 1;
  while (k < p.length - 1 && p[k][0] < x) k++;
  const [ax, ay] = p[k - 1];
  const [bx, by] = p[k];
  return ay + ((by - ay) * (x - ax)) / (bx - ax || 1);
}
/**
 * An engraver's tone as REAL lines: parallel lines `gap` apart, leaning `deg` from level, cut to a
 * convex shape. Never a <pattern>: the server's renderer draws a fine pattern as dots at 1200 wide
 * and drops it at 960 (the link picture), so a shaded thing went flat there. For a shape that is not
 * convex, rule its box and clip the lines to the shape.
 */
function ruleIn(shape: readonly Pt[], deg: number, gap: number): string {
  const [dx, dy] = [Math.cos(deg * RAD), Math.sin(deg * RAD)];
  let area = 0;
  shape.forEach(([x, y], i) => {
    const [u, v] = shape[(i + 1) % shape.length];
    area += x * v - u * y;
  });
  const turn = area > 0 ? 1 : -1;
  const across = shape.map(([x, y]) => -dy * x + dx * y);
  let d = "";
  for (let k = Math.ceil(Math.min(...across) / gap) * gap; k < Math.max(...across); k += gap) {
    const [px, py] = [-dy * k, dx * k];
    let [t0, t1] = [-1e9, 1e9];
    shape.forEach(([ax, ay], i) => {
      const [bx, by] = shape[(i + 1) % shape.length];
      const [nx, ny] = [-(by - ay) * turn, (bx - ax) * turn]; // the edge's inward side
      const den = nx * dx + ny * dy;
      const num = nx * (px - ax) + ny * (py - ay);
      if (Math.abs(den) < 1e-9) {
        if (num < 0) [t0, t1] = [1, 0];
      } else if (den > 0) t0 = Math.max(t0, -num / den);
      else t1 = Math.min(t1, -num / den);
    });
    if (t1 - t0 > 0.6) d += `M${n1(px + dx * t0)} ${n1(py + dy * t0)}L${n1(px + dx * t1)} ${n1(py + dy * t1)}`;
  }
  return d;
}
const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** A grain of sand: a dot, as a piece of a round-capped path. */
const speck = (x: number, y: number) => `M${n1(x)} ${n1(y)}h0.1`;

// ---------------------------------------------------------------------------------------------
// The deck's geometry. The shoes' line is the hollow's circle; a point of the deck is that line's
// point at x, taken toward the vanishing point (k < 1, farther) or away from it (k > 1, nearer).
// ---------------------------------------------------------------------------------------------
const VY = -50;
const CYC = FEET_Y - SAG;
const shoeY = (x: number) => CYC + Math.sqrt(SAG * SAG - (x - CX) * (x - CX));
const FAR = (FEET_Y - 13 - VY) / (FEET_Y - VY);
const NEAR = (FEET_Y + 24 - VY) / (FEET_Y - VY);
const deck = (x: number, k: number): Pt => [CX + k * (x - CX), VY + k * (shoeY(x) - VY)];
const edge = (k: number, x0: number, x1: number, steps = 26): Pt[] => Array.from({ length: steps + 1 }, (_, i) => deck(x0 + ((x1 - x0) * i) / steps, k));
/** The height of the deck's line `k` at a place across the card. */
const lineY = (k: number, x: number) => deck(CX + (x - CX) / k, k)[1];
/** The deck's two edge ropes lie a little inside its edges. */
const ROPE_FAR = FAR + 0.007;
const ROPE_NEAR = NEAR - 0.011;
/** The end beams: between these two places on the shoes' line (and the same, mirrored). */
const [SILL0, SILL1] = [134, 146];
/** The planks run between the beams. */
const [PLANK0, PLANK1] = [SILL1 + 2, W - SILL1 - 2];

/** A rope along a curve: an ink body, its fibre, and the twist as slanted strokes. */
function cord(c: Curve, w: number, fill: string, ink: string, twist = 1.5): string {
  const body = pathD(c.p);
  return `<path d="${body}" fill="none" stroke="${ink}" stroke-width="${n1(w + 2.4)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${body}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${ticksD(c, w * twist, -w / 2, w, w * 0.7, w * 0.4)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.6"/>`;
}

export function zengarden(): string {
  const ink = "#3a2a25";
  // The sky, top to mountains (version 2: "a little bit more gradation"): a warmer, deeper top, the
  // pale middle the sun stands in (version 1's own tone at that height), and a rosier band low down.
  // Version 1 ran from #f6ead2 to #f2d7c8, and the ridge hid the last quarter of that.
  const skyTop = "#f2e0c2";
  const skyMid = "#f4e3ce";
  const skyLow = "#f0cfbe";
  const blush = "#cf9a86";
  const sunFill = "#fcf3df";
  // the mountains: each farther plane lighter and cooler
  const mFar = "#d6d1de";
  const mMid = "#c3bccd";
  const mNear = "#b0a8bb";
  const mist = "#f4e6d8";
  // wood
  const plank = "#e7d8b6";
  const plankLite = mix(plank, "#ffffff", 0.3);
  const plankDeep = mix(plank, ink, 0.1);
  const plankEnd = mix(plank, ink, 0.34);
  const under = mix(ink, plank, 0.22);
  const post = "#a67d5e";
  const postLite = "#c6a07e";
  const postDeep = "#86634c";
  const hemp = "#dfc890";
  // the garden
  const sand = "#f1e8d2";
  const stone = "#a59e92";
  const stoneLite = "#c8c2b5";
  const stoneDeep = "#7f786d";
  const moss = "#97a367";
  const mossDeep = "#76834c";
  // the maple
  const red = "#c2543f";
  const redDeep = "#a44432";
  const redLite = "#d6714f";
  const bark = "#73523f";
  const barkLite = mix(bark, "#ffffff", 0.32);
  const r = rng(29);

  // -------------------------------------------------------------------------------------------
  // The sky: ruled, closer at the top and wider toward the mountains. The sun: a large pale disc
  // with a ring, ruled inside.
  // -------------------------------------------------------------------------------------------
  // The ruling carries some of the gradation: the same lines as version 1, heavier where the tone is
  // deeper (the top), lightest round the sun's height. In the rosy band a rose rule lies between
  // each two ink rules, fainter as it goes up.
  const skyLines = ["", "", "", ""];
  const blushLines = ["", ""];
  for (let y = Y0 + 5, gap = 5, last = 0; y < 300; gap += 0.42, last = y, y += gap) {
    skyLines[y < 100 ? 0 : y < 160 ? 1 : y < 215 ? 2 : 3] += `M${X0} ${n1(y)}H${X1}`;
    const between = (last + y) / 2;
    if (between > 186 && between < 290) blushLines[between < 228 ? 0 : 1] += `M${X0} ${n1(between)}H${X1}`;
  }
  const [SX, SY, SR] = [838, 150, 58];
  let sunRule = "";
  for (let dy = -SR + 6; dy < SR - 3; dy += 4.4) {
    const half = Math.sqrt((SR - 4) ** 2 - dy * dy);
    sunRule += `M${n1(SX - half)} ${n1(SY + dy)}H${n1(SX + half)}`;
  }
  const sun = `<circle cx="${SX}" cy="${SY}" r="${SR * 2}" fill="url(#zgsg)"/><circle cx="${SX}" cy="${SY}" r="${SR}" fill="${sunFill}" stroke="${ink}" stroke-width="2.2"/>
    <path d="${sunRule}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.16"/><circle cx="${SX}" cy="${SY}" r="${SR - 4.6}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.4"/><circle cx="${SX}" cy="${SY}" r="${SR + 7}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.22"/>`;

  // -------------------------------------------------------------------------------------------
  // The mountains, three planes. A plane is its ridge, lines that follow the ridge and flatten as
  // they come down, and mist at its foot. The nearest plane is two foothills, one at each side.
  // -------------------------------------------------------------------------------------------
  const BASE = 506;
  // The far plane: one broad mountain at the left (its top between the post and the word), then a
  // long ridge that stays above the letters' heads and sinks behind the last letter.
  const farR: Pt[] = [[X0 - 6, 284], [92, 274], [150, 250], [198, 223], [238, 236], [292, 247], [380, 254], [480, 257], [580, 253], [660, 245], [716, 239], [772, 245], [860, 254], [930, 261], [985, 275], [1040, 291], [X1 + 6, 300]];
  // The middle plane: a mountain at each side, low behind the word; the pagoda's shoulder at the right.
  const midR: Pt[] = [[X0 - 6, 302], [66, 287], [118, 292], [180, 314], [250, 336], [340, 350], [470, 357], [600, 359], [720, 353], [820, 337], [900, 309], [962, 289], [1008, 269], [1052, 275], [1096, 262], [1132, 258], [X1 + 6, 270]];
  // The nearest plane: a foothill coming in from each side, low, under the bridge's two ends.
  const hillL: Pt[] = [[X0 - 6, 428], [80, 438], [150, 455], [215, 478], [262, 500], [286, BASE + 6]];
  const hillR: Pt[] = [[900, BASE + 6], [928, 498], [980, 472], [1048, 448], [1112, 434], [X1 + 6, 426]];
  const plane = (p: Pt[]) => `${smooth(p)}V${BASE + 8}H${n1(p[0][0])}Z`;
  /**
   * A slope's shading: short strokes down the fall of the ground, under the ridge. A slope that
   * faces away from the sun (it rises to the right) is ruled closely; one that faces it gets a
   * stroke now and then. Nothing between `q0` and `q1` (behind the word).
   */
  const rf = rng(83);
  const slopes = (p: Pt[], gap: number, len: number, q0 = 0, q1 = 0) => {
    const c = sampled(p);
    let d = "";
    for (let x = Math.max(X0, p[0][0]) + 2; x < Math.min(X1, p[p.length - 1][0]); x += gap) {
      const tilt = (yOn(c, x + 4) - yOn(c, x - 4)) / 8;
      const roll = rf();
      if ((x > q0 && x < q1) || Math.abs(tilt) < 0.03 || (tilt > 0 && roll > 0.3)) continue;
      const L = len * (tilt < 0 ? 0.55 + 0.45 * roll : 0.3 + 0.5 * roll) * Math.min(1, Math.abs(tilt) * 5 + 0.35);
      d += `M${n1(x)} ${n1(yOn(c, x) + 2.6)}l${n1((tilt < 0 ? -0.5 : 0.46) * L)} ${n1(L)}`;
    }
    return d;
  };
  /** A spur: a fold that runs down from a top, bending as it goes. */
  const spur = (x: number, y: number, dx: number, dy: number) => `M${x} ${y}q${n1(dx * 0.22)} ${n1(dy * 0.62)} ${dx} ${dy}`;
  // mist along the mountains' feet: pale rules, broken, each row its own lengths
  const rm = rng(59);
  let mistRule = "";
  for (const y of [452, 464, 475, 485, 494]) {
    for (let x = X0 - rm() * 80; x < X1; ) {
      const w = 60 + rm() * 190;
      mistRule += `M${n1(Math.max(X0, x))} ${y}H${n1(Math.min(X1, x + w))}`;
      x += w + 24 + rm() * 90;
    }
  }
  const mountains = `<path d="${plane(farR)}" fill="${mFar}" stroke="${ink}" stroke-width="1.3" stroke-opacity="0.36"/>
    <path d="${slopes(farR, 6.5, 15)}${spur(198, 226, -30, 44)}${spur(716, 242, -26, 30)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.16" stroke-linecap="round"/><path d="${plane(farR)}" fill="url(#zgm1)"/>
    <path d="${plane(midR)}" fill="${mMid}" stroke="${ink}" stroke-width="1.5" stroke-opacity="0.5"/>
    <path d="${slopes(midR, 5.6, 20, 236, 950)}${spur(66, 290, -22, 50)}${spur(118, 295, 30, 62)}${spur(1132, 261, -30, 58)}${spur(1096, 265, 12, 40)}${spur(1008, 272, -34, 46)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.22" stroke-linecap="round"/><clipPath id="zgp2"><path d="${plane(midR)}"/></clipPath><g clip-path="url(#zgp2)"><path d="${ruleIn(box(X0 - 6, 256, X1 + 6, BASE + 8), 78, 7)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.11"/></g><path d="${plane(midR)}" fill="url(#zgm2)"/>
    <path d="${plane(hillL)}${plane(hillR)}" fill="${mNear}" stroke="${ink}" stroke-width="1.8" stroke-opacity="0.58"/>
    <path d="${slopes(hillL, 5, 17)}${slopes(hillR, 5, 17)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.3" stroke-linecap="round"/><clipPath id="zgp3"><path d="${plane(hillL)}${plane(hillR)}"/></clipPath><g clip-path="url(#zgp3)"><path d="${ruleIn(box(X0 - 6, 424, 292, BASE + 8), 78, 6)}${ruleIn(box(894, 422, X1 + 6, BASE + 8), 78, 6)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.18"/></g><path d="${plane(hillL)}${plane(hillR)}" fill="url(#zgm3)"/>
    <path d="${mistRule}" fill="none" stroke="${mist}" stroke-width="1.5" opacity="0.6" stroke-linecap="round"/>`;

  // The pagoda: three roofs and a spire, small and pale, on the middle plane's ridge at the right.
  const pagoda = (x: number, y: number, k: number) => {
    const roof = (w: number, yy: number) => `M${-w} ${yy - 2.6}Q${n1(-w * 0.62)} ${yy - 0.6} ${n1(-w * 0.44)} ${yy - 7}H${n1(w * 0.44)}Q${n1(w * 0.62)} ${yy - 0.6} ${w} ${yy - 2.6}Q${n1(w * 0.5)} ${yy + 2} 0 ${yy + 1.6}Q${n1(-w * 0.5)} ${yy + 2} ${-w} ${yy - 2.6}Z`;
    const body = "#ddd3d2";
    const tile = "#9a8b9f";
    return `<g transform="translate(${x} ${y}) scale(${k})" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-15 0h30v-3.4h-30ZM-10 -3.4h20v-10h-20ZM-7.6 -20h15.2v-9h-15.2ZM-5.6 -36h11.2v-7.6h-11.2Z" fill="${body}" stroke="${ink}" stroke-width="1.2" stroke-opacity="0.7"/>
      <path d="M-5 -3.4v-10M0 -3.4v-10M5 -3.4v-10M-3.6 -20v-9M0 -20v-9M3.6 -20v-9M-2.4 -36v-7.6M2.4 -36v-7.6" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.4"/>
      <path d="${roof(22, -13.4)}${roof(18, -29)}${roof(14.4, -43.6)}" fill="${tile}" stroke="${ink}" stroke-width="1.3" stroke-opacity="0.75"/>
      <path d="M0 -50.6V-66" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.75"/><path d="${oval(0, -54, 2.6, 1.1)}${oval(0, -57.4, 2.2, 1)}${oval(0, -60.6, 1.8, 0.9)}" fill="${tile}" stroke="${ink}" stroke-width="0.8" stroke-opacity="0.75"/>
    </g>`;
  };
  // small pines beside it, on the same ridge
  const pine = (x: number, y: number, k: number) => `<path d="M${x} ${y}v${n1(-5 * k)}M${n1(x - 5 * k)} ${n1(y - 4 * k)}L${x} ${n1(y - 13 * k)}L${n1(x + 5 * k)} ${n1(y - 4 * k)}ZM${n1(x - 3.8 * k)} ${n1(y - 10 * k)}L${x} ${n1(y - 18 * k)}L${n1(x + 3.8 * k)} ${n1(y - 10 * k)}Z" fill="${mix(mMid, ink, 0.22)}" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.55" stroke-linejoin="round"/>`;
  const midC = sampled(midR);
  const pines = (list: number[][]) => list.map(([x, k]) => pine(x, n1(yOn(midC, x) + 1), k)).join("");
  const shrine = `${pines([[54, 0.66], [66, 0.9], [78, 0.6], [148, 0.7], [160, 0.5], [966, 0.9], [980, 0.66], [1034, 0.6], [1112, 0.66], [1126, 0.9], [1140, 0.6]])}${pagoda(1008, 272, 1)}`; // 272: the slab's left corner meets the falling ridge

  // -------------------------------------------------------------------------------------------
  // The garden: raked sand. Its far edge is a mossy verge behind the bridge. The rake's lines lie
  // across the view and come closer together with distance; round each rock and each post's foot
  // they go in rings, and the straight lines stop at a ring.
  // -------------------------------------------------------------------------------------------
  const FOOT = 560; // where the posts stand on the sand, and so how far away the bridge is
  const sandY = (z: number) => VY + (FOOT - VY) / z;
  /** How flat a circle on the sand looks: the eye is not far above it. */
  const FLAT = 0.31;
  interface Ring {
    x: number;
    y: number;
    rx: number;
    n: number;
    gap: number;
  }
  const RINGS: Ring[] = [
    { x: 218, y: 598, rx: 72, n: 4, gap: 15 },
    { x: 984, y: 601, rx: 76, n: 4, gap: 15 },
    { x: 116, y: 558.5, rx: 27, n: 2, gap: 10 },
    { x: 1084, y: 558.5, rx: 27, n: 2, gap: 10 },
  ];
  const ringAt = (g: Ring, i: number) => ({ x: g.x, y: g.y + i * 1.4, rx: g.rx + i * g.gap, ry: (g.rx + i * g.gap) * FLAT });
  const outer = (g: Ring) => {
    const o = ringAt(g, g.n - 1);
    return { x: o.x, y: o.y, rx: o.rx + 7, ry: o.ry + 3.4 };
  };
  const inRing = (x: number, y: number) => RINGS.some((g) => ((x - g.x) / outer(g).rx) ** 2 + ((y - outer(g).y) / outer(g).ry) ** 2 < 1);
  const rake = ["", "", ""];
  for (let j = 0; j < 16; j++) {
    const y = sandY(1.083 - j * 0.0127);
    // the stretches of this line that lie outside every ring
    let cuts: [number, number][] = [];
    for (const g of RINGS) {
      const o = outer(g);
      const t = (y - o.y) / o.ry;
      if (Math.abs(t) < 1) {
        const half = o.rx * Math.sqrt(1 - t * t);
        cuts.push([g.x - half, g.x + half]);
      }
    }
    cuts = cuts.sort((a, b) => a[0] - b[0]);
    let x = X0;
    let d = "";
    for (const [a, b] of cuts) {
      if (a > x + 4) d += `M${n1(x)} ${n1(y)}H${n1(a)}`;
      x = Math.max(x, b);
    }
    if (x < X1 - 4) d += `M${n1(x)} ${n1(y)}H${X1}`;
    rake[j < 5 ? 0 : j < 10 ? 1 : 2] += d;
  }
  let rings = "";
  for (const g of RINGS)
    for (let i = 0; i < g.n; i++) {
      const o = ringAt(g, i);
      rings += oval(o.x, o.y, o.rx, o.ry);
    }
  // gravel: a few grains, in the open sand only
  const rs = rng(71);
  let gravel = "";
  for (let i = 0; i < 230; i++) {
    const [x, y] = [X0 + rs() * WIN.w, BASE + 10 + rs() * (Y1 - BASE - 12)];
    if (inRing(x, y) || (x > 300 && x < 900 && y > 572)) continue;
    gravel += speck(x, y);
  }
  // the verge: low mounds of moss along the sand's far edge
  const rv = rng(37);
  let verge = `M${X0} ${BASE + 4}`;
  let tufts = "";
  for (let x = X0; x < X1; ) {
    const w = 12 + rv() * 46;
    const h = 1.6 + rv() * rv() * 9;
    verge += `q${n1(w * 0.3)} ${n1(-h * 1.5)} ${n1(w * 0.55)} ${n1(-h)}q${n1(w * 0.3)} ${n1(h * 0.1)} ${n1(w * 0.45)} ${n1(h)}`;
    if (h > 4) tufts += `M${n1(x + w * 0.4)} ${n1(BASE + 2.6)}v${n1(-h * 0.5)}M${n1(x + w * 0.62)} ${n1(BASE + 2.6)}v${n1(-h * 0.42)}`;
    x += w;
  }
  verge += `V${BASE + 6.5}H${X0}Z`;

  // The rocks: a boulder each side, cut in planes, hatched on the side away from the sun, with a
  // cap of moss. Each is drawn about its own place and moved to `at`.
  interface Rock {
    id: string;
    at: Pt;
    out: Pt[];
    moss: Pt[];
    shade: Pt[];
    low: Pt[];
    /** the plane that faces up, and the one that faces the sun: both lit */
    top: Pt[];
    side: Pt[];
    cracks: Pt[][];
  }
  const rock = (k: Rock) => {
    const mv = (p: Pt[]) => p.map(([x, y]) => [x + k.at[0], y + k.at[1]] as Pt);
    const d = blob(mv(k.out));
    const cap = blob(mv(k.moss));
    const lines = (list: Pt[][]) => list.map((c) => pathD(mv(c))).join("");
    // short strokes along the moss's lower edge: it hangs over the stone
    let fringe = "";
    const m = mv(k.moss);
    for (let i = Math.floor(m.length / 2); i < m.length; i++) fringe += `M${n1(m[i][0])} ${n1(m[i][1] - 1)}v3.6M${n1(m[i][0] + 3.4)} ${n1(m[i][1] - 2)}v3`;
    const xs = m.map((q) => q[0]);
    const ys = m.map((q) => q[1]);
    return `<clipPath id="${k.id}"><path d="${d}"/></clipPath><clipPath id="${k.id}m"><path d="${cap}"/></clipPath><path d="${d}" fill="${stone}"/>
      <g clip-path="url(#${k.id})"><path d="${poly(mv(k.shade))}" fill="${stoneDeep}" opacity="0.5"/><path d="${ruleIn(mv(k.shade), 62, 3.4)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.4"/>
        <path d="${poly(mv(k.top))}" fill="${stoneLite}"/><path d="${poly(mv(k.side))}" fill="${mix(stone, stoneLite, 0.5)}"/>
        <path d="${ruleIn(mv(k.low), -24, 3.8)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.3"/>
        <path d="${lines(k.cracks)}" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.62" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${cap}" fill="${moss}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/><g clip-path="url(#${k.id}m)"><path d="${ruleIn(box(Math.min(...xs) - 3, Math.min(...ys) - 3, Math.max(...xs) + 3, Math.max(...ys) + 3), -34, 3)}" fill="none" stroke="${mossDeep}" stroke-width="1.2" opacity="0.7"/></g><path d="${fringe}" fill="none" stroke="${mossDeep}" stroke-width="1.1" stroke-linecap="round"/></g>
      <path d="${d}" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>`;
  };
  const rockL = rock({
    id: "zgr1",
    at: [8, 10],
    out: [[154, 590], [151, 572], [160, 554], [178, 543], [200, 538], [224, 541], [246, 552], [262, 568], [266, 585], [254, 593], [205, 595]],
    moss: [[150, 566], [162, 548], [182, 536], [204, 531], [228, 535], [250, 548], [260, 558], [246, 556], [236, 562], [224, 553], [210, 560], [196, 552], [182, 561], [170, 556], [160, 566]],
    shade: [[140, 600], [140, 540], [176, 540], [186, 566], [178, 600]],
    low: [[188, 600], [196, 584], [226, 578], [240, 592], [244, 600]],
    top: [[186, 566], [196, 584], [226, 578], [232, 562], [232, 546], [186, 546]],
    side: [[232, 562], [226, 578], [240, 592], [276, 598], [276, 546], [232, 546]],
    cracks: [[[186, 566], [196, 584], [190, 596]], [[196, 584], [226, 578], [240, 592]], [[226, 578], [232, 562]]],
  });
  const rockR = rock({
    id: "zgr2",
    at: [-10, 8],
    out: [[936, 596], [932, 579], [940, 561], [958, 548], [982, 541], [1006, 540], [1030, 548], [1048, 562], [1056, 580], [1050, 595], [998, 599]],
    moss: [[934, 566], [948, 550], [972, 538], [1000, 533], [1026, 539], [1046, 554], [1036, 556], [1024, 549], [1012, 558], [998, 550], [984, 559], [970, 552], [958, 562], [946, 558]],
    shade: [[924, 604], [924, 540], [962, 546], [972, 572], [964, 604]],
    low: [[976, 604], [984, 588], [1016, 582], [1034, 596], [1038, 604]],
    top: [[972, 572], [984, 588], [1016, 582], [1022, 566], [1022, 546], [972, 546]],
    side: [[1022, 566], [1016, 582], [1034, 596], [1068, 602], [1068, 546], [1022, 546]],
    cracks: [[[972, 572], [984, 588], [978, 600]], [[984, 588], [1016, 582], [1034, 596]], [[1016, 582], [1022, 566]]],
  });
  // a small stone at the left rock's foot
  const pebble = `<path d="${blob([[150, 620], [152, 611], [162, 606], [174, 608], [180, 616], [176, 622], [160, 623]])}" fill="${stone}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><path d="M154 618q2 -8 10 -10" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.5"/>`;
  // each stone's shade on the sand: a few ruled lines at its foot, on the side away from the sun
  const footShade = `M144 603H170M138 607.4H184M146 611.6H164M908 606H944M902 610.6H960M910 615H940M140 622.6H158M90 562H104M86 565.6H108M1058 562H1070M1054 565.6H1072`;


  // -------------------------------------------------------------------------------------------
  // The posts. Each is a square timber seen a little from its inner side: a front face, the inner
  // face running back to the vanishing point, a cap with a pitched top, and a rope lashing under
  // the cap. `s` is -1 for the left post and 1 for the right; `u` is a distance from the card's
  // middle.
  // -------------------------------------------------------------------------------------------
  const HAND: Pt = [229, 362]; // the rope passes here, under the first letter's outer hand
  const TIE = 270; // and is tied to the deck's far rope here, behind that letter's outer shoe
  const tie: Pt = [TIE, lineY(ROPE_FAR, TIE)];
  const slope = (tie[1] - HAND[1]) / (tie[0] - HAND[0]);
  const [U0, U1, U2] = [466, 472, 500]; // the inner face's far edge, the front face's two edges
  const lashY = HAND[1] - slope * (HAND[0] - (CX - U0)); // where the hand rope leaves the post
  const capY = lashY - 11; // the cap's foot
  const back = (u: number, y: number, q: number): Pt => [u * q, VY + (y - VY) * q];
  const Q = U0 / U1;
  const Q2 = 0.981;
  /** Turns of rope round a post, from `y0` down: each goes across the front face and back along the inner one. */
  const turnsAt = (s: 1 | -1, y0: number, n: number) => {
    const pt = (p: Pt): Pt => [CX + s * p[0], p[1]];
    let d = "";
    for (let i = 0; i < n; i++) {
      const y = y0 + i * 4.2;
      d += poly([pt([U2 + 1.6, y]), pt([U1, y]), pt(back(U1 + 1.4, y, Q * 0.998)), pt(back(U1 + 1.4, y + 4.2, Q * 0.998)), pt([U1, y + 4.2]), pt([U2 + 1.6, y + 4.2])]);
    }
    return d;
  };
  const postAt = (s: 1 | -1) => {
    const X = (u: number) => CX + s * u;
    const pt = (p: Pt): Pt => [X(p[0]), p[1]];
    const side = s < 0 ? postLite : postDeep;
    const front = poly([pt([U1, capY]), pt([U2, capY]), pt([U2, FOOT]), pt([U1, FOOT])]);
    const innerPts = [pt([U1, capY]), pt(back(U1, capY, Q)), pt(back(U1, FOOT, Q)), pt([U1, FOOT])];
    const inner = poly(innerPts);
    // the cap: a slab, and a pitched top over it
    const [c0, c1, ct] = [U1 - 4, U2 + 4, capY - 11];
    const slabF = poly([pt([c0, ct]), pt([c1, ct]), pt([c1, capY]), pt([c0, capY])]);
    const slabS = poly([pt([c0, ct]), pt(back(c0, ct, Q2)), pt(back(c0, capY, Q2)), pt([c0, capY])]);
    const top: Pt[] = [[c1, ct], [c0, ct], back(c0, ct, Q2), back(c1, ct, Q2)];
    const apex: Pt = [(top[0][0] + top[1][0] + top[2][0] + top[3][0]) / 4, (top[0][1] + top[2][1]) / 2 - 14];
    const roofF = poly([pt(top[0]), pt(top[1]), pt(apex)]);
    const roofS = poly([pt(top[1]), pt(top[2]), pt(apex)]);
    // grain down the front face, and checks
    let grain = "";
    for (const [u, y0, y1] of [[478, capY + 8, 380], [483, capY + 30, 548], [489, capY + 4, 470], [494, capY + 60, 552], [477, 430, 556], [486, 300, 330], [491, 492, 540]]) grain += `M${n1(X(u))} ${n1(y0)}Q${n1(X(u + 1.6))} ${n1((y0 + y1) / 2)} ${n1(X(u))} ${n1(y1)}`;
    // the lashing: four turns of rope round the post, under the cap
    const turns = turnsAt(s, lashY - 7, 4);
    // shade: the front face's left part (the side away from the sun), for both posts
    const shadeX = s < 0 ? X(U2) : X(U1);
    const shade = ruleIn(box(shadeX, capY, shadeX + (s < 0 ? 11 : 9), FOOT), 58, 3.6) + (s > 0 ? ruleIn(innerPts, 58, 3.6) : "");
    return `<path d="${front}" fill="${post}"/><path d="${inner}" fill="${side}"/><path d="${shade}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.36"/>
      <path d="${grain}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.4" stroke-linecap="round"/>
      <path d="${front}${inner}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="${slabF}" fill="${post}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/><path d="${slabS}" fill="${side}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="${roofF}" fill="${postLite}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/><path d="${roofS}" fill="${s < 0 ? mix(postLite, "#ffffff", 0.25) : postDeep}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="${turns}" fill="${hemp}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`;
  };

  // -------------------------------------------------------------------------------------------
  // The bridge. Back to front: the hangers and the hand ropes (they are tied to the deck's FAR
  // rope), the deck's dark underside, the planks, their near ends, the two edge ropes, and the
  // beam at each post.
  // -------------------------------------------------------------------------------------------
  const mirror = (p: Pt): Pt => [W - p[0], p[1]];
  const lash: Pt = [CX - U0 + 1, lashY];
  const handRope = (s: 1 | -1) => {
    const m = (p: Pt) => (s < 0 ? p : mirror(p));
    const line = curveOf(Array.from({ length: 9 }, (_, i) => m([lash[0] + ((tie[0] - lash[0]) * i) / 8, lash[1] + ((tie[1] - lash[1]) * i) / 8 + 2.2 * Math.sin((Math.PI * i) / 8)])));
    let hang = "";
    let knots = "";
    for (const x of [164, 187, 210]) {
      const t = (x - lash[0]) / (tie[0] - lash[0]);
      const y0 = lash[1] + (tie[1] - lash[1]) * t + 2.2 * Math.sin(Math.PI * t);
      const [hx, y1] = [m([x, 0])[0], lineY(ROPE_FAR, x)];
      hang += `M${n1(hx)} ${n1(y0)}V${n1(y1)}`;
      knots += oval(hx, y0 + 0.4, 2.3, 2) + oval(hx, y1 - 0.6, 2.2, 1.8);
    }
    const end = m(tie);
    return `<path d="${hang}" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/><path d="${hang}" fill="none" stroke="${hemp}" stroke-width="1.2" stroke-linecap="round"/>
      ${cord(line, 3.6, hemp, ink, 1.4)}<path d="${knots}${oval(end[0], end[1] - 0.6, 3, 2.4)}" fill="${hemp}" stroke="${ink}" stroke-width="1.1"/>`;
  };

  const tones = ["", "", ""];
  let ends = "";
  let grain = "";
  let stitch = "";
  const N = 42;
  const seams = Array.from({ length: N + 1 }, (_, i) => PLANK0 + ((PLANK1 - PLANK0) * i) / N + (i > 0 && i < N ? (r() - 0.5) * 3.6 : 0));
  for (let i = 0; i < N; i++) {
    const [xa, xb] = [seams[i] + 0.8, seams[i + 1] - 0.8];
    const kf = FAR + (r() - 0.5) * 0.006;
    const kn = NEAR + (r() - 0.5) * 0.007;
    const q = [deck(xa, kf), deck(xb, kf), deck(xb, kn), deck(xa, kn)];
    tones[Math.floor(r() * 3)] += poly(q);
    ends += poly([q[3], q[2], [q[2][0], q[2][1] + 5.6], [q[3][0], q[3][1] + 5.6]]);
    // the grain: a line or two along the plank
    for (let j = 0, n = 1 + Math.floor(r() * 2); j < n; j++) {
      const x = xa + (xb - xa) * (0.22 + 0.56 * r());
      const [k0, k1] = [kf + 0.004 + r() * 0.03, kn - 0.005 - r() * 0.03];
      grain += pathD([deck(x, k0), deck(x, k1)]);
    }
    // where the near rope is tied over the plank
    const xm = (xa + xb) / 2;
    stitch += pathD([deck(xm - 3.2, ROPE_NEAR - 0.006), deck(xm + 3.2, ROPE_NEAR + 0.006)]);
  }
  const farLine = curveOf(edge(ROPE_FAR, SILL0, W - SILL0, 40));
  const nearLine = curveOf(edge(ROPE_NEAR, SILL0, W - SILL0, 40));
  const underside = `${pathD(edge(FAR - 0.002, PLANK0, PLANK1))}${pathD(edge(NEAR + 0.002, PLANK0, PLANK1).reverse().map(([x, y]) => [x, y + 6.4] as Pt), "L")}Z`;
  const deckArt = `<path d="${underside}" fill="${under}"/>
    <path d="${tones[0]}" fill="${plank}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/><path d="${tones[1]}" fill="${plankLite}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/><path d="${tones[2]}" fill="${plankDeep}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="${ends}" fill="${plankEnd}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="${grain}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.3" stroke-linecap="round"/>
    ${cord(farLine, 3, hemp, ink, 1.7)}${cord(nearLine, 4.4, hemp, ink, 1.5)}
    <path d="${stitch}" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.7" stroke-linecap="round"/>`;

  // the beam across each post, and the ropes bound round its ends
  const sill = (s: 1 | -1) => {
    const m = (p: Pt) => (s < 0 ? p : mirror(p));
    const [k0, k1] = [FAR - 0.012, NEAR + 0.014];
    const q = [m(deck(SILL0, k0)), m(deck(SILL1, k0)), m(deck(SILL1, k1)), m(deck(SILL0, k1))];
    const lo = s < 0 ? [q[3], q[2]] : [q[2], q[3]];
    const endFace = poly([lo[0], lo[1], [lo[1][0], lo[1][1] + 8], [lo[0][0], lo[0][1] + 8]]);
    let wraps = "";
    for (const k of [ROPE_FAR - 0.007, ROPE_FAR, ROPE_FAR + 0.007, 1.017, 1.024, ROPE_NEAR - 0.007, ROPE_NEAR, ROPE_NEAR + 0.007]) wraps += pathD([m(deck(SILL0 - 1, k)), m(deck(SILL1 + 1, k))]);
    const mid = (SILL0 + SILL1) / 2;
    return `<path d="${poly(q)}" fill="${postLite}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/><path d="${endFace}" fill="${postDeep}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
      <path d="${pathD([m(deck(mid - 2, k0 + 0.012)), m(deck(mid - 2, 0.985))])}${pathD([m(deck(mid + 2.4, 1.012)), m(deck(mid + 2.4, k1 - 0.01))])}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.4"/>
      <path d="${wraps}" fill="none" stroke="${ink}" stroke-width="4.6" stroke-linecap="round"/><path d="${wraps}" fill="none" stroke="${hemp}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="${turnsAt(s, deck(SILL0, U1 / (CX - SILL0))[1] - 13.4, 3)}" fill="${hemp}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`;
  };

  // -------------------------------------------------------------------------------------------
  // The maple bough: tapered limbs with bark and a shaded underside, twigs, and leaves of seven
  // points that hang from each twig's end, in three reds. (The leaves that have come off it are
  // below, at `loose`.)
  // -------------------------------------------------------------------------------------------
  const LOBES = [[-128, 0.46], [-84, 0.76], [-42, 0.94], [0, 1], [42, 0.94], [84, 0.76], [128, 0.46]];
  const leafR = 17;
  const pol = (deg: number, rad: number) => `${n1(rad * Math.sin(deg * RAD))} ${n1(-rad * Math.cos(deg * RAD))}`;
  let leafD = `M${pol(-158, leafR * 0.22)}`;
  let veins = "";
  LOBES.forEach(([a, l], i) => {
    const L = leafR * l;
    const next = i < LOBES.length - 1 ? (a + LOBES[i + 1][0]) / 2 : 158;
    leafD += `Q${pol(a - 18, L * 0.6)} ${pol(a, L)}Q${pol(a + 18, L * 0.6)} ${pol(next, leafR * (i < LOBES.length - 1 ? 0.32 : 0.22))}`;
    veins += `M0 0L${pol(a, L * 0.82)}`;
  });
  leafD += "Z";
  const leafDef = (id: string, fill: string) =>
    `<g id="${id}" stroke-linejoin="round" stroke-linecap="round"><path d="M0 1V10" fill="none" stroke="${ink}" stroke-width="1.3"/><path d="${leafD}" fill="${fill}" stroke="${ink}" stroke-width="1.2"/><path d="${veins}" fill="none" stroke="${ink}" stroke-width="0.7" opacity="0.5"/></g>`;
  const limb = (c: Curve, w0: number, w1: number) => {
    const hw = (t: number) => (w0 + (w1 - w0) * t) / 2;
    const up = offset(c, (t) => -hw(t));
    const dn = offset(c, hw);
    const band = bandD(up, dn);
    return `<path d="${band}" fill="${bark}"/><path d="${bandD(offset(c, (t) => hw(t) * 0.1), dn)}" fill="${ink}" opacity="0.22"/>
      <path d="${ticksD(c, 3.6, 0.3, (t) => hw(t) * 0.86, 2.6, 2)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.5"/>
      <path d="${pathD(offset(c, (t) => -hw(t) * 0.46).p)}" fill="none" stroke="${barkLite}" stroke-width="1.3" opacity="0.7"/>
      <path d="${band}" fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>`;
  };
  const main = curveOf(cubic([X0 - 8, 124], [120, 96], [236, 110], [352, 170], 22));
  const brA = curveOf(cubic([118, 108], [150, 88], [176, 64], [198, Y0 - 6], 12));
  const brB = curveOf(cubic([206, 112], [234, 130], [246, 158], [268, 184], 12));
  const brC = curveOf(cubic([74, 116], [80, 136], [68, 152], [58, 172], 10));
  const brD = curveOf(cubic([262, 122], [296, 106], [330, 98], [372, 104], 12));
  const wood: Pt[] = [...main.p, ...brA.p, ...brB.p, ...brC.p, ...brD.p];
  // where the leaves hang: (the twig's end, how many leaves, their size)
  const CLUSTERS = [
    [354, 174, 6, 1.42], [308, 146, 4, 1.3], [260, 126, 3, 1.25], [152, 104, 3, 1.2], [96, 110, 3, 1.25],
    [376, 104, 5, 1.36], [322, 98, 3, 1.2], [270, 188, 5, 1.4], [246, 152, 3, 1.2],
    [178, 64, 4, 1.3], [200, 50, 3, 1.2], [58, 168, 5, 1.4], [72, 142, 3, 1.2],
    [122, 70, 4, 1.34], [232, 76, 4, 1.3], [116, 150, 4, 1.3], [172, 152, 4, 1.34], [214, 182, 3, 1.25], [316, 198, 3, 1.2],
  ];
  const rl = rng(47);
  let twigs = "";
  let leaves = "";
  for (const [cx, cy, n, size] of CLUSTERS) {
    // the twig, from the nearest wood
    let best: Pt = wood[0];
    for (const q of wood) if (Math.hypot(q[0] - cx, q[1] - cy) < Math.hypot(best[0] - cx, best[1] - cy)) best = q;
    const len = Math.hypot(best[0] - cx, best[1] - cy);
    if (len > 5) twigs += `M${n1(best[0])} ${n1(best[1])}Q${n1((best[0] + cx) / 2 + (cy - best[1]) * 0.16)} ${n1((best[1] + cy) / 2 - (cx - best[0]) * 0.16)} ${cx} ${cy}`;
    // the leaves: they hang from the twig's end and fan out below it
    for (let i = 0; i < n; i++) {
      const phi = (n > 1 ? -92 + (184 * i) / (n - 1) : 0) + (rl() - 0.5) * 34;
      const k = size * (0.84 + rl() * 0.32);
      const [tx, ty] = [Math.sin(phi * RAD), Math.cos(phi * RAD)];
      const [x, y] = [cx + tx * (10 * k + 1), cy + ty * (10 * k + 1)];
      if (y < Y0 + 4) continue;
      leaves += use(["zgl1", "zgl2", "zgl3"][Math.floor(rl() * 3)], `translate(${n1(x)} ${n1(y)}) rotate(${n1(180 - phi)}) scale(${o2(k)})`);
    }
  }
  const bough = `${limb(brA, 7, 4.4)}${limb(brC, 5.4, 2.2)}${limb(brB, 5.6, 2.2)}${limb(brD, 4.8, 2)}${limb(main, 13.6, 3.4)}
    <path d="${twigs}" fill="none" stroke="${ink}" stroke-width="3.4" stroke-linecap="round"/><path d="${twigs}" fill="none" stroke="${bark}" stroke-width="1.5" stroke-linecap="round"/>${leaves}`;
  // -------------------------------------------------------------------------------------------
  // The loose leaves (version 2; the owner, 2026-11-29: "We should think through how big they are
  // in terms of how close they are to the 'viewer.'").
  //
  // ONE LEAF, AND HOW WIDE IT IS DRAWN SAYS HOW NEAR IT IS. Every loose leaf is the bough's own
  // leaf (the same outline). The bough hangs nearest the viewer of anything in the picture, and
  // its leaves are 26 to 42 units across: that is a leaf at arm's length, and the largest a loose
  // leaf may be. There are two ladders, each of three steps:
  //   in the air    near, just off the bough ............ 29 to 36   full red, veins
  //                 between the viewer and the bridge ... 20 to 22   a little paler, faint veins
  //                 at the bridge and beyond ............ 13 to 14   pale, a shape only
  //   on the sand   in the card's two bottom corners .... about 35   full red, veins
  //                 level with the posts' feet .......... 24 to 25   a little paler, faint veins
  //                 under the bridge, by the far edge ... 19 to 20   pale, a shape only
  // Distance is lighter, so a farther leaf is also paler (its red taken toward the sky's or the
  // sand's own tone, never an opacity) and its line finer. A leaf on the sand lies flat, so it is
  // squashed in the card's own up and down AFTER it is turned (`flat`), covers the rake lines it
  // lies on, and has a short ruled shadow at its foot, on the side away from the sun.
  //
  // The smallest in the air are version 1's size (he asked for larger, never smaller).
  //
  // A LEAF ON THE SAND IS DRAWN WIDER THAN A LEAF IN THE AIR AT THE SAME DISTANCE (19 to 25 at the
  // bridge against 13 to 14). It lies flat, so only 0.4 to 0.5 of its height shows, and at the air's
  // widths the ones under the bridge were flecks on a phone, not leaves. The two ladders are each
  // true to themselves; they are not one measure.
  //
  // What this is NOT: the garden's own measure. The rake lines lie 7 to 10 units apart from the far
  // edge to the bottom, so by them a leaf would be about one size everywhere on the sand: version
  // 1's, the one he asked to enlarge. The sand's leaves grow faster toward the viewer than its rake
  // lines do. By the leaves in the bottom corners a post is one leaf wide and a rock about three
  // and a half.
  //
  // The far leaves are drawn before the garden and the bridge, the others after everything, so no
  // small far leaf can lie over a post or a rope. None of the large or middling ones is behind the
  // word, and none touches a letter (the game draws the letters over the face: a "near" leaf cut by
  // a letter would read as behind it).
  // -------------------------------------------------------------------------------------------
  const polP = (deg: number, rad: number): Pt => [rad * Math.sin(deg * RAD), -rad * Math.cos(deg * RAD)];
  // the bough leaf's outline as points (the same numbers as `leafD`): its start, then a control and an end for each curve
  const leafP: Pt[] = [polP(-158, leafR * 0.22)];
  const veinP: Pt[] = [];
  LOBES.forEach(([a, l], i) => {
    const L = leafR * l;
    const next = i < LOBES.length - 1 ? (a + LOBES[i + 1][0]) / 2 : 158;
    leafP.push(polP(a - 18, L * 0.6), polP(a, L), polP(a + 18, L * 0.6), polP(next, leafR * (i < LOBES.length - 1 ? 0.32 : 0.22)));
    veinP.push(polP(a, L * 0.82));
  });
  /** How wide the leaf is at its own size (its two side points). */
  const LEAF_W = 25.7;
  interface Loose {
    x: number;
    y: number;
    /** how wide it is drawn: how near it is */
    w: number;
    /** its own turn, in degrees (0 = its point up) */
    turn: number;
    /** seen at a slant: how much is left of it across the axis `lean` (1 = seen flat on) */
    flat: number;
    lean: number;
    fill: string;
    /** its outline's weight and strength, and its veins' strength (0 = none) */
    line: number;
    lineAt: number;
    veins: number;
    /** a leaf lying on the sand has a ruled shadow at its foot */
    shadow?: boolean;
  }
  const loose = (q: Loose) => {
    const k = q.w / LEAF_W;
    const [ct, st] = [Math.cos(q.turn * RAD), Math.sin(q.turn * RAD)];
    const [cl, sl] = [Math.cos(q.lean * RAD), Math.sin(q.lean * RAD)];
    const P = ([u, v]: Pt): Pt => {
      const [a, b] = [k * (u * ct - v * st), k * (u * st + v * ct)]; // its own size and turn
      const [c, d] = [a * cl + b * sl, (b * cl - a * sl) * q.flat]; // squashed across `lean`
      return [q.x + c * cl - d * sl, q.y + c * sl + d * cl];
    };
    const at = (p: Pt) => {
      const [x, y] = P(p);
      return `${n1(x)} ${n1(y)}`;
    };
    let d = `M${at(leafP[0])}`;
    for (let i = 1; i < leafP.length; i += 2) d += `Q${at(leafP[i])} ${at(leafP[i + 1])}`;
    const stalk = `M${at([0, 1])}L${at([0, 10])}`;
    let out = "";
    if (q.shadow) {
      const ends = leafP.filter((_, i) => i % 2 === 0).map(P);
      const [x0, y1] = [Math.min(...ends.map((e) => e[0])), Math.max(...ends.map((e) => e[1]))];
      const u = q.w / 30;
      out += `<path d="M${n1(x0 - 3 * u)} ${n1(y1 + 0.2 * u)}h${n1(q.w * 0.62)}${q.w > 14 ? `M${n1(x0 - 5 * u)} ${n1(y1 + 2.4 * u)}h${n1(q.w * 0.4)}` : ""}" fill="none" stroke="${ink}" stroke-width="${n1(Math.max(0.9, u))}" opacity="0.34" stroke-linecap="round"/>`;
    }
    out += `<path d="${stalk}" fill="none" stroke="${ink}" stroke-width="${n1(q.line)}" stroke-opacity="${q.lineAt}" stroke-linecap="round"/><path d="${d}Z" fill="${q.fill}" stroke="${ink}" stroke-width="${n1(q.line)}" stroke-opacity="${q.lineAt}" stroke-linejoin="round"/>`;
    if (q.veins) out += `<path d="${veinP.map((t) => `M${at([0, 0])}L${at(t)}`).join("")}" fill="none" stroke="${ink}" stroke-width="${n1(Math.max(0.6, 0.55 * k))}" opacity="${q.veins}" stroke-linecap="round"/>`;
    return out;
  };
  const REDS = [red, redDeep, redLite];
  // In the air: (x, y, width, turn, flat, lean, which red).
  const airNear = [[664, 46, 36, 164, 0.86, 30, 0], [1050, 120, 33, -38, 0.78, 110, 2], [492, 198, 29, 74, 0.82, 60, 1]];
  const airMid = [[562, 106, 21, 205, 0.74, 20, 2], [722, 206, 20, -64, 0.8, 140, 0], [66, 250, 20, 118, 0.76, 80, 1], [1126, 348, 22, 24, 0.72, 40, 0]];
  const airFar = [[432, 246, 13, 40, 0.8, 0, 0], [606, 230, 14, -120, 0.76, 60, 2], [958, 214, 13, 160, 0.8, 120, 1]];
  const inAir = (list: number[][], pale: number, line: number, lineAt: number, veins: number) =>
    list.map(([x, y, w, turn, flat, lean, c]) => loose({ x, y, w, turn, flat, lean, fill: mix(REDS[c], mist, pale), line, lineAt, veins })).join("");
  const fallingFar = inAir(airFar, 0.28, 0.9, 0.66, 0);
  const falling = `${inAir(airMid, 0.13, 1.1, 0.85, 0.32)}${inAir(airNear, 0, 1.4, 1, 0.5)}`;
  // On the sand: (x, y, turn, which red). How wide a leaf is follows from how low on the card it
  // lies (`near`: 0 by the sand's far edge, 1 at the card's bottom): a little over version 1's
  // width by the far edge (so it is still a leaf on a phone, never a fleck), the bough's own at the
  // bottom. And the nearer the ground, the more it is seen from above, so a near leaf is squashed
  // less.
  const landed = [[75, 618, 108, 0], [1120, 615, -74, 2], [322, 556, 62, 1], [872, 549, -116, 0], [474, 523, 96, 2], [726, 529, -58, 1]]
    .map(([x, y, turn, c]) => {
      const near = Math.max(0, Math.min(1, (y - 515) / (Y1 - 515)));
      return loose({ x, y, w: 18 + 20 * near, turn, flat: 0.4 + 0.12 * near, lean: 0, fill: mix(REDS[c], sand, 0.26 * (1 - near)), line: 0.9 + 0.5 * near, lineAt: n1(0.7 + 0.3 * near), veins: near > 0.6 ? 0.5 : near > 0.2 ? 0.3 : 0, shadow: true });
    })
    .join("");

  return `<defs>${clip("zgw")}
    <linearGradient id="zgsk" gradientUnits="userSpaceOnUse" x1="0" y1="${Y0}" x2="0" y2="268"><stop offset="0" stop-color="${skyTop}"/><stop offset="0.46" stop-color="${skyMid}"/><stop offset="1" stop-color="${skyLow}"/></linearGradient>
    <radialGradient id="zgsg" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${sunFill}" stop-opacity="0.8"/><stop offset="0.5" stop-color="${sunFill}" stop-opacity="0.5"/><stop offset="1" stop-color="${sunFill}" stop-opacity="0"/></radialGradient>
    <linearGradient id="zgm1" gradientUnits="userSpaceOnUse" x1="0" y1="250" x2="0" y2="360"><stop offset="0" stop-color="${mist}" stop-opacity="0"/><stop offset="1" stop-color="${mist}" stop-opacity="0.6"/></linearGradient>
    <linearGradient id="zgm2" gradientUnits="userSpaceOnUse" x1="0" y1="340" x2="0" y2="${BASE}"><stop offset="0" stop-color="${mist}" stop-opacity="0"/><stop offset="1" stop-color="${mist}" stop-opacity="0.55"/></linearGradient>
    <linearGradient id="zgm3" gradientUnits="userSpaceOnUse" x1="0" y1="440" x2="0" y2="${BASE}"><stop offset="0" stop-color="${mist}" stop-opacity="0"/><stop offset="1" stop-color="${mist}" stop-opacity="0.45"/></linearGradient>
    ${leafDef("zgl1", red)}${leafDef("zgl2", redDeep)}${leafDef("zgl3", redLite)}</defs>
  <g clip-path="url(#zgw)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#zgsk)"/>
    <path d="${skyLines[0]}" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.17"/><path d="${skyLines[1]}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.12"/><path d="${skyLines[2]}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.08"/><path d="${skyLines[3]}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.07"/>
    <path d="${blushLines[0]}" fill="none" stroke="${blush}" stroke-width="1.2" opacity="0.16"/><path d="${blushLines[1]}" fill="none" stroke="${blush}" stroke-width="1.3" opacity="0.27"/>
    ${sun}
    ${mountains}${shrine}
    ${fallingFar}
    <rect x="${X0}" y="${BASE + 4}" width="${WIN.w}" height="${Y1 - BASE - 4}" fill="${sand}"/>
    <path d="${rake[0]}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.28"/><path d="${rake[1]}" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.36"/><path d="${rake[2]}" fill="none" stroke="${ink}" stroke-width="1.6" opacity="0.44"/>
    <path d="${rings}" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.46"/>
    <path d="${gravel}" fill="none" stroke="${ink}" stroke-width="1.5" stroke-linecap="round" opacity="0.34"/>
    <path d="${verge}" fill="${mix(moss, mist, 0.3)}" stroke="${ink}" stroke-width="1.2" stroke-opacity="0.6" stroke-linejoin="round"/><path d="${tufts}" fill="none" stroke="${mossDeep}" stroke-width="1" opacity="0.7" stroke-linecap="round"/>
    <path d="${footShade}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.4" stroke-linecap="round"/>
    ${landed}${rockL}${rockR}${pebble}
    ${postAt(-1)}${postAt(1)}
    ${handRope(-1)}${handRope(1)}
    ${deckArt}${sill(-1)}${sill(1)}
    ${falling}${bough}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.06"/>
  </g>`;
}
