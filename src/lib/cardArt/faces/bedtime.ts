/**
 * Bedtime: "on the quilt, by the lamp". The owner's draft, rebuilt on the card's measures. Version 3.
 *
 * A close view of a bed from its foot, from a little above. The word stands ON the bed: on a soft,
 * padded patchwork quilt whose far edge (the sheet's fold, under the pillows) is above the feet and
 * which rolls over the foot of the bed below them, hangs down, and runs off the card's bottom.
 * Behind the word, from far to near: the night-blue wall, the headboard, two tall plump pillows,
 * the sheet's fold. At the left a bedside table with a softly lit lamp, and a framed print above
 * it; at the right a window with the moon in it and his plum curtains, and his slippers on the floor.
 *
 * **Things at the edges do not fit inside the card, and are not meant to** (the owner's rule for this
 * face, from four of his six notes on version 1; each note is quoted where its thing is drawn). The
 * window runs off the card's top, the bedside table off its left, the nearer slipper off its right,
 * the quilt off its bottom.
 *
 * Version 2 (his six notes on version 1): the window larger and cut by the card's top (`casement`);
 * round near corners and plump pillows (`quilt`, `pillow`); slippers seen from a little above, side
 * by side (`slipper`); the crescent night-light gone ("redundant with the moon in the window") and
 * a lamp or a candle offered in its place; the bedside table wider than what shows; the sheep print
 * larger (`print`).
 *
 * Version 3 (his four notes on version 2: "i like the lamp, but the light coming from it is too
 * intense / the corners of the bed are better, but they could still look a little softer / and the
 * top of the bed (where the letters sit) right now looks incredibly flat, not like a soft bed /
 * move the sheep picture a little to the right?"), and nothing else:
 * - the lamp stays and the candle is gone; its light is about half what it was, with no rays (`lamp`);
 * - the bed's near corners are wide, lazy rounds that sag a little past the corner (`quilt`, SIL);
 * - the bed's top is a padded quilt on a soft mattress: every patch a little cushion, the seams
 *   valleys that bow between their ties, and no line where the top turns into the foot (`quilt`);
 * - the print is 42 units to the right.
 *
 * A DARK face, so the word stands in light (../scenes, DARK_SCENES, says why):
 * - behind it, the headboard is a light wood, lit where the word stands, and the two pillows are
 *   pale linen from post to post: the letters' dark arms and hands are before linen;
 * - under it, no patch of the quilt is darker than a mid tone, and a soft pool of light lies on it.
 * The dark things (the wall, the window's night, the curtains) are above the heads and at the sides.
 *
 * ONE vanishing point, (CX, VY), high above the card (the Marquee's ledge and the Trophy Case's
 * shelf splay toward a point above the card too). Everything that runs back runs to it: the bed's
 * two sides, the quilt's seams, the table's top, the floor's boards, the slippers. Three level
 * planes share it, each a set height under the eye: the bed's top (`bx`), the table's top, and the
 * floor (`fx`); a thing farther away is drawn smaller by `kOf`.
 *
 * The quilt is drawn as a quilt is made, never bent round the letters: eight columns of patches in
 * his four colours. On the bed's top the rows are seen lying down, so they are low and grow toward
 * the viewer (about 25 and 33 units); the third row wraps over the foot of the bed (36 units on the
 * top and 26 down the drop); under it the patches face the viewer, at their full height (64). One
 * whole row lies under the shoes and the letters' ruled shadows (y 437 to 470), and no level seam
 * runs through a shadow. The surface is level along the feet line: its softness is tone, the seams'
 * small bow, and its edges.
 *
 * Where things meet, they meet at the same numbers: the posts' inner faces, the headboard, the
 * pillows' ends, and the bed's far corners all come from HW and YH; the wall meets the floor at the
 * height the bed's own height gives (YWALL), which puts the floor at the bed's foot just under the
 * card's bottom edge. So the floor shows only in the two lower corners, beside the drop.
 *
 * The room's one lamp is at the left: the lit side of a thing is its left, and the bed's shadow
 * falls on the wall right of the right post.
 *
 * Three things the server's renderer draws wrongly, so none is here (each was found by comparing
 * its picture with a browser's, at 1,200 and at 960 wide):
 * - NO <pattern>: it drops or beads a fine pattern's lines. Every ruling, the wallpaper's repeat,
 *   and the quilt's four cloths are real lines and shapes, each kind joined into one path (see
 *   "Rulings, as real lines" below). The wall's are drawn only where the wall shows.
 * - NO gradient in "objectBoundingBox" units (the default): it left a whole pillow's light undrawn.
 *   Every gradient is in the card's own units (`lin`, `rad`, `pool`), one for each shape it lights.
 * - NO deep stack of faint layers: where eight lay over each other on the quilt, its tone and a
 *   browser's drifted about 2% apart. A soft tone here is three wide lines, never more.
 *
 * Not in his draft (each is small, and one call or one line to strike): the framed print on the left
 * wall (`print`), the book on the table (`book`), the table's second drawer, the wall's pin stripes
 * and spots between his stars, the lighter wall behind the bed's head, the bed's shadow on the
 * wall, the baseboard, the glints on the window's glass, the row of beads under the headboard's
 * cap, the four cloths' prints, the ties where the quilt's seams cross and their puckers, the lace
 * along the sheet's fold, and the slippers' pom-poms.
 */
import { n1 } from "../engrave";
import { CARD_PAPER, WINDOW as WIN } from "../looks";
import { X0, X1, Y0, Y1, clip } from "../faceParts";
import { bandD, beadsAlong, cubic, curveOf, join, offset, pathD, quad, scallopD, type Pt } from "../kit";

const CX = 600;
/** The vanishing point's height: far above the card, so the bed's sides splay gently. */
const VY = -400;
/** The bed's top at the headboard (hidden by the pillows): the plane every measure is taken at. */
const YH = 396;
/** The sheet's fold: its far edge (under the pillows) and its near edge, which is the quilt's far edge. */
const YS = 402;
const YQ = 412;
/** The foot of the bed: the quilt's near edge. */
const YN = 506;
/** Half the bed's width at the headboard: the posts' inner faces are at CX ± HW. */
const HW = 420;
/** A post's width. */
const PW = 34;

/** How much bigger a thing is drawn at the depth where the bed's top is at the height y than at the headboard. */
const kOf = (y: number) => (y - VY) / (YH - VY);
const KN = kOf(YN);
/** A point on the bed's top: `u` units from the centre (measured at the headboard), at the height y. */
const bx = (u: number, y: number) => n1(CX + u * kOf(y));
/** The bed's height at its foot (the drop runs off the card: the floor there is under the card's bottom edge), and the same height at the headboard. */
const BED = 154 / KN;
/** The floor: how far under the vanishing point it lies at the headboard's depth, and where the wall meets it. */
const FL = YH - VY + BED;
const YWALL = n1(VY + FL);
/** A point on the floor: `u` units from the centre (measured at the headboard's depth), at the height y. */
const fx = (u: number, y: number) => n1(CX + (u * (y - VY)) / FL);

const ink = "#241d2b";
const wall = "#566794";
const wallInk = "#28335f";
const starCol = "#aab6da";
const wood = "#ab855e";
const woodLite = "#cfad82";
const woodDeep = "#8a6848";
const linen = "#f4eedd";
const sheet = "#f9f4e8";
const QUILT = ["#e6c98b", "#a9bcc6", "#dca697", "#f1e8d0"]; // his four: gold, blue, rose, cream, none darker than a mid tone
const thread = "#6f5f52";
const plum = "#7d5070";
const plumDeep = "#5c3852";
const plumLite = "#a9809a";
const sky = "#2f3d69";
const moon = "#f5e9c4";
const gold = "#c9a65c";
const goldDeep = "#a8853f";
const goldLite = "#ecd9a0";
const glow = "#ffdc93";
const floor = "#a5876a";
const rose = "#d68d86";

/** A point's mirror across the bed's middle. */
const mir = (x: number) => n1(2 * CX - x);
const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;
/** A four-point star, as a path's data. */
const starD = (x: number, y: number, r: number, thin = 0.24) => {
  const t = n1(r * thin);
  return `M${n1(x)} ${n1(y - r)}l${t} ${n1(r - t)} ${n1(r - t)} ${t} ${n1(t - r)} ${t} ${-t} ${n1(r - t)} ${-t} ${n1(t - r)} ${n1(t - r)} ${-t} ${n1(r - t)} ${-t}Z`;
};

// ---------------------------------------------------------------------------------------------
// Rulings, as real lines. The server's renderer draws a fine <pattern> wrongly: it drops or beads
// the lines, most of all when the picture is drawn smaller than 1,200 wide (the card in a link
// picture is 960). So nothing here is a <pattern>. Every hatch is its own lines, joined into ONE
// path of one colour, width, and opacity, inside a clip of the shape they shade (or cut to that
// shape by arithmetic, where the shape is four-sided). Each helper puts its lines exactly where
// ../engrave's `hatch` pattern put them, so the browser's picture is the one the owner saw.
// ---------------------------------------------------------------------------------------------
/** Level lines `gap` apart (at y = gap/2 + k x gap, as `hatch(id, 0, gap)` has them), from x0 to x1, between y0 and y1. */
function levelD(x0: number, x1: number, y0: number, y1: number, gap: number): string {
  let d = "";
  for (let y = Math.ceil((y0 - gap / 2) / gap) * gap + gap / 2; y < y1; y += gap) d += `M${n1(x0)} ${n1(y)}H${n1(x1)}`;
  return d;
}
/** Upright lines `gap` apart (at x = gap/2 + k x gap, as `hatch(id, 90, gap)` has them), from y0 to y1, between x0 and x1. */
function uprightD(x0: number, x1: number, y0: number, y1: number, gap: number): string {
  let d = "";
  for (let x = Math.ceil((x0 - gap / 2) / gap) * gap + gap / 2; x <= x1; x += gap) d += `M${n1(x)} ${n1(y0)}V${n1(y1)}`;
  return d;
}
/**
 * Lines at 45 degrees, `gap` apart, over a box (as `hatch(id, 45, gap)` and `hatch(id, -45, gap)`
 * have them): `dir` 1 runs down to the right (y = x + c), -1 down to the left (x + y = c).
 */
