/**
 * The Stage, drawn again on its own geometry (the owner, 2026-11-28: "the proportions on the stage
 * and all that are really good but it still looks relatively inelegant. The tassels on the things
 * holding back the curtains are just squares basically"). Every outline is where the first Stage
 * had it: the valance's five swags, the two curtains, the tie-backs' height, the boards' far edge,
 * the footlights. What changed is how each thing is drawn.
 *
 * This is the fourth version, the one he locked. The three before it are not kept; what he said of
 * each is, because it says why the drawing is as it is:
 *
 * Version 2 (the owner's notes on version 1, 2026-11-28):
 * - "The lines with the nails and the floorboards: I don't like that as much as the other version.
 *   I like the fact that the floorboards are staggered. It's not just straight lines across but I
 *   think the stagger could be a pattern." So: no nails, and the boards' ends fall in a pattern,
 *   every other board butted on every other row, as a floor is laid.
 * - "The strip across the top, that's right above the stage curtains ... that golden strip you can
 *   get rid of and just make it so that the top of the cards starts with those red curtains. It
 *   makes it kind of feel a little bit imbalanced." So: no cornice.
 * - "the spotlight thing should be fanned out just a little bit wider."
 *
 * Version 3 (his note on version 2): "the one thing the stage is missing now is the faint spotlight
 * oval on the floor under the letters... I miss that". The first Stage had it (an oval 760 units
 * across); version 1 had turned it into a soft pool with no edge. It came back as an oval, sized to
 * the wider beam, over a fainter pool.
 *
 * Version 4 (his note on version 3): "can we see the light on the floor on stage as lines rather
 * than a filled oval? similar to the shadows". The oval is ruled: pale lines in the oval's shape,
 * heavier toward its middle, as the shadow under each letter is ruled in ink (tileShapes,
 * SHADOW_LINES). The lines lie between the boards' own ruled tone (which runs every 6 units), so
 * light and dark alternate and neither covers the other.
 */
import { hatch, n1 } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { X0, X1, Y0, Y1, clip, lightPool } from "../faceParts";
import { bandD, beadReel, beadsAlong, between, boss, cubic, curveOf, fringeD, join, offset, pathD, quad, raysD, rope, tassel, ticksD, type Curve, type Pt } from "../kit";

const W = 1200;

