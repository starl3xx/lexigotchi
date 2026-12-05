/**
 * Spring, drawn again on its own geometry.
 *
 * The layout is the shipped face's (the Spring the game had before this one replaced it,
 * 2026-11-28): the hill is the same circle (KNOLL) and the word stands on its curve (../scenes
 * GROUND.spring); the sun, the three clouds, the two boughs in
 * the upper corners, and the two ranges of far hills are where they were, the size they were, in
 * the colours they were. What changed is how each thing is drawn:
 *
 * - THE SKY is ruled, closer at the top and wider toward the horizon.
 * - THE SUN is ruled in rays, long and short in turn, round a disc with a milled rim.
 * - THE CLOUDS billow: scalloped tops, tucks where two billows meet, ruled shade underneath.
 * - THE FAR HILLS carry lines that follow each slope, and shade under each crest that faces away
 *   from the sun. Behind the word that is all. At the two sides: poplars on the far crest,
 *   hedgerows, hedge trees, and furrowed fields.
 * - THE BOUGHS are branches: tapered limbs with bark and shade, twigs, leaves, blossoms with
 *   notched petals and stamens, buds on their stalks.
 * - THE HILL has depth: small grass and small daisies up the slope, tall grass and large daisies
 *   on stalks in the two near corners (clear of the ribbon).
 * - THE BUTTERFLIES have veined wings and a body; the falling petals are notched and curled.
 */
import { CARD_W as W, beadRing, n1, rng } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { KNOLL, X0, X1, Y0, Y1, clip, mix } from "../faceParts";
import { at, bandD, cubic, curveOf, join, offset, pathD, quad, ticksD, type Curve, type Pt } from "../kit";

const RAD = Math.PI / 180;
/** Two decimals, for an opacity or a scale (n1 alone would flatten 0.36 to 0.4). */
const o2 = (v: number) => Number(v.toFixed(2));
const use = (id: string, tf: string) => `<use href="#${id}" xlink:href="#${id}" transform="${tf}"/>`;
/** A round bead as a piece of a path. */
const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;
/** The height of a sampled curve at x (the curve runs left to right). */
function yOn(c: Curve, x: number): number {
  const p = c.p;
  let k = 1;
  while (k < p.length - 1 && p[k][0] < x) k++;
  const [ax, ay] = p[k - 1];
  const [bx, by] = p[k];
  return ay + ((by - ay) * (x - ax)) / (bx - ax || 1);
}

