/**
 * The Bookshelf, drawn again on its own geometry. Every big outline is where the shipped face (the
 * Bookshelf the game had before this one replaced it, 2026-11-28) has it: the shelf overhead with
 * its row of books and the globe, the empty shelf the word stands on, the row below, and the
 * colours. What changed is how each thing is drawn.
 *
 * Two rulings of the owner's stand: "no books behind the word" and "zero books on the middle
 * shelf". The word's own shelf is empty; behind it is a plain panelled back with a soft light.
 *
 * - The books are bound, not striped: raised bands with a blank label and a tooled ornament in each
 *   compartment, cloth with a paper label, gilt-ruled spines, thin ones, a set of matching volumes.
 *   Nothing on a spine sits at a fixed distance from the shelf, so no stripe runs along the row.
 *   One book leans on its neighbour, three lie flat in a stack, a brass bookend closes the row.
 *   A label is always blank: never lettering.
 * - The globe has its meridian ring, its graticule drawn by projection, land as tone, ruled shading
 *   on one side, and a turned stand.
 * - Both shelves have a moulded front: a lit fillet, a bead and reel, a shaded cove.
 * - The lower row is quiet: it is mostly under the ribbon, and in the shadow of the word's shelf.
 *   A book there has one mark (a dark blank label, two raised bands, or a pair of rules), no tool.
 *
 * Three seeded streams (the upper row, the shelf's grain, the lower row), so a change to one never
 * reshuffles the others. The upper row's ORDER is composed (where the stack, the leaning books,
 * and the bookend stand); its sizes, colours, and tooling are drawn from the stream, and the
 * bindings are dealt in turn so each kind shows.
 *
 * Moved against the shipped face: the globe's centre is 4 units higher and its ball 4 units
 * smaller (r 42 in a ring that reaches r 54.7; the shipped ball was r 46 in an arc at r 64), so
 * a turned stand fits under it.
 *
 * The case's sides are 116 deep, where they were 44 (the owner, 2026-12-05: 200 and then 160 were
 * "way too deep", and he asked for "shallower still" with the back wall as it was). At 44 the shelf
 * overhead's underside and the word's shelf ran to two vanishing points; now everything that runs
 * back (the underside, the side walls and their grain, the shelf's edges and boards) runs to one,
 * (600, 245.1). 116 is as shallow as one point allows: the underside's depth and the shelf top's
 * add up to 270 x 116 / 558 (56 units), so the shelf top is 48 deep (its back edge 8 units forward,
 * still clear of the shoes, whose tops are at y 435) and the underside 8. The back runs from x 158
 * to 1042: the two narrow panels that stood at its ends are behind the side walls, and the wide
 * panel is where it was (x 170 to 1030), its frame just inside each corner.
 *
 * The two rows of books run to that point too (the owner, 2026-12-23: "the top and bottom items/books
 * aren't perspective-correct"; they were flat fronts). The books, their order, sizes, and colours are
 * as they were. Overhead, seen from below: a book taller than the one nearer the middle shows its
 * cover over it, the leaning books and the stack show a side, the case's walls go on up, and the
 * globe stands a little behind the shelf's edge, clear of the leaning book. Underneath, seen from
 * above: every book shows its pages between its boards, running back under the shelf. A line across
 * a round spine bows up over the eye's height and down under it (`bowOf`).
 *
 * The row overhead is about a fifth taller than it was, and the globe a little more (the owner,
 * 2026-12-23: "so some of the items extend beyond the top of the frame, including the top of the
 * globe"). The frame cuts the tallest books and the globe's top; every other top stands well clear
 * of it (`tall`). And both rows are "pushed back" from the shelves' front edges (the same day), each
 * book by its own amount (`BACK`), so the case's side shows in front of each end book, and a book
 * that stands farther out than the one nearer the middle shows a little of its cover.
 */
import { hatch, n1, rng } from "../engrave";
import { FEET_Y, WINDOW as WIN } from "../looks";
import { X0, X1, Y0, Y1, clip, lightPool, mix } from "../faceParts";
import { beadReel } from "../kit";

const W = 1200;
const INK = "#2f221a";
const PAPER = "#efe6d2";
const WOOD = "#c9a473";
const WOOD_TOP = "#dbbf93";
const WOOD_DEEP = "#a5855a";
const SIDE = "#d9ccae";
const SEA = "#d5e2da";
const CREAM = "#e6dcc4";
/** gilt tooling on a spine */
const PALE = "#f3e6c0";
const TONES = ["#9d6159", "#63826f", "#566b8a", "#c8a85e", CREAM, "#75607a", "#b28556"];
// the Stage's golds, for the two brass things: the globe's ring and the bookend
const GOLD = "#c9a65c";
const GOLD_LITE = "#ecd9a0";

/** Where the front of the word's shelf is, its back edge, and how much narrower the case's back is
 * than its front, each side (the side walls' width). See `VY`. */
const YF = FEET_Y + 26;
const YB = FEET_Y - 22;
const SIDE_W = 116;
/** The eye: everything that runs back runs to (EX, VY). Worked out from the side walls' width and the
 * word's shelf, (600, 245.1): the row overhead is seen from below, and the row underneath from above. */
const EX = W / 2;
const VY = YF - ((YF - YB) * (EX - X0)) / SIDE_W;
/** How far the eye is from the case's front, in the card's units. It makes the case 158 deep, about
 * one and a half books, and turns the globe 13 degrees from below, which is how it is drawn. */
const EYE = 600;
/** The point a depth of `z` behind (x, y) on the case's front. */
const deep = (x: number, y: number, z: number): [number, number] => {
  const k = EYE / (EYE + z);
  return [EX + (x - EX) * k, VY + (y - VY) * k];
};
const poly = (ps: readonly (readonly [number, number])[]) => `M${ps.map(([x, y]) => `${n1(x)} ${n1(y)}`).join("L")}Z`;
/** A spine is round, so its middle is nearer than its edges: a level line across it bows away from
 * the eye's height, up over the eye and down under it, by this much at height y. */
const bowOf = (w: number, y: number) => (Math.min(w * 0.2, 9) * (y - VY)) / EYE;

/** Level lines, boxes, and places across a spine from x to x + w, bowed as `bow` says at each height. */
function across(x: number, w: number, bow: (y: number) => number) {
  const f = (xa: number, y: number) => y + 4 * bow(y) * ((xa - x) / w) * (1 - (xa - x) / w);
  // the piece of the bow between two places is a curve of the same kind
  const to = (xa: number, xb: number, y: number) =>
    `Q${n1((xa + xb) / 2)} ${n1(f(xa, y) + 4 * bow(y) * (1 - (2 * (xa - x)) / w) * ((xb - xa) / (2 * w)))} ${n1(xb)} ${n1(f(xb, y))}`;
  const H = (xa: number, xb: number, y: number) => `M${n1(xa)} ${n1(f(xa, y))}${to(xa, xb, y)}`;
  const box = (xa: number, ya: number, xb: number, yb: number) => `${H(xa, xb, ya)}L${n1(xb)} ${n1(f(xb, yb))}${to(xb, xa, yb)}Z`;
  return { f, H, box };
}