function slantD(x0: number, y0: number, x1: number, y1: number, gap: number, dir: 1 | -1): string {
  const step = gap * Math.SQRT2;
  const [from, to] = dir === 1 ? [y0 - x1, y1 - x0] : [x0 + y0, x1 + y1];
  let d = "";
  for (let c = Math.ceil((from - step / 2) / step) * step + step / 2; c < to; c += step) {
    if (dir === 1) {
      const [xa, xb] = [Math.max(x0, y0 - c), Math.min(x1, y1 - c)];
      d += `M${n1(xa)} ${n1(xa + c)}L${n1(xb)} ${n1(xb + c)}`;
    } else {
      const [xa, xb] = [Math.max(x0, c - y1), Math.min(x1, c - y0)];
      d += `M${n1(xa)} ${n1(c - xa)}L${n1(xb)} ${n1(c - xb)}`;
    }
  }
  return d;
}
/**
 * A cloth's spots, over a box. The spots are a square net: one at (1.8, 1.8) and one at (5.3, 5.3)
 * of every 7 units, which is a row of spots 4.95 apart along every line y = x + 7m. Thousands of
 * circles would weigh more than the rest of the picture, so each of those lines is drawn once,
 * dashed, and every dash is a spot (a dash as long as the line is wide). Each line begins half a
 * dash before a spot's middle, so the spots fall where the net has them.
 */
function spotsD(x0: number, y0: number, x1: number, y1: number): string {
  let d = "";
  for (let m = Math.ceil((y0 - x1) / 7); 7 * m < y1 - x0; m++) {
    const c = 7 * m;
    const xa = Math.max(x0, y0 - c);
    const xs = n1(1.32 + 3.5 * Math.floor((xa - 1.32) / 3.5));
    const xb = n1(Math.min(x1, y1 - c));
    d += `M${xs} ${n1(xs + c)}L${xb} ${n1(xb + c)}`;
  }
  return d;
}
/** Lines as a ruling: a path of one colour, width, and opacity. */
const ruled = (d: string, color: string, w: number, op: number) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" opacity="${op}"/>`;
type Stop = [number, string, number];
const stops = (s: Stop[]) => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("");
/** A straight gradient, in the card's own units. */
const lin = (id: string, x1: number, y1: number, x2: number, y2: number, s: Stop[]) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(s)}</linearGradient>`;
/** A round gradient, in the card's own units. */
const rad = (id: string, cx: number, cy: number, r: number, s: Stop[]) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops(s)}</radialGradient>`;

/** A soft ellipse of light (../faceParts `lightPool`, with its numbers written short). */
const pool = (id: string, cx: number, cy: number, rx: number, ry: number, c: string, a: number) =>
  `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${rx}" gradientTransform="translate(0 ${cy}) scale(1 ${(ry / rx).toFixed(3)}) translate(0 ${-cy})">${stops([[0, c, a], [0.5, c, Number((a * 0.52).toFixed(2))], [1, c, 0]])}</radialGradient>`;

/**
 * A crescent: a disc of radius R with a disc of radius r, `d` to its right, cut from it. Its horns
 * point right; `turn` (degrees) turns it about its own centre.
 */
function crescentD(R: number, r: number, d: number): string {
  const xi = (d * d + R * R - r * r) / (2 * d);
  const yi = Math.sqrt(R * R - xi * xi);
  return `M${n1(xi)} ${n1(-yi)}A${R} ${R} 0 1 0 ${n1(xi)} ${n1(yi)}A${r} ${r} 0 0 1 ${n1(xi)} ${n1(-yi)}Z`;
}

// ---------------------------------------------------------------------------------------------
// The window. It does not fit in the card, and is not meant to (the owner, of version 1, whose
// window stood whole on the wall: "The window should extend above the top of the frame"). The
// card's top edge cuts it: what shows is its sill, its lower panes, one bar across, and the lower
// lengths of his plum curtains. Its arch and the curtain rod are above the card. Night outside: a
// ruled sky, a crescent moon whole in the glass that shows, and six stars placed by hand.
// ---------------------------------------------------------------------------------------------
const WX = 978; // its middle
const WR = 84; // half the glass's width
const WBAR = 138; // the bar across
const WSILL = 222; // the sill's top: its apron ends 10 units above the headboard
const WTOP = Y0 - 16; // it runs on above the card
const GLASS = `M${WX - WR} ${WTOP}H${WX + WR}V${WSILL}H${WX - WR}Z`;
const MOON: Pt = [WX + 43, 94];
function casement(): string {
  const fo = WR + 10;
  const frame = `M${WX - fo} ${WTOP}H${WX + fo}V${WSILL}H${WX - fo}Z`;
  const [mx, my] = MOON;
  let stars = "";
  for (const [x, y, r] of [[WX - 46, 86, 5.6], [WX - 26, 178, 4.4], [WX + 52, 186, 5], [WX - 60, 200, 3.4], [WX + 16, 62, 3.4], [WX - 20, 118, 3]]) stars += starD(x, y, r);
  let dots = "";
  for (const [x, y, r] of [[WX - 14, 96, 1.1], [WX - 66, 126, 1], [WX + 24, 168, 1.2], [WX + 66, 160, 1], [WX - 36, 58, 1], [WX + 30, 204, 1.1], [WX - 14, 206, 0.9], [WX + 62, 130, 0.9], [WX - 70, 70, 0.9], [WX + 70, 60, 1]]) dots += dot(x, y, r);
  const bars = `M${WX - 3.5} ${WTOP}H${WX + 3.5}V${WSILL}H${WX - 3.5}ZM${WX - WR} ${WBAR - 3.5}H${WX + WR}V${WBAR + 3.5}H${WX - WR}Z`;
  const apron = `M${WX - fo - 3} ${WSILL + 9}H${WX + fo + 3}L${WX + fo - 2} ${WSILL + 16}H${WX - fo + 2}Z`;
  let apronRule = "";
  for (let y = Math.ceil((WSILL + 9 - 1.5) / 3) * 3 + 1.5; y < WSILL + 16; y += 3) {
    const inset = ((y - WSILL - 9) / 7) * 5;
    apronRule += `M${n1(WX - fo - 3 + inset)} ${y}H${n1(WX + fo + 3 - inset)}`;
  }
  return `<path d="${frame}" fill="${woodDeep}" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="${GLASS}" fill="${sky}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
    <g clip-path="url(#bdgl)">${ruled(levelD(WX - WR, WX + WR, Y0, WSILL, 4), "#131a3a", 1.1, 0.42)}<circle cx="${mx}" cy="${my}" r="84" fill="url(#bdmg)"/>
      <path d="M${WX - 72} ${WSILL - 14}l26 -33.6M${WX - 63} ${WSILL - 8}l16 -20.8M${WX + 15} ${WSILL - 12}l12 -15.6" fill="none" stroke="#dfe6ff" stroke-width="1.3" stroke-linecap="round" opacity="0.26"/>
      <path d="${stars}" fill="${moon}"/><path d="${dots}" fill="${moon}" opacity="0.8"/>
      <path d="${crescentD(23, 19.6, 11)}" transform="translate(${mx} ${my}) rotate(-24)" fill="${moon}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M-20.3 -5.5A21.4 21.4 0 0 0 -8.8 18M-16.5 6.6A17.6 17.6 0 0 0 -3.3 17" transform="translate(${mx} ${my}) rotate(-24)" fill="none" stroke="${goldDeep}" stroke-width="0.9" opacity="0.6"/></g>
    <path d="${bars}" fill="${wood}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M${WX - fo + 4} ${WSILL}V${WTOP}M${WX + fo - 4} ${WTOP}V${WSILL}" fill="none" stroke="${woodLite}" stroke-width="1.2" opacity="0.55"/>
    <path d="${apron}" fill="${woodDeep}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>${ruled(apronRule, ink, 1, 0.3)}
    <rect x="${WX - fo - 8}" y="${WSILL}" width="${(fo + 8) * 2}" height="9" rx="2.5" fill="${woodLite}" stroke="${ink}" stroke-width="2.2"/>
    <path d="M${WX - fo - 4} ${WSILL + 3}H${WX + fo + 4}" stroke="${ink}" stroke-width="0.9" opacity="0.4"/>`;
}

/** One curtain, hung from (x, y): 44 wide at its heading, a little wider at its hem, `h` long. `flip` mirrors it. */
function curtain(x: number, y: number, h: number, flip: boolean): string {
  const body = `M0 0H44C45 ${n1(h * 0.34)} 47 ${n1(h * 0.74)} 48 ${h}q-6.5 6 -13 0q-6.5 6 -13 0q-6.5 6 -13 0q-6.5 6 -13 0C-3 ${n1(h * 0.74)} -1 ${n1(h * 0.34)} 0 0Z`;
  let shade = "";
  let lines = "";
  let lite = "";
  for (const [t, b] of [[11, 9], [22, 22], [33, 35]]) {
    const fold = `C${t} ${n1(h * 0.34)} ${n1(b + 0.6)} ${n1(h * 0.74)} ${b} ${h}`;
    shade += `M${t} 7${fold}l5.5 2.6C${n1(b + 6)} ${n1(h * 0.74)} ${t + 5} ${n1(h * 0.34)} ${t + 4} 7Z`;
    lines += `M${t} 7${fold}`;
    lite += `M${t - 3} 9C${t - 3} ${n1(h * 0.34)} ${n1(b - 2.6)} ${n1(h * 0.74)} ${b - 3.2} ${h - 3}`;
  }
  let rings = "";
  for (const rx of [5, 16.3, 27.7, 39]) rings += dot(rx, -4.6, 3.1);
  return `<g transform="translate(${x} ${y})${flip ? " scale(-1 1)" : ""}">
    <path d="${rings}" fill="${gold}" stroke="${ink}" stroke-width="1.2"/>
    <path d="${body}" fill="${plum}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="${shade}" fill="${plumDeep}" opacity="0.62"/><path d="${lite}" fill="none" stroke="${plumLite}" stroke-width="1.6" opacity="0.6" stroke-linecap="round"/>
    <path d="${lines}" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.6"/>
    <path d="M0 0H44V7H0Z" fill="${plumDeep}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M5.5 1.2V5.8M11 1.2V5.8M16.5 1.2V5.8M22 1.2V5.8M27.5 1.2V5.8M33 1.2V5.8M38.5 1.2V5.8" stroke="${ink}" stroke-width="0.9" opacity="0.5"/>
    <path d="M-2.4 ${h - 9}q6.3 5.4 12.6 0q6.3 5.4 12.6 0q6.3 5.4 12.6 0q6.3 5.4 12.6 0" fill="none" stroke="${goldLite}" stroke-width="1.1" opacity="0.6"/></g>`;
}

