/**
 * The player docs' link picture: what an app shows under a link to any page of the docs
 * (the owner's choice 3B from the share picture audit, decisions.md #74: "one picture in the game's
 * look for every docs page: paper, the lockup, and the word Docs").
 *
 * The docs are served by the docs platform, which made a picture of its own for each page: its
 * dark ground and its typeface, with our lockup at the top. This one picture replaces them all
 * (docs-site/docs.json, `seo.metatags`). It is the game's own link picture's sibling: the same
 * paper and the same lockup, and where that one has the game's line, this one says where the link
 * goes, on ink, as the game marks "you are here".
 *
 * **Its look is in its file's name** (`DOCS_CARD_LOOK`): an app that shows link pictures keeps one
 * by its address, for good (lib/site SITE_CARD_LOOK says how that was learned). So a new look is a
 * new file at a new address, never new bytes at the old one. Raise the number, run
 * `npm run brand:art`, and docs.json follows by its test (tests/docs-card.test.ts).
 *
 * The file lives with the docs (docs-site/images), so the picture and the setting that names it
 * go out in the same docs deploy: a picture on the game's own site would arrive minutes apart from
 * the setting, and a link read in between would be kept with no picture.
 *
 * Pure: `npm run brand:art` photographs the page this builds, and the test hashes it.
 */
import { DOCS_URL } from "../site";
import { LOCKUP, lockupDoc } from "./logo";
import { tableDoc } from "./table";
import { GROUND_INK } from "./videoGround";

/** Raise when the picture's look changes (see above). 2 = Daylight Engraved Cross-Twill tabletop, the lockup, "Docs" on an ink pill. */
export const DOCS_CARD_LOOK = 2;
/** 1200 × 630: the size the docs platform's own pictures had, and the wide shape X shows whole. */
export const DOCS_CARD = { width: 1200, height: 630, lockupHeight: 190 } as const;
/** Where `npm run brand:art` writes it, from the repository's root. */
export const DOCS_CARD_FILE = `docs-site/images/docs-card-${DOCS_CARD_LOOK}.png`;
/** Its address: the docs platform serves the docs folder's pictures under the docs' own address. */
export const DOCS_CARD_URL = `${DOCS_URL}/images/docs-card-${DOCS_CARD_LOOK}.png`;

/**
 * The page the picture is a photograph of. `fett` is Söhne Fett as a `data:` address: a word is
 * only ever set in Söhne, and the page may fetch nothing.
 */
export function docsCardPage(fett: string): string {
  const mark = lockupDoc();
  const h = DOCS_CARD.lockupHeight;
  const w = Math.round((h * mark.width) / mark.height);
  const src = `data:image/svg+xml;base64,${Buffer.from(mark.svg).toString("base64")}`;
  const tableSrc = `data:image/svg+xml;base64,${Buffer.from(tableDoc(DOCS_CARD.width, DOCS_CARD.height, GROUND_INK.light)).toString("base64")}`;
  const css = [
    `@font-face{font-family:Soehne;font-weight:800;src:url(${fett})}`,
    `body{margin:0;width:${DOCS_CARD.width}px;height:${DOCS_CARD.height}px;background:${GROUND_INK.light.ground} url("${tableSrc}") 0 0/100% 100% no-repeat;display:flex;flex-direction:column;align-items:center;justify-content:center}`,
    `.where{margin-top:40px;padding:18px 44px 20px;border-radius:999px;background:${LOCKUP.ink};color:${LOCKUP.paper};font:800 54px/1 Soehne}`,
  ].join("");
  return `<!doctype html><meta charset="utf-8"><style>${css}</style><body><img src="${src}" width="${w}" height="${h}" alt=""><div class="where">Docs</div></body>`;
}
