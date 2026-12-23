/**
 * Harbor Sunset: New Year 2027's harbor (./newyear2027) on a summer evening. The same jetty, posts, far
 * shore, and hall, with the sun going down behind the town, clouds, gulls, and two boats.
 *
 * The owner asked for it on 2026-12-23: "same 'location' but at sunset w/clouds and birds and 2
 * boats instead of 1 (and anything else you recommend)", and locked its third version the same day:
 * "harbor sunset v3 is beautiful; lock it in". A Shop face (decisions.md #144). Its art is pinned.
 *
 * THE LIGHT is one sun, low at the left (SX, SY), its foot behind the roofs. Everything follows it:
 * the clouds are lit from under, their tops in shade; both posts are bright on their left edge; and
 * the posts' shadows run away from the point on the horizon under the sun.
 *
 * THE REFLECTION is worked out as New Year's are. The sun lies straight below itself, as far under
 * the far waterline as it stands over it (2 x HZ - SY). The town hides the sun's foot, so next to
 * the shore the water shows the TOWN, and the sun's path begins where the roofs' reflection ends.
 * Ripples draw it out toward us, behind the jetty and in front of it. It keeps between the mooring
 * post and the first pile, so nothing stands across it.
 *
 * VERSION 2, to the owner's notes: the clouds did not "look quite right" (heaps with a flat base; now
 * long soft layers in banks, as an evening sky has), and the water should not be "exactly the same
 * color as the sky" (it has its own cool blue now).
 *
 * SIZE means distance: the clouds high up are near and deep and run off the card, and those by the
 * horizon are thin and pale; the same for the gulls. Quiet behind the word: only sky and water.
 *
 * Added to what he asked for, and easy to strike: the gull on the post (`percher`), the first lit
 * windows, and the hall's clock at eight. No <pattern>: every ruling is real lines.
 */
import { n1, rng } from "../engrave";
import { X0, X1, Y0, Y1, clip, lightPool } from "../faceParts";
import { at, curveOf, pathD, quad, rope, type Pt } from "../kit";

const W = X1 - X0;
const VX = 600;
const HZ = 322; // the far waterline: the eye's height
const PF = 408; // the deck's far edge,
const NF = 508; // its near edge,
const NW = 531; // and the foot of the beam under it, where the near water begins
const SX = 166; // the sun
const SY = 274;
const SR = 38;

const INK = "#2e2138";
const FAR = "#6d4a6b"; // the far shore's line: lighter, as distance is
const CREAM = "#fff1d0";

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


// ---- the clouds ---------------------------------------------------------------------------------
/** A smooth line through points (each piece a cubic). */
function smooth(q: readonly Pt[], move = "M"): string {
  let d = `${move}${n1(q[0][0])} ${n1(q[0][1])}`;
  for (let i = 0; i < q.length - 1; i++) {
    const [a, b, c, e] = [q[Math.max(0, i - 1)], q[i], q[i + 1], q[Math.min(q.length - 1, i + 2)]];
    d += `C${n1(b[0] + (c[0] - a[0]) / 6)} ${n1(b[1] + (c[1] - a[1]) / 6)} ${n1(c[0] - (e[0] - b[0]) / 6)} ${n1(c[1] - (e[1] - b[1]) / 6)} ${n1(c[0])} ${n1(c[1])}`;
  }
  return d;
}
/** One layer of evening cloud: long, with a low rolling back and thin ends, lit along its foot.
 *  It has no outline (a cloud is soft); its shade is a few rules. `c` is its back, its middle, its light. */