// ---------------------------------------------------------------------------------------------
// The headboard: his arched top, low over the word (its crown at y 238), rounded down at each end
// to a turned post with a ball finial. A cap rail follows the top, and two fine inset lines follow
// it inside. Its foot (YH) is behind the pillows.
// ---------------------------------------------------------------------------------------------
const HEAD_TOP: Pt[] = join(
  [[CX - HW, 352], [CX - HW, 300]], // up the left post's inner face (its foot is behind the pillow)
  cubic([CX - HW, 300], [CX - HW + 1, 268], [CX - 385, 256.7], [CX - 355, 254], 12),
  quad([CX - 355, 254], [CX, 222], [CX + 355, 254], 24),
  cubic([CX + 355, 254], [CX + 385, 256.7], [CX + HW - 1, 268], [CX + HW, 300], 12),
  [[CX + HW, 300], [CX + HW, 352]],
);
function headboard(): string {
  const top = curveOf(HEAD_TOP);
  const shape = `${pathD(HEAD_TOP)}V${YS + 4}H${CX - HW}Z`; // down behind the pillows, to the sheet's fold
  const in1 = offset(top, 23).p;
  const in2 = offset(top, 27.5).p;
  const legs = (p: Pt[]) => `M${n1(p[0][0])} 352${pathD(p, "L")}L${n1(p[p.length - 1][0])} 352`;
  const under = offset(top, 11.4).p;
  return `<path d="${shape}" fill="${wood}"/><clipPath id="bdkh"><path d="${shape}"/></clipPath><g clip-path="url(#bdkh)">${ruled(levelD(CX - HW, CX + HW, 236, YS + 4, 4), ink, 1, 0.15)}</g><path d="${shape}" fill="url(#bdhl)"/>
    <path d="${legs(in2)}Z" fill="${woodLite}" opacity="0.3"/><path d="${pathD(under)}" fill="none" stroke="${ink}" stroke-width="2.4" opacity="0.16" stroke-linejoin="round"/>
    <path d="${legs(in1)}" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.5" stroke-linejoin="round"/><path d="${legs(in2)}" fill="none" stroke="${woodLite}" stroke-width="1.3" opacity="0.6" stroke-linejoin="round"/>
    <path d="${bandD(top, offset(top, 9))}" fill="${woodLite}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>
    ${beadsAlong(offset(top, 13.5), 9, 1.3, ink, 0.4, 16)}
    <path d="${pathD(HEAD_TOP)}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>`;
}
/** A post, its left edge at x: a square shaft, a cap, a neck, and a ball. The lamp's light is on its left. */
function post(x: number): string {
  const cx = x + PW / 2;
  return `<rect x="${x}" y="292" width="${PW}" height="200" fill="${wood}" stroke="${ink}" stroke-width="2.4"/>
    <rect x="${x + PW - 11}" y="296" width="11" height="196" fill="${woodDeep}" opacity="0.5"/>${ruled(uprightD(x, x + PW, 296, 492, 4), ink, 1, 0.13)}
    <path d="M${x + 6} 309V490M${x + PW - 11} 309V490M${x} 301.4H${x + PW}M${x} 305.6H${x + PW}" stroke="${ink}" stroke-width="1" opacity="0.4"/>
    <path d="M${cx - 8} 289C${cx - 8} 284 ${cx - 5} 282.5 ${cx - 5} 279H${cx + 5}C${cx + 5} 282.5 ${cx + 8} 284 ${cx + 8} 289Z" fill="${wood}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
    <rect x="${x - 4}" y="288" width="${PW + 8}" height="9" rx="2.5" fill="${woodLite}" stroke="${ink}" stroke-width="2.2"/><path d="M${x - 1} 293.4H${x + PW + 1}" stroke="${ink}" stroke-width="0.9" opacity="0.4"/>
    <circle cx="${cx}" cy="264" r="15.5" fill="${wood}" stroke="${ink}" stroke-width="2.4"/>
    <path d="M${cx + 4} 251.6A13 13 0 0 1 ${cx + 4} 276.4M${cx + 8.4} 255A12 12 0 0 1 ${cx + 8.4} 273M${cx + 12} 259.4A9 9 0 0 1 ${cx + 12} 268.6" fill="none" stroke="${ink}" stroke-width="1" opacity="0.4"/>
    <path d="M${cx - 9.6} 260A11 11 0 0 1 ${cx - 2} 253.2" fill="none" stroke="${goldLite}" stroke-width="2.4" stroke-linecap="round" opacity="0.9"/>`;
}

// ---------------------------------------------------------------------------------------------
// The pillows: two real bed pillows, plump and TALL, propped against the headboard, as pillows
// stand on a made bed seen from its foot. (The owner, of version 1's two flat bars: "The pillows
// behind the letters don't look like pillows. They should look like pillows". Version 2's were
// plump but only 24 units of swell on 420 of width: a long bolster, and with the letters on only an
// ear showed at each end. These stand about 100 units above the sheet's fold.)
//
// Each has the little pinched ear a stuffed pillow has at its corners, a top edge that swells from
// each ear to a crown, sides that bulge between the ear and the base, a piping inside its edge, and
// a base that sinks into the sheet's fold. Its linen is ruled with lines that FOLLOW its form: each
// is bowed as the top edge is, less and less toward the base. Each pillow leans a little toward the
// bed's middle (its crown is past its own middle), and the right one lies a little over the left
// where they meet, behind the middle letter.
//
// What a word shows of them (the tiles hide x 225 to 355, 380 to 510, and so on, from about y 291
// for an UPPERCASE tile and y 301 for a lowercase one):
// - at each end of the bed, beyond the first and last tiles: the outer ear and the rounded corner;
// - in the four gaps between tiles (near x 367, 522, 677, 832): the top line, a little UNDER the
//   tiles' tops (at about y 305 and y 311), and pale linen from there down behind the joined hands.
// - **No crown stands higher than a lowercase tile's top:** nothing pale shows behind a letter's eyes.
// They are still the calm light behind the word: pale linen, soft shade, an outline of secondary
// weight, the fine lines kept out of the gaps, and no ear between two letters.
// ---------------------------------------------------------------------------------------------
const PT = 304; // a pillow's crown
const EAR = [318, 320]; // its ears' tips: the outer one, and the inner one (the pillow leans in)
/** One pillow: its outer end at xo (by a post), its inner end at xi (the bed's middle). */
function pillow(xo: number, xi: number, id: string): string {
  const W = Math.abs(xi - xo);
  const dir = xi > xo ? 1 : -1;
  /** A point of the pillow: `t` units in from its outer end, at the height y. */
  const p = (t: number, y: number) => `${n1(xo + dir * t)} ${n1(y)}`;
  const B = YS + 3; // its foot, behind the sheet's fold
  const c = W / 2 + 8; // its crown, a little toward the bed's middle
  const [eo, ei] = EAR;
  // up its outer side (which bulges), in under the ear, out to the ear's tip, a small notch, the
  // swell of its top to the crown and down again, the inner ear, and down its inner side
  const d = `M${p(7, B)}C${p(-1, 392)} ${p(-5.5, 357)} ${p(2.5, 337)}Q${p(4.5, 326)} ${p(-1.5, eo)}Q${p(9, eo + 2)} ${p(18, eo - 3.4)}C${p(52, PT + 3)} ${p(c - 104, PT)} ${p(c, PT)}C${p(c + 92, PT)} ${p(W - 54, PT + 4)} ${p(W - 19, ei - 3.6)}Q${p(W - 10, ei + 1.6)} ${p(W + 1, ei)}Q${p(W - 4.5, ei + 7)} ${p(W - 3, ei + 17)}C${p(W + 4.5, 358)} ${p(W + 1, 392)} ${p(W - 7, B)}Z`;
  const pipe = `M${p(13, B)}C${p(5.4, 392)} ${p(0.8, 358)} ${p(8.6, 339)}Q${p(10.4, 329)} ${p(21.5, eo + 2.4)}C${p(54, PT + 9)} ${p(c - 104, PT + 6)} ${p(c, PT + 6)}C${p(c + 92, PT + 6)} ${p(W - 56, PT + 10)} ${p(W - 22.5, ei + 2.2)}Q${p(W - 10.6, ei + 8)} ${p(W - 9, ei + 18.4)}C${p(W - 1.6, 359)} ${p(W - 5, 392)} ${p(W - 13, B)}`;
  // the pinch at each ear: three short creases that fan from its tip
  const ears = `M${p(0.6, eo + 1.2)}Q${p(9, eo + 7)} ${p(12.4, eo + 17)}M${p(1, eo + 0.6)}Q${p(13, eo + 3)} ${p(24, eo + 9)}M${p(2.6, eo + 3.6)}Q${p(6.6, eo + 10)} ${p(6.4, eo + 21)}M${p(W - 1, ei + 1.2)}Q${p(W - 9.4, ei + 7)} ${p(W - 12.6, ei + 17)}M${p(W - 1.4, ei + 0.6)}Q${p(W - 13, ei + 3)} ${p(W - 25, ei + 9)}M${p(W - 2.8, ei + 3.6)}Q${p(W - 6.6, ei + 10)} ${p(W - 6.6, ei + 21)}`;
  // Fine folds. All of them lie behind a tile (never in a gap between two): two long ones under the
  // swell, and four soft ones of different lengths where the pillow's weight sinks into the bed.
  let folds = `M${p(36, eo + 10)}C${p(74, PT + 17)} ${p(112, PT + 14.6)} ${p(150, PT + 14)}M${p(318, PT + 17)}C${p(290, PT + 14.6)} ${p(262, PT + 14)} ${p(236, PT + 14.4)}`;
  for (const [t, run, rise] of [[52, 15, 31], [118, -7, 17], [268, 9, 23], [372, -14, 34]]) folds += `M${p(t, B)}C${p(t + run * 0.1, B - rise * 0.45)} ${p(t + run * 0.5, B - rise * 0.8)} ${p(t + run, B - rise)}`;
  // each end turns away from the light: three ruled lines that follow the side's bulge, shorter as they come in
  let ends = "";
  for (let i = 1; i <= 3; i++) {
    const o = 6 + 5.5 * i;
    ends += `M${p(7 + o, B)}C${p(-1 + o, 392)} ${p(-4 + o, 372)} ${p(-1.5 + o, 338 + 10 * i)}M${p(W - 7 - o, B)}C${p(W + 1 - o, 392)} ${p(W + 3.6 - o, 372)} ${p(W + 1.5 - o, 340 + 10 * i)}`;
  }
  // The linen's ruling: 24 lines between the top edge and the base, each one bowed as the top is (a
  // line's middle is as far down the pillow as its ends are). They are cut to the pillow's shape.
  let rule = "";
  const N = 24;
  for (let k = 1; k <= N; k++) {
    const f = k / (N + 1);
    const ya = eo + 2 + (B - eo - 2) * f; // at the ends
    const ym = PT + (B - PT) * f; // at the crown
    const yc = (ym - 0.25 * ya) / 0.75; // the handles that put the line's middle there
    rule += `M${p(-6, ya)}C${p(W * 0.2, yc)} ${p(W * 0.8 + 16, yc)} ${p(W + 6, ya + 2 * (1 - f))}`;
  }
  const [x0, x1] = [Math.min(xo, xi), Math.max(xo, xi)];
  // Its light and its ends' shade are gradients of ITS OWN, in the card's units. One gradient in
  // "objectBoundingBox" units served both pillows in the browser, and the server's renderer did not
  // draw the second pillow's at all (it draws a shape's own userSpaceOnUse gradient every time).
  const tones = `<defs>${pool(`${id}l`, n1(xo + dir * c), 346, 196, 46, "#fffdf4", 0.75)}${lin(`${id}e`, x0 - 6, 0, x1 + 6, 0, [[0, ink, 0.19], [0.05, ink, 0.08], [0.13, ink, 0], [0.87, ink, 0], [0.95, ink, 0.08], [1, ink, 0.19]])}</defs>`;
  // What rounds it: its shadow on the headboard behind it, light on the swell, a soft shade inside
  // its whole edge (two wide lines, cut to its shape), a shade toward the base, and at its two ends.
  // (Each layer is a path of its own: a <use> cannot change a fill that its source path carries.)
  return `${tones}<path d="${d}" transform="translate(0 -7)" fill="${ink}" opacity="0.06"/><path d="${d}" transform="translate(0 -3.5)" fill="${ink}" opacity="0.09"/>
    <path d="${d}" fill="${linen}"/><clipPath id="${id}"><path d="${d}"/></clipPath>
    <g clip-path="url(#${id})">${ruled(rule, "#857c66", 0.9, 0.3)}<path d="${d}" fill="none" stroke="${ink}" stroke-width="20" opacity="0.045"/><path d="${d}" fill="none" stroke="${ink}" stroke-width="9" opacity="0.055"/></g>
    <path d="${d}" fill="url(#${id}l)"/><path d="${d}" fill="url(#bdps)"/><path d="${d}" fill="url(#${id}e)"/>
    <path d="${pipe}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.32"/><path d="${ears}${folds}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.3" stroke-linecap="round"/><path d="${ends}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.18"/>
    <path d="${d}" fill="none" stroke="${ink}" stroke-width="1.5" stroke-opacity="0.8" stroke-linejoin="round"/>`;
}