/** The cover of a book that faces the middle of the case: the front edge from (xa, ya) down to
 * (xb, yb), run back `z`. The light is from the left, so a cover that faces right is in shade. */
function cover(xa: number, ya: number, xb: number, yb: number, z: number, fill: string, shaded: boolean): string {
  const d = poly([[xa, ya], deep(xa, ya, z), deep(xb, yb, z), [xb, yb]]);
  const cut = (t: number, z0: number, z1: number) => {
    const [x, y] = [xa + (xb - xa) * t, ya + (yb - ya) * t];
    const [p, q] = [deep(x, y, z0), deep(x, y, z1)];
    return `M${n1(p[0])} ${n1(p[1])}L${n1(q[0])} ${n1(q[1])}`;
  };
  let lines = "";
  for (let t = 0.035; t < 1; t += shaded ? 0.035 : 0.07) lines += cut(t, 9, z - 1);
  const [j0, j1] = [deep(xa, ya, 8), deep(xb, yb, 8)];
  return `<path d="${d}" fill="${mix(fill, INK, shaded ? 0.3 : 0.12)}"/><path d="${lines}" fill="none" stroke="${INK}" stroke-width="0.9" stroke-opacity="${shaded ? 0.34 : 0.22}"/>
    <path d="M${n1(j0[0])} ${n1(j0[1])}L${n1(j1[0])} ${n1(j1[1])}" fill="none" stroke="${INK}" stroke-width="1" stroke-opacity="0.5"/><path d="${d}" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
}

const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;
const use = (id: string, x: number, y: number, fill: string, k = 1) =>
  `<use href="#${id}" xlink:href="#${id}" ${k === 1 ? `x="${n1(x)}" y="${n1(y)}"` : `transform="translate(${n1(x)} ${n1(y)}) scale(${k})"`} fill="${fill}"/>`;

/** The small tools a binder stamps on a spine, each drawn once about (0, 0) and placed with `use`. */
function tools(): string {
  // a rosette: six pointed petals about a bead
  let ros = dot(0, 0, 1.1);
  const at = (r: number, deg: number) => `${n1(r * Math.cos((deg * Math.PI) / 180))} ${n1(r * Math.sin((deg * Math.PI) / 180))}`;
  for (let a = 30; a < 390; a += 60) ros += `M${at(1.9, a)}Q${at(4, a + 27)} ${at(6.2, a)}Q${at(4, a - 27)} ${at(1.9, a)}Z`;
  let fle = dot(0, 0, 1.2);
  for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) fle += `M${a * 1.6} ${b * 1.6}Q${n1(a * 4 + b * 2.4)} ${n1(b * 4 + a * 2.4)} ${a * 6.6} ${b * 6.6}Q${n1(a * 4 - b * 2.4)} ${n1(b * 4 - a * 2.4)} ${a * 1.6} ${b * 1.6}Z`;
  const loz = `M0 -6.4L4.4 0L0 6.4L-4.4 0ZM0 -3.9L-2.6 0L0 3.9L2.6 0Z${dot(0, 0, 1.1)}`;
  const star = `M0 -6L1.3 -1.3L6 0L1.3 1.3L0 6L-1.3 1.3L-6 0L-1.3 -1.3Z`;
  return `<path id="t0" d="${ros}"/><path id="t1" d="${loz}"/><path id="t2" d="${fle}"/><path id="t3" d="${star}"/>`;
}

type Kind = "band" | "cloth" | "gilt" | "thin";
interface Vol {
  w: number;
  h: number;
  fill: string;
  kind: Kind;
  /** raised bands */
  n: number;
  /** which tool */
  orn: number;
  /** 0 no label, 1 a dark one, 2 a pale one */
  label: number;
  /** how much of the spine is in shadow */
  shade: number;
  a: number;
  b: number;
}

/** How deep a book is, from its spine to its fore edge, as a share of its height. */
const DEEP = 0.74;

/** The row overhead: how much taller its things are than their draws, and how much larger the globe is. */
const TALL = 1.22;
const GLOBE = 1.28;
/** How far back from its shelf's front edge each book of a row stands, taken in turn. */
const BACK = [22, 18, 25, 20, 27, 19, 24];
const nearer = (z: number) => EYE / (EYE + z);
/** A thing drawn at the case's front, set back by `z`: smaller, about the vanishing point. */
const setBack = (z: number, svg: string) => `<g transform="translate(${n1(EX * (1 - nearer(z)))} ${n1(VY * (1 - nearer(z)))}) scale(${Math.round(nearer(z) * 1e4) / 1e4})">${svg}</g>`;
/** A drawn height made taller, for a book overhead that stands `z` back. The frame cuts a book with its
 * cap out of sight (its top over y 34), or its top stands well under the edge (y 50 or lower): none
 * ends just at the frame. */
const tall = (h: number, z: number) => {
  const [lo, hi] = [195, 211].map((d) => d / nearer(z) - (VY - 188));
  const [t, mid] = [h * TALL, (lo + hi) / 2];
  return t <= lo || t >= hi ? t : t < mid ? lo - (mid - t) : hi;
};
/** A drawing made `k` times larger about (x, y), its ink lines as fine as they were (a line over 3 wide
 * is a part of the thing, and grows with it). */
const larger = (svg: string, x: number, y: number, k: number) =>
  `<g transform="translate(${n1(x)} ${n1(y)}) scale(${k}) translate(${n1(-x)} ${n1(-y)})">${svg.replace(/stroke-width="([\d.]+)"/g, (all, v) => (Number(v) > 3 ? all : `stroke-width="${Math.round((Number(v) / k) * 100) / 100}"`))}</g>`;

const DECK: Kind[] = ["band", "cloth", "gilt", "band", "cloth", "band", "gilt", "cloth"];
function pick(L: () => number, lo: number, hi: number, not: string, deal?: () => number): Vol {
  const w = L() < 0.24 ? 17 + Math.floor(L() * 8) : 27 + Math.floor(L() * 27);
  const h = lo + L() * (hi - lo);
  let fill = not;
  while (fill === not) fill = TONES[Math.floor(L() * TONES.length)];
  const k = L();
  const kind: Kind = w < 26 ? "thin" : deal ? DECK[deal() % DECK.length] : k < 0.44 ? "band" : k < 0.74 ? "cloth" : "gilt";
  return { w, h, fill, kind, n: 3 + Math.floor(L() * 3), orn: Math.floor(L() * 5), label: Math.floor(L() * 3), shade: 0.24 + L() * 0.2, a: L(), b: L() };
}

/** Upright volumes that fill x0 to x1 exactly. Now and then two or three of them are one set. */
function volumes(L: () => number, deal: () => number, x0: number, x1: number, lo: number, hi: number): Vol[] {
  const out: Vol[] = [];
  let sum = 0;
  let last = "";
  const GAP = 1.2;
  while (sum < x1 - x0 - 24) {
    const v = pick(L, lo, hi, last, deal);
    const set = v.w >= 27 && v.w <= 40 && L() < 0.22 ? 2 + Math.floor(L() * 2) : 1;
    for (let i = 0; i < set && sum < x1 - x0 - 24; i++) {
      out.push({ ...v });
      sum += v.w + GAP;
    }
    last = v.fill;
  }
  const k = (x1 - x0 - GAP * (out.length - 1)) / (sum - GAP * out.length);
  for (const v of out) v.w *= k;
  return out;
}

/** One volume, spine to us, standing on `base` with its left edge at x. `bow` is how far a level line
 * across its spine bows at each height (a book that leans or lies is drawn upright and then turned). */
function volume(v: Vol, x: number, base: number, bow = (yy: number) => bowOf(v.w, yy)): string {
  const { w, h, fill } = v;
  const y = base - h;
  const vellum = fill === CREAM;
  const tool = vellum ? INK : PALE;
  const toolOp = vellum ? 0.62 : 0.9;
  const c = Math.min(4, w * 0.18);
  const { f, H, box } = across(x, w, bow);
  const head = `V${n1(y + c)}Q${n1(x)} ${n1(y)} ${n1(x + c)} ${n1(y)}Q${n1(x + w / 2)} ${n1(y + 2 * bow(y))} ${n1(x + w - c)} ${n1(y)}Q${n1(x + w)} ${n1(y)} ${n1(x + w)} ${n1(y + c)}`;
  const body = `M${n1(x)} ${n1(base)}${head}V${n1(base)}Z`;
  const capY = y + 5.6;
  const cap = `M${n1(x)} ${n1(capY)}${head}V${n1(capY)}Q${n1(x + w / 2)} ${n1(capY + 2 * bow(capY))} ${n1(x)} ${n1(capY)}Z`;
  let fine = H(x, x + w, capY); // thin ink lines
  let firm = ""; // the shadow under a raised band
  let rules = ""; // gilt lines
  let stamps = ""; // gilt tools
  let raised = ""; // the raised bands
  let label = "";
  let under = "";
  // a line of beads across the spine
  const beads = (yy: number) => {
    const count = Math.max(3, Math.round((w - 9) / 4.3));
    let d = "";
    for (let i = 0; i < count; i++) d += dot(x + 4.5 + ((w - 9) * i) / (count - 1), f(x + 4.5 + ((w - 9) * i) / (count - 1), yy), 1);
    return `<path d="${d}" fill="${tool}" opacity="${toolOp}"/>`;
  };
  // the headband: the striped silk under the cap, following its curve
  let silk = "";
  if (w >= 22) {
    const count = Math.floor((w - 5) / 3);
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count;
      silk += `M${n1(x + 2.5 + (w - 5) * u)} ${n1(f(x + 2.5 + (w - 5) * u, y) + 1.7)}v2.5`;
    }
  }
  const stamp = (cy: number, k = 1) => (v.orn === 4 ? beads(cy) : use(`t${v.orn}`, x + w / 2, f(x + w / 2, cy), tool, k));
  const plate = (ly: number, lh: number, inset: number) => {
    const fillL = vellum ? (v.label === 1 ? "#63826f" : "#9d6159") : v.label === 1 ? mix(fill, INK, 0.44) : CREAM;
    const line = fillL === CREAM ? INK : PALE;
    return `<path d="${box(x + inset, ly, x + w - inset, ly + lh)}" fill="${fillL}" stroke="${INK}" stroke-width="1"/><path d="${box(x + inset + 2.2, ly + 2.2, x + w - inset - 2.2, ly + lh - 2.2)}" fill="none" stroke="${line}" stroke-width="0.9" opacity="0.7"/>`;
  };

  if (v.kind === "band") {
    const n = h < 104 ? Math.min(v.n, 4) : v.n;
    const ys = Array.from({ length: n }, (_, k) => y + (h * (k + 1.15)) / (n + 1.35));
    const fillets = n <= 4 && v.a < 0.5; // a gilt line each side of a band
    const framed = v.b < 0.34; // a gilt frame in each compartment, in place of a tool
    for (const yk of ys) {
      raised += box(x + 1, yk - 2.1, x + w - 1, yk + 2.1);
      fine += H(x, x + w, yk - 2.1);
      firm += H(x + 0.6, x + w - 0.6, yk + 2.3);
      if (fillets) rules += H(x + 3, x + w - 3, yk - 5) + H(x + 3, x + w - 3, yk + 5.2);
    }
    for (let i = 0; i <= n; i++) {
      const c0 = i ? ys[i - 1] + 2.3 : y + 7;
      const c1 = i < n ? ys[i] - 2.1 : base - 2;
      const ch = c1 - c0;
      const pad = fillets ? 5.4 : 3;
      if (v.label && ch >= 15 && (i === 1 || (i === 3 && n >= 4 && v.label === 2 && v.a > 0.55))) label += plate(c0 + pad - 0.4, ch - pad * 2 + 0.8, 3.4);
      else if (framed && ch >= 13 && i < n) rules += box(x + 3.6, c0 + pad, x + w - 3.6, c1 - pad);
      else if (!framed && ch >= 17) stamps += stamp((c0 + c1) / 2);
    }
  } else if (v.kind === "cloth") {
    under = `<path d="${body}" fill="url(#cl)"/>`;
    const ly = y + h * (0.15 + 0.1 * v.a);
    label = plate(ly, 14 + 12 * v.b, 3.8);
    const yt = y + h * 0.075 + 6;
    const yl = base - h * (0.07 + 0.06 * v.a);
    fine += H(x, x + w, yt) + H(x, x + w, yt + 2.6) + H(x, x + w, yl) + H(x, x + w, yl - 2.6);
    if (v.orn < 4 && w >= 30) stamps += stamp(y + h * (0.62 + 0.1 * v.b));
  } else if (v.kind === "gilt") {
    const [fx0, fx1, fy0, fy1] = [x + 3.8, x + w - 3.8, y + 10.5, base - 5 - h * 0.05];
    const [ya, yb] = [fy0 + (fy1 - fy0) * (0.25 + 0.06 * v.a), fy0 + (fy1 - fy0) * (0.75 - 0.06 * v.a)];
    rules += box(fx0, fy0, fx1, fy1) + H(fx0, fx1, ya) + H(fx0, fx1, ya + 3) + H(fx0, fx1, yb) + H(fx0, fx1, yb - 3);
    stamps += stamp((ya + yb) / 2 + 1.5, v.orn === 4 ? 1 : 1.45) + beads((fy0 + ya) / 2) + beads((yb + fy1) / 2);
  } else {
    const k = 2 + Math.floor(v.a * 3);
    for (let i = 0; i < k; i++) rules += H(x + 2.6, x + w - 2.6, y + h * (0.13 + (0.76 * (i + v.b * 0.5)) / k));
    if (v.label === 1) label = plate(y + h * (0.2 + 0.1 * v.b), 13 + 9 * v.a, 2.6);
    else if (v.orn < 2) stamps += `<path d="${dot(x + w / 2, f(x + w / 2, y + h * (0.42 + 0.2 * v.b)), 1.7)}" fill="${tool}" opacity="${toolOp}"/>`;
  }
  const s = v.shade;
  return `<path d="${body}" fill="${fill}"/>${under}<path d="${cap}" fill="${mix(fill, INK, 0.22)}"/>${silk ? `<path d="${silk}" fill="none" stroke="${tool}" stroke-width="0.9" opacity="${vellum ? 0.4 : 0.55}"/>` : ""}
    ${raised ? `<path d="${raised}" fill="${mix(fill, "#ffffff", 0.22)}"/><path d="${firm}" fill="none" stroke="${INK}" stroke-width="1.5" opacity="0.75"/>` : ""}${label}
    ${rules ? `<path d="${rules}" fill="none" stroke="${tool}" stroke-width="1.2" opacity="${toolOp}"/>` : ""}${stamps.replace(/(<use [^>]*)\/>/g, `$1 opacity="${toolOp}"/>`)}
    <rect x="${n1(x + w * (1 - s))}" y="${n1(y + c + 1)}" width="${n1(w * s - 1.1)}" height="${n1(h - c - 1)}" fill="url(#bh)"/><rect x="${n1(x + w * (1 - s * 0.45))}" y="${n1(y + c + 1)}" width="${n1(w * s * 0.45 - 1.1)}" height="${n1(h - c - 1)}" fill="url(#bd)"/>
    <path d="M${n1(x + w * 0.2)} ${n1(y + c + 5)}V${n1(base - 3)}" stroke="${mix(fill, "#ffffff", 0.55)}" stroke-width="${n1(Math.min(2, w * 0.06))}" opacity="0.55" fill="none"/>
    <path d="${fine}" fill="none" stroke="${INK}" stroke-width="1.1" opacity="0.7"/><path d="${body}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
}

