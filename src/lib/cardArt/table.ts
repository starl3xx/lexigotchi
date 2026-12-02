/**
 * The table a card lies on in its pictures and share videos (Part 4 · Collector’s Tabletop):
 * Pure Engraved Cross-Twill in Daylight Linen (#eae0c7) or Night Table (#14212b), matching the
 * exact tabletop surface behind the app, landing, partner pitch, share pages, and Mintlify docs.
 *
 * One still picture, built as a pure vector SVG string (./engrave rules): no text, no filter,
 * no mask, nothing fetched. Satori (`next/og`) places it with `<img>`, and the 3D share video
 * draws it once pixel for pixel behind every turning frame (`cards/loop/loopRenderer`).
 */
import { n1, svgDoc } from "./engrave";

/** The Night Table tabletop colours (also used for the square NFT pictures & collection banners). */
export const TABLE = { ground: "#14212b", line: "#f6efe0" } as const;

/** The Daylight Linen tabletop colours. */
export const TABLE_LIGHT = { ground: "#eae0c7", line: "#5a462c" } as const;

/**
 * The link picture (app/s/[text]/card): 1200 by 630, its card 960 wide and centred.
 */
export const LINK_PICTURE = { w: 1200, h: 630, card: 960 } as const;
/** How far down a picture the table's optical centre sits (preserved for callers). */
export const TABLE_MIDDLE = 0.42;

/** How the table is printed: ground colour, primary diagonal ink, optional embossed ridge ink, and strength. */
export interface TableInk {
  ground: string;
  line: string;
  strength: number;
  /** Embossed highlight (Daylight) or shadow (Night Table) diagonal twill ridge. */
  ridge?: string;
  /** Opacity of the embossed ridge line (0..1). */
  ridgeOpacity?: number;
}

/** Placement metadata (preserved for backwards-compatible callers). */
export interface TablePlace {
  cx: number;
  cy: number;
  size: number;
  r0: number;
  reach: number;
  near: number;
}

/**
 * Pure Engraved Cross-Twill: crisp 20×20 fine-gauge double-diagonal cross-twill pattern with
 * an embossed diagonal ridge thread. Identical geometry in Daylight (#eae0c7) and Night Table
 * (#14212b) so every share card, saved image, OG preview, and share video shares the exact UI tabletop.
 */
export function tableArt(w: number, h: number, _at: TablePlace, ink: TableInk): string {
  const s = (v: number) => +(v * ink.strength).toFixed(3);
  const ridge = ink.ridge ?? "#091016";
  const ridgeOp = +(ink.ridgeOpacity ?? 0.24).toFixed(3);
  const pattern =
    `<pattern id="tb-twill" width="20" height="20" patternUnits="userSpaceOnUse">` +
    `<path d="M-5 5L5 -5M-5 15L15 -5M-5 25L25 -5M5 25L25 5M15 25L25 15" fill="none" stroke="${ink.line}" stroke-width="0.7" stroke-opacity="${s(0.1)}"/>` +
    `<path d="M-5 15L5 25M-5 5L15 25M-5 -5L25 25M5 -5L25 15M15 -5L25 5" fill="none" stroke="${ink.line}" stroke-width="0.6" stroke-opacity="${s(0.074)}"/>` +
    `<path d="M-5 10L10 -5M-5 20L20 -5M0 25L25 0M10 25L25 10" fill="none" stroke="${ridge}" stroke-width="0.65" stroke-opacity="${ridgeOp}"/>` +
    `</pattern>`;
  return svgDoc(
    `<defs>${pattern}</defs>` +
      `<rect width="${w}" height="${h}" fill="${ink.ground}"/>` +
      `<rect width="${w}" height="${h}" fill="url(#tb-twill)"/>`,
    w,
    h,
  );
}

/** Night Table Engraved Cross-Twill for square NFT pictures & collection banners. */
export const NAVY_TABLE: TableInk = { ...TABLE, ridge: "#091016", strength: 0.54, ridgeOpacity: 0.24 };

/**
 * The table, `w` by `h`, printed in `ink` (Night Table Engraved Cross-Twill unless another is given).
 */
export function tableDoc(w: number, h: number, ink: TableInk = NAVY_TABLE): string {
  const reach = Math.hypot(w, h);
  return tableArt(w, h, { cx: n1(w / 2), cy: n1(h * TABLE_MIDDLE), size: w, r0: 120, reach, near: n1(reach * 0.46) }, ink);
}

const kept = new Map<string, string>();
/** The table as a base64 SVG data URI for server pictures (`<img>` in Satori), cached per size and ink. */
export function tableImage(w: number, h: number, ink: TableInk = NAVY_TABLE): string {
  const key = `${w}x${h}:${ink.ground}:${ink.line}:${ink.strength}:${ink.ridge ?? ""}:${ink.ridgeOpacity ?? ""}`;
  let img = kept.get(key);
  if (!img) {
    img = `data:image/svg+xml;base64,${Buffer.from(tableDoc(w, h, ink)).toString("base64")}`;
    kept.set(key, img);
  }
  return img;
}
