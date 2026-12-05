/**
 * Holidays 2026: "a rug by the fire". Version 4.
 *
 * The owner's idea, redrawn on the card's measures: a wide, low brick hearth whose opening spans
 * the whole word, so what stands behind the letters' faces is the warm firebox. The ornament is
 * above the word (the mantel, the garland, the candles, a wreath) and beside it (the stockings,
 * the tree in its tub, the window with snow).
 *
 * - **The word stands well forward on an oval rug** (version 2): the hearth's foot is at y 394 and
 *   the rug's far edge at y 406, 44 units behind the shoes. The rug's fringe goes all the way round.
 * - **The fire is ONE fire in the middle of the hearth** (version 3; the owner: "the fire shouldn't
 *   go all the way to the edges of the fireplace"). Its flames are a mound of eleven tongues, each
 *   drawn ONCE as nested layers (version 4; of version 3's two rows: "the doubled up flames look
 *   like a mistake"), and they rise through the gaps between the letters: `fire()`.
 * - **The rug's design is laid out about the rug's own centre** (version 3), and its cream has a
 *   very subtle weave (version 4): `rug()`.
 * - **The floorboards' ends fall in the Stage's pattern** (version 3), and the tree stands in a
 *   coopered tub.
 *
 * The floor's boards and the firebox run to one vanishing point (VY, the Stage's own height).
 */
import { hatch, n1, rng, star, sunburst } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { X0, X1, Y0, Y1, clip } from "../faceParts";
import { arc, at, beadReelRun, curveOf, offset, pathD, quad, ticksD, type Curve, type Pt } from "../kit";

const CX = 600;
/** The floor's vanishing height (the Stage's boards run to the same one). */
const VY = 244;
const S0 = FEET_Y - VY;

const ink = "#33211f";
const gold = "#c9a65c";
const goldDeep = "#a8853f";
const goldLite = "#ecd9a0";
const red = "#a9564f";
const redDeep = "#8a4742";
const redLite = "#c98278";
const wall = "#9d524c";
const paperLine = "#f6dfc4";
const brick = "#c68c6c";
const brickLite = "#d8a585";
const cream = "#efe2c4";
const creamDeep = "#d9c79f";
const green = "#55775a";
const greenDeep = "#3b5744";
const greenLite = "#86a57f";
const wood = "#cfa672";
const night = "#34476f";
const snow = "#f7f2e6";
const ember = ["#f8e8b0", "#f2c468", "#e8963f", "#cf6b3c"];
/** The lighter orange inside a tongue of flame. */
const FLAME_MID = "#f1b257";
const hot = "#fff5d2";

/** Where the wall meets the floor (and the hearth's opening meets it). */
const YW = 394;
/** The hearth's opening: its jambs' inner edges, where its arch springs, and the arch's control point (the crown is half way between the two heights). */
const JL = 178;
const JR = 1022;
const SPR = 244;
const CROWN = 192;
/** The brick chimney piece, and the top of the mantel that sits on it. */
const BL = 132;
const BR = 1068;
const MT = 118;
const BT = MT + 36;

const dotD = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;
/** A shape drawn once and used again: `use(id, attrs)` draws the path kept under that id. */
const use = (id: string, attrs: string) => `<use href="#${id}" xlink:href="#${id}" ${attrs}/>`;
/** Round beads `gap` apart along a curve, as a path's data (the path gives them their gold and their ink line). */
function beadsD(c: Curve, gap: number, r: number, inset = 0): string {
  const span = c.len - inset * 2;
  const count = Math.max(1, Math.round(span / gap));
  let d = "";
  for (let i = 0; i <= count; i++) {
    const q = at(c, inset + (i / count) * span);
    d += dotD(q.x, q.y, r);
  }
  return d;
}

// ---------------------------------------------------------------------------------------------
// Leaves along a curve: a garland, a wreath. Two greens, so the row has light and dark in it.
// ---------------------------------------------------------------------------------------------
function leaves(c: Curve, gap: number, len: number, wid: number, spread: number, dirAt: (s: number) => number, r: () => number) {
  let a = "";
  let b = "";
  let ribs = "";
  const n = Math.max(1, Math.round(c.len / gap));
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * c.len;
    const q = at(c, s);
    const dir = dirAt(s);
    const from = `M${n1(q.x)} ${n1(q.y)}`;
    for (const side of [-1, 1, 0]) {
      const ang = side * spread * (0.8 + 0.4 * r());
      const [tx, ty] = [q.tx * dir, q.ty * dir];
      const L = len * (side ? 1 : 0.8) * (0.85 + 0.3 * r());
      // from the stem to the leaf's tip, and half the leaf's width across it
      const [ex, ey] = [(tx * Math.cos(ang) - ty * Math.sin(ang)) * L, (tx * Math.sin(ang) + ty * Math.cos(ang)) * L];
      const [px, py] = [(-ey / L) * wid, (ex / L) * wid];
      const d = `${from}q${n1(ex * 0.5 + px)} ${n1(ey * 0.5 + py)} ${n1(ex)} ${n1(ey)}q${n1(-ex * 0.5 - px)} ${n1(-ey * 0.5 - py)} ${n1(-ex)} ${n1(-ey)}z`;
      if ((i + side + 1) % 2) a += d;
      else b += d;
      ribs += `${from}l${n1(ex * 0.78)} ${n1(ey * 0.78)}`;
    }
  }
  return `<path d="${a}" fill="${green}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/><path d="${b}" fill="${greenLite}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/><path d="${ribs}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.5"/>`;
}

/** Three berries. */
function berries(x: number, y: number, r: number): string {
  const d = dotD(x - r * 0.9, y, r) + dotD(x + r * 0.9, y - r * 0.2, r) + dotD(x, y + r * 1.2, r);
  return `<path d="${d}" fill="${red}" stroke="${ink}" stroke-width="1.1"/><path d="${dotD(x - r * 1.2, y - r * 0.35, n1(r * 0.28))}${dotD(x + r * 0.6, y - r * 0.55, n1(r * 0.28))}${dotD(x - r * 0.3, y + r * 0.85, n1(r * 0.28))}" fill="${goldLite}"/>`;
}

/** A ribbon bow, its knot at (x, y). */
function bow(x: number, y: number, k: number): string {
  const loop = "M0 0C-5 -11 -21 -12 -20 -1C-19 8 -6 6 0 0Z";
  const tail = "M-2 3C-6 12 -11 18 -14 26L-8 24L-5 29C-2 21 0 12 1 4Z";
  return `<g transform="translate(${n1(x)} ${n1(y)}) scale(${k})" stroke="${ink}" stroke-width="${n1(1.4 / k)}" stroke-linejoin="round">
    <path d="${tail}" fill="${redDeep}"/><path d="${tail}" fill="${redDeep}" transform="scale(-1 1)"/>
    <path d="${loop}" fill="${red}"/><path d="${loop}" fill="${red}" transform="scale(-1 1)"/>
    <path d="M-4 -1C-9 -6 -15 -6 -16 -1M4 -1C9 -6 15 -6 16 -1" fill="none" stroke-width="${n1(0.9 / k)}" opacity="0.55"/>
    <rect x="-3.6" y="-4" width="7.2" height="8.4" rx="2.4" fill="${redLite}"/></g>`;
}

/** A candle in a gilt stick, standing on y. */
function candle(x: number, y: number): string {
  const fy = y - 58; // the flame's middle
  return `<path d="${sunburst(x, fy, 15, 25, 16, 0.16)}" fill="${goldLite}" opacity="0.55"/>
    <path d="M${x - 13} ${y}H${x + 13}L${x + 9} ${y - 6}Q${x + 3} ${y - 8} ${x + 3} ${y - 13}H${x - 3}Q${x - 3} ${y - 8} ${x - 9} ${y - 6}Z" fill="${gold}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
    <ellipse cx="${x}" cy="${y - 15}" rx="6" ry="3.2" fill="${gold}" stroke="${ink}" stroke-width="1.4"/>
    <path d="M${x - 10} ${y - 22}H${x + 10}L${x + 7} ${y - 17.5}H${x - 7}Z" fill="${goldLite}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M${x - 5.5} ${y - 22}V${y - 46}H${x + 5.5}V${y - 22}Z" fill="${cream}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M${x - 5.5} ${y - 46}q1.4 6 3 7q1.6 -1 2.5 -7M${x + 2.4} ${y - 42}V${y - 24}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.5"/>
    <path d="M${x} ${y - 46}V${y - 50}" stroke="${ink}" stroke-width="1.3"/>
    <path d="M${x} ${fy - 11}C${x + 6.5} ${fy - 2} ${x + 5.5} ${fy + 6} ${x} ${fy + 8}C${x - 5.5} ${fy + 6} ${x - 6.5} ${fy - 2} ${x} ${fy - 11}Z" fill="#f4cf78" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M${x} ${fy - 4}C${x + 3} ${fy + 1} ${x + 2.6} ${fy + 5} ${x} ${fy + 6}C${x - 2.6} ${fy + 5} ${x - 3} ${fy + 1} ${x} ${fy - 4}Z" fill="#fff6dc"/>`;
}

/** A stocking hung by its loop from (x, y); its toe points along `dir`. Its shade stays on the
 *  right whichever way it points (the light is the upper left's), so the mirror does not flip it. */