function layer(x0: number, x1: number, y: number, h: number, seed: number, c: readonly [string, string, string]): string {
  const r = rng(seed);
  const L = x1 - x0;
  const n = Math.max(2, Math.round(L / 105));
  const rise = (t: number) => Math.sin(Math.PI * t) ** 0.62;
  const back: Pt[] = [[x0, y]];
  for (let i = 1; i < n * 2; i++) { const t = i / (n * 2); back.push([x0 + L * (t + (r() - 0.5) * 0.02), y - h * rise(t) * (i % 2 ? 0.86 + r() * 0.3 : 0.7 + r() * 0.12)]); }
  back.push([x1, y]);
  const foot: Pt[] = [[x1, y], [x0 + L * 0.8, y + h * 0.13], [x0 + L * 0.5, y + h * 0.2], [x0 + L * 0.2, y + h * 0.12], [x0, y]];
  const upTo = (k: number, w: number): Pt[] => Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [x0 + L * (0.03 + 0.94 * t), y - h * k * rise(0.04 + 0.92 * t) * (1 + (i % 2 ? w : -w))] as Pt; });
  const under = (top: Pt[]) => `${smooth(top)}${smooth([top[6], foot[1], foot[2], foot[3], top[0]], "L")}Z`;
  let rule = "";
  for (let f = 0.5; f < 0.9; f += 4.2 / h) { const k = 0.08 + 0.34 * f * f; rule += `M${n1(x0 + L * (k + r() * 0.06))} ${n1(y - h * f)}H${n1(x1 - L * (k + r() * 0.06))}`; }
  // its foot drawn out past the ends, and a thread adrift underneath
  const wisp = `M${n1(x0 - L * (0.03 + r() * 0.05))} ${n1(y + 0.6)}H${n1(x0 + L * 0.05)}M${n1(x1 - L * 0.05)} ${n1(y + 0.6)}H${n1(x1 + L * (0.03 + r() * 0.05))}M${n1(x0 + L * (0.3 + r() * 0.3))} ${n1(y + h * 0.2 + 5)}h${n1(L * (0.14 + r() * 0.1))}`;
  return line(wisp, c[2], 1.5, 0.6) + fill(`${smooth(back)}${smooth(foot, "L")}Z`, c[0]) + fill(under(upTo(0.42, 0.16)), c[1]) + fill(under(upTo(0.15, 0.3)), c[2]) + (rule ? line(rule, "#5b3f6b", 1, 0.24) : "");
}

// ---- the gulls ----------------------------------------------------------------------------------
/** A gull on the wing, `s` its size (and its distance), tipped by `tip` degrees. */
function gull(x: number, y: number, s: number, tip: number, flip = 1): string {
  const wings = "M-35 -7Q-21 -19 -5 -3Q0 -6 6 -3Q22 -20 37 -10Q22 -10 8 4Q1 8 -7 4Q-19 -8 -35 -7Z";
  const t = `transform="translate(${x} ${y}) rotate(${tip}) scale(${n1(s * flip * 100) } ${n1(s * 100)}) scale(0.01)"`;
  if (s < 0.6) return `<path ${t} d="${wings}" fill="#5b3f6b" fill-opacity="${s < 0.4 ? 0.6 : 0.78}"/>`;
  return (
    `<g ${t}><path d="${wings}" fill="${CREAM}" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>` +
    `<path d="M-35 -7Q-29 -12.5 -23 -12.4Q-26 -9 -26 -7.8Q-30 -7.6 -35 -7ZM37 -10Q31 -15 25 -14Q27.500 -11 27 -9.7Q32 -10.300 37 -10Z" fill="${INK}"/>` +
    `<path d="M-19 -8Q-10 -4 -5 2M20 -9Q11 -4 7 2" fill="none" stroke="${INK}" stroke-width="1" stroke-opacity="0.4"/>` +
    `<path d="M-1 6.500L1.500 12L4 6Z" fill="#e8913f" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/></g>`
  );
}

