/**
 * Telephone wire. A country line at sunset: two tall poles, one at each side of the card, and
 * between them one heavy cable that sags under the word. The five letters perch on it. Over their
 * heads two thin wires with five birds; behind everything a sunset sky in flat bands, a big pale sun
 * going down right of the middle, and a low strip of ploughed land with a barn and a silo.
 *
 * The idea is the owner's own draft. How it is built on the game's card:
 *
 * - THE CABLE IS THE GROUND, AND IT IS ONE CIRCLE. The shoes rest on `FEET_Y + hollow(WIRE)`
 *   (../faceParts; ../scenes GROUND.telephonewire stands the word on the same circle, and
 *   PERCH_SCENES leaves out the letters' ground shadows: there is only air under a wire). A wire is
 *   a line, so it has no far and near edge. In place of that it is a real, drawn cable: 8 units
 *   thick, its TOP edge exactly the shoes' circle (the cable is the band between that circle and
 *   the same circle 8 units larger), with its lay as slanted strokes, a warm lit line along its
 *   upper side, and a shaded underside.
 * - THE CABLE MEETS THE POLES. The same circle carries it up to each pole, where it is made off at
 *   a glass insulator on the lower crossarm: a turn round the insulator's neck and a served tie
 *   (the wrapped sleeve) on the cable beside it. From a second insulator on the far side of each
 *   pole the line runs on, falling toward the card's side edge: the next span's sag.
 * - THE POLES ARE CUT BY THE FRAME: they run off the card's top and bottom, and their crossarms run
 *   off its sides. Each is a round timber, a little wider toward its foot, its grain ruled, with two
 *   crossarms (the upper for the thin wires, the lower for the word's cable), flat steel braces in a
 *   V under each arm, a through bolt, and two iron steps on the bare shaft above.
 * - THE EYE IS AT THE HORIZON (y 568), far below the wires, so all the hardware is seen from
 *   below: an arm shows its front and its UNDERSIDE, never its top, and its inner end, which is the
 *   face turned toward the middle of the card. Those faces, and the field's furrows, run to ONE
 *   vanishing point, (600, 568). An insulator's rings arch upward for the same reason.
 * - THE LIGHT IS THE SUN, LOW AND BEHIND, at about x 905. Poles, arms, birds, and cable are dark
 *   shapes, drawn (grain, feathers, lay), with a thin warm line along the side toward the sun: the
 *   right side of the left pole, the left side of the right pole, and each bird's side that faces
 *   it. The arms' inner end faces catch it too.
 * - BEHIND THE WORD IT IS SKY ONLY: the rose and peach bands, ruled finely. The two thin wires pass
 *   over the heads (the outer letters stand 30 units higher than the middle one and lean in, so
 *   their eyes reach about y 255: the lower wire is at y 200 there and at y 224 over the middle
 *   letter, whose eyes reach y 283).
 *   No cloud lies behind a tile.
 * - THE SKY is seven flat bands with a clean level edge between each two, dusky violet at the top
 *   down through mauve and rose to peach and pale gold; each is ruled at its own weight; the top
 *   band is the tallest and the bands narrow toward the horizon. Each band is painted from its top
 *   down to the horizon, so the next covers it and no paper shows in a joint. The sun's glow lies
 *   over the low bands, soft and with no edge (GLOW: one number).
 * - THE CLOUDS are his eight streaks, placed again by hand: a pair high at each side, one at the
 *   right behind the pole, a pair low under the cable at the left (his pair behind the tiles, moved
 *   down), and one thin one across the sun. High ones are large and near; low ones are thin and
 *   far. Each is lit from below: a rose back, a pale foot.
 * - THE BIRDS are his five, on the thin wires: two at the left, beak to beak, and three at the
 *   right (one looks behind it, one preens with its head bowed). All are one size, a little over
 *   or under: they sit on one pair of wires, at one distance.
 * - THE LAND IS LOW (the horizon at y 568): a far hedge, the barn and the silo small and pale and
 *   seen straight on, and the ploughed field, whose furrows run to the vanishing point (the note
 *   at the field says how they drop out with distance, and why).
 *
 * ADDED to his draft, and easy to strike (each is one line, or one list entry):
 * - the wisps at each cloud's ends and under it (`wisps`, in `streak`);
 * - the two iron steps on each pole (`steps`): a reading of the two small ticks on his poles;
 * - the hardware the notes asked for, which his draft did not have: the braces and bolts (in
 *   `arm`), the served ties (`sleeve`, and `tie` in `onward`).
 * Nothing else is new: no far poles, no can, no plate.
 *
 * NO <pattern> ANYWHERE, every gradient in the card's own units, every opacity on its own element.
 */
import { n1, rng } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { WIRE, X0, X1, Y0, Y1, clip, mix } from "../faceParts";
import { pathD, type Pt } from "../kit";

const W = 1200;
const CX = W / 2;
/** Two decimals, for an opacity or a scale (n1 alone would flatten 0.36 to 0.4). */
const o2 = (v: number) => Number(v.toFixed(2));
const p = (q: Pt) => `${n1(q[0])} ${n1(q[1])}`;
const poly = (q: readonly Pt[]) => `${pathD(q)}Z`;
/** A round shape as a piece of a path. */
const oval = (x: number, y: number, rx: number, ry: number) => `M${n1(x - rx)} ${n1(y)}a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(rx * 2)} 0a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(-rx * 2)} 0Z`;
/** A smooth line through points (each piece a cubic). */
function smooth(q: readonly Pt[], move = "M"): string {
  let d = `${move}${p(q[0])}`;
  for (let i = 0; i < q.length - 1; i++) {
    const [a, b, c, e] = [q[Math.max(0, i - 1)], q[i], q[i + 1], q[Math.min(q.length - 1, i + 2)]];
    d += `C${n1(b[0] + (c[0] - a[0]) / 6)} ${n1(b[1] + (c[1] - a[1]) / 6)} ${n1(c[0] - (e[0] - b[0]) / 6)} ${n1(c[1] - (e[1] - b[1]) / 6)} ${p(c)}`;
  }
  return d;
}

