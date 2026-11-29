/**
 * The table a card lies on in its pictures, engraved (decisions.md #48, part 9). Its colours are
 * given by whoever draws it: the navy here (TABLE) for the NFT's pictures, and the share video's
 * two backgrounds (./videoGround: pewter or paper, quieter) for a word's link and saved pictures,
 * the Telegram welcome, the earnings picture, and the video itself (decisions.md #83, #84). It was a soft pool of light: a radial
 * gradient. The table is around the card, so it is drawn like the cards: a ruled ground, fine rays
 * from behind the card, and two bands of guilloche, in one lighter ink on the dark.
 *
 * The old pool of light is kept the engraver's way: tone is made by how much line there is. The
 * rays and the bands are densest near the card's middle and thin out toward the corners.
 *
 * One still picture, built as a string like every scene (./engrave says the rules): no text, no
 * filter, nothing fetched. The pictures place it with `<img>`, as they place a scene.
 */
import { guilloche, hatch, n1, sunburst, svgDoc } from "./engrave";

export const TABLE = { ground: "#16293a", line: "#4f7f9e" } as const;

/**
 * The link picture (app/s/[text]/card): 1200 by 630, its card 960 wide and centred. The table is
 * drawn for it, so this is the size every other placing of the table is measured against (the
 * share video's background, ./videoGround).
 */
export const LINK_PICTURE = { w: 1200, h: 630, card: 960 } as const;
/** How far down a picture the table's middle sits: 42%, a little above the card's middle, where the old light was. */
export const TABLE_MIDDLE = 0.42;

/** How the table is printed: its two inks, and how strong its lines are (1 is the link picture's). */
export interface TableInk {
  ground: string;
  line: string;
  strength: number;
}

/**
 * Where the table's drawing is placed in a picture `w` by `h`: the middle of its rays and bands
 * (`cx`, `cy`), the width its bands are measured on (`size`), where the rays start (`r0`), and how
 * far the long and the short rays reach (`reach`, past every corner; `near`).
 */
export interface TablePlace {
  cx: number;
  cy: number;
  size: number;
  r0: number;
  reach: number;
  near: number;
}

/**
 * The table's drawing: one drawing for the still pictures (tableDoc) and the share video's
 * background (./videoGround), so the two can't drift apart. Each line's strength is the link
 * picture's times `ink.strength`.
 */
export function tableArt(w: number, h: number, at: TablePlace, ink: TableInk): string {
  const s = (v: number) => +(v * ink.strength).toFixed(3);
  return svgDoc(
    `<defs>${hatch("tb-rule", 0, 6, ink.line, 1, s(0.2))}</defs>` +
      `<rect width="${w}" height="${h}" fill="${ink.ground}"/>` +
      `<rect width="${w}" height="${h}" fill="url(#tb-rule)"/>` +
      // fine rays from behind the card: two sets, the second shorter, so there is more line near the card
      `<path d="${sunburst(at.cx, at.cy, at.r0, at.reach, 96, 0.22)}" fill="${ink.line}" opacity="${s(0.14)}"/>` +
      `<path d="${sunburst(at.cx, at.cy, at.r0, at.near, 96, 0.5)}" fill="${ink.line}" opacity="${s(0.1)}"/>` +
      // two woven bands: one that shows in the margins beside the card, one out toward the corners
      guilloche("tb-g1", at.cx, at.cy, n1(at.size * 0.455), n1(at.size * 0.02), 36, 5, ink.line, 1.1, s(0.4)) +
      guilloche("tb-g2", at.cx, at.cy, n1(at.size * 0.52), n1(at.size * 0.014), 48, 3, ink.line, 1, s(0.26)),
    w,
    h,
  );
}

/** The navy table at the link picture's own strength: what the NFT's pictures lie on. */
export const NAVY_TABLE: TableInk = { ...TABLE, strength: 1 };

/**
 * The table, `w` by `h`, printed in `ink` (the navy table unless another is given; a word's link
 * and saved pictures pass one of ./videoGround's, decisions.md #84). The card lies a little below
 * its middle (TABLE_MIDDLE).
 */
export function tableDoc(w: number, h: number, ink: TableInk = NAVY_TABLE): string {
  const reach = Math.hypot(w, h); // past every corner
  return tableArt(w, h, { cx: n1(w / 2), cy: n1(h * TABLE_MIDDLE), size: w, r0: 120, reach, near: n1(reach * 0.46) }, ink);
}

const kept = new Map<string, string>();
/** The table as an address a server picture's `<img>` takes (Satori), kept per size and ink. Server only: it uses Buffer. */
export function tableImage(w: number, h: number, ink: TableInk = NAVY_TABLE): string {
  const key = `${w}x${h}:${ink.ground}:${ink.line}:${ink.strength}`;
  let img = kept.get(key);
  if (!img) {
    img = `data:image/svg+xml;base64,${Buffer.from(tableDoc(w, h, ink)).toString("base64")}`;
    kept.set(key, img);
  }
  return img;
}
