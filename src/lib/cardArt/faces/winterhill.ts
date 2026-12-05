/**
 * Winter hill. A snowy hill at night under the northern lights, engraved: a ruled navy sky, the
 * lights in two curtains (a soft violet above a sea green), two ranges of pale snowy mountains,
 * snow-laden pines at the picture's two sides, a small log cabin with one lit window at the left,
 * the hill of snow the word stands on, and snow falling over all of it.
 *
 * VERSION 2 (the owner's three notes on version 1, 2026-11-29; "Winter Hill looks pretty good"):
 * - "The little pine trees in the foreground make no sense. They're way too small ... figure out a
 *   way to give the foreground a little more texture and snow likeness". The three young firs are
 *   gone, and the dry grass with them: nothing small and upright stands in the foreground. Its
 *   texture is the snow's own forms (drifts, hollows, a hummock, glints, a fox's track).
 * - "there's a lot of stars in the background, which I like, but there's almost no visible falling
 *   snow and snowflakes." Snow falls over the whole picture now: round flakes in three sizes, rings
 *   on the hill, and eight six-armed snowflakes. Every star is where it was.
 * - "I like the cabin in the background but it looks a little odd in terms of its perspective." It
 *   is seen straight on now, its gable end toward us, and it stands behind the big pine.
 *
 * THE HILL is Spring's circle exactly (KNOLL, its top on the feet line at the card's centre): the
 * word stands on its curve (../scenes GROUND.winterhill), and the game cuts each letter's shadow at
 * its line, because behind it is sky.
 *
 * NO FLOOR, SO NO FLOOR'S VANISHING POINT: the hill is a crest. Its line is the ground's far edge,
 * and the ground comes forward and down off the card, so there is no near edge. Depth is drawn on
 * it the way Spring draws it: the lines that follow the dome stand closer toward its top, and the
 * snow's forms and the prints of the track are larger as the ground comes near. NOTHING in the
 * picture runs back to a point: the one building, the cabin, is far off and seen straight on.
 *
 * A DARK face, so the word stands in light (../scenes, PEWTER, says why):
 * - behind it, a pale glow low in the sky, and the two ranges of mountains, which are pale (the
 *   farther one lighter, cooler, and fainter in line), where the hands and legs are;
 * - under it, the snow, which is the lightest thing in the picture.
 * The dark things (the pines, the cabin) stand at the two sides, outside x 180 to 1020.
 *
 * THE LIGHTS are two broad bands that flow across the whole width, as the owner drew them: each
 * band's upper edge is ONE smooth drawn line, in long sways that rise toward the right, and the band
 * is a row of fine upright lines hung from it (line, and nothing else but a faint tone under the
 * lines). The lines are long and short in turn and fade down their length, and the band hangs in
 * soft pleats, so its hem swells and ebbs: it thins out toward its fringe as an engraver thins a
 * tone, and is never a fence. A band is one layer everywhere (the first drawing folded each band
 * back on itself; the folds read as steps with a bright post at each, and went, 2026-11-29). The
 * violet band hangs to the green band's edge and a little past it, behind the green. Each has its
 * own edge; neither is a copy of the other. Over the word the green band's fringe ends above y 266.
 *
 * Light comes from the upper left: snow is shaded on its right, the mountains' right faces are
 * hatched, and the hill's cool shadow lies under a drift in its lower right corner.
 */
import { n1, rng, star } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { KNOLL, X0, X1, Y0, Y1, clip, lightPool, mix } from "../faceParts";
import { at, curveOf, type Pt } from "../kit";

const W = 1200;
/** A round bead as a piece of a path. */
const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;
const P = (p: Pt) => `${n1(p[0])} ${n1(p[1])}`;
const line = (p: Pt[], move = "M") => p.map((q, i) => `${i ? "L" : move}${P(q)}`).join("");
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** A point on the curve from a to b that bends toward c. */
const qAt = (a: Pt, c: Pt, b: Pt, t: number): Pt => lerp(lerp(a, c, t), lerp(c, b, t), t);

/** A smooth line through the points given (it passes through each), `per` pieces between two. */
function smooth(p: Pt[], per = 6): Pt[] {
  const out: Pt[] = [];
  const f = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    for (let j = 0; j < per; j++) out.push([f(a[0], b[0], c[0], d[0], j / per), f(a[1], b[1], c[1], d[1], j / per)]);
  }
  out.push(p[p.length - 1]);
  return out;
}
/** The height of a line at x (the line runs left to right). */
function yOn(p: Pt[], x: number): number {
  let k = 1;
  while (k < p.length - 1 && p[k][0] < x) k++;
  const [ax, ay] = p[k - 1];
  const [bx, by] = p[k];
  return ay + ((by - ay) * (x - ax)) / (bx - ax || 1);
}
const step = (t: number) => {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
};

/** A pine's colours: the nearer trees are darker, the farther paler, each in its own mixed inks. */
interface PineInk {
  needle: string;
  deep: string;
  snow: string;
  shade: string;
  ink: string;
  /** the outline's weight */
  sw: number;
  /** needle strokes to a tooth of a bough's foot: 2 on a near tree, 1 on a far one */
  fine: number;
}

/**
 * A snow-laden pine: tiers of boughs, each a skirt of needles with a toothed foot and a cap of
 * snow lying on it, drawn from the lowest tier up so each tier covers the top of the one below.
 * Under each cap the bough is in the cap's shade; needle strokes run from there to the foot's
 * teeth. (px, base) is the foot of its trunk; `h` its height, `hw` its half width at the lowest tier.
 * The colours are passed in (never an opacity on the whole tree: the server's renderer does not
 * hand a group's opacity down to its shapes).
 */
