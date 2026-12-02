/**
 * The share link's text, read on the server (lib/showcase.ts has the rest): only a dictionary word or
 * a house card is a showcase. It checks the whole dictionary, so it lives apart from lib/showcase,
 * which page code in the browser loads (decisions.md #111: no word list there).
 */
import { isWord } from "./dictionary";
import { HOUSE_CARDS } from "./houseCards";
import type { ShowcaseTile } from "./showcase";

/** A dictionary word (or a house card), A to Z in either case. Anything else is not a showcase. */
export function parseShowcase(raw: string): ShowcaseTile[] | null {
  let text = raw;
  try {
    text = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (!/^[A-Za-z]+$/.test(text)) return null;
  const key = text.toUpperCase();
  if (!isWord(key) && !HOUSE_CARDS.includes(key)) return null;
  return [...text].map((c) => ({ char: c.toUpperCase(), upper: c === c.toUpperCase() }));
}
