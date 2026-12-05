/**
 * More of the engraver's kit, beside ./engrave. Pieces that draw ALONG a curve (a rope, a fringe,
 * a row of beads, a band beside an edge, lines that follow a fold), and the small ornaments the
 * faces share (a tassel, a boss, a bead-and-reel moulding). The faces in ./faces draw with them.
 *
 * The same rules as ./engrave: plain shapes only, every number finite and rounded, nothing fetched.
 */
import { n1 } from "./engrave";

export type Pt = readonly [number, number];
/** A curve as short straight pieces: its points, and the length walked to each. */
export interface Curve {
  p: Pt[];
  s: number[];
  len: number;
}

export function curveOf(p: Pt[]): Curve {
  const s = [0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { p, s, len: s[s.length - 1] };
}
export function cubic(a: Pt, b: Pt, c: Pt, d: Pt, steps = 36): Pt[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]] as Pt;
  });
}
export function quad(a: Pt, q: Pt, b: Pt, steps = 28): Pt[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * q[0] + t * t * b[0], u * u * a[1] + 2 * u * t * q[1] + t * t * b[1]] as Pt;
  });
}
export function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, steps = 40): Pt[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / steps) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as Pt;
  });
}
/** Pieces end to end (a joint is kept once). */
export const join = (...parts: Pt[][]): Pt[] => parts.flatMap((q, i) => (i ? q.slice(1) : q));

/** The point `dist` along a curve, and the direction of travel there (a unit vector). */
export function at(c: Curve, dist: number): { x: number; y: number; tx: number; ty: number } {
  const d = Math.max(0, Math.min(c.len, dist));
  let k = 1;
  while (k < c.p.length - 1 && c.s[k] < d) k++;
  const [ax, ay] = c.p[k - 1];
  const [bx, by] = c.p[k];
  const seg = c.s[k] - c.s[k - 1];
  const f = seg > 0 ? (d - c.s[k - 1]) / seg : 0;
  // the direction from the points either side, so a row of marks turns smoothly at a joint
  const [px, py] = c.p[Math.max(0, k - 2)];
  const [qx, qy] = c.p[Math.min(c.p.length - 1, k + 1)];
  const h = Math.hypot(qx - px, qy - py) || 1;
  return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f, tx: (qx - px) / h, ty: (qy - py) / h };
}
/** A curve beside this one: `d` units to the RIGHT of the direction of travel (on screen: travelling down, to the left). `d` may change along it (t from 0 to 1). */
export function offset(c: Curve, d: number | ((t: number) => number)): Curve {
  const f = typeof d === "number" ? () => d : d;
  return curveOf(
    c.p.map((_, i) => {
      const q = at(c, c.s[i]);
      const w = f(c.len ? c.s[i] / c.len : 0);
      return [q.x - q.ty * w, q.y + q.tx * w] as Pt;
    }),
  );
}
/** A curve between two others (0 = the first, 1 = the second). The two must have the same number of points. */
export function between(a: Curve, b: Curve, t: number): Curve {
  return curveOf(a.p.map((p, i) => [p[0] + (b.p[i][0] - p[0]) * t, p[1] + (b.p[i][1] - p[1]) * t] as Pt));
}
export const pathD = (p: readonly Pt[], move = "M") => p.map((q, i) => `${i ? "L" : move}${n1(q[0])} ${n1(q[1])}`).join("");
/** The closed shape between two curves. */
export const bandD = (a: Curve, b: Curve) => `${pathD(a.p)}${pathD([...b.p].reverse(), "L")}Z`;