function pine(px: number, base: number, h: number, hw: number, n: number, seed: number, c: PineInk): string {
  const r = rng(seed);
  const top = base - h;
  const LEAD = 0.05; // the bare leader above the first bough, as a share of the tree's height
  const ya = (i: number) => top + h * (LEAD + (1 - LEAD) * Math.pow(i / n, 1.12));
  let out = `<path d="M${n1(px - hw * 0.07)} ${n1(base)}V${n1(top + h * 0.6)}H${n1(px + hw * 0.07)}V${n1(base)}Z" fill="${c.deep}" stroke="${c.ink}" stroke-width="${c.sw}"/>`;
  for (let i = n - 1; i >= 0; i--) {
    const a = ya(i);
    const drop = (ya(i + 1) - a) * 1.46;
    const w = hw * Math.pow((i + 1) / n, 0.86);
    const A: Pt = [px, a];
    const U: Pt = [px, a + drop * 0.74];
    const teeth = 3 + Math.round(i * 0.7);
    const depth = drop * 0.17;
    const side = (s: 1 | -1) => {
      const T: Pt = [px + s * w * (0.9 + r() * 0.18), a + drop * (0.9 + r() * 0.16)];
      const C: Pt = [px + (T[0] - px) * 0.52, a + (T[1] - a) * 0.2];
      // the foot's teeth, from the tip in to the trunk: a point down, then a notch
      const tips: Pt[] = [];
      const foot: Pt[] = [];
      for (let j = 0; j < teeth; j++) {
        const b0 = lerp(T, U, (j + 0.5) / teeth);
        const b1 = lerp(T, U, (j + 1) / teeth);
        const tip: Pt = [b0[0] + s * depth * 0.5, b0[1] + depth * (0.8 + r() * 0.5)];
        tips.push(tip);
        foot.push(tip, [b1[0], b1[1] - depth * 0.45]);
      }
      return { s, T, C, tips, foot };
    };
    const L = side(-1);
    const R = side(1);
    type Side = typeof L;
    const needles = `M${P(L.T)}Q${P(L.C)} ${P(A)}Q${P(R.C)} ${P(R.T)}${line(R.foot, "L")}${line([...L.foot].reverse(), "L")}Z`;
    // the snow: along the top edge, and back along a lumpy line under it, thickest beside the trunk
    const th = (f: number) => drop * 0.36 * (1 - Math.pow(f, 1.4)) + 1.2;
    const low = (q: Side, f: number, more = 0): Pt => {
      const p = qAt(A, q.C, q.T, f);
      return [p[0], p[1] + th(f) + more];
    };
    const END = 0.95;
    const lump = (q: Side, f0: number, f1: number, more = 0) => {
      const [p0, p1] = [low(q, f0, more), low(q, f1, more)];
      const m = lerp(p0, p1, 0.5);
      return `Q${n1(m[0])} ${n1(m[1] + drop * 0.13)} ${P(p1)}`;
    };
    const under = (more: number) => `${lump(R, END, 0.62, more)}${lump(R, 0.62, 0.3, more)}${lump(R, 0.3, 0, more)}${lump(L, 0, 0.3, more)}${lump(L, 0.3, 0.62, more)}${lump(L, 0.62, END, more)}`;
    const cap = `M${P(qAt(A, L.C, L.T, END))}Q${P(lerp(A, L.C, END))} ${P(A)}Q${P(lerp(A, R.C, END))} ${P(qAt(A, R.C, R.T, END))}`;
    const snow = `${cap}${under(0)}Z`;
    // the bough's dark heart, in the cap's shade: from the cap's own lumpy line (a little lower)
    // down to the line between the bough's two tips. The teeth below it stay in the lighter green.
    const dark = `M${P(low(L, END))}${line([low(R, END)], "L")}${under(drop * 0.15)}Z`;
    // needle strokes, from under the cap to each tooth
    let strokes = "";
    for (const q of [L, R])
      q.tips.forEach((tip, j) => {
        const from = low(q, 1 - (j + 0.5) / teeth, drop * 0.1);
        for (let k = 0; k < c.fine; k++) {
          const off = (k - (c.fine - 1) / 2) * (w / teeth) * 0.34;
          const p0 = lerp([from[0] + off, from[1]], tip, 0.22);
          const p1 = lerp([from[0] + off * 0.6, from[1]], [tip[0] + off * 0.5, tip[1]], k === (c.fine - 1) / 2 ? 0.9 : 0.72);
          strokes += `M${P(p0)}l${n1(p1[0] - p0[0])} ${n1(p1[1] - p0[1])}`;
        }
      });
    // shade on the snow's right side: lines that follow the bough
    const sh = (f: number, part: number): Pt => {
      const p = qAt(A, R.C, R.T, f);
      return [p[0], p[1] + th(f) * part];
    };
    let shade = `M${P(sh(0.14, 0.58))}Q${P(sh(0.5, 0.6))} ${P(sh(0.88, 0.5))}`;
    if (c.fine > 1 && i > 1) shade += `M${P(sh(0.3, 0.84))}Q${P(sh(0.52, 0.86))} ${P(sh(0.74, 0.8))}`;
    out += `<path d="${needles}" fill="${c.needle}" stroke="${c.ink}" stroke-width="${c.sw}" stroke-linejoin="round"/>
      <path d="${dark}" fill="${c.deep}"/><path d="${strokes}" fill="none" stroke="${c.deep}" stroke-width="${n1(c.sw * 0.5)}" stroke-linecap="round"/>
      <path d="${snow}" fill="${c.snow}" stroke="${c.ink}" stroke-width="${n1(c.sw * 0.62)}" stroke-linejoin="round"/>
      <path d="${shade}" fill="none" stroke="${c.shade}" stroke-width="${n1(c.sw * 0.5)}" stroke-linecap="round"/>`;
  }
  // the leader: a spike with a pinch of snow on it
  const t0 = top + h * LEAD;
  out += `<path d="M${n1(px)} ${n1(top - h * 0.012)}L${n1(px + hw * 0.035)} ${n1(t0 + 2)}H${n1(px - hw * 0.035)}Z" fill="${c.snow}" stroke="${c.ink}" stroke-width="${n1(c.sw * 0.62)}" stroke-linejoin="round"/>`;
  return out;
}