function stocking(x: number, y: number, dir: 1 | -1, k: number, fill: string, deep: string, id: string): string {
  const body = "M-12 20V54C-12 70 -5 80 8 80H24C36 80 38 64 28 60L17 56C13.5 54 12 50 12 44V20Z";
  const sw = (v: number) => n1(v / k);
  return `<g transform="translate(${x} ${y}) scale(${n1(dir * k * 100) / 100} ${k})">
    <path d="M-9 8C-13 3 -12 -1 -8 -1" fill="none" stroke="${ink}" stroke-width="3.4" stroke-linecap="round"/><path d="M-9 8C-13 3 -12 -1 -8 -1" fill="none" stroke="${gold}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="${body}" fill="${fill}"/>
    <clipPath id="${id}"><path d="${body}"/></clipPath>
    <g clip-path="url(#${id})"><path d="${body}" fill="url(#knit)"/>
      <path d="M-14 31H14M-14 39H14" stroke="${cream}" stroke-width="3"/><path d="M-14 35H14" stroke="${gold}" stroke-width="1.6"/>
      <path d="M-14 60C-3 60 3 68 2 82H-14Z" fill="${cream}" stroke="${ink}" stroke-width="${sw(1.3)}"/>
      <path d="M40 56C28 56 21 64 22.5 82H40Z" fill="${cream}" stroke="${ink}" stroke-width="${sw(1.3)}"/>
      <path d="M-13 62H-2M-13 66H1M-13 70H2M-13 74H2M26 62H38M24 66H38M23 70H38M23 74H38" stroke="${ink}" stroke-width="0.8" opacity="0.35"/>
      <path d="M${7 * dir} 22V56" stroke="${deep}" stroke-width="5" opacity="0.5"/></g>
    <path d="${body}" fill="none" stroke="${ink}" stroke-width="${sw(2.5)}" stroke-linejoin="round"/>
    <rect x="-16" y="6" width="32" height="16" rx="4.5" fill="${cream}" stroke="${ink}" stroke-width="${sw(2.3)}"/>
    <path d="M-10 9V19M-5 9V19M0 9V19M5 9V19M10 9V19" stroke="${ink}" stroke-width="1" opacity="0.4"/></g>`;
}

