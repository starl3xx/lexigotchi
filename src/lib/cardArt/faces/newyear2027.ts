/**
 * New Year 2027: midnight on a harbour jetty. Fireworks over the water, their light lying in it, and the
 * town's clock tower on the far shore at twelve.
 *
 * The owner chose the place from four sketches (2026-12-23: "harbor at midnight is fire... let's go
 * with that"). VERSION 2, to his notes on the first: the clock tower looked "just plopped on top",
 * so it is part of the town's hall now, in the town's inks and at its size; "the fireworks ... don't
 * have to be entirely contained within the frame", so the near ones are large and run off the card
 * and the far ones are small; and the reflections did not line up "physics-wise" (next but one).
 *
 * THE GROUND is the jetty's deck, seen from a little above. The eye is at the far waterline (HZ),
 * and every board runs to the one vanishing point there (VX, HZ). The word stands on the far half.
 *
 * THE POSTS are seen from that same height (`sag`), so their tops, just under it, are nearly edge-on.
 * The owner saw it on this harbour's sunset version: "does the perspective on the two poles match the
 * scene? they seem subtly off somehow", and of this face, "same would go for the New Year version".
 *
 * THE REFLECTIONS are worked out, not scattered. Still water shows a thing straight below itself and
 * as far under the horizon as it stands over it: a burst at (x, y) lies about (x, 2 x HZ - y).
 * Ripples draw that out toward us (`lying`). The jetty hides part of each. Its piles stand BETWEEN
 * the near reflections: a pile that covered half of one made it look pushed to the side.
 *
 * A DARK face, so the word stands in light (../scenes, DARK_SCENES): the low sky, the far town, and
 * the far water are the palest, quietest part, and the deck is lightest where the shoes are.
 *
 * A firework IS a burst of lines, so the rule against bursts is not for these; their glow is soft,
 * and every spark stays above the letters' eyes.
 *
 * Added to the bare idea, and easy to strike: the boat (`boat`), and the one shell still climbing
 * (`comet`). No <pattern> here: every ruling is real lines.
 */
import { n1, rng } from "../engrave";
import { X0, X1, Y0, Y1, clip, lightPool, mix } from "../faceParts";
import { at, beadsAlong, curveOf, pathD, quad, rope, type Pt } from "../kit";

const W = X1 - X0;
const VX = 600;
const HZ = 322; // the far waterline: the eye's height
const PF = 408; // the deck's far edge,
const NF = 508; // its near edge,
const NW = 531; // and the foot of the beam under it, where the near water begins

const INK = "#1d1a2b";
const FAR = "#4b4568"; // the far shore's line: lighter, as distance is
const CREAM = "#fbf0d2";
const GOLD = "#f0cf86";
const CORAL = "#ee8a77";
const TEAL = "#8ad0c6";
const LILAC = "#c9b8ea";

const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${n1(r)} ${n1(r)} 0 1 0 ${n1(r * 2)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-r * 2)} 0Z`;
const fill = (d: string, c: string, o = 1) => `<path d="${d}" fill="${c}"${o < 1 ? ` fill-opacity="${o}"` : ""}/>`;
const solid = (d: string, c: string, ink = INK, sw = 2) => `<path d="${d}" fill="${c}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"/>`;
const line = (d: string, c: string, sw: number, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-opacity="${o}" stroke-linecap="round" stroke-linejoin="round"/>`;
const box = (x: number, y: number, w: number, h: number) => `M${n1(x)} ${n1(y)}h${n1(w)}v${n1(h)}h${n1(-w)}Z`;
/** Flat level bands of colour, each `h` a share of the height. */
function bands(y0: number, y1: number, of: readonly (readonly [string, number])[]): string {
  const all = of.reduce((t, [, h]) => t + h, 0);
  let y = y0;
  return of.map(([c, h]) => { const k = ((y1 - y0) * h) / all; const s = fill(box(X0, y, W, k + 0.5), c); y += k; return s; }).join("");
}

