/**
 * Multi-card social graphic compositor (2-up side-by-side and 2×2 four-card grids on 1920×1080)
 * using Lexigotchi's exact concentric card corner geometry (`CARD_CORNER = 26 / 1200`), Night Table
 * / Daylight Linen outer edges, and offset drop shadows.
 *
 * Every Typefully, X, and Farcaster multi-card graphic MUST be composed through this module (or
 * `scripts/composite-cards.ts`) so bare 16:9 card renders never land on a canvas with square 90°
 * corners.
 */
import sharp from "sharp";
import { CARD_W } from "./engrave";
import { CARD_CORNER } from "./looks";
import { NAVY_TABLE } from "./table";
import { GROUND_INK } from "./videoGround";

export const COMPOSITE_W = 1920;
export const COMPOSITE_H = 1080;

export type CompositeLayout = "2up" | "2x2";
export type CompositeGround = "navy" | "dark" | "light";

export interface CardSlot {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CardFrameMetrics {
  /** Inner card paper corner radius (`Math.round(CARD_CORNER * cardW)`). */
  innerR: number;
  /** Outer border stroke width around the card face. */
  bw: number;
  /** Concentric outer border corner radius (`innerR + bw`). */
  outerR: number;
  /** Hard offset shadow horizontal / vertical shift. */
  shX: number;
  shY: number;
}

/** Exact card edge and shadow inks matching `src/app/_og/wordCard.tsx`. */
export const COMPOSITE_EDGE: Record<CompositeGround, string> = {
  light: "#1b1714",
  dark: "#3d5669",
  navy: "#3d5669",
};

export const COMPOSITE_SHADOW: Record<CompositeGround, string> = {
  light: "rgba(0, 0, 0, 0.42)",
  dark: "#091016",
  navy: "#091016",
};

export const COMPOSITE_BG: Record<CompositeGround, string> = {
  light: GROUND_INK.light.ground,
  dark: GROUND_INK.dark.ground,
  navy: NAVY_TABLE.ground,
};

const TWO_UP_SLOTS: readonly CardSlot[] = [
  { x: 66, y: 296, w: 870, h: 489 },
  { x: 984, y: 296, w: 870, h: 489 },
];

const FOUR_UP_SLOTS: readonly CardSlot[] = [
  { x: 96, y: 47, w: 840, h: 473 },
  { x: 984, y: 47, w: 840, h: 473 },
  { x: 96, y: 560, w: 840, h: 473 },
  { x: 984, y: 560, w: 840, h: 473 },
];

/** Pure slot coordinates for a 1920×1080 multi-card social graphic. */
export function cardGridLayout(layout: CompositeLayout): readonly CardSlot[] {
  return layout === "2up" ? TWO_UP_SLOTS : FOUR_UP_SLOTS;
}

/** Pure concentric border & shadow geometry for a card of width `cardW` (matches `wordCard.tsx`). */
export function cardFrameMetrics(cardW: number): CardFrameMetrics {
  const k = cardW / CARD_W;
  const innerR = Math.round(CARD_CORNER * cardW);
  const bw = Math.max(2, Math.round(4 * k));
  return {
    innerR,
    bw,
    outerR: innerR + bw,
    shX: Math.round(7 * k),
    shY: Math.round(9 * k),
  };
}

function hexToRgba(hex: string): { r: number; g: number; b: number; alpha: number } {
  const clean = hex.replace(/^#/, "");
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
    alpha: 1,
  };
}

/** SVG 1.1-safe fill attribute (splits `rgba(...)` into `fill` + `fill-opacity` for librsvg). */
function svgFillAttr(color: string): string {
  const m = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/.exec(color);
  if (m) return `fill="rgb(${m[1]},${m[2]},${m[3]})" fill-opacity="${m[4]}"`;
  return `fill="${color}"`;
}

/**
 * Compose 2 (`2up`) or 4 (`2x2`) card PNG/JPEG buffers onto a 1920×1080 tabletop canvas,
 * clipping every card to Lexigotchi's exact concentric `CARD_CORNER` radius and framing it with
 * its concentric outer border and offset shadow.
 */
export async function composeCardGrid(
  cards: readonly (Buffer | Uint8Array)[],
  opts: { layout: CompositeLayout; ground?: CompositeGround } = { layout: "2up" },
): Promise<Buffer> {
  const slots = cardGridLayout(opts.layout);
  if (cards.length !== slots.length) {
    throw new Error(`Layout "${opts.layout}" requires exactly ${slots.length} cards, got ${cards.length}`);
  }
  const ground: CompositeGround = opts.ground ?? "navy";
  const edgeFill = svgFillAttr(COMPOSITE_EDGE[ground]);
  const shadowFill = svgFillAttr(COMPOSITE_SHADOW[ground]);
  const bg = hexToRgba(COMPOSITE_BG[ground]);

  const shadowRects: string[] = [];
  const borderRects: string[] = [];
  const cardLayers: sharp.OverlayOptions[] = [];

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const m = cardFrameMetrics(slot.w);
    const ox = slot.x - m.bw;
    const oy = slot.y - m.bw;
    const ow = slot.w + 2 * m.bw;
    const oh = slot.h + 2 * m.bw;

    shadowRects.push(
      `<rect x="${ox + m.shX}" y="${oy + m.shY}" width="${ow}" height="${oh}" rx="${m.outerR}" ry="${m.outerR}" ${shadowFill} />`,
    );
    borderRects.push(
      `<rect x="${ox}" y="${oy}" width="${ow}" height="${oh}" rx="${m.outerR}" ry="${m.outerR}" ${edgeFill} />`,
    );

    const maskSvg = Buffer.from(
      `<svg width="${slot.w}" height="${slot.h}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${slot.w}" height="${slot.h}" rx="${m.innerR}" ry="${m.innerR}" fill="#ffffff" /></svg>`,
    );
    const clipped = await sharp(cards[i])
      .resize(slot.w, slot.h, { fit: "fill" })
      .ensureAlpha()
      .composite([{ input: maskSvg, blend: "dest-in" }])
      .png()
      .toBuffer();

    cardLayers.push({ input: clipped, left: slot.x, top: slot.y });
  }

  const backdropSvg = Buffer.from(
    `<svg width="${COMPOSITE_W}" height="${COMPOSITE_H}" xmlns="http://www.w3.org/2000/svg">${shadowRects.join("")}${borderRects.join("")}</svg>`,
  );

  return sharp({ create: { width: COMPOSITE_W, height: COMPOSITE_H, channels: 4, background: bg } })
    .composite([{ input: backdropSvg, left: 0, top: 0 }, ...cardLayers])
    .png({ compressionLevel: 9 })
    .toBuffer();
}
