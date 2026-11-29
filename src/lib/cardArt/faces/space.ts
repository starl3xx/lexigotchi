/**
 * Outer Space, drawn again on its own geometry.
 *
 * Every big outline is where the shipped face (the Outer Space the game had before this one
 * replaced it, 2026-11-28) has it: the moon upper left, the comet, the ringed planet upper right,
 * and the little world, which is the SAME circle (its centre and PLANET), because the word stands
 * on its curve (../scenes GROUND.space). The colours are the shipped
 * ones. What changed is how each thing is drawn.
 *
 * THE LIGHT comes from the left, as the shipped moon and planet already said. So:
 * - a crater is a hollow: its rim's shadow lies inside, under the rim nearest the light (ruled
 *   lines), its far wall is lit, the rim's outer lip is lit on the left and throws a short shadow
 *   on the right;
 * - the moon and the planet are rounded with lines that follow the globe, denser toward the dark
 *   limb.
 *
 * A DARK face (../scenes, PEWTER, says why): the glow behind the word and the halo on the horizon
 * are the shipped ones, untouched, and the ground under the word carries a faint pool of light.
 * The first 14 units under the horizon carry no line of mine: the letters' own ruled shadows
 * are there.
 *
 * VERSION 2: THE SKY REBALANCED (the owner, 2026-11-28: "get rid of the three stars in the top-left
 * corner. Move the moon Farther to the left, get rid of the compass-edge-looking thing on the left
 * side. Center the shooting star ... Figure out a place to put the Big Dipper that makes it look
 * more balanced. Same with the big stars in the background"). Only WHERE things are changed (SKY,
 * below): the top band reads across the whole width as moon, Dipper, comet, planet. Each thing's
 * own drawing, the little world, and every colour are version 1's.
 */
import { CARD_W as W, hatch, n1, rng, star, sunburst } from "../engrave";
import { FEET_Y, WINDOW as WIN } from "../looks";
import { PLANET, X0, X1, Y0, Y1, clip, lightPool, mix } from "../faceParts";
import { arc, curveOf, ticksD, type Pt } from "../kit";

const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Where the sky's things are. Everything else in the picture is fixed. */
interface Sky {
  /** the moon's centre */
  moon: Pt;
  /** the comet's head; its tail streams up and to the left of it */
  head: Pt;
  /** the Dipper: its middle (x, y), its turn in degrees (clockwise), its size (1 = 202 units long) */
  dipper: [number, number, number, number];
  /** the large stars, each placed by hand: [x, y, size, 1 for a gold one] */
  large: number[][];
}
/** The Dipper about its own middle, the handle to the left: [x, y, the star's size]. */
const DIPPER = [[-101, 8, 6.5], [-55, -6, 9.5], [-9, -9, 6], [31, -20, 8], [39, 18, 5.5], [93, 20, 6.5], [101, -20, 7.5]];
/** How far the point p is from the stretch a to b. */
const off = (p: Pt, a: Pt, b: Pt) => {
  const [vx, vy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vy * t);
};

