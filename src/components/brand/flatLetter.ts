/**
 * One letter as the rig draws it for a picture: ONE `<svg>` (`flat`), with its ids given a prefix
 * of its own. Several letters share one file or page, and the rig gives every letter the same ids
 * (React's useId on a server render), so a `url(#id)` would resolve to the FIRST letter's clip and
 * one letter could borrow another's eyes.
 *
 * Not part of the game: the picture scripts call it (`docs:art`, `brand:art`'s banner,
 * `telegram:stickers`). Whoever imports it must have React in scope for the rig's own markup first
 * (the scripts set it; a test's transform does).
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TileCharacter, type TileCharacterProps } from "@/components/game/TileCharacter";

export interface FlatLetter {
  svg: string;
  w: number;
  h: number;
}

export function flatLetter(props: TileCharacterProps, prefix: string): FlatLetter {
  const html = renderToStaticMarkup(createElement(TileCharacter, { ...props, flat: true }));
  let svg = html.match(/<svg[\s\S]*<\/svg>/)![0].replace(/ class="overflow-visible"/, ' overflow="visible"');
  for (const id of new Set([...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]))) {
    svg = svg.split(`id="${id}"`).join(`id="${prefix}${id}"`).split(`#${id})`).join(`#${prefix}${id})`).split(`"#${id}"`).join(`"#${prefix}${id}"`);
  }
  return { svg, w: Number(svg.match(/width="([\d.]+)"/)![1]), h: Number(svg.match(/height="([\d.]+)"/)![1]) };
}