// ---------------------------------------------------------------------------------------------
// The quilt: a padded quilt lying on a soft mattress. Rows of patches on the bed's top are seen
// lying down (nearer ones are taller), and down the drop they face the viewer.
//
// What the owner said, and what each note made:
// - Of version 1, whose bed was a box: "The corners of the bed that are nearest the frame, nearest
//   to the viewer, are square. They should be round and comfy-looking, like it's an actual quilt."
// - Of version 2: "the corners of the bed are better, but they could still look a little softer /
//   and the top of the bed (where the letters sit) right now looks incredibly flat, not like a
//   soft bed". Version 2's top was a ruled grid of flat patches, with a LINE where the top met the
//   foot. So, in version 3:
//
// 1. **No line marks the change of plane.** The third row of patches has no seam at the foot of
//    the bed: it WRAPS over the roll and ends 26 units down the drop (D1). The turn itself is only
//    tone: a soft light along its crest, and the drop's shade coming on gradually under it. The
//    drop's own seams are quieter valleys than the top's, so the seam at D1 is not read as the
//    bed's front edge.
// 2. **Each patch is a little cushion, and the seams are valleys.** Beside every seam there is a
//    soft shade on the side turned from the lamp (the patch's right and near flanks) and a soft
//    light on the side turned to it, each several lines wide, and a broad light down the swell of
//    every column and across every row. It is made to be SEEN on a phone.
// 3. **The seams are not ruler lines.** Between two crossings a seam bows a unit or two (a puffed
//    quilt is pinched at its ties and swells between them): a seam across the top bows away from
//    the viewer, one down the bed bows away from the bed's middle. Each tie has three short
//    puckers. The grid is still the bed's real perspective, and nothing bends round a letter.
// 4. **The corners are wide and lazy.** The quilt's outer edge leaves the bed's side at the height
//    of the feet line and comes round to the drop in one long curve, sags a little past the
//    corner (2.5 units outside where the bed's square corner was), and then hangs in a slow S,
//    never a straight ruled edge. Shade wraps round the whole
//    edge, and three long soft folds hang under each corner.
//
// Two limits kept. The surface is level along the feet line (y 450): the softness is tone, the
// seams' small bow, and the edges, so no shoe floats or sinks. And nothing here is keyed to where
// a letter stands: eight columns under five letters, the same with no letters on the card.
//
// How the tone is laid without one gradient for each patch: the seams are four paths, kept once in
// the picture's definitions, and each soft shade or light is that path drawn again, wider, fainter,
// and moved a few units to one side (`<use>`, with its opacity on itself). All of it is cut to the
// quilt's own shape. A soft tone is three such lines, never more: where many faint layers lie over
// each other the server's renderer and a browser round them a little differently.
// ---------------------------------------------------------------------------------------------
const COLS = 8;
const CW = (HW * 2) / COLS;
/** A row's depth, as a share of the distance to the headboard: it puts the top's seams at about y 437 and y 470. */
const DZ = 0.036;
const yAtZ = (z: number) => n1(VY + (YH - VY) / z);
/** The level lines on the bed's top, far to near: the quilt's far edge, and its two seams. One whole row lies between the two seams, under the shoes and the letters' ruled shadows. */
const SEAMS = [YQ, yAtZ(1 / KN + 2 * DZ), yAtZ(1 / KN + DZ)];
/** Down the drop: where the wrapped row ends, a row's height, the seam under it, and the quilt's foot (under the card's bottom edge). */
const D1 = YN + 26;
const DROP = 64;
const D2 = D1 + DROP;
const FOOT = Y1 + 9;
/** Where the hanging edge is, about (the right is its mirror): the floor's ruling and the bed's shadow on the floor are laid from it. */
const HANG = 129;
/** Where the quilt's outer edge leaves the bed's straight side, and the edge itself at the left, top to bottom (the right is its mirror). */
const SIDE_T: Pt = [bx(-HW, 448), 448];
const SIL: Pt[] = join(
  quad([bx(-HW, YQ), YQ], [bx(-HW, 430) - 1.6, 430], SIDE_T, 6), // down the bed's side, swelling a very little
  cubic(SIDE_T, [143, 470], [119.5, 488], [119.5, 513], 12), // the corner: one long curve round to the drop
  cubic([119.5, 513], [119.5, 534], [130.5, 549], [130, 569], 8), // it sags past the corner (the bed's square corner was at x 122), then hangs in
  cubic([130, 569], [129.5, 592], [125.5, 616], [126.5, FOOT], 8), // and out again: a slow S
);
/** The edge's x at a height. */
function silX(y: number): number {
  let k = 1;
  while (k < SIL.length - 1 && SIL[k][1] < y) k++;
  const [a, b] = [SIL[k - 1], SIL[k]];
  return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1);
}
/** The edge's points between two heights, top to bottom. */
function silSlice(ya: number, yb: number): Pt[] {
  return [[silX(ya), ya], ...SIL.filter((q) => q[1] > ya + 0.5 && q[1] < yb - 0.5), [silX(yb), yb]];
}
const LITE = "#fffaf0";
function quilt(): string {
  const colour = (j: number, r: number) => (j + 2 * r) % 4;
  const P = (q: Pt) => `${n1(q[0])} ${n1(q[1])}`;
  const mid = (a: Pt, b: Pt, dx = 0, dy = 0): Pt => [(a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2 + dy];
  // The eight STATIONS down a column: the far edge, the top's two seams, the roll (just before it
  // and just after: the seam turns over it), the drop's two seams, the foot.
  const LV = [SEAMS[0], SEAMS[1], SEAMS[2], YN - 9, YN + 9, D1, D2, FOOT];
  // Where each meets the quilt's outer edge: a seam droops a little there, as the top rounds over the bed's side.
  const EDGE_Y = [SEAMS[0], SEAMS[1] + 1, SEAMS[2] + 5, YN - 9, YN + 9, D1, D2, FOOT];
  /** How far the seam ACROSS at a station bows between two crossings (up, away from the viewer, on the top; down on the drop). */
  const BOW = [0, -1.3, -1.8, 0, 0, 3, 3, 0];
  /** How far a seam DOWN the bed bows after a station, at the bed's side (none at its middle). */
  const OUT = [1.8, 1.8, 1.3, 0, 0.6, 1.6, 0];
  /** Where column j crosses station s (columns 0 and COLS are the quilt's two outer edges). */
  const node = (j: number, s: number): Pt => {
    if (j === 0) return [silX(EDGE_Y[s]), EDGE_Y[s]];
    if (j === COLS) return [2 * CX - silX(EDGE_Y[s]), EDGE_Y[s]];
    return [CX + (-HW + j * CW) * kOf(Math.min(LV[s], YN)), LV[s]];
  };
  /** The handle of a column's seam between station s and the next: over the roll it is the roll's own corner. */
  const colCtl = (j: number, s: number): Pt => {
    const u = -HW + j * CW;
    return s === 3 ? [CX + u * KN, YN] : mid(node(j, s), node(j, s + 1), (OUT[s] * u) / HW, 0);
  };
  /** Along a column's seam (or an outer edge) from station a to station b, from where the pen is. */
  const colSeg = (j: number, a: number, b: number): string => {
    if (j === 0 || j === COLS) {
      const pts = silSlice(EDGE_Y[Math.min(a, b)], EDGE_Y[Math.max(a, b)]);
      const seq = a < b ? pts : [...pts].reverse();
      return seq
        .slice(1)
        .map(([x, y]) => `L${P([j === 0 ? x : 2 * CX - x, y])}`)
        .join("");
    }
    let d = "";
    if (a < b) for (let s = a; s < b; s++) d += `Q${P(colCtl(j, s))} ${P(node(j, s + 1))}`;
    else for (let s = a - 1; s >= b; s--) d += `Q${P(colCtl(j, s))} ${P(node(j, s))}`;
    return d;
  };
  /** Along the seam across at station s, from column ja to the one next to it, from where the pen is. */
  const rowSeg = (s: number, ja: number, jb: number): string => {
    const [a, b] = [node(ja, s), node(jb, s)];
    const edge = ja === 0 || jb === 0 ? 0 : ja === COLS || jb === COLS ? COLS : -1;
    // a seam that runs to the quilt's outer edge keeps level for most of its way, and droops at the end
    if (edge >= 0 && (s === 1 || s === 2)) {
      const [inner, outer] = ja === edge ? [b, a] : [a, b];
      return `Q${P([outer[0] * 0.62 + inner[0] * 0.38, inner[1] + BOW[s]])} ${P(b)}`;
    }
    return `Q${P(mid(a, b, 0, BOW[s]))} ${P(b)}`;
  };

  // ---- the patches: two rows on the top, the row that wraps over the roll, two rows down the drop ----
  const ROWS = [[0, 1], [1, 2], [2, 5], [5, 6], [6, 7]];
  const fill = ["", "", "", ""];
  ROWS.forEach(([sa, sb], r) => {
    for (let j = 0; j < COLS; j++) fill[colour(j, r)] += `M${P(node(j, sa))}${rowSeg(sa, j, j + 1)}${colSeg(j + 1, sa, sb)}${rowSeg(sb, j + 1, j)}${colSeg(j, sb, sa)}Z`;
  });
  const whole = `M${P(node(0, 0))}L${P(node(COLS, 0))}${colSeg(COLS, 0, 7)}L${P(node(0, 7))}${colSeg(0, 7, 0)}Z`;
  const silL = `M${P(node(0, 0))}${colSeg(0, 0, 7)}`;
  const silR = `M${P(node(COLS, 0))}${colSeg(COLS, 0, 7)}`;

  // ---- the seams, as four paths (the definitions keep each once) ----
  const across = (list: number[]) => list.map((s) => `M${P(node(0, s))}${Array.from({ length: COLS }, (_, j) => rowSeg(s, j, j + 1)).join("")}`).join("");
  const seamsTop = across([1, 2]);
  const seamsDrop = across([5, 6]);
  let seamsDown = "";
  for (let j = 1; j < COLS; j++) seamsDown += `M${P(node(j, 0))}${colSeg(j, 0, 7)}`;
  // the swell of each column: a line down it, a little toward the lamp from its middle
  let ridges = "";
  for (let j = 0; j < COLS; j++) {
    const u = -HW + (j + 0.42) * CW;
    const xf = n1(CX + u * KN);
    ridges += `M${n1(CX + u * kOf(SEAMS[0]))} ${SEAMS[0]}L${n1(CX + u * kOf(YN - 9))} ${YN - 9}Q${xf} ${YN} ${xf} ${YN + 9}V${FOOT}`;
  }
  /** A kept path drawn again: its colour, its width, how strong, and how far it is moved. */
  const again = (id: string, color: string, w: number, op: number, move = "", more = "") =>
    `<use href="#${id}" xlink:href="#${id}" fill="none" stroke="${color}" stroke-width="${w}" opacity="${op}"${move ? ` transform="translate(${move})"` : ""}${more}/>`;
  // Each seam is a valley, lit from the lamp's side and above: shade on the flank turned away (to a
  // seam's left, or above it), light on the flank turned to it (to its right, or below it).
  const valleys =
    again("bdsc", ink, 12, 0.05, "-5 0") + again("bdsc", ink, 7, 0.06, "-3 0") + again("bdsc", ink, 3.2, 0.08, "-1.3 0") + again("bdsc", LITE, 8, 0.15, "4.6 0") + again("bdsc", LITE, 3.4, 0.22, "2.4 0") +
    again("bdsl", ink, 9, 0.05, "0 -4") + again("bdsl", ink, 5.4, 0.06, "0 -2.5") + again("bdsl", ink, 2.6, 0.08, "0 -1.1") + again("bdsl", LITE, 6, 0.15, "0 3.7") + again("bdsl", LITE, 2.8, 0.22, "0 2") +
    again("bdsd", ink, 11, 0.035, "0 -4.6") + again("bdsd", ink, 6, 0.045, "0 -2.7") + again("bdsd", ink, 2.8, 0.055, "0 -1.2") + again("bdsd", LITE, 7, 0.08, "0 4") + again("bdsd", LITE, 3, 0.12, "0 2.1");
  // the swell of every patch: a broad light down each column, and one across each row
  const rowLight = (k: number, ya: number, yb: number, op: number) =>
    `<defs>${lin(`bdr${k}`, 0, ya, 0, yb, [[0, LITE, 0], [0.38, LITE, op], [0.82, LITE, 0]])}</defs><rect x="110" y="${n1(ya)}" width="980" height="${n1(yb - ya)}" fill="url(#bdr${k})"/>`;
  const swells =
    again("bdrg", LITE, 58, 0.05) + again("bdrg", LITE, 38, 0.06) + again("bdrg", LITE, 18, 0.06) +
    rowLight(0, SEAMS[0], SEAMS[1], 0.16) + rowLight(1, SEAMS[1], SEAMS[2], 0.17) + rowLight(3, D1, D2, 0.15) + rowLight(4, D2, D2 + DROP, 0.15);
  // the roll's crest: a soft light along the top's near edge, round both corners and up each side
  const crestD = `M180 416C170 434 164 440 161 450C152 480 172 ${YN - 9} 240 ${YN - 9}H960C1028 ${YN - 9} 1048 480 1039 450C1036 440 1030 434 1020 416`;
  const crest = [[18, 0.055], [11, 0.065], [5, 0.07]].map(([w, op]) => `<path d="${crestD}" fill="none" stroke="${LITE}" stroke-width="${w}" opacity="${op}" stroke-linecap="round"/>`).join("");
  // shade that wraps round the quilt's whole outer edge (half of each line is cut away with the
  // quilt's shape): less on the lamp's side, more on the far one
  const wraps =
    again("bdsi", ink, 60, 0.03) + again("bdsi", ink, 36, 0.035) + again("bdsi", ink, 16, 0.045) +
    again("bdsj", ink, 72, 0.04) + again("bdsj", ink, 46, 0.045) + again("bdsj", ink, 24, 0.05) + again("bdsj", ink, 10, 0.055);
  // the drop's own shade, ruled: lines that thicken toward the floor
  let rule = "";
  for (const [from, to, w, op] of [[524, 552, 0.8, 0.1], [552, 586, 1, 0.16], [586, 614, 1.2, 0.22], [614, 640, 1.4, 0.28]]) {
    let d = "";
    for (let y = from; y < to; y += 4.5) d += `M116 ${n1(y)}H1084`;
    rule += `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" opacity="${op}"/>`;
  }
  // a tie where two seams cross (two short threads), and three short puckers round it
  let ties = "";
  let puckers = "";
  for (let j = 1; j < COLS; j++) {
    for (const s of [1, 2, 5, 6]) {
      const [x, y] = node(j, s);
      const v = s < 3 ? 0.46 : 1; // on the bed's top a length that lies away from the viewer is drawn shorter
      ties += `M${n1(x - 2.4)} ${n1(y - 2.6 * v)}L${n1(x + 2.4)} ${n1(y + 2.6 * v)}M${n1(x - 2.4)} ${n1(y + 2.6 * v)}L${n1(x + 2.4)} ${n1(y - 2.6 * v)}`;
      [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sy], i) => {
        if (i === (j + s) % 4) return; // three of the four
        const L = (i + j) % 2 ? 9 : 6.5;
        puckers += `M${n1(x + sx * 4.4)} ${n1(y + sy * 3.4 * v)}l${n1(sx * L)} ${n1(sy * L * 0.6 * v)}`;
      });
    }
  }
  // three long soft folds under each round corner, where the quilt hangs from it: a line, a shade
  // on the side turned from the lamp (a sliver that comes to a point at both ends), a faint light on the other
  let foldLine = "";
  let foldShade = "";
  let foldLite = "";
  for (const s of [1, -1]) {
    for (const [x0, y0, sway, len] of [[146, 513, 5, 124], [171, 517, -4.2, 100], [201, 521, 3, 56]]) {
      const x = s === 1 ? x0 : 2 * CX - x0;
      const F = (dx: number, f: number) => `${n1(x + dx)} ${n1(y0 + len * f)}`;
      foldLine += `M${F(0, 0)}C${F(-sway, 0.33)} ${F(sway * 1.3, 0.66)} ${F(sway * 0.4, 1)}`;
      foldShade += `M${F(0, 0)}C${F(-sway, 0.33)} ${F(sway * 1.3, 0.66)} ${F(sway * 0.4, 1)}C${F(sway * 1.3 + 11, 0.66)} ${F(-sway + 11, 0.33)} ${F(0, 0)}Z`;
      foldLite += `M${F(-2.6, 0.04)}C${F(-sway - 3.6, 0.33)} ${F(sway * 1.3 - 3.6, 0.66)} ${F(sway * 0.4 - 2.4, 0.97)}`;
    }
  }
  // The four cloths' prints: a lattice on the gold, a slant on the blue, uprights on the rose, spots
  // on the cream. Each is ruled over the whole quilt and clipped to its own colour's patches.
  const box = [116, YQ, 1084, Y1 + 1] as const;
  const cloth = (i: number, inner: string) => `<clipPath id="bdk${i}"><path d="${fill[i]}"/></clipPath><g clip-path="url(#bdk${i})">${inner}</g>`;
  const prints =
    `<defs><path id="bdsn" d="${slantD(...box, 4.2, -1)}"/></defs>` +
    cloth(0, ruled(slantD(...box, 4.2, 1), ink, 0.9, 0.12) + again("bdsn", ink, 0.9, 0.07)) +
    cloth(1, again("bdsn", ink, 0.9, 0.14)) +
    cloth(2, ruled(uprightD(116, 1084, YQ, Y1 + 1, 4), ink, 0.9, 0.11)) +
    cloth(3, `<path d="${spotsD(...box)}" fill="none" stroke="${thread}" stroke-width="1.35" stroke-dasharray="1.35 3.6" opacity="0.3"/>`);
  const dash = ` stroke-dasharray="3.6 2.8"`;
  return `<defs><path id="bdsl" d="${seamsTop}"/><path id="bdsd" d="${seamsDrop}"/><path id="bdsc" d="${seamsDown}"/><path id="bdrg" d="${ridges}"/><path id="bdsi" d="${silL}"/><path id="bdsj" d="${silR}"/><clipPath id="bdkq"><path d="${whole}"/></clipPath></defs>
    ${QUILT.map((c, i) => `<path d="${fill[i]}" fill="${c}"/>`).join("")}
    ${prints}
    <g clip-path="url(#bdkq)">${swells}${valleys}
      <rect x="110" y="${YQ}" width="980" height="16" fill="url(#bdqf)"/><rect x="110" y="${YQ - 10}" width="980" height="116" fill="url(#bdpool)"/>${crest}
      <rect x="110" y="${YN - 12}" width="980" height="${n1(Y1 + 12 - YN + 12)}" fill="url(#bddp)"/>${rule}${wraps}
      <path d="${foldShade}" fill="${ink}" opacity="0.08"/><path d="${foldLite}" fill="none" stroke="${LITE}" stroke-width="1.3" opacity="0.14" stroke-linecap="round"/>
      <path d="${foldLine}" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.24" stroke-linecap="round"/></g>
    ${again("bdsl", ink, 1.2, 0.42)}${again("bdsd", ink, 1.1, 0.34)}${again("bdsc", ink, 1.2, 0.42)}
    ${again("bdsl", thread, 0.9, 0.5, "0 -2.1", dash)}${again("bdsl", thread, 0.9, 0.5, "0 2.2", dash)}${again("bdsd", thread, 0.9, 0.5, "0 -3", dash)}${again("bdsd", thread, 0.9, 0.5, "0 3", dash)}${again("bdsc", thread, 0.9, 0.5, "-2.6 0", dash)}${again("bdsc", thread, 0.9, 0.5, "2.6 0", dash)}
    <path d="${puckers}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.3" stroke-linecap="round"/>
    <path d="${ties}" fill="none" stroke="${thread}" stroke-width="1.1" stroke-linecap="round" opacity="0.75"/>
    <path d="${silL}${silR}" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
}

// ---------------------------------------------------------------------------------------------
// The bedside table, at the left: it stands against the wall beside the bed, so its top runs back to
// the same vanishing point, and its right side shows (it faces the middle). The quilt's corner
// passes in front of its lower right.
//
// It is WIDER than what shows, and the card's left edge cuts it (the owner, of version 1, whose two
// drawers sat whole inside the card: "The drawers on the bedside table don't have to be squeezed to
// fit inside the frame... so the knobs are farther to the left and it looks like the drawers extend
// beyond the frame a little bit"). Each drawer runs on past the edge, and its knob is in the
// drawer's own middle, which is near the card's edge.
// ---------------------------------------------------------------------------------------------
const NK = 1.045; // how much nearer its front is than the wall
const NTOP = YH - 12 - VY; // its top, under the vanishing point, at the wall
const NS = { xb: CX - HW - PW, xf: n1(CX - (HW + PW) * NK), yb: n1(VY + NTOP), yf: n1(VY + NTOP * NK), foot: n1(VY + FL * NK) };
function nightstand(): string {
  const { xb, xf, yb, yf, foot } = NS;
  const L = X0 - 8;
  const slab = 7;
  const drawer = (y0: number, y1: number) => {
    const [a, b] = [X0 - 50, n1(xf - 9)]; // it begins beyond the card's edge
    const m = n1((a + b) / 2);
    const ym = n1((y0 + y1) / 2);
    return `<rect x="${a}" y="${y0}" width="${n1(b - a)}" height="${y1 - y0}" rx="2" fill="${wood}" stroke="${ink}" stroke-width="1.6"/>${ruled(levelD(a, b, y0, y1, 4), ink, 1, 0.15)}
      <rect x="${a + 4.5}" y="${y0 + 4.5}" width="${n1(b - a - 9)}" height="${y1 - y0 - 9}" rx="1.2" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.45"/>
      <path d="M${a + 2.2} ${y1 - 2}V${y0 + 2.2}H${b - 2}" fill="none" stroke="${woodLite}" stroke-width="1.2" opacity="0.7"/>
      <circle cx="${m}" cy="${ym}" r="5.4" fill="${gold}" stroke="${ink}" stroke-width="1.5"/><circle cx="${m}" cy="${ym}" r="2" fill="${goldLite}" stroke="${ink}" stroke-width="0.8"/>
      <path d="M${n1(m - 3.6)} ${n1(ym + 7.4)}H${n1(m + 5)}" stroke="${ink}" stroke-width="1" opacity="0.35"/>`;
  };
  const side = `M${xf} ${yf}L${xb} ${yb}V${YWALL}L${xf} ${foot}Z`;
  // the side's upright ruling, each line cut to the side's own slanted top and foot
  let sideRule = "";
  for (let x = Math.ceil((xf - 2) / 4) * 4 + 2; x <= xb; x += 4) {
    const t = (x - xf) / (xb - xf);
    sideRule += `M${x} ${n1(yf + t * (yb - yf))}V${n1(foot + t * (YWALL - foot))}`;
  }
  const front = `M${L} ${n1(yf + slab)}H${xf}V${foot - 8}H${L}Z`;
  const top = `M${L} ${yb}H${xb}L${xf} ${yf}H${L}Z`;
  return `<path d="${side}" fill="${woodDeep}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>${ruled(sideRule, ink, 1, 0.13)}
    <path d="${front}" fill="${woodDeep}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>${ruled(levelD(L, xf, yf + slab, foot - 8, 4), ink, 1, 0.15)}
    ${drawer(436, 476)}${drawer(484, 548)}
    <path d="M${L} ${foot - 19}H${xf + 2.5}V${foot - 8}H${L}Z" fill="${wood}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/><path d="M${L} ${foot - 15}H${xf + 2}" stroke="${ink}" stroke-width="0.9" opacity="0.4"/>
    <path d="M${n1(xf - 30)} ${foot - 8}H${xf + 1}V${foot}H${n1(xf - 20)}Q${n1(xf - 27)} ${foot - 1} ${n1(xf - 30)} ${foot - 8}Z" fill="${woodDeep}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="${top}" fill="${woodLite}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M${L} ${n1(yb + 9)}H${n1(xb - 5.2)}M${L} ${n1(yb + 20)}H${n1(xb - 11.6)}" stroke="${ink}" stroke-width="0.9" opacity="0.22"/>
    <ellipse cx="${LX}" cy="${n1(LFOOT + 1)}" rx="56" ry="13" fill="url(#bdtp)"/>
    <path d="M${L} ${yf}H${xf + 2.4}V${n1(yf + slab)}H${L}Z" fill="${wood}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><path d="M${L} ${n1(yf + 3.4)}H${xf + 2}" stroke="${ink}" stroke-width="0.9" opacity="0.4"/>`;
}

