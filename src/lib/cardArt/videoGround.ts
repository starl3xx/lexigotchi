/**
 * The share video's background (decisions.md #83): the link picture's engraved table (./table),
 * behind the turning card, light or dark as the player chooses (cards/ShareVideo). It was flat
 * paper. The owner, 2026-11-29: "I wish the background on the video had subtle linework/texture
 * like the static images do... and that users could choose light or dark background".
 *
 * It is the link picture's OWN drawing, never one fitted to the frame. The owner, of a first try
 * whose bands were ovals that kept inside the frame: "the thing that I like about the current dark
 * background... is that the line work (especially the circle and the way the rays work) goes
 * beyond the edges of the frame. It looks like it's framing the card that's in front of it, as
 * opposed to being squashed to fit". So the drawing is scaled by how wide the video's card is
 * against the link picture's card, and its middle sits the same share of a card above the card's
 * middle, as on the link picture. Its circles run off the top and bottom of the frame.
 *
 * It is quieter than the link picture ("it can be even more subtle"): he chose the quieter of two
 * strengths for both backgrounds ("i like quieter on both"). Dark is pewter, the Stock (dark)
 * face's plate (his pick over the link picture's navy). Light is the game's paper in graphite.
 * Each background has its own strength because each pair of inks shows a line differently: cream
 * on pewter shows more than blue on navy, and graphite on paper most of all.
 *
 * One still picture, built as a string like every scene (./engrave says the rules). The video
 * draws it once, behind every frame, pixel for pixel (cards/loop/loopRenderer).
 */
import { CARD_H, CARD_W, n1 } from "./engrave";
import { GRAPHITE } from "./looks";
import { PAPER } from "./paper";
import { PEWTER } from "./scenes";
import { LINK_PICTURE, TABLE_MIDDLE, tableArt, type TableInk } from "./table";

export const GROUNDS = ["light", "dark"] as const;
export type Ground = (typeof GROUNDS)[number];

/**
 * Each background's inks, and its lines' strength against the link picture's (1): the owner's
 * "Quieter". The pictures use them too (decisions.md #84): a saved picture is on the background the
 * player chose, and a link's picture (a word's and the earnings share's) is on the dark one, so
 * every dark picture matches (LINK_GROUND). The NFT's pictures keep the navy table (./table, TABLE).
 */
export const GROUND_INK: Record<Ground, TableInk> = {
  light: { ground: PAPER, line: GRAPHITE, strength: 0.19 },
  dark: { ground: PEWTER.field, line: PEWTER.line, strength: 0.32 },
};

/** The background a link's picture lies on: the dark one, which a saved picture also starts on (the owner, 2026-11-29). */
export const LINK_GROUND: Ground = "dark";

/** A background named in a picture's address, or null for anything else. */
export function parseGround(v: string | null | undefined): Ground | null {
  return v === "light" || v === "dark" ? v : null;
}

/**
 * The background, `w` by `h`, for a card `cardW` pixels wide at rest in the frame's middle
 * (cards/loop/camera, restingCardWidth).
 */
export function videoGroundDoc(ground: Ground, w: number, h: number, cardW: number): string {
  const k = cardW / LINK_PICTURE.card;
  const linkCardH = (LINK_PICTURE.card * CARD_H) / CARD_W;
  // how far the table's middle sits above the card's middle on the link picture, in card heights
  const above = (LINK_PICTURE.h / 2 - LINK_PICTURE.h * TABLE_MIDDLE) / linkCardH;
  const cardH = (cardW * CARD_H) / CARD_W;
  return tableArt(
    w,
    h,
    {
      cx: n1(w / 2),
      cy: n1(h / 2 - above * cardH),
      size: LINK_PICTURE.w * k,
      r0: n1(120 * k),
      reach: Math.hypot(w, h),
      near: n1(Math.hypot(LINK_PICTURE.w, LINK_PICTURE.h) * 0.46 * k),
    },
    GROUND_INK[ground],
  );
}

/** A colour written `#rrggbb` as three numbers from 0 to 1 (the video's clear colour, under the picture). */
export function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