export function winterhill(): string {
  const ink = "#17203a";
  const skyTop = "#34436c";
  const skyMid = "#51638f";
  const skyLow = "#8194b8";
  const skyInk = "#1b2547";
  const glow = "#dce8ee"; // the pale light low in the sky
  const pale = "#eef2ee"; // the stars, the snowflakes
  const farM = "#c3d0e0";
  const nearM = "#a9bad2";
  const snow = "#eaf0f6";
  const snowShade = "#c9d6e6";
  const snowInk = "#5f7396";
  const green = "#7fceb2";
  const greenLite = "#c4efdc";
  const violet = "#a998dc";
  const violetLite = "#d6ccf2";
  const needle = "#34524c";
  const needleDeep = "#1f3534";
  const log = "#6a5a58";
  const lamp = "#f3c66e";

  const cx = W / 2;
  const cy = FEET_Y + KNOLL;
  /** The hill's line at x. */
  const hillY = (x: number) => cy - Math.sqrt(KNOLL * KNOLL - (x - cx) * (x - cx));

  // ---- the sky: ruled, the lines thinning toward the glow ---------------------------------------
  let rules = "";
  let ry = Y0 + 3;
  for (const [to, w, op] of [[110, 1.4, 0.4], [170, 1.2, 0.33], [230, 1.1, 0.26], [290, 0.9, 0.18], [350, 0.8, 0.11], [410, 0.7, 0.06]]) {
    let d = "";
    for (; ry < to; ry += 5.5) d += `M${X0} ${n1(ry)}H${X1}`;
    rules += `<path d="${d}" fill="none" stroke="${skyInk}" stroke-width="${w}" opacity="${op}"/>`;
  }

  // ---- the northern lights ----------------------------------------------------------------------
  // Two broad bands that FLOW, as the owner drew them: each band's upper edge is ONE smooth line
  // across the card, in long sways that rise toward the right, and a row of fine upright lines
  // hangs from it. A band is one layer everywhere: nothing doubles back, so nothing stacks into a
  // streak. What keeps a band from being a fence:
  // - its lines are long and short in turn (CYCLE), and each fades down its length in three inks;
  // - it hangs in soft pleats (one every `pleat` units): toward a pleat's middle the lines stand a
  //   little closer and hang a little longer, between two pleats wider apart and shorter, and the
  //   edge itself rises and falls a few units with them;
  // - a second, slower swell runs along the hem, out of step with the pleats.
  // So the hem is soft and uneven, never a ruled lower edge.
  // The two edges are placed by hand. Both start low at the left (where a band may come down behind
  // the pine) and end high at the right, as his do, and they sway OUT OF STEP, so neither is a copy
  // of the other: the green climbs early (x 40 to 450), sags (to x 700), and climbs again late
  // (x 800 to 1100); the violet climbs slowly at first and faster in the middle (to x 670), sags
  // (to x 790), and climbs again (to x 1000).
  // Each edge keeps clear of every large star and every six-armed snowflake (they are placed by
  // hand), so none sits on a bright edge as a bead: from a thing's rim to the nearest edge there
  // are 14 units or more of clear sky. When an edge or one of those things moves, measure that
  // again. (The round flakes of the snowfall are moved off an edge by the code that places them.)
  // THE ROOM A BAND HAS over the word is what is left between the two edges and the floor (y 266),
  // so a sag in an edge costs the band under it depth: the green's sag is kept shallow for that.
  const G_EDGE = smooth([[-20, 228], [130, 208], [240, 187], [330, 172], [460, 164], [566, 171], [700, 176], [800, 172], [886, 164], [1000, 148], [1100, 136], [1220, 128]], 12);
  const V_EDGE = smooth([[-20, 136], [130, 125], [300, 114], [408, 106], [486, 94], [566, 82], [668, 73], [790, 85], [880, 71], [960, 58], [1098, 48], [1220, 42]], 12);
  /** Over the word a band's fringe stops above this height; at the two sides it may come lower. */
  const floorAt = (x: number) => 266 + 70 * (step((184 - x) / 70) + step((x - 1016) / 70));
  const CYCLE = [1, 0.6, 0.82, 0.52, 0.94, 0.66, 0.76, 0.46];
  const GAP = 4.7; // between two lines, on average
  /** A band's flow: where its pleats are, and its upper edge. */
  const flow = (edge: Pt[], pleat: number, ph: number) => {
    const phi = (x: number) => (x / pleat) * Math.PI * 2 + ph;
    return { phi, ph, top: (x: number) => yOn(edge, x) + 2.4 * Math.sin(phi(x) + 1) };
  };
  type Flow = ReturnType<typeof flow>;
  const curtain = (f: Flow, color: string, lite: string, room: (x: number, y: number) => number) => {
    /** How far the band hangs at x: the room it has, swelling toward a pleat's middle and along a slower wave (0.7 to 1 of the room). */
    const hang = (x: number) => room(x, f.top(x)) * (0.85 + 0.09 * Math.cos(f.phi(x)) + 0.06 * Math.sin(x / 83 + f.ph * 3));
    // each line in three pieces, one under the other: its head in the strongest ink, then fainter, then faintest
    const d = ["", "", ""];
    for (let i = 0, x = X0 - 3; x < X1 + 3; i++, x += GAP * (1 - 0.28 * Math.cos(f.phi(x)))) {
      const y = Math.round(f.top(x));
      const full = hang(x);
      const len = full * CYCLE[i % CYCLE.length];
      const head = Math.round(Math.min(len, full * 0.34));
      const mid = Math.round(Math.min(len - head, full * 0.3));
      const tail = Math.round(len - head - mid);
      if (head < 3) continue;
      d[0] += `M${n1(x)} ${y}v${head}`;
      if (mid > 2) d[1] += `M${n1(x)} ${y + head}v${mid}`;
      if (tail > 2) d[2] += `M${n1(x)} ${y + head + mid}v${tail}`;
    }
    // the edge, drawn through a point every 12 units; and a faint tone under the lines, in three
    // nested layers of the band's own shape (through every second of those points), so the tone
    // too is strongest under the edge and leaves off in small steps, with no lower edge to see
    const xs: number[] = [];
    for (let x = X0 - 12; x <= X1 + 12; x += 12) xs.push(x);
    const half = xs.filter((_, k) => k % 2 === 0);
    const slice = (t: number) => `${line(half.map((x) => [x, f.top(x)] as Pt))}${line(half.map((x) => [x, f.top(x) + hang(x) * t] as Pt).reverse(), "L")}Z`;
    const tone = [0.4, 0.68, 0.94].map((t) => `<path d="${slice(t)}" fill="${color}" opacity="0.07"/>`).join("");
    return `${tone}<path d="${d[0]}" fill="none" stroke="${color}" stroke-width="1.5" opacity="0.58"/><path d="${d[1]}" fill="none" stroke="${color}" stroke-width="1.3" opacity="0.44"/><path d="${d[2]}" fill="none" stroke="${color}" stroke-width="1.1" opacity="0.26"/>
      <path d="${line(xs.map((x) => [x, f.top(x)] as Pt))}" fill="none" stroke="${lite}" stroke-width="2" stroke-linejoin="round" opacity="0.6"/>`;
  };
  const greenFlow = flow(G_EDGE, 196, 0.7);
  const violetFlow = flow(V_EDGE, 232, 2.4);
  // The violet band hangs down to the green band's edge and a little past it (OVER), behind the
  // green: only the faintest third of its longest lines crosses, so the two inks pass into each
  // other there. (My reading of his draft, where the lines just under the lower band's bright line
  // are pale before they turn green. With OVER at 0 the violet band stops at the green's edge.)
  // The green band hangs to the floor.
  const OVER = 24;
  const lights = `${curtain(violetFlow, violet, violetLite, (x, y) => Math.max(0, Math.min(124, greenFlow.top(x) - y + OVER)))}
    ${curtain(greenFlow, green, greenLite, (x, y) => Math.max(0, Math.min(128, floorAt(x) - y)))}`;

  // ---- the stars: the large ones placed by hand, the small ones by lot ----------------------------
  // (The large ones: five in the dark sky above the lights, most of them in the upper left where
  // that sky is tallest, and four that shine through the violet band, so the top reads evenly
  // across the card.)
  const BIG = [[94, 74, 11.5], [252, 58, 7.5], [408, 80, 9.5], [566, 56, 7], [178, 166, 8], [668, 124, 7.5], [790, 58, 6], [886, 138, 6.5], [1098, 102, 8]];
  const rs = rng(17);
  let starsFar = "";
  let starsNear = "";
  for (let k = 0; k < 100; k++) {
    const x = X0 + 12 + rs() * (WIN.w - 24);
    const y = Y0 + 8 + rs() * 250;
    const size = rs();
    if (rs() < (y - Y0) / 300) continue; // fewer toward the glow
    if (x > 180 && x < 1020 && y > 262) continue;
    if (BIG.some(([bx, by]) => Math.hypot(x - bx, y - by) < 18)) continue;
    if (size > 0.5) starsNear += dot(x, y, n1(1.1 + size * 0.8));
    else starsFar += dot(x, y, n1(0.8 + size * 0.7));
  }
  const bigStar = (x: number, y: number, k: number) => {
    const h = k * 0.46;
    return `${k > 6.8 ? `<path d="M${n1(x - h)} ${n1(y - h)}L${n1(x + h)} ${n1(y + h)}M${n1(x - h)} ${n1(y + h)}L${n1(x + h)} ${n1(y - h)}" stroke="${pale}" stroke-width="0.8" opacity="0.6"/>` : ""}${star(x, y, k, pale)}`;
  };
  const stars = `<path d="${starsFar}" fill="${pale}" opacity="0.5"/><path d="${starsNear}" fill="${pale}" opacity="0.85"/>`;
  const starsBig = BIG.map(([x, y, k]) => bigStar(x, y, k)).join("");

  // ---- the mountains: two ranges, pale; the farther lighter and fainter ---------------------------
  // A range is its skyline, point by point ([x, y, 1 at a summit]). Under each summit a spine comes
  // down, and the face to its right, away from the light, is hatched.
  const FAR = [[-10, 340, 0], [40, 318, 0], [70, 326, 0], [108, 300, 0], [128, 308, 0], [172, 286, 1], [196, 304, 0], [214, 300, 0], [250, 328, 0], [300, 344, 0], [356, 322, 1], [404, 340, 0], [462, 348, 0], [512, 326, 1], [560, 342, 0], [626, 350, 0], [690, 330, 1], [734, 346, 0], [786, 352, 0], [846, 324, 1], [886, 340, 0], [930, 330, 0], [962, 312, 0], [1006, 290, 1], [1034, 308, 0], [1056, 302, 0], [1100, 326, 0], [1150, 312, 0], [1210, 330, 0]];
  const NEAR = [[-10, 388, 0], [50, 370, 0], [110, 380, 0], [160, 362, 1], [210, 376, 0], [270, 366, 0], [330, 384, 0], [400, 372, 1], [470, 388, 0], [540, 380, 0], [610, 394, 0], [680, 378, 1], [750, 390, 0], [820, 374, 0], [890, 390, 0], [950, 372, 0], [1000, 358, 1], [1050, 372, 0], [1100, 362, 0], [1160, 380, 0], [1210, 372, 0]];
  // THE SHADE IS REAL LINES, NOT A PATTERN: the server's renderer draws a turned `<pattern>` hatch as
  // dots at one width and leaves it out at another (the X link picture), so the faces went flat
  // there. Each face's lines are ruled across its own box, joined into one path a range, and cut to
  // the faces' shape by a clip path.
  const LEAN = Math.tan((32 * Math.PI) / 180); // the lines stand 58 degrees from level: this far right for each unit down
  const PITCH = 5.6; // from one line to the next, along the card (4.7 units apart, measured across them)
  const rm = rng(23);
  const faces = (p: number[][], fall: number) => {
    let d = "";
    let spines = "";
    let ruled = "";
    p.forEach(([x, y, s], i) => {
      if (!s) return;
      // the skyline to the right of the summit, down to the next saddle
      const flank: Pt[] = [[x, y]];
      for (let k = i + 1; k < p.length && p[k][1] >= flank[flank.length - 1][1]; k++) flank.push([p[k][0], p[k][1]]);
      const end = flank[flank.length - 1];
      const run = end[0] - x;
      const spine: Pt[] = [[x, y], [x + run * 0.1 + 3, y + fall * 0.3], [x + run * 0.04, y + fall * 0.56], [x + run * 0.22, y + fall * (0.9 + rm() * 0.2)]];
      d += `${line(flank)}L${n1(end[0] + run * 0.3)} ${n1(end[1] + fall * 0.5)}${line([...spine].reverse(), "L")}Z`;
      // the spine, and two gullies down the lit face to its left
      spines += `${line(spine)}M${n1(x - 5)} ${n1(y + fall * 0.2)}l${n1(-fall * 0.2)} ${n1(fall * 0.34)}M${n1(x - 13)} ${n1(y + fall * 0.34)}l${n1(-fall * 0.16)} ${n1(fall * 0.3)}`;
      // the face's box, and the lines across it: every line of a range is on one lattice (line k
      // crosses the card's top at k × PITCH), so two faces' lines can never fall out of step
      const [bx0, bx1] = [x, end[0] + run * 0.3];
      const [by0, by1] = [y, Math.max(end[1] + fall * 0.5, spine[3][1]) + 1];
      const across = (by1 - by0) * LEAN;
      for (let k = Math.ceil((bx0 - across - by0 * LEAN) / PITCH); k * PITCH + by0 * LEAN <= bx1; k++) ruled += `M${n1(k * PITCH + by0 * LEAN)} ${n1(by0)}l${n1(across)} ${n1(by1 - by0)}`;
    });
    return { d, spines, ruled };
  };
  const farF = faces(FAR, 46);
  const nearF = faces(NEAR, 34);
  const sky = (p: number[][]) => line(p.map(([x, y]) => [x, y] as Pt));
  const farLine = mix(farM, ink, 0.42);
  const nearLine = mix(nearM, ink, 0.5);
  // the haze at the nearer range's foot: ruled, wider apart as it comes down to the hill
  let haze = "";
  for (let y = 412, gap = 4.6; y < 498; gap += 0.5, y += gap) haze += `M${X0} ${n1(y)}H${X1}`;
  const mountains = `<path d="${sky(FAR)}V520H-10Z" fill="${farM}"/><path d="${farF.ruled}" fill="none" stroke="${farLine}" stroke-width="0.9" opacity="0.34" clip-path="url(#whmf)"/>
    <path d="${farF.spines}" fill="none" stroke="${farLine}" stroke-width="0.9" stroke-linejoin="round" opacity="0.5"/><path d="${sky(FAR)}" fill="none" stroke="${farLine}" stroke-width="1.2" stroke-linejoin="round" opacity="0.6"/>
    <path d="${sky(NEAR)}V520H-10Z" fill="${nearM}"/><path d="${nearF.ruled}" fill="none" stroke="${nearLine}" stroke-width="1" opacity="0.36" clip-path="url(#whmn)"/>
    <path d="${nearF.spines}" fill="none" stroke="${nearLine}" stroke-width="1" stroke-linejoin="round" opacity="0.5"/><path d="${sky(NEAR)}" fill="none" stroke="${nearLine}" stroke-width="1.5" stroke-linejoin="round" opacity="0.66"/>
    <path d="${haze}" fill="none" stroke="${nearLine}" stroke-width="0.9" opacity="0.2"/>`;

  // ---- the pines ----------------------------------------------------------------------------------
  const nearInk: PineInk = { needle, deep: needleDeep, snow, shade: snowInk, ink, sw: 2.2, fine: 2 };
  const farInk: PineInk = { needle: mix(needle, skyLow, 0.36), deep: mix(needleDeep, skyLow, 0.34), snow: mix(snow, skyLow, 0.14), shade: mix(snowInk, skyLow, 0.3), ink: mix(ink, skyLow, 0.24), sw: 1.5, fine: 1 };
  // (The far pine at the left stands behind the cabin; what shows of it over the hill ends at x 178.
  // Its tip stops 14 units under the near range's summit at (160, 362): a tip on the peak merges the
  // two planes, and the tree reads as the mountain.)
  const pinesBack = `${pine(156, 498, 122, 26, 5, 5, farInk)}${pine(1048, 498, 152, 30, 5, 9, farInk)}`;
  const pinesFront = `${pine(48, 512, 284, 80, 7, 3, nearInk)}${pine(1122, 512, 298, 84, 7, 7, nearInk)}`;

  // ---- the cabin ----------------------------------------------------------------------------------
  // A FAR cabin seen STRAIGHT ON, its gable end toward us, as the owner drew it. (Version 1 turned it
  // three quarters: its long side ran back to a far point and its roof was seen from above. The
  // owner, 2026-11-29: "it looks a little odd in terms of its perspective ... not quite right in
  // terms of the perspective of the scene". A far thing whose foot is about level with the eye is
  // seen flat on: its level lines stay level, and nobody looks down on its roof.) So every log line
  // is level and no line runs to a point. What says FAR is its size beside the big pine, and its
  // place in the picture's order: it is drawn after the far pines and before the near ones, so the
  // big pine stands before it. (Version 1 drew it over the big pine's boughs, which made it a small
  // thing close by.) Its foot is hidden: snow lies banked against the wall, and the hill's shoulder
  // covers the rest.
  const CX = 137; // the gable's middle (with its snow the cabin ends at x 172)
  const HW = 26; // half the wall's width
  const [eave, peak, foot] = [448, 420, 500];
  const [wl, wr] = [CX - HW, CX + HW];
  const rake = (eave - peak) / HW; // the roof's slope: this far down for each unit out from the middle
  const stone = mix(log, skyLow, 0.3);
  const bankD = (a: number, b: number) => `M${a - 22} ${foot}Q${a - 6} 477 ${n1((a + b) / 2 - 2)} 475.5Q${b + 4} 473 ${b + 16} ${foot - 9}`;
  const [wx, wy, ws] = [CX - 7, 454, 14];
  const cabinGable = () => {
    let logs = "";
    let ends = "";
    for (let y = eave + 3; y < foot; y += 5.6) {
      logs += `M${wl} ${n1(y)}H${wr}`;
      ends += dot(wl - 1, y - 2.8, 1.6) + dot(wr + 1, y - 2.8, 1.6);
    }
    for (let y = eave - 2.6; y > peak + 8; y -= 5.6) logs += `M${n1(CX - (y - peak) / rake)} ${n1(y)}H${n1(CX + (y - peak) / rake)}`;
    // the snow on the roof, seen from its end: a thick band up one slope and down the other, rounded
    // over the peak, hanging a little past each eave; the right slope, away from the light, in shade
    const roofD = `M${wl - 8} ${eave + 6}Q${wl - 11} ${eave - 1} ${wl - 5} ${eave - 5}L${CX - 5} ${peak - 5}Q${CX} ${peak - 12} ${CX + 5} ${peak - 5}L${wr + 5} ${eave - 5}Q${wr + 11} ${eave - 1} ${wr + 8} ${eave + 6}Q${wr + 4} ${eave + 8} ${wr - 1} ${eave + 2}L${CX} ${peak + 2}L${wl + 1} ${eave + 2}Q${wl - 4} ${eave + 8} ${wl - 8} ${eave + 6}Z`;
    const roofShade = `M${CX} ${peak - 8.5}Q${CX + 2.5} ${peak - 8.5} ${CX + 5} ${peak - 5}L${wr + 5} ${eave - 5}Q${wr + 11} ${eave - 1} ${wr + 8} ${eave + 6}Q${wr + 4} ${eave + 8} ${wr - 1} ${eave + 2}L${CX} ${peak + 2}Z`;
    // the chimney stands behind the left slope; a thread of smoke: two fine lines, each with its own curve
    const [kx0, kx1, ktop] = [CX - 17, CX - 8, peak - 12];
    const sx = (kx0 + kx1) / 2;
    const smoke = `M${sx} ${ktop - 7}C${sx - 6} ${ktop - 21} ${sx + 8} ${ktop - 31} ${sx + 1} ${ktop - 45}C${sx - 5} ${ktop - 57} ${sx + 6} ${ktop - 65} ${sx} ${ktop - 79}`;
    const smoke2 = `M${sx + 2.5} ${ktop - 8}C${sx - 1} ${ktop - 19} ${sx + 11} ${ktop - 27} ${sx + 6} ${ktop - 39}C${sx + 2} ${ktop - 49} ${sx + 12} ${ktop - 55} ${sx + 9} ${ktop - 65}`;
    return `<path d="M${kx0} ${peak + 12}V${ktop}H${kx1}V${peak + 4}Z" fill="${stone}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/><path d="M${kx0} ${ktop + 6}H${kx1}M${kx0} ${ktop + 12}H${kx1}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.5"/>
    <path d="M${kx0 - 1.5} ${ktop + 1}Q${sx} ${ktop - 7} ${kx1 + 1.5} ${ktop + 1}Z" fill="${snow}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="${smoke}" fill="none" stroke="${snowInk}" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/><path d="${smoke2}" fill="none" stroke="${pale}" stroke-width="0.9" stroke-linecap="round" opacity="0.6"/>
    <path d="M${wl} ${eave}L${CX} ${peak}L${wr} ${eave}V${foot}H${wl}Z" fill="${log}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><path d="${logs}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.5"/>
    <path d="M${wl} ${eave + 2}L${CX} ${peak + 2}L${wr} ${eave + 2}V${eave + 8}L${CX} ${peak + 9}L${wl} ${eave + 8}Z" fill="${ink}" opacity="0.28"/><rect x="${CX - 2.5}" y="${peak + 14}" width="5" height="6" fill="${ink}" opacity="0.75"/>
    <path d="${ends}" fill="${mix(log, snow, 0.3)}" stroke="${ink}" stroke-width="0.8"/>
    <path d="${bankD(wl, wr)}V${foot}Z" fill="${snow}"/><path d="${bankD(wl, wr)}" fill="none" stroke="${snowInk}" stroke-width="1.2" opacity="0.8"/>
    <circle cx="${CX}" cy="${wy + ws / 2}" r="30" fill="url(#whlamp)"/>
    <path d="${roofD}" fill="${snow}"/><path d="${roofShade}" fill="${snowShade}" opacity="0.8"/><path d="M${CX + 6} ${n1(peak - 1.5 + 3.5 * rake)}L${wr} ${n1(eave - 1.5 - 2 * rake)}" fill="none" stroke="${snowInk}" stroke-width="0.9" opacity="0.6"/>
    <path d="${roofD}" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
    <rect x="${wx}" y="${wy}" width="${ws}" height="${ws}" fill="${lamp}" stroke="${ink}" stroke-width="1.7"/><path d="M${CX} ${wy}v${ws}M${wx} ${wy + ws / 2}h${ws}" fill="none" stroke="${ink}" stroke-width="1.1"/>
    <path d="M${wx - 2} ${wy + ws + 1.4}h${ws + 4}" fill="none" stroke="${snow}" stroke-width="2.4" stroke-linecap="round"/>`;
  };
  const cabin = cabinGable();

  // ---- the hill ---------------------------------------------------------------------------------
  // Lines that follow the dome, closer together toward its top (the snow runs away from us there),
  // each broken here and there. The first 14 units under the top carry no line: the letters' own
  // ruled shadows are there.
  const contours = (
    [
      [16, 0.9, 0.3, "310 22 520 16 260 20"],
      [29, 0.9, 0.28, "180 18 420 24 330 14"],
      [46, 1, 0.26, "400 26 240 18 300 22"],
      [67, 1, 0.23, "260 30 380 22"],
      [93, 1.1, 0.2, "340 34 210 26"],
      [125, 1.1, 0.17, "220 40 300 30"],
      [163, 1.2, 0.14, "280 46 190 36"],
    ] as const
  )
    .map(([d, w, op, dash]) => `<circle cx="${cx}" cy="${cy}" r="${KNOLL - d}" fill="none" stroke="${snowInk}" stroke-width="${w}" opacity="${op}" stroke-dasharray="${dash}"/>`)
    .join("");
  // THE FOREGROUND IS SNOW, AND ONLY SNOW (version 2). Version 1 stood three young firs on it. The
  // owner, 2026-11-29: "The little pine trees in the foreground make no sense. They're way too
  // small". The foreground is the part of the hill nearest the eye, so a thing that stands there is
  // seen large: a fir 40 units tall beside letters 160 tall is a toy. The rule: NOTHING SMALL AND
  // UPRIGHT IN THE FOREGROUND. What gives it texture now is the snow's own forms, each lit from the
  // upper left as everything in the picture is:
  // - a wind-shaped DRIFT: a crisp crest, a white lip on its lit side, and its lee under the crest
  //   (a pale tone in two nested crescents, ruled with the crest's own curve);
  // - a long shallow HOLLOW: the shadow of its far rim lying inside it, ruled, and its near wall lit;
  // - a soft HUMMOCK in the near left corner, its right flank and its shadow ruled;
  // - glints, which are white and so show only where the snow is in shade.
  // The forms lie along the dome's own lines (the contours above), larger as the ground comes near.
  /** A part of the curve from a to b that bends toward c, from t0 to t1 along it: a piece of a path. */
  const part = (a: Pt, c: Pt, b: Pt, t0: number, t1: number) => `M${P(qAt(a, c, b, t0))}Q${P(lerp(lerp(a, c, t0), lerp(c, b, t0), t1))} ${P(qAt(a, c, b, t1))}`;
  const ruled = (d: string, op = 0.4) => `<path d="${d}" fill="none" stroke="${snowInk}" stroke-width="1" stroke-linecap="round" opacity="${op}"/>`;
  const drift = (a: Pt, c: Pt, b: Pt, deep: number, rows: number) => {
    /** The crest's own curve with its middle pushed down a share f of `deep` (and a little to the right, away from the light). */
    const under = (f: number): Pt => [c[0] + deep * 0.7 * f, c[1] + deep * 2 * f];
    const lee = (f: number) => `M${P(a)}Q${P(c)} ${P(b)}Q${P(under(f))} ${P(a)}Z`;
    let d = "";
    for (let k = 1; k <= rows; k++) d += part(a, under((k - 0.3) / (rows + 0.5)), b, 0.05 + 0.04 * k, 0.95 - 0.07 * k);
    return `<path d="${lee(1)}" fill="${snowShade}" opacity="0.4"/><path d="${lee(0.55)}" fill="${snowShade}" opacity="0.4"/>${ruled(d)}
      <path d="M${P(a)}Q${P([c[0] - 1, c[1] - 7])} ${P(b)}Q${P(c)} ${P(a)}Z" fill="#ffffff" opacity="0.95"/>
      <path d="M${P(a)}Q${P(c)} ${P(b)}" fill="none" stroke="${snowInk}" stroke-width="1.5" stroke-linecap="round" opacity="0.75"/>`;
  };
  const hollow = (a: Pt, b: Pt, up: number, down: number, rows: number) => {
    const m = lerp(a, b, 0.5);
    const far: Pt = [m[0], m[1] - up * 2]; // the far rim bends up to here,
    const near: Pt = [m[0], m[1] + down * 2]; // and the near rim down to here
    /** A curve from end to end a share f of the way from the far rim to the near one, pulled toward the light: the rim's shadow is deepest at its left. */
    const within = (f: number): Pt => [m[0] - (b[0] - a[0]) * 0.2 * f, far[1] + (near[1] - far[1]) * f];
    const shade = (f: number) => `M${P(a)}Q${P(far)} ${P(b)}Q${P(within(f))} ${P(a)}Z`;
    let d = "";
    for (let k = 1; k <= rows; k++) d += part(a, within((k * 0.6) / (rows + 0.4)), b, 0.04 + 0.03 * k, 0.94 - 0.11 * k);
    return `<path d="${shade(0.62)}" fill="${snowShade}" opacity="0.4"/><path d="${shade(0.36)}" fill="${snowShade}" opacity="0.4"/>${ruled(d)}
      <path d="M${P(a)}Q${P(near)} ${P(b)}Q${P([near[0], near[1] - 6])} ${P(a)}Z" fill="#ffffff" opacity="0.9"/>
      <path d="M${P(a)}Q${P(far)} ${P(b)}" fill="none" stroke="${snowInk}" stroke-width="1.4" stroke-linecap="round" opacity="0.7"/>${ruled(part(a, near, b, 0.12, 0.88), 0.45)}`;
  };
  const hummock = (x0: number, x1: number, base: number, h: number) => {
    const w = x1 - x0;
    const [A, B, C, D]: Pt[] = [[x0, base], [x0 + w * 0.2, base - h * 1.3], [x0 + w * 0.66, base - h * 1.36], [x1, base + 3]];
    /** A point on its outline, from its left foot (0) over the top to its right foot (1). */
    const on = (t: number): Pt => {
      const u = 1 - t;
      return [u * u * u * A[0] + 3 * u * u * t * B[0] + 3 * u * t * t * C[0] + t * t * t * D[0], u * u * u * A[1] + 3 * u * u * t * B[1] + 3 * u * t * t * C[1] + t * t * t * D[1]];
    };
    const outline = `M${P(A)}C${P(B)} ${P(C)} ${P(D)}`;
    // the right flank: the outline from the top down, and the same line moved in, four times
    const flank: Pt[] = Array.from({ length: 7 }, (_, i) => on(0.52 + (0.48 * i) / 6));
    let d = "";
    for (let k = 1; k <= 4; k++) d += line(Array.from({ length: 6 }, (_, i) => on(0.56 + 0.03 * k + ((0.41 - 0.07 * k) * i) / 5)).map(([x, y]) => [x - k * w * 0.042, y + k * 1.4] as Pt));
    return `<path d="${outline}Z" fill="#f8fafd"/><path d="${line(flank)}Q${n1(x1 - w * 0.3)} ${n1(base - h * 0.2)} ${P(flank[0])}Z" fill="${snowShade}" opacity="0.5"/>${ruled(d, 0.42)}
      ${ruled(`M${x1 - 6} ${base + 5}h${n1(w * 0.44)}M${x1 + 2} ${base + 9}h${n1(w * 0.32)}M${x1 + 12} ${base + 13}h${n1(w * 0.18)}`, 0.45)}
      <path d="${outline}" fill="none" stroke="${snowInk}" stroke-width="1.5" stroke-linecap="round" opacity="0.75"/>`;
  };
  // the cool shadow in the lower right corner: the lee of a large drift, ruled along the drift's lip
  const LEE: [Pt, Pt, Pt] = [[736, Y1 + 8], [930, 566], [X1 + 10, 546]];
  let leeRules = "";
  for (let k = 1; k < 24; k++) {
    const move = (p: Pt): Pt => [p[0] + k * 1.2, p[1] + k * 4.4];
    leeRules += `M${P(move(LEE[0]))}Q${P(move(LEE[1]))} ${P(move(LEE[2]))}`;
  }
  const lee = `<path d="M${P(LEE[0])}Q${P(LEE[1])} ${P(LEE[2])}V${Y1 + 8}Z" fill="${snowShade}" opacity="0.66"/><path d="${leeRules}" fill="none" stroke="${snowInk}" stroke-width="1" opacity="0.36"/>
    <path d="M${P(LEE[0])}Q${P(LEE[1])} ${P(LEE[2])}Q${P([LEE[1][0] - 2, LEE[1][1] - 9])} ${P(LEE[0])}Z" fill="#ffffff" opacity="0.95"/>
    <path d="M${P(LEE[0])}Q${P(LEE[1])} ${P(LEE[2])}" fill="none" stroke="${snowInk}" stroke-width="1.6" opacity="0.75"/>`;
  const leeLine: Pt[] = Array.from({ length: 21 }, (_, i) => qAt(...LEE, i / 20));
  /** Is this place in the ribbon's place? (The widest ribbon, a phone's: nothing that matters goes there.) */
  const ribbon = (x: number, y: number) => x > 285 && x < 915 && y > 566;
  // The forms, far to near, each at its own height and of its own size (four of one size in a row
  // read as a pattern): a small far hollow under the word's left half; two drifts on the hill's two
  // shoulders; a long drift across the right half (all of these well under the word's feet and over
  // the ribbon); a hollow at the left; the hummock.
  const HOLLOWS: [Pt, Pt, number, number, number][] = [[[326, 515], [508, 508], 4, 5, 2], [[86, 578], [262, 570], 5, 7, 3]];
  const DRIFTS: [Pt, Pt, Pt, number, number][] = [[[934, 522], [1012, 505], [1126, 524], 8, 3], [[54, 548], [150, 522], [296, 540], 9, 3], [[588, 536], [716, 521], [884, 549], 9, 3]];
  const HUMMOCK = [52, 206, 622, 25] as const;
  const forms = `${HOLLOWS.map((h) => hollow(...h)).join("")}${DRIFTS.map((d) => drift(...d)).join("")}`;
  /** The box each form lies in ([x0, x1, y0, y1]): the falling snow's rings keep off them (a ring on a drift's crest reads as a bead on the line). */
  const formBoxes = [
    ...HOLLOWS.map(([a, b, up, down]) => [a[0], b[0], Math.min(a[1], b[1]) - up, Math.max(a[1], b[1]) + down]),
    ...DRIFTS.map(([a, c, b, deep]) => [a[0], b[0], (Math.min(a[1], b[1]) + c[1]) / 2, Math.max(a[1], b[1]) + deep]),
    [HUMMOCK[0], HUMMOCK[1] + HUMMOCK[3] * 3, HUMMOCK[2] - HUMMOCK[3] * 1.4, HUMMOCK[2] + 16],
  ];
  // An animal's track down the hill's right shoulder (a fox's: one print before another), from
  // over the crest (the pine stands behind the hill, so the track cannot come from under it) across
  // the drift's lip and off the card: small and close together far off, larger and wider apart as it
  // comes near. Each print lies level on the snow, wider than it is tall, whichever way the track runs.
  const trail = curveOf(smooth([[1155, 494], [1140, 508], [1108, 528], [1064, 548], [1022, 576], [1004, 608], [1010, 642]], 8));
  let prints = "";
  for (let s = 5, i = 0; s < trail.len; i++) {
    const near = s / trail.len;
    const q = at(trail, s);
    const [rx, ry] = [n1(1.5 + 2 * near), n1(1 + 1.2 * near)];
    const side = (i % 2 ? 1 : -1) * (0.8 + 1.4 * near);
    const [ox, oy] = [q.x - q.ty * side, q.y + q.tx * side];
    prints += `M${n1(ox - rx)} ${n1(oy)}a${rx} ${ry} 0 1 0 ${n1(2 * rx)} 0a${rx} ${ry} 0 1 0 ${n1(-2 * rx)} 0Z`;
    s += 7 + 11 * near;
  }
  // a thin stipple on the snow, none of it under the feet; and the glints, white, where the snow is in shade
  const rd = rng(61);
  let grit = "";
  for (let k = 0; k < 56; k++) {
    const x = X0 + 8 + rd() * (WIN.w - 16);
    const y = hillY(x) + 20 + Math.pow(rd(), 0.8) * (Y1 - hillY(x) - 24);
    const s = n1(0.6 + rd() * 0.5 + (y - 470) / 400);
    if (x > 290 && x < 910 && y > 566) continue;
    grit += dot(x, y, s);
  }
  const rg = rng(71);
  let glints = "";
  for (let k = 0, made = 0; k < 400 && made < 30; k++) {
    const x = X0 + 8 + rg() * (WIN.w - 16);
    const y = 520 + rg() * (Y1 - 526);
    const s = n1(1.1 + rg() * 0.9);
    const shaded = (x > 760 && y > yOn(leeLine, x) + 7) || (y > 590 && (x < 285 || x > 915));
    if (!shaded || ribbon(x, y)) continue;
    glints += dot(x, y, s);
    made++;
  }
  // The hill's own line: the circle (KNOLL, its top at the card's centre on the feet line), drawn
  // through a point every 20 units. Not a `<circle>`: a circle this large is turned into curves a
  // little differently by the browser and by the server's renderer, and the line the shoes rest on
  // came out a fraction of a pixel apart in the two. Through the same points they agree. (Between
  // two points the straight piece leaves the true circle by 0.015 of a unit.)
  const crest: Pt[] = [];
  for (let x = X0 - 12; x <= X1 + 12; x += 20) crest.push([x, hillY(x)]);
  const hillD = line(crest);
  const hill = `<path d="${hillD}V${Y1 + 12}H${X0 - 12}Z" fill="${snow}"/>
    <rect x="${X0}" y="${FEET_Y}" width="${WIN.w}" height="${Y1 - FEET_Y}" fill="url(#whdeep)" clip-path="url(#whkn)"/>
    ${contours}${lee}${forms}<path d="${grit}" fill="${snowInk}" opacity="0.3"/>
    <path d="${prints}" fill="${snowInk}" opacity="0.5"/><path d="${glints}" fill="#ffffff" opacity="0.95"/>
    <path d="${hillD}" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>
    ${hummock(...HUMMOCK)}`;

  // ---- the falling snow ---------------------------------------------------------------------------
  // SNOW THAT IS SEEN (version 2). Version 1 had 24 small flakes at the sides, and at a phone's size
  // there was none. The owner, 2026-11-29: "there's a lot of stars in the background, which I like,
  // but there's almost no visible falling snow and snowflakes". So the snow falls over the WHOLE
  // picture, in front of everything in it, and it is not to be taken for the stars: a star is a
  // four-point sparkle or a pin-dot high in the sky; the snow is round, in three sizes, all of them
  // larger than a star's dot, and it reaches all the way down.
  // - One flake to a cell of a grid over the window, moved about in its cell by lot: so the fall is
  //   even, with no clusters and no bare patch. Its size is by lot, of three (2, 3, and 4.5 units in
  //   radius). Most that are seen are the middle size: high in the sky half of the smallest are made
  //   the middle size, because a small round dot there is taken for a star. The large ones are few
  //   and the nearest: softer, each with a faint ring of its own light.
  // - Behind the word (the quiet zone) about two in three are left out (about a dozen stay) and
  //   none is large.
  // - On the hill a white flake would be lost on white snow: there it is a thin pale-blue ring, as
  //   the owner's draft has it. None in the ribbon's place, none in the letters' shadows.
  // - No flake sits on a band's bright edge (there it reads as a bead on the edge), on a large star,
  //   on a six-armed snowflake, or on the cabin (on its wall a flake reads as a round window).
  // - Eight true snowflakes, six-armed, in fine pale line, each placed by hand at the two sides and
  //   high up, on sky dark enough to show a pale line: [x, y, half its width, its turn in degrees].
  const SIX = [[66, 190, 6.5, 8], [152, 258, 8, 22], [176, 92, 7, 0], [300, 152, 6, 14], [930, 112, 6, 4], [1136, 174, 6.5, 26], [1066, 262, 7.5, 10], [764, 142, 6, 18]];
  const RAD = Math.PI / 180;
  let six = "";
  for (const [x, y, R, turn] of SIX) {
    for (let i = 0; i < 3; i++) {
      const a = (turn + i * 60) * RAD;
      six += `M${n1(x - R * Math.cos(a))} ${n1(y - R * Math.sin(a))}L${n1(x + R * Math.cos(a))} ${n1(y + R * Math.sin(a))}`;
    }
    for (let i = 0; i < 6; i++) {
      const a = (turn + i * 60) * RAD;
      const [bx, by] = [x + 0.56 * R * Math.cos(a), y + 0.56 * R * Math.sin(a)];
      const tip = (da: number) => `${n1(bx + 0.34 * R * Math.cos(a + da * RAD))} ${n1(by + 0.34 * R * Math.sin(a + da * RAD))}`;
      six += `M${tip(52)}L${n1(bx)} ${n1(by)}L${tip(-52)}`;
    }
  }
  const SIZES = [2, 3, 4.5];
  const [COLS, ROWS] = [17, 7];
  const rf = rng(83);
  const fall = ["", "", ""]; // the flakes of each size, as paths
  let halos = "";
  let rings = "";
  for (let row = 0; row < ROWS; row++)
    for (let col = 0; col < COLS; col++) {
      const [jx, jy, lot, keep] = [rf(), rf(), rf(), rf()];
      const x = X0 + ((col + 0.5 + (row % 2 ? 0.22 : -0.22) + (jx - 0.5) * 0.7) * WIN.w) / COLS;
      let y = Y0 + ((row + 0.5 + (jy - 0.5) * 0.76) * WIN.h) / ROWS;
      let size = lot > 0.78 ? 2 : lot > 0.4 ? 1 : 0;
      if (x < X0 + 8 || x > X1 - 8 || y < Y0 + 8 || y > Y1 - 8) continue;
      // high in the sky, where the stars are thickest: fewer flakes in the top row, and fewer of the smallest
      if (row === 0 && keep > 0.62) continue;
      if (y < 250 && size === 0 && keep < 0.5) size = 1;
      if (x > 180 && x < 1020 && y > 275 && y < 462) {
        if (keep > 0.36) continue;
        size = Math.min(size, 1);
      }
      const r = SIZES[size];
      // off a band's bright edge: moved to just under it
      for (const f of [violetFlow, greenFlow]) if (Math.abs(y - f.top(x)) < r + 8) y = f.top(x) + r + 9;
      if (BIG.some(([bx, by, k]) => Math.hypot(x - bx, y - by) < k + r + 9)) continue;
      if (SIX.some(([sx, sy, R]) => Math.hypot(x - sx, y - sy) < R + r + 7)) continue;
      if (x > wl - 14 && x < wr + 14 && y > peak - 16) continue; // none on the cabin: a flake on its wall reads as a round window
      const top = hillY(x);
      if (Math.abs(y - top) < r + 6) continue;
      if (y > top) {
        if (ribbon(x, y) || (y < top + 22 && x > 190 && x < 1010) || keep > (x > 200 && x < 1000 ? 0.62 : 0.9)) continue;
        // off the snow's forms, and off the lip of the large drift in the lower right corner
        if (formBoxes.some(([x0, x1, y0, y1]) => x > x0 - r - 3 && x < x1 + r + 3 && y > y0 - r - 3 && y < y1 + r + 3)) continue;
        if (x > 730 && Math.abs(y - yOn(leeLine, x)) < r + 7) continue;
        rings += dot(x, y, r);
        continue;
      }
      fall[size] += dot(x, y, r);
      if (size === 2) halos += dot(x, y, 6.4);
    }
  // A few NEAR flakes, placed by hand at the two sides and high up: a flake close to the eye is large
  // and soft, as a near leaf is large on the Zen Garden (the owner, 2026-11-29, of that face: "The
  // sizes can be different to give a sense of some being closer to the foreground and some being
  // farther away"). They are what makes the fall read as snow at a phone's size. None behind the word.
  const NEAR_FLAKES = [[98, 306, 7.5], [1112, 338, 8], [248, 216, 6.5], [522, 102, 6.5], [848, 216, 7], [1018, 70, 6]];
  let near = "";
  let nearHalo = "";
  for (const [x, y0, r] of NEAR_FLAKES) {
    let y = y0;
    for (const f of [violetFlow, greenFlow]) if (Math.abs(y - f.top(x)) < r + 8) y = f.top(x) + r + 9;
    near += dot(x, y, r);
    nearHalo += dot(x, y, r + 4.5);
  }
  const flakeInk = "#f5f8fc";
  const snowfall = `<path d="${nearHalo}" fill="${flakeInk}" opacity="0.2"/><path d="${near}" fill="${flakeInk}" opacity="0.88"/><path d="${halos}" fill="${flakeInk}" opacity="0.22"/><path d="${fall[2]}" fill="${flakeInk}" opacity="0.9"/><path d="${fall[1]}" fill="${flakeInk}" opacity="0.92"/><path d="${fall[0]}" fill="${flakeInk}" opacity="0.82"/>
    <path d="${rings}" fill="#ffffff" stroke="${mix(snowInk, snow, 0.25)}" stroke-width="0.9" opacity="0.9"/>
    <path d="${six}" fill="none" stroke="${pale}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>`;

  return `<defs>${clip("whw")}<clipPath id="whmf"><path d="${farF.d}"/></clipPath><clipPath id="whmn"><path d="${nearF.d}"/></clipPath>
    <linearGradient id="whsky" gradientUnits="userSpaceOnUse" x1="0" y1="${Y0}" x2="0" y2="440"><stop offset="0" stop-color="${skyTop}"/><stop offset="0.5" stop-color="${skyMid}"/><stop offset="1" stop-color="${skyLow}"/></linearGradient>
    ${lightPool("whglow", cx, 426, 640, 192, glow, 0.74)}
    <radialGradient id="whlamp"><stop offset="0" stop-color="#ffd98a" stop-opacity="0.6"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
    <linearGradient id="whdeep" gradientUnits="userSpaceOnUse" x1="0" y1="${FEET_Y}" x2="0" y2="${Y1}"><stop offset="0" stop-color="${snowShade}" stop-opacity="0"/><stop offset="1" stop-color="${snowShade}" stop-opacity="0.5"/></linearGradient>
    <clipPath id="whkn"><circle cx="${cx}" cy="${cy}" r="${KNOLL}"/></clipPath></defs>
  <g clip-path="url(#whw)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#whsky)"/>
    ${rules}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#whglow)"/>
    ${stars}
    ${lights}${starsBig}
    ${mountains}
    ${pinesBack}${cabin}${pinesFront}
    ${hill}
    ${snowfall}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.05"/>
  </g>`;
}