// ---- the fireworks ------------------------------------------------------------------------------
type Kind = "mum" | "willow" | "peony";
interface Burst { x: number; y: number; r: number; kind: Kind; c: string; core: string; seed: number; far?: boolean }
/** Near bursts are large and run off the card; far ones are small, whole, and fainter (`far`). */
const BURSTS: readonly Burst[] = [
  { x: 338, y: 128, r: 25, kind: "peony", c: TEAL, core: CREAM, seed: 0, far: true },
  { x: 724, y: 118, r: 26, kind: "peony", c: CORAL, core: GOLD, seed: 0, far: true },
  { x: 148, y: 110, r: 138, kind: "mum", c: CORAL, core: GOLD, seed: 11 },
  { x: 432, y: 62, r: 46, kind: "peony", c: LILAC, core: CREAM, seed: 0 },
  { x: 588, y: 134, r: 82, kind: "willow", c: GOLD, core: CREAM, seed: 4 },
  { x: 884, y: 82, r: 118, kind: "mum", c: TEAL, core: CREAM, seed: 14 },
  { x: 1136, y: 126, r: 80, kind: "peony", c: LILAC, core: CREAM, seed: 0 },
];

/** A chrysanthemum: rings of trails, each a sliver that widens outward, falls a little, and ends in a spark. */
function mum({ x, y, r: R, c, core, seed }: Burst): string {
  const r = rng(seed);
  let outer = "";
  let inner = "";
  let ends = "";
  let dust = "";
  const rings = [[1, 26, 0], [0.7, 18, 0.5], [0.4, 12, 0.25]] as const;
  for (const [k, m, off] of rings)
    for (let i = 0; i < m; i++) {
      const a = ((i + off + (r() - 0.5) * 0.3) / m) * Math.PI * 2;
      const L = R * k * (0.94 + r() * 0.1);
      const pt = (t: number): Pt => [x + Math.cos(a) * L * t, y + Math.sin(a) * L * t * 0.97 + R * k * 0.17 * t * t];
      const c2 = curveOf([0.14, 0.34, 0.54, 0.74, 0.92].map(pt));
      const half = (t: number) => 0.25 + t * (k === 1 ? 1.05 : 0.75);
      const side = (s: number) => c2.p.map((_, j) => { const q = at(c2, c2.s[j]); const h = half(j / 4) * s; return [q.x - q.ty * h, q.y + q.tx * h] as Pt; });
      const d = `${pathD(side(1))}${pathD(side(-1).reverse(), "L")}Z`;
      if (k === 0.4) inner += d;
      else outer += d;
      const e = pt(1);
      ends += dot(e[0], e[1], k === 1 ? 2.3 : 1.8);
      if (k === 1 && i % 2) { const s = pt(1.1); dust += dot(s[0], s[1], 1.1); }
    }
  return fill(outer, c) + fill(inner, core, 0.9) + fill(dust, c, 0.75) + fill(ends, CREAM) + fill(dot(x, y, 3.6), CREAM);
}
/** A willow: gold strands that open, then hang, and break into sparks. */
function willow({ x, y, r: R, c, seed }: Burst): string {
  const r = rng(seed);
  let thin = "";
  let bold = "";
  let sparks = "";
  const n = 30;
  for (let i = 0; i < n; i++) {
    const a = ((i + (r() - 0.5) * 0.5) / n) * Math.PI * 2;
    const L = R * (i % 3 ? 0.95 : 0.6) * (0.92 + r() * 0.14);
    const pt = (t: number): Pt => { const e = 1 - (1 - Math.min(1, t)) ** 1.9; return [x + Math.cos(a) * L * e, y + Math.sin(a) * L * e * 0.72 + R * 0.92 * t * t]; };
    thin += pathD(Array.from({ length: 6 }, (_, j) => pt(0.12 + j * 0.07)));
    bold += pathD(Array.from({ length: 8 }, (_, j) => pt(0.47 + j * 0.045)));
    for (let j = 0; j < 5; j++) { const p = pt(0.83 + j * 0.043); sparks += dot(p[0], p[1], 1.9 - j * 0.22); }
  }
  return line(thin, c, 1, 0.6) + line(bold, c, 1.6, 0.9) + fill(sparks, CREAM) + fill(dot(x, y, 3.4), CREAM);
}
/** A peony: only its sparks, in rings. */
function peony({ x, y, r: R, c, core, far }: Burst): string {
  let a = "";
  let b = "";
  const rings = R > 60 ? ([[0.2, 8], [0.36, 13], [0.52, 19], [0.68, 25], [0.84, 30], [1, 34]] as const) : far ? ([[0.4, 7], [0.7, 12], [1, 16]] as const) : ([[0.28, 8], [0.52, 13], [0.76, 18], [1, 22]] as const);
  rings.forEach(([k, m], j) => {
    for (let i = 0; i < m; i++) {
      const t = ((i + (j % 2) / 2) / m) * Math.PI * 2;
      const d = dot(x + Math.cos(t) * R * k, y + Math.sin(t) * R * k + R * 0.08 * k * k, far ? 1.35 : (1 + k * 1.05) * (R > 60 ? 1.2 : 1));
      if (j >= rings.length / 2) a += d;
      else b += d;
    }
  });
  return fill(b, core, far ? 0.75 : 1) + fill(a, c, far ? 0.8 : 1);
}
/** A shell still climbing: its trail, and the light at its head. */
function comet(x: number, y0: number, y1: number, bend: number): string {
  const q = curveOf(quad([x, y0], [x + bend * 0.2, (y0 + y1) / 2], [x + bend, y1], 20));
  return line(pathD(q.p), GOLD, 1.4, 0.5) + beadsAlong(curveOf(q.p.slice(11)), 5.5, 1.2, GOLD, 0.85) + fill(dot(x + bend, y1, 2.7), CREAM);
}