function draw(S: Sky): string {
  const navy = "#1b2442";
  const line = "#efe5c9";
  const gold = "#dcb45c";
  const deep = "#0b1128"; // the shade ink, as shipped
  const pitch = "#111936"; // the craters' dark, as shipped
  const soil = "#33437c"; // the little world, as shipped
  const air = "#8fa4ea"; // the halo's blue, as shipped
  const globe = "#2c3b6c"; // the ringed planet, as shipped

  const [MX, MY] = S.moon;
  const [HX, HY] = S.head;
  const px = 944; // the ringed planet
  const py = 148;
  const PR = 96;
  /** The Dipper's seven stars where this sky has them ([x, y, size]), and the pairs its line joins. */
  const [dx, dy, turn, dk] = S.dipper;
  const FIGURE = DIPPER.map(([x, y, k]) => [n1(dx + dk * (x * Math.cos(rad(turn)) - y * Math.sin(rad(turn)))), n1(dy + dk * (x * Math.sin(rad(turn)) + y * Math.cos(rad(turn)))), k]);
  const JOINS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]];

  // ---- the stars -------------------------------------------------------------------------------
  // The LARGE ones are placed by hand (S.large), spread across the whole sky, none behind the word
  // and none crowding a thing. They carry four fine rays between their points.
  // The small ones are the shipped lot, dot for dot (the same draws in the same order; where the
  // lot drew a large star, nothing is drawn now). Left out: a dot that would fall on the moon, the
  // globe, the comet, or a large star, or within 20 units of the Dipper's line.
  const bigStar = (x: number, y: number, k: number, color: string) => {
    const h = k * 0.44;
    return `${k > 9 ? `<path d="M${n1(x - h)} ${n1(y - h)}L${n1(x + h)} ${n1(y + h)}M${n1(x - h)} ${n1(y + h)}L${n1(x + h)} ${n1(y - h)}" stroke="${color}" stroke-width="0.8" opacity="0.6"/>` : ""}${star(x, y, k, color)}`;
  };
  const onSomething = (x: number, y: number) => {
    if (Math.hypot(x - MX, y - MY) < 60 || Math.hypot(x - px, y - py) < PR + 8) return true;
    // the comet, measured as its tail is drawn: s back from the head, v across
    const s = -0.9913 * (x - HX) - 0.1317 * (y - HY);
    const v = 0.1317 * (x - HX) - 0.9913 * (y - HY);
    // (its lower stream is the shorter: past s = 152 only the upper one is there)
    if (s > -32 && s < 186 && Math.abs(v) < 16 + Math.max(0, s) * 0.11 && (s < 152 || v > -4)) return true;
    // the Dipper keeps 20 units of clear sky round its line: a dot at its bowl's corner reads as
    // an eighth star on a phone
    if (JOINS.some(([i, j]) => off([x, y], [FIGURE[i][0], FIGURE[i][1]], [FIGURE[j][0], FIGURE[j][1]]) < 20)) return true;
    return S.large.some(([lx, ly, lk]) => Math.hypot(x - lx, y - ly) < lk + 8);
  };
  const r = rng(7);
  let faint = "";
  let clear = "";
  for (let k = 0; k < 70; k++) {
    const x = X0 + 14 + r() * (WIN.w - 28);
    const y = Y0 + 14 + r() * (FEET_Y - Y0 - 70);
    const big = r();
    const size = big > 0.86 ? 8 + r() * 7 : 1 + r() * 1.6;
    const shine = big > 0.86 ? 1 : 0.5 + r() * 0.5;
    if (big > 0.86 || onSomething(x, y)) continue;
    const behindWord = x > 180 && x < 1020 && y > 262;
    if (shine > 0.75 && !behindWord) clear += dot(x, y, n1(size));
    else faint += dot(x, y, n1(size));
  }
  const stars = `<path d="${faint}" fill="${line}" opacity="0.6"/><path d="${clear}" fill="${line}" opacity="0.9"/>${S.large.map(([x, y, k, g]) => bigStar(x, y, k, g ? gold : line)).join("")}`;

  // ---- the comet: the shipped head, and a tail drawn hair by hair ------------------------------
  // Measured from the head: `s` back along the tail, `v` across it (upward). Each hair leaves the
  // head thick and runs out to nothing, bending away from the tail's middle, so the tail parts
  // into two streams; the upper stream is the longer, as the shipped tail's upper lines were.
  const tp = (s: number, v: number) => `${n1(HX - 0.9913 * s + 0.1317 * v)} ${n1(HY - 0.1317 * s - 0.9913 * v)}`;
  const COMA = 11.5; // the glow round the head: every hair grows out of its middle
  let hairs = "";
  for (const [v0, reach, v1, w] of [[6.5, 176, 25, 3.4], [4.7, 154, 18.5, 3], [2.9, 168, 12.5, 3.8], [1.1, 130, 7, 2.8], [-1.1, 118, -7.5, 2.8], [-2.9, 146, -13, 3.6], [-4.7, 126, -19, 3], [-6.5, 112, -24.5, 3.2]]) {
    const s0 = 3;
    const mid = s0 + (reach - s0) * 0.5;
    const vm = v0 + (v1 - v0) * 0.3;
    hairs += `M${tp(s0, v0 + w / 2)}Q${tp(mid, vm + w * 0.3)} ${tp(reach, v1)}Q${tp(mid, vm - w * 0.3)} ${tp(s0, v0 - w / 2)}Z`;
  }
  // the hood: the light thrown round the head's front, running back into the tail's two edges
  const hood = `M${tp(30, 16.5)}C${tp(-25, 25)} ${tp(-25, -25)} ${tp(30, -16.5)}C${tp(-22.2, -23.2)} ${tp(-22.2, 23.2)} ${tp(30, 16.5)}Z`;
  const comet = `<path d="${hairs}" fill="${line}" opacity="0.9"/><path d="${hood}" fill="${line}" opacity="0.7"/><circle cx="${HX}" cy="${HY}" r="${COMA}" fill="url(#coma)"/>${star(HX, HY, 17, gold)}<circle cx="${HX}" cy="${HY}" r="2.4" fill="${line}"/>`;

  // ---- the chart: the two pieces of a star chart's line work this sky keeps --------------------
  // (1) The Dipper (the shipped face had a dotted zigzag by the moon): seven stars, joined by a
  // fine line that stops short of each star, as a chart's does.
  let joins = "";
  for (const [i, j] of JOINS) {
    const [ax, ay, ak] = FIGURE[i];
    const [bx, by, bk] = FIGURE[j];
    const len = Math.hypot(bx - ax, by - ay);
    const [ux, uy] = [(bx - ax) / len, (by - ay) / len];
    joins += `M${n1(ax + ux * (ak + 3.5))} ${n1(ay + uy * (ak + 3.5))}L${n1(bx - ux * (bk + 3.5))} ${n1(by - uy * (bk + 3.5))}`;
  }
  const figure = `<path d="${joins}" fill="none" stroke="${line}" stroke-width="1.1" opacity="0.55"/>${FIGURE.map(([x, y, k]) => star(x, y, k, line)).join("")}`;
  // (2) One orbit round the ringed planet, in the rings' own plane, and a small moon on it.
  const ORBIT = [250, 62];
  const orbit = (front: boolean) => `<path d="M${-ORBIT[0]} 0A${ORBIT[0]} ${ORBIT[1]} 0 0 ${front ? 0 : 1} ${ORBIT[0]} 0" fill="none" stroke="${line}" stroke-width="0.9" opacity="0.4"/>`;
  const [lx, ly] = [n1(ORBIT[0] * Math.cos(rad(150))), n1(ORBIT[1] * Math.sin(rad(150)))];
  const moonlet = `<g transform="translate(${lx} ${ly}) rotate(16)"><circle r="6.5" fill="${line}"/><path d="M0 -6.5A6.5 6.5 0 0 1 0 6.5A2.6 6.5 0 0 0 0 -6.5Z" fill="${navy}" opacity="0.6"/></g>`;

  // ---- the moon: the shipped crescent, rounded -------------------------------------------------
  // Its two horns are P and Q. Every line that rounds it runs from horn to horn, as the limb and
  // the terminator do: a circle through both, its centre `t` units from the terminator's own
  // centre toward the limb's. Near the terminator they crowd; the lit limb is left bare.
  const md = "M0 -54A54 54 0 1 0 38 38A42 42 0 1 1 0 -54Z";
  const HP: Pt = [0, -54];
  const HQ: Pt = [38, 38];
  const HM: Pt = [19, -8]; // between the horns: the terminator's centre
  const HALF = Math.hypot(19, 46);
  const [hux, huy] = [-19 / Math.hypot(19, 8), 8 / Math.hypot(19, 8)];
  /** One such line, `trim` of its length left off at each horn. */
  const meridian = (t: number, trim: number) => {
    const [mx, my] = [HM[0] + hux * t, HM[1] + huy * t];
    const rho = Math.hypot(HALF, t);
    const a0 = Math.atan2(HP[1] - my, HP[0] - mx);
    let turn = a0 - Math.atan2(HQ[1] - my, HQ[0] - mx);
    while (turn <= 0) turn += Math.PI * 2;
    const [b0, b1] = [a0 - turn * trim, a0 - turn * (1 - trim)];
    return `M${n1(mx + rho * Math.cos(b0))} ${n1(my + rho * Math.sin(b0))}A${n1(rho)} ${n1(rho)} 0 ${turn * (1 - 2 * trim) > Math.PI ? 1 : 0} 0 ${n1(mx + rho * Math.cos(b1))} ${n1(my + rho * Math.sin(b1))}`;
  };
  let moonLines = "";
  for (const [t, sw, op, trim] of [[2.4, 1.4, 0.62, 0.09], [5.2, 1.2, 0.52, 0.13], [8.6, 1, 0.42, 0.17], [12.6, 0.9, 0.3, 0.23]]) moonLines += `<path d="${meridian(t, trim)}" stroke-width="${sw}" opacity="${op}"/>`;
  // the finer second hatch, on the dark limb only: short strokes that lean across those lines
  const terminator = curveOf(arc(HM[0], HM[1], HALF, HALF, 247.6, 67.6, 30));
  const cross = ticksD(terminator, 2.5, 0.4, (t) => n1(0.8 + 5.4 * Math.sin(Math.PI * t) ** 1.3), 6.5, 13);
  /** A small crater on the moon, flattened toward the limb as a globe flattens it: a faint rim,
   *  and the rim's shadow inside on the side the light comes from. */
  const pock = (x: number, y: number, k: number) => {
    const a = n1(k * 0.62);
    return `<g transform="translate(${x} ${y}) rotate(${n1((Math.atan2(y, x) * 180) / Math.PI)})"><ellipse rx="${a}" ry="${k}" fill="none" stroke="${navy}" stroke-width="0.8" opacity="0.38"/><path d="M0 ${-k}A${a} ${k} 0 0 1 0 ${k}A${n1(k * 0.16)} ${k} 0 0 0 0 ${-k}Z" fill="${navy}" opacity="0.6"/></g>`;
  };
  const moon = `<g transform="translate(${MX} ${MY})">
    <circle r="53.4" fill="none" stroke="${line}" stroke-width="0.9" opacity="0.26"/>
    <path d="${md}" fill="${line}" stroke="${line}" stroke-width="2"/>
    <g fill="none" stroke="${navy}">${moonLines}<path d="${cross}" stroke-width="0.7" opacity="0.5"/></g>
    ${pock(-40, 10, 5)}${pock(-23, 35.5, 3.4)}${pock(-37.5, -19, 2.8)}
  </g>`;

  // ---- the ringed planet: the shipped globe and rings, finished --------------------------------
  // Drawn about its own centre. The rings and the bands lie in a frame turned -16 degrees; the
  // shade does not turn, because the light does not.
  const OPEN = 0.233; // how open the rings lie: a ring's height over its width. The bands keep it.
  const RINGS = [[172, 40, 5], [146, 30, 2], [196, 48, 1.6]];
  const halfRing = (rx: number, ry: number, front: boolean) => `M${-rx} 0A${rx} ${ry} 0 0 ${front ? 0 : 1} ${rx} 0`;
  const far = RINGS.map(([rx, ry, sw]) => `<path d="${halfRing(rx, ry, false)}" stroke-width="${sw}"/>`).join("");
  const near = RINGS.map(([rx, ry, sw]) => `<path d="${halfRing(rx, ry, true)}" stroke-width="${sw}"/>`).join("");
  // the globe's shadow on the far ring, beside its dark limb: each ring darkened from behind the
  // globe out to the shadow's edge
  const eclipsed = [[172, 40, 5, 137], [146, 30, 2, 125], [196, 48, 1.6, 147]]
    .map(([rx, ry, sw, to]) => `<path d="M78 ${n1(-ry * Math.sqrt(1 - (78 / rx) ** 2))}A${rx} ${ry} 0 0 1 ${to} ${n1(-ry * Math.sqrt(1 - (to / rx) ** 2))}" stroke-width="${n1(sw + 0.9)}"/>`)
    .join("");
  /** The parallel at this latitude, as we see it: its half-width, half-height, and how far up its centre is. */
  const lat = (phi: number) => {
    const a = PR * Math.cos(rad(phi));
    return { a: n1(a), b: n1(a * OPEN), y: n1(-PR * Math.sin(rad(phi)) * 0.9725) };
  };
  /** Its near half: the line a band's edge draws across the globe. */
  const parallel = (phi: number) => {
    const q = lat(phi);
    return `M${-q.a} ${q.y}A${q.a} ${q.b} 0 0 0 ${q.a} ${q.y}`;
  };
  /** The belt between two parallels. */
  const belt = (p1: number, p2: number) => {
    const [A, B] = [lat(p1), lat(p2)];
    return `M${-A.a} ${A.y}A${A.a} ${A.b} 0 0 0 ${A.a} ${A.y}L${B.a} ${B.y}A${B.a} ${B.b} 0 0 1 ${-B.a} ${B.y}Z`;
  };
  const cap = lat(79);
  let shadeLines = "";
  for (let deg = 30; deg <= 78; deg += 6) shadeLines += `M0 ${-PR}A${n1(PR * Math.sin(rad(deg)))} ${PR} 0 0 1 0 ${PR}`;
  const planet = `<g transform="translate(${px} ${py})">
    <g transform="rotate(-16)" fill="none">${orbit(false)}<g stroke="${mix(gold, navy, 0.22)}">${far}</g><g stroke="${mix(gold, deep, 0.8)}">${eclipsed}</g></g>
    <circle r="${PR}" fill="${globe}"/><circle r="${PR}" fill="url(#plg)"/>
    <g transform="rotate(-16)" clip-path="url(#pl)">
      <path d="${belt(27, 14)}${belt(-12, -25)}${belt(-38, -51)}${belt(66, 53)}" fill="${deep}" opacity="0.2"/>
      <path d="${[66, 53, 40, 27, 14, 1, -12, -25, -38, -51, -64].map(parallel).join("")}" fill="none" stroke="${line}" stroke-width="1.4" opacity="0.76"/>
      <path d="${[59.5, 46.5, 33.5, 7.5, -5.5, -31.5, -57.5, -73].map(parallel).join("")}" fill="none" stroke="${line}" stroke-width="0.9" opacity="0.5"/>
      <ellipse cy="${cap.y}" rx="${cap.a}" ry="${cap.b}" fill="none" stroke="${line}" stroke-width="1.1" opacity="0.6"/>
      <path d="M-118 0A118 23 0 0 0 118 0L128 0A128 29.5 0 0 1 -128 0Z" fill="${deep}" opacity="0.55"/>
    </g>
    <g clip-path="url(#pl)">
      <path d="M0 ${-PR}A${PR} ${PR} 0 0 1 0 ${PR}A46 ${PR} 0 0 0 0 ${-PR}Z" fill="${deep}" opacity="0.2"/>
      <path d="${shadeLines}" fill="none" stroke="${deep}" stroke-width="1.5" opacity="0.62"/>
      <path d="M0 ${-PR}A${PR} ${PR} 0 0 1 0 ${PR}A73 ${PR} 0 0 0 0 ${-PR}Z" fill="url(#sh2)"/>
    </g>
    <circle r="${PR}" fill="none" stroke="${line}" stroke-width="3"/>
    <g transform="rotate(-16)" fill="none"><g stroke="${gold}">${near}</g><path d="${halfRing(173.3, 40.8, true)}" stroke="${navy}" stroke-width="0.8" opacity="0.5"/>${orbit(true)}${moonlet}</g>
  </g>`;

  // ---- the world underfoot: a circle whose top is the feet line (the shipped circle, exactly) ---
  const cx = W / 2;
  const cy = FEET_Y + PLANET;
  /** A point on the world: `deg` round it from the top, `depth` units under its surface. */
  const on = (deg: number, depth: number): Pt => [cx + (PLANET - depth) * Math.sin(rad(deg)), cy - (PLANET - depth) * Math.cos(rad(deg))];
  const floor = mix(soil, pitch, 0.16); // a crater's floor, in the light
  const wall = mix(soil, air, 0.36); // its far wall, facing the light

  // The craters, where they were and as wide as they were ([deg, depth, width]). Each is drawn
  // about its own centre, turned to the curve, the light coming from the left:
  // the floor; the far wall, lit (a crescent inside the right rim); the near rim's shadow, ruled
  // (a crescent inside the left rim: the rim's own shape, moved across the floor); the rim; the
  // rim's lit lip outside on the left; the rim's short shadow outside on the right.
  // WHICH SIDE THE SHADOW IS ON: inside a hollow the dark is under the rim NEAREST the light (that
  // wall faces away from the light). Dark on the far side would draw a mound, not a crater.
  const CRATERS = [[-12.5, 34, 64], [-7.4, 62, 96], [-2.6, 30, 50], [2.2, 70, 88], [6.6, 36, 58], [11.4, 58, 84], [14.6, 26, 44], [-15.4, 70, 60]];
  let craters = "";
  for (const [deg, depth, w] of CRATERS) {
    const [x, y] = on(deg, depth);
    const rx = w / 2;
    const ry = n1(w / 6.5);
    const reach = w * 0.44; // how far the rim's shadow lies across the floor
    const lit = n1(w * 0.18); // how wide the lit wall is
    const lip = n1(2 + w * 0.024);
    const cast = n1(4 + w * 0.07);
    // each rule is cut as an engraver swells a line: full where it leaves the rim, so the rules
    // close into solid dark there, and running out to a point at the shadow's edge
    const gap = Math.max(2.2, Math.min(3, ry / 3.4));
    const count = Math.floor((2 * ry - 1) / gap);
    const edge = (ly: number) => rx * Math.sqrt(Math.max(0, 1 - (ly / ry) ** 2));
    let rules = "";
    for (let i = 0; i <= count; i++) {
      const ly = (i - count / 2) * gap;
      const [up, down] = [Math.max(-ry, ly - gap / 2), Math.min(ry, ly + gap / 2)];
      const to = Math.min(-edge(ly) + reach, edge(ly) - lit - 1.2);
      if (to + edge(ly) < 2) continue;
      rules += `M${n1(-edge(up))} ${n1(up)}L${n1(to)} ${n1(ly)}L${n1(-edge(down))} ${n1(down)}Z`;
    }
    const yi = n1(ry * Math.sqrt(1 - (lit / w) ** 2));
    craters += `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${deg})">
      <path d="M0 ${-ry}A${rx} ${ry} 0 0 1 0 ${ry}A${n1(rx + cast)} ${ry} 0 0 0 0 ${-ry}Z" fill="${pitch}" opacity="0.55"/>
      <ellipse rx="${rx}" ry="${ry}" fill="${floor}"/>
      <path d="M${n1(-lit / 2)} ${-yi}A${rx} ${ry} 0 1 1 ${n1(-lit / 2)} ${yi}A${rx} ${ry} 0 0 0 ${n1(-lit / 2)} ${-yi}Z" fill="${wall}"/>
      <path d="${rules}" fill="${pitch}"/>
      <ellipse rx="${rx}" ry="${ry}" fill="none" stroke="${line}" stroke-width="1.7"/>
      <path d="M0 ${-ry}A${rx} ${ry} 0 0 0 0 ${ry}A${n1(rx + lip)} ${ry} 0 0 1 0 ${-ry}Z" fill="${line}"/>
    </g>`;
  }

  // The contours: circles about the world's own centre, closer together toward the horizon (the
  // ground runs away from us there) and finer; the far ones whole, the near ones broken here and
  // there.
  let contours = "";
  for (const [depth, sw, op, dash] of [[14, 0.9, 0.34, ""], [23, 0.9, 0.3, ""], [34, 1, 0.26, ""], [48, 1, 0.23, "420 16 250 12"], [65, 1.1, 0.2, "300 18 520 14"], [86, 1.1, 0.17, "240 22 380 18"], [112, 1.2, 0.15, "330 26 190 20"], [144, 1.3, 0.12, "260 30"]] as const)
    contours += `<circle cx="${cx}" cy="${cy}" r="${PLANET - depth}" fill="none" stroke="${line}" stroke-width="${sw}" opacity="${op}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

  // A few stones ([deg, depth, size]), none under the word's feet: a lit face, a dark face, and
  // a ruled shadow lying to the right.
  const sr = rng(41);
  let stones = "";
  for (const [deg, depth, s] of [[-10.1, 52, 8], [-9.4, 58, 4], [-0.3, 60, 6.5], [4.5, 46, 5], [9, 84, 9], [9.8, 90, 4.5], [-4.6, 100, 10], [16, 60, 7]]) {
    const [x, y] = on(deg, depth);
    const j = () => 0.86 + sr() * 0.28;
    const top = n1(-s * 0.84 * j());
    const a: Pt = [n1(-s * j()), 0];
    const b: Pt = [n1(-s * 0.72 * j()), n1(-s * 0.58 * j())];
    const c: Pt = [n1(-s * 0.08), top];
    const d: Pt = [n1(s * 0.66 * j()), n1(-s * 0.56 * j())];
    const e: Pt = [n1(s * j()), 0];
    const ridge: Pt = [n1(s * 0.16), n1(-s * 0.18)];
    stones += `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${deg})">
      <path d="M${n1(s * 0.5)} 0.6H${n1(s * 2.3)}M${n1(s * 0.8)} ${n1(0.6 + s * 0.2)}H${n1(s * 2)}M${n1(s * 1.2)} ${n1(-0.8 - s * 0.14)}H${n1(s * 1.9)}" fill="none" stroke="${pitch}" stroke-width="${n1(Math.max(1, s * 0.13))}" opacity="0.75"/>
      <path d="M${a[0]} 0L${b[0]} ${b[1]}L${c[0]} ${c[1]}L${d[0]} ${d[1]}L${e[0]} 0Q0 ${n1(s * 0.22)} ${a[0]} 0Z" fill="${mix(soil, line, 0.3)}" stroke="${line}" stroke-width="1" stroke-linejoin="round"/>
      <path d="M${c[0]} ${c[1]}L${d[0]} ${d[1]}L${e[0]} 0Q${n1(s * 0.5)} ${n1(s * 0.16)} ${ridge[0]} ${n1(s * 0.1)}L${ridge[0]} ${ridge[1]}Z" fill="${mix(soil, pitch, 0.55)}" opacity="0.85"/>
      <path d="M${c[0]} ${c[1]}L${ridge[0]} ${ridge[1]}" fill="none" stroke="${line}" stroke-width="0.8" opacity="0.7"/>
    </g>`;
  }

  // Dust: a thin stipple, none of it under the feet or in a crater.
  const dr = rng(23);
  let dust = "";
  for (let k = 0; k < 150; k++) {
    const deg = (dr() * 2 - 1) * 16.4;
    const depth = 18 + dr() * 150;
    const size = n1(0.7 + dr() * 0.6);
    const [x, y] = on(deg, depth);
    if (x < X0 + 4 || x > X1 - 4 || y > Y1 - 4) continue;
    if (CRATERS.some(([cd, cdepth, cw]) => Math.abs(deg - cd) * 34.3 < cw * 0.72 && Math.abs(depth - cdepth) < cw / 6.5 + 5)) continue;
    dust += dot(x, y, size);
  }

  return `<defs>${clip("w")}${hatch("sh2", 60, 3.6, deep, 1, 0.55)}
    <radialGradient id="neb" cx="0.5" cy="0.62" r="0.62"><stop offset="0" stop-color="#40539c" stop-opacity="0.7"/><stop offset="1" stop-color="#40539c" stop-opacity="0"/></radialGradient>
    <radialGradient id="halo" cx="0.5" cy="1" r="0.75"><stop offset="0.72" stop-color="${air}" stop-opacity="0.34"/><stop offset="1" stop-color="${air}" stop-opacity="0"/></radialGradient>
    <clipPath id="pl"><circle r="${PR}"/></clipPath>
    <radialGradient id="coma" gradientUnits="userSpaceOnUse" cx="${HX}" cy="${HY}" r="${COMA}"><stop offset="0" stop-color="${line}" stop-opacity="0.8"/><stop offset="1" stop-color="${line}" stop-opacity="0.22"/></radialGradient>
    <radialGradient id="plg" gradientUnits="userSpaceOnUse" cx="-42" cy="-36" r="124"><stop offset="0" stop-color="${air}" stop-opacity="0.34"/><stop offset="1" stop-color="${air}" stop-opacity="0"/></radialGradient>
    <clipPath id="wd"><circle cx="${cx}" cy="${cy}" r="${PLANET - 1.5}"/></clipPath>${lightPool("gp", cx, FEET_Y + 16, 480, 60, air, 0.25)}</defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${navy}"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#neb)"/>
    <path d="${sunburst(cx, FEET_Y + 40, 300, 1000, 40, 0.42)}" fill="${line}" opacity="0.04"/>
    ${stars}${figure}
    ${moon}${comet}${planet}
    <rect x="${X0}" y="${FEET_Y - 120}" width="${WIN.w}" height="240" fill="url(#halo)"/>
    <circle cx="${cx}" cy="${cy}" r="${PLANET}" fill="${soil}" stroke="${line}" stroke-width="3"/>
    <circle cx="${cx}" cy="${cy}" r="${PLANET - 7.5}" fill="none" stroke="${air}" stroke-width="12" opacity="0.13"/>
    <rect x="${X0}" y="${FEET_Y}" width="${WIN.w}" height="130" fill="url(#gp)" clip-path="url(#wd)"/>
    ${contours}<path d="${dust}" fill="${line}" opacity="0.3"/>${craters}${stones}
  </g>`;
}

/**
 * THE SKY (version 2): the top band as one composition across the window (x 42 to 1158). From the
 * left: the moon, the Dipper a little lower, the comet on the card's centre line, the planet.
 * - The moon: 88 units further left than version 1, at the same height. Its hairline disc keeps
 *   about 44 units from the window's left edge and its top.
 * - The comet: its head on the centre line (x 600), at version 1's height; the tail streams up and
 *   to the left as it did, and ends at about x 429.
 * - The Dipper: version 1's figure, unturned and at its size, midway between the moon and the
 *   comet's head and below both (its stars' centres: x 267 to 469, y 192 to 232). So the three make
 *   a shallow triangle and the left third no longer holds everything. Its lowest point is 36 units
 *   above the quiet zone.
 * - The large stars, six, each by hand ([x, y, size, 1 = gold]): one in each gap of the top band
 *   (moon to comet, comet to planet), one under the comet's head, two down the left strip beside
 *   the first letter, and ONE near the planet, low in the right strip. None is in the quiet zone
 *   (x 180 to 1020, y 275 to 462), and no two are at one height on opposite sides.
 */
const SKY: Sky = {
  moon: [140, 138],
  head: [600, 134],
  dipper: [368, 212, 0, 1],
  large: [[300, 72, 12, 1], [722, 86, 12, 0], [112, 264, 10, 0], [72, 402, 8.5, 0], [1118, 330, 11, 1], [634, 226, 8.5, 0]],
};

export function space(): string {
  return draw(SKY);
}
