/**
 * The Letters banner's letters, drawn by the game's own rig (lib/cardArt/collectionArt; decisions.md
 * #73, part 2). Each is the rig as ONE still `<svg>` (`flat still`), with its ids given a prefix of
 * their own: seven drawings share one page, and a `url(#id)` named twice resolves to the first.
 *
 * Not part of the game: only `npm run brand:art` and the banner's test call it. Whoever imports it
 * must have React in scope for the rig's own markup first (the script sets it; a test's transform
 * does).
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TileCharacter } from "@/components/game/TileCharacter";
import { BANNER_LETTERS, LETTERS_BANNER, type BannerLetter } from "@/lib/cardArt/collectionArt";

export function bannerLetters(): BannerLetter[] {
  return BANNER_LETTERS.map((l, i) => {
    const html = renderToStaticMarkup(
      createElement(TileCharacter, { char: l.char, upper: l.upper, state: l.raised ? "upgrade" : "idle", size: LETTERS_BANNER.size, detail: "full", flat: true, still: true }),
    );
    let svg = html.match(/<svg[\s\S]*<\/svg>/)![0].replace(/ class="overflow-visible"/, ' overflow="visible"');
    const prefix = `b${i}-`;
    for (const id of new Set([...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]))) {
      svg = svg.split(`id="${id}"`).join(`id="${prefix}${id}"`).split(`#${id})`).join(`#${prefix}${id})`).split(`"#${id}"`).join(`"#${prefix}${id}"`);
    }
    return { svg, w: Number(svg.match(/width="([\d.]+)"/)![1]), h: Number(svg.match(/height="([\d.]+)"/)![1]) };
  });
}
