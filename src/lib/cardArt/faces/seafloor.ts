/**
 * The Sea Floor. A bank of pale sand seen from a little
 * above, kelp at both sides, shafts of light ruled from above, a few fish in the top of the water.
 *
 * The idea is the owner's own draft. What this drawing adds to it:
 * - THE BANK. The sand's far edge is a soft dune line ABOVE the feet (about y 394 to 408), and its
 *   ripples are drawn in perspective: close together far away, wide apart near. The word stands on
 *   a surface, not on a band.
 * - THE QUIET ZONE. Behind the word there is only water and light. Kelp and rocks keep to the two
 *   side strips, the fish and the bubbles to the top of the water, the coral, the sea fan, the
 *   starfish, and the shell to the near sand, clear of the ribbon.
 * - THE LIGHT. Every ray fans from one place high above the card. The water is palest where the
 *   word stands, because the letters' arms and legs are dark ink. Where the beams meet the dune,
 *   their light lies on the sand in the bank's own perspective: level bands, in lanes whose sides
 *   run to one vanishing point (`pool`, below).
 * - IT STILL READS ASLEEP. A sleeping word's face fades toward paper and loses its colour, so the
 *   structure is carried in ink line: water is ruled in wavy lines, sand is stippled and rippled.
 */
import { hatch, n1, rng } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { X0, X1, Y0, Y1, clip, lightPool, mix } from "../faceParts";
import { at, bandD, beadsAlong, cubic, curveOf, offset, pathD, quad, raysD, ticksD, type Curve, type Pt } from "../kit";

const W = 1200;
const CX = W / 2;
const RAD = Math.PI / 180;
/** Two decimals, for an opacity or a gradient's stop (n1 alone would flatten 0.14 to 0.1). */
const o2 = (v: number) => n1(v * 100) / 100;

/** The bank's far edge: a soft, uneven dune line a little above the feet. */
const DUNE = 401;
const duneY = (x: number) => DUNE + 4.6 * Math.sin(x * 0.0061 + 1.1) + 2.5 * Math.sin(x * 0.0173 + 0.4);

/** The light comes from one place high above the card, so every ray fans from it. */
const SUN_Y = -420;
const ray = (xTop: number, y: number) => CX + ((xTop - CX) * (y - SUN_Y)) / (Y0 - SUN_Y);
const beamD = (a: number, b: number, y: number) => `M${n1(a)} ${Y0}H${n1(b)}L${n1(ray(b, y))} ${n1(y)}H${n1(ray(a, y))}Z`;
/** Rays for a beam that is not on the card's centre line (the kit's raysD fans about one x). */
function fanD(a: number, b: number, y: number, n: number): string {
  let d = "";
  for (let i = 0; i < n; i++) {
    const x = a + ((b - a) * i) / (n - 1);
    d += `M${n1(x)} ${Y0}L${n1(ray(x, y))} ${n1(y)}`;
  }
  return d;
}

/** A blade's spine: it sways as it climbs and bends over at its top. */
function sway(xb: number, yb: number, len: number, bend: number, wob: number, turns: number, ph: number): Curve {
  const N = Math.round(len / 4.5);
  const ds = len / N;
  let x = xb;
  let y = yb;
  const p: Pt[] = [[x, y]];
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const a = bend * Math.pow(t, 2.4) + wob * Math.sin(t * turns * Math.PI * 2 + ph);
    x += Math.sin(a) * ds;
    y -= Math.cos(a) * ds;
    p.push([x, y]);
  }
  return curveOf(p);
}

/** A smooth closed shape through points. */
function blob(p: Pt[]): string {
  const m = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const s = m(p[p.length - 1], p[0]);
  let d = `M${n1(s[0])} ${n1(s[1])}`;
  for (let i = 0; i < p.length; i++) {
    const e = m(p[i], p[(i + 1) % p.length]);
    d += `Q${n1(p[i][0])} ${n1(p[i][1])} ${n1(e[0])} ${n1(e[1])}`;
  }
  return d + "Z";
}
const shift = (p: Pt[], dx: number, dy: number) => p.map(([x, y]) => [x + dx, y + dy] as Pt);
/** A grain: a dot of stipple, as a piece of a round-capped path. */
const grain = (x: number, y: number) => `M${n1(x)} ${n1(y)}h0.1`;
/** A round shape as a piece of a path. */
const oval = (x: number, y: number, rx: number, ry: number) => `M${n1(x - rx)} ${n1(y)}a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(rx * 2)} 0a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(-rx * 2)} 0Z`;