// ---------------------------------------------------------------------------------------------
// The bedside lamp. Version 1 had a glowing crescent-moon night-light ("cool but it's redundant
// with the moon in the window"); version 2 offered a lamp and a candle, and the owner chose the
// lamp: "i like the lamp, but the light coming from it is too intense". So this is a low, soft
// glow, as a bedside lamp gives at night: about half the light version 2 had on the wall and on
// the table, a shade of warm cream that is lit from inside (never a bright white-yellow), and no
// rays round it (they read as a burst). It must still read as LIT on a phone: its shade is the
// lightest warm thing at the card's left.
// ---------------------------------------------------------------------------------------------
const LX = 82; // where it stands
const LY = 326; // the shade's middle: where its light comes from
/** Where its foot stands on the table's top. */
const LFOOT = n1(VY + NTOP * 1.021);

/** The lamp: an empire shade of pleated cloth with a scalloped hem, lit from inside, on a turned brass base with a round body. */
function lamp(): string {
  const fy = LFOOT;
  const [st, sb, ht, hb] = [303, 346, 15, 31]; // the shade: its top, its foot, and half its width at each
  let hem = "";
  for (let i = 0; i < 6; i++) hem += `q${n1(-hb / 6)} 4.6 ${n1(-hb / 3)} 0`;
  const shade = `M${LX - ht} ${st}H${LX + ht}Q${LX + ht + 3} ${st + 24} ${LX + hb} ${sb}${hem}Q${LX - ht - 3} ${st + 24} ${LX - ht} ${st}Z`;
  let pleats = "";
  for (let i = -4; i <= 4; i++) pleats += `M${n1(LX + i * 3.2)} ${st + 3}Q${n1(LX + i * 4.3)} ${st + 24} ${n1(LX + i * 6.7)} ${sb - 1}`;
  const body = `M${LX - 3.4} ${sb + 1}V${sb + 9}C${LX - 13} ${sb + 12} ${LX - 14} ${sb + 30} ${LX - 5} ${sb + 36}V${n1(fy - 9.5)}H${LX + 5}V${sb + 36}C${LX + 14} ${sb + 30} ${LX + 13} ${sb + 12} ${LX + 3.4} ${sb + 9}V${sb + 1}Z`;
  const foot = `M${LX - 16} ${fy}C${LX - 16} ${n1(fy - 4.5)} ${LX - 7} ${n1(fy - 6)} ${LX - 5} ${n1(fy - 9.5)}H${LX + 5}C${LX + 7} ${n1(fy - 6)} ${LX + 16} ${n1(fy - 4.5)} ${LX + 16} ${fy}Q${LX} ${n1(fy + 4.6)} ${LX - 16} ${fy}Z`;
  return `<ellipse cx="${LX}" cy="${n1(fy + 1.5)}" rx="21" ry="4.4" fill="${ink}" opacity="0.2"/>
    <path d="${foot}" fill="${gold}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="${body}" fill="${gold}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
    <rect x="${LX - 6.5}" y="${sb + 35}" width="13" height="4" rx="1.6" fill="${goldLite}" stroke="${ink}" stroke-width="1.2"/>
    <path d="M${LX - 8.4} ${sb + 16}Q${LX - 10.2} ${sb + 22} ${LX - 7.6} ${sb + 28}" fill="none" stroke="${goldLite}" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>
    <path d="M${LX + 7.8} ${sb + 14}Q${LX + 10.6} ${sb + 22} ${LX + 6.6} ${sb + 31}M${LX + 4.6} ${sb + 12.4}Q${LX + 7.4} ${sb + 22} ${LX + 3.6} ${sb + 33}M${LX - 10} ${n1(fy - 2.4)}Q${LX} ${n1(fy + 0.6)} ${LX + 10} ${n1(fy - 2.4)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.45"/>
    <path d="${shade}" fill="#ead6a4" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/><path d="${shade}" fill="url(#bdcr)"/>
    <path d="${pleats}" fill="none" stroke="${goldDeep}" stroke-width="0.9" opacity="0.5"/>
    <path d="M${LX - hb + 3.4} ${sb - 5}Q${LX} ${sb - 3.4} ${LX + hb - 3.4} ${sb - 5}" fill="none" stroke="${goldDeep}" stroke-width="1.3" opacity="0.7"/>
    <rect x="${LX - ht - 1}" y="${st - 2.6}" width="${ht * 2 + 2}" height="5.2" rx="2" fill="${gold}" stroke="${ink}" stroke-width="1.5"/>
    <path d="M${LX} ${st - 2.6}V${st - 6.4}" stroke="${ink}" stroke-width="2.6"/><circle cx="${LX}" cy="${st - 8.6}" r="2.8" fill="${gold}" stroke="${ink}" stroke-width="1.2"/>`;
}

