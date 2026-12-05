/**
 * Night Rooftop. A city roof at night, engraved: a ruled
 * evening sky, a skyline with lit windows at the picture's two sides, a water tower, a string of
 * round lights, a crescent moon, and the roof deck the word stands on, behind a low parapet.
 *
 * A DARK face, so the word stands in light (../scenes, PEWTER, says why):
 * - behind it, the city's own light low in the sky: the far skyline there is the palest, quietest
 *   part of the picture, and the parapet's brick is left as plain tone;
 * - under it, lamp light lying on the deck in the deck's own perspective, brightest at the deck's
 *   far edge (just under the parapet's contact shadow) and fading toward you: level bands, in
 *   lanes whose sides run to the vanishing point (`pool`, below).
 * The dark things (tall buildings, lit windows, the water tower) stand at the two sides.
 *
 * One vanishing point (VX, VY) for the deck's joints, its ruling, the hatch, the light's lanes, and
 * the buildings' side faces.
 */
import { hatch, n1, rng, star } from "../engrave";
import { CARD_PAPER, WINDOW as WIN } from "../looks";
import { X0, X1, Y0, Y1, clip, lightPool, mix } from "../faceParts";
import { arc, at, beadsAlong, curveOf, pathD, quad, type Pt } from "../kit";

const W = 1200;
const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;

