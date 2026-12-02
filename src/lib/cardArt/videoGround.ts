/**
 * The share video's and share pictures' backgrounds (Part 4 · Collector’s Tabletop):
 * Pure Engraved Cross-Twill in Daylight Linen (`#eae0c7`) or Night Table (`#14212b`), matching the
 * live UI tabletop pixel for pixel. Players choose Light or Dark when saving an image or video
 * (`cards/GroundChooser`), while link previews (`LINK_GROUND`) default to Night Table (`dark`).
 *
 * One still picture, built as a pure vector SVG string (`./table`). The 3D video draws it once
 * behind every frame (`cards/loop/loopRenderer`).
 */
import { CARD_H, CARD_W, n1 } from "./engrave";
import { LINK_PICTURE, TABLE, TABLE_LIGHT, TABLE_MIDDLE, tableArt, type TableInk } from "./table";

export const GROUNDS = ["light", "dark"] as const;
export type Ground = (typeof GROUNDS)[number];

/**
 * Daylight Linen (`light`) and Night Table (`dark`) Engraved Cross-Twill inks — shared by saved
 * images, link previews (words + earnings), and 3D looping share videos.
 */
export const GROUND_INK: Record<Ground, TableInk> = {
  light: { ground: TABLE_LIGHT.ground, line: TABLE_LIGHT.line, ridge: "#fffcf4", strength: 0.68, ridgeOpacity: 0.26 },
  dark: { ground: TABLE.ground, line: TABLE.line, ridge: "#091016", strength: 0.54, ridgeOpacity: 0.24 },
};

/** The background a link's picture lies on: Night Table (`dark`), which a saved picture also starts on. */
export const LINK_GROUND: Ground = "dark";

/** A background named in a picture's address, or null for anything else. */
export function parseGround(v: string | null | undefined): Ground | null {
  return v === "light" || v === "dark" ? v : null;
}

/**
 * The Engraved Cross-Twill background, `w` by `h`, for a card `cardW` pixels wide at rest in the
 * frame's middle (`cards/loop/camera`, `restingCardWidth`).
 */
export function videoGroundDoc(ground: Ground, w: number, h: number, cardW: number): string {
  const k = cardW / LINK_PICTURE.card;
  const linkCardH = (LINK_PICTURE.card * CARD_H) / CARD_W;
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