/** A book lying on the table, a ribbon marking the place. */
function book(): string {
  const [x, y] = [104.5, 399]; // its near corner 4 units in from the table's edge, never balanced on it
  // its two sides run back to the vanishing point, as the table's top does: both lean right
  return `<path d="M${x} ${y}L${x + 4} ${y - 6.5}H${n1(x + 27.8)}L${x + 24} ${y}Z" fill="${plum}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M${n1(x + 5.4)} ${y - 4.6}H${n1(x + 24.6)}M${n1(x + 3.8)} ${y - 2}H${n1(x + 23.2)}" stroke="${goldLite}" stroke-width="0.9" opacity="0.8"/>
    <rect x="${x}" y="${y}" width="24" height="5" fill="${linen}" stroke="${ink}" stroke-width="1.2"/><path d="M${x + 1} ${y + 1.7}H${x + 23}M${x + 1} ${y + 3.4}H${x + 23}" stroke="${ink}" stroke-width="0.7" opacity="0.4"/>
    <path d="M${x - 0.8} ${y + 5}H${x + 24.8}V${y + 7.2}H${x - 0.8}Z" fill="${plumDeep}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M${x + 15} ${y + 5}v8.4l2.3 -2.2l2.3 2.2v-8.4Z" fill="${rose}" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>`;
}