export function rooftop(): string {
  const ink = "#141a2e";
  const skyTop = "#34436c";
  const skyLow = "#8292b0";
  const skyInk = "#1b2547";
  const glow = "#f4e6c0"; // the city's light, and the lamps'
  const cream = "#f1e7cb"; // the pale line
  const gold = "#c9a65c";
  const goldDeep = "#a8853f";
  const goldLite = "#ecd9a0";
  const wall = "#2b3657"; // a near building's front
  const wallLit = "#4a5982"; // and its side, toward the light
  const brick = "#9c7a70";
  const cope = "#aaa497";
  const copeTop = "#c8c1b0";
  const deck = "#8c8b94";
  const tin = "#aab2c0";

  const PT = 372; // the parapet: its coping's top,
  const PC = 386; // the coping's foot,
  const PF = 404; // and the wall's foot, which is the deck's far edge
  const VX = W / 2;
  const VY = 286; // the eye's height: where everything that runs back runs to
  /** How much bigger a thing is drawn at the depth y than at the deck's far edge. */
  const deep = (y: number) => (y - VY) / (PF - VY);
  /** A point on the deck: `u` units from the centre (measured at the far edge), at the depth y. */
  const px = (u: number, y: number) => VX + u * deep(y);

  // ---- the sky: ruled, the lines thinning toward the city's light -----------------------------
  let rules = "";
  let ry = Y0 + 2.5;
  for (const [to, w, op] of [[104, 1.5, 0.44], [160, 1.3, 0.36], [214, 1.1, 0.28], [262, 0.9, 0.2], [306, 0.8, 0.13], [346, 0.7, 0.07]]) {
    let d = "";
    for (; ry < to; ry += 5) d += `M${X0} ${n1(ry)}H${X1}`;
    rules += `<path d="${d}" fill="none" stroke="${skyInk}" stroke-width="${w}" opacity="${op}"/>`;
  }

  // ---- the string of lights: a wire from edge to edge, a lamp hung every so often --------------
  const WA: Pt = [X0 - 8, 110];
  const WQ: Pt = [W / 2, 236];
  const WB: Pt = [X1 + 8, 104];
  const wire = curveOf(quad(WA, WQ, WB, 60));
  const wireY = (x: number) => {
    const t = (x - WA[0]) / (WB[0] - WA[0]);
    return (1 - t) * (1 - t) * WA[1] + 2 * t * (1 - t) * WQ[1] + t * t * WB[1];
  };
  const LAMPS = 23; // a lamp at each 23rd of the wire: the water tower's finial stands between two
  // Each lamp HANGS FROM THE WIRE and follows it (the owner, 2026-12-05: the bulbs "don't meet the
  // wire" and "are all completely horizontal, rather than tracking the arc of the wire"). It is
  // drawn in the wire's own frame at its place: `along` the wire and `down`, square to it. The
  // socket's top is on the wire's centre line, so the wire runs into it, and the bulb hangs below
  // it on the same square line. The glint stays where it was on the bulb: it is the light's, not
  // the bulb's, so it does not turn with it.
  const SOCKET = 5.4; // the socket's length, square to the wire
  const BULB = 5.8; // the bulb's radius
  const HANG = SOCKET + BULB - 0.2; // from the wire's centre line to the bulb's centre
  let halos = "";
  let lamps = "";
  let caps = "";
  let glints = "";
  for (let i = 1; i < LAMPS; i++) {
    const q = at(wire, (i / LAMPS) * wire.len);
    const down: Pt = [-q.ty, q.tx]; // square to the wire, toward the ground
    /** A point `a` units along the wire and `d` units down from it. */
    const lp = (a: number, d: number) => `${n1(q.x + a * q.tx + d * down[0])} ${n1(q.y + a * q.ty + d * down[1])}`;
    const bx = q.x + HANG * down[0];
    const by = q.y + HANG * down[1];
    halos += `<circle cx="${n1(bx)}" cy="${n1(by)}" r="15.5" fill="url(#bg)"/>`;
    caps += `M${lp(-2.6, 0)}L${lp(2.6, 0)}L${lp(2.6, SOCKET)}L${lp(-2.6, SOCKET)}Z`;
    lamps += dot(n1(bx), n1(by), BULB);
    glints += `M${n1(bx - 2.8)} ${n1(by - 1.5)}a3.2 3.2 0 0 1 2.6 -2.4`;
  }
  const lights = `${halos}<path d="${pathD(wire.p)}" fill="none" stroke="${ink}" stroke-width="1.8"/><path d="${pathD(wire.p.map(([x, y]) => [x, y - 1.3] as Pt))}" fill="none" stroke="${cream}" stroke-width="0.7" opacity="0.45"/>
    <path d="${caps}" fill="${goldDeep}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/><path d="${lamps}" fill="#fff4cf" stroke="${ink}" stroke-width="1.3"/><path d="${glints}" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/>`;

  // ---- the moon (two arcs, as Outer Space draws its moon) and the stars ------------------------
  const MX = 938;
  const MY = 92;
  const md = "M0 -39A39 39 0 1 0 27.6 27.6A36.5 36.5 0 1 1 0 -39Z";
  const moon = `<circle cx="${MX}" cy="${MY}" r="96" fill="url(#mg)"/><g transform="translate(${MX} ${MY})"><path d="${md}" fill="${cream}" stroke="${cream}" stroke-width="1.6" stroke-linejoin="round"/><path d="${md}" fill="url(#mh)"/></g>`;
  const r = rng(29);
  let far = "";
  let nearDots = "";
  // The large stars are placed by hand, all above the wire ([x, y, size, 1 for a gold one]); the
  // small ones are drawn by lot.
  const BIG = [[246, 112, 11, 0], [122, 80, 6.5, 1], [386, 138, 5.5, 0], [470, 94, 7, 0], [562, 124, 6, 1], [812, 88, 7.5, 1], [706, 114, 5, 0], [1058, 100, 8.5, 0]];
  const big = BIG.map(([x, y, k, g]) => star(x, y, k, g ? gold : cream)).join("");
  for (let k = 0; k < 130; k++) {
    const x = X0 + 14 + r() * (WIN.w - 28);
    const y = Y0 + 9 + r() * 205;
    const v = r();
    const size = r();
    if (r() < (y - Y0) / 250) continue; // fewer toward the city's light
    if (Math.hypot(x - MX, y - MY) < 60) continue;
    if (Math.abs(y - wireY(x) - 9) < 24) continue;
    if (BIG.some(([bx, by]) => Math.hypot(x - bx, y - by) < 16)) continue;
    if ((x < 134 && y > 128) || (x < 192 && y > 224) || (x > 1024 && y > 130)) continue;
    if (v > 0.45) nearDots += dot(x, y, n1(1.2 + size * 0.9));
    else far += dot(x, y, n1(0.8 + size * 0.6));
  }
  const stars = `<path d="${far}" fill="${cream}" opacity="0.55"/><path d="${nearDots}" fill="${cream}" opacity="0.9"/>${big}`;

  // ---- the skyline ------------------------------------------------------------------------------
  /** A run of roofs as one shape: [from, to, top], each starting where the last ended. */
  const roofs = (steps: number[][], base: number) => `M${steps[0][0]} ${base}${steps.map(([, b, t]) => `V${t}H${b}`).join("")}V${base}Z`;
  // The far city, behind the word: tone only. Its roofs show in the band above the letters.
  const farSteps = [[150, 210, 300], [210, 262, 276], [262, 300, 292], [300, 356, 262], [356, 398, 284], [398, 452, 252], [452, 500, 272], [500, 548, 290], [548, 612, 258], [612, 650, 280], [650, 706, 266], [706, 752, 288], [752, 806, 254], [806, 850, 278], [850, 906, 264], [906, 960, 286], [960, 1010, 270], [1010, 1060, 296]];
  /** A small water tank on a far roof: a silhouette, no more. */
  const tank = (x: number, base: number, k: number) =>
    `M${n1(x - 7 * k)} ${base}V${n1(base - 5 * k)}H${n1(x - 8 * k)}V${n1(base - 17 * k)}L${n1(x)} ${n1(base - 24 * k)}L${n1(x + 8 * k)} ${n1(base - 17 * k)}V${n1(base - 5 * k)}H${n1(x + 7 * k)}V${base}H${n1(x + 5 * k)}V${n1(base - 5 * k)}H${n1(x - 5 * k)}V${base}Z`;
  const farBits = `M412 252V242H438V252ZM423 242V228H427V242Z${tank(582, 258, 1)}M764 254V245H794V254ZM778 245V230H780V245Z${tank(880, 264, 0.9)}M318 262V254H328V262ZM668 266V257H676V266ZM984 270V260H992V270ZM617 280A14 14 0 0 1 645 280ZM629 267V259H633V267ZM817 278L828 248L839 278Z`;
  const farCity = `<path d="${roofs(farSteps, PT + 4)}${farBits}" fill="#7b89a8" opacity="0.6"/>`;
  // The middle city, toward the two sides: a step darker, ruled, its windows unlit.
  const midL = [[178, 236, 268], [236, 282, 296], [282, 326, 282], [326, 372, 306]];
  const midR = [[832, 884, 302], [884, 930, 280], [930, 980, 298], [980, 1026, 268]];
  const midBits = `${tank(212, 268, 1.1)}M298 282V272H312V282Z${tank(1004, 268, 1.1)}M898 280V270H912V280ZM905 270V256H907V270Z`;
  const midCity = `<path d="${roofs(midL, PT + 4)}${tank(212, 268, 1.1)}M298 282V272H312V282Z" fill="url(#ml)"/><path d="${roofs(midR, PT + 4)}${tank(1004, 268, 1.1)}M898 280V270H912V280ZM905 270V256H907V270Z" fill="url(#mr)"/>
    <path d="${roofs(midL, PT + 4)}${roofs(midR, PT + 4)}${midBits}" fill="url(#mv)"/>
    <path d="M178 268H236M236 296H282M282 282H326M930 298H980M884 280H930M980 268H1026" fill="none" stroke="${cream}" stroke-width="1" opacity="0.28"/>
    <path d="M190 284h6v9h-6ZM204 284h6v9h-6ZM218 284h6v9h-6ZM190 306h6v9h-6ZM204 306h6v9h-6ZM218 306h6v9h-6ZM190 328h6v9h-6ZM204 328h6v9h-6ZM218 328h6v9h-6ZM190 350h6v9h-6ZM204 350h6v9h-6ZM218 350h6v9h-6ZM990 284h6v9h-6ZM1004 284h6v9h-6ZM990 306h6v9h-6ZM1004 306h6v9h-6ZM990 328h6v9h-6ZM1004 328h6v9h-6ZM990 350h6v9h-6ZM1004 350h6v9h-6Z" fill="${ink}" opacity="0.2"/>`;

  /** Windows in a grid; which are lit is drawn by lot. The top row's windows have round heads. */
  const panes = (cols: number[], rows: number[], w: number, h: number, share: number) => {
    let lit = "";
    let dim = "";
    let dark = "";
    let bars = "";
    let sills = "";
    for (const y of rows)
      for (const x of cols) {
        const box = y === rows[0] ? `M${n1(x)} ${n1(y + h)}V${n1(y + w / 2 - 2)}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${n1(y + h)}Z` : `M${n1(x)} ${n1(y)}h${w}v${h}h${-w}Z`;
        const v = r();
        if (v < share) lit += box;
        else if (v < share + 0.14) dim += box;
        else dark += box;
        if (v < share + 0.14) bars += y === rows[0] ? `M${n1(x + w / 2)} ${n1(y - 2)}V${n1(y + h)}M${n1(x)} ${n1(y + h * 0.45)}h${w}` : `M${n1(x + w / 2)} ${n1(y)}v${h}M${n1(x)} ${n1(y + h * 0.45)}h${w}`;
        sills += `M${n1(x - 1.5)} ${n1(y + h + 1.4)}h${w + 3}`;
      }
    return `<path d="${dark}" fill="${ink}" opacity="0.6"/><path d="${dim}" fill="${gold}" opacity="0.85"/><path d="${lit}" fill="${goldLite}"/><path d="${lit}${dim}${dark}" fill="none" stroke="${ink}" stroke-width="1"/>
      <path d="${bars}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.7"/><path d="${sills}" fill="none" stroke="${cream}" stroke-width="1" opacity="0.3"/>`;
  };
  /**
   * A near building: its front (in shadow, where the lit windows are) from xa to xb, and its side
   * face, `ret` wide, on the side toward the picture's centre and the light. A roof above the eye's
   * height runs DOWN toward the vanishing point. Its cornice: a slab, and a row of dentils under it.
   */
  const block = (xa: number, xb: number, top: number, ret: number, side: 1 | -1, front = wall, lit = wallLit) => {
    const xe = side > 0 ? xb : xa;
    const xf = xe + side * ret;
    const drop = ((VY - top) * ret) / Math.abs(VX - xe);
    const base = PT + 6;
    const face = `M${xa} ${top}H${xb}V${base}H${xa}Z`;
    const flank = `M${xe} ${top}L${xf} ${n1(top + drop)}V${base}H${xe}Z`;
    let teeth = "";
    for (let x = xa + 2; x < xb - 1; x += 6.5) teeth += `M${n1(x)} ${top + 6.5}v4`;
    return `<path d="${face}" fill="${front}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/><path d="${face}" fill="url(#bf)"/><path d="${face}" fill="url(#bc)"/><path d="${flank}" fill="${lit}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/><path d="${flank}" fill="url(#bl)"/>
      <path d="M${xe} ${top}V${base}" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.75"/>
      <path d="M${xa - (side > 0 ? 3 : 0)} ${top - 3}H${xb + (side > 0 ? 0 : 3)}V${top + 5}H${xa - (side > 0 ? 3 : 0)}Z" fill="${mix(lit, cream, 0.12)}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M${xe} ${top - 3}L${xf + side * 2.5} ${n1(top + drop - 3)}V${n1(top + drop + 5)}L${xe} ${top + 5}Z" fill="${mix(lit, cream, 0.3)}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="${teeth}" fill="none" stroke="${cream}" stroke-width="1.8" opacity="0.42"/><path d="M${xa} ${top + 13}H${xb}" fill="none" stroke="${cream}" stroke-width="0.9" opacity="0.3"/>
      <path d="M${side > 0 ? xa - 3 : xb + 3} ${top - 3}H${xe}L${xf + side * 2.5} ${n1(top + drop - 3)}" fill="none" stroke="${cream}" stroke-width="1.1" opacity="0.55"/>`;
  };
  // The left side: a tall house with a tank on its roof and a fire escape down its front, and a
  // lower house beside it with a gilded weathervane.
  const houseB = `${block(128, 168, 246, 9, 1, mix(wall, skyLow, 0.14), mix(wallLit, skyLow, 0.2))}${panes([135, 152], [265, 290, 315, 340], 9, 13, 0.34)}
    <path d="M148 243V199M139 224H157" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M134 207H158M158 202.5L167 207L158 211.5ZM134 207L129 201.5H136L140 207L136 212.5H129Z" fill="${gold}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="148" cy="217" r="3" fill="${gold}" stroke="${ink}" stroke-width="1.1"/><circle cx="139" cy="224" r="1.6" fill="${ink}"/><circle cx="157" cy="224" r="1.6" fill="${ink}"/>`;
  // The tall house's fire escape: a landing under the windows of two columns, its rail, and a stair
  // down to the next landing's floor (not its rail: the rail is open bars, so the stair is seen to
  // reach the floor). Drawn in the pale line: ink is lost on a dark wall.
  let escape = "";
  for (const y of [229, 254, 279, 304, 329]) {
    escape += `M64 ${y + 16.5}H100M64 ${y + 9}H100M64 ${y + 9}v7.5M100 ${y + 9}v7.5M73 ${y + 9}v7.5M82 ${y + 9}v7.5M91 ${y + 9}v7.5`;
    if (y < 329) escape += `M66 ${y + 16.5}L86 ${y + 41.5}M70 ${y + 16.5}L90 ${y + 41.5}`;
  }
  const houseA = `<path d="${tank(70, 181, 1.5)}M90 181V160H99V181Z" fill="${wall}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/><path d="M58 164H82M58 170H82" fill="none" stroke="${cream}" stroke-width="0.9" opacity="0.4"/>
    ${block(X0 - 4, 104, 184, 22, 1)}${panes([50, 68, 86], [204, 229, 254, 279, 304, 329], 10, 14, 0.42)}
    <path d="M111 212v10M118 213v10M111 262v10M118 263v10M111 312v10M118 313v10" fill="none" stroke="${ink}" stroke-width="2.6" opacity="0.55"/>
    <path d="${escape}" fill="none" stroke="${cream}" stroke-width="1" opacity="0.5" stroke-linecap="round"/>`;

  // The right side: a lower house, and the water tower on its roof, against the sky.
  const TX = 1092;
  const roofY = 300;
  const tb = roofY - 38; // the tank's foot
  const tt = tb - 68; // and its top, under the eave
  const hw = 50;
  const apex = tt - 42;
  const ew = hw + 9; // the eave
  let stavesLit = "";
  let stavesDark = "";
  for (const deg of [-72, -58, -45, -33, -22, -11, 0, 11, 22, 33, 45, 58, 72]) {
    const a = (deg * Math.PI) / 180;
    const line = `M${n1(TX + hw * Math.sin(a))} ${tt + 3}V${n1(tb + 5 * Math.cos(a))}`;
    if (deg < -5) stavesLit += line;
    else stavesDark += line;
  }
  let hoops = "";
  let hoopsLit = "";
  for (const y of [tt + 13, tt + 31, tt + 49, tb - 5]) {
    hoops += pathD(arc(TX, y, hw, 5, 180, 0, 24));
    hoopsLit += pathD(arc(TX, y - 1.2, hw - 1, 5, 172, 104, 12));
  }
  let seamsLit = "";
  let seamsDark = "";
  for (const deg of [-62, -40, -20, 0, 20, 40, 62]) {
    const a = (deg * Math.PI) / 180;
    const line = `M${TX} ${apex}L${n1(TX + ew * Math.sin(a))} ${n1(tt + 6 * Math.cos(a))}`;
    if (deg < 0) seamsLit += line;
    else seamsDark += line;
  }
  const body = `M${TX - hw} ${tt}V${tb}A${hw} 5 0 0 0 ${TX + hw} ${tb}V${tt}Z`;
  const cone = `M${TX - ew} ${tt}L${TX} ${apex}L${TX + ew} ${tt}A${ew} 6 0 0 1 ${TX - ew} ${tt}Z`;
  const legs = `M${TX - 40} ${tb + 9}L${TX - 46} ${roofY}M${TX + 40} ${tb + 9}L${TX + 46} ${roofY}`;
  const braces = `M${TX - 41} ${tb + 12}L${TX + 45} ${roofY - 3}M${TX + 41} ${tb + 12}L${TX - 45} ${roofY - 3}M${TX - 43} ${tb + 24}H${TX + 43}M${TX - 14} ${tb + 9}V${roofY}M${TX + 14} ${tb + 9}V${roofY}`;
  let rungs = "";
  for (let y = tt + 8; y < roofY - 2; y += 6.5) rungs += `M${TX + 21} ${n1(y)}h8`;
  const tower = `<path d="${braces}" fill="none" stroke="${ink}" stroke-width="1.5"/><path d="${legs}" fill="none" stroke="${ink}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="${body}" fill="#5c4c50" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/><path d="${body}" fill="url(#tl)"/>
    <path d="M${TX + 8} ${tt}H${TX + hw}V${tb}A${hw} 5 0 0 1 ${TX + 8} ${tb + 4.9}Z" fill="url(#th)"/>
    <path d="${stavesDark}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.6"/><path d="${stavesLit}" fill="none" stroke="${cream}" stroke-width="1" opacity="0.5"/>
    <path d="${hoops}" fill="none" stroke="${ink}" stroke-width="2.6"/><path d="${hoopsLit}" fill="none" stroke="${cream}" stroke-width="1" opacity="0.75"/>
    <path d="M${TX + 21} ${tt + 4}V${roofY - 1}M${TX + 29} ${tt + 4}V${roofY - 1}${rungs}" fill="none" stroke="${cream}" stroke-width="1" opacity="0.6"/>
    <rect x="${TX - hw - 6}" y="${tb + 4}" width="${hw * 2 + 12}" height="6" fill="${mix(wall, ink, 0.3)}" stroke="${ink}" stroke-width="1.6"/><path d="M${TX - hw - 5} ${tb + 4.6}H${TX - 4}" fill="none" stroke="${cream}" stroke-width="1" opacity="0.6"/>
    <path d="${cone}" fill="#4c5677" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/><path d="M${TX} ${apex}L${TX + ew} ${tt}A${ew} 6 0 0 1 ${TX + 6} ${tt + 6}Z" fill="url(#th)"/>
    <path d="${seamsDark}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.6"/><path d="${seamsLit}" fill="none" stroke="${cream}" stroke-width="1" opacity="0.6"/>
    <path d="M${TX - ew + 2} ${tt - 0.6}L${TX - 1} ${apex + 1.6}" fill="none" stroke="${cream}" stroke-width="1.4" opacity="0.8" stroke-linecap="round"/>
    <path d="M${TX} ${apex}v-8" fill="none" stroke="${ink}" stroke-width="2"/><circle cx="${TX}" cy="${apex - 10}" r="3" fill="${gold}" stroke="${ink}" stroke-width="1.2"/>`;
  const houseR = `${block(1040, X1 + 4, roofY, 20, -1)}${panes([1054, 1076, 1098, 1120, 1142], [319, 346], 10, 14, 0.46)}`;

  // ---- the parapet: a low wall, calm behind the word ----------------------------------------------
  // Its brick joints are drawn at the picture's two sides and fade to plain tone behind the word.
  const joints = ["", "", ""];
  const band = (x: number) => {
    const d = Math.abs(x - VX);
    return d > 470 ? 0 : d > 400 ? 1 : d > 330 ? 2 : -1;
  };
  for (let row = 0; row < 2; row++)
    for (let x = X0 - 10 + (row ? 13 : 0); x < X1; x += 26) {
      const g = band(x);
      if (g >= 0) joints[g] += `M${n1(x)} ${PC + row * 9}v9`;
    }
  for (let x = X0 + 30; x < X1; x += 84) {
    const g = band(x);
    if (g >= 0) joints[g] += `M${n1(x)} ${PT + 5}V${PC}`;
  }
  joints[0] += `M${X0} ${PC + 9}H130M1070 ${PC + 9}H${X1}`;
  joints[1] += `M130 ${PC + 9}H200M1000 ${PC + 9}H1070`;
  joints[2] += `M200 ${PC + 9}H270M930 ${PC + 9}H1000`;
  const parapet = `<rect x="${X0}" y="${PC}" width="${WIN.w}" height="${PF - PC}" fill="${brick}"/><rect x="${X0}" y="${PC}" width="${WIN.w}" height="${PF - PC}" fill="url(#bk)"/>
    ${joints.map((d, i) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="${[0.5, 0.3, 0.14][i]}"/>`).join("")}
    <rect x="${X0}" y="${PT}" width="${WIN.w}" height="${PC - PT}" fill="${cope}"/><rect x="${X0}" y="${PT}" width="${WIN.w}" height="5" fill="${copeTop}"/>
    <rect x="${X0}" y="${PC}" width="${WIN.w}" height="6" fill="url(#cs)"/>
    <rect x="${X0}" y="${PT}" width="${WIN.w}" height="${PF - PT}" fill="url(#pw)"/>
    <path d="M${X0} ${PT + 5}H${X1}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.28"/><path d="M${X0} ${PC}H${X1}" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.5"/>
    <path d="M${X0} ${PT}H${X1}" fill="none" stroke="${ink}" stroke-width="2.2"/>`;

  // ---- the deck: pavers running back, ruled closer as they go --------------------------------------
  let ruled = "";
  for (let y = PF + 4; y < Y1; y += 4.4 * deep(y)) ruled += `M${X0} ${n1(y)}H${X1}`;
  const PAVE = 56;
  const rows = [PF, 430, 457, 496, 558, Y1 + 24];
  const seams = ["", "", ""]; // the far rows fade to ruled tone
  let worn = ""; // some pavers a tone deeper
  const rw = rng(87);
  for (let j = 0; j < rows.length - 1; j++) {
    const [ya, yb] = [rows[j], rows[j + 1]];
    const g = j === 0 ? 0 : j === 1 ? 1 : 2;
    for (let k = -12; k <= 12; k++) {
      const u = (k + (j % 2 ? 0.5 : 0)) * PAVE;
      if (Math.abs(px(u, ya) - VX) > WIN.w / 2 + 4) continue;
      seams[g] += `M${n1(px(u, ya))} ${ya}L${n1(px(u, yb))} ${yb}`;
      if (j > 1 && rw() < 0.3) worn += `M${n1(px(u, ya))} ${ya}L${n1(px(u + PAVE, ya))} ${ya}L${n1(px(u + PAVE, yb))} ${yb}L${n1(px(u, yb))} ${yb}Z`;
    }
    if (j) seams[g] += `M${X0} ${ya}H${X1}`;
  }
  let grit = "";
  let gritLite = "";
  const rg = rng(53);
  for (let k = 0; k < 190; k++) {
    const y = PF + 8 + Math.pow(rg(), 0.8) * (Y1 - PF - 8);
    const x = X0 + rg() * WIN.w;
    const s = n1((0.5 + rg() * 0.5) * (0.6 + 0.5 * deep(y)));
    if (rg() < 0.22) gritLite += dot(x, y, s);
    else grit += dot(x, y, s);
  }
  // The lamp light on the deck, in the deck's own perspective (the owner, 2026-12-05: "redraw in
  // perspective, as synthwave does"). It was an oval, and nothing that lies on a floor in one-point
  // perspective is a free oval: every edge of this light is LEVEL or RUNS TO (VX, VY). A level
  // gradient (`pool`) is at full strength from the deck's far edge to the foot of the parapet's
  // contact shadow (`ct`, POOL_TOP), so the deck is brightest there, and is gone by POOL_END. It is
  // laid in nested lanes whose sides are lines of the deck: an odd number of pavers from the
  // middle, so in every other row of pavers a lane's side runs along a joint (as Synthwave's lane
  // is bounded by its grid's own lines), and at the feet line every side falls BETWEEN two letters
  // (a paver there is half a letter's step), never under one. Each lane adds its own strength, so
  // the light is brightest in the middle and steps down toward the sides; the floor under each
  // letter is lit no less than the oval lit it. Two lanes would be two shapes fewer, but their
  // steps are hard.
  const POOL_TOP = PF + 16;
  const POOL_END = PF + 130;
  const POOL: [number, number][] = [[7, 0.14], [5, 0.23], [3, 0.21], [1, 0.13]]; // [half-width in pavers, strength]
  const pool = POOL.map(([k, s]) => {
    const u = k * PAVE;
    return `<path d="M${n1(px(-u, PF))} ${PF}H${n1(px(u, PF))}L${n1(px(u, POOL_END))} ${POOL_END}H${n1(px(-u, POOL_END))}Z" fill="url(#pool)" fill-opacity="${s}"/>`;
  }).join("");
  const floor = `<rect x="${X0}" y="${PF}" width="${WIN.w}" height="${Y1 - PF}" fill="${deck}"/>
    <path d="${worn}" fill="url(#pt)"/><path d="${ruled}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.2"/>
    ${seams.map((d, i) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="1.4" opacity="${[0.16, 0.28, 0.46][i]}"/>`).join("")}
    <path d="${grit}" fill="${ink}" opacity="0.3"/><path d="${gritLite}" fill="${cream}" opacity="0.4"/>
    <rect x="${X0}" y="${PF}" width="${WIN.w}" height="16" fill="url(#ct)"/>
    ${pool}
    <path d="M${X0} ${PF}H${X1}" fill="none" stroke="${ink}" stroke-width="2.2"/>`;

  // ---- the vent: a tin stack under a cap with a hollow curve, at the deck's left ----------------
  const vx = 112;
  const vb = 552;
  const pw = 18;
  const vt = vb - 88; // the stack's mouth
  const cy = vt - 9; // the cap's rim
  const cw = 37;
  const ca = cy - 29; // the cap's point
  const rad = (deg: number) => (deg * Math.PI) / 180;
  let flutes = "";
  for (const deg of [-74, -60, -46, -30]) flutes += `M${n1(vx + pw * Math.sin(rad(deg)))} ${vt + 4}V${n1(vb - 10 + 5 * Math.cos(rad(deg)))}`;
  let capSeams = "";
  for (const deg of [-58, -30, 0, 30, 58]) capSeams += `M${vx} ${ca}Q${n1(vx + cw * 0.4 * Math.sin(rad(deg)))} ${n1(cy - 8 + 3 * Math.cos(rad(deg)))} ${n1(vx + cw * Math.sin(rad(deg)))} ${n1(cy + 6.5 * Math.cos(rad(deg)))}`;
  const stack = `M${vx - pw} ${vt}V${vb - 10}A${pw} 5 0 0 0 ${vx + pw} ${vb - 10}V${vt}Z`;
  const cap = `M${vx - cw} ${cy}Q${n1(vx - cw * 0.4)} ${cy - 8} ${vx} ${ca}Q${n1(vx + cw * 0.4)} ${cy - 8} ${vx + cw} ${cy}A${cw} 6.5 0 0 1 ${vx - cw} ${cy}Z`;
  const skirt = `M${vx - pw - 14} ${vb + 3}Q${vx} ${vb + 16} ${vx + pw + 14} ${vb + 3}Q${vx + pw + 3} ${vb - 4} ${vx + pw} ${vb - 14}H${vx - pw}Q${vx - pw - 3} ${vb - 4} ${vx - pw - 14} ${vb + 3}Z`;
  const vent = `<ellipse cx="${vx - 40}" cy="${vb + 5}" rx="60" ry="8.5" fill="${ink}" opacity="0.16"/><ellipse cx="${vx - 40}" cy="${vb + 5}" rx="60" ry="8.5" fill="url(#sh)"/>
    <path d="${skirt}" fill="${mix(tin, ink, 0.25)}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="${stack}" fill="${tin}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/><path d="M${vx - pw} ${vt}V${vb - 10}A${pw} 5 0 0 0 ${vx - 3} ${vb - 5.1}V${vt}Z" fill="url(#vh)"/>
    <path d="${flutes}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.5"/><path d="M${vx + 8} ${vt + 6}V${vb - 9}" fill="none" stroke="#ffffff" stroke-width="2.6" opacity="0.5" stroke-linecap="round"/>
    <path d="${pathD(arc(vx, vt + 29, pw, 5, 180, 0, 16))}${pathD(arc(vx, vt + 58, pw, 5, 180, 0, 16))}" fill="none" stroke="${ink}" stroke-width="1.4" opacity="0.75"/>
    ${beadsAlong(curveOf(arc(vx, vt + 32.4, pw - 1, 5, 168, 12, 16)), 5.6, 0.9, ink, 0.6)}${beadsAlong(curveOf(arc(vx, vt + 61.4, pw - 1, 5, 168, 12, 16)), 5.6, 0.9, ink, 0.6)}
    <ellipse cx="${vx}" cy="${vt}" rx="${pw}" ry="5" fill="${mix(ink, tin, 0.2)}" stroke="${ink}" stroke-width="2"/>
    <path d="M${vx - 14} ${vt}V${cy}M${vx} ${vt + 4}V${cy}M${vx + 14} ${vt}V${cy}" fill="none" stroke="${ink}" stroke-width="2"/>
    <path d="${cap}" fill="${tin}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/><path d="M${vx - cw} ${cy}Q${n1(vx - cw * 0.4)} ${cy - 8} ${vx} ${ca}L${vx - 5} ${cy + 6.4}A${cw} 6.5 0 0 1 ${vx - cw} ${cy}Z" fill="url(#vh)"/>
    <path d="${capSeams}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.55"/>${beadsAlong(curveOf(arc(vx, cy - 2.4, cw - 3.5, 6, 166, 14, 24)), 5.4, 0.9, ink, 0.55)}
    <path d="M${vx + 6} ${ca + 6}Q${n1(vx + cw * 0.36)} ${cy - 9} ${vx + cw - 9} ${cy - 1.5}" fill="none" stroke="#ffffff" stroke-width="1.6" opacity="0.55" stroke-linecap="round"/>
    <circle cx="${vx}" cy="${ca - 1.5}" r="3.2" fill="${tin}" stroke="${ink}" stroke-width="1.5"/>`;

  // ---- the roof hatch: a curb and its lid, at the deck's right, on the deck's own lines ----------
  const [yn, yf] = [590, 548]; // its near and far edges on the deck
  const [ua, ub] = [158, 204]; // and its two sides, from the centre
  const hh = 13; // the curb's height
  const g = (u: number, y: number, up = 0): Pt => [n1(px(u, y)), n1(y - up * deep(y))];
  const [A, B, C, D] = [g(ua, yn), g(ub, yn), g(ua, yf), g(ub, yf)];
  const [A1, B1, C1, D1] = [g(ua, yn, hh), g(ub, yn, hh), g(ua, yf, hh), g(ub, yf, hh)];
  /** A point on the lid: a from its left to its right, b from its near edge to its far one. */
  const lid = (a: number, b: number, up = 0): Pt => {
    const y = yn + (yf - yn) * b;
    return g(ua + (ub - ua) * a, y, hh + up);
  };
  const move = (p: Pt, dx: number, dy: number): Pt => [n1(p[0] + dx), n1(p[1] + dy)];
  const P = (...q: Pt[]) => q.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");
  // the lid's tread: two sets of lines crossing, kept inside its panel
  let tread = "";
  for (const lean of [0.3, -0.3])
    for (let k = -3; k <= 13; k++) {
      const a0 = k / 10 - (lean > 0 ? 0 : -0.3) - 0.15;
      const t0 = Math.max(0, lean > 0 ? (0.09 - a0) / lean : (0.91 - a0) / lean);
      const t1 = Math.min(1, lean > 0 ? (0.91 - a0) / lean : (0.09 - a0) / lean);
      if (t1 - t0 < 0.08) continue;
      tread += P(lid(a0 + lean * t0, 0.13 + 0.74 * t0), lid(a0 + lean * t1, 0.13 + 0.74 * t1));
    }
  const pull = lid(0.5, 0.3);
  const hatchBox = `<path d="${P(B, D, move(D, 34, 4), move(B, 44, 7), move(A, 6, 7))}Z" fill="${ink}" opacity="0.16"/><path d="${P(B, D, move(D, 34, 4), move(B, 44, 7), move(A, 6, 7))}Z" fill="url(#sh)"/>
    <path d="${P(A, C, C1, A1)}Z" fill="${mix(tin, deck, 0.25)}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="${P(A, B, B1, A1)}Z" fill="${mix(tin, ink, 0.3)}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/><path d="${P(A, B, B1, A1)}Z" fill="url(#vh)"/>
    <path d="${P(lid(-0.03, -0.05), lid(1.03, -0.05), lid(1.03, 1.04), lid(-0.03, 1.04))}Z" fill="${tin}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="${P(lid(-0.03, -0.05, -0.5), move(lid(-0.03, -0.05), 0, 4.5), move(lid(1.03, -0.05), 0, 4.5), lid(1.03, -0.05, -0.5))}Z" fill="${mix(tin, ink, 0.18)}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="${P(lid(0.07, 0.1), lid(0.93, 0.1), lid(0.93, 0.9), lid(0.07, 0.9))}Z" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.6"/>
    <path d="${tread}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.3"/>
    <path d="${[[0.035, 0.04], [0.965, 0.04], [0.035, 0.94], [0.965, 0.94], [0.5, 0.04], [0.5, 0.94]].map(([a, b]) => dot(lid(a, b)[0], lid(a, b)[1], 1.5)).join("")}" fill="${ink}" opacity="0.7"/>
    <ellipse cx="${pull[0]}" cy="${pull[1]}" rx="17" ry="7" fill="${tin}" stroke="${ink}" stroke-width="1.2"/>
    <ellipse cx="${pull[0]}" cy="${n1(pull[1] + 0.6)}" rx="10.5" ry="4.2" fill="none" stroke="${ink}" stroke-width="2.6"/><path d="M${n1(pull[0] - 3.5)} ${n1(pull[1] - 4.6)}h7" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>
    <path d="${P(lid(0.2, 0.97), lid(0.3, 0.97))}${P(lid(0.7, 0.97), lid(0.8, 0.97))}" fill="none" stroke="${ink}" stroke-width="4.2" stroke-linecap="round"/>
    <path d="${P(lid(0.0, 0.0), lid(0.0, 0.98))}" fill="none" stroke="#ffffff" stroke-width="1.4" opacity="0.55"/>`;

  return `<defs>${clip("w")}
    ${hatch("mh", -40, 4, skyTop, 1.1, 0.42)}${hatch("bf", 0, 4, ink, 1, 0.36)}${hatch("bl", 90, 4.5, cream, 0.9, 0.2)}${hatch("mv", 90, 5, ink, 1, 0.2)}${hatch("bc", 0, 8, cream, 0.8, 0.1)}${hatch("th", 62, 3.6, ink, 1.1, 0.5)}${hatch("vh", 58, 3.4, ink, 1, 0.42)}${hatch("sh", 0, 3.2, ink, 1.3, 0.42)}${hatch("bk", 0, 3, ink, 0.8, 0.14)}${hatch("pt", 28, 5, ink, 1, 0.13)}
    <linearGradient id="sky" gradientUnits="userSpaceOnUse" x1="0" y1="${Y0}" x2="0" y2="${PT}"><stop offset="0" stop-color="${skyTop}"/><stop offset="0.5" stop-color="${mix(skyTop, skyLow, 0.42)}"/><stop offset="1" stop-color="${skyLow}"/></linearGradient>
    ${lightPool("haze", VX, 366, 600, 210, glow, 0.6)}${lightPool("hz2", VX, PT + 4, 500, 120, glow, 0.3)}
    ${lightPool("pw", VX, PT + 16, 600, 60, glow, 0.3)}<linearGradient id="pool" gradientUnits="userSpaceOnUse" x1="0" y1="${POOL_TOP}" x2="0" y2="${POOL_END}"><stop offset="0" stop-color="${glow}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></linearGradient>
    <radialGradient id="mg"><stop offset="0.3" stop-color="${cream}" stop-opacity="0.3"/><stop offset="1" stop-color="${cream}" stop-opacity="0"/></radialGradient>
    <radialGradient id="bg"><stop offset="0" stop-color="#ffefb8" stop-opacity="0.8"/><stop offset="0.4" stop-color="#ffefb8" stop-opacity="0.34"/><stop offset="1" stop-color="#ffefb8" stop-opacity="0"/></radialGradient>
    <linearGradient id="ml" gradientUnits="userSpaceOnUse" x1="178" y1="0" x2="372" y2="0"><stop offset="0" stop-color="#4f5e86"/><stop offset="1" stop-color="#7584a6" stop-opacity="0.75"/></linearGradient>
    <linearGradient id="mr" gradientUnits="userSpaceOnUse" x1="1026" y1="0" x2="832" y2="0"><stop offset="0" stop-color="#4f5e86"/><stop offset="1" stop-color="#7584a6" stop-opacity="0.75"/></linearGradient>
    <linearGradient id="tl" gradientUnits="userSpaceOnUse" x1="${TX - hw}" y1="0" x2="${TX + hw}" y2="0"><stop offset="0" stop-color="${cream}" stop-opacity="0.3"/><stop offset="0.45" stop-color="${cream}" stop-opacity="0"/></linearGradient>
    <linearGradient id="cs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.3"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <linearGradient id="ct" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.2"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <radialGradient id="edge" cx="0.5" cy="0.56" r="0.78"><stop offset="0.6" stop-color="#0b1024" stop-opacity="0"/><stop offset="1" stop-color="#0b1024" stop-opacity="0.2"/></radialGradient></defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${PT - Y0 + 8}" fill="url(#sky)"/>
    ${rules}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${PT - Y0 + 8}" fill="url(#haze)"/>
    ${stars}${moon}
    ${farCity}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${PT - Y0 + 8}" fill="url(#hz2)"/>
    ${midCity}
    ${houseB}${houseA}${houseR}${tower}
    ${lights}
    ${parapet}
    ${floor}
    ${vent}${hatchBox}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#edge)"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.05"/>
  </g>`;
}
