/**
 * The game's paper as a ground for letters (decisions.md #73): a letter's own picture, and the
 * Letters collection's banner. It is the stock card's recipe (lib/cardArt/scenes `stock`: a
 * sunburst, a woven medallion, a tiled floor in perspective, a ruled line where wall meets floor)
 * drawn in graphite on the game's paper, under the card stock's crosshatch (lib/cardArt/stock).
 *
 * A letter stands on paper, never on the dark table: its arms, legs, and shoes are dark ink, and on
 * a dark ground they are lost (decisions.md #57 says the same of a dark card face).
 *
 * Pure: strings in, strings out. Each function returns a whole SVG document.
 */
import { beadRing, guilloche, sunburst, svgDoc } from "./engrave";
import { GRAPHITE } from "./looks";
import { weaveOver } from "./stock";

/** The game's paper (the lockup's and the link picture's ground), and the floor a shade deeper. */
export const PAPER = "#f4ead2";
export const PAPER_FLOOR = "#ecdfc2";

const f1 = (v: number) => v.toFixed(1);

/** The woven medallion, centred at (cx, cy) with radius r: two guilloche bands, a ring, a ring of beads, a ring. */
function medallion(id: string, cx: number, cy: number, r: number): string {
  return (
    guilloche(`${id}1`, cx, cy, r * 0.84, r * 0.11, 18, 6, GRAPHITE, r * 0.0035, 0.24) +
    guilloche(`${id}2`, cx, cy, r * 0.59, r * 0.14, 12, 5, GRAPHITE, r * 0.0035, 0.17) +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${GRAPHITE}" stroke-width="${f1(r * 0.006)}" opacity="0.4"/>` +
    beadRing(cx, cy, r * 1.04, r * 0.044, r * 0.008, GRAPHITE, 0.55) +
    `<circle cx="${cx}" cy="${cy}" r="${f1(r * 1.08)}" fill="none" stroke="${GRAPHITE}" stroke-width="${f1(r * 0.003)}" opacity="0.4"/>`
  );
}

/**
 * A square of paper with the medallion in its middle: the ground of a letter's picture. The
 * crosshatch repeats 88 times across, which is about the game's six pixels when the picture is
 * shown at the size of a card.
 */
export function paperMedal(size: number): string {
  return paperField(size, 1);
}

/**
 * The same ground on a square `spread` times as wide, with the medallion and the crosshatch still
 * measured on `size`: the paper around a letter on a page of any shape (a letter's live page,
 * app/l/[id]). Its rays run to the canvas's corners. `spread` 1 is the letter's own picture.
 */
export function paperField(size: number, spread: number): string {
  const side = size * spread;
  const c = side / 2;
  const r = size * 0.408;
  return svgDoc(
    `<rect width="${side}" height="${side}" fill="${PAPER}"/>` +
      `<path d="${sunburst(c, c, r * 1.08, side * 1.5, 72, 0.5)}" fill="${GRAPHITE}" opacity="0.045"/>` +
      medallion("m", c, c, r) +
      weaveOver("front", side, side, Math.round(size / 88), "mw"),
    side,
    side,
  );
}

/**
 * A wide stage of paper: the wall with the sunburst and the medallion rising behind the middle,
 * the tiled floor, and the ruled line where they meet at `horizon`. `pitch` is the crosshatch's
 * repeat in the picture's own pixels.
 */
export function paperStage(w: number, h: number, horizon: number, r: number, pitch: number): string {
  const cx = w / 2;
  const reach = Math.hypot(w, h);
  const vy = horizon - (h - horizon) * 0.16; // the vanishing point, a little above the line
  const bottom = h + 40;
  const TILE = 200;
  const col = (k: number, y: number) => cx + k * TILE * ((y - vy) / (bottom - vy));
  const rows = Array.from({ length: 11 }, (_, j) => horizon + (bottom - horizon) / (1 + j * 0.62));
  const far = rows[rows.length - 1];
  const n = Math.ceil(w / 2 / (TILE * ((far - vy) / (bottom - vy)))) + 1;
  let lines = "";
  for (let k = -n; k <= n; k++) lines += `M${f1(col(k, far))} ${f1(far)}L${f1(col(k, bottom))} ${bottom}`;
  for (const y of rows) lines += `M0 ${f1(y)}H${w}`;
  let checks = "";
  for (let j = 0; j < rows.length - 1; j++) {
    for (let k = -n; k < n; k++) {
      if ((k + j + 1000) % 2) continue;
      const ya = rows[j + 1];
      const yb = rows[j];
      checks += `M${f1(col(k, ya))} ${f1(ya)}L${f1(col(k + 1, ya))} ${f1(ya)}L${f1(col(k + 1, yb))} ${f1(yb)}L${f1(col(k, yb))} ${f1(yb)}Z`;
    }
  }
  return svgDoc(
    `<defs><clipPath id="ps-wall"><rect x="0" y="0" width="${w}" height="${horizon}"/></clipPath>` +
      `<linearGradient id="ps-haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${PAPER_FLOOR}" stop-opacity="0.95"/><stop offset="0.45" stop-color="${PAPER_FLOOR}" stop-opacity="0"/></linearGradient></defs>` +
      `<rect width="${w}" height="${h}" fill="${PAPER}"/>` +
      `<g clip-path="url(#ps-wall)"><path d="${sunburst(cx, horizon, r * 1.08, reach, 72, 0.5)}" fill="${GRAPHITE}" opacity="0.045"/>${medallion("ps", cx, horizon, r)}</g>` +
      `<rect x="0" y="${horizon}" width="${w}" height="${h - horizon}" fill="${PAPER_FLOOR}"/>` +
      `<path d="${checks}" fill="${GRAPHITE}" opacity="0.038"/>` +
      `<path d="${lines}" fill="none" stroke="${GRAPHITE}" stroke-width="1.2" opacity="0.13"/>` +
      `<rect x="0" y="${horizon}" width="${w}" height="${h - horizon}" fill="url(#ps-haze)"/>` +
      `<line x1="0" y1="${horizon}" x2="${w}" y2="${horizon}" stroke="${GRAPHITE}" stroke-width="3.2" opacity="0.75"/>` +
      `<line x1="0" y1="${horizon + 7}" x2="${w}" y2="${horizon + 7}" stroke="${GRAPHITE}" stroke-width="1.2" opacity="0.5"/>` +
      weaveOver("front", w, h, pitch, "psw"),
    w,
    h,
  );
}
