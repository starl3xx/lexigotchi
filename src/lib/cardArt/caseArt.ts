/**
 * A word's card in its Collector's case, as the server's pictures draw it (decisions.md #110; the
 * owner, 2026-12-02: "When cased, Share should generate images/video of the card *in its case*, not
 * uncased"). The game's case is components/cards/CardCase with the `.cc-*` rules in globals.css;
 * this is the same slab, still and flat, at one width in pixels. Pure, so the tests hold it.
 *
 * - **Its measures are the game's,** the `.cc-*` formulas evaluated at the slab's width (`cqw` is a
 *   hundredth of it), clamps and all. The three that place things (the face's padding, the gap under
 *   the sticker, the well's padding) are whole pixels, so every edge lands on one.
 * - **Its corners are one concentric chain, built outward from the card** (decisions.md #99:
 *   outer radius = inner radius + padding). The card's outer corner is the one the server's
 *   pictures draw (`cardBox`, which app/_og/wordCard draws with). The well's is that plus the
 *   well's padding; the sticker's is the well's; the face's, at its padding edge, is the well's
 *   plus the face's padding; and the slab's outside is that plus its 3 px ink edge.
 * - **The sticker can only take the well's corner while that is no more than half its height.**
 *   The sticker stops growing at 60 px (its clamp), so `caseFit` never chooses a slab so wide that
 *   the well's corner passes 30 px.
 * - **The plastic is the game's in Daylight:** its light blue-white gradient over the paper page
 *   the game's case is seen on (`CASE_UNDER`). Over the dark table it would read as a dark frame.
 *
 * The sticker's made-up barcode (`barcodeBars`) is here too: the game's case and these pictures
 * draw the same bars for a word.
 */
import { Rng } from "@/lib/rng";
import { CARD_H, CARD_W, svgDoc } from "./engrave";
import { CARD_CORNER } from "./looks";

/** How many modules (the thinnest bar's width) the sticker's barcode is across. */
export const BAR_MODULES = 64;

/**
 * The bars of a sticker's made-up barcode, in modules: a guard of two thin bars at each end, and
 * between them bars 1 to 3 modules wide with gaps of 1 or 2, drawn from `seed` (the word), so each
 * case's sticker is its own and the same every time it is drawn. It encodes nothing.
 */
export function barcodeBars(seed: string): { x: number; w: number }[] {
  // FNV-1a: the seed's characters to a number for the seeded RNG
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const rng = new Rng(h);
  const last = BAR_MODULES - 1;
  const bars = [
    { x: 0, w: 1 },
    { x: 2, w: 1 },
  ];
  // the bars end a gap before the closing guard's first bar
  for (let x = 4; ; ) {
    const w = 1 + rng.int(3);
    if (x + w > last - 3) break;
    bars.push({ x, w });
    x += w + 1 + rng.int(2);
  }
  bars.push({ x: last - 2, w: 1 }, { x: last, w: 1 });
  return bars;
}

/** The barcode as a picture, `BAR_MODULES` by 10, stretched to whatever box it is drawn in, its edges crisp. */
export function barcodeDoc(seed: string, ink: string): string {
  const d = barcodeBars(seed)
    .map((b) => `M${b.x} 0h${b.w}v10h-${b.w}z`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BAR_MODULES} 10" width="${BAR_MODULES}" height="10" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="${d}" fill="${ink}"/></svg>`;
}

/**
 * A card's box as the server's pictures draw it (app/_og/wordCard), for a face `w` pixels wide: the
 * face `w` by `h`, an ink edge `bw` round it, the outer box `outerW` by `outerH`, and the outer
 * corner `r`, the face's corner plus the edge (decisions.md #99). wordCard draws with these numbers,
 * so a case built around them meets the card it holds exactly.
 */
export function cardBox(w: number) {
  const k = w / CARD_W; // pixels per card unit, as wordCard works it out
  const bw = Math.round(4 * k);
  const h = Math.round(CARD_H * k);
  const innerR = Math.round(CARD_CORNER * w);
  return { w, h, bw, outerW: w + 2 * bw, outerH: h + 2 * bw, innerR, r: innerR + bw };
}