export function spring(): string {
  // the shipped face's colours
  const ink = "#34412f";
  const sky = "#dfe9e6";
  // The two ranges behind the word's hill go paler and cooler with distance, and their line work
  // fainter, as air does it (starl3xx, 2026-11-28: "the hills in the backhround should get
  // progressively lighter... the two hills behind the main one are the exact same shade, which
  // hurts perspective"; then: "the hills inbetween the farthest one and the foreground should be
  // inbetween in terms of lightness"). The far range is most of the way to the sky's own tone, and
  // the middle range is halfway between it and the word's own hill.
  const far = "#cfdfd2";
  const near = "#c4d8b7";
  const grass = "#b9d09c";
  const pink = "#e9bcc3";
  const rose = "#d6919d";
  const bark = "#80634c";
  const gold = "#e8c65a";
  // shades of them
  const barkLite = mix(bark, "#ffffff", 0.34);
  const twig = mix(bark, ink, 0.45);
  const calyx = mix(bark, rose, 0.4);
  const leaf = mix(near, ink, 0.16);
  const blade = mix(grass, ink, 0.15);
  const treeFar = mix(far, ink, 0.26);
  const treeNear = mix(near, ink, 0.32);
  const field = mix(near, "#ffffff", 0.15);

  const cx = W / 2;
  const cy = FEET_Y + KNOLL;
  /** A point on the hill: `deg` round from its top, `depth` below its line. */
  const on = (deg: number, depth: number): Pt => [cx + (KNOLL - depth) * Math.sin(deg * RAD), cy - (KNOLL - depth) * Math.cos(deg * RAD)];
  /** The hill's line at x. */
  const hillY = (x: number) => cy - Math.sqrt(KNOLL * KNOLL - (x - cx) * (x - cx));

  // -------------------------------------------------------------------------------------------
  // The sky: ruled lines, closer at the top and wider toward the horizon.
  // -------------------------------------------------------------------------------------------
  const skyLines = ["", "", ""];
  for (let y = Y0 + 5, gap = 5; y < 274; gap += 0.36, y += gap) skyLines[y < 118 ? 0 : y < 196 ? 1 : 2] += `M${X0} ${n1(y)}H${X1}`;

  // -------------------------------------------------------------------------------------------
  // The sun: rays ruled long and short in turn, hairlines between them, a disc with a milled rim.
  // -------------------------------------------------------------------------------------------
  const [SX, SY] = [806, 132];
  const sp = (r: number, deg: number) => `${n1(SX + r * Math.cos(deg * RAD))} ${n1(SY + r * Math.sin(deg * RAD))}`;
  let rays = "";
  let hairs = "";
  for (let i = 0; i < 32; i++) {
    const a = i * 11.25 - 90;
    const long = i % 2 === 0;
    const da = (long ? 1.9 : 1.4) / 52 / RAD;
    rays += `M${sp(52, a - da)}L${sp(long ? 86 : 69, a)}L${sp(52, a + da)}Z`;
    hairs += `M${sp(52, a + 3.75)}L${sp(long ? 62 : 60, a + 3.75)}M${sp(52, a + 7.5)}L${sp(long ? 60 : 62, a + 7.5)}`;
  }
  const sun = `<circle cx="${SX}" cy="${SY}" r="100" fill="url(#sun)"/>
    <path d="${rays}" fill="${ink}" opacity="0.5"/><path d="${hairs}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.45"/>
    ${beadRing(SX, SY, 47, 5.2, 1.1, ink, 0.5)}
    <circle cx="${SX}" cy="${SY}" r="42" fill="#fbf0c6" stroke="${ink}" stroke-width="2.2"/>
    <circle cx="${SX}" cy="${SY}" r="38.6" fill="none" stroke="${ink}" stroke-width="4" stroke-dasharray="1 2.37" opacity="0.4"/>
    <circle cx="${SX}" cy="${SY}" r="35.4" fill="none" stroke="${ink}" stroke-width="1" opacity="0.5"/>`;

  // -------------------------------------------------------------------------------------------
  // The clouds: billows of different sizes along the top, a tuck where two billows meet, and
  // ruled shade along the underside, longest on the side away from the sun.
  // -------------------------------------------------------------------------------------------
  const SHAPES = [
    {
      out: "M-62 0A10 10 0 0 1 -50 -15A13 13 0 0 1 -30 -26A17 17 0 0 1 -6 -44A18 18 0 0 1 26 -40A14 14 0 0 1 46 -24A12 12 0 0 1 60 -6Q66 1 55 1.6Q28 5 0 2.6Q-30 5.6 -62 0Z",
      tucks: "M-50 -15q4.4 1 5.6 5.4M-30 -26q5 4 3.4 10M-6 -44q4 6 -1 12M26 -40q-2 8 4 11.6M46 -24q-5 3 -4.6 9",
      puffs: "M-42 -6A13 13 0 0 1 -19 -16q3 1.6 3.2 5M-19 -16A15 15 0 0 1 6 -19M12 -12A14 14 0 0 1 37 -15q2.6 1.6 2.4 4.6M37 -15A9 9 0 0 1 49 -6",
      echo: "M-60.6 -3.9A7 7 0 0 1 -56.2 -12.3M-46.9 -16.8A10 10 0 0 1 -38.4 -25M-27 -27.6A14 14 0 0 1 -16.8 -42M-24.2 -29.6A11 11 0 0 1 -18.7 -38.1M-4.6 -40.4A15 15 0 0 1 5.1 -48.6",
      rule: "M-56 -2H44M-57 -4.8H26M-55 -7.6H8M-52 -10.4H-12M-48 -13.2H-28M-36 -9.4h13M-34 -6.6h8M17 -11h12M19 -8.2h7",
    },
    {
      out: "M-60 0A9 9 0 0 1 -47 -12A14 14 0 0 1 -24 -27A16 16 0 0 1 6 -36A16 16 0 0 1 34 -24A15.5 15.5 0 0 1 58 -7Q64 1 52 1.6Q24 4.6 -4 2.4Q-32 5 -60 0Z",
      tucks: "M-47 -12q4 2 5 6M-24 -27q5 4 3 10M6 -36q-2 7 3 11M34 -24q-5 3 -5 9",
      puffs: "M-38 -5A12 12 0 0 1 -16 -13q2.8 1.4 3 4.6M-16 -13A14 14 0 0 1 10 -14M16 -9A12 12 0 0 1 40 -9",
      echo: "M-58.3 -3.8A6 6 0 0 1 -54.5 -10.4M-45 -18.2A11 11 0 0 1 -36.8 -27.8M-20.6 -31.7A13 13 0 0 1 -11.4 -40.9",
      rule: "M-54 -2H40M-54 -4.8H22M-51 -7.6H2M-46 -10.4H-18M-30 -8h11M20 -6h9",
    },
  ];
  const cloud = (x: number, y: number, k: number, flip: 1 | -1, v: 0 | 1) => {
    const s = SHAPES[v];
    const sw = (w: number) => n1(w / k);
    return `<g transform="translate(${x} ${y}) scale(${o2(flip * k)} ${o2(k)})" fill="none" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">
      <path d="${s.out}" fill="#ffffff" fill-opacity="0.94" stroke-width="${sw(2.2)}"/><path d="${s.rule}" stroke-width="${sw(1)}" opacity="0.5"/>
      <path d="${s.puffs}" stroke-width="${sw(1.2)}" opacity="0.5"/><path d="${s.echo}" stroke-width="${sw(1)}" opacity="0.5"/><path d="${s.tucks}" stroke-width="${sw(1.4)}" opacity="0.8"/></g>`;
  };
  const clouds = `${cloud(430, 130, 1.1, 1, 0)}${cloud(650, 218, 0.8, 1, 1)}${cloud(1010, 250, 0.95, -1, 0)}`;

  // -------------------------------------------------------------------------------------------
  // The far hills. Each range keeps its shipped outline. Its lines follow its slope: the ridge's
  // own curve, flattening as it comes down. Under each crest that faces away from the sun, short
  // strokes down the fall of the slope. Behind the word there is nothing else.
  // -------------------------------------------------------------------------------------------
  const R1: Pt[] = [[X0, 372], [260, 280], [520, 356], [780, 432], [X1, 318]];
  const R2: Pt[] = [[X0, 408], [210, 392], [430, 414], [650, 436], [860, 372], [1010, 348], [X1, 396]];
  const range1 = `M${X0} 372Q260 280 520 356T${X1} 318V${Y1}H${X0}Z`;
  const range2 = `M${X0} 408Q210 392 430 414T860 372Q1010 348 ${X1} 396V${Y1}H${X0}Z`;
  const sample = (p: Pt[]) => {
    const parts: Pt[][] = [];
    for (let i = 0; i + 2 < p.length; i += 2) parts.push(quad(p[i], p[i + 1], p[i + 2], 22));
    return curveOf(join(...parts));
  };
  const ridge1 = sample(R1);
  const ridge2 = sample(R2);
  const strata = (p: Pt[], base: number, ts: number[]) =>
    ts
      .map((t) => {
        const L = (y: number) => n1(y + (base - y) * t);
        let d = `M${p[0][0]} ${L(p[0][1])}`;
        for (let i = 1; i < p.length; i += 2) d += `Q${p[i][0]} ${L(p[i][1])} ${p[i + 1][0]} ${L(p[i + 1][1])}`;
        return d;
      })
      .join("");
  const crest = (c: Curve, x0: number, x1: number, gap: number, len: number, slant: number) => {
    let d = "";
    for (let x = x0; x <= x1; x += gap) {
      const l = len * Math.pow(Math.sin((Math.PI * (x - x0)) / (x1 - x0)), 0.6) * (0.74 + 0.26 * Math.sin(x * 1.7));
      if (l > 1.5) d += `M${n1(x)} ${n1(yOn(c, x) + 2)}l${n1(slant * l)} ${n1(l)}`;
    }
    return d;
  };
  /** A hedgerow along a curve: a low bank of bumps, `h0` tall at its start and `h1` at its end. */
  const hedge = (p: Pt[], h0: number, h1: number, n: number, fill = treeNear) => {
    const c = curveOf(p);
    let d = `M${n1(c.p[0][0])} ${n1(c.p[0][1])}`;
    for (let i = 0; i < n; i++) {
      const m = at(c, ((i + 0.5) / n) * c.len);
      const b = at(c, ((i + 1) / n) * c.len);
      const h = (h0 + ((h1 - h0) * (i + 0.5)) / n) * [1, 1.3, 0.85, 1.1, 0.75][i % 5];
      d += `Q${n1(m.x + m.ty * h * 2)} ${n1(m.y - m.tx * h * 2)} ${n1(b.x)} ${n1(b.y)}`;
    }
    return `<path d="${d}${pathD([...c.p].reverse(), "L")}Z" fill="${fill}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/><path d="${ticksD(c, 3.4, 0.8, 2.6)}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.4"/>`;
  };
  /**
   * Furrows: a ploughed field under a hedge. Every furrow runs away to one far point (vx, vy), so
   * the field lies on the ground. The furrow from the hedge's point at `x` comes forward as far as
   * `yEnd` (the word's hill covers the rest); `fromHedge(x)` is that line, and the field's own edge.
   */
  const fromHedge = (top: Curve, x: number, vx: number, vy: number, yEnd: number): [Pt, Pt] => {
    const y = yOn(top, x) + 2;
    const s = (yEnd - y) / (y - vy);
    return [[x, y], [x + (x - vx) * s, yEnd]];
  };
  const furrows = (top: Curve, x0: number, x1: number, n: number, vx: number, vy: number) => {
    let d = "";
    for (let i = 0; i <= n; i++) d += pathD(fromHedge(top, x0 + ((x1 - x0) * i) / n, vx, vy, 506));
    return d;
  };
  const trees = (id: string, list: number[][], c: Curve, flip: 1 | -1) => list.map(([x, k]) => use(id, `translate(${x} ${n1(yOn(c, x) + 2)}) scale(${o2(flip * k)} ${o2(k)})`)).join("");

  // The two sides (outside the word's width): a furrowed field under a hedgerow, hedge trees, a
  // line of trees going up the slope, poplars along the far crest. The two sides are not twins.
  const hedgeA: Pt[] = quad([X0 - 4, 452], [100, 438], [158, 441], 14);
  const cA = curveOf(hedgeA);
  const hedgeC: Pt[] = quad([1042, 404], [1100, 403], [X1 + 4, 432], 14);
  const cC = curveOf(hedgeC);
  const tree = (id: string, x: number, y: number, k: number, flip: 1 | -1) => use(id, `translate(${x} ${n1(y)}) scale(${o2(flip * k)} ${o2(k)})`);
  const sideFar = `${trees("pp", [[56, 1.02], [77, 0.92], [95, 0.84], [110, 0.76], [128, 0.7], [141, 0.62], [156, 0.56], [167, 0.5]], ridge1, 1)}${trees("pp", [[1052, 0.5], [1066, 0.58], [1083, 0.68], [1098, 0.76], [1118, 0.9], [1140, 1.02]], ridge1, -1)}
    ${hedge(quad([X0 - 4, 393], [70, 385], [120, 379], 8), 3, 1.8, 9, treeFar)}${hedge(quad([1092, 353], [1126, 351], [X1 + 4, 342], 8), 2, 3.2, 8, treeFar)}${tree("rf", 1128, 351, 0.5, -1)}${tree("rf", 84, 385, 0.46, 1)}`;
  const edgeA = fromHedge(cA, 157, 205, 372, 506);
  const edgeC = fromHedge(cC, 1043, 990, 340, 506);
  const sideNear = `<path d="${pathD(hedgeA)}${pathD([edgeA[1]], "L")}H${X0 - 4}Z${pathD([edgeC[1]])}${pathD(hedgeC, "L")}V506Z" fill="${field}"/>
    <path d="${furrows(cA, 50, 146, 9, 205, 372)}${furrows(cC, 1054, 1150, 9, 990, 340)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.34"/>
    ${tree("rt", 128, 409, 0.44, 1)}${tree("rt", 121, 421, 0.54, 1)}${tree("rt", 113, 434, 0.64, 1)}${tree("rt", 1081, 379, 0.44, -1)}${tree("rt", 1088, 389, 0.54, -1)}${tree("rt", 1095, 400, 0.64, -1)}
    <path d="${pathD(edgeA)}${pathD(edgeC)}" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.6"/>${hedge(hedgeA, 5.4, 3.4, 14)}${hedge(hedgeC, 3.4, 5.6, 14)}
    ${trees("rt", [[60, 0.86], [150, 0.7]], cA, 1)}${trees("rt", [[1052, 0.66], [1136, 0.94]], cC, -1)}${trees("rt", [[1122, 0.7]], ridge2, -1)}`;
  const hills = `<path d="${range1}" fill="${far}" stroke="${ink}" stroke-width="1.6" stroke-opacity="0.6"/>
    <g fill="none" stroke="${ink}" stroke-width="0.9"><path d="${strata(R1, 470, [0.05, 0.11, 0.18])}" opacity="0.18"/><path d="${strata(R1, 470, [0.26, 0.35, 0.45, 0.56, 0.68])}" opacity="0.13"/>
      <path d="${crest(ridge1, 56, 284, 5.5, 15, -0.5)}${crest(ridge1, 790, 1152, 5.5, 15, -0.5)}" opacity="0.16"/></g>
    <path d="${range1}" fill="url(#mist)"/>
    <g opacity="0.71">${sideFar}</g>
    <path d="${range2}" fill="${near}" stroke="${ink}" stroke-width="1.8" stroke-opacity="0.8"/>
    <g fill="none" stroke="${ink}" stroke-width="1"><path d="${strata(R2, 500, [0.07, 0.15, 0.24])}" opacity="0.24"/><path d="${strata(R2, 500, [0.34, 0.45, 0.57, 0.7, 0.84])}" opacity="0.18"/>
      <path d="${crest(ridge2, 574, 978, 5.5, 12, -0.5)}" opacity="0.21"/></g>
    ${sideNear}`;
  // a poplar; a round tree (its crown in clumps, hatched on the side away from the sun), in the near range's green and in the far one's
  const crown = `<path d="M-8.4 -13.6Q-11.6 -18.6 -6.6 -21.6Q-6 -27 -0.4 -25.6Q4.6 -29 7.4 -23.4Q12 -20.6 8.6 -15.4Q9.4 -10 4 -10Q0.4 -7 -3.4 -9.8Q-8.6 -9.2 -8.4 -13.6Z"`;
  const crownLines = `<path d="M-3.4 -19.6Q-0.6 -22.4 2.6 -20.2M-5.4 -14.6Q-2.6 -17.4 0.6 -15.4M1.6 -14Q4.4 -16.2 6.6 -14.2" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.6"/><path d="M-7.6 -14.6l3.4 3.6M-7.8 -17.6l5.6 6M-6 -19.4l2.6 2.8M-4 -11.6l2 2" fill="none" stroke="${ink}" stroke-width="0.7" opacity="0.5"/>`;
  const trunk = `<path d="M0 1V-9.6M0 -5.6l3 -3.4M0 -4l-2.6 -3" fill="none" stroke="${ink}" stroke-width="1.5"/>`;
  const treeDefs = `<g id="pp" stroke-linejoin="round"><path d="M0 1V-7" fill="none" stroke="${ink}" stroke-width="1.5"/><path d="M0 -27C4.6 -22 5.6 -11 0 -5C-5.6 -11 -4.6 -22 0 -27Z" fill="${treeFar}" stroke="${ink}" stroke-width="1.3"/><path d="M-1.8 -9Q-3.6 -15 -1.2 -22M0.4 -8Q-1.2 -15 0.6 -23" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.55"/></g>
    <g id="rt" stroke-linejoin="round" stroke-linecap="round">${trunk}${crown} fill="${treeNear}" stroke="${ink}" stroke-width="1.3"/>${crownLines}</g>
    <g id="rf" stroke-linejoin="round" stroke-linecap="round">${trunk}${crown} fill="${treeFar}" stroke="${ink}" stroke-width="1.3"/>${crownLines}</g>`;
  // -------------------------------------------------------------------------------------------
  // The hill the word stands on: the shipped circle. Depth is drawn on it: its marks, its grass,
  // and its daisies are small and fine up the slope and grow as the ground comes near. Under the
  // word's feet the grass stays short and faint.
  // -------------------------------------------------------------------------------------------
  const rb = rng(31);
  let brow = "";
  for (let deg = -9.72; deg <= 9.72; deg += 0.105) {
    const [x, y] = on(deg + (rb() - 0.5) * 0.05, 1);
    const under = Math.abs(deg) < 7.4;
    const h = (under ? 3 : 5) + rb() * (under ? 3.4 : 6);
    brow += `M${n1(x)} ${n1(y)}l${n1((rb() - 0.5) * 4)} ${n1(-h)}`;
  }
  // Rows of grass along the hill's own curve: clumps of short upright strokes of three heights,
  // with bare ground between the clumps; fine and close up the slope, taller and wider apart as
  // the ground comes near. (Each row is three dashed arcs, one a height: a dash is a blade and the
  // arc's weight is its height. The three share one plan, so their blades stand in the same clumps
  // with their feet on one line.)
  const rg = rng(41);
  let rows = "";
  for (const [d, h, op] of [[7, 3, 0.36], [16, 3.4, 0.38], [27, 4, 0.4], [40, 4.8, 0.42], [55, 5.8, 0.44], [73, 6.8, 0.46], [94, 8, 0.48], [118, 9.4, 0.5], [146, 11, 0.5], [178, 12.6, 0.5]]) {
    const T = 420; // the plan's length; it comes round again after that
    const plan: number[][] = [[], [], []];
    for (let x = rg() * 30; x < T - 30; x += 16 + rg() * 52 + d * 0.25) {
      const n = 2 + Math.floor(rg() * 5);
      for (let j = 0; j < n && x < T - 30; j++) {
        plan[Math.floor(rg() * 3)].push(n1(x));
        x += (2.6 + d * 0.02) * (0.65 + rg() * 0.7);
      }
    }
    const w = d < 60 ? 1 : 1.2;
    const off = n1(rg() * T);
    plan.forEach((list, j) => {
      if (!list.length) return;
      const hj = h * [1, 0.72, 0.46][j];
      const r = n1(KNOLL - d - (h - hj) / 2);
      const sx = Math.sqrt(r * r - (X1 + 6 - cx) ** 2);
      // The dashes start at this height's first blade (never with an empty dash: ../engrave says why
      // not), and the offset puts that blade back where the shared plan has it.
      const dash = list.map((p, i) => `${w} ${n1((i < list.length - 1 ? list[i + 1] : T + list[0]) - p - w)}`).join(" ");
      rows += `<path d="M${X0 - 6} ${n1(cy - sx)}A${r} ${r} 0 0 1 ${X1 + 6} ${n1(cy - sx)}" stroke-width="${n1(hj)}" stroke-dasharray="${dash}" stroke-dashoffset="${n1((off - list[0] + T) % T)}" opacity="${op}"/>`;
    });
  }

  // a tuft of grass, two ways, and a daisy
  const bladeD = (list: number[][]) => list.map(([bx, lean, h, w]) => `M${n1(bx - w)} 0Q${n1(bx - w + lean * 0.2)} ${n1(-h * 0.6)} ${n1(bx + lean)} ${n1(-h)}Q${n1(bx + w + lean * 0.5)} ${n1(-h * 0.5)} ${n1(bx + w)} 0Z`).join("");
  let petalsD = "";
  let petalLines = "";
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2;
    const P = (u: number, v: number) => `${n1(u * Math.cos(a) - v * Math.sin(a))} ${n1(u * Math.sin(a) + v * Math.cos(a))}`;
    petalsD += `M${P(2.6, 0)}C${P(4.5, -2.3)} ${P(9, -2.2)} ${P(10.4, 0)}C${P(9, 2.2)} ${P(4.5, 2.3)} ${P(2.6, 0)}Z`;
    petalLines += `M${P(4.2, 0)}L${P(8.6, 0)}`;
  }
  // a daisy far up the slope: its petals are one scalloped rim, so it stays white when it is small
  let rim = "";
  let rimCuts = "";
  for (let i = 0; i < 11; i++) {
    const [a0, a1] = [(i / 11) * Math.PI * 2, ((i + 1) / 11) * Math.PI * 2];
    const am = (a0 + a1) / 2;
    if (!i) rim += `M${n1(8 * Math.cos(a0))} ${n1(8 * Math.sin(a0))}`;
    rim += `Q${n1(11.4 * Math.cos(am))} ${n1(11.4 * Math.sin(am))} ${n1(8 * Math.cos(a1))} ${n1(8 * Math.sin(a1))}`;
    rimCuts += `M${n1(4.6 * Math.cos(a0))} ${n1(4.6 * Math.sin(a0))}L${n1(8 * Math.cos(a0))} ${n1(8 * Math.sin(a0))}`;
  }
  const groundDefs = `<g id="ta"><path d="${bladeD([[-7, -10, 16, 1.5], [-4, -5, 25, 1.7], [-0.5, 1, 31, 1.8], [2.5, 6, 23, 1.7], [5.5, 11, 17, 1.5], [-2, -9, 12, 1.3], [4, 3, 11, 1.2]])}" fill="${blade}" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/></g>
    <g id="tb"><path d="M1 0Q1.6 -22 7.4 -38" fill="none" stroke="${ink}" stroke-width="1"/><path d="${dot(7.4, -38, 1.2)}${dot(5.4, -35, 1.3)}${dot(7.6, -33, 1.3)}${dot(4.2, -31, 1.3)}${dot(6.2, -29, 1.2)}${dot(3.6, -27, 1.1)}" fill="${blade}" stroke="${ink}" stroke-width="0.7"/>
      <path d="${bladeD([[-6, -13, 13, 1.4], [-3.4, -4, 21, 1.6], [0, 2, 28, 1.7], [3, 9, 20, 1.5], [6, 15, 12, 1.4]])}" fill="${blade}" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/></g>
    <g id="dm"><path d="${rim}Z" fill="#ffffff" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/><path d="${rimCuts}" fill="none" stroke="${ink}" stroke-width="0.7" opacity="0.45"/><circle r="3.4" fill="${gold}" stroke="${ink}" stroke-width="0.9"/></g>
    <g id="ds"><circle r="7.4" fill="#ffffff"/><path d="${petalsD}" fill="#ffffff" stroke="${ink}" stroke-width="0.9" stroke-linejoin="round"/><path d="${petalLines}" fill="none" stroke="${ink}" stroke-width="0.6" opacity="0.4"/>
      <circle r="3.3" fill="${gold}" stroke="${ink}" stroke-width="0.9"/><path d="M-1.4 0.8h0.1M0.6 -1h0.1M1.2 1.2h0.1M-0.6 -1.4h0.1" fill="none" stroke="${ink}" stroke-width="0.8" stroke-linecap="round" opacity="0.6"/></g>`;

  interface Item {
    x: number;
    y: number;
    r: number;
    m: string;
  }
  const items: Item[] = [];
  const free = (x: number, y: number, r: number) => items.every((q) => Math.hypot(q.x - x, q.y - y) > (q.r + r) * 0.8);
  /** How near the ground is at (x, y): 0 on the hill's line, 1 at the card's bottom. */
  const nearness = (x: number, y: number) => Math.max(0, Math.min(1, (y - hillY(x)) / (Y1 - hillY(x))));
  const shadow = (x: number, y: number, k: number) => `<path d="M${n1(x - 11 * k)} ${n1(y + 1.6)}h${n1(15 * k)}M${n1(x - 9 * k)} ${n1(y + 4)}h${n1(10 * k)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.3"/>`;
  // The large daisies, on stalks, in the two near corners. Each head is tipped its own way: `sq`
  // is how far it is turned from the eye (1 would be seen from straight above).
  for (const [x, y, k, lean, sq] of [[92, 584, 1.4, 6, 0.66], [164, 612, 1.7, -8, 0.46], [246, 592, 1.3, 5, 0.62], [60, 624, 1.55, 9, 0.5], [286, 620, 1.45, -6, 0.7], [1110, 588, 1.45, -6, 0.62], [1034, 612, 1.7, 8, 0.46], [950, 594, 1.3, -5, 0.68], [1142, 626, 1.55, -9, 0.52], [912, 620, 1.4, 6, 0.6]]) {
    const L = (36 - sq * 16) * k;
    const [hx, hy] = [x + lean * k, y - L];
    const stalk = `M${n1(x)} ${n1(y)}Q${n1(x + lean * k * 0.2)} ${n1(y - L * 0.6)} ${n1(hx)} ${n1(hy)}`;
    const tip = n1(lean * 3);
    items.push({
      x,
      y,
      r: 16 * k,
      m: `${shadow(x, y, k)}<path d="${stalk}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/><path d="${stalk}" fill="none" stroke="${blade}" stroke-width="1.1" stroke-linecap="round"/>
        <ellipse cx="${n1(hx)}" cy="${n1(hy + 2.2 * k)}" rx="${n1(3.8 * k)}" ry="${n1(2.6 * k)}" transform="rotate(${tip} ${n1(hx)} ${n1(hy)})" fill="${blade}" stroke="${ink}" stroke-width="1"/>${use("ds", `translate(${n1(hx)} ${n1(hy)}) rotate(${tip}) scale(${o2(k)} ${o2(k * sq)})`)}`,
    });
  }
  // the daisies up the slope: smaller and finer as they go away
  const rd = rng(53);
  for (let i = 0, made = 0; i < 120 && made < 22; i++) {
    const x = X0 + 16 + rd() * (WIN.w - 32);
    const top = hillY(x);
    const y = top + 30 + Math.pow(rd(), 1.2) * (Y1 - top - 34);
    const turn = rd() * 28;
    const k = 0.56 + 0.7 * Math.pow(nearness(x, y), 1.1);
    if ((x > 318 && x < 882 && y + 9 * k > 568) || !free(x, y, 15 * k)) continue;
    items.push({ x, y, r: 15 * k, m: use(k < 0.95 ? "dm" : "ds", `translate(${n1(x)} ${n1(y)}) rotate(${n1(turn)}) scale(${o2(k)} ${o2(k * 0.72)})`) });
    made++;
  }
  // The grass: tufts, short up the slope and tall in front. Few under the word; most at the two
  // sides, and the tallest in the two near corners, among the large daisies.
  for (const [x, y, k, flip, seedy] of [[120, 606, 1.3, 1, 1], [208, 628, 1.4, -1, 0], [40, 600, 1.2, -1, 0], [1070, 628, 1.4, 1, 0], [1128, 604, 1.3, -1, 1], [984, 618, 1.2, 1, 1], [1164, 606, 1.2, 1, 0]])
    items.push({ x, y, r: 12 * k, m: `${shadow(x, y, k * 0.9)}${use(seedy ? "tb" : "ta", `translate(${x} ${y}) scale(${o2(flip * k)} ${o2(k)})`)}` });
  const rt = rng(61);
  for (let i = 0, made = 0; i < 200 && made < 20; i++) {
    const x = X0 + 12 + rt() * (WIN.w - 24);
    const top = hillY(x);
    const y = top + 12 + Math.pow(rt(), 0.8) * (Y1 + 8 - top - 12);
    const kind = rt() < 0.55 ? "ta" : "tb";
    // The 14th tuft (at 107, 560) turns the other way: drawn as dealt, its seed head ended on the
    // small daisy's centre at (114, 525), and the daisy read as a flower on a stalk of beads.
    const flip = (rt() < 0.5 ? -1 : 1) * (made === 13 ? -1 : 1);
    const middle = Math.abs(x - cx) < 432;
    const k = 0.3 + 1.2 * Math.pow(nearness(x, y), 1.1);
    if ((middle && (y - top < 56 || rt() < 0.6)) || (x > 322 && x < 878 && y > 580) || !free(x, y, 14 * k)) continue;
    items.push({ x, y, r: 14 * k, m: `${k > 0.8 ? shadow(x, y, k * 0.9) : ""}${use(kind, `translate(${n1(x)} ${n1(y)}) scale(${o2(flip * k)} ${o2(k)})`)}` });
    made++;
  }
  items.sort((a, b) => a.y - b.y);
  const meadow = items.map((q) => q.m).join("");

  // -------------------------------------------------------------------------------------------
  // The boughs. A branch: tapered limbs with bark, shade along their underside, and a lit upper
  // edge; twigs; leaves; blossoms with five notched petals and their stamens; buds on stalks.
  // The right bough is the left one's limbs mirrored, with its own blossoms.
  // -------------------------------------------------------------------------------------------
  const petal = "M0 -2.6C-6.6 -4.4 -8.4 -10.6 -4.4 -13.4Q-1.8 -14.6 0 -12Q1.8 -14.6 4.4 -13.4C8.4 -10.6 6.6 -4.4 0 -2.6Z";
  let five = "";
  let stamens = "";
  let anthers = "";
  let flush = "";
  let veins = "";
  for (let i = 0; i < 5; i++) {
    five += `<path transform="rotate(${i * 72})" d="${petal}"/>`;
    const a = (i * 72 - 90) * RAD;
    flush += `M${n1(4.4 * Math.cos(a))} ${n1(4.4 * Math.sin(a))}L${n1(9.6 * Math.cos(a))} ${n1(9.6 * Math.sin(a))}`;
    for (const [off, r1] of [[-0.3, 10.4], [0.3, 10.4], [-0.62, 8.4], [0.62, 8.4]]) veins += `M${n1(5.2 * Math.cos(a + off * 0.6))} ${n1(5.2 * Math.sin(a + off * 0.6))}L${n1(r1 * Math.cos(a + off))} ${n1(r1 * Math.sin(a + off))}`;
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * 36 + 14) * RAD;
    const r = i % 2 ? 5.4 : 7;
    stamens += `M${n1(1.6 * Math.cos(a))} ${n1(1.6 * Math.sin(a))}L${n1(r * Math.cos(a))} ${n1(r * Math.sin(a))}`;
    anthers += dot(r * Math.cos(a), r * Math.sin(a), 0.8);
  }
  const boughDefs = `<g id="bl" stroke-linejoin="round"><g fill="${pink}" stroke="${ink}" stroke-width="1.2">${five}</g><circle r="5" fill="${rose}" opacity="0.4"/><path d="${veins}" fill="none" stroke="${ink}" stroke-width="0.5" opacity="0.34"/><path d="${flush}" fill="none" stroke="${rose}" stroke-width="0.9" opacity="0.8"/>
      <path d="${stamens}" fill="none" stroke="${ink}" stroke-width="0.7" opacity="0.7"/><path d="${anthers}" fill="${gold}" stroke="${ink}" stroke-width="0.5"/><circle r="1.8" fill="${rose}" stroke="${ink}" stroke-width="0.8"/></g>
    <g id="bq" stroke-linejoin="round" stroke-linecap="round"><path d="M-2 -17l-1.4 -4M0 -17.4v-4.8M2 -17l1.4 -4" fill="none" stroke="${ink}" stroke-width="0.7"/><path d="${dot(-3.4, -21, 0.8)}${dot(0, -22.2, 0.8)}${dot(3.4, -21, 0.8)}" fill="${gold}" stroke="${ink}" stroke-width="0.5"/>
      <g fill="${pink}" stroke="${ink}" stroke-width="1.2"><path d="M-1.5 -4C-9 -6 -12 -13 -8.4 -17Q-6 -18 -5 -15.6Q-3.4 -18.4 -1 -17C1 -12 0 -7 -1.5 -4Z"/><path d="M1.5 -4C9 -6 12 -13 8.4 -17Q6 -18 5 -15.6Q3.4 -18.4 1 -17C-1 -12 0 -7 1.5 -4Z"/><path d="M0 -3.6C-5 -7 -5.6 -14 -2.4 -17.6Q-0.8 -18.6 0 -16.4Q0.8 -18.6 2.4 -17.6C5.6 -14 5 -7 0 -3.6Z"/></g>
      <path d="M0 -5.4V-13" fill="none" stroke="${rose}" stroke-width="0.9" opacity="0.8"/><path d="M-2.6 -1Q0 2.6 2.6 -1L1.8 -5H-1.8Z" fill="${calyx}" stroke="${ink}" stroke-width="1"/></g>
    <g id="bd" stroke-linejoin="round" stroke-linecap="round"><path d="M0 0V-5" fill="none" stroke="${twig}" stroke-width="1.3"/><path d="M0 -6.6C-4.6 -8.6 -4.4 -14 0 -16.6C4.4 -14 4.6 -8.6 0 -6.6Z" fill="${pink}" stroke="${ink}" stroke-width="1.1"/><path d="M0 -16.6C-1.6 -13 -1.2 -10 0.6 -7.4" fill="none" stroke="${rose}" stroke-width="0.9"/><path d="M-2.4 -5Q0 -2.4 2.4 -5L1.6 -8.6H-1.6Z" fill="${calyx}" stroke="${ink}" stroke-width="0.9"/></g>
    <g id="lf" stroke-linejoin="round" stroke-linecap="round"><path d="M0 0C4 -6.4 13 -7.4 23 0C13 6 4 5.4 0 0Z" fill="${leaf}" stroke="${ink}" stroke-width="1.2"/><path d="M0 0C4 5.4 13 6 23 0Z" fill="${ink}" opacity="0.14"/>
      <path d="M1 0H21M5 -0.2l3 -3.4M9 -0.2l3.4 -3.8M13 -0.2l3 -3.2M6 0.2l3 2.8M10 0.2l3.2 3M14 0.2l2.8 2.4" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.6"/></g>`;
  const limb = (c: Curve, w0: number, w1: number, lenticels: boolean) => {
    const hw = (t: number) => (w0 + (w1 - w0) * t) / 2;
    const up = offset(c, (t) => -hw(t));
    const dn = offset(c, hw);
    const band = bandD(up, dn);
    let cuts = "";
    if (lenticels)
      for (let s = 9; s < c.len * 0.8; s += 13) {
        const q = at(c, s);
        const h = hw(s / c.len);
        cuts += `M${n1(q.x + q.ty * h * 0.78)} ${n1(q.y - q.tx * h * 0.78)}L${n1(q.x + q.ty * h * 0.12)} ${n1(q.y - q.tx * h * 0.12)}`;
      }
    return `<path d="${band}" fill="${bark}"/><path d="${bandD(offset(c, (t) => hw(t) * 0.16), dn)}" fill="${ink}" opacity="0.2"/>
      <path d="${ticksD(c, 3.4, 0.4, (t) => hw(t) * 0.86, 2.6, 2)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.5"/>
      <path d="${pathD(offset(c, (t) => -hw(t) * 0.46).p)}" fill="none" stroke="${barkLite}" stroke-width="1.3" opacity="0.75"/>${cuts ? `<path d="${cuts}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.6" stroke-linecap="round"/>` : ""}
      <path d="${band}" fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>`;
  };
  const BLOOMS = [[278, 78, 1.25], [242, 100, 1], [202, 112, 1.15], [154, 128, 0.95], [238, 176, 1.2], [206, 162, 0.9], [170, 150, 1.05], [218, 66, 1.1], [104, 142, 1.2], [126, 104, 0.9], [268, 126, 0.85], [182, 78, 0.9]];
  // leaves: young ones, in pairs at the twigs' ends and singly along the limbs
  const LEAVES = [[270, 82, -104, 0.85], [262, 74, -58, 0.7], [214, 52, -158, 0.8], [236, 178, 64, 0.9], [230, 184, 118, 0.7], [88, 141, -118, 0.85], [124, 101, -150, 0.8], [130, 98, -84, 0.66], [266, 130, 86, 0.8], [260, 132, 132, 0.62], [172, 154, 118, 0.85], [148, 121, -72, 0.7], [84, 174, 96, 0.8], [158, 186, 134, 0.7], [58, 146, 112, 0.7]];
  // two small twigs that carry buds only: (where the twig ends, the way it points, the kind)
  const SPURS: [number, number, number, string][] = [[84, 172, 44, "bd"], [66, 163, 150, "bd"], [160, 185, 104, "bq"], [170, 181, 62, "bd"]];
  const bough = (seed: number) => {
    const r = rng(seed);
    const main = curveOf(cubic([X0 - 8, 151], [X0 + 70, 132], [X0 + 150, 118], [X0 + 236, 78], 22));
    const brA = curveOf(cubic([X0 + 96, 128], [X0 + 126, 150], [X0 + 150, 170], [X0 + 196, 176], 16));
    const brB = curveOf(cubic([X0 + 150, 112], [X0 + 160, 86], [X0 + 176, 66], [X0 + 172, Y0 - 6], 14));
    const twigs = "M118 136Q112 118 126 104M240 97Q262 104 268 126M204 84Q192 76 182 78M72 144Q70 160 84 172M178 160Q164 168 160 184";
    let stalks = "M71 156L66 163M166 171L170 181";
    let buds = SPURS.map(([x, y, a, id]) => use(id, `translate(${x} ${y}) rotate(${a + 90}) scale(0.9)`)).join("");
    let blooms = "";
    for (const [bx, by, k] of BLOOMS) {
      blooms += use("bl", `translate(${bx} ${by}) rotate(${n1(r() * 72)}) scale(${o2(k)})`);
      const roll = r();
      const th = Math.atan2(by - 120, bx - 190) + (r() - 0.5) * 1.7;
      const L = (15 + r() * 4) * k;
      const [ex, ey] = [bx + L * Math.cos(th), by + L * Math.sin(th)];
      const [tx, ty] = [ex + 15 * k * Math.cos(th), ey + 15 * k * Math.sin(th)];
      if (roll > 0.72 || tx > 288 || tx < X0 + 6 || ty > 204 || ty < Y0 + 8) continue;
      stalks += `M${bx} ${by}L${n1(ex)} ${n1(ey)}`;
      buds += use(roll < 0.2 ? "bq" : "bd", `translate(${n1(ex)} ${n1(ey)}) rotate(${n1(th / RAD + 90)}) scale(${o2(k * 0.9)})`);
    }
    const leaves = LEAVES.map(([x, y, a, k]) => use("lf", `translate(${x} ${y}) rotate(${n1(a + (r() - 0.5) * 16)}) scale(${o2(k * 1.16)})`)).join("");
    return `<path d="${twigs}" fill="none" stroke="${ink}" stroke-width="4.2" stroke-linecap="round"/><path d="${twigs}" fill="none" stroke="${bark}" stroke-width="2" stroke-linecap="round"/>
      ${limb(brA, 7.4, 3.4, false)}${limb(brB, 6.6, 3.2, false)}${limb(main, 13.6, 4.4, true)}
      <path d="${stalks}" fill="none" stroke="${twig}" stroke-width="1.3" stroke-linecap="round"/>${leaves}${buds}${blooms}`;
  };

  // -------------------------------------------------------------------------------------------
  // The butterflies (veined wings, a banded edge, a body, feelers) and the falling petals (notched,
  // one side curled over). Few and small.
  // -------------------------------------------------------------------------------------------
  const fly = (x: number, y: number, k: number, rot: number, fill: string, turn: number) => {
    const deep = mix(fill, ink, 0.3);
    const wing = `<path d="M1.4 -3C6 -17 21 -24 26 -16C29 -9 19 -1.4 2 1Z" fill="${fill}" stroke="${ink}" stroke-width="1.5"/><path d="M2 1C12 1 21 6 19.6 13.6C18.4 21 8.6 20 2.6 8Z" fill="${fill}" stroke="${ink}" stroke-width="1.5"/>
      <path d="M12.6 -18.4C20 -19.6 24.4 -15 23 -10.6C21.6 -6.6 16 -3.4 11 -2.2M9.4 16.4C14.6 17.4 17.4 13.6 16.6 9.6" fill="none" stroke="${deep}" stroke-width="2.2"/>
      <path d="M2 -2L15 -20.4M2.4 -1.4L22.6 -18.6M2.6 -0.8L26.4 -12M2.6 0L20 -4.4M3 2.6L17.6 5.4M3 4L18.6 14M3 5.6L11.6 18.6" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.6"/>
      <circle cx="17.4" cy="-13" r="2" fill="#ffffff" stroke="${ink}" stroke-width="0.8"/><circle cx="12.6" cy="11" r="1.5" fill="#ffffff" stroke="${ink}" stroke-width="0.7"/>`;
    return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})" stroke-linejoin="round" stroke-linecap="round">${wing}<g transform="scale(${-turn} 1)">${wing}</g>
      <path d="M-0.5 -8.6Q-3.4 -14.6 -7 -16.6M0.5 -8.6Q3.4 -14.6 7 -16.6" fill="none" stroke="${ink}" stroke-width="0.9"/><path d="${dot(-7, -16.6, 0.9)}${dot(7, -16.6, 0.9)}" fill="${ink}"/>
      <ellipse cx="0" cy="4" rx="1.5" ry="7" fill="${ink}"/><ellipse cx="0" cy="-3" rx="2" ry="3.6" fill="${ink}"/><circle cx="0" cy="-7.6" r="1.7" fill="${ink}"/>
      <path d="M-1.2 3h2.4M-1.2 5.6h2.4M-1 8.2h2" fill="none" stroke="${fill}" stroke-width="0.6" opacity="0.8"/></g>`;
  };
  const petalDef = `<g id="pt" stroke-linejoin="round"><path d="M0 0C-4.2 -3.4 -5 -10.4 -2 -13.6Q-0.8 -14.2 0 -13Q0.8 -14.2 2 -13.6C5 -10.4 4.2 -3.4 0 0Z" fill="${pink}" stroke="${ink}" stroke-width="0.9"/><path d="M0 0C3.4 -3 4.6 -9 2.6 -13.2C0.6 -10 -0.4 -5 0 0Z" fill="${rose}" opacity="0.6"/><path d="M-0.4 -1.6Q-2 -6.4 -1.2 -11" fill="none" stroke="${rose}" stroke-width="0.7"/></g>`;
  const fall = (list: number[][]) => list.map(([x, y, a, kx, ky]) => use("pt", `translate(${x} ${y}) rotate(${a}) scale(${kx} ${ky})`)).join("");
  const falling = fall([[150, 238, 40, 0.8, 1], [408, 218, -50, 0.7, 1], [812, 238, 160, 0.85, 0.95], [108, 304, 120, 0.75, 1], [300, 244, 15, 0.6, 0.85], [690, 262, -70, 0.65, 0.9], [1040, 300, 70, 0.8, 1], [1120, 268, -35, 0.7, 0.95]]);
  const landed = fall([[270, 548, 62, 1, 0.6], [935, 532, -70, 0.95, 0.55], [1090, 548, 100, 1, 0.6]]);

  return `<defs>${clip("w")}
    <radialGradient id="sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff3c8" stop-opacity="0.95"/><stop offset="0.5" stop-color="#fff3c8" stop-opacity="0.85"/><stop offset="1" stop-color="#fff3c8" stop-opacity="0"/></radialGradient>
    <linearGradient id="mist" gradientUnits="userSpaceOnUse" x1="0" y1="326" x2="0" y2="426"><stop offset="0" stop-color="${sky}" stop-opacity="0"/><stop offset="1" stop-color="${sky}" stop-opacity="0.42"/></linearGradient>
    <linearGradient id="lit" gradientUnits="userSpaceOnUse" x1="${X0}" y1="0" x2="${X1}" y2="0"><stop offset="0" stop-color="${grass}" stop-opacity="0"/><stop offset="0.2" stop-color="${grass}" stop-opacity="1"/><stop offset="0.8" stop-color="${grass}" stop-opacity="1"/><stop offset="1" stop-color="${grass}" stop-opacity="0"/></linearGradient>
    <clipPath id="kn"><circle cx="${cx}" cy="${cy}" r="${KNOLL}"/></clipPath>
    ${treeDefs}${groundDefs}${boughDefs}${petalDef}</defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${sky}"/>
    <g fill="none" stroke="${ink}" stroke-width="1"><path d="${skyLines[0]}" opacity="0.15"/><path d="${skyLines[1]}" opacity="0.11"/><path d="${skyLines[2]}" opacity="0.07"/></g>
    ${sun}${clouds}
    ${hills}
    ${falling}
    <circle cx="${cx}" cy="${cy}" r="${KNOLL}" fill="${grass}"/>
    <g clip-path="url(#kn)"><g fill="none" stroke="${ink}" stroke-width="1" opacity="0.24">${[11, 23, 37, 53, 71, 91, 113, 137, 163].map((d) => `<circle cx="${cx}" cy="${cy}" r="${KNOLL - d}"/>`).join("")}</g><rect x="${X0}" y="440" width="${WIN.w}" height="${Y1 - 440}" fill="url(#lit)"/></g>
    <circle cx="${cx}" cy="${cy}" r="${KNOLL}" fill="none" stroke="${ink}" stroke-width="3"/>
    <g fill="none" stroke="${ink}">${rows}<path d="${brow}" stroke-width="1.1" opacity="0.65" stroke-linecap="round"/></g>
    ${landed}${meadow}
    ${bough(7)}<g transform="translate(${W} 0) scale(-1 1)">${bough(19)}</g>
    ${fly(352, 258, 0.9, -16, "#f0d98e", 1)}${fly(1090, 286, 0.72, 22, pink, 0.7)}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.06"/>
  </g>`;
}