export function harborsunset(): string {
  const r = rng(27);

  // ---- the sky: clear level bands, from a cool violet down to the light -------------------------
  const sky = bands(Y0, HZ, [["#81719f", 44], ["#a07ea6", 40], ["#c38fa5", 40], ["#e2a09c", 40], ["#f3b697", 40], ["#fbcd9f", 40], ["#fde3b6", 40]]);
  let rules = "";
  for (const [a, b, w, o] of [[Y0 + 2.5, 84, 1.3, 0.3], [84, 124, 1.15, 0.24], [124, 164, 1, 0.18], [164, 204, 0.9, 0.12]] as const) {
    let d = "";
    for (let y = a + ((5 - ((a - Y0 - 2.5) % 5)) % 5); y < b; y += 5) d += `M${X0} ${n1(y)}H${X1}`;
    rules += line(d, "#5b3f6b", w, o);
  }
  // One function draws the three discs. Written out one after another, the build's minifier joined
  // them wrongly and cut the end off two (scripts/check-bundle-art.ts holds every face against that).
  const disc = (r: number, ink: string) => `<circle cx="${SX}" cy="${SY}" r="${r}" ${ink}/>`;
  const sun = [
    disc(150, 'fill="url(#hsg)"'),
    disc(SR, 'fill="#fff6d6" stroke="#f0a261" stroke-width="2"'),
    disc(SR - 6, 'fill="none" stroke="#f6bd7c" stroke-width="1" stroke-opacity="0.7"'),
  ].join("");
  // the clouds: banks of long layers, high ones deep and cut by the frame, low ones thin and pale;
  // the nearer a layer is to the sun, the brighter its foot
  const HIGH = ["#74507f", "#bd7288", "#ffc293"] as const;
  const SIDE = ["#8f6089", "#dc8785", "#ffd9a0"] as const;
  const MID = ["#b87792", "#e8978c", "#ffd9a8"] as const;
  const LOW = ["#ee9f8d", "#f6b394", "#ffe2b0"] as const;
  const clouds =
    layer(772, 1260, 96, 40, 3, HIGH) + layer(866, 1290, 127, 25, 8, HIGH) + layer(752, 972, 141, 11, 5, MID) + layer(972, 1176, 156, 10, 9, MID) +
    layer(-70, 286, 86, 34, 6, SIDE) + layer(-60, 352, 119, 22, 12, SIDE) + layer(66, 262, 146, 10, 4, MID) +
    layer(398, 596, 184, 13, 7, MID) + layer(462, 560, 199, 6, 2, MID) +
    layer(604, 850, 222, 8, 10, LOW) + layer(284, 470, 234, 7, 11, LOW) + layer(872, 1012, 240, 6, 13, LOW);
  const gulls = gull(618, 104, 1.12, -8) + gull(690, 166, 0.74, 6, -1) + gull(434, 112, 0.52, -5) + gull(478, 92, 0.44, 7) + gull(398, 84, 0.36, -4) + gull(884, 196, 0.34, 5) + gull(916, 186, 0.3, -6);

  // ---- the far shore: New Year's, with the light behind it --------------------------------------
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
  const [WALL, ROOF, PALE] = ["#b0849a", "#91698a", "#c69aa3"];
  const upL = row((x) => hillTop(x) + 5, X0 - 4, 214, () => 8, 0.16);
  const upR = row((x) => hillTop(x) + 5, 978, X1 + 4, () => 8, 0.16);
  const HALL = [TX - 40, TX + 40] as const;
  const q1 = row(() => QUAY, X0 - 6, HALL[0], (x) => 10 + side(x) * 10, 0.2);
  const q2 = row(() => QUAY, HALL[1], X1 + 4, () => 19, 0.26);
  const face = 256;
  const GLASS = "#ffe6a6";
  let tall = "";
  for (const dx of [-32, -22, 22, 32]) tall += `M${TX + dx - 2} 311V301Q${TX + dx} 297.5 ${TX + dx + 2} 301V311Z`;
  const hall =
    fill(`M${HALL[0] - 2} 293L${HALL[0] + 9} 280H${HALL[1] - 9}L${HALL[1] + 2} 293Z`, ROOF) +
    fill(box(HALL[0], 293, 80, QUAY - 293), WALL) +
    fill(box(TX - 12, 243, 24, QUAY - 243), WALL) +
    // the sun is off to the left: that edge of the tower takes it, the other is in shade
    fill(box(TX - 12, 244, 4, 49), "#f3bd9c", 0.85) +
    fill(box(TX + 6, 243, 6, QUAY - 243), ROOF, 0.55) +
    fill(`${box(TX - 14, 240, 28, 4)}${box(TX - 13, 270, 26, 3)}M${TX - 13} 240L${TX} 213L${TX + 13} 240Z`, ROOF) +
    line(`M${HALL[0]} 293H${TX - 12}M${TX + 12} 293H${HALL[1]}M${TX - 14} 244H${TX + 14}M${TX - 13} 273H${TX + 13}M${TX - 12} 244V${QUAY}M${TX + 12} 244V${QUAY}M${TX} 213V206`, FAR, 0.9, 0.45) +
    fill(`${tall}M${TX - 3.4} ${QUAY}V304Q${TX} 299 ${TX + 3.4} 304V${QUAY}Z`, GLASS, 0.95) +
    `<circle cx="${TX}" cy="${face}" r="8.8" fill="#fff3d2" stroke="${FAR}" stroke-width="1.2" stroke-opacity="0.8"/>` +
    // eight: the long hand up, the short one down to the left
    line(`M${TX} ${face}V${face - 6.4}`, INK, 1.4, 0.85) + line(`M${TX} ${face}l-3.8 2.2`, INK, 2, 0.85);
  const houses = (h: ReturnType<typeof row>, wall: string, roof: string, o: number) => fill(h.walls, wall) + fill(h.roofs, roof) + line(h.eaves, FAR, 0.9, o) + fill(h.panes, GLASS, 0.95);
  const town =
    fill(hill, "#c593a0") +
    houses(upL, PALE, "#b1859a", 0.25) + houses(upR, PALE, "#b1859a", 0.25) +
    houses(q1, WALL, ROOF, 0.36) + houses(q2, WALL, ROOF, 0.36) + hall +
    fill(box(X0, QUAY, W, HZ - QUAY + 1), "#85607f") + line(`M${X0} ${QUAY}H${X1}`, FAR, 1.1, 0.5);

  // ---- the water ---------------------------------------------------------------------------------
  // It takes the sky's light, but it has a colour of its own: cooler and darker than the sky over
  // it, and bluer toward us, where we look down INTO it and less of the sky comes back. The sky is
  // in it only as warm glints, most of them far off.
  const farWater = bands(HZ, PF, [["#b9a4b4", 12], ["#9c9bb5", 18], ["#8290b0", 25], ["#6d83a6", 31]]);
  let ripples = "";
  for (let i = 0; i < 84; i++) { const t = r(); const y = HZ + 5 + t * 76; ripples += `M${n1(X0 + r() * W)} ${n1(y)}h${n1(8 + t * 24)}`; }
  let glints = "";
  for (let i = 0; i < 120; i++) { const t = r() ** 1.5; const y = HZ + 5 + t * 78; glints += `M${n1(X0 + r() * W)} ${n1(y)}h${n1(6 + t * 20)}`; }
  // the town lying in the water: as deep as its roofs are high, level strokes that thin out
  const roofAt = (x: number) => QUAY - Math.min(hillTop(x) - 9, QUAY - 14 - side(x) * 12);
  let townLies = "";
  for (let y = HZ + 3; y < HZ + 52; y += 4.6)
    for (let x = X0 - r() * 20; x < X1; ) { const l = 12 + r() * 26; const deepest = Math.abs(x + l / 2 - TX) < 13 ? 104 : roofAt(x + l / 2); if (y - HZ < deepest * (0.72 + r() * 0.4)) townLies += `M${n1(x)} ${n1(y)}h${n1(l)}`; x += l + 5 + r() * 9; }
  // the sun's path: straight under the sun, from the end of the roofs' reflection toward us
  const path = (y0: number, y1: number, step: number) => {
    let core = "";
    let flecks = "";
    const mirror = 2 * HZ - SY;
    for (let y = y0; y < y1; y += step) {
      const away = Math.abs(y - mirror) / 250;
      const half = SR * (0.8 + 0.14 * Math.max(0, (y - mirror) / 230));
      const mid = half * (0.42 + r() * 0.3) * (1 - away * 0.45);
      const sway = (r() - 0.5) * half * 0.14;
      const gap = r() < 0.6 ? 5 + r() * 8 : 0;
      const a = (0.25 + r() * 0.5) * (mid * 2 - gap);
      core += gap ? `M${n1(SX + sway - mid)} ${n1(y)}h${n1(a)}m${n1(gap)} 0h${n1(mid * 2 - gap - a)}` : `M${n1(SX + sway - mid)} ${n1(y)}h${n1(mid * 2)}`;
      for (const s of [-1, 1]) for (let q = mid + 4 + r() * 4; q < half - 3; ) { const l = Math.min(half - q, 5 + r() * 10); if (r() < 0.85) flecks += `M${n1(SX + sway + s * q)} ${n1(y)}h${n1(s * l)}`; q += l + 6 + r() * 9; }
    }
    return { core, flecks };
  };
  const p1 = path(HZ + 30, PF - 2, 5.4);
  const p2 = path(NW + 10, Y1, 8);
  const farShine = line(p1.flecks, "#fff0c4", 1.7, 0.75) + line(p1.core, "#fff8dc", 2.6, 0.95);
  const nearShine = line(p2.flecks, "#ffd9a0", 2.4, 0.7) + line(p2.core, "#ffeec0", 3, 0.9);

  // ---- two boats ------------------------------------------------------------------------------------
  // New Year's boat, at anchor under the hall now, its mast bare
  const BX = 1024;
  const BY = 346;
  const anchored =
    line(`M${BX - 22.4} ${BY + 3.2}h46M${BX - 16.8} ${BY + 6.8}h32M${BX - 11.2} ${BY + 10.4}h24M${BX - 2.4} ${BY + 14.4}h7`, "#3f4a72", 1.6, 0.6) +
    line(`M${BX - 1.6} ${BY - 15.2}V${BY - 45.6}`, INK, 1.8) + line(`M${BX - 24.8} ${BY - 8.8}L${BX - 1.6} ${BY - 44}L${BX + 27.2} ${BY - 9.6}`, INK, 0.9, 0.7) +
    solid(`M${BX - 26.4} ${BY - 8}Q${BX} ${BY - 4} ${BX + 28.8} ${BY - 10}Q${BX + 24.8} ${BY - 0.8} ${BX + 20} ${BY + 2}H${BX - 20}Q${BX - 24.8} ${BY - 2} ${BX - 26.4} ${BY - 8}Z`, "#4d7f86", INK, 1.6) +
    line(`M${BX - 24} ${BY - 4.8}Q${BX} ${BY - 0.8} ${BX + 26.4} ${BY - 6}`, "#ffe2bd", 1.4, 0.9) +
    solid(box(BX - 16, BY - 13.6, 19, 7.6), "#f3d3ae", INK, 1.3) + solid(box(BX - 18, BY - 16, 23, 2.7), "#c98d7c", INK, 1.1) +
    fill(`${box(BX - 12.8, BY - 11.6, 3.7, 3.4)}${box(BX - 6.4, BY - 11.6, 3.7, 3.4)}`, "#fff0b8");
  // and one under sail, coming home: her sails take the sun on the side toward it
  const CX = 80;
  const CY = 343;
  const sailor =
    line(`M${CX - 25} ${CY + 4}h50M${CX - 17} ${CY + 8.500}h37`, "#3f4a72", 1.6, 0.6) +
    line(`M${CX - 12} ${CY + 13}h26M${CX - 8} ${CY + 18}h17M${CX - 5} ${CY + 23}h10`, "#fff0d2", 1.6, 0.6) +
    line(`M${CX} ${CY - 10}V${CY - 92}`, INK, 2) +
    solid(`M${CX + 3} ${CY - 89}Q${CX + 27} ${CY - 48} ${CX + 31} ${CY - 17}Q${CX + 17} ${CY - 13} ${CX + 3} ${CY - 15}Z`, "#fff1d0", INK, 1.6) +
    solid(`M${CX - 3} ${CY - 80}Q${CX - 9} ${CY - 42} ${CX - 25} ${CY - 15}Q${CX - 13} ${CY - 12} ${CX - 3} ${CY - 15}Z`, "#e9a58e", INK, 1.5) +
    line(`M${CX + 4} ${CY - 64}Q${CX + 12} ${CY - 61} ${CX + 19} ${CY - 62}M${CX + 4} ${CY - 40}Q${CX + 15} ${CY - 36} ${CX + 27} ${CY - 38}`, "#b9796f", 1, 0.7) +
    solid(`M${CX} ${CY - 92}l13 4l-13 4Z`, "#cf5b52", INK, 1.1) +
    solid(`M${CX - 30} ${CY - 11}Q${CX} ${CY - 6} ${CX + 34} ${CY - 13}Q${CX + 29} ${CY - 1} ${CX + 22} ${CY + 2.5}H${CX - 21}Q${CX - 28} ${CY - 3} ${CX - 30} ${CY - 11}Z`, "#8d4a56", INK, 1.6) +
    line(`M${CX - 27} ${CY - 6.500}Q${CX} ${CY - 2} ${CX + 31} ${CY - 8.500}`, "#ffe2bd", 1.3, 0.85);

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
    fill(box(X0, PF, W, NF - PF), "url(#hsd)") + fill(worn, "#a06a5c", 0.13) + line(rows, "#6b4447", 0.8, 0.12) + line(grain, "#6b4447", 1, 0.24) + line(joints, "#533240", 1.5, 0.55) + fill(nails, "#533240", 0.6) +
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
    solid(piles, "#a3766b", INK, 2) + line(pileShade, INK, 1.3, 0.35) + line(rings, "#ffdcb4", 1.6, 0.55) +
    solid(box(X0 - 4, NF, W + 8, NW - NF), "#b28572", INK, 2.2) + line(`M${X0} ${NF + 3.5}H${X1}`, "#ffe4bd", 1.6, 0.55) + line(`M${X0} ${NF + 9}H${X1}M${X0} ${NF + 14}H${X1}M${X0} ${NF + 18.5}H${X1}`, INK, 1, 0.28) + solid(bolts, "#e0b48c", INK, 1.2);
  // the posts' shadows, away from the point on the horizon under the sun, on the deck alone
  let cast = "";
  for (const x of [100, 1100]) { const run = (px: number, y: number) => px + ((px - SX) * (y - 474)) / (474 - HZ); cast += `M${x - 25} 474L${n1(run(x - 25, NF))} ${NF}H${n1(run(x + 25, NF))}L${x + 25} 474Q${x} 487 ${x - 25} 474Z`; }
  const nearWater = bands(NW, Y1, [["#66759d", 18], ["#576690", 24], ["#4b5883", 30], ["#404a73", 36]]);
  let swell = "";
  for (let y = NW + 9; y < Y1; y += 11) for (let x = X0 - r() * 90; x < X1; x += 80 + r() * 90) swell += `M${n1(x)} ${n1(y)}q11 -3.4 22 0t22 0`;

  let warm = "";
  for (let i = 0; i < 78; i++) { const y = NW + 12 + r() * (Y1 - NW - 16); warm += `M${n1(X0 + r() * W)} ${n1(y)}h${n1(9 + r() * 18)}`; }

  // ---- the mooring posts, and the gull that has taken one -----------------------------------------
  // A round thing seen from the eye's height is a line, and it opens as it sinks below: by the same
  // share at every height, or the post is seen from two places at once. `sag` is that share, set by
  // the post's foot on the deck: its top, just under the eye, is nearly edge-on.
  const sag = (y: number, half: number) => (half * (y - HZ)) / 585;
  const post = (x: number): string => {
    const [T, F] = [366, 474];
    const C = T + 6; // the worn edge of its top
    return (
      solid(`M${x - 20} ${T}L${x - 25} ${C}V${F}Q${x} ${n1(F + 2 * sag(F, 25))} ${x + 25} ${F}V${C}L${x + 20} ${T}Z`, `url(#hsp${x < VX ? "l" : "r"})`, INK, 2.4) +
      line(`M${x - 13} ${C + 5}V${F + 4}M${x - 4} ${C + 6}V${F + 5}M${x + 13} ${C + 5}V${F + 4}`, INK, 1.1, 0.32) +
      solid(`M${x - 20} ${T}L${x - 25} ${C}Q${x} ${n1(C + 2 * sag(C, 25))} ${x + 25} ${C}L${x + 20} ${T}Z`, "#f3cfa6", INK, 1.6) +
      `<ellipse cx="${x}" cy="${T}" rx="20" ry="${n1(sag(T, 20) + 0.9)}" fill="#f3cfa6" stroke="${INK}" stroke-width="2"/>` +
      [394, 402, 410].map((y) => rope(curveOf(quad([x - 26, y], [x, n1(y + 2 * sag(y, 26))], [x + 26, y], 16)), 7, "#ecd3a2", INK, 1.3)).join("")
    );
  };
  const mooring = (x: number, dir: number) => rope(curveOf(quad([x + dir * 25, 404], [x + dir * 48, 446], [x + dir * 74, 380], 26)), 7, "#ecd3a2", INK, 1.3);
  const gx = 1106;
  const gy = 366;
  const percher =
    line(`M${gx - 4} ${gy}V${gy - 13}M${gx + 5} ${gy}V${gy - 13}M${gx - 9} ${gy + 0.5}h6M${gx} ${gy + 0.5}h6`, "#d9772f", 2.4) +
    solid(`M${gx + 38} ${gy - 17}L${gx + 24} ${gy - 27}L${gx + 20} ${gy - 19}Z`, INK, INK, 1.4) +
    solid(`M${gx - 23} ${gy - 48}Q${gx - 21} ${gy - 57} ${gx - 12} ${gy - 57}Q${gx - 3} ${gy - 56} ${gx - 2} ${gy - 46}Q${gx + 2} ${gy - 39} ${gx + 14} ${gy - 35}Q${gx + 25} ${gy - 30} ${gx + 28} ${gy - 21}Q${gx + 14} ${gy - 11} ${gx} ${gy - 11}Q${gx - 16} ${gy - 12} ${gx - 19} ${gy - 26}Q${gx - 21} ${gy - 34} ${gx - 18} ${gy - 41}Q${gx - 22} ${gy - 43} ${gx - 23} ${gy - 48}Z`, "#fffaf0", INK, 2) +
    solid(`M${gx - 6} ${gy - 33}Q${gx + 8} ${gy - 38} ${gx + 20} ${gy - 30}Q${gx + 30} ${gy - 23} ${gx + 34} ${gy - 17}Q${gx + 18} ${gy - 16} ${gx + 6} ${gy - 20}Q${gx - 4} ${gy - 24} ${gx - 6} ${gy - 33}Z`, "#a9a6bd", INK, 1.6) +
    line(`M${gx + 3} ${gy - 29}Q${gx + 13} ${gy - 29} ${gx + 22} ${gy - 23}`, INK, 1.1, 0.45) +
    solid(`M${gx - 22} ${gy - 50.5}L${gx - 35} ${gy - 46}L${gx - 22} ${gy - 45}Z`, "#efa23c", INK, 1.4) +
    fill(dot(gx - 14.5, gy - 50, 1.9), INK);

  const lin = (id: string, x1: number, y1: number, x2: number, y2: number, stops: readonly (readonly [number, string])[]) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
  return `<defs>${clip("hsw")}${lightPool("hsg", SX, SY, 150, 150, "#fff3c4", 0.75)}
    ${lin("hsd", 0, PF, 0, NF, [[0, "#f6d6ab"], [0.5, "#e6bb97"], [1, "#c1937f"]])}
    ${lin("hspl", 75, 0, 125, 0, [[0, "#d9a27e"], [0.4, "#a8776a"], [1, "#7d5660"]])}${lin("hspr", 1075, 0, 1125, 0, [[0, "#d9a27e"], [0.4, "#a8776a"], [1, "#7d5660"]])}</defs>
  <g clip-path="url(#hsw)">
    ${sky}${rules}${sun}${clouds}${gulls}
    ${town}
    ${farWater}${line(townLies, "#6f5f86", 2, 0.42)}${line(ripples, "#41557f", 1.1, 0.34)}${line(glints, "#ffd3ac", 1.3, 0.5)}${farShine}${anchored}${sailor}
    ${nearWater}${line(swell, "#22335a", 1.2, 0.4)}${line(warm, "#f7b697", 1.7, 0.5)}${fill(box(X0, NW, W, 7), INK, 0.28)}${nearShine}
    ${beam}${deck}${fill(cast, "#5d3a4c", 0.3)}
    ${mooring(100, -1)}${mooring(1100, 1)}${post(100)}${post(1100)}${percher}
  </g>`;
}
