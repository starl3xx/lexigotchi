/**
 * The Marquee, fifth pass. A close view of a theatre's marquee on a big brick wall at
 * night: a red frame set with bulbs, a pale letter board behind the word, the house's sunburst as
 * its crest, and a gilded ledge the word stands on, seen from a little above.
 *
 * The wall runs off all four sides of the card (the owner, of the third pass: "It should just be
 * the flat building face all the way down", and of its top: "It should just continue up like it's
 * going past the border"). So there is no cornice, no corner stone, no door, and no street. The two
 * windows over the sign are large and cut off by the card's top edge ("We're just kind of getting
 * a peek at the windows"): we see a sill on its corbels, the foot of the stone jambs, and the lower
 * panes. Their lights are out (of the fourth pass: "it should be like a muted blue (like the
 * lights are out)"): night-blue glass with a faint sheen, the curtains dim behind it. The sign is
 * the only light in the picture.
 *
 * The brick is a deep plum ("the building itself can be darker, too, so the marquee is more
 * prominent"), and the sign's bulbs throw a warm glow on it close round the frame. Under the ledge
 * the wall is in the ledge's shadow.
 *
 * THE LEDGE MEETS THE BOARD, AND IS DRAWN IN PERSPECTIVE (of the fourth pass: "the floor doesn't
 * meet the back again... and it doesn't have perspective"). Its back edge is exactly the board's
 * foot: its two back corners ARE the red frame's two lower outer corners (`bx0` and `bx1` at `yb`).
 * From those corners its sides splay toward the viewer, `SPLAY` units each over a depth of 54, so
 * its front edge is plainly longer than its back. Everything on its top (the inlaid border, the
 * seams) runs to the same vanishing point. The board is 10 units narrower at each end than it was,
 * so that the splayed front still clears the card's edge. A chain from each front corner runs
 * straight up and off the top of the card, and a console bracket holds each end from below.
 *
 * The wall is dark, but the word never stands against it: the board behind the word is the
 * picture's palest part, and the ledge under it is lit gold. The light comes from the upper left
 * for everything gilded and for the stone: a lit side on the left of each form, a ruled shade on
 * its right. Nothing is mirrored, so no shade flips.
 */
import { hatch, n1, rng } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { X0, X1, Y0, Y1, clip, mix } from "../faceParts";
import { arc, at, bandD, beadReel, boss, cubic, curveOf, join, offset, pathD, type Curve, type Pt } from "../kit";

const W = 1200;
const CX = W / 2;

const ink = "#33211f";
/** the house red (the Stage's curtains and the Holidays room have the same): here it only tints a brick now and then */
const red = "#a9564f";
/**
 * The sign's frame has a red of its own, truer than the house red above. The owner, 2026-11-29, of
 * the live face: "I wish that the border of the top part of the marquee was more of a true red. I
 * understand that we need to have a little bit of desaturation for the palette that we're going for
 * but it doesn't look red enough to me". Shown three reds beside the live one, he chose this, the
 * first: "N2-A is much better, yeah" (decisions.md #82). It is the frame, its two lit strokes
 * (`frameLite`), and the small half-disc in the crest. Before, the frame and the half-disc were the
 * house red, and the two strokes the house's lit tint, #c98278, which had no other use in this
 * drawing and is gone from this file. The house red stays for the tint on the brick: the wall was
 * not asked about.
 */
const frameRed = "#bc362f";
const frameLite = "#d8756b";
const gold = "#c9a65c";
const goldDeep = "#a8853f";
const goldLite = "#ecd9a0";
const cream = "#f5ecd2";
/** the brick: a deep plum (the third pass had #4b3a4b) */
const wall = "#3a2b3c";
/** what a shadow is drawn in on that wall: the ink is too near the wall's own tone */
const shade = "#1c121d";
const glass = "#fff8de";
// The building's stone: the wall's plum taken toward a rosy cream, a step lighter than the brick.
const blush = "#f0d9cf";
const stone = mix(wall, blush, 0.28);
const stoneLite = mix(wall, blush, 0.44);
const stoneDeep = mix(wall, blush, 0.12);
/** a dark window's glass: a muted night blue, a step lighter and cooler than the brick (the fourth pass had lit glass, #ecd59a) */
const night = "#43536b";

