/**
 * A card's look by rarity, and the card's own measures (decisions.md #34).
 *
 * The rarity is an overtone, not the whole card: the frame's border and lettering are printed in
 * its ink, and the stock card's grey engraving carries a wash of its tint. The tile finishes
 * (lib/rarityFinish) keep doing what they do on the letters.
 */
import type { Tier } from "../economy";
import { CARD_H } from "./engrave";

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
 * THE CARD'S CORNER: 2.6% of its width, everywhere a card is pictured (decisions.md #48; starl3xx:
 * "2.6% is the way to go"). The frame's own shapes give the number. Its outer line is drawn 13
 * units in from the edge with a corner of 18, on a card 1,200 wide, so it runs parallel to an outer
 * corner of 13 + 18 = 31 units, which is 2.6%. Its corner pieces (a corner of 8, at the same 13)
 * sit evenly inside an outer corner of 21 units, 1.75%. Between the two everything in the frame
 * keeps its room; above about 3% the card's corner crowds the corner pieces, and at 6.9% (the
 * Bag's cards on a phone, when corners were fixed pixels) it cut into them.
 *
 * One number for the game's CSS (globals.css, --card-r), the server's pictures (wordCard), and the
 * share video (loopRenderer). tests/card-corner.test.ts holds them to it.
 */
export const CARD_CORNER = 0.026;

/** The window inside the frame, in card units: where the art and the letters live. */
export const WINDOW = { x: 42, y: 42, w: 1116, h: 591, r: 12 };

/**
 * The line the letters' feet stand on, from the card's top: two thirds of the way down. (The old
 * scenes put it three quarters down, and on a framed card that left the word sitting low in every
 * scene: starl3xx, 2026-11-25.)
 */
export const FEET_Y = 450;
export const FEET_SHARE = FEET_Y / CARD_H;