export function newyear2027(): string {
  const r = rng(27);

  // ---- the sky: clear level bands, ruled, warm and pale low down where the smoke holds the light --
  const sky = bands(Y0, HZ, [["#2b3560", 72], ["#36426f", 48], ["#46517f", 42], ["#5d6590", 36], ["#7d7c9f", 30], ["#a596ab", 26], ["#cbb1ae", 26]]);
  let rules = "";
  for (const [a, b, w, o] of [[Y0 + 2.5, 112, 1.3, 0.24], [112, 164, 1.15, 0.2], [164, 212, 1, 0.16], [212, 252, 0.9, 0.11]] as const) {
    let d = "";
    for (let y = a + ((5 - ((a - Y0 - 2.5) % 5)) % 5); y < b; y += 5) d += `M${X0} ${n1(y)}H${X1}`;
    rules += line(d, "#171c3c", w, o);
  }
  const glowDefs = BURSTS.map((b, i) => lightPool(`ny${i}`, b.x, n1(b.y + b.r * 0.1), n1(b.r * 1.34), n1(b.r * 1.34), b.c, 0.27)).join("");
  const glows = BURSTS.map((b, i) => `<circle cx="${b.x}" cy="${n1(b.y + b.r * 0.1)}" r="${n1(b.r * 1.34)}" fill="url(#ny${i})"/>`).join("");
  const fires = BURSTS.map((b) => (b.kind === "mum" ? mum(b) : b.kind === "willow" ? willow(b) : peony(b))).join("");

  // ---- the far shore: low hills, the town on them, and its hall with the clock ------------------
  // One town, seen straight on, in ONE set of inks and one weight of line. It is low and quiet
  // behind the word and climbs toward the two sides; at the right it climbs to the hall, whose
  // clock tower is about three houses high and stands in the row as the houses do.
  const QUAY = 316;
  const TX = 1052;
  const bell = (x: number, m: number, w: number) => Math.exp(-(((x - m) / w) ** 2));
  const hillTop = (x: number) => QUAY - 7 - 25 * bell(x, 1090, 95) - 21 * bell(x, 40, 130) - 5 * bell(x, 640, 190);
  let hill = `M${X0} ${QUAY}`;
  for (let x = X0; x <= X1; x += 12) hill += `L${n1(x)} ${n1(hillTop(x))}`;
  hill += `L${X1} ${n1(hillTop(X1))}V${QUAY}Z`;
  const row = (foot: (x: number) => number, from: number, to: number, tall: (x: number) => number, lit: number) => {
    let walls = "";
    let roofs = "";
    let panes = "";
    let eaves = "";
    for (let x = from; x < to - 8; ) {
      const w = Math.min(to - x, 17 + r() * 15);
      const mid = x + w / 2;
      const base = foot(mid);
      const top = base - tall(mid) - r() * 6;
      const rh = 5 + r() * 5;
      walls += box(x, top, w, base - top + 3);
      const lean = r();
      roofs += lean < 0.5 ? `M${n1(x - 1)} ${n1(top)}L${n1(mid)} ${n1(top - rh)}L${n1(x + w + 1)} ${n1(top)}Z` : `M${n1(x - 1)} ${n1(top)}L${n1(x + 4)} ${n1(top - rh)}H${n1(x + w - 4)}L${n1(x + w + 1)} ${n1(top)}Z`;
      if (lean > 0.35) roofs += box(x + w * 0.66, top - rh - 2.5, 3.2, rh + 1);
      eaves += `M${n1(x)} ${n1(top)}H${n1(x + w)}M${n1(x + w)} ${n1(top)}V${n1(base)}`;
      const cols = Math.max(2, Math.floor(w / 8));
      for (let fy = top + 4; fy < base - 5; fy += 8) for (let c = 0; c < cols; c++) if (r() < lit) panes += box(x + ((c + 0.5) * w) / cols - 1.4, fy, 2.8, 3.8);
      x += w;
    }
    return { walls, roofs, panes, eaves };
  };
  const side = (x: number) => Math.max(0, Math.min(1, (Math.abs(x - VX) - 372) / 110));
  const [WALL, ROOF, PALE] = ["#a094b2", "#8a81a4", "#aea1b9"];
  // up on the hills, a step paler
  const upL = row((x) => hillTop(x) + 5, X0 - 4, 214, () => 8, 0.3);
  const upR = row((x) => hillTop(x) + 5, 978, X1 + 4, () => 8, 0.3);
  // along the quay, on either side of the hall
  const HALL = [TX - 40, TX + 40] as const;
  const q1 = row(() => QUAY, X0 - 6, HALL[0], (x) => 10 + side(x) * 10, 0.42);
  const q2 = row(() => QUAY, HALL[1], X1 + 4, () => 19, 0.5);
  // the hall: a long roof, a row of tall windows, and the tower rising from its ridge
  const face = 256;
  let tall = "";
  for (const dx of [-32, -22, 22, 32]) tall += `M${TX + dx - 2} 311V301Q${TX + dx} 297.5 ${TX + dx + 2} 301V311Z`;
  const hall =
    fill(`M${HALL[0] - 2} 293L${HALL[0] + 9} 280H${HALL[1] - 9}L${HALL[1] + 2} 293Z`, ROOF) +
    fill(box(HALL[0], 293, 80, QUAY - 293), WALL) +
    fill(box(TX - 12, 243, 24, QUAY - 243), WALL) +
    fill(box(TX + 6, 243, 6, QUAY - 243), ROOF, 0.55) +
    fill(`${box(TX - 14, 240, 28, 4)}${box(TX - 13, 270, 26, 3)}M${TX - 13} 240L${TX} 213L${TX + 13} 240Z`, ROOF) +
    line(`M${HALL[0]} 293H${TX - 12}M${TX + 12} 293H${HALL[1]}M${TX - 14} 244H${TX + 14}M${TX - 13} 273H${TX + 13}M${TX - 12} 244V${QUAY}M${TX + 12} 244V${QUAY}M${TX} 213V206`, FAR, 0.9, 0.35) +
    fill(tall, "#ffe3a0", 0.95) +
    fill(`M${TX - 3.4} ${QUAY}V304Q${TX} 299 ${TX + 3.4} 304V${QUAY}Z`, "#ffe3a0", 0.95) +
    `<circle cx="${TX}" cy="${face}" r="27" fill="url(#nyk)"/>` +
    `<circle cx="${TX}" cy="${face}" r="8.8" fill="#fff3d2" stroke="${FAR}" stroke-width="1.2" stroke-opacity="0.7"/>` +
    // twelve: the two hands together
    line(`M${TX} ${face + 1}V${face - 6}`, INK, 1.9, 0.85);
  const houses = (h: ReturnType<typeof row>, wall: string, roof: string, o: number) => fill(h.walls, wall) + fill(h.roofs, roof) + line(h.eaves, FAR, 0.9, o) + fill(h.panes, "#ffe3a0", 0.95);
  const town =
    fill(hill, "#b9a7b7") +
    houses(upL, PALE, "#9a8fae", 0.2) + houses(upR, PALE, "#9a8fae", 0.2) +
    houses(q1, WALL, ROOF, 0.32) + houses(q2, WALL, ROOF, 0.32) + hall +
    fill(box(X0, QUAY, W, HZ - QUAY + 1), "#84799b") + line(`M${X0} ${QUAY}H${X1}`, FAR, 1.1, 0.5);

  // ---- the far water, palest behind the word ------------------------------------------------------
  const farWater = bands(HZ, PF, [["#c3adb3", 15], ["#ada3b8", 20], ["#9791b0", 25], ["#8382a6", 28]]);
  let ripples = "";
  for (let i = 0; i < 84; i++) { const t = r(); const y = HZ + 5 + t * 76; ripples += `M${n1(X0 + r() * W)} ${n1(y)}h${n1(8 + t * 24)}`; }
  // Each light's reflection hangs straight under it, its middle as far below the far waterline as
  // the light is above it. Ripples draw it out toward us and break it into level strokes: whole at
  // its middle line, loose flecks at its edges. The jetty hides part of it, and the SAME shape goes
  // on beyond the jetty and in front of it, so the eye joins the two.
  const lying = (b: Burst, y0: number, y1: number, step: (y: number) => number) => {
    const cy = 2 * HZ - b.y;
    const wide = b.r * (b.kind === "willow" ? 0.72 : 0.84);
    const up = b.r * 1.5;
    const down = b.r * (b.r < 50 ? 2.1 : 1.6);
    let core = "";
    let flecks = "";
    for (let y = y0; y < y1; y += step(y)) {
      const k = (y - cy) / (y < cy ? up : down);
      if (Math.abs(k) >= 1) continue;
      const half = wide * Math.sqrt(1 - k * k);
      const near = (y - HZ) / (Y1 - HZ);
      const sway = (r() - 0.5) * half * 0.26;
      const mid = Math.max(2.5, half * (0.16 + r() * 0.34));
      // the bright middle: one stroke, or two with a dark ripple between them
      const gap = mid > 14 && r() < 0.55 ? 5 + r() * 7 : 0;
      const at0 = (0.25 + r() * 0.5) * (mid * 2 - gap);
      core += gap ? `M${n1(b.x + sway - mid)} ${n1(y)}h${n1(at0)}m${n1(gap)} 0h${n1(mid * 2 - gap - at0)}` : `M${n1(b.x + sway - mid)} ${n1(y)}h${n1(mid * 2)}`;
      for (const s of [-1, 1])
        for (let q = mid + 5 + r() * 6; q < half; ) {
          const l = Math.min(half - q, (5 + r() * 13) * (0.45 + near));
          if (l > 2 && r() < 1.08 - 0.55 * (q / wide)) flecks += `M${n1(b.x + sway + s * q)} ${n1(y)}h${n1(s * l)}`;
          q += l + (6 + r() * 9) * (0.5 + near);
        }
    }
    return { core, flecks };
  };
  let farShine = "";
  let nearShine = "";
  for (const b of BURSTS) {
    const f = lying(b, HZ + 9, PF - 3, () => 6.5);
    farShine += line(f.core + f.flecks, mix(b.c, "#ffffff", 0.25), 1.4, 0.5);
    const n = lying(b, NW + 11, Y1, (y) => 6.4 + ((y - NW) / (Y1 - NW)) * 3);
    nearShine += line(n.flecks, b.c, 2.3, b.far ? 0.6 : 0.72) + line(n.core, mix(b.c, "#ffffff", 0.22), 2.7, b.far ? 0.72 : 0.88);
  }
  // the clock's own light, under it
  let clock = "";
  for (let y = HZ + 8; y < PF - 4; y += 6) { const h = 2.5 + r() * 6.5; const o = (r() - 0.5) * 7; clock += `M${n1(TX + o - h)} ${n1(y)}h${n1(h * 2)}`; }
  const quayShine = line(clock, "#ffeec4", 1.5, 0.7);

  // ---- a small boat at anchor, dressed with lights (dx, a mast, a cabin) -------------------------
  const BX = 150;
  const BY = 352;
  const stay = curveOf([[BX - 37, BY - 14], [BX - 2, BY - 68], [BX + 41, BY - 14]] as Pt[]);
  const boat =
    line(`M${BX - 34} ${BY + 5}h70M${BX - 26} ${BY + 10}h48M${BX - 18} ${BY + 15}h38`, "#4f4b72", 1.6, 0.55) +
    solid(`M${BX - 40} ${BY - 12}Q${BX} ${BY - 6} ${BX + 44} ${BY - 15}Q${BX + 38} ${BY - 1} ${BX + 31} ${BY + 3}H${BX - 31}Q${BX - 38} ${BY - 3} ${BX - 40} ${BY - 12}Z`, "#45426a", INK, 1.7) +
    line(`M${BX - 37} ${BY - 7}Q${BX} ${BY - 1} ${BX + 40} ${BY - 9}`, "#c5b5cf", 1.4, 0.8) +
    solid(box(BX - 25, BY - 21, 29, 12), "#dccab4", INK, 1.4) +
    solid(box(BX - 28, BY - 24, 35, 3.5), "#b7a49e", INK, 1.2) +
    fill(`${box(BX - 20, BY - 18, 5.5, 5)}${box(BX - 10, BY - 18, 5.5, 5)}`, "#ffd77f") +
    line(`M${BX - 2} ${BY - 24}V${BY - 71}`, INK, 2) +
    line(pathD(stay.p), INK, 0.9, 0.75) +
    beadsAlong(stay, 11.5, 2.1, "#ffe3a0", 1, 6);

  // ---- the jetty -----------------------------------------------------------------------------------
  const deep = (y: number) => (y - HZ) / (PF - HZ);
  const bx = (u: number, y: number) => VX + u * deep(y);
  const BOARD = 35;
  let joints = "";
  let worn = "";
  let grain = "";
  let nails = "";
  for (let i = -17; i <= 17; i++) {
    const u = (i - 0.5) * BOARD;
    joints += `M${n1(bx(u, PF))} ${PF}L${n1(bx(u, NF))} ${NF}`;
    if (r() < 0.36) worn += `M${n1(bx(u, PF))} ${PF}L${n1(bx(u + BOARD, PF))} ${PF}L${n1(bx(u + BOARD, NF))} ${NF}L${n1(bx(u, NF))} ${NF}Z`;
    for (const f of [0.3, 0.68]) { const a = PF + 6 + r() * 34; const b = a + 24 + r() * 34; const g = u + BOARD * (f + r() * 0.08); grain += `M${n1(bx(g, a))} ${n1(a)}L${n1(bx(g, Math.min(b, NF)))} ${n1(Math.min(b, NF))}`; }
    for (const y of [420, 490]) for (const f of [0.22, 0.78]) nails += dot(bx(u + BOARD * f, y), y, 0.75 * deep(y));
  }
  let rows = "";
  for (let y = PF + 5; y < NF; y += 5) rows += `M${X0} ${y}H${X1}`;
  const deck =
    fill(box(X0, PF, W, NF - PF), "url(#nyd)") + fill(worn, "#7d6070", 0.13) + line(rows, "#4a3543", 0.8, 0.12) + line(grain, "#4a3543", 1, 0.24) + line(joints, "#3a2a3a", 1.5, 0.55) + fill(nails, "#3a2a3a", 0.6) +
    line(`M${X0} ${PF}H${X1}`, INK, 2);
  // the beam at its near edge, and the piles it stands on
  let bolts = "";
  for (let x = 75; x < X1; x += 145) bolts += dot(x, 519.5, 3);
  let piles = "";
  let pileShade = "";
  let rings = "";
  for (const x of [220, 510, 800, 1090]) {
    piles += `M${x - 16} ${NW - 3}V553Q${x} 565.6 ${x + 16} 553V${NW - 3}Z`;
    pileShade += `M${x + 5} ${NW + 2}V558.5M${x + 9} ${NW + 2}V557.5M${x + 12.5} ${NW + 2}V556`;
    rings += `M${x - 24} 556Q${x} 575 ${x + 24} 556`;
  }
  const beam =
    solid(piles, "#7c6167", INK, 2) + line(pileShade, INK, 1.3, 0.35) + line(rings, "#b9b4d8", 1.6, 0.55) +
    solid(box(X0 - 4, NF, W + 8, NW - NF), "#856a6c", INK, 2.2) + line(`M${X0} ${NF + 3.5}H${X1}`, "#d9bfae", 1.6, 0.55) + line(`M${X0} ${NF + 9}H${X1}M${X0} ${NF + 14}H${X1}M${X0} ${NF + 18.5}H${X1}`, INK, 1, 0.28) + solid(bolts, "#b9a08e", INK, 1.2);
  const nearWater = bands(NW, Y1, [["#5f608e", 18], ["#535583", 24], ["#474a77", 30], ["#3b3f6a", 36]]);
  let swell = "";
  for (let y = NW + 9; y < Y1; y += 11) for (let x = X0 - r() * 90; x < X1; x += 80 + r() * 90) swell += `M${n1(x)} ${n1(y)}q11 -3.4 22 0t22 0`;

  // ---- the mooring posts, a matched pair, each with a rope off the card --------------------------
  // A round thing seen from the eye's height is a line, and it opens as it sinks below: by the same
  // share at every height, or the post is seen from two places at once. `sag` is that share, set by
  // the post's foot on the deck: its top, just under the eye, is nearly edge-on.
  const sag = (y: number, half: number) => (half * (y - HZ)) / 585;
  const post = (x: number): string => {
    const [T, F] = [366, 474];
    const C = T + 6; // the worn edge of its top
    return (
      line(`M${x - 34} ${F + 3}H${x + 36}M${x - 29} ${F + 7}H${x + 33}M${x - 22} ${F + 11}H${x + 24}`, INK, 1.4, 0.4) +
      solid(`M${x - 20} ${T}L${x - 25} ${C}V${F}Q${x} ${n1(F + 2 * sag(F, 25))} ${x + 25} ${F}V${C}L${x + 20} ${T}Z`, `url(#nyp${x < VX ? "l" : "r"})`, INK, 2.4) +
      line(`M${x - 13} ${C + 5}V${F + 4}M${x - 4} ${C + 6}V${F + 5}M${x + 13} ${C + 5}V${F + 4}`, INK, 1.1, 0.32) +
      solid(`M${x - 20} ${T}L${x - 25} ${C}Q${x} ${n1(C + 2 * sag(C, 25))} ${x + 25} ${C}L${x + 20} ${T}Z`, "#cba892", INK, 1.6) +
      `<ellipse cx="${x}" cy="${T}" rx="20" ry="${n1(sag(T, 20) + 0.9)}" fill="#cba892" stroke="${INK}" stroke-width="2"/>` +
      [394, 402, 410].map((y) => rope(curveOf(quad([x - 26, y], [x, n1(y + 2 * sag(y, 26))], [x + 26, y], 16)), 7, "#dcc69b", INK, 1.3)).join("")
    );
  };
  const mooring = (x: number, dir: number) => rope(curveOf(quad([x + dir * 25, 404], [x + dir * 48, 446], [x + dir * 74, 380], 26)), 7, "#dcc69b", INK, 1.3);

  const lin = (id: string, x1: number, y1: number, x2: number, y2: number, stops: readonly (readonly [number, string])[]) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
  return `<defs>${clip("nyw")}${glowDefs}${lightPool("nyk", TX, face, 27, 27, "#ffe3a0", 0.42)}
    ${lin("nyd", 0, PF, 0, NF, [[0, "#dcc2ab"], [0.5, "#ccae9c"], [1, "#a78a84"]])}
    ${lin("nypl", 75, 0, 125, 0, [[0, "#77595a"], [0.55, "#94746a"], [1, "#b8937e"]])}${lin("nypr", 1075, 0, 1125, 0, [[0, "#b8937e"], [0.45, "#94746a"], [1, "#77595a"]])}</defs>
  <g clip-path="url(#nyw)">
    ${sky}${rules}${glows}${fires}${comet(1006, 300, 246, -9)}
    ${town}
    ${farWater}${line(ripples, "#5c5880", 1.1, 0.32)}${farShine}${quayShine}${boat}
    ${nearWater}${line(swell, "#23264c", 1.2, 0.35)}${fill(box(X0, NW, W, 7), INK, 0.3)}${nearShine}
    ${beam}${deck}
    ${mooring(100, -1)}${mooring(1100, 1)}${post(100)}${post(1100)}
  </g>`;
}