// ---------------------------------------------------------------------------------------------
// The slippers: a pair, side by side on the boards, seen from a little above and from behind (the
// owner, of version 1's: they "don't look slipper-like enough and it looks like they're stacked
// on top of each other rather than one behind the other"). Each is a slipper as one is made: a
// sole with its edge, an insole in the open back, a rounded toe that covers the front half, the
// soft collar of its opening, and a pom-pom. Each is drawn flat on the floor and then laid back
// as the boards are: a length that runs away from the viewer is drawn LIE of its size and leans
// toward the vanishing point. The right one is nearer: a touch lower and larger, it overlaps the
// left one and runs a little off the card.
// ---------------------------------------------------------------------------------------------
const LIE = 0.62;
/** A pom-pom: a small ball of wool, its rim seven tufts. */
function pomD(x: number, y: number, r: number): string {
  let d = "";
  for (let i = 0; i < 7; i++) {
    const [a0, a1] = [(i / 7) * Math.PI * 2, ((i + 1) / 7) * Math.PI * 2];
    const am = (a0 + a1) / 2;
    if (!i) d += `M${n1(x + r * Math.cos(a0))} ${n1(y + r * Math.sin(a0))}`;
    d += `Q${n1(x + r * 1.5 * Math.cos(am))} ${n1(y + r * 1.5 * Math.sin(am))} ${n1(x + r * Math.cos(a1))} ${n1(y + r * Math.sin(a1))}`;
  }
  return d + "Z";
}
/** One slipper, its middle on the floor at (cx, cy), `k` its size; its toe points away from the viewer. */
function slipper(cx: number, cy: number, k: number): string {
  const lean = (cx - CX) / (cy - VY); // how far a thing here leans for each unit it runs back
  /** A point of the slipper in its own measures (x across, y from its heel (+) to its toe (-)), put on the card. */
  const xy = (x: number, y: number): Pt => [n1(cx + (x + lean * LIE * y) * k), n1(cy + LIE * y * k)];
  const P = (x: number, y: number) => xy(x, y).join(" ");
  const sole = `M${P(0, 34)}C${P(10, 34)} ${P(15, 27)} ${P(15, 15)}C${P(15, 3)} ${P(17, -9)} ${P(15.4, -21)}C${P(13.4, -31)} ${P(7, -35)} ${P(0, -35)}C${P(-7, -35)} ${P(-13.4, -31)} ${P(-15.4, -21)}C${P(-17, -9)} ${P(-15, 3)} ${P(-15, 15)}C${P(-15, 27)} ${P(-10, 34)} ${P(0, 34)}Z`;
  const insole = `M${P(0, 30)}C${P(8, 30)} ${P(11.4, 24)} ${P(11.4, 14)}L${P(11.8, -8)}H${xy(-11.8, -8)[0]}L${P(-11.4, 14)}C${P(-11.4, 24)} ${P(-8, 30)} ${P(0, 30)}Z`;
  const mouth = `M${P(-13, 2)}Q${P(0, -12)} ${P(13, 2)}Q${P(0, -3)} ${P(-13, 2)}Z`;
  const toe = `M${P(-16, 2)}C${P(-18, -9)} ${P(-16.6, -22)} ${P(-14, -28)}C${P(-11, -34)} ${P(-6, -36.5)} ${P(0, -36.5)}C${P(6, -36.5)} ${P(11, -34)} ${P(14, -28)}C${P(16.6, -22)} ${P(18, -9)} ${P(16, 2)}Q${P(0, -13)} ${P(-16, 2)}Z`;
  const collar = `M${P(-16, 2)}Q${P(0, -13)} ${P(16, 2)}`;
  const pom = xy(0, -22);
  return `<path d="${sole}" transform="translate(0 ${n1(3.4 * k)})" fill="#cdbf9f" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
    <path d="${sole}" fill="${linen}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
    <path d="${insole}" fill="#eadcc0" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.5" stroke-linejoin="round"/>
    <path d="${mouth}" fill="#74454f"/>
    <path d="${toe}" fill="${rose}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M${P(9, -31)}Q${P(14.6, -20)} ${P(13.4, -6)}M${P(5, -33.6)}Q${P(11, -21)} ${P(10, -9)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.35"/>
    <path d="${collar}" fill="none" stroke="${ink}" stroke-width="${n1(6.4 * k)}" stroke-linecap="round"/><path d="${collar}" fill="none" stroke="${linen}" stroke-width="${n1(3.8 * k)}" stroke-linecap="round"/>
    <path d="${pomD(pom[0], pom[1], n1(4 * k))}" fill="#fffaf0" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M${n1(pom[0] - 2.2)} ${n1(pom[1] + 1.2)}q2.2 1.6 4.4 0" fill="none" stroke="${ink}" stroke-width="0.8" stroke-linecap="round" opacity="0.35"/>`;
}
function slippers(): string {
  return `<path d="M1098 606.4H1128M1102 609.6H1125M1124 620H${X1}M1128 623.4H${X1}M1134 626.8H${X1}" fill="none" stroke="${ink}" stroke-width="1.4" stroke-linecap="round" opacity="0.5"/>
    ${slipper(1103, 582, 1.06)}${slipper(1136, 590, 1.15)}`;
}

/**
 * ADDED to his draft, and easy to strike (it is one call below): a small framed print on the left
 * wall, in the lamp's light, so the window at the right has something across from it. A sheep
 * jumping a fence: counting sheep.
 *
 * Version 2 (the owner: "I think the sheep picture could maybe be a little bit larger"): the same
 * drawing at 1.3 times its size, about the same middle. Its lines keep the weight they had.
 * Version 3 ("move the sheep picture a little to the right?"): 42 units to the right, with its cord
 * and nail. Its middle is at x 200: over the bed's left post, clear of the lamp's glow.
 */
function print(): string {
  const K = 1.3;
  const [w, h] = [112, 86];
  const [X, Y] = [n1(200 - (w * K) / 2), n1(139 - (h * K) / 2)];
  /** A line's weight, written so that it prints at `v` once the drawing is enlarged. */
  const sw = (v: number) => Number((v / K).toFixed(2));
  const [px, py, pw, ph] = [15, 15, w - 30, h - 30];
  const body: [number, number, number][] = [[36, 19.5, 5.4], [42, 16, 5.6], [48.6, 16.6, 5.4], [52.6, 21, 5], [47, 23.6, 5.6], [40, 23.6, 5.4]];
  let wool = "";
  for (const [cx, cy, r] of body) wool += dot(px + cx, py + cy, r);
  const nail = [w / 2, -25];
  return `<g transform="translate(${X} ${Y}) scale(${K})">
    <path d="M16 1L${nail[0]} ${nail[1]}L${w - 16} 1" fill="none" stroke="${ink}" stroke-width="${sw(1.3)}" opacity="0.7" stroke-linejoin="round"/><circle cx="${nail[0]}" cy="${nail[1]}" r="2.2" fill="${gold}" stroke="${ink}" stroke-width="${sw(1.1)}"/>
    <rect x="2.6" y="3.4" width="${w}" height="${h}" rx="2.6" fill="${ink}" opacity="0.2"/>
    <rect x="0" y="0" width="${w}" height="${h}" rx="2.6" fill="${gold}" stroke="${ink}" stroke-width="${sw(2.4)}"/>
    <rect x="4" y="4" width="${w - 8}" height="${h - 8}" rx="1.4" fill="none" stroke="${goldLite}" stroke-width="${sw(1.7)}"/>
    <rect x="8" y="8" width="${w - 16}" height="${h - 16}" fill="${linen}" stroke="${ink}" stroke-width="${sw(1.4)}"/>
    <rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="#b4bed6" stroke="${ink}" stroke-width="${sw(1)}"/>${ruled(levelD(px, px + pw, py, py + ph, 3), ink, sw(1), 0.3)}
    <path d="${starD(px + 12, py + 11, 3.4)}${starD(px + 70, py + 9, 2.6)}${starD(px + 26, py + 6, 1.8)}" fill="${linen}"/>
    <path d="M${px} ${py + 41}Q${px + 40} ${py + 31} ${px + pw} ${py + 40}V${py + ph}H${px}Z" fill="#c9cdae" stroke="${ink}" stroke-width="${sw(1)}" stroke-linejoin="round"/>
    <path d="M${px + 24} ${py + 33}V${py + 48}M${px + 42} ${py + 31.5}V${py + 47}M${px + 60} ${py + 33}V${py + 48}" stroke="${ink}" stroke-width="${sw(1.8)}" stroke-linecap="round"/><path d="M${px + 18} ${py + 37}H${px + 66}M${px + 18} ${py + 42.5}H${px + 66}" stroke="${ink}" stroke-width="${sw(1.1)}"/>
    <path d="M${px + 37} ${py + 26}l-4 5M${px + 42} ${py + 28}l-1.6 5.4M${px + 49} ${py + 28}l2 5.2M${px + 54} ${py + 25}l4.6 3.6" stroke="${ink}" stroke-width="${sw(1.3)}" stroke-linecap="round"/>
    <circle cx="${n1(px + 31.6)}" cy="${n1(py + 18.4)}" r="2.3" fill="${linen}" stroke="${ink}" stroke-width="${sw(1)}"/>
    <path d="${wool}" fill="${linen}" stroke="${ink}" stroke-width="${sw(2.6)}"/><path d="${wool}" fill="#fbf6e9"/>
    <ellipse cx="${n1(px + 58.6)}" cy="${n1(py + 17.4)}" rx="3.9" ry="3.1" transform="rotate(24 ${n1(px + 58.6)} ${n1(py + 17.4)})" fill="#3d3346" stroke="${ink}" stroke-width="${sw(0.9)}"/>
    <path d="M${n1(px + 56)} ${n1(py + 14.2)}l-2.6 -2.4" stroke="#3d3346" stroke-width="${sw(1.6)}" stroke-linecap="round"/></g>`;
}