// ---------------------------------------------------------------------------------------------
// The measures everything hangs on.
// ---------------------------------------------------------------------------------------------
/** The horizon, and the eye's height. The vanishing point is on it, at the card's middle. */
const HZ = 568;
/** How far a thing's far side is drawn toward the vanishing point (an arm's depth). */
const DEEP = 0.018;
/** The circle the shoes stand on: its middle is far above the card. */
const CYC = FEET_Y - WIRE;
/** A point at the radius r, where `x` is its place across the card ON THE SHOES' CIRCLE: the same
 *  angle at a larger radius, so a band between two radii has one thickness all along. */
const ring = (r: number, x: number): Pt => {
  const s = (x - CX) / WIRE;
  return [CX + r * s, CYC + r * Math.sqrt(1 - s * s)];
};
/** The shape between two radii, from x0 to x1, as real arcs. */
const arcBand = (r0: number, r1: number, x0: number, x1: number) => `M${p(ring(r0, x0))}A${r0} ${r0} 0 0 0 ${p(ring(r0, x1))}L${p(ring(r1, x1))}A${r1} ${r1} 0 0 1 ${p(ring(r1, x0))}Z`;
/** How strong the sun's glow is at the sun (it fades to nothing 320 units out). One number: lower it for flatter bands. */
const GLOW = 0.42;
/** The cable's thickness, its ink included. */
const THICK = 8;
/** A pole's middle (and its mirror), and how far from it an arm's two near pins stand. */
const POLE = 105;
const PIN = 38;
const PIN2 = 60;
/** Where the cable is made off: the lower arm's inner pin. */
const TIE = POLE + PIN;
/** An insulator's wire groove is this far above the arm's top (at the insulator's own size 1). */
const GROOVE = 12.4;
/** The lower arm's insulators are a size larger. */
const BIG = 1.12;
/** The arms' tops. The lower follows from the cable: its insulator's groove is on the cable's middle line. */
const ARM_U = 184;
const ARM_L = n1(ring(WIRE + THICK / 2, TIE)[1] + GROOVE * BIG);
const ARM_H = 16;
/** The thin wires leave the upper arm's insulators here, and sag this much. */
const WIRE_Y = ARM_U - GROOVE;
const SAG1 = 30;
const SAG2 = 52;
/** A thin wire's height at x: it hangs between `x0` and its mirror. */
const hang = (x0: number, sag: number) => (x: number) => {
  const t = (x - x0) / (W - 2 * x0);
  return WIRE_Y + 4 * sag * t * (1 - t);
};
const wire1 = hang(POLE + PIN2, SAG1);
const wire2 = hang(POLE + PIN, SAG2);

