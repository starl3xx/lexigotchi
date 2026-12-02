/**
 * The Letters banner's letters, drawn by the game's own rig (lib/cardArt/collectionArt; decisions.md
 * #73, part 2). Each is the rig as ONE still `<svg>` (`flat still`, ./flatLetter), with its ids given
 * a prefix of their own: seven drawings share one page, and a `url(#id)` named twice resolves to the first.
 *
 * Not part of the game: only `npm run brand:art` and the banner's test call it. Whoever imports it
 * must have React in scope for the rig's own markup first (the script sets it; a test's transform
 * does).
 */
import { BANNER_LETTERS, LETTERS_BANNER, type BannerLetter } from "@/lib/cardArt/collectionArt";
import { flatLetter } from "./flatLetter";

export function bannerLetters(): BannerLetter[] {
  return BANNER_LETTERS.map((l, i) =>
    flatLetter({ char: l.char, upper: l.upper, state: l.raised ? "upgrade" : "idle", size: LETTERS_BANNER.size, detail: "full", still: true }, `b${i}-`),
  );
}