// ---------------------------------------------------------------------------------------------
// The rug: an oblong oval (two long sides and two round ends), whole inside the window. Its far
// side is nearly straight, so all five letters stand on its field, well forward of its far edge.
// It is laid out as a rug is woven: its border, its bands, its vine, and its medallion are all
// about ONE centre, the rug's own (yc, the line its round ends are widest on), and the same on the
// far side as on the near side. Every band inside the edge is the edge drawn smaller toward that
// centre (`nestD`), so the far half of anything is a little shorter than its near half, as the
// rug's own edge is (72 units to 83), and the border is widest at the ends. Its fringe goes all
// the way round.
// ---------------------------------------------------------------------------------------------
// The near side stops at y 561 and its fringe at about y 572: on a phone the ribbon is drawn
// larger, and its top is near y 575.
const RUG = { yf: 406, yn: 561, ym: 478, hw: 522, lf: 352, ln: 386, yc: 478, ax: 0.36 };
/** How much shorter a length lying away from the viewer is drawn than one lying across, at this height on the rug. */
const fore = (y: number) => 0.2 + (0.35 * (y - RUG.yf)) / (RUG.yn - RUG.yf);
/** The rug's edge as points, to draw ALONG (the fringe, the vine, the border's marks). It runs clockwise from the far side's left end. */
const RUG_EDGE: Curve = (() => {
  const { yf, yn, ym, hw, lf, ln } = RUG;
  const p: Pt[] = [];
  const [N, Q] = [120, 90];
  for (let i = 0; i <= N; i++) {
    const u = (i / N) * 2 - 1;
    p.push([CX + u * lf, yf + 3 * u * u]);
  }
  const quarter = (cx: number, rx: number, ry: number, a0: number) => {
    for (let i = 1; i <= Q; i++) {
      const t = a0 + ((i / Q) * Math.PI) / 2;
      p.push([cx + rx * Math.cos(t), ym + ry * Math.sin(t)]);
    }
  };
  quarter(CX + lf, hw - lf, ym - yf - 3, -Math.PI / 2);
  quarter(CX + ln, hw - ln, yn - 4 - ym, 0);
  for (let i = 1; i <= N; i++) {
    const u = 1 - (i / N) * 2;
    p.push([CX + u * ln, yn - 4 * u * u]);
  }
  quarter(CX - ln, hw - ln, yn - 4 - ym, Math.PI / 2);
  quarter(CX - lf, hw - lf, ym - yf - 3, Math.PI);
  return curveOf(p);
})();
/** Whether a point of the floor is under the rug: inside its edge (not its fringe), by `m` units or more. */
function underRug(x: number, y: number, m = 4): boolean {
  const { yf, yn, ym, hw, lf, ln } = RUG;
  if (y < yf + 3 + m || y > yn - 4 - m) return false;
  const [flat, ry] = y < ym ? [lf, ym - yf - 3] : [ln, yn - 4 - ym];
  return Math.abs(x - CX) < flat + (hw - flat) * Math.sqrt(Math.max(0, 1 - ((y - ym) / ry) ** 2)) - m;
}
const nestPt = ([x, y]: Pt, t: number): Pt => [CX + (x - CX) * (1 - RUG.ax * t), RUG.yc + (y - RUG.yc) * (1 - t)];
/** A band's line: the same edge, as real curves (two shallow bows and four quarter ovals), drawn smaller by `t`. */
function nestD(t: number): string {
  const { yf, yn, ym, hw, lf, ln, yc, ax } = RUG;
  const [kx, ky] = [1 - ax * t, 1 - t];
  const X = (x: number) => n1(CX + x * kx);
  const Y = (y: number) => n1(yc + (y - yc) * ky);
  const A = (rx: number, ry: number) => `A${n1(rx * kx)} ${n1(ry * ky)} 0 0 1 `;
  return `M${X(-lf)} ${Y(yf + 3)}Q${CX} ${Y(yf - 3)} ${X(lf)} ${Y(yf + 3)}${A(hw - lf, ym - yf - 3)}${X(hw)} ${Y(ym)}${A(hw - ln, yn - 4 - ym)}${X(ln)} ${Y(yn - 4)}Q${CX} ${Y(yn + 4)} ${X(-ln)} ${Y(yn - 4)}${A(hw - ln, yn - 4 - ym)}${X(-hw)} ${Y(ym)}${A(hw - lf, ym - yf - 3)}${X(-lf)} ${Y(yf + 3)}Z`;
}
/** The edge walked in the rug's own lengths (a step away from the viewer counts for more than it shows): each point, and the length to it. */
const RUG_WALK: [Pt, number][] = (() => {
  const out: [Pt, number][] = [[RUG_EDGE.p[0], 0]];
  let len = 0;
  for (let i = 1; i < RUG_EDGE.p.length; i++) {
    const [a, b] = [RUG_EDGE.p[i - 1], RUG_EDGE.p[i]];
    len += Math.hypot(b[0] - a[0], (b[1] - a[1]) / fore((a[1] + b[1]) / 2));
    out.push([b, len]);
  }
  return out;
})();
const RUG_LEN = RUG_WALK[RUG_WALK.length - 1][1];
/** The point on the edge that far along it, in the rug's own lengths. */
function walkPt(len: number): Pt {
  let k = 1;
  while (k < RUG_WALK.length - 1 && RUG_WALK[k][1] < len) k++;
  const [a, la] = RUG_WALK[k - 1];
  const [b, lb] = RUG_WALK[k];
  const f = lb > la ? (len - la) / (lb - la) : 0;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

function rug(): string {
  const { yf, yn, yc } = RUG;
  // The fringe, all the way round: a pale band with a ragged edge, and a ruled line down every
  // thread (the Stage's valance fringe is drawn the same way). Each thread lies on the floor and
  // points out from the edge, and one lying away from the viewer is drawn shorter: about 6 units
  // at the far side, 11 at the near side, 15 at the ends.
  const fr = rng(31);
  const N = Math.round(RUG_EDGE.len / 4.6);
  let fringe = "";
  let threads = "";
  let pen: Pt = [0, 0];
  let tpen: Pt = [0, 0];
  for (let i = 0; i < N; i++) {
    const q = at(RUG_EDGE, (i / N) * RUG_EDGE.len);
    // the edge runs clockwise on the card, so the outside is to the left of the way it runs
    const [nx, ny] = [q.ty, -q.tx];
    const h = Math.hypot(nx / fore(q.y), ny) || 1;
    const [fx, fd] = [nx / fore(q.y) / h, ny / h]; // the way out, on the floor: across, and toward the viewer
    const L = 15 * (fr() < 0.3 ? 0.68 + 0.14 * fr() : 0.86 + 0.28 * fr()); // about one thread in three is shorter: the ragged foot
    const deep = 0.4 + (0.32 * (q.y - yf)) / (yn - yf);
    // threads fan as the boards do: out at the near side, in at the far side
    const fan = ((fd > 0 ? 0.5 : 0.3) * (q.x - CX)) / (q.y - VY);
    const [dx, dy] = [fx * L + fd * L * deep * fan, fd * L * deep];
    const step = (to: Pt, from: Pt): Pt => [n1(to[0] - from[0]), n1(to[1] - from[1])];
    if (i) {
      const d = step([q.x + dx, q.y + dy], pen);
      fringe += `l${d[0]} ${d[1]}`;
      pen = [pen[0] + d[0], pen[1] + d[1]];
    } else {
      pen = [n1(q.x + dx), n1(q.y + dy)];
      fringe += `M${pen[0]} ${pen[1]}`;
    }
    // the thread's line, drawn out and back by turns so each move is a short one
    const root: Pt = [q.x - dx * 0.1, q.y - dy * 0.1];
    const tip: Pt = [q.x + dx * 0.84, q.y + dy * 0.84];
    const [a, b] = i % 2 ? [tip, root] : [root, tip];
    const m = i ? step(a, tpen) : [n1(a[0]), n1(a[1])];
    const from: Pt = i ? [tpen[0] + m[0], tpen[1] + m[1]] : [m[0], m[1]];
    const l = step(b, from);
    threads += `${i ? "m" : "M"}${m[0]} ${m[1]}l${l[0]} ${l[1]}`;
    tpen = [from[0] + l[0], from[1] + l[1]];
  }
  // the border's lozenges and pips, each lying on the rug; and a running vine in the cream band
  let loz = "";
  let pips = "";
  const count = Math.round(RUG_LEN / 31);
  for (let i = 0; i < count; i++) {
    const [x, y] = nestPt(walkPt((i / count) * RUG_LEN), 0.058);
    const k = i % 2 ? 0.45 : 1;
    const [rx, ry] = [n1(5.4 * k), n1(Math.max(0.7, 5.4 * fore(y) * 1.15 * k))];
    const d = `M${n1(x - rx)} ${n1(y)}l${rx} ${-ry}l${rx} ${ry}l${-rx} ${ry}z`;
    if (i % 2) pips += d;
    else loz += d;
  }
  const waves = Math.round(RUG_LEN / 34);
  const half = RUG_LEN / (waves * 2);
  const v0 = nestPt(walkPt(0), 0.157);
  let vine = `M${n1(v0[0])} ${n1(v0[1])}`;
  for (let k = 0; k < waves * 2; k++) {
    const c = nestPt(walkPt((k + 0.5) * half), 0.157 + (k % 2 ? -0.046 : 0.046));
    const e = nestPt(walkPt((k + 1) * half), 0.157);
    vine += `Q${n1(c[0])} ${n1(c[1])} ${n1(e[0])} ${n1(e[1])}`;
  }
  // The field's design: a medallion on the rug's own centre, the same on the far side as on the
  // near side (the owner, of version 2, whose medallion lay in front of the feet: "it should be
  // symmetrical instead of squashed below them"). `M` puts a point of the rug on the card (X along
  // the rug and D across it, from its centre): the far half is drawn a little shorter than the
  // near half, as the rug's own edge is. The letters simply stand on it. The line work is pale, so
  // their ruled shadows read over it, and nothing but line lies under the feet line: the outer
  // oval crosses it between the first two letters and the last two, and the four small lozenges
  // lie between the letters next to the middle one.
  const M = (X: number, D: number): Pt => [CX + X * (1 + D * 0.00027), yc + D * 0.45 + D * D * 0.000186];
  const oval = (a: number, b: number) => `M${n1(CX - a)} ${yc}A${a} ${n1(yc - M(0, -b)[1])} 0 0 1 ${n1(CX + a)} ${yc}A${a} ${n1(M(0, b)[1] - yc)} 0 0 1 ${n1(CX - a)} ${yc}Z`;
  const scallops = pathD(
    Array.from({ length: 131 }, (_, i) => {
      const t = (i / 130) * Math.PI * 2;
      const w = 1 + 0.04 * Math.cos(26 * t);
      return M(252 * w * Math.cos(t), 99 * w * Math.sin(t));
    }),
  );
  let petals = "";
  for (let k = 0; k < 8; k++) {
    const t = (k / 8) * Math.PI * 2;
    const pts: Pt[] = [];
    for (let i = 0; i < 12; i++) {
      const u = (i / 12) * Math.PI * 2;
      const [lx, ly] = [17 + 12 * Math.cos(u), 6 * Math.sin(u)];
      pts.push(M(lx * Math.cos(t) - ly * Math.sin(t), lx * Math.sin(t) + ly * Math.cos(t)));
    }
    petals += pathD(pts) + "Z";
  }
  const lozenge = (X: number, D: number, a: number, b: number) => pathD([M(X - a, D), M(X, D - b), M(X + a, D), M(X, D + b)]) + "Z";
  let sprigs = "";
  let quads = "";
  for (const side of [-1, 1]) {
    sprigs += `${lozenge(side * 144, 0, 48, 36)}${pathD([M(side * 106, 0), M(side * 182, 0)])}${lozenge(side * 229, 0, 24, 22)}${pathD([M(side * 213, 0), M(side * 245, 0)])}`;
    for (const far of [-1, 1]) quads += lozenge(side * 78, far * 56, 16, 13);
  }
  // The cream's weave (the owner: "the tan part of the rug should have some very subtle texture"):
  // short threads, staggered, running away from the viewer. They are a little darker than the cream
  // and cover a seventh of it, so on a phone the cream is only a shade softer. They run ACROSS the
  // letters' ruled shadows, never along them, so they neither thicken a shadow nor beat with it.
  const weave = `<pattern id="rugw" width="6" height="5" patternUnits="userSpaceOnUse" patternTransform="translate(${CX} ${yc})"><path d="M1.5 0.2v2.2M4.5 2.7v2.2" stroke="#b89e6d" stroke-width="1" opacity="0.66"/></pattern>`;
  return `<defs>${weave}<path id="rug" d="${nestD(0)}"/><path id="rugband" d="${nestD(0.115)}"/><path id="rugfield" d="${nestD(0.2)}"/><path id="fringe" d="${fringe}Z"/></defs>
    ${use("fringe", `fill="${ink}" opacity="0.2" transform="translate(0 3.5)"`)}
    ${use("fringe", `fill="${cream}" stroke="${ink}" stroke-width="1" stroke-opacity="0.6" stroke-linejoin="round"`)}<path d="${threads}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.42"/>
    ${use("rug", `fill="${red}" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"`)}${use("rug", `fill="url(#rugh)"`)}
    <path d="${loz}" fill="${cream}" stroke="${ink}" stroke-width="0.8"/><path d="${pips}" fill="${goldLite}"/>
    ${use("rugband", `fill="${cream}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"`)}${use("rugband", `fill="url(#rugw)"`)}
    <path d="${nestD(0.128)}" fill="none" stroke="${gold}" stroke-width="1.5"/>
    <path d="${vine}" fill="none" stroke="${green}" stroke-width="1.7" stroke-linejoin="round"/>
    ${use("rugfield", `fill="#f4e9cf" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round" stroke-opacity="0.8"`)}${use("rugfield", `fill="url(#rugw)"`)}
    <path d="${nestD(0.228)}" fill="none" stroke="${red}" stroke-width="1.2" opacity="0.7"/>
    ${use("rugfield", `fill="url(#rugf)"`)}
    <g fill="none" stroke-linejoin="round"><path d="${oval(264, 110)}" stroke="${red}" stroke-width="1.5" opacity="0.72"/><path d="${scallops}Z" stroke="${green}" stroke-width="1.3" opacity="0.66"/>
      <path d="${sprigs}${quads}" stroke="${green}" stroke-width="1.2" opacity="0.62"/><path d="${petals}" stroke="${red}" stroke-width="1.2" opacity="0.66"/><path d="${oval(34, 34)}" stroke="${red}" stroke-width="1.1" opacity="0.5"/></g>
    <path d="${oval(7, 8)}" fill="${gold}" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.7"/>`;
}

// ---------------------------------------------------------------------------------------------
// The tree: only its right half shows, cut by the window's left edge. Each tier is three rows of
// drooping bough tips, one behind the other, with needles ruled along every row. It stands in a
// tub (below).
// ---------------------------------------------------------------------------------------------
/**
 * The tree's tub: coopered, in the red the pot always was, with two brass hoops, a ring to carry
 * it by, and a foot. It is seen from a little above, so we look into its rim, and every hoop sags
 * round its front. The light comes from the upper left, as it does on the baubles and the
 * stockings: the staves next to the middle are lit, and the side that turns away is ruled.
 * Only its right part is on the card.
 */
function tub(cx: number, top: number, foot: number): string {
  const [rt, rb, st, sb] = [40, 32, 6.5, 5]; // half its width at the rim and at the foot, and how far each sags
  const rx = (t: number, out = 0) => n1(rt + (rb - rt) * t + out);
  const ry = (t: number) => n1(st + (sb - st) * t);
  /** The point on the tub's front `t` of the way down, `deg` round from the middle. */
  const on = (t: number, deg: number, out = 0): string => {
    const a = (deg * Math.PI) / 180;
    return `${n1(cx + (rt + (rb - rt) * t + out) * Math.sin(a))} ${n1(top + (foot - top) * t + (st + (sb - st) * t) * Math.cos(a))}`;
  };
  /** A band round the front, from `t0` down to `t1`, between two angles. */
  const band = (t0: number, t1: number, d0 = -90, d1 = 90, out = 0) =>
    `M${on(t0, d0, out)}A${rx(t0, out)} ${ry(t0)} 0 0 0 ${on(t0, d1, out)}L${on(t1, d1, out)}A${rx(t1, out)} ${ry(t1)} 0 0 1 ${on(t1, d0, out)}Z`;
  let staves = "";
  for (const deg of [-18, 0, 18, 36, 54, 72]) staves += `M${on(0, deg)}L${on(1, deg)}`;
  const hoop = (t0: number, t1: number) =>
    `<path d="${band(t0, t1, -90, 90, 1.3)}" fill="${gold}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/><path d="M${on(t0 + 0.035, -10, 1.3)}A${rx(t0, 1.3)} ${ry(t0)} 0 0 0 ${on(t0 + 0.035, 22, 1.3)}" fill="none" stroke="${goldLite}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M${on((t0 + t1) / 2, 32, 1.3)}h0.1M${on((t0 + t1) / 2, 44, 1.3)}h0.1" stroke="${ink}" stroke-width="2" stroke-linecap="round" opacity="0.75"/>`;
  const [fx, fy] = [n1(cx + rb * 0.67), n1(foot + sb * 0.74)];
  return `<rect x="${n1(fx - 6)}" y="${n1(fy - 1.5)}" width="12" height="6.5" rx="1.6" fill="${redDeep}" stroke="${ink}" stroke-width="1.6"/>
    <path d="${band(0, 1)}" fill="${red}"/><path d="${band(0, 1, -10, 16)}" fill="#ffe9c4" opacity="0.26"/>
    <path d="${staves}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.6"/>
    ${hoop(0.15, 0.3)}${hoop(0.68, 0.83)}
    <path d="${band(0, 1, 40, 90, 1.3)}" fill="url(#shadeh)"/><path d="${band(0, 1, 62, 90, 1.3)}" fill="url(#knit)"/>
    <path d="${band(0, 1)}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
    <ellipse cx="${cx}" cy="${top}" rx="${rt}" ry="${st}" fill="${redLite}" stroke="${ink}" stroke-width="2.2"/>
    <ellipse cx="${cx}" cy="${n1(top + 0.4)}" rx="${rt - 4.5}" ry="${n1(st - 1.7)}" fill="#4b3429" stroke="${ink}" stroke-width="1.2"/>
    <path d="M${cx + 12} ${n1(top + 1.6)}h9M${cx + 20} ${n1(top - 1)}h7M${cx - 2} ${n1(top + 3)}h8" stroke="#8a6a52" stroke-width="1" stroke-linecap="round" opacity="0.8"/>
    <circle cx="${n1(cx + 37.6)}" cy="${n1(top + 18.4)}" r="5.2" fill="none" stroke="${ink}" stroke-width="3.6"/><circle cx="${n1(cx + 37.6)}" cy="${n1(top + 18.4)}" r="5.2" fill="none" stroke="${gold}" stroke-width="1.9"/>
    <circle cx="${n1(cx + 37)}" cy="${n1(top + 11.6)}" r="2.9" fill="${goldLite}" stroke="${ink}" stroke-width="1.2"/>`;
}
/** The tub's shadow on the floor: ruled, as the letters' own shadows are, over a faint tone (the floor's own ruled grain runs the same way, and the lines alone read as grain). It is drawn under the rug, whose fringe lies over its end. */
const TUB_SHADOW = `<ellipse cx="58" cy="445.5" rx="46" ry="8.5" fill="${ink}" opacity="0.18"/><path d="M26 443.6H104M30 446.4H100M36 449.2H94M46 452H86" fill="none" stroke="${ink}" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/>`;

function tree(): string {
  const TX = 50;
  const UP = 28; // the tree stands further back, with the rest of the room
  const tiers: [number, number, number, number][] = [[8, 104, 44, 2], [62, 178, 60, 3], [130, 252, 76, 3], [200, 328, 92, 4], [274, 404, 106, 4]];
  const baubleFill = [gold, red, cream];
  let out = `${tub(TX, 424 - UP, 466 - UP)}<rect x="${TX - 7}" y="${396 - UP}" width="14" height="29" fill="#7a5238" stroke="${ink}" stroke-width="1.8"/>`;
  let hung = "";
  for (let i = tiers.length - 1; i >= 0; i--) {
    const [yt, yb, w, m] = [tiers[i][0] - UP, tiers[i][1] - UP, tiers[i][2], tiers[i][3]];
    const h = yb - yt;
    const flank = quad([TX, yt], [TX + w * 0.3, yt + h * 0.74], [TX + w, yb - 16], 14);
    // how wide the tier is at a height `lift` above its tips
    const widthAt = (lift: number) => {
      const y = yb - 16 - lift;
      const k = flank.findIndex((q) => q[1] >= y);
      if (k <= 0) return k ? w : 0;
      const [a, b] = [flank[k - 1], flank[k]];
      return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) - TX;
    };
    // one row of bough tips, walked from the tier's flank in to the trunk and a little past it
    const row = (lift: number, drop: number) => {
      const ww = widthAt(lift);
      const edgeY = (x: number) => yb - lift - 16 * Math.pow((x - TX) / ww, 2);
      const parts: Pt[][] = [];
      const tips: Pt[] = [];
      for (let k = m - 1; k >= -1; k--) {
        const [x1, x0] = [TX + ww * ((k + 1) / m), TX + ww * (k / m)];
        const tx = x0 + (x1 - x0) * 0.62;
        const tip: Pt = [tx, edgeY(tx) + drop];
        const v1: Pt = [x1, edgeY(x1) - (k === m - 1 ? 0 : 2)];
        const v0: Pt = [x0, edgeY(x0) - 2];
        parts.push(quad(v1, [x1 - (x1 - x0) * 0.06, tip[1] - drop * 0.2], tip, 5), quad(tip, [x0 + (x1 - x0) * 0.3, tip[1] - drop * 0.05], v0, 5));
        tips.push(tip);
      }
      return { c: curveOf(parts.flatMap((q, k) => (k ? q.slice(1) : q))), tips };
    };
    const r0 = row(0, 10);
    const id = `tier${i}`;
    out += `<defs><path id="${id}" d="${pathD(flank)}${pathD(r0.c.p, "L")}L${TX - 40} ${yt}Z"/></defs>${use(id, `fill="${green}"`)}${use(id, `fill="url(#tsh)"`)}
      <path d="${pathD(offset(r0.c, 2.6).p)}" fill="none" stroke="${greenLite}" stroke-width="2.6" stroke-linejoin="round" opacity="0.85"/>
      <path d="${ticksD(r0.c, 5, 1.5, 9, 3)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.5"/>`;
    for (const lift of [h * 0.26, h * 0.5]) {
      if (yb - lift < Y0 - 8) continue; // above the window: never seen
      const rr = row(lift, 8);
      out += `<path d="${pathD(offset(rr.c, 2.2).p)}" fill="none" stroke="${greenLite}" stroke-width="2.2" stroke-linejoin="round" opacity="0.7"/><path d="${pathD(rr.c.p)}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round" opacity="0.75"/>
        <path d="${ticksD(rr.c, 5, 1.5, 8, 3)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.45"/>`;
    }
    out += use(id, `fill="none" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"`);
    // a string of gold beads slung across the tier, and a bauble under every other tip
    const sling = curveOf(quad([TX - 10, yb - h * 0.44], [TX + w * 0.4, yb - h * 0.16], [TX + widthAt(h * 0.3), yb - 16 - h * 0.3], 20));
    hung += `<path d="${beadsD(sling, 6.4, 2.2)}" fill="${gold}" stroke="${ink}" stroke-width="0.9"/>`;
    r0.tips.forEach(([tx, ty], k) => {
      if (tx < TX + 8 || (k + i) % 2) return;
      const fill = baubleFill[(k + i * 2) % 3];
      const [bx, by] = [tx, ty + 9.5];
      hung += `<path d="M${n1(bx)} ${n1(by - 10)}V${n1(by - 6)}" stroke="${ink}" stroke-width="1"/><circle cx="${n1(bx)}" cy="${n1(by)}" r="6.8" fill="${fill}" stroke="${ink}" stroke-width="1.5"/>
        <path d="M${n1(bx - 3.7)} ${n1(by - 2)}A4.5 4.5 0 0 1 ${n1(bx + 0.4)} ${n1(by - 4.4)}" fill="none" stroke="${goldLite}" stroke-width="1.5" stroke-linecap="round"/><rect x="${n1(bx - 2)}" y="${n1(by - 8.6)}" width="4" height="2.6" fill="${goldDeep}" stroke="${ink}" stroke-width="0.8"/>`;
    });
  }
  return out + hung;
}

// ---------------------------------------------------------------------------------------------
// The window: only its left part shows, cut by the card's right edge. Night outside, and snow.
// ---------------------------------------------------------------------------------------------
function casement(): string {
  const [x0, yTop, yBot] = [1092, 66, 322];
  const g0 = x0 + 10; // the glass begins
  const bars = [150, 236];
  const r = rng(47);
  let flakes = "";
  let stars = "";
  for (let k = 0; k < 46; k++) {
    const [x, y] = [g0 + 3 + r() * 58, yTop + 14 + r() * (yBot - yTop - 22)];
    if (k % 12 === 5) stars += `M${n1(x - 4.6)} ${n1(y)}h9.2M${n1(x - 2.3)} ${n1(y - 4)}l4.6 8M${n1(x + 2.3)} ${n1(y - 4)}l-4.6 8`;
    else flakes += dotD(x, y, n1(0.9 + r() * 1.5));
  }
  const drift = (y: number, h: number, a: number, b: number) => `M${a} ${y}V${n1(y - h * 0.5)}Q${n1(a + (b - a) * 0.22)} ${n1(y - h * 1.5)} ${n1(a + (b - a) * 0.5)} ${n1(y - h * 0.8)}T${b} ${n1(y - h * 0.7)}V${y}Z`;
  const [m0, m1] = [g0 + 36, g0 + 42]; // the upright glazing bar
  let snowD = "";
  for (const y of [...bars, yBot - 10]) snowD += drift(y, y > 300 ? 15 : 8, g0, m0) + drift(y, y > 300 ? 12 : 7, m1, X1 + 20);
  const apron = `M${x0 - 4} ${yBot + 12}H${X1 + 20}V${yBot + 20}H${x0 - 4}Z`;
  return `<rect x="${x0}" y="${yTop}" width="120" height="${yBot - yTop}" fill="${creamDeep}" stroke="${ink}" stroke-width="2.6"/>
    <rect x="${g0}" y="${yTop + 10}" width="120" height="${yBot - yTop - 20}" fill="${night}" stroke="${ink}" stroke-width="1.8"/><rect x="${g0}" y="${yTop + 10}" width="120" height="${yBot - yTop - 20}" fill="url(#nighth)"/>
    <path d="${flakes}" fill="${snow}"/><path d="${stars}" fill="none" stroke="${snow}" stroke-width="1.1" stroke-linecap="round"/>
    <path d="${snowD}" fill="${snow}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M${m0} ${yTop + 10}H${m1}V${yBot - 10}H${m0}Z${bars.map((y) => `M${g0} ${y}H${X1 + 20}V${y + 6}H${g0}Z`).join("")}" fill="${cream}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M${x0 + 4} ${yTop + 4}H${X1 + 20}M${x0 + 4} ${yTop + 4}V${yBot - 4}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.45"/>
    <path d="M${x0 - 10} ${yBot}H${X1 + 20}V${yBot + 12}H${x0 - 10}Z" fill="${cream}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="${apron}" fill="${creamDeep}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="${apron}" fill="url(#shadeh)"/>
    <path d="M${x0 - 12} ${yTop - 8}H${X1 + 20}V${yTop}H${x0 - 12}Z" fill="${cream}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>`;
}

// ---------------------------------------------------------------------------------------------
// The fire: ONE fire in the middle of the hearth (the owner, of version 2, whose flames ran from
// jamb to jamb: "the fire shouldn't go all the way to the edges of the fireplace; that's not how a
// fireplace works"). Logs stacked across a pair of brass andirons, flames rising from the logs and
// falling away toward both ends, embers under and just around them: the middle three fifths of
// the opening (FIRE). The firebox's brick floor is bare for 169 units at each side.
//
// The flames are a MOUND of eleven tongues, tallest in the middle and falling away to both ends
// (FLAMES). Each tongue is drawn ONCE: one leaning S that comes to a point (two of them part in
// two), as three nested layers of that one silhouette (deep orange with the ink line, a lighter
// orange, a pale yellow core at its foot), each the same shape drawn smaller toward the foot, and
// a fine line or two that follows its curve. The tongues lie over each other like leaves, the
// middle one in front. There is no second row of flame anywhere.
//
// What a word shows of it: the letters stand 155 units apart, and a tile hides what is behind it
// (a tile's body is about y 298 to 411; the four gaps between tiles are centred on x 367, 522,
// 677, 832, and are 43 units wide between lowercase tiles, less between UPPERCASE ones).
// - A tall tongue rises through each of the two gaps beside the middle letter, behind the joined
//   hands: its tip is at about y 307. A low one stands in each outer gap: about y 356. Beside the
//   end letters there is no fire at all.
// - **No tip stands higher than a tile's top** (y 298): the tallest tongue, in the middle, comes
//   to y 300, so behind a word it is hidden and no flame shows behind a letter's eyes.
// - The hands are at y 367 to 400. What is behind them is a tongue's two oranges and the front
//   log. The pale core is low and narrow (in a gap it ends at about y 364, and the gloves cover
//   most of it), so a white glove stands on orange, inside its own ink line.
// - Each andiron stands wholly behind a tile (the second letter's and the fourth's).
// ---------------------------------------------------------------------------------------------
const FIRE = { x0: 347, x1: 853 };
function fire(): string {
  const r = rng(11);
  const log = (x0: number, x1: number, yb: number, dia: number, rot: number, endRight: boolean) => {
    const cap = dia * 0.34;
    const cx = endRight ? x1 - cap : x0 + cap;
    let bark = "";
    let cracks = "";
    for (let x = x0 + 16; x < x1 - 30; x += 20 + r() * 18) bark += `M${n1(x)} ${n1(yb - dia * (0.5 + r() * 0.3))}h${n1(7 + r() * 13)}`;
    for (let x = x0 + 22; x < x1 - 36; x += 24 + r() * 26) cracks += `M${n1(x)} ${n1(yb - dia * (0.16 + r() * 0.22))}l${n1(4 + r() * 5)} ${n1(-2.5 + r() * 5)}l${n1(4 + r() * 5)} ${n1(-2.5 + r() * 5)}`;
    const body = `<rect x="${x0}" y="${n1(yb - dia)}" width="${x1 - x0}" height="${dia}" rx="${n1(dia / 2)}"`;
    return `<g transform="rotate(${rot} ${n1((x0 + x1) / 2)} ${yb})">${body} fill="#6f4b39"/>${body} fill="url(#logglow)"/>
      <rect x="${x0}" y="${n1(yb - dia)}" width="${x1 - x0}" height="${n1(dia * 0.5)}" rx="${n1(dia / 2)}" fill="url(#barkh)"/>
      <path d="${bark}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.6"/><path d="${cracks}" fill="none" stroke="${ember[0]}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${body} fill="none" stroke="${ink}" stroke-width="1.8"/>
      <ellipse cx="${n1(cx)}" cy="${n1(yb - dia / 2)}" rx="${n1(cap)}" ry="${n1(dia / 2 - 0.6)}" fill="#e0c597" stroke="${ink}" stroke-width="1.4"/><ellipse cx="${n1(cx)}" cy="${n1(yb - dia / 2)}" rx="${n1(cap * 0.52)}" ry="${n1(dia * 0.25)}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.6"/></g>`;
  };
  // One tongue of flame, as a path's data. Its foot is `a` each side of x = CX + d on the line YB,
  // and its tip is `h` above and `L` to one side. It is a swaying S: a fat foot, a body that sways
  // AWAY from the lean (by `sw`, a fifth of `a` unless given), and a slender neck that swings over
  // to the tip. Each side is two curves: the long back of the flame (`sweep`), and the side that
  // curls in under the tip (`curl`). `k` draws the same tongue smaller toward its foot (toward
  // `about`, another tongue's foot, for the second tip of a tongue that parts in two), which is
  // how a tongue's layers nest; `part` gives one side alone, for a line that follows the curve.
  const YB = 388;
  type Tongue = { d: number; a: number; h: number; L: number; sw?: number; twin?: Tongue };
  const tongue = (T: Tongue, k = 1, part = 0, about = T.d): string => {
    const m = T.L < 0 ? -1 : 1; // a tongue that leans left is the same drawing, turned over
    const [A, H, l, w] = [T.a * k, T.h * k, Math.abs(T.L) * k, (T.sw ?? T.a * 0.2) * k];
    const x0 = CX + about + (T.d - about) * k;
    const p = (u: number, v: number) => `${n1(x0 + m * u)} ${n1(YB - v)}`;
    const g = 0.48 * (l + w); // how hard the neck swings over, at the tip
    const sweep = `M${p(-A, 0)}C${p(-1.12 * A - 0.3 * w, 0.16 * H)} ${p(-0.745 * A - 1.09 * w - 0.09 * l, 0.3 * H)} ${p(-0.55 * A - w, 0.45 * H)}S${p(l - g - 0.12 * A, 0.8 * H)} ${p(l, H)}`;
    const curl = `C${p(l - g + 0.12 * A, 0.8 * H)} ${p(0.355 * A - 0.91 * w + 0.09 * l, 0.6 * H)} ${p(0.55 * A - w, 0.45 * H)}S${p(1.12 * A - 0.3 * w, 0.16 * H)} ${p(A, 0)}`;
    return part === 1 ? sweep : part === 2 ? `M${p(l, H)}${curl}` : `${sweep}${curl}Z`;
  };
  // The mound, from its two ends in to the middle (each tongue lies over the one outside it, and
  // the middle one over both its neighbours): the ends, in the outer gaps; the shoulders and the
  // tongues beside them, behind the second and the fourth letter; the two tall tongues that rise
  // through the gaps beside the middle letter; the two that flank the middle; and the middle.
  // Two of them part in two (`twin`: a second, lower tip on the same foot, leaning the other way).
  const FLAMES: Tongue[] = [
    { d: -234, a: 17, h: 31, L: 5, sw: 2 },
    { d: 233, a: 17, h: 33, L: -4, sw: 2 },
    { d: -178, a: 28, h: 52, L: -13, twin: { d: -164, a: 19, h: 41, L: 9, sw: 2 } },
    { d: 176, a: 28, h: 55, L: 11 },
    { d: -130, a: 26, h: 65, L: 12 },
    { d: 130, a: 26, h: 60, L: -12, twin: { d: 142, a: 18, h: 44, L: 8, sw: 2 } },
    { d: -79, a: 29, h: 81, L: 6, sw: 4 },
    { d: 78, a: 29, h: 80, L: -5, sw: 4 },
    { d: -40, a: 26, h: 66, L: -12 },
    { d: 42, a: 26, h: 63, L: 10 },
    { d: 0, a: 32, h: 88, L: 6 },
  ];
  // A tongue's layers are ONE silhouette, nested: the deep orange with the ink line, the lighter
  // orange, the pale core at its foot. A tongue that parts in two is two shapes on one foot: its
  // line is drawn first, twice as wide, and its orange over that, so no line shows between them.
  // (Each shape is filled as a path of its own: one leans left and one right, so they wind
  // opposite ways, and as ONE path their fill would leave a hole where they cross.)
  const flames = FLAMES.map((T) => {
    const both = (k: number) => [tongue(T, k), ...(T.twin ? [tongue(T.twin, k, 0, T.d)] : [])];
    const fill = (k: number, c: string) => both(k).map((d) => `<path d="${d}" fill="${c}"/>`).join("");
    const lines = tongue(T, 0.85, 1) + (T.twin ? tongue(T.twin, 0.85, 2, T.d) : T.h > 40 ? tongue(T, 0.5, 2) : "");
    const edge = T.twin ? `<path d="${both(1).join("")}" fill="none" stroke-width="3.2"/><g stroke="none">${fill(1, ember[2])}` : `<path d="${tongue(T)}" fill="${ember[2]}"/><g stroke="none">`;
    return `${edge}${fill(0.68, FLAME_MID)}${fill(0.3, ember[0])}</g><path d="${lines}" fill="none" stroke-width="0.9" opacity="0.42"/>`;
  }).join("");
  // (Version 3's flames took 134 numbers from this generator. The embers and the logs' marks keep the draws they had.)
  for (let k = 0; k < 134; k++) r();
  // The embers: glowing lumps under the logs and just around them, the hottest with no ink round them.
  const lumps = ["", "", "", ""];
  for (let k = 0; k < 112; k++) {
    const t = r();
    const heat = Math.min(3, Math.floor(r() * 2 + Math.abs(t - 0.5) * 2.3));
    lumps[heat] += `M${n1(FIRE.x0 - 2 + t * (FIRE.x1 - FIRE.x0 - 6))} ${n1(386.2 + r() * 7)}h${n1(3 + r() * 8)}`;
  }
  // An andiron: a turned brass upright on an arched foot, with a ball on top. The logs lie across the bar behind it.
  const dog = `<g id="dog"><path d="M-10 393C-10 386 -6 382.6 -2.6 381.6V362.4H2.6V381.6C6 382.6 10 386 10 393H5.6C5.4 388.8 3.4 386.8 0 386.8C-3.4 386.8 -5.4 388.8 -5.6 393Z" fill="${gold}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
    <ellipse cx="0" cy="371.4" rx="4.6" ry="5.8" fill="${gold}" stroke="${ink}" stroke-width="1.3"/><path d="M-4.8 378.2H4.8V381.4H-4.8ZM-4.8 360H4.8V363.2H-4.8Z" fill="${goldDeep}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="0" cy="353.8" r="6.2" fill="${gold}" stroke="${ink}" stroke-width="1.5"/><circle cx="0" cy="346" r="2" fill="${goldLite}" stroke="${ink}" stroke-width="1.1"/>
    <path d="M-3.7 352A4.5 4.5 0 0 1 0.5 349.3M-2.4 369.6V373" fill="none" stroke="${goldLite}" stroke-width="1.6" stroke-linecap="round"/><path d="M2 355.6h2.8M1.4 357.6h2.6M1.8 372h2M1.6 374h1.8" stroke="${ink}" stroke-width="0.8" opacity="0.55"/></g>`;
  return `<defs>${dog}</defs>${log(356, 520, 384.5, 18, -1.5, false)}${log(512, 692, 384, 18, 1.2, true)}${log(684, 844, 384.5, 18, 1.5, true)}${log(546, 654, 370.5, 15, -2.2, true)}
    <g stroke="${ink}" stroke-width="1.6" stroke-linejoin="round">${flames}</g>
    <rect x="${JL}" y="${YW - 24}" width="${JR - JL}" height="26" fill="url(#bed)"/>
    ${log(392, 596, 391, 14, 0.8, false)}${log(604, 808, 391, 14, -0.9, true)}
    ${use("dog", `transform="translate(430 0)"`)}${use("dog", `transform="translate(770 0)"`)}
    <g fill="none" stroke-linecap="round"><path d="${lumps[2]}${lumps[3]}" stroke="${ink}" stroke-width="4.6" opacity="0.7"/>
      <path d="${lumps[3]}" stroke="${ember[3]}" stroke-width="3.2"/><path d="${lumps[2]}" stroke="${ember[2]}" stroke-width="3.2"/><path d="${lumps[1]}" stroke="${ember[1]}" stroke-width="3.8"/><path d="${lumps[0]}" stroke="${hot}" stroke-width="3.6"/></g>`;
}

export function holidays2026(): string {
  const r = rng(3);

  // ---- the wall ----
  const wp = `<pattern id="wp" width="56" height="80" patternUnits="userSpaceOnUse" patternTransform="translate(${CX - 28} ${Y0 + 6})">
    <path d="M0 0C16 14 28 24 28 40C28 56 16 66 0 80M56 0C40 14 28 24 28 40C28 56 40 66 56 80" fill="none" stroke="${paperLine}" stroke-width="1.2" opacity="0.3"/>
    <path d="M28 -6L32 0L28 6L24 0ZM28 74L32 80L28 86L24 80ZM0 34L4 40L0 46L-4 40ZM56 34L60 40L56 46L52 40Z" fill="none" stroke="${paperLine}" stroke-width="1.1" opacity="0.36"/>
    <path d="${dotD(28, 40, 1.7)}${dotD(0, 0, 1.7)}${dotD(56, 0, 1.7)}${dotD(0, 80, 1.7)}${dotD(56, 80, 1.7)}" fill="${paperLine}" opacity="0.42"/></pattern>`;

  // ---- the floor: boards running to the hearth. Their ends fall in a pattern, as the Stage's do
  // (the owner, of the Stage's first floor: "I think the stagger could be a pattern"): rows of ends
  // that widen toward the front, each board butted on every other row and the next board on the
  // rows between. The rows are one length of board apart on the floor, drawn to this floor's own
  // vanishing point; these boards are two thirds as wide as the Stage's, so their lengths are too,
  // and there are nine rows where the Stage has six. No nails. An end the rug covers is left out.
  const bx = (k: number, y: number) => CX + (k * 34 * (y - VY)) / S0;
  let boards = "";
  for (let k = -23; k <= 23; k++) boards += `M${n1(bx(k, YW))} ${YW}L${n1(bx(k, Y1))} ${Y1}`;
  const rows = [10, 21, 34, 50, 68, 89, 115, 148, 190];
  let joints = "";
  for (let k = -24; k <= 23; k++) {
    rows.forEach((dy, j) => {
      if ((((k + j) % 2) + 2) % 2) return;
      const [xa, xb] = [bx(k, YW + dy), bx(k + 1, YW + dy)];
      if (xb < X0 || xa > X1 || (underRug(xa, YW + dy) && underRug(xb, YW + dy))) return;
      joints += `M${n1(xa)} ${YW + dy}H${n1(xb)}`;
    });
  }
  // (The first floor's ends fell at random, from this generator. The bricks' tints below keep the draws they had.)
  for (let k = -24; k <= 23; k++) for (let j = 0; j < 2; j++) if (!(j && r() < 0.45)) r();

  // ---- the chimney piece: brick, with a few bricks a shade off (only where brick shows) ----
  const CH = n1((YW - BT) / 20); // a course's height
  let dark = "";
  let lite = "";
  for (let j = 0; j < 20; j++) {
    for (let x = BL + (j % 2 ? 25.5 : 8.5) - 34; x < BR; x += 34) {
      const t = r();
      const y = BT + j * CH;
      if (t > 0.3 || (y > SPR - 8 && x > JL && x + 34 < JR)) continue;
      const [a, b] = [n1(Math.max(BL, x)), n1(Math.min(BR, x + 34))];
      const d = `M${a} ${n1(y)}h${n1(b - a)}v${CH}h${n1(a - b)}z`;
      if (t < 0.19) dark += d;
      else lite += d;
    }
  }
  const soffit = curveOf(quad([JL, SPR], [CX, CROWN], [JR, SPR], 26));
  const crownY = (SPR + CROWN) / 2;
  const opening = `M${JL} ${YW}V${SPR}Q${CX} ${CROWN} ${JR} ${SPR}V${YW}Z`;
  // the firebox, seen into: its back wall is the opening made smaller toward the vanishing point
  const kB = 0.833;
  const back = (x: number, y: number): Pt => [CX + (x - CX) * kB, VY + (y - VY) * kB];
  const [bxL, byF] = back(JL, YW).map(n1);
  const bxR = n1(2 * CX - bxL);
  const byS = n1(back(JL, SPR)[1]);
  const cheek = `M${JL} ${YW}V${SPR}L${bxL} ${byS}V${byF}Z`;
  const fbFloor = `M${JL} ${YW}L${bxL} ${byF}H${bxR}L${JR} ${YW}Z`;
  // the firebox's floor is brick: three courses seen from above, their joints staggered
  const fx = (k: number, y: number) => n1(CX + (k * 34 * (y - VY)) / (YW - VY));
  const courses = [byF, byF + 6.5, byF + 14.5, YW];
  let hearthBricks = `M${fx(-12.41, courses[1])} ${courses[1]}H${fx(12.41, courses[1])}M${fx(-12.41, courses[2])} ${courses[2]}H${fx(12.41, courses[2])}`;
  for (let c = 0; c < 3; c++) for (let k = -12; k <= 12; k++) hearthBricks += `M${fx(k + (c % 2) / 2, courses[c])} ${courses[c]}L${fx(k + (c % 2) / 2, courses[c + 1])} ${courses[c + 1]}`;
  const fy = YW + 4; // where the firelight comes from: the middle of the hearth
  let rays = "";
  for (let k = 0; k <= 44; k++) {
    const a = ((196 + (148 * k) / 44) * Math.PI) / 180;
    const [r0, r1] = [k % 2 ? 96 : 74, k % 2 ? 250 : 292];
    rays += `M${n1(CX + r0 * Math.cos(a) * 1.2)} ${n1(fy + r0 * Math.sin(a))}L${n1(CX + r1 * Math.cos(a) * 1.2)} ${n1(fy + r1 * Math.sin(a))}`;
  }
  // sparks: over the fire, above the letters' heads, and a few rising in the gaps between the letters
  let sparks = "";
  for (const [x, y, s] of [[452, 262, 1.5], [540, 246, 1.3], [628, 268, 1.8], [708, 250, 1.4], [596, 238, 1.2], [776, 272, 1.5], [398, 278, 1.3], [366, 262, 1.4], [838, 258, 1.4], [372, 322, 1.6], [517, 291, 1.5], [684, 293, 1.7], [829, 326, 1.5], [492, 270, 1.3], [664, 252, 1.3], [524, 332, 1.5], [676, 296, 1.5]]) sparks += dotD(x, y, s);
  const glints = `${star(566, 256, 4.6, hot)}${star(742, 240, 4, hot)}${star(470, 238, 3.6, hot)}${star(366, 300, 3.4, hot)}${star(836, 302, 3.4, hot)}`;
  // the arch's ring of bricks: the opening's own curve, and the same curve 17 units outside it
  const ringTop = offset(soffit, -17).p;
  const [e0, em, e1] = [ringTop[0], ringTop[13], ringTop[26]];
  const archRing = `<path d="M${JL} ${SPR}Q${CX} ${CROWN} ${JR} ${SPR}L${n1(e1[0])} ${n1(e1[1])}Q${CX} ${n1(2 * em[1] - (e0[1] + e1[1]) / 2)} ${n1(e0[0])} ${n1(e0[1])}Z" fill="${brickLite}" stroke="${ink}" stroke-width="1.7" stroke-linejoin="round"/><path d="${ticksD(soffit, 12.4, -17, 17)}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.6"/>
    <path d="M${CX - 14} ${crownY - 21}H${CX + 14}L${CX + 10} ${crownY + 4}H${CX - 10}Z" fill="${cream}" stroke="${ink}" stroke-width="1.9" stroke-linejoin="round"/><path d="M${CX - 9} ${crownY - 16.5}H${CX + 9}L${CX + 6.5} ${crownY - 0.5}H${CX - 6.5}Z" fill="none" stroke="${ink}" stroke-width="1" opacity="0.5"/>`;

  // ---- a wreath on the wall between the candles ----
  const wr = rng(7);
  const [wx, wy, wrad] = [CX, 78, 20];
  const wc = curveOf(arc(wx, wy, wrad, wrad, -90, 270, 40));
  const hang = `M${wx - 3} ${Y0}L${wx - 1.5} ${wy - wrad}M${wx + 3} ${Y0}L${wx + 1.5} ${wy - wrad}`;
  let wreath = `<path d="${hang}" stroke="${ink}" stroke-width="3.6"/><path d="${hang}" stroke="${red}" stroke-width="1.8"/>
    <circle cx="${wx}" cy="${wy}" r="${wrad}" fill="none" stroke="${ink}" stroke-width="12.5"/><circle cx="${wx}" cy="${wy}" r="${wrad}" fill="none" stroke="${greenDeep}" stroke-width="9.8"/>${leaves(wc, 7.4, 13, 4.8, 0.8, () => 1, wr)}`;
  for (const deg of [20, 92, 164, 236, 308]) wreath += berries(wx + wrad * Math.cos((deg * Math.PI) / 180), wy + wrad * Math.sin((deg * Math.PI) / 180), 2.9);

  // ---- the mantel: a lip, the shelf's edge, a gilt bead-and-reel, and the cove under it ----
  const cove = `M${BL - 2} ${MT + 30}H${BR + 2}L${BR} ${BT}H${BL}Z`;
  const mantel = `<path d="${cove}" fill="${creamDeep}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="${cove}" fill="url(#shadeh)"/>
    <rect x="${BL - 8}" y="${MT + 18}" width="${BR - BL + 16}" height="12" fill="${gold}" stroke="${ink}" stroke-width="1.6"/>${beadReelRun(BL - 8, BR + 8, MT + 18, 22, 12, ink, goldLite)}
    <rect x="${BL - 14}" y="${MT + 5}" width="${BR - BL + 28}" height="13" fill="${cream}" stroke="${ink}" stroke-width="2.4"/><path d="M${BL - 14} ${MT + 14.5}H${BR + 14}" stroke="${ink}" stroke-width="1" opacity="0.5"/>
    <rect x="${BL - 18}" y="${MT}" width="${BR - BL + 36}" height="5.5" rx="1.5" fill="${cream}" stroke="${ink}" stroke-width="2"/>`;

  // ---- the garland: four swags of leaves hung from the mantel, a bow at each fixing ----
  const lr = rng(19);
  const fix = [196, 398, 600, 802, 1004];
  const gy = MT + 29;
  let garland = "";
  for (let k = 0; k < 4; k++) {
    const [a, b] = [fix[k], fix[k + 1]];
    const c = curveOf(quad([a, gy], [(a + b) / 2, gy + 56], [b, gy], 24));
    const stem = `M${a} ${gy}Q${(a + b) / 2} ${gy + 56} ${b} ${gy}`;
    garland += `<path d="${stem}" fill="none" stroke="${ink}" stroke-width="13.5" stroke-linecap="round"/><path d="${stem}" fill="none" stroke="${greenDeep}" stroke-width="10.6" stroke-linecap="round"/>
      ${leaves(c, 8.4, 15.5, 5.4, 0.74, (s) => (s < c.len / 2 ? 1 : -1), lr)}
      <path d="${beadsD(offset(c, 1.5), 11.5, 2.3, 18)}" fill="${gold}" stroke="${ink}" stroke-width="0.9"/>`;
    for (const f of [0.27, 0.5, 0.73]) {
      const q = at(c, c.len * f);
      garland += berries(q.x, q.y + 5, 3.2);
    }
  }
  let bows = "";
  fix.forEach((x, i) => (bows += bow(x, gy - 1, i === 2 ? 1.15 : 0.9)));

  return `<defs>${clip("w")}${wp}
    ${hatch("wallh", 90, 5, ink, 1, 0.1)}${hatch("woodh", 0, 6, ink, 1, 0.22)}${hatch("knit", 62, 3.6, ink, 1, 0.22)}${hatch("shadeh", 0, 3, ink, 1, 0.3)}${hatch("rugh", 0, 3.2, ink, 1, 0.2)}
    ${hatch("nighth", 0, 4, "#17223f", 1.2, 0.4)}${hatch("barkh", 0, 2.6, ink, 1, 0.5)}${hatch("cheekh", 90, 4.5, ink, 1, 0.2)}
    <pattern id="bk" width="34" height="${n1(CH * 2)}" patternUnits="userSpaceOnUse" patternTransform="translate(${BL} ${n1(BT - CH / 2)})"><path d="M0 ${n1(CH / 2)}H34M0 ${n1(CH * 1.5)}H34M8.5 ${n1(CH / 2)}V${n1(CH * 1.5)}M25.5 ${n1(CH * 1.5)}V${n1(CH * 2)}M25.5 0V${n1(CH / 2)}" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.55"/></pattern>
    <pattern id="sootbk" width="44" height="30" patternUnits="userSpaceOnUse" patternTransform="translate(${CX} 200)"><path d="M0 7.5H44M0 22.5H44M11 7.5V22.5M33 22.5V30M33 0V7.5" fill="none" stroke="${ink}" stroke-width="1" opacity="0.15"/></pattern>
    <path id="open" d="${opening}"/><path id="cheek" d="${cheek}"/><clipPath id="fb"><path d="${opening}"/></clipPath>
    <linearGradient id="wtop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.32"/><stop offset="0.3" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <radialGradient id="cglow"><stop offset="0" stop-color="#ffe9b0" stop-opacity="0.72"/><stop offset="0.45" stop-color="#ffe9b0" stop-opacity="0.24"/><stop offset="1" stop-color="#ffe9b0" stop-opacity="0"/></radialGradient>
    <linearGradient id="fbk" gradientUnits="userSpaceOnUse" x1="0" y1="${crownY}" x2="0" y2="${YW}"><stop offset="0" stop-color="#653d31"/><stop offset="0.3" stop-color="#7e4a34"/><stop offset="0.62" stop-color="#9c603f"/><stop offset="1" stop-color="#b67c50"/></linearGradient>
    <radialGradient id="fglow" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${fy}" r="400" gradientTransform="translate(0 ${fy}) scale(1 0.48) translate(0 ${-fy})"><stop offset="0" stop-color="#ffdc8c" stop-opacity="0.95"/><stop offset="0.32" stop-color="#ffdc8c" stop-opacity="0.68"/><stop offset="0.62" stop-color="#ffdc8c" stop-opacity="0.3"/><stop offset="1" stop-color="#ffdc8c" stop-opacity="0"/></radialGradient>
    <radialGradient id="flglow"><stop offset="0" stop-color="#ffdf9a" stop-opacity="0.9"/><stop offset="0.6" stop-color="#ffdf9a" stop-opacity="0.42"/><stop offset="1" stop-color="#ffdf9a" stop-opacity="0"/></radialGradient>
    <radialGradient id="halo" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${YW}" r="300" gradientTransform="translate(0 ${YW}) scale(1 0.32) translate(0 ${-YW})"><stop offset="0" stop-color="#ffe7a0" stop-opacity="0.62"/><stop offset="1" stop-color="#ffe7a0" stop-opacity="0"/></radialGradient>
        <linearGradient id="soot" gradientUnits="userSpaceOnUse" x1="0" y1="${crownY}" x2="0" y2="${crownY + 80}"><stop offset="0" stop-color="${ink}" stop-opacity="0.32"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <radialGradient id="rayg" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${fy}" r="300" gradientTransform="translate(${CX} 0) scale(1.2 1) translate(${-CX} 0)"><stop offset="0.2" stop-color="${goldLite}" stop-opacity="0.62"/><stop offset="1" stop-color="${goldLite}" stop-opacity="0"/></radialGradient>
    <radialGradient id="bed" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${YW + 2}" r="${n1((FIRE.x1 - FIRE.x0) / 2 + 24)}" gradientTransform="translate(0 ${YW + 2}) scale(1 0.088) translate(0 ${-YW - 2})"><stop offset="0" stop-color="${hot}" stop-opacity="1"/><stop offset="0.5" stop-color="${ember[1]}" stop-opacity="0.85"/><stop offset="1" stop-color="${ember[1]}" stop-opacity="0"/></radialGradient>
    <linearGradient id="logglow" x1="0" y1="0" x2="0" y2="1"><stop offset="0.4" stop-color="${ember[1]}" stop-opacity="0"/><stop offset="1" stop-color="${ember[1]}" stop-opacity="0.7"/></linearGradient>
    <linearGradient id="chk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f5438"/><stop offset="1" stop-color="#c08656"/></linearGradient>
    <linearGradient id="tsh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${greenDeep}" stop-opacity="0.95"/><stop offset="0.62" stop-color="${greenDeep}" stop-opacity="0"/></linearGradient>
    <linearGradient id="contact" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.3"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <radialGradient id="spill" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${YW}" r="520" gradientTransform="translate(0 ${YW}) scale(1 0.2) translate(0 ${-YW})"><stop offset="0" stop-color="#ffdf9a" stop-opacity="0.7"/><stop offset="0.6" stop-color="#ffdf9a" stop-opacity="0.3"/><stop offset="1" stop-color="#ffdf9a" stop-opacity="0"/></radialGradient>
    <linearGradient id="rugf" gradientUnits="userSpaceOnUse" x1="0" y1="${RUG.yf + 6}" x2="0" y2="${RUG.yf + 96}"><stop offset="0" stop-color="#ffe6ad" stop-opacity="0.7"/><stop offset="1" stop-color="#ffe6ad" stop-opacity="0"/></linearGradient>
    <linearGradient id="jlit" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffdf9a" stop-opacity="0"/><stop offset="1" stop-color="#ffdf9a" stop-opacity="0.28"/></linearGradient>
    <radialGradient id="edge" cx="0.5" cy="0.5" r="0.75"><stop offset="0.62" stop-color="${ink}" stop-opacity="0"/><stop offset="1" stop-color="${ink}" stop-opacity="0.2"/></radialGradient></defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${YW - Y0}" fill="${wall}"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${YW - Y0}" fill="url(#wallh)"/><rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${YW - Y0}" fill="url(#wp)"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${YW - Y0}" fill="url(#wtop)"/>
    <circle cx="297" cy="${MT - 58}" r="70" fill="url(#cglow)"/><circle cx="903" cy="${MT - 58}" r="70" fill="url(#cglow)"/>
    ${casement()}
    <rect x="${X0}" y="${YW - 22}" width="${WIN.w}" height="22" fill="${cream}" stroke="${ink}" stroke-width="1.8"/><path d="M${X0} ${YW - 17}H${X1}" stroke="${ink}" stroke-width="1" opacity="0.5"/>

    <rect x="${X0}" y="${YW}" width="${WIN.w}" height="${Y1 - YW}" fill="${wood}"/><rect x="${X0}" y="${YW}" width="${WIN.w}" height="${Y1 - YW}" fill="url(#woodh)"/>
    <path d="${boards}" stroke="${ink}" stroke-width="1.6" opacity="0.5" fill="none"/>
    <path d="${joints}" stroke="${ink}" stroke-width="1.6" opacity="0.52" fill="none"/>
    <rect x="${X0}" y="${YW}" width="${WIN.w}" height="26" fill="url(#contact)"/>
    <rect x="${X0}" y="${YW}" width="${WIN.w}" height="110" fill="url(#spill)"/>
    <line x1="${X0}" y1="${YW}" x2="${X1}" y2="${YW}" stroke="${ink}" stroke-width="2.6"/>

    <rect x="${BL}" y="${BT}" width="${BR - BL}" height="${YW - BT}" fill="${brick}"/>
    <path d="${dark}" fill="${ink}" opacity="0.13"/><path d="${lite}" fill="#f6d9b8" opacity="0.3"/>
    <rect x="${BL}" y="${BT}" width="${BR - BL}" height="${YW - BT}" fill="url(#bk)"/>
    <rect x="${JL - 12}" y="${SPR}" width="12" height="${YW - SPR}" fill="url(#jlit)"/><rect x="${JR}" y="${SPR}" width="12" height="${YW - SPR}" fill="url(#jlit)" transform="translate(${2 * JR + 12} 0) scale(-1 1)"/>
    <rect x="${BL}" y="${BT}" width="${BR - BL}" height="${YW - BT}" fill="none" stroke="${ink}" stroke-width="2.6"/>

    ${use("open", `fill="url(#fbk)"`)}
    <g clip-path="url(#fb)">
      <rect x="${JL}" y="186" width="${JR - JL}" height="${YW - 186}" fill="url(#sootbk)"/>
      <rect x="${JL}" y="186" width="${JR - JL}" height="${YW - 186}" fill="url(#fglow)"/>
      <rect x="${JL}" y="186" width="${JR - JL}" height="${crownY - 186 + 80}" fill="url(#soot)"/>
      <rect x="${JL}" y="${YW - 96}" width="${JR - JL}" height="96" fill="url(#halo)"/>
      <path d="${rays}" fill="none" stroke="url(#rayg)" stroke-width="1.3"/>
      <path d="${sparks}" fill="${hot}" opacity="0.85"/>${glints}
      ${use("cheek", `fill="url(#chk)"`)}${use("cheek", `fill="url(#cheekh)"`)}
      <g transform="translate(${2 * CX} 0) scale(-1 1)">${use("cheek", `fill="url(#chk)"`)}${use("cheek", `fill="url(#cheekh)"`)}</g>
      <path d="M${bxL} ${byS}Q${CX} ${n1(back(CX, CROWN)[1])} ${bxR} ${byS}M${bxL} ${byS}V${byF}M${bxR} ${byS}V${byF}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.4"/>
      <path d="${fbFloor}" fill="#be8c60" stroke="${ink}" stroke-width="1.2" stroke-opacity="0.6"/>
      <ellipse cx="${CX}" cy="${YW - 9}" rx="${n1((FIRE.x1 - FIRE.x0) / 2 + 40)}" ry="24" fill="url(#flglow)"/>
      <path d="${hearthBricks}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.3"/>
      ${fire()}
    </g>
    ${use("open", `fill="none" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"`)}
    ${archRing}
    ${mantel}
    ${garland}${bows}
    ${stocking(150, BT - 4, 1, 1.12, red, redDeep, "sk1")}${stocking(1050, BT - 4, -1, 1.12, green, greenDeep, "sk2")}
    ${candle(297, MT)}${candle(903, MT)}${wreath}

    ${TUB_SHADOW}${rug()}
    ${tree()}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#edge)"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.07"/>
  </g>`;
}
// Not a dark face: its values are the Stage's (a red wall, a deep ground behind the word, a pale
// floor), and asleep it reads at the usual fade (both settings were looked at in version 1).