export function telephonewire(): string {
  const ink = "#32242c";
  const skyInk = "#3d2c4d";
  const warm = "#f8cba0"; // the sun's light along an edge
  // [the band's foot, the gap between its lines, their weight, their strength, its colour]
  const BANDS: [number, number, number, number, string][] = [
    [156, 4.8, 1.3, 0.3, "#76698f"],
    [252, 5.2, 1.2, 0.25, "#8f7196"],
    [334, 5.8, 1.1, 0.19, "#ab7b97"],
    [406, 6.4, 1, 0.14, "#c58a92"],
    [468, 7, 0.9, 0.11, "#d99c8c"],
    [522, 7.6, 0.9, 0.09, "#e7b08a"],
    [HZ, 8.2, 0.8, 0.07, "#f0c592"],
  ];
  const low = BANDS[6][4];
  // wood, steel, glass
  const wood = "#624d45";
  const woodDeep = "#4c3b39";
  const woodLite = "#84695a";
  const armWood = "#6c5549";
  const armUnder = "#42343a";
  const armEnd = "#b48d6a";
  const steel = "#6e6770";
  const glass = "#a6cdc2";
  const glassLite = "#e6f4ea";
  const glassDeep = "#5e8f88";
  const cable = "#4d3d44";
  // the birds
  const plume = "#43353d";
  const plumeDeep = "#32262d";
  const plumeLite = "#93808a";
  // the land
  const field = "#7d7250";
  const fieldFar = mix("#a09069", low, 0.34);
  const hedge = mix("#6f5c66", low, 0.32);
  const barnRed = mix("#a9564f", low, 0.3);
  const barnRoof = mix("#6a5360", low, 0.3);
  const silo = "#c6b8ad";

  // -------------------------------------------------------------------------------------------
  // The sky: flat bands, each ruled.
  // -------------------------------------------------------------------------------------------
  let sky = "";
  let rules = "";
  BANDS.forEach(([to, gap, w, op, c], i) => {
    const from = i ? BANDS[i - 1][0] : Y0;
    sky += `<rect x="${X0}" y="${from}" width="${WIN.w}" height="${HZ + 2 - from}" fill="${c}"/>`;
    let d = "";
    for (let y = from + gap * 0.6; y < to - 1.5; y += gap) d += `M${X0} ${n1(y)}H${X1}`;
    rules += `<path d="${d}" fill="none" stroke="${skyInk}" stroke-width="${w}" opacity="${op}"/>`;
  });

  // The sun: large and pale, half under the horizon, ruled closer and heavier toward its foot. A low
  // glow with no edge; no rays.
  const [SX, SY, SR] = [905, HZ + 2, 84];
  const sunRule = ["", ""];
  for (let y = SY - SR + 8, gap = 8; y < HZ - 1; gap = Math.max(3.2, gap * 0.92), y += gap) {
    const half = Math.sqrt(SR * SR - (y - SY) * (y - SY)) - 3.5;
    if (half > 4) sunRule[y < SY - 40 ? 0 : 1] += `M${n1(SX - half)} ${n1(y)}H${n1(SX + half)}`;
  }
  const sun = `<rect x="${X0}" y="${HZ - 230}" width="${WIN.w}" height="232" fill="url(#twsg)"/>
    <circle cx="${SX}" cy="${SY}" r="${SR}" fill="#fae6b4"/>
    <path d="${sunRule[0]}" fill="none" stroke="#cf8a4c" stroke-width="0.9" opacity="0.4"/><path d="${sunRule[1]}" fill="none" stroke="#cf8a4c" stroke-width="1.2" opacity="0.55"/>
    <circle cx="${SX}" cy="${SY}" r="${SR}" fill="none" stroke="#b06a3a" stroke-width="1.8" opacity="0.8"/><circle cx="${SX}" cy="${SY}" r="${SR - 5}" fill="none" stroke="#b06a3a" stroke-width="0.9" opacity="0.35"/>`;

  // The streak clouds: long and flat, lit from below. Each is a lens with a low back, a paler
  // sliver along its foot, and a few rules in its upper part.
  const rc = rng(17);
  const streak = (x0: number, x1: number, y: number, h: number, body: string, lit: string, line: number) => {
    const L = x1 - x0;
    const j = () => (rc() - 0.5) * 0.3;
    const top: Pt[] = [[x0, y], [x0 + L * 0.1, y - h * 0.46], [x0 + L * 0.27, y - h * (0.86 + j())], [x0 + L * 0.48, y - h * (0.74 + j())], [x0 + L * 0.7, y - h * (0.92 + j())], [x0 + L * 0.9, y - h * 0.44], [x1, y]];
    const foot: Pt[] = [[x1, y], [x0 + L * 0.78, y + h * 0.2], [x0 + L * 0.45, y + h * 0.27], [x0 + L * 0.16, y + h * 0.14], [x0, y]];
    const glow: Pt[] = [[x0 + L * 0.05, y - h * 0.08], [x0 + L * 0.3, y - h * 0.24], [x0 + L * 0.7, y - h * 0.24], [x1 - L * 0.05, y - h * 0.08]];
    let d = "";
    for (const f of [0.34, 0.47, 0.6, 0.73]) d += `M${n1(x0 + L * (0.07 + 0.3 * f * f + rc() * 0.05))} ${n1(y - h * f)}H${n1(x1 - L * (0.07 + 0.3 * f * f + rc() * 0.05))}`;
    // wisps: the cloud's foot drawn out past its two ends, and a thread of it adrift underneath
    const w = Math.max(1.1, Math.min(1.6, h * 0.14));
    const wisps = `M${n1(x0 - L * (0.05 + rc() * 0.06))} ${n1(y + h * 0.06)}H${n1(x0 + L * 0.06)}M${n1(x1 - L * 0.06)} ${n1(y + h * 0.06)}H${n1(x1 + L * (0.05 + rc() * 0.06))}M${n1(x0 + L * (0.5 + rc() * 0.12))} ${n1(y + h * 0.72)}h${n1(L * (0.2 + rc() * 0.1))}`;
    return `<path d="${wisps}" fill="none" stroke="${lit}" stroke-width="${n1(w)}" stroke-linecap="round" opacity="0.6"/><path d="${smooth(top)}${smooth(foot, "L")}Z" fill="${body}"/><path d="${smooth(glow)}${smooth([glow[3], foot[1], foot[2], foot[3], glow[0]], "L")}Z" fill="${lit}"/>
      <path d="${d}" fill="none" stroke="${skyInk}" stroke-width="0.9" opacity="${line}"/><path d="${smooth(top)}" fill="none" stroke="${skyInk}" stroke-width="1" opacity="${o2(line * 1.3)}"/>`;
  };
  const cHi = ["#cf9ba0", "#f0c0ab"]; // a cloud high up: rose on violet
  const cMid = ["#dba59b", "#f6cfb0"];
  const cLow = ["#dc9f8b", "#f9dcb6"]; // and near the horizon, on peach
  const clouds = `${streak(590, 1012, 110, 14, cHi[0], cHi[1], 0.22)}${streak(700, 904, 129, 8, cHi[0], cHi[1], 0.2)}
    ${streak(146, 452, 92, 12, cHi[0], cHi[1], 0.22)}${streak(250, 404, 76, 7, cHi[0], cHi[1], 0.2)}
    ${streak(956, 1162, 238, 9, cMid[0], cMid[1], 0.18)}
    ${streak(296, 612, 508, 7.4, cLow[0], cLow[1], 0.13)}${streak(396, 566, 520, 4.6, cLow[0], cLow[1], 0.12)}
    ${streak(764, 958, 537, 4.6, cLow[0], cLow[1], 0.12)}`;

  // -------------------------------------------------------------------------------------------
  // The land: a far hedge on the horizon, the barn and the silo, and the ploughed field.
  // -------------------------------------------------------------------------------------------
  const rh = rng(41);
  let hedgeD = `M${X0 - 2} ${HZ + 2}V${HZ - 3}`;
  for (let x = X0 - 2; x < X1 + 2; ) {
    const w = 16 + rh() * 30;
    const h = 1.2 + rh() * 3.2;
    hedgeD += `q${n1(w * 0.25)} ${n1(-h * 1.3)} ${n1(w * 0.5)} ${n1(-h)}q${n1(w * 0.3)} ${n1(h * 0.1)} ${n1(w * 0.5)} ${n1(h)}`;
    x += w;
  }
  hedgeD += `V${HZ + 2}Z`;
  // The barn: its gable end, straight on. A gambrel roof, boards, a big door and a loft door.
  const [BX, BW, BT] = [194, 22, 548];
  const barnShape = `M${BX - BW} ${HZ + 1}V${BT}L${BX - BW - 3} ${BT + 1}L${BX - BW + 5} ${BT - 12}L${BX} ${BT - 22}L${BX + BW - 5} ${BT - 12}L${BX + BW + 3} ${BT + 1}L${BX + BW} ${BT}V${HZ + 1}Z`;
  let boards = "";
  for (let x = BX - BW + 4; x < BX + BW - 1; x += 4) boards += `M${x} ${BT + 1}V${HZ}`;
  for (let x = BX - BW + 2; x < BX - 7; x += 4) boards += `M${x} ${BT + 1}V${HZ}`;
  boards += `M${BX - BW} ${BT + 2.6}H${BX + BW}`;
  const barn = `<path d="${barnShape}" fill="${barnRed}" stroke="${ink}" stroke-width="1.4" stroke-opacity="0.75" stroke-linejoin="round"/>
    <path d="${boards}M${BX - BW} ${BT}H${BX + BW}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.3"/>
    <path d="M${BX - BW - 3} ${BT + 1}L${BX - BW + 5} ${BT - 12}L${BX} ${BT - 22}L${BX + BW - 5} ${BT - 12}L${BX + BW + 3} ${BT + 1}" fill="none" stroke="${barnRoof}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M${BX - 8} ${HZ + 1}V${BT + 7}H${BX + 8}V${HZ + 1}M${BX - 8} ${BT + 7}L${BX + 8} ${HZ}M${BX + 8} ${BT + 7}L${BX - 8} ${HZ}M${BX - 3} ${BT - 5}h6v-6h-6Z" fill="none" stroke="${ink}" stroke-width="1" opacity="0.6" stroke-linejoin="round"/>
    <path d="M${BX + BW - 0.8} ${BT + 2}V${HZ}" fill="none" stroke="${warm}" stroke-width="1.2" opacity="0.8"/>`;
  const [SLX, SLW, SLT] = [233, 8, 527];
  let hoops = "";
  for (let y = SLT + 5; y < HZ; y += 6) hoops += `M${SLX - SLW} ${y}H${SLX + SLW}`;
  const siloArt = `<path d="M${SLX - SLW} ${HZ + 1}V${SLT}A${SLW} 7.5 0 0 1 ${SLX + SLW} ${SLT}V${HZ + 1}Z" fill="${silo}" stroke="${ink}" stroke-width="1.4" stroke-opacity="0.75" stroke-linejoin="round"/>
    <path d="M${SLX - SLW} ${SLT}A${SLW} 7.5 0 0 1 ${SLX + SLW} ${SLT}Z" fill="${barnRoof}" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.7"/>
    <path d="${hoops}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.32"/><path d="M${SLX - SLW + 2.6} ${SLT + 2}V${HZ}M${SLX - SLW + 5} ${SLT + 2}V${HZ}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.26"/>
    <path d="M${SLX + SLW - 0.8} ${SLT + 1}V${HZ}" fill="none" stroke="${warm}" stroke-width="1.2" opacity="0.85"/>`;
  // The field. A furrow is a line on the ground that runs straight back, so on the card it runs to
  // the vanishing point; `u` is its place across the field, and `d` how near a point on it is
  // (0 at the horizon, 1 at 75 units under it).
  //
  // Every furrow of a real field drawn to the horizon would be thousands of lines finer than a
  // pixel, at the sides above all, where they lie nearly level (the first drawing did that: the
  // server's renderer drew the far field as a moire of dots, and a browser drew a seam in it). So the
  // furrows DROP OUT with distance, as an engraver drops lines: a furrow begins only where it stands
  // PITCH units clear of the next one drawn, every second furrow begins farther back than its
  // neighbours, every fourth farther still, and so on. No furrow is drawn thinner than twice THIN;
  // nearer than that it is a wedge, as wide as its distance makes it, with the ridge's lit flank
  // beside it on the side toward the sun.
  const DU = 24;
  const HALF = DU * 0.115;
  const LIT = DU * 0.13;
  const PITCH = 4.4;
  const THIN = 0.62;
  const rf = rng(11);
  const onField = (u: number, d: number): Pt => [CX + u * d, HZ + 75 * d];
  let fur = "";
  let ridge = "";
  for (let n = 0; n < 240; n++) {
    let rank = 0;
    for (let m = n + 1; m % 2 === 0 && rank < 7; m /= 2) rank++;
    for (const side of [-1, 1]) {
      const u = side * (n + 0.5) * DU;
      const sin = 75 / Math.hypot(u, 75); // how steeply it runs down the card
      const out = Math.min((Y1 + 3 - HZ) / 75, 566 / Math.abs(u)); // where it leaves the window: by the foot or a side
      const a = (PITCH / (2 ** rank * DU * sin)) * (1 + rf() * 0.25); // where it begins (no two alike, so no edge)
      if (out - a < 0.035) continue;
      const knee = THIN / (HALF * sin); // nearer than this it is wider than the thinnest line
      const half = (d: number) => Math.max(THIN / sin, HALF * d);
      const ds = [a, ...(knee > a + 0.02 && knee < out - 0.02 ? [knee] : []), out];
      const edge = (d: number, k: 1 | -1): Pt => [CX + u * d + k * half(d), HZ + 75 * d];
      fur += poly([...ds.map((d) => edge(d, 1)), ...[...ds].reverse().map((d) => edge(d, -1))]);
      const b = Math.max(a, knee);
      if (out - b > 0.05) {
        const [l0, l1] = CX + u < SX ? [u + HALF, u + HALF + LIT] : [u - HALF - LIT, u - HALF];
        ridge += poly([onField(l0, b), onField(l1, b), onField(l1, out), onField(l0, out)]);
      }
    }
  }
  const land = `<rect x="${X0}" y="${HZ}" width="${WIN.w}" height="${Y1 - HZ}" fill="url(#twfd)"/>
    <path d="M${X0} ${HZ + 4.5}H${X1}M${X0} ${HZ + 9.5}H${X1}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.2"/>
    <path d="${fur}" fill="${ink}" opacity="0.46"/>
    <path d="${ridge}" fill="#f3d9aa" opacity="0.34"/>
    <path d="M${X0} ${HZ}H${X1}" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.5"/>`;

  // -------------------------------------------------------------------------------------------
  // The thin wires and the birds.
  // -------------------------------------------------------------------------------------------
  const thin = (x0: number, sag: number) => `M${x0} ${n1(WIRE_Y)}Q${CX} ${n1(WIRE_Y + sag * 2)} ${W - x0} ${n1(WIRE_Y)}`;
  const wires = `<path d="${thin(POLE + PIN2, SAG1)}${thin(POLE + PIN, SAG2)}" fill="none" stroke="${ink}" stroke-width="2"/>`;
  // A bird is drawn about its feet, facing right. `out` is its shape; `front` and `back` are the two
  // parts of that shape's edge, and the one toward the sun is drawn again in warm light.
  interface Pose {
    out: string;
    wing: string;
    marks: string;
    front: string;
    back: string;
    eye: Pt;
  }
  const TAIL = "L-3.6 -1.6L-13 11L-17.4 8.4L-10.4 -7.6";
  const WING = "M5 -21C-1 -21 -7 -14 -13.4 -1.6C-7 -2.6 1.5 -6 5.4 -12.5C6.8 -15.5 6.6 -19 5 -21Z";
  const QUILLS = "M2 -17C-2.6 -13.4 -6.6 -8.6 -10.6 -3.4M4 -13.6C0.4 -9.8 -3.4 -6.4 -7.6 -3.8M-9.6 -4L-15 9.2M-7 -2.6L-13.4 9.6";
  const BREAST = "M10.2 -16q1.6 1.4 1.4 3.6M8.4 -10.4q1.6 1.2 1.6 3.2M5.2 -5.6q1.6 0.8 2.2 2.2";
  const BELLY = "C12.6 -7 8.5 -2 3 -1.4";
  const POSES: Record<"sit" | "look" | "preen", Pose> = {
    // perched, looking ahead
    sit: {
      out: `M20 -25L13.6 -22.6C12.4 -20 13.6 -16.5 13.2 -12.5${BELLY}${TAIL}C-8.6 -13 -5.4 -19.5 -1.4 -25.5C0 -31 6.5 -34.6 11.2 -32C13 -31 14 -29 14.2 -27.2Z`,
      wing: WING,
      marks: `${QUILLS}${BREAST}`,
      front: `M13.6 -22.6C12.4 -20 13.6 -16.5 13.2 -12.5${BELLY}`,
      back: "M11.2 -32C6.5 -34.6 0 -31 -1.4 -25.5C-5.4 -19.5 -8.6 -13 -10.4 -7.6L-17.4 8.4",
      eye: [9.6, -28.4],
    },
    // its head turned to look behind it
    look: {
      out: `M12 -20.6C13.4 -17.5 13.6 -15 13.2 -12.5${BELLY}${TAIL}C-9 -12 -6.6 -17 -4 -21.6L-10.2 -25.6L-3.4 -28C-2 -32.4 4 -35.2 9 -33.2C13.4 -31.4 14.4 -25 12 -20.6Z`,
      wing: WING,
      marks: `${QUILLS}${BREAST}`,
      front: `M9 -33.2C13.4 -31.4 14.4 -25 12 -20.6C13.4 -17.5 13.6 -15 13.2 -12.5${BELLY}`,
      back: "M9 -33.2C4 -35.2 -2 -32.4 -3.4 -28L-10.2 -25.6L-4 -21.6C-6.6 -17 -9 -12 -10.4 -7.6L-17.4 8.4",
      eye: [1, -29.2],
    },
    // preening: its head bowed, its beak down in its breast feathers
    preen: {
      out: `M15.8 -14.6L13 -12.4C13 -8.4 10 -2.4 3 -1.4${TAIL}C-8.6 -13 -5.6 -19 -2 -23.6C-0.4 -29 5.6 -32.6 11 -30.4C15 -28.6 17.6 -24.6 17.2 -20.8Z`,
      wing: WING,
      marks: `${QUILLS}M12.4 -19.8L14 -15M8.8 -25q1.7 1.3 3.4 0M9.8 -10.4l2.4 1.2M8.2 -7.4l2.2 1.6M5.2 -5.6q1.6 0.8 2.2 2.2`,
      front: "M11 -30.4C15 -28.6 17.6 -24.6 17.2 -20.8L15.8 -14.6L13 -12.4C13 -8.4 10 -2.4 3 -1.4",
      back: "M11 -30.4C5.6 -32.6 -0.4 -29 -2 -23.6C-5.6 -19 -8.6 -13 -10.4 -7.6L-17.4 8.4",
      eye: [0, 0],
    },
  };
  /** A bird at `x` on a wire. `face`: 1 looks right, -1 left. `sun`: 1 if the sun is to its right. */
  const bird = (pose: keyof typeof POSES, x: number, on: (x: number) => number, face: 1 | -1, sun: 1 | -1, k: number) => {
    const b = POSES[pose];
    return `<g transform="translate(${n1(x)} ${n1(on(x) - 1.2)}) scale(${o2(face * k)} ${o2(k)})" stroke-linejoin="round" stroke-linecap="round">
      <path d="M4.2 -2.4L3.6 1M0.2 -2L-0.4 1M1.6 1.2h4M-2.4 1.2h4" fill="none" stroke="${ink}" stroke-width="1.4"/>
      <path d="${b.out}" fill="${plume}" stroke="${ink}" stroke-width="1.3"/><path d="${b.wing}" fill="${plumeDeep}"/>
      <path d="${b.marks}" fill="none" stroke="${plumeLite}" stroke-width="0.8" opacity="0.6"/>
      <path d="${sun * face > 0 ? b.front : b.back}" fill="none" stroke="${warm}" stroke-width="1.3" opacity="0.9"/>
      ${b.eye[1] ? `<circle cx="${b.eye[0]}" cy="${b.eye[1]}" r="1.1" fill="${warm}"/>` : ""}</g>`;
  };
  // His five: two at the left, beak to beak; three at the right. The two outer birds sit 8 to 9
  // units in from where they first sat, so their tails clear the upper arms' end faces: a tail on
  // the wire is in the arm's plane and cannot pass behind the wood (the owner, 2026-12-05).
  const birds = `${bird("sit", 209, wire1, 1, 1, 1.18)}${bird("sit", 257.2, wire1, -1, 1, 1.12)}
    ${bird("preen", 991, wire1, -1, -1, 1.12)}${bird("look", 953, wire1, -1, -1, 1.12)}${bird("sit", 905, wire2, -1, -1, 1.16)}`;

  // -------------------------------------------------------------------------------------------
  // A glass insulator on its pin, drawn about the middle of its foot. Seen from below: its skirt's
  // rim and its rings arch upward, and the dark of its hollow shows under the rim. `lit` is the side
  // toward the sun (1 = right).
  // -------------------------------------------------------------------------------------------
  const insulator = (x: number, y: number, k: number, lit: 1 | -1) =>
    `<g transform="translate(${n1(x)} ${n1(y)}) scale(${o2(lit * k)} ${o2(k)})" stroke-linejoin="round" stroke-linecap="round">
      <rect x="-2.2" y="-4" width="4.4" height="5" fill="${woodDeep}" stroke="${ink}" stroke-width="1"/><ellipse cx="0" cy="-3" rx="7.5" ry="2.3" fill="${glassDeep}" stroke="${ink}" stroke-width="1.2"/>
      <path d="M-7.5 -3V-8.5Q-7.5 -10.5 -5.2 -11.2V-13.6Q-6.6 -14.2 -6.6 -16C-6.6 -21.5 -3.5 -24.5 0 -24.5C3.5 -24.5 6.6 -21.5 6.6 -16Q6.6 -14.2 5.2 -13.6V-11.2Q7.5 -10.5 7.5 -8.5V-3A7.5 2.3 0 0 0 -7.5 -3Z" fill="${glass}" stroke="${ink}" stroke-width="1.5"/>
      <path d="M-0.6 -22.6C2 -22.4 3.4 -20 3.4 -16.4L3.2 -13.6L3.4 -11L4 -5.4Q1.6 -6 -0.6 -5.9Z" fill="${glassLite}" opacity="0.5"/>
      <path d="M-4.4 -20.5v4.2M-2.8 -22.4v6.4M-5.6 -9.2v4.4M-3.6 -10v4.6" fill="none" stroke="${glassDeep}" stroke-width="1" opacity="0.85"/>
      <path d="M4.4 -20.4C5.2 -18.8 5.2 -17 4.6 -15.4M5.6 -9V-5.6" fill="none" stroke="#ffffff" stroke-width="1.3" opacity="0.6"/>
      <path d="M-5.4 -12.2Q0 -14.4 5.4 -12.2" fill="none" stroke="${ink}" stroke-width="2"/></g>`;

  // -------------------------------------------------------------------------------------------
  // A pole. `s` is -1 for the left pole and 1 for the right; the sun is toward the card's middle,
  // so each pole's inner side is its lit side.
  // -------------------------------------------------------------------------------------------
  const pole = (s: 1 | -1, seed: number) => {
    const PX = CX + s * (CX - POLE);
    const lit = -s as 1 | -1;
    const r = rng(seed);
    const [ya, yb] = [Y0 - 6, Y1 + 6];
    const hw = (y: number) => 18 + (2.6 * (y - Y0)) / WIN.h;
    /** A place on the pole: `f` from -1 (its shaded edge) to 1 (its lit edge). */
    const at = (f: number, y: number): Pt => [PX + lit * f * hw(y), y];
    const strip = (f0: number, f1: number) => poly([at(f0, ya), at(f1, ya), at(f1, yb), at(f0, yb)]);
    // the grain: lines down the pole, close together on the shaded side and wider toward the light,
    // each broken, each swaying a little
    const grain = ["", ""];
    for (const f of [-0.86, -0.72, -0.57, -0.4, -0.22, -0.02, 0.2, 0.42, 0.66]) {
      for (let y = ya + r() * 30; y < yb; ) {
        const len = 46 + r() * 150;
        const y1 = Math.min(yb, y + len);
        const sway = (r() - 0.5) * 2.2;
        const [a, m, b] = [at(f, y), at(f, (y + y1) / 2), at(f, y1)];
        grain[f < -0.3 ? 0 : 1] += `M${p(a)}Q${n1(m[0] + sway)} ${n1(m[1])} ${p(b)}`;
        y = y1 + 5 + r() * 26;
      }
    }
    let flecks = "";
    for (let i = 0; i < 54; i++) {
      const [x, y] = at(-0.9 + r() * 1.7, ya + r() * (yb - ya));
      flecks += `M${n1(x)} ${n1(y)}v${n1(5 + r() * 15)}`;
    }
    // two checks (the long cracks of a weathered pole) and two knots
    let checks = "";
    for (const [f, y, len] of [[0.08, 236 + r() * 30, 104], [-0.34, 446 + r() * 30, 86], [0.34, 62 + r() * 12, 70]]) {
      const [x] = at(f, y);
      checks += `M${n1(x)} ${n1(y)}C${n1(x + 1.6)} ${n1(y + len * 0.3)} ${n1(x - 1)} ${n1(y + len * 0.7)} ${n1(x + 0.5)} ${n1(y + len)}C${n1(x - 2)} ${n1(y + len * 0.66)} ${n1(x + 0.2)} ${n1(y + len * 0.3)} ${n1(x)} ${n1(y)}Z`;
    }
    let knots = "";
    for (const [f, y] of [[0.3, 318 + r() * 20], [-0.1, 520 + r() * 20]]) {
      const [x] = at(f, y);
      knots += oval(x, y, 2.4, 4.4) + oval(x, y, 4.6, 8);
    }
    // the two iron steps on the bare shaft
    const steps = `M${p(at(1, 90))}h${lit * 9}v-3.6M${p(at(-1, 134))}h${-lit * 9}v-3.6`;

    // An arm: a squared timber bolted across the pole's front. Its front face, its underside, and
    // its inner end; then the brace under it and the through bolt.
    const arm = (top: number, reach: number) => {
      const bot = top + ARM_H;
      const xe = PX - s * reach;
      const xo = s < 0 ? X0 - 8 : X1 + 8;
      const [qx, qt, qb] = [DEEP * (CX - xe), DEEP * (HZ - top), DEEP * (HZ - bot)];
      const front = poly([[xo, top], [xe, top], [xe, bot], [xo, bot]]);
      const under = poly([[xo, bot], [xe, bot], [xe + qx, bot + qb], [xo, bot + qb]]);
      const end = poly([[xe, top], [xe + qx, top + qt], [xe + qx, bot + qb], [xe, bot]]);
      let lines = "";
      for (const dy of [3.6, 7.4, 11.6]) {
        for (let x = Math.min(xo, xe) + r() * 20; x < Math.max(xo, xe) - 6; ) {
          const len = Math.min(18 + r() * 60, Math.max(xo, xe) - 3 - x);
          lines += `M${n1(x)} ${n1(top + dy)}h${n1(len)}`;
          x += len + 4 + r() * 14;
        }
      }
      const [b0, b1, b2]: Pt[] = [[PX - 31, top + 9], [PX, bot + 44], [PX + 31, top + 9]];
      const brace = `M${p(b0)}L${p(b1)}L${p(b2)}`;
      return `<path d="${under}" fill="${armUnder}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="${end}" fill="${armEnd}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="${front}" fill="${armWood}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/><path d="${lines}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.4" stroke-linecap="round"/>
        <path d="M${n1(xe + qx * 0.5)} ${n1(top + qt * 0.5 + 3)}V${n1(bot + qb * 0.5 - 3)}" fill="none" stroke="${warm}" stroke-width="1.3" opacity="0.7"/>
        <path d="${brace}" fill="none" stroke="${ink}" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round"/><path d="${brace}" fill="none" stroke="${steel}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="${oval(b0[0], b0[1], 1.7, 1.7)}${oval(b1[0], b1[1] - 2.5, 1.7, 1.7)}${oval(b2[0], b2[1], 1.7, 1.7)}" fill="${ink}"/>
        <rect x="${PX - 4.5}" y="${top + 3.5}" width="9" height="9" fill="${steel}" stroke="${ink}" stroke-width="1.2"/><circle cx="${PX}" cy="${top + 8}" r="1.9" fill="${ink}"/>`;
    };
    // the thin wires run on from the outer pins, off the card
    const edge = s < 0 ? X0 - 6 : X1 + 6;
    const on = `M${PX + s * PIN} ${n1(WIRE_Y)}L${edge} ${n1(WIRE_Y + 9)}M${PX + s * PIN2} ${n1(WIRE_Y)}L${edge} ${n1(WIRE_Y + 2.5)}`;
    const gY = ARM_L + 0.6;
    return `<path d="${strip(-1, 1)}" fill="${wood}"/><path d="${strip(-1, -0.36)}" fill="${woodDeep}"/><path d="${strip(0.52, 0.96)}" fill="${woodLite}"/>
      <path d="${grain[0]}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.5" stroke-linecap="round"/><path d="${grain[1]}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.32" stroke-linecap="round"/>
      <path d="${flecks}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.3" stroke-linecap="round"/>
      <path d="${checks}" fill="${ink}" opacity="0.6"/><path d="${knots}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.5"/>
      <path d="${pathD([at(0.9, ya), at(0.9, yb)])}" fill="none" stroke="${warm}" stroke-width="1.6" opacity="0.85"/>
      <path d="${strip(-1, 1)}" fill="none" stroke="${ink}" stroke-width="2.4"/>
      <path d="${steps}" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${on}" fill="none" stroke="${ink}" stroke-width="2"/>
      ${[-PIN2, -PIN, PIN, PIN2].map((u) => insulator(PX + u, ARM_U + 0.6, 1, lit)).join("")}${arm(ARM_U, PIN2 + 12)}
      ${insulator(PX - PIN, gY, BIG, lit)}${insulator(PX + PIN, gY, BIG, lit)}${arm(ARM_L, PIN + 18)}`;
  };

  // -------------------------------------------------------------------------------------------
  // The cable. Its top edge is the shoes' circle.
  // -------------------------------------------------------------------------------------------
  const [C0, C1] = [TIE + 4, W - TIE - 4];
  let lay = "";
  for (let x = C0 + 26; x < C1 - 28; x += 5.2) lay += `M${p(ring(WIRE + 1.4, x))}L${p(ring(WIRE + THICK - 1.4, x + 4.2))}`;
  /** The served tie: a sleeve of close turns on the cable, beside the insulator. */
  const sleeve = (x0: number, x1: number) => {
    let turns = "";
    for (let x = x0 + 1.6; x < x1 - 0.5; x += 2.3) turns += `M${p(ring(WIRE - 0.6, x))}L${p(ring(WIRE + THICK + 0.6, x))}`;
    return `<path d="${arcBand(WIRE - 1.4, WIRE + THICK + 1.4, x0, x1)}" fill="${steel}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/><path d="${turns}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.7"/>`;
  };
  /** The line runs on from a pole's outer insulator: the next span, falling away to the card's edge. */
  const onward = (s: 1 | -1) => {
    const PX = CX + s * (CX - POLE);
    const flip = (q: Pt): Pt => [2 * PX - q[0], q[1]]; // the cable's own circle, turned about the pole
    const xs = [0, 1, 2, 3, 4].map((i) => PX - s * (PIN + 4 + i * 9.6));
    const along = (r: number) => xs.map((x) => flip(ring(r, x)));
    const sx = [9, 14, 19, 24].map((d) => PX - s * (PIN + d));
    let turns = "";
    for (let d = 10.6; d < 23.6; d += 2.3) turns += pathD([flip(ring(WIRE - 0.6, PX - s * (PIN + d))), flip(ring(WIRE + THICK + 0.6, PX - s * (PIN + d)))]);
    const tie = `<path d="${poly([...sx.map((x) => flip(ring(WIRE - 1.4, x))), ...[...sx].reverse().map((x) => flip(ring(WIRE + THICK + 1.4, x)))])}" fill="${steel}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/><path d="${turns}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.7"/>`;
    return `<path d="${poly([...along(WIRE), ...along(WIRE + THICK).reverse()])}" fill="${ink}"/><path d="${poly([...along(WIRE + 1.1), ...along(WIRE + THICK - 1.1).reverse()])}" fill="${cable}"/><path d="${pathD(along(WIRE + 2))}" fill="none" stroke="${warm}" stroke-width="1.1" opacity="0.8"/>${tie}`;
  };
  /** The cable's turn round an insulator's neck, in front of the glass. */
  const turn = (x: number) => {
    const g = ARM_L + 0.6 - GROOVE * BIG;
    const d = `M${n1(x - 6.6)} ${n1(g + 0.8)}Q${n1(x)} ${n1(g - 2.6)} ${n1(x + 6.6)} ${n1(g + 0.8)}`;
    return `<path d="${d}" fill="none" stroke="${ink}" stroke-width="6.4" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${cable}" stroke-width="4" stroke-linecap="round"/>`;
  };
  const cableArt = `<path d="${arcBand(WIRE, WIRE + THICK, C0, C1)}" fill="${ink}"/><path d="${arcBand(WIRE + 1.1, WIRE + THICK - 1.1, C0, C1)}" fill="${cable}"/>
    <path d="${arcBand(WIRE + THICK - 3, WIRE + THICK - 1.1, C0, C1)}" fill="${ink}" opacity="0.4"/>
    <path d="${lay}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.75"/>
    <path d="M${p(ring(WIRE + 2, C0))}A${WIRE + 2} ${WIRE + 2} 0 0 0 ${p(ring(WIRE + 2, C1))}" fill="none" stroke="${warm}" stroke-width="1.1" opacity="0.8"/>
    ${sleeve(C0 + 5, C0 + 24)}${sleeve(C1 - 24, C1 - 5)}${turn(TIE)}${turn(W - TIE)}${turn(POLE - PIN)}${turn(W - POLE + PIN)}`;

  return `<defs>${clip("tww")}<radialGradient id="twsg" gradientUnits="userSpaceOnUse" cx="${SX}" cy="${HZ}" r="320" gradientTransform="translate(0 ${HZ}) scale(1 0.625) translate(0 ${-HZ})"><stop offset="0" stop-color="#fdeabd" stop-opacity="${GLOW}"/><stop offset="0.5" stop-color="#fdeabd" stop-opacity="${o2(GLOW * 0.48)}"/><stop offset="1" stop-color="#fdeabd" stop-opacity="0"/></radialGradient>
    <linearGradient id="twfd" gradientUnits="userSpaceOnUse" x1="0" y1="${HZ}" x2="0" y2="${Y1}"><stop offset="0" stop-color="${fieldFar}"/><stop offset="0.3" stop-color="${mix(fieldFar, field, 0.6)}"/><stop offset="1" stop-color="${field}"/></linearGradient></defs>
  <g clip-path="url(#tww)">
    ${sky}${rules}
    ${sun}
    ${clouds}
    <path d="${hedgeD}" fill="${hedge}" stroke="${ink}" stroke-width="1" stroke-opacity="0.45" stroke-linejoin="round"/>
    ${barn}${siloArt}
    ${land}
    ${wires}${birds}
    ${onward(-1)}${onward(1)}
    ${pole(-1, 23)}${pole(1, 57)}
    ${cableArt}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.06"/>
  </g>`;
}
