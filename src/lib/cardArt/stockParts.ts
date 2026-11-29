/**
 * What the stock faces share: the plan (where the medallion sits, where the wall meets the floor,
 * the floor's tiles) and the wash of colour behind the word.
 *
 * A module of its own for the reason ./faceParts is one. ./scenes draws the two stock faces with
 * these, and hands a collab word's light stock card to ./collabStock, which stands on the same
 * plan under the same wash. In ./scenes they would make a circle (scenes imports the collab stock,
 * and the collab stock would import scenes).
 */
import { CARD_W as W, n1 } from "./engrave";
import { FEET_Y, WINDOW as WIN, type CardLook } from "./looks";
import { X0, X1, Y1 } from "./faceParts";

/**
 * The stock card's wash of colour behind the word. A rarity's is one tint, fading out. A collab
 * set's is its two colors (lib/collabLook.ts `collabCardLook`): the first behind the word, the
 * second toward the card's edges, a little stronger there so both show. The card stays grey first.
 *
 * It is kept as NUMBERS first (`WASH`, `washStops`) and written as markup from them (`wash`),
 * because the collab stock solves its stripes against this very wash (./collabStock): the numbers
 * it reads are the numbers that are drawn, with nothing read back out of a string.
 */
export interface WashStop {
  /** how far out the stop is, as a share of the wash's radius */
  at: number;
  /** the wash's colour there, and how strong it is: the number as it is printed, two decimals */
  color: string;
  op: number;
}
/** Where the wash lies: its centre and its radius, as shares of the window's own box (a gradient's own units). */
export const WASH = { cx: 0.5, cy: 0.56, r: 0.72 } as const;
/** The wash's stops for a look: a rarity's three, or a collab set's four (two in each color). */
export function washStops(L: CardLook & { tint2?: string }): WashStop[] {
  const at = (v: number) => n1(v * L.wash * 100) / 100;
  return L.tint2
    ? [
        { at: 0, color: L.tint, op: at(0.28) },
        { at: 0.5, color: L.tint, op: at(0.13) },
        { at: 0.72, color: L.tint2, op: at(0.16) },
        { at: 1, color: L.tint2, op: at(0.3) },
      ]
    : [
        { at: 0, color: L.tint, op: at(0.28) },
        { at: 0.55, color: L.tint, op: at(0.11) },
        { at: 1, color: L.tint, op: at(0.03) },
      ];
}
/** The wash as markup: a gradient named "tint", for a face's <defs>. */
export function wash(L: CardLook & { tint2?: string }): string {
  return `<radialGradient id="tint" cx="${WASH.cx}" cy="${WASH.cy}" r="${WASH.r}">${washStops(L).map((s) => `<stop offset="${s.at}" stop-color="${s.color}" stop-opacity="${s.op}"/>`).join("")}</radialGradient>`;
}

/**
 * What the stock faces share: where the medallion sits, where the wall meets the floor, and the
 * floor itself. One drawing, so the dark stock face is the light one's own engraving and can never
 * drift from it; and the collab stock (./collabStock) stands on it too.
 */
export function stockPlan() {
  const cx = W / 2;
  // The medallion's centre. Its outer ring is 250 units, so its top is at 84: 42 units of air under
  // the window's top edge, which is the frame's own width (the window starts 42 units in from the
  // card's edge). At 296, where it was, the ring stood 4 units under that edge. starl3xx,
  // 2026-11-28: "the half-circle in the background, the sunburst thing, is too close to the top
  // edge. It needs to come down slightly so that it feels more balanced." Shown two amounts, he
  // chose the larger for both faces: down 38 units. It is moved, never made smaller, and each
  // face's glow behind it comes down with it (decisions.md #75).
  const cy = 334;
  const yh = FEET_Y - 64; // where the wall meets the floor (the floor's horizon)
  // The floor: tiles in one-point perspective. Columns fan out from the vanishing point, so a
  // fixed number of them covers the card's width only near the front; each row takes as many as
  // reach both edges at its own depth (starl3xx, 2026-11-25: the checks ended at the word's ends).
  const TILE = 128;
  const colAt = (k: number, y: number) => cx + (k * TILE * (y - yh)) / (Y1 - yh);
  const reach = (y: number) => Math.min(90, Math.ceil(((WIN.w / 2) * (Y1 - yh)) / (TILE * (y - yh))) + 1);
  const rows = Array.from({ length: 13 }, (_, j) => yh + (Y1 + 34 - yh) / (1 + j * 0.52));
  let checks = "";
  for (let j = 0; j < rows.length - 1; j++) {
    const ya = rows[j];
    const yb = rows[j + 1];
    const n = reach(yb);
    for (let k = -n; k < n; k++) {
      if ((k + j + 1000) % 2) continue;
      checks += `M${n1(colAt(k, ya))} ${n1(ya)}L${n1(colAt(k + 1, ya))} ${n1(ya)}L${n1(colAt(k + 1, yb))} ${n1(yb)}L${n1(colAt(k, yb))} ${n1(yb)}Z`;
    }
  }
  const far = rows[rows.length - 1];
  let lines = "";
  const nFar = reach(far);
  for (let k = -nFar; k <= nFar; k++) lines += `M${n1(colAt(k, far))} ${n1(far)}L${n1(colAt(k, Y1 + 34))} ${n1(Y1 + 34)}`;
  for (const y of rows) lines += `M${X0} ${n1(y)}H${X1}`;
  return { cx, cy, yh, checks, lines, far };
}