const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;
/** Round beads `gap` apart along a curve, as ONE path. */
export function beadsAlong(c: Curve, gap: number, r: number, color: string, opacity = 1, inset = 0): string {
  const span = c.len - inset * 2;
  const count = Math.max(1, Math.round(span / gap));
  let d = "";
  for (let i = 0; i <= count; i++) {
    const q = at(c, inset + (i / count) * span);
    d += dot(q.x, q.y, r);
  }
  return `<path d="${d}" fill="${color}" opacity="${opacity}"/>`;
}
/** Threads hanging straight down from a curve: a fringe. ONE path. `len` may change along it. */
export function fringeD(c: Curve, gap: number, len: number | ((t: number) => number)): string {
  const f = typeof len === "number" ? () => len : len;
  const count = Math.max(1, Math.round(c.len / gap));
  let d = "";
  for (let i = 0; i <= count; i++) {
    const q = at(c, (i / count) * c.len);
    d += `M${n1(q.x)} ${n1(q.y)}v${n1(f(i / count))}`;
  }
  return d;
}
/** Short strokes across a curve, `len` long, starting `from` units to its right: an edge's shading, or a rope's twist when `lean` slants them. */
export function ticksD(c: Curve, gap: number, from: number, len: number | ((t: number) => number), lean = 0, inset = 0): string {
  const f = typeof len === "number" ? () => len : len;
  const span = c.len - inset * 2;
  const count = Math.max(1, Math.round(span / gap));
  let d = "";
  for (let i = 0; i <= count; i++) {
    const s = inset + (i / count) * span;
    const a = at(c, s);
    const l = f(i / count);
    const b = at(c, s + lean);
    d += `M${n1(a.x - a.ty * from)} ${n1(a.y + a.tx * from)}L${n1(b.x - b.ty * (from + l))} ${n1(b.y + b.tx * (from + l))}`;
  }
  return d;
}
/** A twisted cord along a curve: its body, an ink line down each side, and the twist. */
export function rope(c: Curve, w: number, fill: string, ink: string, sw = 1.4): string {
  const body = pathD(c.p);
  return `<path d="${body}" fill="none" stroke="${ink}" stroke-width="${n1(w + sw * 2)}" stroke-linecap="round"/><path d="${body}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round"/>
    <path d="${ticksD(c, w * 0.62, -w / 2, w, w * 0.7, w * 0.3)}" fill="none" stroke="${ink}" stroke-width="${n1(sw * 0.8)}" stroke-linecap="round" opacity="0.7"/>`;
}
/** A scalloped line along a curve: `n` scallops, each bulging `depth` to the curve's right. */
export function scallopD(c: Curve, n: number, depth: number, move = "M"): string {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = at(c, (i / n) * c.len);
    const m = at(c, ((i + 0.5) / n) * c.len);
    const b = at(c, ((i + 1) / n) * c.len);
    if (!i) d += `${move}${n1(a.x)} ${n1(a.y)}`;
    d += `Q${n1(m.x - m.ty * depth * 2)} ${n1(m.y + m.tx * depth * 2)} ${n1(b.x)} ${n1(b.y)}`;
  }
  return d;
}

/** A boss: a small round ornament with a scalloped rim, where a swag is gathered or a rope is tied. */
export function boss(x: number, y: number, r: number, fill: string, ink: string, lite: string, petals = 8): string {
  let rim = "";
  for (let i = 0; i < petals; i++) {
    const a0 = (i / petals) * Math.PI * 2;
    const a1 = ((i + 1) / petals) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    if (!i) rim += `M${n1(x + r * Math.cos(a0))} ${n1(y + r * Math.sin(a0))}`;
    rim += `Q${n1(x + r * 1.42 * Math.cos(am))} ${n1(y + r * 1.42 * Math.sin(am))} ${n1(x + r * Math.cos(a1))} ${n1(y + r * Math.sin(a1))}`;
  }
  return `<path d="${rim}Z" fill="${fill}" stroke="${ink}" stroke-width="${n1(Math.max(1.2, r * 0.16))}" stroke-linejoin="round"/><circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r * 0.62)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.7"/><circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r * 0.3)}" fill="${lite}" stroke="${ink}" stroke-width="1"/>`;
}

/**
 * A tassel hung from (x, y): a cord, a turned head, a collar, and a skirt of threads with a
 * scalloped foot. `k` scales it; at 1 it is 32 units wide and 98 long.
 */