/** The card whose OUTER box is `outerW` wide, or null when no whole-pixel face gives exactly that width. */
export function cardOfOuterWidth(outerW: number): ReturnType<typeof cardBox> | null {
  const guess = Math.round((4 * outerW) / CARD_W);
  for (const bw of [guess, guess - 1, guess + 1]) {
    const c = cardBox(outerW - 2 * bw);
    if (c.w > 0 && c.outerW === outerW) return c;
  }
  return null;
}

/** The slab's ink edge (px): `.cc-face`'s border. */
export const CASE_EDGE = 3;
/** The slab's ink: `.cc-face`'s border, and the card's edge inside it (`.cc-card`). */
export const CASE_INK = "#1b1714";
/** The page the game's case is seen on in Daylight (tailwind's `paper`): the plastic is drawn over it. */
export const CASE_UNDER = "#f4ead2";
/** The sticker's paper (`.cc-label`'s background). */
export const CASE_LABEL_PAPER = "#fcf7ea";

const clamp = (lo: number, v: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A rounded box: its place in the slab, its size, and its corner. */
export interface CaseBox {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

/**
 * The case at one slab width `S` (px), in the slab's own pixels from its outer top left corner, or
 * null when no whole-pixel card fits its well exactly at that width.
 *
 * `px` is how many of the picture's pixels stand for one of the game's (CSS) pixels: 1 for the
 * link's and the saved pictures, more for the share video's, whose pictures are drawn finer than
 * the case is shown (`CASE_VIDEO`). Only the CSS's fixed pixels (its clamps, minimums, and edges)
 * take it; its shares of the width (`cqw`) are the slab's own. Every measure that places a thing is
 * still a whole pixel of the picture.
 */
export function caseGeometry(S: number, px = 1) {
  const cq = S / 100; // the game's `cqw`: the slab is the case's container
  const edge = Math.round(CASE_EDGE * px);
  const pad = Math.round(2.6 * cq); // .cc-face's padding
  const gap = Math.round(2 * cq); // .cc-face's gap, under the sticker
  const labelH = Math.round(clamp(40 * px, 9.4 * cq, 60 * px)); // --cc-lh
  const wellPad = Math.round(1.1 * cq); // .cc-well's padding
  const inner = S - 2 * edge - 2 * pad; // the face's content width: the sticker's and the well's
  const card = cardOfOuterWidth(inner - 2 * wellPad);
  if (!card) return null;

  // THE CHAIN, from the card outward (decisions.md #99)
  const wellR = card.r + wellPad;
  const faceR = wellR + pad; // the face's corner at its padding edge
  const r = faceR + edge; // the slab's outside

  const x0 = edge + pad;
  const b = Math.max(1.5 * px, 0.3 * cq); // --cc-b: the sticker's outer rule
  const inset = Math.max(3 * px, 0.55 * cq) + Math.max(2 * px, 0.45 * cq); // --cc-in
  const label = {
    x: x0,
    y: x0,
    w: inner,
    h: labelH,
    r: wellR,
    /** its outer rule, in the card's ink */
    b,
    /** the inner rule, from this far inside the outer rule to this far (the box-shadows' spreads) */
    ruleFrom: Math.max(2 * px, 0.4 * cq),
    ruleTo: Math.max(3 * px, 0.55 * cq),
    /** from inside the outer rule to the seal, on three sides */
    inset,
    /** extra right padding so the rectangular barcode & site address clear the rounded pill curve */
    rightPad: inset + 2 * cq,
    seal: labelH - 2 * (b + inset),
    sealRing: Math.max(1.5 * px, 0.3 * cq),
    /** between the seal, the words, and the barcode */
    gapX: 2.2 * cq,
    /** the type sizes (.cc-auth > span, .cc-auth b, .cc-code) and the bars' height (.cc-bars) */
    authSize: clamp(12 * px, 2.3 * cq, 15 * px),
    dateSize: clamp(12 * px, 2.6 * cq, 16 * px),
    codeSize: clamp(12 * px, 2.2 * cq, 14 * px),
    barsH: clamp(12 * px, 2.7 * cq, 18 * px),
  };
  const well = {
    x: x0,
    y: x0 + labelH + gap,
    w: inner,
    h: card.outerH + 2 * wellPad,
    r: wellR,
    pad: wellPad,
    /** the darker edge along its top inside (an inset shadow) and the light lip under it */
    top: Math.max(2 * px, 0.4 * cq),
    lip: Math.max(px, 0.25 * cq),
  };
  const h = well.y + well.h + pad + edge;
  return {
    w: S,
    h,
    r,
    edge,
    pad,
    faceR,
    gap,
    label,
    well,
    card: { ...card, x: well.x + wellPad, y: well.y + wellPad },
    /** the plastic's two rims inside the edge: light, and a thin dark line inside it (.cc-plastic's inset shadows) */
    rim: { light: Math.max(3 * px, 0.7 * cq), dark: Math.max(4 * px, 0.95 * cq) },
    /** the block shadow the slab casts on the table, sized as a card's is (app/_og/wordCard) */
    shadow: { x: Math.round((7 * S) / CARD_W), y: Math.round((9 * S) / CARD_W) },
    /** the picture's pixels to one of the game's (see above) */
    px,
    /** the case's thickness, its side (`--cc-t`): the share video turns a slab this thick */
    thick: clamp(10 * px, 3 * cq, 18 * px),
    /** the ink line along each face's edge of the side (`.cc-edge`'s 2 px border) */
    sideLine: 2 * px,
  };
}
export type CaseGeometry = NonNullable<ReturnType<typeof caseGeometry>>;

/**
 * Where the card's face lies in a case's picture: inside the card's ink edge, in its well. The
 * share video's letters stand on it (cards/loop/liveFront), and the holder's stamp is pressed on
 * it (cards/loop/makeLoop), in the card's own units scaled to its width, as the server lays a card
 * out at that width (app/_og/wordCard).
 */
export function caseCardFace(g: CaseGeometry): { x: number; y: number; w: number; h: number } {
  return { x: g.card.x + g.card.bw, y: g.card.y + g.card.bw, w: g.card.w, h: g.card.h };
}

/**
 * The share video's case (decisions.md #110): the game's case as it stands in the 1080p video frame
 * (1920 by 1080) at rest, `width` of its pixels across (1140, matching 760 in 720p), drawn `px`
 * times finer (4/3, matching the bare card's supersampling) so the slab stays razor-sharp at 1080p
 * and 2× supersampled on 720p fallback. `cssScale` (1.5) scales CSS-clamped measures from 720p to 1080p.
 */
export const CASE_VIDEO = { width: 1140, px: 4 / 3, cssScale: 1.5 } as const;

let videoCase: CaseGeometry | null = null;
/**
 * The share video's case, in its pictures' pixels: the widest whole-pixel case at or under
 * `CASE_VIDEO`'s size whose sticker can take the well's corner (as `caseFit` asks). The server draws
 * the video's pictures of a cased card at exactly this size, and the video knows them by it.
 */
export function caseVideoGeometry(): CaseGeometry {
  if (videoCase) return videoCase;
  const density = CASE_VIDEO.px * CASE_VIDEO.cssScale;
  for (let S = Math.round(CASE_VIDEO.width * CASE_VIDEO.px); S >= 200; S--) {
    const g = caseGeometry(S, density);
    if (g && 2 * g.well.r <= g.label.h) return (videoCase = g);
  }
  throw new Error("no case fits the share video");
}

/** How far the case keeps from a picture's edges (px at 1200w), at the least. */
export const CASE_MARGIN = { x: 60, y: 40 } as const;
/** How far it keeps from the corner mark of a saved picture (px at 1200w). */
export const MARK_CLEAR = 8;

/** A box to keep clear of (a saved picture's corner mark), in the picture's pixels. */
export interface AvoidBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The widest case that fits a `W` by `H` picture, centred: inside the margins, with the sticker's
 * corner equal to the well's (`caseGeometry` says why that caps the width), and clear of `avoid` (a
 * saved picture's corner mark) with its shadow. `px` scales fixed CSS clamps & margins for >1200w
 * outputs (e.g. `1920 / 1200 = 1.6` for 1080p). `x`, `y` is the slab's top left in the picture.
 */
export function caseFit(W: number, H: number, avoid: AvoidBox | null = null, px = 1): { x: number; y: number; g: CaseGeometry } {
  const mx = Math.round(CASE_MARGIN.x * px);
  const my = Math.round(CASE_MARGIN.y * px);
  const clear = Math.round(MARK_CLEAR * px);
  for (let S = Math.floor(W - 2 * mx); S >= 200; S--) {
    const g = caseGeometry(S, px);
    if (!g || g.h + 2 * my > H || 2 * g.well.r > g.label.h) continue;
    const x = Math.round((W - S) / 2);
    const y = Math.round((H - g.h) / 2);
    if (avoid && overlaps({ x, y, w: S + g.shadow.x, h: g.h + g.shadow.y }, avoid, clear)) continue;
    return { x, y, g };
  }
  throw new Error(`no case fits a ${W} by ${H} picture`);
}

function overlaps(a: AvoidBox, b: AvoidBox, clear: number): boolean {
  return a.x < b.x + b.w + clear && b.x - clear < a.x + a.w && a.y < b.y + b.h + clear && b.y - clear < a.y + a.h;
}

// --- the drawing ---------------------------------------------------------------------------------

const f = (v: number) => Number(v.toFixed(2));
/** A rounded box as a path (corner `r`, never below zero), clockwise. */
function rr(x: number, y: number, w: number, h: number, r: number): string {
  const c = Math.max(0, Math.min(r, w / 2, h / 2));
  return `M${f(x + c)} ${f(y)}H${f(x + w - c)}A${f(c)} ${f(c)} 0 0 1 ${f(x + w)} ${f(y + c)}V${f(y + h - c)}A${f(c)} ${f(c)} 0 0 1 ${f(x + w - c)} ${f(y + h)}H${f(x + c)}A${f(c)} ${f(c)} 0 0 1 ${f(x)} ${f(y + h - c)}V${f(y + c)}A${f(c)} ${f(c)} 0 0 1 ${f(x + c)} ${f(y)}Z`;
}
/** A box `t` inside another, its corner smaller by `t`: concentric with it. */
const inside = (b: CaseBox, t: number): CaseBox => ({ x: b.x + t, y: b.y + t, w: b.w - 2 * t, h: b.h - 2 * t, r: b.r - t });
const path = (b: CaseBox) => rr(b.x, b.y, b.w, b.h, b.r);
/** The band between a box and the box `t` inside it. */
const ring = (b: CaseBox, from: number, to: number, fill: string, opacity = 1) =>
  `<path fill-rule="evenodd" d="${path(inside(b, from))}${path(inside(b, to))}" fill="${fill}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ""}/>`;

/**
 * A CSS `linear-gradient(<angle>deg, …)` over a box, as SVG draws it: the gradient line runs through
 * the box's middle at that angle (0 is up, clockwise), as long as the box's corners reach along it.
 */
function cssGradient(id: string, b: CaseBox, deg: number, stops: readonly [number, string, number][]): string {
  const a = (deg * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const half = (Math.abs(b.w * dx) + Math.abs(b.h * dy)) / 2;
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  return (
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(cx - dx * half)}" y1="${f(cy - dy * half)}" x2="${f(cx + dx * half)}" y2="${f(cy + dy * half)}">` +
    stops.map(([at, color, op]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${op}"/>`).join("") +
    `</linearGradient>`
  );
}

/** The face inside the slab's ink edge: its padding box, where the plastic, the rims, and the gloss lie. */
const faceBox = (g: CaseGeometry): CaseBox => ({ x: g.edge, y: g.edge, w: g.w - 2 * g.edge, h: g.h - 2 * g.edge, r: g.faceR });

/**
 * The slab under the card, as one still picture `g.w` by `g.h`: its ink edge; the plastic (the
 * game's gradient, over the page it is seen on) with its two rims; the sticker's paper with its
 * outer rule and its inner rule in `ink` (the card's look's ink, as the game's sticker); and the
 * well, a shade darker, with a darker edge along its top inside and a light lip under it.
 * Every opacity is on the element itself: this renderer draws an inherited one as 1.
 */
export function caseArtDoc(g: CaseGeometry, ink: string): string {
  const slab: CaseBox = { x: 0, y: 0, w: g.w, h: g.h, r: g.r };
  const face = faceBox(g);
  const L: CaseBox = g.label;
  const W: CaseBox = g.well;
  const below = { ...W, y: W.y + g.well.lip };
  const lower = { ...W, y: W.y + g.well.top };
  const defs =
    cssGradient("ccp", face, 135, [
      [0, "#ffffff", 0.62],
      [0.38, "#d6e8f4", 0.42],
      [0.62, "#ffffff", 0.5],
      [1, "#c8deee", 0.46],
    ]) +
    `<clipPath id="ccw"><path d="${path(W)}"/></clipPath>` +
    `<clipPath id="ccl"><path d="${path(below)}"/></clipPath>`;
  return svgDoc(
    `<defs>${defs}</defs>` +
      // the ink edge, then the plastic over the page
      `<path fill-rule="evenodd" d="${path(slab)}${path(face)}" fill="${CASE_INK}"/>` +
      `<path d="${path(face)}" fill="${CASE_UNDER}"/>` +
      `<path d="${path(face)}" fill="url(#ccp)"/>` +
      ring(face, 0, g.rim.dark, CASE_INK, 0.16) +
      ring(face, 0, g.rim.light, "#ffffff", 0.55) +
      // the sticker: paper, its outer rule, and the inner rule at 40% of the ink
      `<path d="${path(L)}" fill="${CASE_LABEL_PAPER}"/>` +
      ring(L, 0, g.label.b, ink) +
      ring(L, g.label.b + g.label.ruleFrom, g.label.b + g.label.ruleTo, ink, 0.4) +
      // the well: its light lip under it (outside it only), its shade, and the darker edge along its top inside
      `<path clip-path="url(#ccl)" fill-rule="evenodd" d="${path(below)}${path(W)}" fill="#ffffff" fill-opacity="0.7"/>` +
      `<path d="${path(W)}" fill="${CASE_INK}" fill-opacity="0.1"/>` +
      `<path clip-path="url(#ccw)" fill-rule="evenodd" d="${path(W)}${path(lower)}" fill="${CASE_INK}" fill-opacity="0.22"/>`,
    g.w,
    g.h,
  );
}

/**
 * The plastic's streak of light (`.cc-gloss`), over everything in the case, the card too, as in
 * the game: two bands at 115 degrees across the face. The case keeps its shine (decisions.md #58:
 * the cards are matte, the case is not a card).
 */
export function caseGlossDoc(g: CaseGeometry): string {
  const face = faceBox(g);
  return svgDoc(
    `<defs>${cssGradient("ccg", face, 115, [
      [0.18, "#ffffff", 0],
      [0.18, "#ffffff", 0.5],
      [0.22, "#ffffff", 0.5],
      [0.22, "#ffffff", 0],
      [0.26, "#ffffff", 0],
      [0.26, "#ffffff", 0.28],
      [0.28, "#ffffff", 0.28],
      [0.28, "#ffffff", 0],
    ])}</defs>` + `<path d="${path(face)}" fill="url(#ccg)"/>`,
    g.w,
    g.h,
  );
}

/**
 * The plastic over the sticker seen from the back (`.cc-label-back::after`): the front's sticker
 * shows through the clear back mirrored, a little dimmed by the plastic it is seen through.
 */
export function caseBackTintDoc(g: CaseGeometry): string {
  return svgDoc(`<path d="${path(g.label)}" fill="#d6e8f4" fill-opacity="0.3"/>`, g.w, g.h);
}

/** A document as an address the server's renderer (Satori's `<img>`) takes. */
export const caseImage = (doc: string) => `data:image/svg+xml;base64,${Buffer.from(doc).toString("base64")}`;