export function stage(): string {
  const ink = "#33211f";
  const red = "#a9564f";
  const redDeep = "#8a4742";
  const redLite = "#c98278";
  const gold = "#c9a65c";
  const goldDeep = "#a8853f";
  const goldLite = "#ecd9a0";
  const back = "#4c6072";
  const G = { gold, deep: goldDeep, lite: goldLite, ink };
  const yf = FEET_Y - 44;
  // the beam: how wide it is where it leaves the top, and where it meets the floor
  const [top, foot] = [84, 425];
  // The light on the floor, ruled (version 4): sixteen lines, each the oval's width at its height.
  let ruled = "";
  const [cy, rx, ry] = [FEET_Y + 9, 468, 52];
  for (let i = -8; i < 8; i++) {
    const dy = 3 + 6 * i;
    const f = Math.sqrt(1 - (dy / ry) ** 2);
    ruled += `<path d="M${n1(W / 2 - rx * f)} ${cy + dy}H${n1(W / 2 + rx * f)}" stroke-width="${n1(1.1 + 1.2 * f * f)}"/>`;
  }
  ruled = `<g fill="none" stroke="#fff6d6" stroke-linecap="round" opacity="0.6">${ruled}</g>`;

  // The valance: five swags, each with its folds drawn as hanging curves, a braid along its foot,
  // and a bullion fringe under it. A boss and a small tassel where two swags are gathered.
  const sw = WIN.w / 5;
  let swags = "";
  for (let k = 0; k < 5; k++) {
    const a = X0 + k * sw;
    const edge = curveOf(quad([a, Y0 + 38], [a + sw / 2, Y0 + 104], [a + sw, Y0 + 38], 26));
    const foot = curveOf(edge.p.map(([x, y]) => [x, y + 11] as Pt));
    const body = `M${n1(a)} ${Y0}H${n1(a + sw)}V${Y0 + 38}Q${n1(a + sw / 2)} ${Y0 + 104} ${n1(a)} ${Y0 + 38}Z`;
    let folds = "";
    for (const [inset, sag, w, op] of [[16, 86, 1.5, 0.6], [36, 72, 1.3, 0.5], [58, 58, 1.1, 0.42], [82, 46, 1, 0.34]]) folds += `<path d="M${n1(a + inset)} ${Y0 + 35}Q${n1(a + sw / 2)} ${Y0 + sag} ${n1(a + sw - inset)} ${Y0 + 35}" fill="none" stroke="${ink}" stroke-width="${w}" opacity="${op}"/>`;
    swags += `<path d="${bandD(edge, foot)}" fill="${gold}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="${fringeD(edge, 4.4, 11)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.5"/>
      <path d="${body}" fill="${red}" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/><path d="${body}" fill="url(#vsh)"/>${folds}
      <path d="${bandD(edge, offset(edge, -7))}" fill="${gold}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>${beadsAlong(offset(edge, -3.5), 7.4, 1.25, ink, 0.6, 5)}`;
  }
  let gathers = "";
  for (let k = 1; k < 5; k++) gathers += `${tassel(X0 + k * sw, Y0 + 42, 0.5, G, 8)}${boss(X0 + k * sw, Y0 + 36, 10, gold, ink, goldLite)}`;

  // The side curtains, where they were: drawn well back, hugging the card's edges. Each is a cloth
  // now: pleats that run to the tie and fan out again below it, each with its shaded side and its
  // lit edge, and a gold braid down the leading edge.
  const kx = 0.56;
  const o = (v: number) => X0 + v * kx;
  const pinch: Pt = [o(104), 372];
  const edge = curveOf(join(cubic([o(250), Y0], [o(236), 250], [o(150), 330], pinch, 24), cubic(pinch, [o(150), 410], [o(186), 500], [o(196), Y1], 24)));
  const shape = `M${X0} ${Y0}${pathD(edge.p, "L")}H${X0}Z`;
  const pleat = (f: Curve, w: (t: number) => number) =>
    `<path d="${bandD(f, offset(f, w))}" fill="${redDeep}" opacity="0.62"/><path d="${bandD(f, offset(f, w))}" fill="url(#foldh)"/><path d="${pathD(offset(f, -3.2).p)}" fill="none" stroke="${redLite}" stroke-width="1.8" opacity="0.6"/><path d="${pathD(f.p)}" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.7"/>`;
  const upper = [[22, 34], [60, 48], [98, 60], [136, 72], [174, 84], [214, 95]].map(([t, m]) => curveOf(cubic([o(t), Y0], [o(t - 2), 200], [o(m + (t - m) * 0.3), 308], [o(m), 364], 22)));
  const lower = [[30, 24], [46, 62], [62, 100], [78, 138], [93, 172]].map(([s, b]) => curveOf(cubic([o(s), 386], [o(s + (b - s) * 0.45), 452], [o(b - 2), 542], [o(b), Y1], 22)));
  let cloth = "";
  upper.forEach((f, i) => {
    cloth += pleat(f, (t) => 10 - 7 * t);
    if (i) cloth += `<path d="${pathD(between(upper[i - 1], f, 0.52).p)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.24"/>`;
  });
  lower.forEach((f, i) => {
    cloth += pleat(f, (t) => 3 + 8 * t);
    if (i) cloth += `<path d="${pathD(between(lower[i - 1], f, 0.52).p)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.24"/>`;
  });
  const tie = curveOf(cubic([X0 - 4, 362], [o(40), 384], [o(84), 384], [o(112), 366], 24));
  const braid = `<path d="${bandD(offset(edge, 4), offset(edge, 13))}" fill="${gold}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>${beadsAlong(offset(edge, 8.5), 8, 1.3, ink, 0.55, 6)}`;
  const side = `<path d="${shape}" fill="${red}" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>
    <g clip-path="url(#cu)"><path d="${shape}" fill="url(#csh)"/><path d="${shape}" fill="url(#ced)"/>${cloth}${braid}
      <path d="${ticksD(tie, 8.5, 8, 9)}${ticksD(tie, 8.5, -17, 9)}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.5" stroke-linecap="round"/></g>
    <path d="${shape}" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>
    ${rope(tie, 11, gold, ink, 1.5)}${tassel(o(104), 374, 1.12, G, 16)}${boss(o(108), 368, 9.5, gold, ink, goldLite)}`;

  // The boards run to the back.
  const bx = (k: number, y: number) => W / 2 + k * (40 + (56 * (y - yf)) / (Y1 - yf));
  let boards = "";
  for (let k = -13; k <= 13; k++) boards += `M${n1(bx(k, yf))} ${yf}L${n1(bx(k, Y1))} ${Y1}`;
  // The boards are laid in a pattern: rows of ends that widen toward the front, and each board
  // is butted on every other row, the next board on the rows between.
  let joints = "";
  const rows = [15, 36, 65, 104, 156, 222];
  for (let k = -14; k <= 13; k++) {
    rows.forEach((dy, j) => {
      if ((((k + j) % 2) + 2) % 2) return;
      joints += `M${n1(bx(k, yf + dy))} ${yf + dy}H${n1(bx(k + 1, yf + dy))}`;
    });
  }
  // The footlights: shell reflectors.
  let lights = "";
  for (let k = 0; k < 9; k++) {
    const x = X0 + 62 + k * ((WIN.w - 124) / 8);
    let ribs = "";
    for (const deg of [26, 52, 78, 102, 128, 154]) ribs += `M${n1(x)} ${Y1}L${n1(x + 30 * Math.cos((deg * Math.PI) / 180))} ${n1(Y1 - 26 * Math.sin((deg * Math.PI) / 180))}`;
    lights += `<path d="M${n1(x - 30)} ${Y1}A30 26 0 0 1 ${n1(x + 30)} ${Y1}Z" fill="#fbf1cf" stroke="${ink}" stroke-width="2.2"/><path d="${ribs}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.45"/><path d="M${n1(x - 11)} ${Y1}A11 9.5 0 0 1 ${n1(x + 11)} ${Y1}Z" fill="${gold}" stroke="${ink}" stroke-width="1.4"/>`;
  }
  // The bead-and-reel pattern "br" was version 1's cornice. Nothing draws with it now; it stays in
  // the picture's definitions because the picture the owner approved has it (tests/face-pins).
  return `<defs>${clip("w")}${hatch("drape", 90, 9, "#2a3a48", 2, 0.34)}${hatch("pleat", 90, 62, "#1f2c38", 18, 0.13)}${hatch("foldh", 24, 3.4, ink, 1, 0.34)}${hatch("wood", 0, 6, ink, 1, 0.24)}${beadReel("br", 22, 14, ink, goldLite, `translate(${X0} ${Y0 + 3})`)}
    <clipPath id="cu"><path d="${shape}"/></clipPath>${lightPool("pool", W / 2, FEET_Y + 8, 520, 65, "#fff6d6", 0.3)}
    <linearGradient id="spot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d6" stop-opacity="0.4"/><stop offset="1" stop-color="#fff6d6" stop-opacity="0.07"/></linearGradient>
    <linearGradient id="vsh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.34"/><stop offset="0.75" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <linearGradient id="under" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.4"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <linearGradient id="csh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.3"/><stop offset="0.3" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <linearGradient id="ced" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${ink}" stop-opacity="0.24"/><stop offset="0.7" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <linearGradient id="contact" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.26"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient></defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${back}"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${yf - Y0}" fill="url(#drape)"/><rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${yf - Y0}" fill="url(#pleat)"/>
    <path d="M${W / 2 - top} ${Y0}L${W / 2 + top} ${Y0}L${W / 2 + foot} ${yf}L${W / 2 - foot} ${yf}Z" fill="url(#spot)"/>
    <path d="${raysD(W / 2, Y0, top, yf, foot, 31)}" fill="none" stroke="#fff6d6" stroke-width="1.2" opacity="0.26"/>
    <rect x="${X0}" y="${yf}" width="${WIN.w}" height="${Y1 - yf}" fill="#e3cfa6"/>
    <rect x="${X0}" y="${yf}" width="${WIN.w}" height="${Y1 - yf}" fill="url(#wood)"/>
    <path d="${boards}" stroke="${ink}" stroke-width="1.6" opacity="0.5" fill="none"/>
    <path d="${joints}" stroke="${ink}" stroke-width="1.5" opacity="0.46" fill="none"/>
    <rect x="${X0}" y="${yf}" width="${WIN.w}" height="30" fill="url(#contact)"/>
    <rect x="${X0}" y="${yf}" width="${WIN.w}" height="${Y1 - yf}" fill="url(#pool)"/>${ruled}
    <line x1="${X0}" y1="${yf}" x2="${X1}" y2="${yf}" stroke="${ink}" stroke-width="2.8"/><line x1="${X0}" y1="${yf + 5.5}" x2="${X1}" y2="${yf + 5.5}" stroke="${ink}" stroke-width="1" opacity="0.5"/>
    ${side}<g transform="translate(${W} 0) scale(-1 1)">${side}</g>
    ${swags}${gathers}<rect x="${X0}" y="${Y0}" width="${WIN.w}" height="12" fill="url(#under)"/>
    ${lights}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.08"/>
  </g>`;
}