export function seafloor(): string {
  const ink = "#23363a";
  const water = "#8fb6b1";
  const deep = "#4f8082";
  const lite = "#fbf4d4";
  const sand = "#ecdcb2";
  const K = { fill: "#9aa667", deep: "#6f7f49", lite: "#d2d79c" };
  const coral = "#cf8a78";
  const coralDeep = "#a9564f";
  const coralLite = "#f0c8b6";
  const gold = "#c9a65c";
  const goldDeep = "#a8853f";
  const goldLite = "#ecd9a0";
  const stone = "#a8a292";
  const stoneDeep = "#857f70";
  const stoneLite = "#cbc6b6";
  const r = rng(11);

  // -------------------------------------------------------------------------------------------
  // The bank. Its far edge is the dune line; its ripples are ruled closer and closer toward it.
  // -------------------------------------------------------------------------------------------
  let dune = "";
  for (let x = X0; x <= X1; x += 12) dune += `${x === X0 ? "M" : "L"}${x} ${n1(duneY(x))}`;
  const bank = `${dune}V${Y1}H${X0}Z`;
  let ridge = "";
  for (let x = X0; x <= X1; x += 18) ridge += `${x === X0 ? "M" : "L"}${x} ${n1(392 + 5 * Math.sin(x * 0.0043 + 2.6) + 2.2 * Math.sin(x * 0.0131 + 1.2))}`;
  // Each row is 1.2 times further from the last than the last was: a ruled floor going away. The
  // row that would run through the letters' own shadows (y 454) is left out under the word.
  const ROW_Y = [403.5, 408, 413.5, 420.5, 429.5, 440.5, 454, 470, 489, 511, 536, 564, 596, 631];
  const crest = ["", "", ""];
  const under = ["", "", ""];
  ROW_Y.forEach((y0) => {
    const d = (y0 - DUNE) / (Y1 - DUNE);
    const amp = 0.6 + 6.5 * d;
    const L = 12 + 52 * d;
    const [p1, p2] = [r() * 6.3, r() * 6.3];
    const y = (x: number) => y0 + (duneY(x) - DUNE) * (1 - d) + amp * Math.sin(x / L + p1) + amp * 0.45 * Math.sin(x / (L * 0.41) + p2);
    const g = y0 < 446 ? 0 : y0 < 520 ? 1 : 2;
    const quiet = y0 > 446 && y0 < 462;
    let x = X0 - r() * 50;
    while (x < X1) {
      const x1 = x + (50 + r() * 170) * (0.55 + d * 1.5);
      if (!(quiet && x1 > 190 && x < 1010)) {
        let on = false;
        for (let u = x; u <= x1; u += 10) {
          crest[g] += `${on ? "L" : "M"}${n1(u)} ${n1(y(u))}`;
          on = true;
        }
        // a crest's shaded side: ruled lines under it, each shorter than the last (as the letters' own shadows are ruled)
        for (let j = 1; j <= g; j++) {
          const dy = (2.2 + 3.4 * d) * j;
          const [ua, ub] = [x + (x1 - x) * (0.1 + 0.12 * j), x + (x1 - x) * (0.94 - 0.16 * j)];
          on = false;
          for (let u = ua; u <= ub; u += 10) {
            under[g - 1 + (j - 1)] += `${on ? "L" : "M"}${n1(u)} ${n1(y(u) + dy)}`;
            on = true;
          }
        }
      }
      x = x1 + (12 + r() * 44) * (0.5 + d);
    }
  });
  // stipple: fine and close far away, coarser and sparser near
  const grains = ["", ""];
  for (let i = 0; i < 520; i++) {
    const d = Math.pow(r(), 1.5);
    const x = X0 + r() * WIN.w;
    grains[d < 0.3 ? 0 : 1] += grain(x, duneY(x) + 3 + d * (Y1 - DUNE - 3));
  }
  let brow = "";
  for (let i = 0; i < 200; i++) {
    const x = X0 + r() * WIN.w;
    brow += grain(x, duneY(x) + 2 + r() * r() * 9);
  }
  // pebbles, larger as they come nearer
  let stones = "";
  let glints = "";
  let shades = "";
  let bellies = "";
  for (const [x, y, k] of [[332, 486, 6], [350, 492, 3.6], [744, 514, 8], [766, 522, 4.6], [452, 552, 9], [1012, 502, 6], [196, 502, 6], [868, 478, 4.6], [622, 548, 6.4], [206, 612, 10], [940, 620, 9]]) {
    stones += oval(x, y, k, k * 0.62);
    glints += `M${n1(x - k * 0.5)} ${n1(y - k * 0.2)}Q${n1(x - k * 0.1)} ${n1(y - k * 0.62)} ${n1(x + k * 0.4)} ${n1(y - k * 0.3)}`;
    shades += oval(x - k * 0.5, y + k * 0.62, k * 1.2, k * 0.26);
    bellies += `M${n1(x - k * 0.74)} ${n1(y + k * 0.12)}Q${n1(x - k * 0.3)} ${n1(y + k * 0.46)} ${n1(x + k * 0.36)} ${n1(y + k * 0.36)}`;
  }

  // -------------------------------------------------------------------------------------------
  // The kelp: ruffled ribbons with a midrib, veins, and a shaded half, bending in at the top.
  // -------------------------------------------------------------------------------------------
  let kn = 0;
  let kelpDefs = "";
  const blade = (c: Curve, w: number, ph: number, shade: 1 | -1) => {
    const id = `k${kn++}`;
    const wd = (t: number) => w * Math.min(1, 0.3 + t * 5) * (1 - Math.pow(t, 4));
    const fr = (p: number) => (t: number) => wd(t) + w * 0.16 * Math.sin((t * c.len) / 4.6 + p) * Math.min(1, t * 6) * (1 - Math.pow(t, 5));
    const a = offset(c, fr(ph));
    const b = offset(c, (t) => -fr(ph + 2.2)(t));
    kelpDefs += `<path id="${id}" d="${bandD(a, b)}"/><path id="${id}s" d="${bandD(c, shade > 0 ? a : b)}"/>`;
    const use = (ref: string, attrs: string) => `<use href="#${ref}" xlink:href="#${ref}" ${attrs}/>`;
    return `${use(id, `fill="${K.fill}"`)}${use(`${id}s`, `fill="${K.deep}" opacity="0.5"`)}${use(`${id}s`, `fill="url(#kh)"`)}
      <path d="${ticksD(c, 11, 0, (t) => wd(t) * 0.74, 10, 8)}${ticksD(c, 11, 0, (t) => -wd(t) * 0.74, 10, 8)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.4" stroke-linecap="round"/>
      <path d="${pathD(offset(c, -shade * 3.2).p)}" fill="none" stroke="${K.lite}" stroke-width="1.8" opacity="0.75"/>
      <path d="${pathD(c.p)}" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.75"/>
      ${use(id, `fill="none" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"`)}`;
  };
  // far blades: tone only, as distance draws them
  const ghost = (c: Curve, w: number) => {
    const wd = (t: number) => w * Math.min(1, 0.3 + t * 5) * (1 - Math.pow(t, 4));
    return bandD(offset(c, wd), offset(c, (t) => -wd(t)));
  };
  const far = `${ghost(sway(152, 412, 250, 0.3, 0.3, 1.3, 1), 10)}${ghost(sway(28, 412, 310, 0.55, 0.3, 1.2, 4), 11)}${ghost(sway(1052, 412, 230, -0.3, 0.3, 1.3, 2), 10)}${ghost(sway(1176, 412, 320, -0.5, 0.3, 1.2, 5.5), 11)}`;
  const kelpL = `${blade(sway(52, 432, 230, 0.4, 0.34, 1.2, 0.4), 16, 0.3, -1)}${blade(sway(122, 434, 330, 0.9, 0.34, 1.5, 2.2), 19, 1.7, -1)}${blade(sway(82, 426, 450, 1.2, 0.36, 1.7, 0.2), 22, 4.1, -1)}`;
  const kelpR = `${blade(sway(1146, 432, 210, -0.4, 0.3, 1.2, 3.4), 16, 2.3, 1)}${blade(sway(1082, 436, 300, -0.9, 0.34, 1.4, 5.2), 19, 5.2, 1)}${blade(sway(1122, 426, 460, -1.2, 0.36, 1.7, 3.3), 22, 0.9, 1)}`;

  // -------------------------------------------------------------------------------------------
  // The rocks the kelp holds to, cut in planes: the top is lit, the side away from the light is
  // hatched and cross-hatched, and the foot is ruled where it meets the sand. A limpet or two.
  // -------------------------------------------------------------------------------------------
  const poly = (p: Pt[]) => `${pathD(p)}Z`;
  interface Rock {
    id: string;
    outline: Pt[];
    top: Pt[];
    side: Pt[];
    low: Pt[];
    mid: Pt[];
    foot: Pt[];
    edges: string;
    crack: string;
    limpets: Pt[];
  }
  const rock = (k: Rock) => {
    const d = blob(k.outline);
    let limpets = "";
    let caps = "";
    for (const [x, y] of k.limpets) {
      limpets += oval(x, y, 5, 3.6);
      caps += `${oval(x, y - 0.6, 2.2, 1.5)}M${n1(x - 4.2)} ${n1(y + 0.6)}L${n1(x - 2.6)} ${n1(y)}M${n1(x + 4.2)} ${n1(y + 0.6)}L${n1(x + 2.6)} ${n1(y)}M${n1(x)} ${n1(y + 3.2)}V${n1(y + 1.6)}`;
    }
    return `<clipPath id="${k.id}"><path d="${d}"/></clipPath><path d="${d}" fill="${stone}"/>
      <g clip-path="url(#${k.id})"><path d="${poly(k.top)}" fill="${stoneLite}"/><path d="${poly(k.side)}" fill="${stoneDeep}" opacity="0.6"/><path d="${poly(k.side)}${poly(k.foot)}" fill="url(#rh)"/><path d="${poly(k.low)}" fill="url(#rx)"/><path d="${poly(k.mid)}" fill="url(#rw)"/>
        <path d="${k.edges}" fill="none" stroke="${ink}" stroke-width="1.6" opacity="0.75" stroke-linecap="round" stroke-linejoin="round"/><path d="${k.crack}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.55" stroke-linecap="round" stroke-linejoin="round"/></g>
      <path d="${limpets}" fill="${stoneLite}" stroke="${ink}" stroke-width="1.3"/><path d="${caps}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.7"/>
      <path d="${d}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>`;
  };
  const rockL = `<ellipse cx="92" cy="487" rx="94" ry="8" fill="url(#sh)"/>${rock({
    id: "rkL",
    outline: [[24, 484], [28, 440], [40, 412], [60, 396], [84, 390], [104, 398], [124, 396], [146, 414], [160, 436], [172, 460], [164, 480], [120, 488], [70, 488]],
    top: [[52, 398], [84, 384], [104, 394], [126, 390], [152, 414], [120, 424], [92, 418], [66, 420]],
    side: [[18, 492], [18, 436], [36, 406], [58, 392], [66, 420], [58, 452], [50, 494]],
    low: [[18, 492], [18, 452], [58, 452], [50, 494]],
    mid: [[66, 420], [92, 418], [96, 446], [88, 470], [50, 494], [58, 452]],
    foot: [[50, 494], [58, 472], [88, 470], [126, 477], [178, 462], [172, 492], [70, 496]],
    edges: "M58 393L66 420L58 452L50 490M66 420L92 418L120 424L150 414",
    crack: "M92 418L96 446L88 470M96 446L122 452L134 478",
    limpets: [[114, 440], [142, 456], [76, 474]],
  })}`;
  const rockR = `<ellipse cx="1112" cy="489" rx="92" ry="8" fill="url(#sh)"/>${rock({
    id: "rkR",
    outline: [[1178, 486], [1174, 446], [1164, 418], [1146, 402], [1120, 398], [1098, 406], [1072, 400], [1048, 416], [1034, 440], [1024, 464], [1032, 482], [1080, 490], [1132, 490]],
    top: [[1152, 404], [1120, 392], [1098, 402], [1070, 394], [1042, 418], [1076, 430], [1106, 424], [1134, 428]],
    side: [[1184, 494], [1184, 440], [1168, 412], [1146, 398], [1134, 428], [1142, 458], [1150, 496]],
    low: [[1184, 494], [1184, 458], [1142, 458], [1150, 496]],
    mid: [[1134, 428], [1106, 424], [1102, 452], [1112, 474], [1150, 496], [1142, 458]],
    foot: [[1150, 496], [1142, 476], [1112, 474], [1072, 481], [1018, 466], [1026, 494], [1130, 498]],
    edges: "M1146 400L1134 428L1142 458L1150 492M1134 428L1106 424L1076 430L1046 418",
    crack: "M1106 424L1102 452L1112 474M1102 452L1076 458L1062 482",
    limpets: [[1084, 446], [1056, 460], [1124, 476]],
  })}`;
  // sea grass at the rocks' feet
  const tuft = (x: number, y: number, k: number, seed: number) => {
    const tr = rng(seed);
    let d = "";
    for (let i = 0; i < 6; i++) {
      const bx = x + (i - 2.5) * 4.2 * k;
      const lean = (i - 2.5) * 5 * k + (tr() - 0.5) * 8 * k;
      const h = (20 + tr() * 16) * k;
      d += `M${n1(bx - 2 * k)} ${n1(y)}Q${n1(bx + lean * 0.2 - 2 * k)} ${n1(y - h * 0.6)} ${n1(bx + lean)} ${n1(y - h)}Q${n1(bx + lean * 0.3 + 2.4 * k)} ${n1(y - h * 0.5)} ${n1(bx + 2 * k)} ${n1(y)}Z`;
    }
    return d;
  };
  const grass = `${tuft(164, 487, 1, 3)}${tuft(1032, 490, 1, 8)}`;

  // -------------------------------------------------------------------------------------------
  // The coral in the near left corner: branches drawn as limbs, stippled on the side away from the light.
  // -------------------------------------------------------------------------------------------
  const cr = rng(37);
  const limbs: { c: Curve; w: number; lvl: number }[] = [];
  const grow = (x: number, y: number, ang: number, len: number, w: number, lvl: number) => {
    const bow = (cr() - 0.5) * 0.5;
    const e: Pt = [x + Math.sin(ang) * len, y - Math.cos(ang) * len];
    const m: Pt = [x + Math.sin(ang + bow) * len * 0.55, y - Math.cos(ang + bow) * len * 0.55];
    limbs.push({ c: curveOf(quad([x, y], m, e, 10)), w, lvl });
    if (lvl > 0 && lvl < 3 && cr() < 0.8) {
      // a bud half way up the limb
      const side = cr() < 0.5 ? -1 : 1;
      const b: Pt = [(x + e[0]) / 2 + (m[0] - (x + e[0]) / 2) * 0.5, (y + e[1]) / 2 + (m[1] - (y + e[1]) / 2) * 0.5];
      const ba = ang + side * 0.95;
      limbs.push({ c: curveOf(quad(b, [b[0] + Math.sin(ba) * len * 0.2, b[1] - Math.cos(ba) * len * 0.2], [b[0] + Math.sin(ba * 0.7) * len * 0.36, b[1] - Math.cos(ba * 0.7) * len * 0.36], 6)), w: w * 0.78, lvl: lvl + 1 });
    }
    if (lvl < 3) {
      const s = 0.42 + cr() * 0.22;
      grow(e[0], e[1], (ang - s) * 0.84, len * (0.7 + cr() * 0.12), w * 0.78, lvl + 1);
      grow(e[0], e[1], (ang + s * 0.85) * 0.84, len * (0.62 + cr() * 0.16), w * 0.78, lvl + 1);
    }
  };
  grow(112, 648, 0.06, 66, 15, 0);
  let coralInk = "";
  let coralBody = "";
  for (let lvl = 0; lvl < 4; lvl++) {
    const own = limbs.filter((l) => l.lvl === lvl);
    const d = own.map((l) => pathD(l.c.p)).join("");
    coralInk += `<path d="${d}" stroke-width="${n1(own[0].w + 4.4)}"/>`;
    coralBody += `<path d="${d}" stroke-width="${n1(own[0].w)}"/>`;
  }
  let coralDots = "";
  let coralShine = "";
  for (const { c, w } of limbs) {
    for (let s = 3; s < c.len - 1; s += 4.4) {
      const q = at(c, s);
      const o = -w * (0.2 + cr() * 0.14);
      coralDots += grain(q.x - q.ty * o, q.y + q.tx * o);
    }
    coralShine += pathD(offset(c, w * 0.22).p.slice(1, -1));
  }
  const coralArt = `<ellipse cx="104" cy="${Y1 - 2}" rx="70" ry="9" fill="url(#sh)"/>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="${ink}">${coralInk}</g><g stroke="${coral}">${coralBody}</g>
      <path d="${coralShine}" stroke="${coralLite}" stroke-width="2" opacity="0.85"/><path d="${coralDots}" stroke="${ink}" stroke-width="1.6" opacity="0.5"/></g>`;

  // -------------------------------------------------------------------------------------------
  // The sea fan in the near right corner: seven ribs from a stalk, each with its twigs, and a thin
  // web between them with a lobe over each rib. (A sector with ribs and arcs read as a giant shell.)
  // -------------------------------------------------------------------------------------------
  const fan = (bx: number, by: number, R: number) => {
    const fr = rng(53);
    const J: Pt = [bx, by - 18];
    const N = 7;
    const [a0, a1] = [-158, -22];
    const degOf = (k: number) => a0 + ((a1 - a0) * k) / (N - 1);
    const out = (deg: number, rad: number): Pt => [J[0] + rad * Math.cos(deg * RAD), J[1] + rad * Math.sin(deg * RAD)];
    let ribs = "";
    let twigs = "";
    const lens: number[] = [];
    const web: Pt[] = [[bx - 8, by - 10]];
    for (let k = 0; k < N; k++) {
      const deg = degOf(k);
      const len = R * (0.78 + 0.22 * Math.sin((Math.PI * (k + 0.5)) / N)) * (0.95 + fr() * 0.1);
      const c = curveOf(quad(J, out(deg + (-90 - deg) * 0.38, len * 0.5), out(deg, len), 18));
      ribs += pathD(c.p);
      let side = k % 2 ? 1 : -1;
      for (let s = len * 0.3; s < len * 0.95; s += 11 + fr() * 4) {
        const q = at(c, s);
        const dir = Math.atan2(q.ty, q.tx) + side * (0.55 + fr() * 0.2);
        const tl = R * 0.2 * (1.1 - s / len) + 5;
        const fork = dir - side * 0.7;
        twigs += `M${n1(q.x)} ${n1(q.y)}l${n1(tl * Math.cos(dir))} ${n1(tl * Math.sin(dir))}M${n1(q.x + tl * 0.55 * Math.cos(dir))} ${n1(q.y + tl * 0.55 * Math.sin(dir))}l${n1(tl * 0.4 * Math.cos(fork))} ${n1(tl * 0.4 * Math.sin(fork))}`;
        side = -side;
      }
      if (k) web.push(out((deg + degOf(k - 1)) / 2, Math.min(len, lens[k - 1]) * 0.86));
      else web.push(out(deg - 16, len * 0.62));
      web.push(out(deg, len + 7));
      if (k === N - 1) web.push(out(deg + 16, len * 0.62));
      lens.push(len);
    }
    web.push([bx + 8, by - 10]);
    const stalk = `M${n1(bx)} ${n1(by + 12)}L${n1(J[0])} ${n1(J[1])}`;
    return `<ellipse cx="${n1(bx - 10)}" cy="${n1(by + 6)}" rx="${n1(R * 0.62)}" ry="7" fill="url(#sh)"/>
      <path d="${blob(web)}" fill="${coralLite}" fill-opacity="0.62" stroke="${coralDeep}" stroke-width="1.4" stroke-opacity="0.85" stroke-linejoin="round"/>
      <g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${twigs}" stroke="${coralDeep}" stroke-width="1.5"/>
        <path d="${ribs}${stalk}" stroke="${ink}" stroke-width="5.2"/><path d="${ribs}" stroke="${coral}" stroke-width="2.6"/>
        <path d="${stalk}" stroke="${ink}" stroke-width="10"/><path d="${stalk}" stroke="${coral}" stroke-width="5.6"/></g>`;
  };
  // a turret shell: a cone lying on the sand, its whorls ruled across it
  const turret = (x: number, y: number, k: number) => {
    let whorls = "";
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      whorls += `M${n1(-16 + 32 * t)} ${n1(-9 + 8.4 * t)}Q${n1(-13 + 32 * t)} ${n1(0.6)} ${n1(-16 + 32 * t)} ${n1(9 - 7.6 * t)}`;
    }
    return `<path d="${oval(x - 3, y + 8 * k, 17 * k, 3)}" fill="url(#sh)"/><g transform="translate(${x} ${y}) rotate(-14) scale(${k})" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-16 -9Q-22 0 -16 9L17 1.2Q18.4 0 17 -1.2Z" fill="#f1e2c6" stroke="${ink}" stroke-width="1.8"/><path d="M-16 0.6L14 0.2" fill="none" stroke="#d79f8c" stroke-width="2.2" opacity="0.55"/><path d="${whorls}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.6"/></g>`;
  };
  // a sand dollar, its five petals drawn in line
  const dollar = (x: number, y: number, R: number) => {
    let petals = "";
    for (let i = 0; i < 5; i++) {
      const a = (-90 + i * 72) * RAD;
      const [cx, cy] = [Math.cos(a), Math.sin(a) * 0.62];
      const [px, py] = [-Math.sin(a) * R * 0.2, Math.cos(a) * R * 0.2 * 0.62];
      petals += `M${n1(x)} ${n1(y)}Q${n1(x + R * 0.36 * cx + px)} ${n1(y + R * 0.36 * cy + py)} ${n1(x + R * 0.68 * cx)} ${n1(y + R * 0.68 * cy)}Q${n1(x + R * 0.36 * cx - px)} ${n1(y + R * 0.36 * cy - py)} ${n1(x)} ${n1(y)}Z`;
    }
    return `<path d="${oval(x - 3, y + R * 0.6, R, 3.4)}" fill="url(#sh)"/><path d="${oval(x, y, R, R * 0.62)}" fill="#f1e6cd" stroke="${ink}" stroke-width="1.8"/><path d="${petals}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.6" stroke-linejoin="round"/>`;
  };

  // -------------------------------------------------------------------------------------------
  // A fish, drawn once and used three times: scales in rows, fins rayed in line, a hatched back.
  // -------------------------------------------------------------------------------------------
  const backLine = curveOf(cubic([-40, 0], [-26, -24], [18, -26], [48, -3], 30));
  let scales = "";
  for (let row = -2; row <= 2; row++) {
    const y = row * 6.4;
    for (let x = -30 + (row & 1 ? 4.5 : 0); x <= 16; x += 9) {
      const h = 21 * Math.sqrt(Math.max(0, 1 - ((x - 4) / 46) ** 2));
      if (Math.abs(y) + 4.4 < h) scales += `M${n1(x)} ${n1(y - 3.4)}q4.6 3.4 0 6.8`;
    }
  }
  const fishDef = `<g id="fish" stroke-linejoin="round" stroke-linecap="round">
    <path d="M-18 -17C-12 -34 6 -42 12 -36C12 -30 20 -24 28 -18Z" fill="${gold}" stroke="${ink}" stroke-width="2"/><path d="M-11 -20L-5 -33M-3 -21L3 -37M5 -21L10 -35M13 -21L17 -28" fill="none" stroke="${ink}" stroke-width="1" opacity="0.6"/>
    <path d="M-2 19C-4 30 -14 35 -21 31C-17 27 -15 23 -13 19Z" fill="${gold}" stroke="${ink}" stroke-width="2"/><path d="M-6 21L-13 30M-10 20L-17 29" fill="none" stroke="${ink}" stroke-width="1" opacity="0.6"/>
    <path d="M-37 0C-46 -5 -56 -19 -68 -25C-61 -10 -61 10 -68 25C-56 19 -46 5 -37 0Z" fill="${gold}" stroke="${ink}" stroke-width="2.4"/><path d="M-43 -2L-62 -19M-44 -1L-61 -10M-45 0H-61M-44 1L-61 10M-43 2L-62 19" fill="none" stroke="${ink}" stroke-width="1" opacity="0.6"/>
    <path d="M-40 0C-26 -24 18 -26 48 -3Q52 0 48 3C18 24 -26 22 -40 0Z" fill="${gold}"/><path d="M-38 2C-20 9 22 11 47 3C18 24 -26 22 -40 0Z" fill="${goldLite}" opacity="0.8"/>
    <path d="${ticksD(backLine, 3.2, 1.4, (t) => 6.5 * Math.sin(Math.PI * t), 0, 5)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.5"/>
    <path d="${scales}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.55"/>
    <path d="M-40 0C-26 -24 18 -26 48 -3Q52 0 48 3C18 24 -26 22 -40 0Z" fill="none" stroke="${ink}" stroke-width="2.6"/>
    <path d="M26 -13Q18 0 26 13" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.8"/><path d="M48 3Q44 5.4 41 3.4" fill="none" stroke="${ink}" stroke-width="1.3"/>
    <path d="M16 3C10 6 4 12 4 18C12 16 18 10 20 5Z" fill="${goldDeep}" stroke="${ink}" stroke-width="1.6"/><path d="M15 6L7 14M17 8L10 15" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.6"/>
    <circle cx="35" cy="-5" r="4.6" fill="#ffffff" stroke="${ink}" stroke-width="1.6"/><circle cx="36" cy="-5" r="2.1" fill="${ink}"/></g>`;
  const fish = (x: number, y: number, k: number, flip: 1 | -1, tilt: number) => `<use href="#fish" xlink:href="#fish" transform="translate(${x} ${y}) rotate(${tilt}) scale(${o2(k * flip)} ${k})"/>`;

  // bubbles: at the sides and in the top of the water, never behind the word
  let bubbles = "";
  let shines = "";
  for (const [x, y, k] of [[176, 372, 5], [166, 330, 7.5], [178, 288, 4.5], [170, 246, 6], [196, 178, 9.5], [214, 130, 6], [190, 94, 4.2], [1030, 362, 5], [1040, 318, 7.5], [1028, 272, 4.5], [1036, 232, 6], [1006, 186, 9.5], [990, 138, 6], [1012, 96, 4.2], [432, 96, 4.4], [446, 70, 3.2], [706, 132, 3.6], [694, 108, 2.8]]) {
    bubbles += oval(x, y, k, k);
    shines += `M${n1(x - k * 0.56)} ${n1(y - k * 0.08)}A${n1(k * 0.6)} ${n1(k * 0.6)} 0 0 1 ${n1(x - k * 0.06)} ${n1(y - k * 0.58)}`;
  }

  // -------------------------------------------------------------------------------------------
  // The starfish and the shell, on the near sand at either side of the ribbon. (On a phone the
  // ribbon is larger against the card: about x 312 to 892, from about y 573. Both stand clear of that.)
  // -------------------------------------------------------------------------------------------
  const starfish = (x: number, y: number, R: number, turn: number) => {
    // Squashed 0.62 in depth, as the sand dollar and every pebble are: it lies flat on the sand.
    const pt = (deg: number, rad: number): Pt => [x + rad * Math.cos(deg * RAD), y + rad * 0.62 * Math.sin(deg * RAD)];
    const p: Pt[] = [];
    let beads = "";
    for (let i = 0; i < 5; i++) {
      const a = -90 + turn + i * 72;
      p.push(pt(a - 36, R * 0.36), pt(a - 8, R * 0.95), pt(a + 8, R * 0.95));
      beads += beadsAlong(curveOf([pt(a, R * 0.2), pt(a, R * 0.78)]), 5.2, 1.4, ink, 0.55);
    }
    const d = blob(p);
    return `<ellipse cx="${n1(x - 6)}" cy="${n1(y + R * 0.45)}" rx="${n1(R * 0.9)}" ry="6" fill="url(#sh)"/><clipPath id="stf"><path d="${d}"/></clipPath>
      <path d="${d}" fill="#dc9f6b"/><g clip-path="url(#stf)"><path d="${d}${blob(shift(p, 4.5, -4.5))}" fill-rule="evenodd" fill="#b9743f" opacity="0.7"/></g>
      ${beads}<path d="${oval(x, y, R * 0.13, R * 0.08)}" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.6"/>
      <path d="${d}" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>`;
  };
  const shell = (x: number, y: number, R: number, turn: number) => {
    const pt = (i: number, rad: number, half = 0): Pt => [rad * Math.cos((-168 + ((i + half) * 156) / 8) * RAD), rad * Math.sin((-168 + ((i + half) * 156) / 8) * RAD)];
    let rimD = `M${pathD([pt(0, R)], "")}`;
    let ribs = "";
    let growth = "";
    for (let i = 0; i < 8; i++) rimD += `Q${pathD([pt(i, R * 1.1, 0.5)], "")} ${pathD([pt(i + 1, R)], "")}`;
    for (let i = 0; i <= 8; i++) ribs += `M0 -3L${pathD([pt(i, R * 0.98)], "")}`;
    for (const f of [0.56, 0.78]) {
      growth += `M${pathD([pt(0, R * f)], "")}`;
      for (let i = 0; i < 8; i++) growth += `Q${pathD([pt(i, R * f * 1.07, 0.5)], "")} ${pathD([pt(i + 1, R * f)], "")}`;
    }
    return `<ellipse cx="${n1(x - 4)}" cy="${n1(y + 5)}" rx="${n1(R * 1.05)}" ry="6" fill="url(#sh)"/><g transform="translate(${x} ${y}) rotate(${turn})" stroke-linejoin="round">
      <path d="M-11 3L-17 -8L0 -5L17 -8L11 3Z" fill="#e9cdb6" stroke="${ink}" stroke-width="2"/>
      <path d="${rimD}L0 2Z" fill="#f6ead6" stroke="${ink}" stroke-width="2.5"/>
      <path d="${growth}" fill="none" stroke="#d79f8c" stroke-width="2.4" opacity="0.6"/>
      <path d="${ribs}" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.6" stroke-linecap="round"/></g>`;
  };

  // the surface, seen from under it: three bright wavy lines along the top of the water
  const surf = [50, 61, 75]
    .map((y0, i) => {
      let d = "";
      for (let x = X0; x <= X1; x += 6) d += `${x === X0 ? "M" : "L"}${x} ${n1(y0 + (2.2 + i) * Math.sin(x / (13 + i * 6) + i * 1.9) + (1 + i * 0.6) * Math.sin(x / (41 + i * 9) + i))}`;
      return `<path d="${d}" fill="none" stroke="${lite}" stroke-width="${n1(1.8 - i * 0.3)}" opacity="${o2(0.62 - i * 0.17)}" stroke-linejoin="round"/>`;
    })
    .join("");

  const yb = DUNE + 8; // where the rays end: just under the dune line, behind the sand

  // -------------------------------------------------------------------------------------------
  // The light on the sand, in the bank's own perspective (the owner, 2026-12-05: "redraw in
  // perspective, as synthwave does"). It was an oval, and nothing that lies on a floor in one-point
  // perspective is a free oval: every edge of this light is LEVEL, RUNS TO (CX, VY), or is the dune
  // line itself, where the sand ends. A level gradient (`pool`: faint at the dune, strongest a little
  // under the feet, gone by POOL_END, as the oval was down the middle) is laid in nested lanes. Each
  // lane's far end is where the edges of a beam of the light from above meet the dune (the middle
  // beam, then the two side beams' inner edges, then their outer edges), so every step in the light
  // starts at a beam's edge. Each lane adds its own strength, so the light is brightest under the
  // middle beam and steps down toward the sides (the sand between the middle and side beams is a
  // step brighter than the sand under the side beams: it is one pool, not three).
  // -------------------------------------------------------------------------------------------
  // The eye's height. Nothing on the sand runs back, so it is read from how the sand's own sizes
  // grow toward you: a ripple's dash grows as 0.55 + 1.5 d, which would be nothing at y 316 (the
  // gaps between dashes, 0.5 + d, give y 285, and a ripple's wavelength, 12 + 52 d, y 347).
  const VY = 316;
  const POOL_END = FEET_Y + 78;
  /** Where the edge of the beam that starts at x0 (on the window's top) meets the dune line. */
  const onDune = (x0: number): Pt => {
    let y = DUNE;
    for (let i = 0; i < 6; i++) y = duneY(ray(x0, y));
    return [ray(x0, y), y];
  };
  /** A lane: along the dune (on the dune line's own points) between two beams' edges, then down a line to (CX, VY) from each to POOL_END. */
  const lane = (a: number, b: number) => {
    const [[xl, yl], [xr, yr]] = [onDune(a), onDune(b)];
    /** The x, at the depth `to`, of the line from (CX, VY) through (x, y). */
    const run = (x: number, y: number, to: number) => CX + ((x - CX) * (to - VY)) / (y - VY);
    let d = `M${n1(xl)} ${n1(yl)}`;
    for (let x = X0 + Math.ceil((xl - X0) / 12) * 12; x < xr; x += 12) d += `L${x} ${n1(duneY(x))}`;
    return `${d}L${n1(xr)} ${n1(yr)}L${n1(run(xr, yr, POOL_END))} ${POOL_END}H${n1(run(xl, yl, POOL_END))}Z`;
  };
  const POOL: [number, number, number][] = [[395, 800, 0.12], [470, 735, 0.25], [545, 655, 0.38]]; // [beam edges on the window's top, strength]
  const pool = POOL.map(([a, b, s]) => `<path d="${lane(a, b)}" fill="url(#pool)" fill-opacity="${s}"/>`).join("");
  return `<defs>${clip("w")}${hatch("kh", 28, 3.6, ink, 1, 0.3)}${hatch("rh", 58, 4.2, ink, 1.1, 0.42)}${hatch("rx", -36, 4.6, ink, 1, 0.34)}${hatch("rw", 58, 7, ink, 1, 0.3)}${hatch("sh", 0, 3.2, ink, 1.1, 0.34)}
    <pattern id="sea" width="48" height="7" patternUnits="userSpaceOnUse"><path d="M0 3.5Q12 1.7 24 3.5T48 3.5" fill="none" stroke="${ink}" stroke-width="1" stroke-opacity="0.3"/></pattern>
    ${lightPool("glow", CX, 330, 640, 256, lite, 0.5)}
    <linearGradient id="pool" gradientUnits="userSpaceOnUse" x1="0" y1="${DUNE}" x2="0" y2="${POOL_END}"><stop offset="0" stop-color="#fffbe6" stop-opacity="0.19"/><stop offset="${o2((FEET_Y + 8 - DUNE) / (POOL_END - DUNE))}" stop-color="#fffbe6"/><stop offset="1" stop-color="#fffbe6" stop-opacity="0"/></linearGradient>
    <linearGradient id="sideL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${deep}" stop-opacity="0.62"/><stop offset="1" stop-color="${deep}" stop-opacity="0"/></linearGradient>
    <linearGradient id="sideR" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="${deep}" stop-opacity="0.62"/><stop offset="1" stop-color="${deep}" stop-opacity="0"/></linearGradient>
    <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lite}" stop-opacity="0.5"/><stop offset="1" stop-color="${lite}" stop-opacity="0.14"/></linearGradient>
    <linearGradient id="haze" gradientUnits="userSpaceOnUse" x1="0" y1="${DUNE - 90}" x2="0" y2="${DUNE + 8}"><stop offset="0" stop-color="${lite}" stop-opacity="0"/><stop offset="1" stop-color="${lite}" stop-opacity="0.3"/></linearGradient>
    <linearGradient id="away" gradientUnits="userSpaceOnUse" x1="0" y1="${DUNE - 8}" x2="0" y2="${DUNE + 86}"><stop offset="0" stop-color="${deep}" stop-opacity="0.3"/><stop offset="1" stop-color="${deep}" stop-opacity="0"/></linearGradient>
    ${kelpDefs}${fishDef}</defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${water}"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#sea)"/>
    <rect x="${X0}" y="${Y0}" width="138" height="${WIN.h}" fill="url(#sideL)"/><rect x="${X1 - 138}" y="${Y0}" width="138" height="${WIN.h}" fill="url(#sideR)"/>
    <path d="${far}" fill="${deep}" opacity="0.36"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#glow)"/>
    <path d="${beamD(545, 655, yb)}${beamD(395, 470, yb)}${beamD(735, 800, yb)}" fill="url(#beam)"/>
    <path d="${beamD(288, 330, yb)}${beamD(875, 915, yb)}" fill="url(#beam)" opacity="0.6"/>
    <path d="${raysD(CX, Y0, 250, yb, n1(250 * ((yb - SUN_Y) / (Y0 - SUN_Y))), 41)}" fill="none" stroke="${lite}" stroke-width="1.2" opacity="0.32"/>
    <path d="${fanD(545, 655, yb, 9)}${fanD(395, 470, yb, 7)}${fanD(735, 800, yb, 6)}" fill="none" stroke="${lite}" stroke-width="1.2" opacity="0.32"/>
    <path d="${ridge}V${DUNE + 12}H${X0}Z" fill="${mix(sand, water, 0.5)}"/><path d="${ridge}" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.4" stroke-linejoin="round"/>
    <rect x="${X0}" y="${DUNE - 90}" width="${WIN.w}" height="98" fill="url(#haze)"/>
    ${surf}
    ${fish(352, 132, 1, 1, -6)}${fish(905, 106, 0.86, -1, 4)}${fish(772, 170, 0.56, -1, 8)}
    <!-- the bank -->
    <path d="${bank}" fill="${sand}"/><path d="${bank}" fill="url(#away)"/>
    <path d="${grains[0]}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round" opacity="0.36"/><path d="${grains[1]}" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round" opacity="0.34"/>
    <path d="${crest[0]}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.34" stroke-linejoin="round"/>
    <path d="${under[0]}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.24" stroke-linejoin="round"/><path d="${crest[1]}" fill="none" stroke="${ink}" stroke-width="1.4" opacity="0.5" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="${under[1]}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.34" stroke-linejoin="round"/><path d="${under[2]}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.22" stroke-linejoin="round"/><path d="${crest[2]}" fill="none" stroke="${ink}" stroke-width="1.9" opacity="0.62" stroke-linejoin="round" stroke-linecap="round"/>
    ${pool}
    <path d="${brow}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round" opacity="0.4"/>
    <path d="${dune}" fill="none" stroke="${ink}" stroke-width="2.2" opacity="0.85" stroke-linejoin="round"/>
    <path d="${shades}" fill="url(#sh)"/><path d="${stones}" fill="${stone}" stroke="${ink}" stroke-width="1.6"/><path d="${glints}" fill="none" stroke="${stoneLite}" stroke-width="1.4" stroke-linecap="round"/><path d="${bellies}" fill="none" stroke="${ink}" stroke-width="1" stroke-linecap="round" opacity="0.5"/>
    <!-- the sides: kelp, and the rocks it holds to -->
    ${kelpL}${kelpR}${rockL}${rockR}
    <path d="${grass}" fill="${K.fill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="${bubbles}" fill="#ffffff" fill-opacity="0.24" stroke="${ink}" stroke-width="1.5" stroke-opacity="0.8"/><path d="${shines}" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.9"/>
    <!-- the near sand -->
    ${coralArt}${fan(1066, 630, 112)}${dollar(704, 542, 15)}${turret(392, 516, 1)}
    ${starfish(250, 558, 41, 10)}${shell(918, 570, 41, -10)}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.06"/>
  </g>`;
}