export function bookshelf(): string {
  const L = rng(11); // the upper row's layout
  const G = rng(5); // the shelf's grain
  const Q = rng(23); // the lower row
  const topY = 188; // the shelf overhead: its top, where the books stand
  const yb = YB; // the word's shelf: its back edge (8 units forward of where it was, for one vanishing point)
  const yf = YF; // and its front edge
  // ONE vanishing point for everything that runs back into the case (the owner, 2026-12-05: the
  // shelf overhead's underside and the word's shelf top are parallel planes, and they ran to two
  // points). It is worked out from the side walls' width, `d`, and the word's shelf: (600, 245.1),
  // under the underside and over the shelf top, so one is seen from below and the other from above.
  const d = SIDE_W;
  /** The height at x of the receding line that leaves the case's front (x = X0) at height y0. */
  const toV = (y0: number, x: number) => y0 + ((x - X0) * (VY - y0)) / (W / 2 - X0);
  // What is ON the back is drawn smaller than it was: the back is farther off (0.79 of the front's
  // size, where it was drawn at 0.92), and so its rail and the shadow on it are 0.86 of what they were.
  const far = (1 - d / (W / 2 - X0)) / 0.92;

  // ---- The upper row. Left to right: a run, a book leaning on it, three lying flat, a longer run
  // closed by a bookend, the globe, and at the far end a book leaning on a thick one.
  // Each thing is drawn from the ends of the row inward: the eye is over the middle, so a book hides
  // part of the one outside it, and shows its own cover only over a shorter neighbour nearer the middle.
  const row: { at: number; svg: string }[] = [];
  // `zs` is how far back each stands; matching volumes stand together
  const depths = (vs: Vol[], from: number) => {
    const zs: number[] = [];
    for (const [i, v] of vs.entries()) zs.push(i && vs[i - 1].fill === v.fill ? zs[i - 1] : BACK[(from + i) % BACK.length]);
    return zs;
  };
  const stand = (vs: Vol[], x0: number, zs: number[]) => {
    let x = x0;
    for (const [i, v] of vs.entries()) {
      const right = x + v.w < EX; // the cover that faces the middle
      const xe = right ? x + v.w : x;
      const j = right ? i + 1 : i - 1; // the one nearer the middle hides the cover, if it is as tall and as far out
      const seen = (right || x > EX) && !(vs[j]?.h >= v.h && zs[j] <= zs[i]);
      row.push({ at: x + v.w / 2, svg: setBack(zs[i], (seen ? cover(xe, topY - v.h + 2, xe, topY, v.h * DEEP, v.fill, right) : "") + volume(v, x, topY)) });
      x += v.w + 1.2;
    }
  };
  let dealt = 0;
  const deal = () => dealt++;
  const runA = volumes(L, deal, X0 + 8, 296, 92, 138);
  runA[runA.length - 1].h = Math.max(runA[runA.length - 1].h, 130);
  const zA = depths(runA, 0);
  const zLean = zA[zA.length - 1];
  for (const [i, v] of runA.entries()) v.h = tall(v.h, zA[i]);
  // The end books stand against the case's sides, which show in front of them. Only the end book
  // widens, so every other book keeps its draw.
  runA[0].w += 7.4;
  stand(runA, X0 + 0.6, zA);
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const leanA: Vol = { ...pick(L, 114, 120, runA[runA.length - 1].fill), w: 30, kind: "cloth", label: 2 };
  leanA.h = 141; // its corner covers the edge of the cover behind it
  // a leaning book: upright at (0, 0), then turned about its foot. (lx, ly) is a point of it on the card.
  const leaning = (v: Vol, foot: number, x: number, deg: number, edge: number, z: number) => {
    const on = (lx: number, ly: number): [number, number] => [foot + lx * Math.cos(rad(deg)) - ly * Math.sin(rad(deg)), topY + lx * Math.sin(rad(deg)) + ly * Math.cos(rad(deg))];
    const [a, b] = [on(edge, 2 - v.h), on(edge, 0)];
    row.push({ at: on(x + v.w / 2, 0)[0], svg: setBack(z, `${cover(...a, ...b, v.h * DEEP, v.fill, edge > x)}<g transform="translate(${n1(foot)} ${topY}) rotate(${deg})">${volume(v, x, 0, (y) => bowOf(v.w, topY + y))}</g>`) });
  };
  leaning(leanA, 297.4 + leanA.h * Math.sin(rad(9.5)), 0, -9.5, leanA.w, zLean);
  // the stack: each lies on its side, its head to the right
  let sy = topY;
  let prev = leanA.fill;
  for (const [len, thin, off, kind, zs] of [[128, 30, 0, "band", 16], [116, 23, 5, "cloth", 24], [101, 19, 13, "band", 19]] as const) {
    const thick = thin * TALL;
    const v: Vol = { ...pick(L, len, len, prev), w: thick, kind, n: 4, label: kind === "cloth" ? 2 : 1, b: 0.7, orn: thin > 25 ? 4 : 1 };
    prev = v.fill;
    sy -= thick + 0.6;
    // its head, toward the middle: the boards over and under the pages
    const xh = 356 + off + len;
    const z = 84;
    const end = (y0: number, y1: number) => poly([[xh - 2, y0], deep(xh - 2, y0, z), deep(xh - 2, y1, z), [xh - 2, y1]]);
    const head = `<path d="${end(sy, sy + thick)}" fill="${mix(v.fill, INK, 0.3)}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><path d="${end(sy + 3, sy + thick - 3)}" fill="${mix(CREAM, INK, 0.16)}" stroke="${INK}" stroke-width="0.9"/>`;
    // lying down, "down the spine" is to the left, so its bands bow to the left, away from the middle
    row.push({ at: 420 + sy / 1000, svg: setBack(zs, `${head}<g transform="translate(${356 + off} ${n1(sy)}) rotate(90)">${volume(v, 0, 0, (y) => (Math.min(v.w * 0.2, 9) * (EX - (356 + off) + y)) / EYE)}</g>`) });
  }
  const bEnd = 888;
  const runB = volumes(L, deal, 490, bEnd, 90, 138);
  const zB = depths(runB, 3);
  stand(runB.map((v, i) => ({ ...v, h: tall(v.h, zB[i]) })), 490, zB);
  // the bookend: an upright against the last book, a foot along the shelf, a scrolled bracket between
  const bx = bEnd + 1.5;
  const by = topY;
  const fin = `M${bx} ${by}V${by - 62}a2.9 2.9 0 0 1 5.8 0C${bx + 9} ${by - 38} ${bx + 16} ${by - 21} ${bx + 30} ${by - 17.5}C${bx + 38} ${by - 16} ${bx + 42} ${by - 11} ${bx + 42} ${by - 5.5}V${by}Z`;
  const bookend = `<path d="${fin}" fill="${GOLD}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="${fin}" fill="url(#gh)"/>
    <path d="M${bx + 5.8} ${by - 60}V${by - 5.5}H${bx + 42}" fill="none" stroke="${INK}" stroke-width="1.2" opacity="0.75"/>
    <path d="M${bx + 5.8} ${by - 46}C${bx + 10} ${by - 30} ${bx + 15} ${by - 15} ${bx + 31} ${by - 12}" fill="none" stroke="${GOLD_LITE}" stroke-width="1.6" opacity="0.9"/>
    <path d="M${bx + 9.4} ${by - 34}C${bx + 12} ${by - 22} ${bx + 17} ${by - 12.5} ${bx + 30} ${by - 9.6}" fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.55"/>
    <circle cx="${bx + 13.6}" cy="${by - 12.6}" r="3.4" fill="${mix(PAPER, INK, 0.26)}" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="${bx + 2.9}" cy="${by - 68.5}" r="4.2" fill="${GOLD}" stroke="${INK}" stroke-width="1.6"/><path d="M${bx + 0.9} ${by - 70}a2.6 2.6 0 0 1 2.4 -1.6" fill="none" stroke="${GOLD_LITE}" stroke-width="1.3" stroke-linecap="round"/>`;
  // the far end: a book leaning on a thick one
  const leanB: Vol = { ...pick(L, 102, 106, ""), w: 22, kind: "thin" };
  const zEnd = 24;
  leanB.h = tall(leanB.h, zEnd);
  const pxB = 1075 + leanB.w * Math.cos(rad(8));
  const xN = pxB + leanB.h * Math.sin(rad(8)) + 1;
  leaning(leanB, pxB, -leanB.w, 8, -leanB.w, zEnd);
  const endB = pick(L, 126, 130, leanB.fill);
  stand([{ ...endB, h: tall(endB.h, zEnd), w: X1 - 0.6 - xN, kind: "band", n: 5, label: 1 }], xN, [zEnd]);
  // the globe's middle stands farther back than the books' spines, since its foot is round
  const [sx, sy2] = deep(1004, topY, 36);
  const upper = row.sort((a, b) => Math.abs(b.at - EX) - Math.abs(a.at - EX)).map((t) => t.svg).join("");

  // ---- The globe: a ball in its meridian ring, on a turned stand. Seen from a little below, as
  // everything on this shelf is, so its parallels arch.
  const [gx, gy, R, RM] = [1004, 108, 42, 50];
  const [tilt, tip] = [rad(23.5), rad(-12)];
  const proj = (lon: number, lat: number): [number, number, number] => {
    const [p, l] = [rad(lat), rad(lon)];
    const [x, y, z] = [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)];
    const y2 = y * Math.cos(tip) - z * Math.sin(tip);
    return [gx + R * (x * Math.cos(tilt) + y2 * Math.sin(tilt)), gy + R * (x * Math.sin(tilt) - y2 * Math.cos(tilt)), y * Math.sin(tip) + z * Math.cos(tip)];
  };
  let grat = "";
  const trace = (pts: [number, number, number][]) => {
    let pen = false;
    for (const [x, y, z] of pts) {
      if (z > 0.03) grat += `${pen ? "L" : "M"}${n1(x)} ${n1(y)}`;
      pen = z > 0.03;
    }
  };
  for (const lon of [-60, -30, 0, 30, 60]) trace(Array.from({ length: 19 }, (_, i) => proj(lon, -90 + i * 10)));
  for (const lat of [-60, -30, 0, 30, 60]) trace(Array.from({ length: 19 }, (_, i) => proj(-90 + i * 10, lat)));
  const lands = [
    [[-56, 50], [-36, 60], [-12, 54], [-4, 38], [-14, 26], [-6, 12], [-20, 2], [-34, 12], [-48, 8], [-60, 24], [-66, 40]],
    [[16, 6], [34, 14], [48, 2], [44, -20], [32, -38], [20, -32], [12, -12]],
    [[28, 44], [46, 52], [58, 40], [42, 30]],
    [[-44, -24], [-28, -18], [-22, -36], [-36, -46], [-48, -38]],
  ];
  let land = "";
  for (const poly of lands) {
    const p = poly.map(([lo, la]) => proj(lo, la));
    const mid = (i: number) => [(p[i][0] + p[(i + 1) % p.length][0]) / 2, (p[i][1] + p[(i + 1) % p.length][1]) / 2];
    land += `M${n1(mid(p.length - 1)[0])} ${n1(mid(p.length - 1)[1])}`;
    for (let i = 0; i < p.length; i++) land += `Q${n1(p[i][0])} ${n1(p[i][1])} ${n1(mid(i)[0])} ${n1(mid(i)[1])}`;
    land += "Z";
  }
  const onR = (r: number, deg: number) => `${n1(gx + r * Math.cos(rad(deg)))} ${n1(gy + r * Math.sin(rad(deg)))}`;
  let shadeG = "";
  for (let k = 1; k <= 6; k++) shadeG += `M${onR(R - 2.9 * k, 45 - (64 - 8 * k))}A${n1(R - 2.9 * k)} ${n1(R - 2.9 * k)} 0 0 1 ${onR(R - 2.9 * k, 45 + (64 - 8 * k))}`;
  let grads = "";
  for (let a = 0; a < 360; a += 7.5) grads += `M${onR(RM - 2.6, a)}L${onR(a % 30 === 0 ? RM + 1.6 : RM - 0.4, a)}`;
  const [ux, uy] = [Math.sin(tilt), -Math.cos(tilt)]; // the axis, toward the north
  const sp = proj(0, -90);
  const stem = (s: 1 | -1) => `C${gx + s * 9.5} 172 ${gx + s * 9.5} 166.8 ${gx + s * 3.6} 165.5`;
  const standD = `M${gx - 3.6} 165.5C${gx - 9.5} 166.8 ${gx - 9.5} 172 ${gx - 3.4} 174H${gx - 6.8}V176.8H${gx - 5.6}C${gx - 7} 181.5 ${gx - 22} 179 ${gx - 27.5} 182.2H${gx - 30.5}V${topY}H${gx + 30.5}V182.2H${gx + 27.5}C${gx + 22} 179 ${gx + 7} 181.5 ${gx + 5.6} 176.8H${gx + 6.8}V174H${gx + 3.4}${stem(1)}Z`;
  const standShade = `M${gx + 1} 165.5V${topY}H${gx + 30.5}V182.2H${gx + 27.5}C${gx + 22} 179 ${gx + 7} 181.5 ${gx + 5.6} 176.8H${gx + 6.8}V174H${gx + 3.4}${stem(1)}Z`;
  const globe = `<path d="${standD}" fill="#b28556" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="${standShade}" fill="url(#bh)"/>
    <path d="M${gx - 6.8} 175.4H${gx + 6.8}M${gx - 27.5} 182.2H${gx + 27.5}" fill="none" stroke="${INK}" stroke-width="1" opacity="0.7"/>
    <circle cx="${gx}" cy="${gy}" r="${R}" fill="${SEA}" stroke="${INK}" stroke-width="2"/>
    <g clip-path="url(#gl)"><path d="${land}" fill="${CREAM}" stroke="${INK}" stroke-width="0.9" stroke-opacity="0.55"/><path d="${land}" fill="url(#gh)"/>
      <path d="${grat}" fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.42"/>
      <path d="${shadeG}" fill="none" stroke="${INK}" stroke-width="1" opacity="0.45"/></g>
    <path d="M${onR(R - 7, 208)}A${R - 7} ${R - 7} 0 0 1 ${onR(R - 7, 246)}" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.6"/>
    <path d="${dot(sp[0], sp[1], 1.6)}" fill="${INK}"/>
    <circle cx="${gx}" cy="${gy}" r="${RM}" fill="none" stroke="${INK}" stroke-width="9.4"/><circle cx="${gx}" cy="${gy}" r="${RM}" fill="none" stroke="${GOLD}" stroke-width="5.6"/>
    <path d="${grads}" fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.6"/>
    <path d="M${onR(RM + 1.4, 196)}A${RM + 1.4} ${RM + 1.4} 0 0 1 ${onR(RM + 1.4, 262)}" fill="none" stroke="${GOLD_LITE}" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="${n1(gx + ux * (RM + 8))}" cy="${n1(gy + uy * (RM + 8))}" r="3.6" fill="${GOLD}" stroke="${INK}" stroke-width="1.5"/><circle cx="${n1(gx - ux * (RM + 6.6))}" cy="${n1(gy - uy * (RM + 6.6))}" r="2.5" fill="${GOLD}" stroke="${INK}" stroke-width="1.4"/>
    <rect x="${gx - 7}" y="158.6" width="14" height="7.4" rx="2" fill="${GOLD}" stroke="${INK}" stroke-width="1.6"/>`;

  // ---- A shelf's front: a lit fillet, a bead and reel, a shaded cove.
  const front = (y: number, h: number, f: number, c: number, id: string) =>
    `<rect x="${X0}" y="${y}" width="${WIN.w}" height="${h}" fill="${WOOD}"/><rect x="${X0}" y="${y}" width="${WIN.w}" height="${f}" fill="${WOOD_TOP}"/>
    <rect x="${X0}" y="${y + f}" width="${WIN.w}" height="${n1(h - f - c)}" fill="url(#${id})"/>
    <rect x="${X0}" y="${n1(y + h - c)}" width="${WIN.w}" height="${c}" fill="${WOOD_DEEP}"/><rect x="${X0}" y="${n1(y + h - c)}" width="${WIN.w}" height="${c}" fill="url(#grain)"/>
    <path d="M${X0} ${y + f}H${X1}M${X0} ${n1(y + h - c)}H${X1}" stroke="${INK}" stroke-width="1.1" opacity="0.7"/>
    <rect x="${X0}" y="${y}" width="${WIN.w}" height="${h}" fill="none" stroke="${INK}" stroke-width="2.6"/>`;
  // the shelf overhead: we see its front and its underside, running back to the vanishing point
  const wy0 = n1(toV(topY + 18, X0 + d)); // the underside's back edge, and the top of the back
  const underD = `M${X0} ${topY + 18}H${X1}L${X1 - d} ${wy0}H${X0 + d}Z`;
  const over = `<path d="${underD}" fill="${WOOD_DEEP}" stroke="${INK}" stroke-width="2"/><path d="${underD}" fill="url(#grain)"/><path d="${underD}" fill="url(#deep)"/>${front(topY, 18, 3.5, 4.5, "br1")}`;

  // ---- The back of the case behind the word: a rail, the wide plain panel under it, and a soft light.
  // The panel is where it was: its two lines at the left (x 170 and 174.7, and their mirror) are
  // outside the word's quiet zone (x 180 to 1020), and the narrow panels that stood beside it are
  // behind the side walls. Its top (y 234.8) is above the letters' eyes.
  const [wx0, wx1, wh] = [X0 + d, X1 - d, n1(yb - wy0)];
  const [pa, pb, pt, inset] = [170, 1030, n1(wy0 + 24 * far), n1(5.5 * far)];
  const panels = `<rect x="${pa}" y="${pt}" width="${pb - pa}" height="${wh}" fill="${mix(PAPER, "#ffffff", 0.1)}"/><rect x="${pa}" y="${pt}" width="${pb - pa}" height="${n1(12 * far)}" fill="url(#rec)"/>
      <rect x="${pa}" y="${pt}" width="${pb - pa}" height="${wh}" fill="none" stroke="${INK}" stroke-width="1.4" opacity="0.6"/><rect x="${pa + inset}" y="${n1(pt + inset)}" width="${n1(pb - pa - inset * 2)}" height="${wh}" fill="none" stroke="${INK}" stroke-width="1" opacity="0.3"/>`;
  const back = `<rect x="${wx0}" y="${wy0}" width="${wx1 - wx0}" height="${wh}" fill="${PAPER}"/><rect x="${wx0}" y="${wy0}" width="${wx1 - wx0}" height="${wh}" fill="url(#rail)"/>
    ${panels}<rect x="${wx0}" y="${wy0}" width="${wx1 - wx0}" height="${n1(54 * far)}" fill="url(#cast)"/>
    <rect x="${wx0}" y="${wy0}" width="${wx1 - wx0}" height="${wh}" fill="url(#wglow)"/>`;

  // ---- The case's inner sides, running back to its wall: their grain runs with them, to the
  // vanishing point (a line that leaves the front a share of the way down meets the back the same
  // share of the way down, because the back is the front made smaller about that point).
  let fan = "";
  for (let k = 1; k < 17; k++) fan += `M${X0} ${n1(topY + 18 + (k / 17) * (yf - topY - 18))}L${X0 + d} ${n1(wy0 + (k / 17) * (yb - wy0))}`;
  const sideD = `M${X0} ${topY + 18}L${X0 + d} ${wy0}V${yb}L${X0} ${yf}Z`;
  const sideWall = `<path d="${sideD}" fill="${SIDE}" stroke="${INK}" stroke-width="2"/><path d="${fan}" fill="none" stroke="${INK}" stroke-width="1" opacity="0.3"/><path d="${sideD}" fill="url(#corner)"/>`;

  // The same two walls go on above the shelf overhead and below the word's shelf, with the same grain.
  const wallAt = (y0: number, y1: number, k0: number, k1: number, step: number) => {
    const w = poly([[X0, y0], [X0 + d, toV(y0, X0 + d)], [X0 + d, toV(y1, X0 + d)], [X0, y1]]);
    let g = "";
    for (let k = k0; k < k1; k++) g += `M${X0} ${n1(y0 + k * step)}L${X0 + d} ${n1(toV(y0 + k * step, X0 + d))}`;
    return `<path d="${w}" fill="${SIDE}" stroke="${INK}" stroke-width="2"/><path d="${g}" fill="none" stroke="${INK}" stroke-width="1" stroke-opacity="0.3"/><path d="${w}" fill="url(#corner)"/>`;
  };
  const gap = (yf - topY - 18) / 17;
  const wallsUp = wallAt(topY - 14 * gap, topY, 1, 14, gap);
  const wallsLow = wallAt(yf + 26, yf + 26 + 9 * gap, 1, 9, gap);
  const both = (w: string) => `${w}<g transform="translate(${W} 0) scale(-1 1)">${w}</g>`;

  // ---- The word's shelf: its top, seen from above, with boards and grain running to the back.
  let seams = "";
  let grain = "";
  const run = (t: number, f0: number, f1: number) => {
    const [xa, xb] = [X0 + d + t * (WIN.w - 2 * d), X0 + t * WIN.w];
    return `M${n1(xa + (xb - xa) * f0)} ${n1(yb + (yf - yb) * f0)}L${n1(xa + (xb - xa) * f1)} ${n1(yb + (yf - yb) * f1)}`;
  };
  for (let k = 0; k < 12; k++) {
    if (k) seams += run(k / 12, 0, 1);
    for (const f of [0.3, 0.68]) {
      const a = G() * 0.5;
      grain += run((k + f + (G() - 0.5) * 0.12) / 12, a, Math.min(1, a + 0.35 + G() * 0.5));
    }
  }
  const topD = `M${X0 + d} ${yb}H${X1 - d}L${X1} ${yf}H${X0}Z`;
  const shelf = `<path d="${topD}" fill="${WOOD_TOP}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="${seams}" stroke="${INK}" stroke-width="1" opacity="0.3" fill="none"/><path d="${grain}" stroke="${INK}" stroke-width="0.9" opacity="0.16" fill="none"/>
    <path d="${topD}" fill="url(#lit)"/><path d="${topD}" fill="url(#pool)"/>
    ${front(yf, 26, 5.5, 8, "br2")}`;

  // ---- The row below: quiet. It is in the shelf's shadow, and the ribbon covers its middle.
  // We look down on it, so every book shows its top: two boards with the pages between, running back
  // under the shelf. Drawn from the ends inward, as the row overhead is.
  const under: { at: number; h: number; z: number; side: string; svg: string }[] = [];
  let cur = X0 + 8;
  let was = "";
  const lowBase = Y1 + 78; // the tallest one's top still shows under the shelf's front
  const low = Y1 + 34; // where they are cut, under the frame
  while (cur < X1 - 26) {
    const w0 = Math.min(X1 - 6 - cur, 22 + Math.floor(Q() * 34));
    // the end books reach the case's sides; the draws (and so every book) stay as they were. The last
    // book is the one after which the loop stops, whether or not it reached X1 - 6, and it goes on to
    // the side either way.
    const x = cur === X0 + 8 ? X0 + 0.6 : cur;
    const last = cur + w0 + 1.4 >= X1 - 26;
    const w = last ? X1 - 0.6 - x : w0 + (cur - x);
    const h = 150 + Q() * 38;
    let fill = was;
    while (fill === was) fill = TONES[Math.floor(Q() * TONES.length)];
    was = fill;
    const y = lowBase - h;
    const tool = fill === CREAM ? INK : PALE;
    const c = Math.min(2.4, w * 0.1);
    const s = 0.26 + Q() * 0.16;
    const yr = y + 9 + Q() * 14;
    const { H, box } = across(x, w, (yy) => bowOf(w, yy));
    const head = `V${n1(y + c)}Q${n1(x)} ${n1(y)} ${n1(x + c)} ${n1(y)}Q${n1(x + w / 2)} ${n1(y + 2 * bowOf(w, y))} ${n1(x + w - c)} ${n1(y)}Q${n1(x + w)} ${n1(y)} ${n1(x + w)} ${n1(y + c)}`;
    // which treatment, from the draw already made (so the row keeps its sizes and colours)
    const kind = w0 > 26 ? Math.floor(((s - 0.26) / 0.16) * 3) : 2;
    let mark = `<path d="${H(x + 3, x + w - 3, yr + 6)}${H(x + 3, x + w - 3, yr + 10)}" fill="none" stroke="${tool}" stroke-width="1.3" opacity="0.7"/>`;
    if (kind === 0) {
      const lh = 15 + (yr - y - 9) * 0.5;
      const plate = fill === CREAM ? "#9d6159" : mix(fill, INK, 0.4);
      mark = `<path d="${box(x + 3.8, yr + 8, x + w - 3.8, yr + 8 + lh)}" fill="${plate}" stroke="${INK}" stroke-width="1"/><path d="${box(x + 6, yr + 10.2, x + w - 6, yr + 5.8 + lh)}" fill="none" stroke="${PALE}" stroke-width="0.9" opacity="0.5"/>`;
    } else if (kind === 1) {
      const [ya, yb2] = [yr + 9, yr + 30 + (yr - y) * 0.6];
      mark = `<path d="${box(x + 1, ya, x + w - 1, ya + 4.2)}${box(x + 1, yb2, x + w - 1, yb2 + 4.2)}" fill="${mix(fill, "#ffffff", 0.2)}"/><path d="${[ya, ya + 4.3, yb2, yb2 + 4.3].map((yy) => H(x, x + w, yy)).join("")}" fill="none" stroke="${INK}" stroke-width="1.1" opacity="0.7"/>`;
    }
    // the top. An end book stands against the case's side, so its top runs along the side.
    const [xl, xr, z] = [Math.max(x, X0), Math.min(x + w, X1), h * DEEP];
    const lid = (xa: number, xb: number, yy: number, z0: number, z1: number) => poly([deep(xa, yy, z0), deep(xa, yy, z1), deep(xb, yy, z1), deep(xb, yy, z0)]);
    const board = Math.min(3.4, w * 0.12);
    let leaves = "";
    const n = Math.max(3, Math.round((xr - xl - board * 2) / 3.6));
    for (let i = 1; i < n; i++) {
      const xi = xl + board + ((xr - xl - board * 2) * i) / n;
      const [p, q] = [deep(xi, y + 2, 8), deep(xi, y + 2, z)];
      leaves += `M${n1(p[0])} ${n1(p[1])}L${n1(q[0])} ${n1(q[1])}`;
    }
    // (its front edge is the spine's own bow, a little under it, so no wall shows between the two)
    const [ta, tb] = [deep(xr, y + 1, z), deep(xl, y + 1, z)];
    const top = `<path d="${H(xl, xr, y + 2)}L${n1(xr)} ${n1(y + 1)}L${n1(ta[0])} ${n1(ta[1])}L${n1(tb[0])} ${n1(tb[1])}L${n1(xl)} ${n1(y + 1)}Z" fill="${mix(fill, INK, 0.16)}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><path d="${lid(xl + board, xr - board, y + 2, 7, z)}" fill="${mix(CREAM, "#ffffff", 0.25)}" stroke="${INK}" stroke-width="1"/><path d="${leaves}" fill="none" stroke="${INK}" stroke-width="0.8" stroke-opacity="0.34"/>`;
    const right = x + w < EX;
    const xe = right ? x + w : x;
    const side = right || x > EX ? cover(xe, y + 1, xe, low, z, fill, right) : "";
    under.push({ at: x + w / 2, h, z: BACK[(under.length * 3 + 1) % BACK.length], side, svg: `${top}<path d="M${n1(x)} ${low}${head}V${low}Z" fill="${fill}"/><path d="M${n1(x)} ${n1(y + 5.6)}${head}V${n1(y + 5.6)}${H(x + w, x, y + 5.6).replace(/^M[^Q]*/, "")}Z" fill="${mix(fill, INK, 0.22)}"/>
      <path d="${box(x + w * (1 - s), y + c, x + w - 1.1, low)}" fill="url(#bh)"/>
      ${mark}
      <path d="${H(x, x + w, y + 5.6)}" fill="none" stroke="${INK}" stroke-width="1" opacity="0.6"/><path d="M${n1(x)} ${low}${head}V${low}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>` });
    cur += w0 + 1.4;
  }
  const lower = under
    .map((b, i) => {
      const next = under[b.at < EX ? i + 1 : i - 1];
      return { at: b.at, svg: setBack(b.z, (next?.h >= b.h && next.z <= b.z ? "" : b.side) + b.svg) };
    })
    .sort((a, b) => Math.abs(b.at - EX) - Math.abs(a.at - EX))
    .map((t) => t.svg)
    .join("");

  return `<defs>${clip("w")}${tools()}${hatch("bh", 90, 4, INK, 1, 0.34)}<pattern id="bd" width="4" height="4" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="0" y2="4" stroke="${INK}" stroke-width="1.2" stroke-opacity="0.3"/></pattern>
    ${hatch("cl", 0, 3, INK, 0.8, 0.16)}${hatch("gh", 28, 2.6, INK, 0.7, 0.3)}${hatch("grain", 0, 5, INK, 1, 0.3)}${hatch("wall", 45, 8, INK, 1, 0.15)}${hatch("rail", 0, 6, INK, 0.9, 0.12)}
    ${beadReel("br1", 18, 10, INK, WOOD_TOP, `translate(${X0} ${topY + 3.5})`)}${beadReel("br2", 21, 12.5, INK, WOOD_TOP, `translate(${X0} ${yf + 5.5})`)}
    <clipPath id="gl"><circle cx="${gx}" cy="${gy}" r="${R}"/></clipPath>
    ${lightPool("wglow", W / 2, 338, 500, 118, "#fffaf0", 0.58)}${lightPool("pool", W / 2, FEET_Y + 6, 500, 30, "#fff8e4", 0.42)}
    <linearGradient id="lit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${INK}" stop-opacity="0.24"/><stop offset="1" stop-color="${INK}" stop-opacity="0"/></linearGradient>
    <linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${INK}" stop-opacity="0"/><stop offset="1" stop-color="${INK}" stop-opacity="0.26"/></linearGradient>
    <linearGradient id="cast" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${INK}" stop-opacity="0.24"/><stop offset="1" stop-color="${INK}" stop-opacity="0"/></linearGradient>
    <linearGradient id="rec" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${INK}" stop-opacity="0.16"/><stop offset="1" stop-color="${INK}" stop-opacity="0"/></linearGradient>
    <linearGradient id="corner" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${INK}" stop-opacity="0"/><stop offset="1" stop-color="${INK}" stop-opacity="0.2"/></linearGradient>
    <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${INK}" stop-opacity="0.1"/><stop offset="0.6" stop-color="${INK}" stop-opacity="0.02"/></linearGradient>
    <linearGradient id="low" gradientUnits="userSpaceOnUse" x1="0" y1="${yf + 26}" x2="0" y2="${yf + 80}"><stop offset="0" stop-color="${INK}" stop-opacity="0.42"/><stop offset="1" stop-color="${INK}" stop-opacity="0"/></linearGradient></defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${PAPER}"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${topY - Y0}" fill="url(#wall)"/><rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${topY - Y0}" fill="url(#dusk)"/>
    ${back}
    ${both(wallsUp)}
    ${upper}${setBack(zB[zB.length - 1], larger(bookend, bx, by, TALL))}<g transform="translate(${n1(sx - gx)} ${n1(sy2 - topY)})">${larger(globe, gx, topY, GLOBE)}</g>
    ${over}
    ${sideWall}<g transform="translate(${W} 0) scale(-1 1)">${sideWall}</g>
    <rect x="${X0}" y="${yf + 26}" width="${WIN.w}" height="${Y1 - yf - 26}" fill="${mix(PAPER, INK, 0.09)}"/><rect x="${X0}" y="${yf + 26}" width="${WIN.w}" height="${Y1 - yf - 26}" fill="url(#wall)"/>
    ${both(wallsLow)}${lower}
    <rect x="${X0}" y="${yf + 26}" width="${WIN.w}" height="54" fill="url(#low)"/>
    <!-- the word's shelf holds no books at all: it is the word's -->
    ${shelf}
  </g>`;
}
