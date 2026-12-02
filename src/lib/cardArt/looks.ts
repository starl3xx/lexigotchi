/**
 * A card's look by rarity, and the card's own measures (decisions.md #34).
 *
 * The rarity is an overtone, not the whole card: the frame's border and lettering are printed in
 * its ink, and the stock card's grey engraving carries a wash of its tint. The tile finishes
 * (lib/rarityFinish) keep doing what they do on the letters.
 */
import type { Tier } from "../economy";
import { CARD_H, CARD_W } from "./engrave";

export interface CardLook {
  /** the frame's border and lettering */
  ink: string;
  /** the rarity's colour as a wash over grey */
  tint: string;
  /**
   * How strong that wash is. Not one number for all: a green reads far stronger than a brown or a
   * gold at the same strength, and the stock card must stay grey first (starl3xx, 2026-11-25:
   * "green stock background is still too saturated").
   */
  wash: number;
  /** a pale shade, for the ribbon's folded tails */
  ground: string;
}

// A look had a fifth colour, `accent`, for the small diamonds between the ribbon's words: gold for
// three rarities, a red and a magenta for the top two. The diamonds are one grey on every card now
// (RIBBON_DIAMOND, below; starl3xx, 2026-11-28: "The colors of these seem arbitrary to me"), so no
// rarity has one. A collab set still has a second ink, for the line round its seal: it lives on the
// collab card look alone (lib/collabLook, CollabCardLook).
export const CARD_LOOKS: Record<Tier, CardLook> = {
  Common: { ink: "#4a3a2c", tint: "#b99468", wash: 0.9, ground: "#e6d5b0" },
  Uncommon: { ink: "#1c6654", tint: "#6b9f8f", wash: 0.42, ground: "#c9e6da" },
  Rare: { ink: "#234f92", tint: "#5b8fdc", wash: 0.72, ground: "#c8d8f4" },
  Legendary: { ink: "#7a5410", tint: "#e0ad38", wash: 0.9, ground: "#f1d98a" },
  Mythic: { ink: "#4a2a8a", tint: "#9a78e6", wash: 0.72, ground: "#d9c8f6" },
};

/** The stock card's engraving ink and paper: grey, so the rarity reads as an overtone. */
export const GRAPHITE = "#3a3734";
/**
 * The small diamonds between the ribbon's words: the card's graphite, on every card, whatever its
 * rarity or its collab colors (the owner, 2026-11-28, shown a graphite and a slate: he chose the
 * graphite). The rarity's ink is for the lettering. The game's ribbon names the same colour in its
 * styles (globals.css, --cf-diamond), and a test holds the two together.
 */
export const RIBBON_DIAMOND = GRAPHITE;
export const NEUTRAL = { field: "#f1efea", floor: "#e9e6df" };
/** The card's own paper, a shade lighter than the game's page. */
export const CARD_PAPER = "#fcf7ea";
/**
 * CONCENTRIC CARD CORNER GEOMETRY (decisions.md #99; Option B — Balanced Playing Card):
 *
 * Every nested layer obeys the concentric corner law (`R_outer = R_inner + Padding`):
 * - Front frame inset from card paper edge: `CARD_FRAME_PAD = 13` units (on a 1,200 × 675 card).
 * - Corner medallions (`33 × 33` at `(13, 13)`): outer corner `CARD_MEDALLION_OUTER_R = 13` units
 *   (with its 3 inner corners kept crisp at `CARD_MEDALLION_INNER_R = 6`), matching the outer rule.
 * - Card paper corner (`CARD_CORNER_UNITS`): `13 + 13 = 26` units → `CARD_CORNER = 26 / 1200`
 *   (`2.1667%` of width, `3.8519%` of height). Zero 45° margin pinch against the corner medallions.
 * - Ink border outline: CSS (`globals.css`, `--card-bw`) and server PNGs (`wordCard.tsx`) add
 *   `+ borderWidth` to the outer border radius so the INNER edge of the ink outline stays exactly
 *   `CARD_CORNER` at every card width.
 *
 * One source of truth for CSS (`globals.css`), front frame (`scenes.ts`), back plate (`plate.ts`),
 * server PNGs (`wordCard.tsx`, `back/route.tsx`), and share video (`loopRenderer.ts`).
 * `tests/card-corner.test.ts` holds all of them together.
 */
export const CARD_FRAME_PAD = 13;
export const CARD_MEDALLION_OUTER_R = 13;
export const CARD_MEDALLION_INNER_R = 6;
export const CARD_CORNER_UNITS = CARD_FRAME_PAD + CARD_MEDALLION_OUTER_R;
export const CARD_CORNER = CARD_CORNER_UNITS / CARD_W;

/** The window inside the frame, in card units: where the art and the letters live. */
export const WINDOW = { x: 42, y: 42, w: 1116, h: 591, r: 12 };

/**
 * The line the letters' feet stand on, from the card's top: two thirds of the way down. (The old
 * scenes put it three quarters down, and on a framed card that left the word sitting low in every
 * scene: starl3xx, 2026-11-25.)
 */
export const FEET_Y = 450;
export const FEET_SHARE = FEET_Y / CARD_H;