const rad = (deg: number) => (deg * Math.PI) / 180;
const o2 = (v: number) => Number(v.toFixed(2));
const o3 = (v: number) => Number(v.toFixed(3));
const dot = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${n1(r * 2)} 0a${r} ${r} 0 1 0 ${n1(-r * 2)} 0Z`;
/** A point `r` from (cx, cy) at `deg` (0 is to the right, 90 is down), as a path's pair. */
const polar = (cx: number, cy: number, r: number, deg: number) => `${n1(cx + r * Math.cos(rad(deg)))} ${n1(cy + r * Math.sin(rad(deg)))}`;

/**
 * A bulb in its socket, drawn once about (0, 0) and placed with `use`: a soft glow, a petalled gilt
 * collar with its shaded side, and the glass with a glint and its own shade.
 */
function socket(id: string): string {
  const P = 10;
  let rim = "";
  let cuts = "";
  for (let i = 0; i < P; i++) {
    const [a0, a1] = [(i * 360) / P, ((i + 1) * 360) / P];
    if (!i) rim += `M${polar(0, 0, 9.3, a0)}`;
    rim += `Q${polar(0, 0, 12.6, (a0 + a1) / 2)} ${polar(0, 0, 9.3, a1)}`;
    cuts += `M${polar(0, 0, 8.4, a0)}L${polar(0, 0, 9.7, a0)}`;
  }
  return `<g id="${id}"><circle r="15.2" fill="#fff3c4" opacity="0.2"/>
    <path d="${rim}Z" fill="${gold}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M${polar(0, 0, 9.7, -8)}A9.7 9.7 0 0 1 ${polar(0, 0, 9.7, 98)}" fill="none" stroke="${goldDeep}" stroke-width="1.5"/>
    <path d="M${polar(0, 0, 9.8, 168)}A9.8 9.8 0 0 1 ${polar(0, 0, 9.8, 266)}" fill="none" stroke="${goldLite}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="${cuts}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.4"/>
    <circle r="7.7" fill="${glass}" stroke="${ink}" stroke-width="1.1"/>
    <path d="M${polar(0, 0, 5.5, 4)}A5.5 5.5 0 0 1 ${polar(0, 0, 5.5, 100)}" fill="none" stroke="#e9d08a" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="-2.4" cy="-2.5" r="2.2" fill="#ffffff"/></g>`;
}
/** A small bulb for the crest: the same idea, with a plain collar (a petal would be half a unit). */
function smallSocket(id: string): string {
  return `<g id="${id}"><circle r="8" fill="#fff3c4" opacity="0.2"/><circle r="5.7" fill="${gold}" stroke="${ink}" stroke-width="1.2"/>
    <path d="M${polar(0, 0, 4.9, -20)}A4.9 4.9 0 0 1 ${polar(0, 0, 4.9, 110)}" fill="none" stroke="${goldDeep}" stroke-width="1.3"/>
    <circle r="3.8" fill="${glass}" stroke="${ink}" stroke-width="1"/><circle cx="-1.2" cy="-1.2" r="1.1" fill="#ffffff"/></g>`;
}
const use = (id: string, x: number, y: number, k = 1) =>
  `<use href="#${id}" xlink:href="#${id}" ${k === 1 ? `x="${n1(x)}" y="${n1(y)}"` : `transform="translate(${n1(x)} ${n1(y)}) scale(${k})"`}/>`;
/** One socket every `gap` along a curve, one at each end. */
function sockets(id: string, c: Curve, gap: number, k = 1): string {
  const count = Math.max(1, Math.round(c.len / gap));
  let out = "";
  for (let i = 0; i <= count; i++) {
    const q = at(c, (i / count) * c.len);
    out += use(id, q.x, q.y, k);
  }
  return out;
}

/**
 * A small gilt urn standing on (x, base): a plinth, a foot, a knop, a gadrooned bowl with two
 * scrolled handles, a moulded shoulder, a neck, a lid, and a flame. Drawn in its own units and
 * scaled by `k`, so its line widths are divided by `k`.
 */
function urn(x: number, base: number, k: number): string {
  const s = (v: number) => o2(v / k);
  const handle = (m: 1 | -1) => `M${m * 13.5} -31.5c${m * 7} -1.5 ${m * 9.5} 5 ${m * 6} 9.5c${m * -2} 2.5 ${m * -5} 2.5 ${m * -6.5} 1`;
  return `<g transform="translate(${x} ${base}) scale(${k})">
    <path d="${handle(1)}${handle(-1)}" fill="none" stroke="${ink}" stroke-width="${s(3.4)}" stroke-linecap="round"/><path d="${handle(1)}${handle(-1)}" fill="none" stroke="${gold}" stroke-width="${s(1.5)}" stroke-linecap="round"/>
    <rect x="-11" y="-6" width="22" height="6" rx="1" fill="${gold}" stroke="${ink}" stroke-width="${s(1.6)}"/><rect x="3" y="-5" width="7" height="4" fill="${goldDeep}" opacity="0.7"/><path d="M-9 -4.2H1" stroke="${goldLite}" stroke-width="${s(0.9)}"/>
    <path d="M-9 -6Q-4.2 -7 -3.4 -12H3.4Q4.2 -7 9 -6Z" fill="${gold}" stroke="${ink}" stroke-width="${s(1.5)}" stroke-linejoin="round"/>
    <ellipse cx="0" cy="-13.2" rx="5.2" ry="2.4" fill="${gold}" stroke="${ink}" stroke-width="${s(1.4)}"/>
    <path d="M-3 -15C-12 -17 -15 -25 -14.5 -32H14.5C15 -25 12 -17 3 -15Z" fill="${gold}" stroke="${ink}" stroke-width="${s(1.8)}" stroke-linejoin="round"/>
    <path d="M5 -32H14.5C15 -25 12 -17 3 -15Q7.4 -23 5 -32Z" fill="${goldDeep}" opacity="0.85"/><path d="M5 -32H14.5C15 -25 12 -17 3 -15Q7.4 -23 5 -32Z" fill="url(#gh)"/>
    <path d="M-1.4 -15.6Q-7.4 -19 -8.8 -31M0.8 -15.6Q-1.6 -22 -2 -31M2.2 -15.6Q5.6 -21 5.4 -31" fill="none" stroke="${ink}" stroke-width="${s(0.8)}" opacity="0.5"/>
    <path d="M-11.6 -30Q-11.2 -23 -7 -18.4" fill="none" stroke="${goldLite}" stroke-width="${s(1.5)}" stroke-linecap="round"/>
    <rect x="-15.6" y="-36" width="31.2" height="4" rx="1.8" fill="${goldLite}" stroke="${ink}" stroke-width="${s(1.5)}"/><rect x="5" y="-35.2" width="9.6" height="2.4" rx="1" fill="${goldDeep}" opacity="0.6"/>
    <path d="M-12 -36Q-6 -37.5 -6.4 -44H6.4Q6 -37.5 12 -36Z" fill="${gold}" stroke="${ink}" stroke-width="${s(1.5)}" stroke-linejoin="round"/><path d="M2 -44H6.4Q6 -37.5 12 -36H4.6Q3.4 -40 2 -44Z" fill="${goldDeep}" opacity="0.75"/>
    <rect x="-8.2" y="-47" width="16.4" height="3" rx="1.4" fill="${goldLite}" stroke="${ink}" stroke-width="${s(1.4)}"/>
    <path d="M-7 -47Q0 -56 7 -47Z" fill="${gold}" stroke="${ink}" stroke-width="${s(1.5)}" stroke-linejoin="round"/>
    <path d="M0 -52C-4.6 -55.5 -3.2 -60 0 -65C3.2 -60 4.6 -55.5 0 -52Z" fill="${goldLite}" stroke="${ink}" stroke-width="${s(1.3)}" stroke-linejoin="round"/></g>`;
}

/** A brick: 40 long, in courses 12 tall. */
const [BW, BH] = [40, 12];
/**
 * The brick wall as ONE pattern tile: two courses in running bond, pale mortar (a pale line on a
 * dark plate) with the shadow of the course above it under it. No line lies on the tile's edge.
 */
function brick(id: string): string {
  const [a, b] = [BH / 2, BH * 1.5];
  return `<pattern id="${id}" width="${BW}" height="${BH * 2}" patternUnits="userSpaceOnUse" patternTransform="translate(${X0} ${Y0 + 2})">
    <path d="M0 ${a + 1.3}H${BW}M0 ${b + 1.3}H${BW}" fill="none" stroke="${shade}" stroke-width="1.1" opacity="0.4"/>
    <path d="M0 ${a}H${BW}M0 ${b}H${BW}M${BW / 4} ${a}V${b}M${(BW * 3) / 4} ${b}V${BH * 2}M${(BW * 3) / 4} 0V${a}" fill="none" stroke="${cream}" stroke-width="1.2" opacity="0.24"/></pattern>`;
}

/** The sill's top, in card units: the two windows stand beside the crest, a little above the sign. */
const SILL = 151;
/**
 * A big window, of which the card shows only the foot: it is drawn once about its own middle line
 * and placed with `use`, and everything in it runs off the top of the card. A stone sill on two
 * corbels, the jambs in long and short blocks, the sash with its mullion and bars, and dark glass:
 * the lights are out, so the glass is a muted night blue with a faint sheen, and the two curtains
 * drawn back to their ties are seen dimly behind it.
 */
function windowDef(id: string): string {
  const [g, SY, BL] = [100, SILL, 32]; // half the opening, the sill's top, a jamb block's height
  const T = Y0 - 14; // above the card's top edge
  const gx = g - 6; // the sash, inside the stone reveals
  const q = (v: number) => n1((v * g) / 92); // a measure across the window, drawn for a half-width of 92
  const [sill, sub, cb] = [g + 30, g + 22, g + 12]; // half the sill, half the moulding under it, a corbel's middle
  const sash = mix(wall, blush, 0.4); // painted wood, catching a little of the sign's light
  const cloth = mix(night, wall, 0.32); // the curtains, seen dimly through dark glass
  let outL = `M${-g} ${SY}`;
  let outR = `M${g} ${SY}`;
  let joints = "";
  let hiL = "";
  let hiR = "";
  let loR = "";
  for (let k = 0; SY - k * BL > T; k++) {
    const [y0, y1, w] = [SY - k * BL, Math.max(T, SY - (k + 1) * BL), k % 2 ? 16 : 24];
    outL += `H${-(g + w)}V${y1}`;
    outR += `H${g + w}V${y1}`;
    if (k) joints += `M${-g} ${y0}H${-(g + 16)}M${g} ${y0}H${g + 16}`;
    hiL += `M${-(g + 1)} ${n1(y1 + 2.4)}H${n1(-(g + w - 2.6))}V${n1(y0 - 2.4)}`;
    hiR += `M${g + 1} ${n1(y1 + 2.4)}H${n1(g + w - 3)}`;
    loR += `M${n1(g + w - 2.6)} ${n1(y1 + 3)}V${n1(y0 - 2)}`;
  }
  outL += `H${-g}Z`;
  outR += `H${g}Z`;
  // a curtain: it comes down from the middle of the window to its tie by the jamb, and hangs below it
  const edge = (m: 1 | -1) => `H${m * q(20)}C${m * q(26)} ${SY - 82} ${m * q(50)} ${SY - 58} ${m * q(60)} ${SY - 47}`;
  const curtain = (m: 1 | -1) => `M${m * (gx - 3)} ${T}${edge(m)}L${m * q(61)} ${SY - 39}C${m * q(57)} ${SY - 30} ${m * q(52)} ${SY - 18} ${m * q(51)} ${SY - 9}H${m * (gx - 3)}Z`;
  const folds = (m: 1 | -1) =>
    `M${m * q(38)} ${T}C${m * q(42)} ${SY - 82} ${m * q(60)} ${SY - 60} ${m * q(66)} ${SY - 47}M${m * q(58)} ${T}C${m * q(60)} ${SY - 82} ${m * q(72)} ${SY - 60} ${m * q(74)} ${SY - 47}M${m * q(62)} ${SY - 35}V${SY - 10}M${m * q(70)} ${SY - 36}V${SY - 10}M${m * q(77)} ${SY - 36}V${SY - 10}`;
  // the sheen on the glass: a few fine pale lines leaning the same way, kept inside the opening
  let sheen = "";
  for (const [x0, y0, y1] of [[-80, SY - 14, T], [-72, SY - 14, T], [-64, SY - 14, T], [28, SY - 14, SY - 86], [36, SY - 14, SY - 86]]) sheen += `M${x0} ${y0}L${n1(x0 + (y0 - y1) * 0.5)} ${y1}`;
  const corbel = (x: number) =>
    `<path d="M${x - 10} ${SY + 14}H${x + 10}V${SY + 20}Q${x + 10} ${SY + 28} ${x} ${SY + 28}Q${x - 10} ${SY + 28} ${x - 10} ${SY + 20}Z" fill="${stone}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>
     <path d="M${x + 2} ${SY + 14}H${x + 10}V${SY + 20}Q${x + 10} ${SY + 28} ${x} ${SY + 28}Q${x + 4} ${SY + 21} ${x + 2} ${SY + 14}Z" fill="${stoneDeep}" opacity="0.8"/><path d="M${n1(x - 6.4)} ${n1(SY + 16.4)}V${SY + 21}" stroke="${stoneLite}" stroke-width="1.3" stroke-linecap="round"/>`;
  return `<g id="${id}">
    <path d="M${-(cb - 16)} ${n1(SY + 16)}H${cb - 12}M${-(cb - 17)} ${n1(SY + 18.8)}H${cb - 10}M${-(cb - 18)} ${n1(SY + 22.2)}H${cb - 8}" fill="none" stroke="${shade}" stroke-width="1.2" opacity="0.6"/>
    <path d="${outL}${outR}" fill="${stone}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><path d="${outL}${outR}" fill="url(#sh)"/>
    <path d="${outR}" fill="${stoneDeep}" opacity="0.5"/><path d="${outR}" fill="url(#gh)" opacity="0.6"/>
    <path d="${hiL}" fill="none" stroke="${stoneLite}" stroke-width="1.5" opacity="0.9"/><path d="${hiR}" fill="none" stroke="${stoneLite}" stroke-width="1.2" opacity="0.55"/><path d="${loR}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.4"/>
    <path d="${joints}" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.8"/>
    <rect x="${-g}" y="${T}" width="${g * 2}" height="${SY - T}" fill="${night}"/><rect x="${-g}" y="${T}" width="${g * 2}" height="${SY - T}" fill="url(#wng)"/>
    <path d="${curtain(-1)}${curtain(1)}" fill="${cloth}" stroke="${ink}" stroke-width="1" stroke-opacity="0.4" stroke-linejoin="round"/>
    <path d="${folds(-1)}${folds(1)}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.24"/>
    <path d="M${-q(60)} ${SY - 43}H${-(gx - 3)}M${q(60)} ${SY - 43}H${gx - 3}" fill="none" stroke="${ink}" stroke-width="2.4" opacity="0.36"/>
    <path d="${sheen}" fill="none" stroke="#cdd6e4" stroke-width="1.2" stroke-linecap="round" opacity="0.2"/>
    <path d="M${-q(41)} ${T}V${SY - 9}M${q(41)} ${T}V${SY - 9}" fill="none" stroke="${sash}" stroke-width="2.8"/><path d="M${-(gx - 4)} ${SY - 57}H${gx - 4}" fill="none" stroke="${sash}" stroke-width="3.6"/>
    <path d="M0 ${T}V${SY - 9}" stroke="${ink}" stroke-width="7.4"/><path d="M0 ${T}V${SY - 9}" stroke="${sash}" stroke-width="5.4"/><path d="M-1.4 ${T}V${SY - 9}" stroke="${stoneLite}" stroke-width="1" opacity="0.8"/>
    <path d="M${-(gx - 2)} ${T}V${SY}M${gx - 2} ${T}V${SY}" stroke="${sash}" stroke-width="4.4"/>
    <rect x="${-gx}" y="${SY - 9}" width="${gx * 2}" height="9" fill="${sash}" stroke="${ink}" stroke-width="1"/><path d="M${-gx + 3} ${SY - 7}H${gx - 3}" stroke="${stoneLite}" stroke-width="1" opacity="0.8"/>
    <path d="M${-(gx - 4.2)} ${T}V${SY - 9}M${gx - 4.2} ${T}V${SY - 9}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.7"/>
    <rect x="${-g}" y="${T}" width="6" height="${SY - T}" fill="${stoneDeep}"/><rect x="${gx}" y="${T}" width="6" height="${SY - T}" fill="${stoneLite}"/>
    <path d="M${-gx} ${T}V${SY}M${gx} ${T}V${SY}M${-g} ${T}V${SY}M${g} ${T}V${SY}" fill="none" stroke="${ink}" stroke-width="1.3"/>
    ${corbel(-cb)}${corbel(cb)}
    <rect x="${-sub}" y="${SY + 10}" width="${sub * 2}" height="4" fill="${stone}" stroke="${ink}" stroke-width="1.2"/><rect x="${sub - 54}" y="${SY + 10}" width="54" height="4" fill="${stoneDeep}" opacity="0.7"/>
    <rect x="${-sill}" y="${SY}" width="${sill * 2}" height="10" rx="1.4" fill="${stoneLite}" stroke="${ink}" stroke-width="1.8"/>
    <path d="M${-(sill - 3)} ${n1(SY + 2.4)}H${sill - 26}" stroke="${mix(stoneLite, blush, 0.45)}" stroke-width="1.3"/><path d="M${-(sill - 3)} ${n1(SY + 7.6)}H${sill - 3}" stroke="${stoneDeep}" stroke-width="1.6"/>
    <rect x="${sill - 26}" y="${SY + 1}" width="25" height="8" fill="url(#gh)" opacity="0.7"/></g>`;
}

/** A link chain hanging straight up from (0, 0) for `len` units, drawn once and placed with `use`: a link seen flat, then one seen on edge. */
function chainDef(id: string, len: number): string {
  const P = 12.5;
  let rings = "";
  let bars = "";
  for (let i = 0; 8 + i * P < len; i++) {
    const y = -(8 + i * P);
    if (i % 2) bars += `M0 ${n1(y - 5.2)}V${n1(y + 5.2)}`;
    else rings += `M-3.9 ${n1(y)}a3.9 7.5 0 1 0 7.8 0a3.9 7.5 0 1 0 -7.8 0Z`;
  }
  return `<g id="${id}" fill="none" stroke-linecap="round"><path d="${bars}" stroke="${ink}" stroke-width="5.4"/><path d="${bars}" stroke="${gold}" stroke-width="3"/><path d="${bars}" stroke="${goldLite}" stroke-width="0.9" transform="translate(-0.6 0)"/>
    <path d="${rings}" stroke="${ink}" stroke-width="4.4"/><path d="${rings}" stroke="${gold}" stroke-width="2.2"/></g>`;
}

export function marquee(): string {
  // The board: its frame's outer edge, the band's centre line (where the bulbs sit), the pale panel.
  const top = 204; // the board's top edge; the crest stands on it
  const yb = FEET_Y - 32; // the canopy's back edge, where the board's foot meets it
  const yf = FEET_Y + 22; // the canopy's front edge
  const [bx0, bx1] = [114, 1086];
  const band = 46;
  const [px0, px1, py0] = [bx0 + band, bx1 - band, top + band];
  const outer = `M${bx0} ${yb}V${top + band}A${band} ${band} 0 0 1 ${bx0 + band} ${top}H${bx1 - band}A${band} ${band} 0 0 1 ${bx1} ${top + band}V${yb}Z`;
  const mid = curveOf(
    join(
      [
        [bx0 + band / 2, yb - 14],
        [bx0 + band / 2, top + band],
      ] as Pt[],
      arc(bx0 + band, top + band, band / 2, band / 2, 180, 270, 12),
      [
        [bx0 + band, top + band / 2],
        [bx1 - band, top + band / 2],
      ] as Pt[],
      arc(bx1 - band, top + band, band / 2, band / 2, 270, 360, 12),
      [
        [bx1 - band / 2, top + band],
        [bx1 - band / 2, yb - 14],
      ] as Pt[],
    ),
  );

  // ---- The frame, as a moulding: a gold rope along its outer edge, a plump red run the bulbs are
  // set in (lit along the side turned to the light, ruled along the side turned from it), and a
  // gilt inner moulding with a row of pearls where it meets the board.
  /** A line the frame's own shape, `i` in from its outer edge: up the left side, across, down the right. */
  const left = (i: number) => `M${n1(bx0 + i)} ${yb}V${top + band}A${n1(band - i)} ${n1(band - i)} 0 0 1 ${bx0 + band} ${n1(top + i)}`;
  const right = (i: number) => `A${n1(band - i)} ${n1(band - i)} 0 0 1 ${n1(bx1 - i)} ${top + band}V${yb}`;
  const run = (i: number) => `${left(i)}H${bx1 - band}${right(i)}`;
  /** Half of the strip between two such lines: the left half (`s` -1) or the right. They meet behind the crest. */
  const strip = (i0: number, i1: number, s: 1 | -1) => {
    const [xe, xc, sw] = [s < 0 ? bx0 : bx1, s < 0 ? bx0 + band : bx1 - band, s < 0 ? 1 : 0];
    return `M${n1(xe - s * i0)} ${yb}V${top + band}A${n1(band - i0)} ${n1(band - i0)} 0 0 ${sw} ${xc} ${n1(top + i0)}H${CX}V${n1(top + i1)}H${xc}A${n1(band - i1)} ${n1(band - i1)} 0 0 ${1 - sw} ${n1(xe - s * i1)} ${top + band}V${yb}Z`;
  };
  const [r0, r1] = [3.4, 8.6]; // the rope
  const rope = [-1, 1]
    .map((s) => `<path d="${strip(r0, r1, s as 1 | -1)}" fill="${gold}"/><path d="${strip(r0, r1, s as 1 | -1)}" fill="url(#${s < 0 ? "twl" : "twr"})"/>`)
    .join("");
  let shadeL = "";
  for (const i of [29.4, 32, 34.6]) shadeL += `${left(i)}H${bx1 - band}`;
  let shadeR = "";
  for (const i of [11.4, 14, 16.6]) shadeR += `M${bx1 - band} ${n1(top + i)}${right(i)}`;
  const mx = 9; // the inner moulding's width
  const mould = `M${px0 - mx} ${yb}V${py0 + 5}a14 14 0 0 1 14 -14H${px1 - 5}a14 14 0 0 1 14 14V${yb}Z`;
  // the run's shaded side, hatched: its inner half up the left and across the top, its outer half down the right
  const [h0, h1, g0, g1] = [26.4, 37, 9, 19.4];
  const shadeD = `${strip(h0, h1, -1)}M${CX} ${n1(top + h0)}H${bx1 - band}V${top + h1}H${CX}ZM${bx1 - band} ${top + g0}A${band - g0} ${band - g0} 0 0 1 ${bx1 - g0} ${top + band}V${yb}H${n1(bx1 - g1)}V${top + band}A${n1(band - g1)} ${n1(band - g1)} 0 0 0 ${bx1 - band} ${n1(top + g1)}Z`;
  // the pearls: a whole number of them from the left column to the right one, and down each side
  const PEARL = o3((px1 - px0 + 9) / Math.round((px1 - px0 + 9) / 6.06));
  const p3 = o3(PEARL * 3 - 7.5); // where a row starts, three pearls in from the corner
  const topPearls = o3((Math.round((px1 - px0 + 9) / PEARL) - 5) * PEARL);
  const sidePearls = o3(Math.floor((yb - py0 - p3) / PEARL) * PEARL);
  const frame = `<path d="${outer}" fill="${frameRed}" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="${outer}" fill="url(#fsh)"/><path d="${shadeD}" fill="url(#rh)"/>
    <path d="${left(14)}H${bx1 - band}" fill="none" stroke="${frameLite}" stroke-width="4.4" opacity="0.36"/><path d="M${bx1 - 31} ${top + band + 4}V${yb}" fill="none" stroke="${frameLite}" stroke-width="4" opacity="0.3"/>
    <path d="${shadeL}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.24"/><path d="${shadeR}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.26"/>
    <path d="${run(10)}" fill="none" stroke="${ink}" stroke-width="1.4" opacity="0.3"/>
    ${rope}<path d="${run(r0)}${run(r1)}" fill="none" stroke="${ink}" stroke-width="1.2"/>
    <path d="${left(4.7)}H${bx1 - band}" fill="none" stroke="${goldLite}" stroke-width="0.9" opacity="0.9"/>
    ${sockets("sk", mid, 32.4)}
    <path d="${mould}" fill="${gold}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M${px0 - mx + 1.8} ${yb}V${py0 + 5}a12.2 12.2 0 0 1 12.2 -12.2H${px1 - 5}" fill="none" stroke="${goldLite}" stroke-width="1.2" opacity="0.9"/>
    <path d="M${px1 + mx - 1.8} ${py0 + 8}V${yb}" fill="none" stroke="${goldDeep}" stroke-width="1.6"/>
    <rect x="${o3(px0 + p3)}" y="${py0 - 7.5}" width="${topPearls}" height="${PEARL}" fill="url(#pl)"/><rect x="${px0 - 7.5}" y="${o3(py0 + p3)}" width="${PEARL}" height="${sidePearls}" fill="url(#pl)"/><rect x="${px1 + 1.5}" y="${o3(py0 + p3)}" width="${PEARL}" height="${sidePearls}" fill="url(#pl)"/>
    ${boss(px0 - 2.6, py0 - 2.6, 4.4, goldLite, ink, gold, 6)}${boss(px1 + 2.6, py0 - 2.6, 4.4, goldLite, ink, gold, 6)}`;

  // ---- The letter board: pale and plain. Its rails, a double rule inside its edge, and a small
  // fan engraved in each corner (the lower pair stay outside the first and last letters' hands).
  let rails = "";
  for (let y = py0 + 31; y < yb - 8; y += 31) rails += `M${px0 + 18} ${n1(y)}H${px1 - 18}`;
  let fanLeaves = "";
  for (const [a, r] of [[9, 25], [27, 29], [45, 31], [63, 29], [81, 25]]) fanLeaves += `M${polar(0, 0, 7.5, a)}Q${polar(0, 0, r * 0.6, a - 11)} ${polar(0, 0, r, a)}Q${polar(0, 0, r * 0.6, a + 11)} ${polar(0, 0, 7.5, a)}Z`;
  let fanDots = "";
  for (const a of [18, 36, 54, 72]) fanDots += dot(30 * Math.cos(rad(a)), 30 * Math.sin(rad(a)), 1.1);
  const fanDef = `<g id="fan"><path d="${fanLeaves}" fill="${goldDeep}" fill-opacity="0.2" stroke="${ink}" stroke-width="1.5" stroke-opacity="0.5" stroke-linejoin="round"/><path d="M5.6 0A5.6 5.6 0 0 1 0 5.6" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.5"/><path d="${fanDots}" fill="${ink}" opacity="0.4"/></g>`;
  const FAN = 0.54;
  const fan = (x: number, y: number, sx: 1 | -1, sy: 1 | -1) => `<use href="#fan" xlink:href="#fan" transform="translate(${x} ${y}) scale(${sx * FAN} ${sy * FAN})"/>`;
  const panel = `<rect x="${px0}" y="${py0}" width="${px1 - px0}" height="${yb - py0}" rx="10" fill="${cream}" stroke="${ink}" stroke-width="2.4"/>
    <rect x="${px0}" y="${py0}" width="${px1 - px0}" height="${yb - py0}" rx="10" fill="url(#lit)"/>
    <path d="${rails}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.2"/>
    ${fan(px0 + 15, py0 + 15, 1, 1)}${fan(px1 - 15, py0 + 15, -1, 1)}${fan(px0 + 15, yb - 15, 1, -1)}${fan(px1 - 15, yb - 15, -1, -1)}
    <rect x="${px0 + 9}" y="${py0 + 9}" width="${px1 - px0 - 18}" height="${yb - py0 - 18}" rx="5" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.6"/><rect x="${px0 + 14}" y="${py0 + 14}" width="${px1 - px0 - 28}" height="${yb - py0 - 28}" rx="3" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.45"/>
    <rect x="${px0}" y="${py0}" width="${px1 - px0}" height="18" rx="10" fill="url(#under)"/>`;

  // ---- The crest: the house's sunburst as a shell on a fluted base, a cartouche at its heart, a
  // rim set with small bulbs, and a scroll with a leaf each side. It is drawn standing on y = 124
  // (where the second pass had the board's top) and set down on the board's top as one group.
  const ct = 124;
  const CREST = 0.88;
  const fy = ct - 7; // the fan's foot
  const R = 54;
  const N = 13;
  let wedges = "";
  let wedgeShade = "";
  for (let i = 0; i < N; i++) {
    const a0 = 180 + (i * 180) / N;
    const a1 = 180 + ((i + 1) * 180) / N;
    wedges += `<path d="M${polar(CX, fy, 21, a0)}L${polar(CX, fy, R, a0)}A${R} ${R} 0 0 1 ${polar(CX, fy, R, a1)}L${polar(CX, fy, 21, a1)}Z" fill="${i % 2 ? goldLite : gold}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`;
    wedgeShade += `M${polar(CX, fy, 27, a1 - 3)}L${polar(CX, fy, R - 5, a1 - 2.4)}`;
    if (i % 2 === 0) wedgeShade += `M${polar(CX, fy, 32, a1 - 5.6)}L${polar(CX, fy, R - 5, a1 - 4.6)}`;
  }
  const aSh = 180 + (9 * 180) / N; // the wedges turned from the light
  const rimD = `M${CX - R} ${fy}A${R} ${R} 0 0 1 ${CX + R} ${fy}H${n1(CX + R + 4.6)}A${n1(R + 4.6)} ${n1(R + 4.6)} 0 0 0 ${n1(CX - R - 4.6)} ${fy}Z`;
  const rimRow = curveOf(arc(CX, fy, R + 8.4, R + 8.4, 187, 353, 30));
  let lobes = "";
  for (const a of [204, 237, 270, 303, 336]) lobes += `M${polar(CX, fy, 4.6, a)}Q${polar(CX, fy, 10.5, a - 18)} ${polar(CX, fy, 14.8, a)}Q${polar(CX, fy, 10.5, a + 18)} ${polar(CX, fy, 4.6, a)}Z`;
  let pips = "";
  for (let a = 195; a <= 346; a += 18.75) pips += dot(CX + 18.7 * Math.cos(rad(a)), fy + 18.7 * Math.sin(rad(a)), 0.9);
  const bw = 62; // half the base
  let flutes = "";
  for (let x = CX - bw + 5; x <= CX + bw - 4; x += 6) flutes += `M${x} ${n1(fy + 3.6)}V${n1(ct - 1.4)}`;
  const scroll = (s: 1 | -1) => {
    const X = (v: number) => CX + s * v;
    // the volute: a coil that tightens as it turns, about (104, 107.5) out from the middle
    const k = Math.log(27 / 4) / 600;
    const coil: Pt[] = [];
    for (let a = 180; a <= 780; a += 15) {
      const r = 27 * Math.exp(-k * (a - 180));
      coil.push([X(104) + s * r * Math.cos(rad(a)), 107.5 + r * Math.sin(rad(a))]);
    }
    const c = curveOf(join(cubic([X(56), 121], [X(68), 123.5], [X(77), 120.6], [X(77), 107.5], 7), coil));
    const h = (t: number) => 3.8 - 2.3 * t;
    const end = c.p[c.p.length - 1];
    // an acanthus leaf lying along the board's top: three lobes, each with its vein. Drawn on a
    // larger plan and set down smaller, so the crest stays near the width it had.
    const L = (x: number, y: number) => `${n1(X(113 + (x - 118) * 0.766))} ${n1(122.6 - (122.6 - y) * 0.9)}`;
    const leaf = `M${L(118, 90)}C${L(124, 81.6)} ${L(134, 81.6)} ${L(140, 88.6)}Q${L(135.6, 92)} ${L(134.6, 98.6)}C${L(140, 92.4)} ${L(149.4, 92.6)} ${L(154, 100)}Q${L(149.4, 102.6)} ${L(148.4, 108.4)}C${L(154, 104)} ${L(161.6, 108)} ${L(165, 122.6)}Q${L(146, 118)} ${L(123, 120)}Z`;
    // where one lobe lies over the next, the lower one is in its shadow
    const under = `M${L(134.6, 98.6)}Q${L(137.6, 106)} ${L(137.4, 114.2)}L${L(131.4, 113.8)}Q${L(132, 104)} ${L(134.6, 98.6)}ZM${L(148.4, 108.4)}Q${L(150.4, 112)} ${L(150.6, 116)}L${L(145.6, 114.8)}Q${L(146.2, 111)} ${L(148.4, 108.4)}Z`;
    return `<path d="${leaf}" fill="${gold}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="${under}" fill="${goldDeep}" opacity="0.8"/>
      <path d="M${L(124, 114.6)}Q${L(146, 113.4)} ${L(162.4, 121)}M${L(128.6, 113.6)}Q${L(128.6, 98)} ${L(131, 88.4)}M${L(141.6, 114.2)}Q${L(143, 104)} ${L(146, 97.6)}M${L(153.4, 116.4)}Q${L(155, 112)} ${L(158.4, 109.4)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.55"/>
      <path d="M${L(121, 90.6)}Q${L(128, 85)} ${L(136, 88.6)}M${L(138, 97)}Q${L(144, 94)} ${L(150, 99)}" fill="none" stroke="${goldLite}" stroke-width="1.1" stroke-linecap="round"/>
      <path d="${bandD(offset(c, h), offset(c, (t) => -h(t)))}" fill="${gold}" stroke="${ink}" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="${pathD(offset(c, (t) => -s * (h(t) - 1.3)).p)}" fill="none" stroke="${goldLite}" stroke-width="1.1" opacity="0.95"/><path d="${pathD(offset(c, (t) => s * (h(t) - 1.2)).p)}" fill="none" stroke="${goldDeep}" stroke-width="1.1"/>
      <circle cx="${n1(end[0])}" cy="${n1(end[1])}" r="3.4" fill="${goldLite}" stroke="${ink}" stroke-width="1.2"/>`;
  };
  const crest = `<g transform="translate(${CX} ${top}) scale(${CREST}) translate(${-CX} ${-ct})">${scroll(1)}${scroll(-1)}
    <path d="M${CX - bw} ${ct}V${fy + 2.5}q0 -2.5 2.5 -2.5H${CX + bw - 2.5}q2.5 0 2.5 2.5V${ct}Z" fill="${gold}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
    <rect x="${CX + 28}" y="${fy + 1}" width="${bw - 29}" height="5.4" fill="${goldDeep}" opacity="0.55"/><path d="${flutes}" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.45"/><path d="M${CX - bw + 3} ${fy + 2}H${CX + 24}" stroke="${goldLite}" stroke-width="1.1"/>
    ${wedges}
    <path d="M${polar(CX, fy, 21, aSh)}L${polar(CX, fy, R, aSh)}A${R} ${R} 0 0 1 ${CX + R} ${fy}H${CX + 21}A21 21 0 0 0 ${polar(CX, fy, 21, aSh)}Z" fill="${goldDeep}" opacity="0.3"/>
    <path d="${wedgeShade}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.4"/>
    <path d="M${CX - R + 4} ${fy}A${R - 4} ${R - 4} 0 0 1 ${CX + R - 4} ${fy}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.5"/>
    <path d="${rimD}" fill="${gold}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M${polar(CX, fy, R + 2.3, 188)}A${n1(R + 2.3)} ${n1(R + 2.3)} 0 0 1 ${polar(CX, fy, R + 2.3, 276)}" fill="none" stroke="${goldLite}" stroke-width="1.2" stroke-linecap="round"/><path d="M${polar(CX, fy, R + 2.3, 304)}A${n1(R + 2.3)} ${n1(R + 2.3)} 0 0 1 ${polar(CX, fy, R + 2.3, 357)}" fill="none" stroke="${goldDeep}" stroke-width="1.8"/>
    <path d="M${CX - 21} ${fy}A21 21 0 0 1 ${CX + 21} ${fy}Z" fill="${gold}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/><path d="${pips}" fill="${ink}" opacity="0.6"/>
    <path d="M${CX - 16.4} ${fy}A16.4 16.4 0 0 1 ${CX + 16.4} ${fy}Z" fill="${frameRed}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="${lobes}" fill="${goldLite}" stroke="${ink}" stroke-width="0.9" stroke-linejoin="round"/><path d="M${CX - 5} ${fy}A5 5 0 0 1 ${CX + 5} ${fy}Z" fill="${gold}" stroke="${ink}" stroke-width="1.1"/>
    ${sockets("sk2", rimRow, 18)}</g>`;

  // ---- The canopy the word stands on: its top seen from a little above, with an inlaid border,
  // and its moulded front (a lit fillet, a bead and reel in its channel, an astragal, and a cove of
  // tongues under them). Its back edge IS the board's foot: its back corners are the frame's lower
  // outer corners, the same two points. From them its sides splay toward the viewer, so its front
  // edge is `SPLAY` longer at each end: the top is a floor in perspective, its sides running to a
  // vanishing point above the card's middle.
  const SPLAY = 57;
  const d = SPLAY;
  const [kx0, kx1] = [bx0, bx1]; // the back edge's ends: the frame's own corners
  const [lx0, lx1] = [kx0 - d, kx1 + d]; // the front edge's ends
  const topD = `M${kx0} ${yb}H${kx1}L${lx1} ${yf}H${lx0}Z`;
  /** half the top's width at a height, and a level four-sided line `f` of the way out to its sides */
  const half = (y: number) => (lx1 - lx0) / 2 - (d * (yf - y)) / (yf - yb);
  const inset = (f: number, ya: number, yz: number) => `M${n1(CX - f * half(ya))} ${ya}H${n1(CX + f * half(ya))}L${n1(CX + f * half(yz))} ${yz}H${n1(CX - f * half(yz))}Z`;
  // the inlaid border: its sides run to the top's own vanishing point (a set share of the top's width at every depth), its back and front lie level
  const [ia, iz] = [yb + 6.2, yf - 8.4]; // the inlay's inner line, back and front
  let boards = "";
  for (let k = -5; k <= 5; k++) boards += `M${n1(CX + (k * 2 * half(ia)) / 12)} ${ia}L${n1(CX + (k * 2 * half(iz)) / 12)} ${iz}`;
  const [f1, f2, f3, f4] = [yf + 5, yf + 19, yf + 22.5, yf + 35.5]; // the fillet's foot, the channel's foot, the astragal's foot, the cove's foot
  const PITCH = o3((lx1 - lx0) / Math.round((lx1 - lx0) / 24)); // a whole number of beads and reels along the front
  const cove = `M${lx0} ${f3}H${lx1}Q${lx1 - 4} ${f4 - 1.5} ${lx1 - 24} ${f4}H${lx0 + 24}Q${lx0 + 4} ${f4 - 1.5} ${lx0} ${f3}Z`;
  let coveShade = "";
  for (const [dy, ins] of [[1.8, 3], [3.6, 6], [5.8, 9], [8.4, 13]]) coveShade += `M${lx0 + ins} ${n1(f3 + dy)}H${lx1 - ins}`;
  const ledge = `<path d="${topD}" fill="${goldLite}" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/><path d="${topD}" fill="url(#lh)"/><path d="${boards}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.24"/><path d="${topD}" fill="url(#contact)"/>
    <path d="${topD}" fill="url(#pool)"/>
    <path d="${inset(0.962, yb + 3.4, yf - 4.8)}${inset(0.944, ia, iz)}" fill="${goldDeep}" fill-opacity="0.42" fill-rule="evenodd" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.55" stroke-linejoin="round"/>
    <path d="${cove}" fill="${goldDeep}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><path d="${cove}" fill="url(#cv)"/>
    <path d="${coveShade}" fill="none" stroke="${ink}" stroke-width="1" opacity="0.34"/><path d="M${lx0 + 22} ${f4 - 2.2}H${lx1 - 22}" stroke="${goldLite}" stroke-width="1.2" opacity="0.7"/>
    <rect x="${lx0 + 24}" y="${f4}" width="${lx1 - lx0 - 48}" height="3.5" fill="${gold}" stroke="${ink}" stroke-width="1.6"/>
    <rect x="${lx0}" y="${yf}" width="${lx1 - lx0}" height="${f3 - yf}" fill="${gold}"/><rect x="${lx0}" y="${yf}" width="${lx1 - lx0}" height="5" fill="${goldLite}"/>
    <rect x="${lx0}" y="${f1}" width="${lx1 - lx0}" height="14" fill="${goldDeep}" opacity="0.35"/><rect x="${lx0}" y="${f1}" width="${lx1 - lx0}" height="14" fill="url(#br)"/>
    <path d="M${lx0} ${f1}H${lx1}M${lx0} ${f2}H${lx1}" stroke="${ink}" stroke-width="1.1" opacity="0.65"/><path d="M${lx0 + 2} ${yf + 1.8}H${lx1 - 2}M${lx0 + 2} ${f2 + 1.6}H${lx1 - 2}" stroke="#fffbe6" stroke-width="1" opacity="0.8"/>
    <rect x="${lx1 - 44}" y="${yf}" width="44" height="${f3 - yf}" fill="url(#endsh)"/>
    <rect x="${lx0}" y="${yf}" width="${lx1 - lx0}" height="${f3 - yf}" fill="none" stroke="${ink}" stroke-width="2.6"/>`;
  const vy = f4 + 3.5; // the canopy's foot: below it there is only the wall

  // ---- A console bracket against the wall under each end of the board, seen from the front: a
  // cap, a necking, a scrolled body with a volute at each shoulder and a leaf down its face, and a drop.
  const bracket = (x: number) => {
    const y = vy;
    const body = `M${x - 26} ${y + 10.5}H${x + 26}C${x + 26} ${y + 25} ${x + 20} ${y + 31.4} ${x + 10} ${y + 35}Q${x + 5} ${y + 36.8} ${x} ${y + 36.8}Q${x - 5} ${y + 36.8} ${x - 10} ${y + 35}C${x - 20} ${y + 31.4} ${x - 26} ${y + 25} ${x - 26} ${y + 10.5}Z`;
    const far = `M${x + 8} ${y + 10.5}H${x + 26}C${x + 26} ${y + 25} ${x + 20} ${y + 31.4} ${x + 10} ${y + 35}Q${x + 5} ${y + 36.8} ${x} ${y + 36.8}Q${x + 10.6} ${y + 25} ${x + 8} ${y + 10.5}Z`;
    // the scrolled flanks: each side's line runs from its volute down and in to the foot
    const flanks = `M${x - 19} ${y + 23}C${x - 17.6} ${y + 28} ${x - 13} ${y + 31.6} ${x - 6.4} ${y + 33.6}M${x + 19} ${y + 23}C${x + 17.6} ${y + 28} ${x + 13} ${y + 31.6} ${x + 6.4} ${y + 33.6}`;
    const volute = (vx: number) =>
      `<circle cx="${vx}" cy="${y + 17}" r="5.2" fill="${goldLite}" stroke="${ink}" stroke-width="1.3"/><path d="M${n1(vx + 2.8)} ${y + 17}a2.8 2.8 0 1 1 -2.8 -2.8" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.75"/>`;
    return `<circle cx="${x}" cy="${y + 38.4}" r="2.9" fill="${gold}" stroke="${ink}" stroke-width="1.2"/>
      <path d="${body}" fill="${gold}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/><path d="${far}" fill="${goldDeep}" opacity="0.7"/><path d="${far}" fill="url(#gh)"/>
      <path d="${flanks}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.5"/><path d="M${x - 22.6} ${y + 24}Q${x - 21} ${y + 28} ${x - 16} ${y + 31}" fill="none" stroke="${goldLite}" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M${x} ${y + 12}C${x + 9} ${y + 16} ${x + 8} ${y + 26} ${x} ${y + 33.4}C${x - 8} ${y + 26} ${x - 9} ${y + 16} ${x} ${y + 12}Z" fill="${goldLite}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M${x} ${y + 14}V${y + 31.4}M${x} ${y + 20}l-4.4 -3.4M${x} ${y + 20}l4.4 -3.4M${x} ${y + 25}l-4 -3.2M${x} ${y + 25}l4 -3.2M${x} ${y + 29.4}l-2.6 -2.4M${x} ${y + 29.4}l2.6 -2.4" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.55"/>
      ${volute(x - 18.6)}${volute(x + 18.6)}
      <rect x="${x - 26}" y="${y + 6.6}" width="52" height="4.2" fill="${gold}" stroke="${ink}" stroke-width="1.4"/>
      <rect x="${x - 30}" y="${y - 0.6}" width="60" height="7.4" rx="2.4" fill="${goldLite}" stroke="${ink}" stroke-width="1.8"/><path d="M${x - 27} ${y + 4.6}H${x + 27}" stroke="${goldDeep}" stroke-width="1.2"/>`;
  };
  const [brL, brR] = [px0, px1]; // a bracket under each end of the letter board

  // ---- The shadow the canopy lays on the wall under it: ruled, deepest under the canopy's foot,
  // and falling a little to the right as every shadow in the picture does.
  let ruled = "";
  [2.6, 5.4, 8.6, 12.4, 17, 22.6, 29.4, 37.6, 47.4].forEach((dy, i) => {
    ruled += `M${n1(kx0 + 8 + i * 1.8)} ${n1(vy + dy)}H${n1(kx1 + 43 + i * 2.2)}`;
  });
  const canopyShade = `<path d="M${kx0 + 6} ${vy - 4}H${kx1 + 46}L${kx1 + 68} ${vy + 66}H${kx0 + 24}Z" fill="url(#csh)"/><path d="${ruled}" fill="none" stroke="url(#csl)" stroke-width="1.2"/>`;

  // ---- A chain from each front corner of the canopy, straight up and off the top of the card: an
  // eye bolted through the canopy's top, and the links.
  const [ex, ey] = [lx0 + 16, yf - 6];
  const chain = (x: number) =>
    `<ellipse cx="${x}" cy="${n1(ey + 2.6)}" rx="6.4" ry="2.4" fill="${goldDeep}" stroke="${ink}" stroke-width="1.2"/>${use("ch", x, ey)}
     <circle cx="${x}" cy="${ey}" r="4.2" fill="${gold}" stroke="${ink}" stroke-width="1.5"/><circle cx="${x}" cy="${ey}" r="1.5" fill="${ink}" opacity="0.75"/>`;

  // ---- The wall: deep plum brick in running bond off every edge, a brick here and there darker,
  // warmer, paler, or ruled. Bricks the sign hides are left out.
  const B = rng(31);
  const tints = ["", "", "", ""];
  for (let j = 0; Y0 + 2 + BH / 2 + BH * j < Y1; j++) {
    const y = Y0 + 2 + BH / 2 + BH * j;
    for (let x = X0 + (j % 2 ? (BW * 3) / 4 : BW / 4) - BW; x < X1; x += BW) {
      const p = B();
      if (p >= 0.34 || (x > bx0 + 4 && x + BW < bx1 - 4 && y > top + 10 && y + BH < vy - 2)) continue;
      tints[p < 0.1 ? 0 : p < 0.2 ? 1 : p < 0.27 ? 2 : 3] += `M${x} ${y}h${BW}v${BH}h${-BW}Z`;
    }
  }
  const bricks = `<path d="${tints[0]}" fill="${shade}" opacity="0.24"/><path d="${tints[1]}" fill="${red}" opacity="0.2"/><path d="${tints[2]}" fill="${cream}" opacity="0.07"/><path d="${tints[3]}" fill="url(#bh)"/>`;

  // ---- The light the sign throws on the wall: warmest against the frame, gone a little way out.
  // It is the frame's own outline (its sides and top; under the canopy the wall is in shadow), drawn
  // in nine faint wide lines, one over another, so it falls off evenly with no edge.
  const glowD = `M${bx0} ${yb - 44}V${top + band}A${band} ${band} 0 0 1 ${bx0 + band} ${top}H${bx1 - band}A${band} ${band} 0 0 1 ${bx1} ${top + band}V${yb - 44}`;
  let glow = "";
  // Each stroke carries its own opacity: the server's renderer (resvg, through next/og) draws a
  // stroke-opacity that a path only INHERITS from its group as 1, and the glow came out as a solid
  // cream block in the share picture.
  for (const w of [12, 22, 34, 48, 66, 86, 116, 156, 220]) glow += `<path d="${glowD}" stroke-width="${w}" stroke-opacity="0.02"/>`;

  // ---- The two windows, one each side of the crest.
  const WX = [329, W - 329];

  return `<defs>${clip("w")}${brick("bk")}${socket("sk")}${smallSocket("sk2")}${fanDef}${windowDef("win")}${chainDef("ch", ey - Y0 + 16)}
    ${hatch("twl", 45, 3.2, ink, 0.9, 0.55)}${hatch("twr", -45, 3.2, ink, 0.9, 0.55)}${hatch("lh", 0, 5, ink, 1, 0.16)}${hatch("gh", 58, 2.6, ink, 0.8, 0.4)}${hatch("rh", 58, 3, ink, 0.9, 0.26)}${hatch("sh", 0, 4, ink, 1, 0.1)}${hatch("bh", 0, 3, shade, 1, 0.34)}
    ${beadReel("br", PITCH, 14, ink, goldLite, `translate(${lx0} ${f1})`)}
    <pattern id="pl" width="${PEARL}" height="${PEARL}" patternUnits="userSpaceOnUse" patternTransform="translate(${px0 - 7.5} ${py0 - 7.5})"><circle cx="${o3(PEARL / 2)}" cy="${o3(PEARL / 2)}" r="1.75" fill="${goldLite}" stroke="${ink}" stroke-width="0.7"/></pattern>
    <pattern id="cv" width="10" height="13" patternUnits="userSpaceOnUse" patternTransform="translate(${lx0} ${f3})"><path d="M0 0Q5 15 10 0" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.5"/><path d="M2.4 0Q5 8 7.6 0" fill="none" stroke="${goldLite}" stroke-width="0.9" opacity="0.5"/></pattern>
    <linearGradient id="fsh" gradientUnits="userSpaceOnUse" x1="0" y1="${top + band}" x2="0" y2="${yb}"><stop offset="0" stop-color="${ink}" stop-opacity="0"/><stop offset="1" stop-color="${ink}" stop-opacity="0.22"/></linearGradient>
    <linearGradient id="endsh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${goldDeep}" stop-opacity="0"/><stop offset="1" stop-color="${goldDeep}" stop-opacity="0.7"/></linearGradient>
    <radialGradient id="pool" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${FEET_Y + 5}" r="440" gradientTransform="translate(0 ${FEET_Y + 5}) scale(1 0.055) translate(0 ${-FEET_Y - 5})"><stop offset="0" stop-color="#fffbe6" stop-opacity="0.66"/><stop offset="0.55" stop-color="#fffbe6" stop-opacity="0.36"/><stop offset="1" stop-color="#fffbe6" stop-opacity="0"/></radialGradient>
    <linearGradient id="wng" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade}" stop-opacity="0.4"/><stop offset="0.8" stop-color="${shade}" stop-opacity="0"/></linearGradient>
    <linearGradient id="csh" gradientUnits="userSpaceOnUse" x1="0" y1="${vy - 4}" x2="0" y2="${vy + 66}"><stop offset="0" stop-color="${shade}" stop-opacity="0.62"/><stop offset="1" stop-color="${shade}" stop-opacity="0"/></linearGradient>
    <linearGradient id="csl" gradientUnits="userSpaceOnUse" x1="0" y1="${vy}" x2="0" y2="${vy + 50}"><stop offset="0" stop-color="${shade}" stop-opacity="0.9"/><stop offset="1" stop-color="${shade}" stop-opacity="0.12"/></linearGradient>
    <linearGradient id="lit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${goldDeep}" stop-opacity="0.2"/><stop offset="0.55" stop-color="${goldDeep}" stop-opacity="0"/></linearGradient>
    <linearGradient id="under" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.26"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient>
    <linearGradient id="contact" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity="0.3"/><stop offset="0.5" stop-color="${ink}" stop-opacity="0"/></linearGradient></defs>
  <g clip-path="url(#w)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${wall}"/>
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="url(#bk)"/>${bricks}
    <g fill="none" stroke="#ffe2a8" stroke-linecap="round" stroke-linejoin="round">${glow}</g>
    ${use("win", WX[0], 0)}${use("win", WX[1], 0)}
    ${canopyShade}
    ${bracket(brL)}${bracket(brR)}
    ${frame}${panel}${crest}${urn(174, top, 0.78)}${urn(W - 174, top, 0.78)}
    ${ledge}
    ${chain(ex)}${chain(W - ex)}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.06"/>
  </g>`;
}
// A DARK face: asleep, a plain face fades most of the way to paper, and this wall and its sign wash
// out to one pale fog. As a dark face it fades less and stays a building at night, and the card's
// light is drawn fainter over the dark brick.