export function tassel(x: number, y: number, k: number, o: { gold: string; deep: string; lite: string; ink: string }, cord = 26): string {
  const sw = (v: number) => n1(Math.max(1, v * Math.sqrt(k)));
  const c = cord;
  let threads = "";
  for (const f of [-0.72, -0.36, 0, 0.36, 0.72]) threads += `M${n1(f * 8)} ${c + 30}C${n1(f * 9)} ${c + 46} ${n1(f * 14)} ${c + 58} ${n1(f * 15.4)} ${c + 68}`;
  return `<g transform="translate(${n1(x)} ${n1(y)}) scale(${k})">
    <path d="M0 0V${c + 2}" stroke="${o.ink}" stroke-width="${n1(5.6)}" stroke-linecap="round"/><path d="M0 0V${c + 2}" stroke="${o.gold}" stroke-width="3" stroke-linecap="round"/>
    <path d="M-9 ${c + 27}C-10 ${c + 44} -15.5 ${c + 56} -16 ${c + 68}q4 6 8 0q4 6 8 0q4 6 8 0q4 6 8 0C15.5 ${c + 56} 10 ${c + 44} 9 ${c + 27}Z" fill="${o.gold}" stroke="${o.ink}" stroke-width="${sw(1.8)}" stroke-linejoin="round"/>
    <path d="${threads}" fill="none" stroke="${o.ink}" stroke-width="${sw(1)}" opacity="0.55"/>
    <path d="M-11.4 ${c + 41}Q0 ${c + 45.5} 11.4 ${c + 41}" fill="none" stroke="${o.ink}" stroke-width="${sw(1.2)}" opacity="0.8"/>
    <rect x="-10" y="${c + 22.5}" width="20" height="5.5" rx="2.4" fill="${o.deep}" stroke="${o.ink}" stroke-width="${sw(1.5)}"/>
    <rect x="-7.5" y="${c + 18}" width="15" height="5" rx="2.2" fill="${o.gold}" stroke="${o.ink}" stroke-width="${sw(1.5)}"/>
    <circle cx="0" cy="${c + 9.5}" r="9.5" fill="${o.gold}" stroke="${o.ink}" stroke-width="${sw(1.8)}"/>
    <path d="M-5.6 ${c + 6}A6.6 6.6 0 0 1 0.6 ${c + 3}" fill="none" stroke="${o.lite}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M-9.2 ${c + 11}Q0 ${c + 15} 9.2 ${c + 11}" fill="none" stroke="${o.ink}" stroke-width="${sw(1)}" opacity="0.6"/>
  </g>`;
}

/** A bead-and-reel moulding along a level band from x0 to x1 (its top at y, `h` tall), drawn as
 *  real shapes: whole beads only, centred, so the first and last sit the same distance from their
 *  ends, with each bead's two reels after it (and the reels of the bead before the first) where they
 *  fit inside the band. The same look as `beadReel`'s repeat, but never a `<pattern>`: the server
 *  draws a pattern's tile at a whole number of PIXELS at the picture's size, so a long repeat drifts
 *  (the Marquee's 24.133-unit tile came out at 24 px in a 1200 px picture and 39 px at 1920, and
 *  its last bead moved by up to 6 units). Two paths: the beads, then the reels. */
export function beadReelRun(x0: number, x1: number, y: number, pitch: number, h: number, ink: string, lite: string): string {
  const m = y + h / 2;
  const r = n1(h * 0.3);
  const rx = n1(r * 1.25);
  const n = Math.round((x1 - x0) / pitch);
  const c0 = x0 + (x1 - x0 - (n - 1) * pitch) / 2;
  let beads = "";
  let reels = "";
  const reel = (x: number) => {
    if (x >= x0 + 0.6 && x <= x1 - 0.6) reels += `M${n1(x)} ${n1(m - r)}V${n1(m + r)}`;
  };
  reel(c0 - 0.6 * pitch);
  reel(c0 - 0.44 * pitch);
  for (let i = 0; i < n; i++) {
    const c = c0 + i * pitch;
    beads += `M${n1(c - rx)} ${n1(m)}a${rx} ${r} 0 1 0 ${n1(2 * rx)} 0a${rx} ${r} 0 1 0 ${n1(-2 * rx)} 0Z`;
    reel(c + 0.4 * pitch);
    reel(c + 0.56 * pitch);
  }
  return `<path d="${beads}" fill="${lite}" stroke="${ink}" stroke-width="1.1"/><path d="${reels}" stroke="${ink}" stroke-width="1.2"/>`;
}

/** A bead-and-reel moulding as a pattern `pitch` long and `h` tall: a bead, then two thin reels. */
export function beadReel(id: string, pitch: number, h: number, ink: string, lite: string, transform = ""): string {
  const m = h / 2;
  const r = n1(h * 0.3);
  return `<pattern id="${id}" width="${pitch}" height="${h}" patternUnits="userSpaceOnUse"${transform ? ` patternTransform="${transform}"` : ""}><ellipse cx="${n1(pitch * 0.34)}" cy="${m}" rx="${n1(r * 1.25)}" ry="${r}" fill="${lite}" stroke="${ink}" stroke-width="1.1"/><path d="M${n1(pitch * 0.74)} ${n1(m - r)}V${n1(m + r)}M${n1(pitch * 0.9)} ${n1(m - r)}V${n1(m + r)}" stroke="${ink}" stroke-width="1.2"/></pattern>`;
}

/** Fine lines fanning from a strip at the top to a wider strip below: light, as an engraver rules it. */
export function raysD(cx: number, y0: number, half0: number, y1: number, half1: number, n: number): string {
  let d = "";
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
    d += `M${n1(cx + t * half0)} ${n1(y0)}L${n1(cx + t * half1)} ${n1(y1)}`;
  }
  return d;
}