export function bedtime(): string {
  // ---- the wall: his night blue, ruled, with his small stars as a wallpaper repeat. All of it is
  // real lines and shapes, drawn only where the wall shows: above the headboard, and down each side
  // of the bed (to the nightstand's top at the left, to the baseboard at the right). ----
  const wallFoot = (x: number) => (x < 150 ? 390 : x > 1050 ? n1(YWALL - 17) : 302);
  let wallRule = "";
  for (let x = X0 + 0.5; x < X1; x += 5) wallRule += `M${n1(x)} ${Y0}V${wallFoot(x)}`;
  // the repeat: a tile 92 by 80, its corner at (X0 + 14, Y0 + 6); in it a large star, a small star,
  // two spots, and two pin stripes
  const [TW, TH, TX, TY] = [92, 80, X0 + 14, Y0 + 6];
  const seen = (x: number, y: number, r: number) => x + r > X0 && x - r < X1 && y + r > Y0 && y - r < Math.max(wallFoot(x - r), wallFoot(x + r));
  let stripes = "";
  let bigStars = "";
  let smallStars = "";
  let wallSpots = "";
  for (let i = -1; i <= 12; i++) {
    const ox = TX + i * TW;
    for (const x of [ox + 0.6, ox + 46.6]) if (x > X0 && x < X1) stripes += `M${n1(x)} ${Y0}V${wallFoot(x)}`;
    for (let j = -1; j <= 7; j++) {
      const oy = TY + j * TH;
      if (seen(ox + 23, oy + 20, 6.2)) bigStars += starD(ox + 23, oy + 20, 6.2);
      if (seen(ox + 69, oy + 60, 4.4)) smallStars += starD(ox + 69, oy + 60, 4.4);
      if (seen(ox + 69, oy + 20, 1.2)) wallSpots += dot(ox + 69, oy + 20, 1.2);
      if (seen(ox + 23, oy + 60, 1.2)) wallSpots += dot(ox + 23, oy + 60, 1.2);
    }
  }

  // ---- the floor: boards that run to the vanishing point, seen only in the two lower corners ----
  let boards = "";
  for (let u = 404; u <= 640; u += 26) boards += `M${fx(u, YWALL)} ${YWALL}L${fx(u, Y1 + 4)} ${Y1 + 4}M${fx(-u, YWALL)} ${YWALL}L${fx(-u, Y1 + 4)} ${Y1 + 4}`;
  const ends = `M${fx(508, 566)} 566H${fx(534, 566)}M${fx(456, 612)} 612H${fx(482, 612)}M${fx(482, 548)} 548H${fx(508, 548)}M${fx(-482, 604)} 604H${fx(-456, 604)}M${fx(-534, 618)} 618H${fx(-508, 618)}`;
  const xl = bx(-HW, YN); // where the bed's square corner was: the table's shadow stops short of it

  const post0 = CX - HW - PW;
  const post1 = CX + HW;
  const [hl, hr] = [HANG, mir(HANG)]; // the quilt's two hanging edges
  return `<defs>${clip("bdw")}
    <clipPath id="bdgl"><path d="${GLASS}"/></clipPath>
    <radialGradient id="bdglow" gradientUnits="userSpaceOnUse" cx="${LX}" cy="${LY}" r="210" gradientTransform="translate(0 ${LY}) scale(1 1.25) translate(0 ${-LY})">${stops([[0, glow, 0.3], [0.2, glow, 0.19], [0.52, glow, 0.08], [1, glow, 0]])}</radialGradient>
    ${rad("bdglo2", LX, LY, 120, [[0, glow, 0.22], [0.4, glow, 0.09], [1, glow, 0]])}
    ${rad("bdmg", MOON[0], MOON[1], 84, [[0, moon, 0.5], [0.4, moon, 0.18], [1, moon, 0]])}
    ${rad("bdcr", LX, LY + 6, 38, [[0, "#fff3cc", 0.62], [0.55, "#fff3cc", 0.24], [1, "#fff3cc", 0]])}
    ${pool("bdtp", LX, n1(LFOOT + 1), 52, 12, "#fff3cf", 0.3)}
    ${pool("bdwl", CX, 250, 560, 168, "#b3c0e4", 0.3)}${pool("bdhl", CX, 300, 460, 96, "#ffe9bd", 0.42)}${pool("bdpool", CX, 456, 470, 52, "#fff6de", 0.4)}
    ${lin("bdps", 0, 362, 0, YS + 3, [[0, ink, 0], [1, ink, 0.15]])}
    ${lin("bdqf", 0, YQ, 0, YQ + 14, [[0, ink, 0.2], [1, ink, 0]])}
    ${lin("bddp", 0, YN - 12, 0, Y1, [[0, ink, 0], [0.17, ink, 0.16], [1, ink, 0.3]])}
    ${lin("bdfs", 0, YWALL, 0, YWALL + 26, [[0, ink, 0.3], [1, ink, 0]])}
    ${lin("bdws", CX + HW + PW, 0, CX + HW + PW + 30, 0, [[0, ink, 0.24], [1, ink, 0]])}
    ${lin("bdbs", hr - 2, 0, hr + 40, 0, [[0, ink, 0.34], [1, ink, 0]])}
    ${lin("bdsf", 0, YS, 0, YS + 6, [[0, ink, 0.22], [1, ink, 0]])}</defs>
  <g clip-path="url(#bdw)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${wall}"/>
    ${ruled(wallRule, wallInk, 1, 0.26)}
    <path d="${bigStars}" fill="${starCol}" opacity="0.62"/><path d="${smallStars}" fill="${starCol}" opacity="0.5"/><path d="${wallSpots}" fill="${starCol}" opacity="0.4"/>${ruled(stripes, starCol, 1.2, 0.13)}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="320" fill="url(#bdwl)"/>
    <rect x="${X0}" y="${Y0}" width="420" height="${WIN.h}" fill="url(#bdglow)"/>

    <rect x="${X0}" y="${YWALL - 19}" width="${WIN.w}" height="19" fill="${woodDeep}" stroke="${ink}" stroke-width="1.8"/><path d="M${X0} ${YWALL - 14}H${X1}" stroke="${ink}" stroke-width="0.9" opacity="0.45"/><path d="M${X0} ${YWALL - 17}H${X1}" stroke="${woodLite}" stroke-width="1.4" opacity="0.6"/>
    <rect x="${X0}" y="${YWALL}" width="${WIN.w}" height="${n1(Y1 - YWALL)}" fill="${floor}"/>${ruled(levelD(X0, hl + 6, YWALL, Y1, 5) + levelD(hr - 6, X1, YWALL, Y1, 5), ink, 1, 0.2)}
    <path d="${boards}" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.5"/><path d="${ends}" fill="none" stroke="${ink}" stroke-width="1.4" opacity="0.5"/>
    <rect x="${X0}" y="${YWALL}" width="${WIN.w}" height="26" fill="url(#bdfs)"/>
    <line x1="${X0}" y1="${YWALL}" x2="${X1}" y2="${YWALL}" stroke="${ink}" stroke-width="2.2"/>

    ${casement()}
    ${curtain(WX - WR - 51, 18, 208, false)}${curtain(WX + WR + 51, 18, 208, true)}

    <rect x="${CX + HW + PW}" y="262" width="30" height="${n1(YWALL - 19 - 262)}" fill="url(#bdws)"/>
    <path d="M${CX + HW + PW + 4} 300V${n1(YWALL - 20)}M${CX + HW + PW + 8.4} 300V${n1(YWALL - 20)}M${CX + HW + PW + 13.4} 300V${n1(YWALL - 20)}M${CX + HW + PW + 19} 300V${n1(YWALL - 20)}" stroke="${ink}" stroke-width="1" opacity="0.2"/>
    ${print()}
    ${headboard()}${post(post0)}${post(post1)}
    ${nightstand()}${book()}

    ${pillow(CX - HW + 5, CX - 1, "bdkp1")}${pillow(CX + HW - 5, CX + 1, "bdkp2")}
    <path d="M${bx(-HW, YS)} ${YS}H${bx(HW, YS)}L${bx(HW, YQ)} ${YQ}H${bx(-HW, YQ)}Z" fill="${sheet}" stroke="${ink}" stroke-width="1.5" stroke-opacity="0.75" stroke-linejoin="round"/>
    <rect x="${bx(-HW, YS)}" y="${YS}" width="${n1(bx(HW, YS) - bx(-HW, YS))}" height="6" fill="url(#bdsf)"/>
    <path d="M${bx(-HW + 3, YQ - 3.4)} ${YQ - 3.4}H${bx(HW - 3, YQ - 3.4)}" stroke="${thread}" stroke-width="0.9" stroke-dasharray="3.6 2.8" opacity="0.55"/>

    ${quilt()}
    <path d="${scallopD(curveOf([[bx(-HW, YQ) + 2, YQ], [bx(HW, YQ) - 2, YQ]]), 78, 2)}Z" fill="${sheet}" stroke="${ink}" stroke-width="1" stroke-opacity="0.55" stroke-linejoin="round"/>

    <rect x="${hr - 2}" y="${YWALL}" width="42" height="${n1(Y1 - YWALL)}" fill="url(#bdbs)"/>
    ${slippers()}
    <path d="M${X0} ${NS.foot + 3}H${xl - 6}M${X0} ${NS.foot + 6.4}H${xl - 12}M${X0} ${NS.foot + 9.8}H${xl - 22}" stroke="${ink}" stroke-width="1.4" stroke-linecap="round" opacity="0.5"/>

    ${lamp()}
    <circle cx="${LX}" cy="${LY}" r="150" fill="url(#bdglo2)"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.06"/>
  </g>`;
}
// A DARK face (../scenes DARK_SCENES): the wall and the window are night; the word stands before
// lit wood and pale linen, on a light quilt.
