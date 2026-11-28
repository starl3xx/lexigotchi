/**
 * A collab set's seal: the partner's mark on the front of every card of the set (decisions.md,
 * "Collab sets"; the owner, 2026-11-28: "the mark needs to be color, and look premium (and
 * card-like) like a stamp or seal... it should maintain their brand's guidelines while fitting into
 * our card design system").
 *
 * Two things, kept apart:
 * - **The mark is the partner's picture, as they supplied it.** It is only ever scaled. Nothing of
 *   ours is drawn on it or through it, and it is never tinted: a brand's own rules say its mark is
 *   used exactly as supplied. It stands on a flat disc of the card's paper, a light ground that any
 *   mark made for a light ground reads on, with room between it and the ring.
 * - **The seal around it is ours, drawn like the card** (./engrave): a rim in the frame's ink with
 *   a scalloped edge, a ring of beads cut into it, and one line in the set's second color round the
 *   disc. Flat inks, no blend of the set's two colors (a brand may forbid one). The rim has an edge
 *   of paper outside it, as a cut seal does, so a dark rim is not lost on a dark face.
 *
 * This file is the seal's shapes and measures, pure, for the two things that draw it: the game's
 * card (components/scenes/SceneFrame, in CSS) and the server's picture (app/_og/wordCard). The
 * measures are in CARD UNITS (the card is 1200 wide, ./engrave CARD_W).
 *
 * A line is never finer than a pixel on a screen, so the seal is made to read as its two solid
 * shapes (the rim and the disc) on a phone, where it is under 40 px; the beads are for a card
 * large enough to show them.
 */
import { CARD_H, CARD_W, beadRing, n1, rosette, svgDoc, svgDataUri } from "./engrave";
import { CARD_PAPER } from "./looks";

/** The seal's box, and what stands in it. In card units. */
export const COLLAB_SEAL = {
  /** The box's side. */
  size: 132,
  /**
   * Its one place on every collab card: the window's upper left. Clear of the frame's corner piece
   * (which ends at 46), the word's row (from 200 down), the ribbon, and the turn-over button on the
   * right.
   */
  x: 52,
  y: 50,
  /** The paper disc's radius. */
  disc: 53,
  /** The mark's box: a square that fits inside the disc with room at its corners. Never smaller than this. */
  mark: 70,
} as const;

/** The seal's place and size as shares of the card, for CSS: `left` and `width` of the card's width, `top` of its height. */
export const SEAL_AT = {
  left: COLLAB_SEAL.x / CARD_W,
  top: COLLAB_SEAL.y / CARD_H,
  width: COLLAB_SEAL.size / CARD_W,
  /** the mark's box as a share of the seal's */
  mark: COLLAB_SEAL.mark / COLLAB_SEAL.size,
} as const;

const S = COLLAB_SEAL.size;
const C = S / 2;
/** The rim's scallops: how many, and how deep. */
const SCALLOPS = 28;
const RIM = { r: 62, wave: 2.2, edge: 1.6 };
/** The line in the set's second color, round the disc. */
const LINE = { r: COLLAB_SEAL.disc - 1.3, w: 1.7 };

/**
 * The seal without its mark, as SVG markup for svgDoc(…, COLLAB_SEAL.size, COLLAB_SEAL.size): the
 * rim in `ink`, the disc in the card's paper, the line in `accent`.
 */
export function collabSeal(ink: string, accent: string): string {
  // the seal's cut edge, in paper, a little outside the rim all the way round
  const edge = `<path d="${rosette(C, C, RIM.r + RIM.edge, RIM.wave, SCALLOPS, 336)}" fill="${CARD_PAPER}"/>`;
  const rim = `<path d="${rosette(C, C, RIM.r, RIM.wave, SCALLOPS, 336)}" fill="${ink}"/>`;
  // cut into the rim, in the paper's color: a ring of beads
  const cut = beadRing(C, C, 57.1, 4.6, 1.15, CARD_PAPER, 0.95);
  const disc = `<circle cx="${C}" cy="${C}" r="${n1(COLLAB_SEAL.disc + 1.4)}" fill="${CARD_PAPER}"/>`;
  const line = `<circle cx="${C}" cy="${C}" r="${LINE.r}" fill="none" stroke="${accent}" stroke-width="${LINE.w}"/>`;
  return edge + rim + cut + disc + line;
}

/** The seal without its mark as a document, and as an address an image or a CSS `url()` can load. */
export const collabSealDoc = (ink: string, accent: string): string => svgDoc(collabSeal(ink, accent), S, S);
export const collabSealUri = (ink: string, accent: string): string => svgDataUri(collabSealDoc(ink, accent));
