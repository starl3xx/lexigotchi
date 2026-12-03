/**
 * The NFT collections' own pictures and banners (decisions.md #73, part 2): what a marketplace
 * shows at the top of "Lexigotchi Letters" and "Lexigotchi Words". The collection metadata names
 * them (`GET /api/collection/{name}`: `image` and `banner_image`).
 *
 * The owner's choices, 2026-11-28, of a page of options ("your proposals are great"):
 * - **Each collection's picture is a mark the game already has:** A (the tile on paper) for
 *   Letters, B (the seal on every card's back) for Words. A marketplace shows the picture at 24 to
 *   96 pixels, in a circle or a rounded square, and at those sizes a picture drawn for the
 *   collection turned to mush where the two marks stayed bold.
 * - **The Letters banner** is seven letters that spell "Letters": the L raised, in its engraved
 *   gold glory, and the rest lowercase. They stand APART: letters that hold hands are a word. The
 *   ground is the game's paper as a stage (lib/cardArt/paper), under the card stock's crosshatch
 *   (the owner, of this banner: "it should have the card crosshatch overlay").
 * - **The Words banner** is three whole cards on the engraved table, fronts up: a Legendary, an
 *   Uncommon, and a Mythic word, each a real word at its true rarity, with no number and no
 *   gilding (whoever claims one of them owns a card that is on the banner: he accepted that).
 * - Neither banner carries the lockup: a collection's page prints its name itself.
 *
 * A banner is 2800 × 1050 (8:3, the wide shape a computer shows). A phone shows the middle 16:9,
 * so everything that matters stands inside the middle 1867 pixels; on the Words banner that is
 * the middle card whole and a part of each side card.
 *
 * **A picture's look is in its file's name** (`COLLECTION_ART_LOOK`): a marketplace keeps a picture
 * by its address, so a new look is a new file at a new address, never new bytes at an old one.
 * Raise the number, run `npm run brand:art`, and the collection metadata follows
 * (tests/collection-art.test.tsx). After that the owner's `setContractURI` tells marketplaces to
 * read the metadata again.
 *
 * Pure: `npm run brand:art` hands in the letters (the game's rig, drawn still) and the cards (the
 * server's own card pictures), photographs the pages this builds, and the test hashes them.
 */
import { CARD_H, CARD_W, svgDoc } from "./engrave";
import { CARD_CORNER } from "./looks";
import { LOGO, logoA, logoB } from "./logo";
import { paperStage } from "./paper";
import { tableDoc } from "./table";

/**
 * Raise when any of the four pictures changes (see above).
 * 1 = the two marks, the letters on the paper stage, three card fronts on the table.
 * 2 = the Words banner's three cards wear the ribbon in one piece (lib/showcase, CARD_LOOK 20: the
 *     band higher with round corners, a fold to each flag, graphite diamonds, the mark on the
 *     capitals' middle). The banner's cards are the server's own pictures of the game's cards, so
 *     it follows them. The other three pictures are drawn as they were (the same bytes); they take
 *     the new number because all four share it. Look 1's four files are left where they were: an
 *     address this site has served keeps what it served.
 * 3 = vaudeville 3-finger character gloves and cupped diagonal holding-hands clasps (lib/showcase,
 *     CARD_LOOK 25): updates both the Letters banner and the Words banner's three card fronts.
 * 4 = Collector’s Tabletop Night Table Engraved Cross-Twill (#14212b) ground behind the Words
 *     banner's three cards (lib/showcase, CARD_LOOK 26).
 * 5 = Concentric card corner geometry (decisions.md #99; lib/showcase, CARD_LOOK 28): updates the
 *     Words banner's three card fronts with 2.1667% corners and r=13 outer medallion arcs.
 * 6 = Outer-box concentric framing on the Words banner's three cards (w + 2*bw, innerR + bw),
 *     matching wordCard.tsx so zero inner cream margin is squeezed by the ink border.
 * 7 = the Words banner's third card is FUZZY, a Mythic word on offer (decisions.md #111: no word
 *     held back for a set is shown, and a banner shows its words).
 * 8 = SVG-native Söhne Fett vector glyph outlines in OgTile (lib/showcase, CARD_LOOK 30), removing
 *     Satori's 2-decimal CSS lean drift on the Words banner's three card fronts.
 */
export const COLLECTION_ART_LOOK = 8;

export type CollectionName = "letters" | "words";

/** A banner's size, and the side of a collection's square picture. */
export const COLLECTION_BANNER = { width: 2800, height: 1050 } as const;
export const COLLECTION_PICTURE = 1024;

/** Where `npm run brand:art` writes each file, from the repository's root, and the path the site serves it at. */
export function collectionArtFile(name: CollectionName, kind: "picture" | "banner"): string {
  return `public${collectionArtPath(name, kind)}`;
}
export function collectionArtPath(name: CollectionName, kind: "picture" | "banner"): string {
  return `/brand/collection/${name}${kind === "banner" ? "-banner" : ""}-${COLLECTION_ART_LOOK}.png`;
}

/** Each collection's picture: a mark the game already has, as a whole SVG document. A wears the paper grain, as the app's icon does. */
export function collectionPicture(name: CollectionName): { svg: string; grain: boolean } {
  return name === "letters" ? { svg: svgDoc(logoA(), LOGO, LOGO), grain: true } : { svg: svgDoc(logoB(), LOGO, LOGO), grain: false };
}

// ── The Letters banner ─────────────────────────────────────────────────────────────────────────

/**
 * The letters, in order: the first raised (UPPERCASE, in the rig's "upgrade" pose, which has the
 * glory behind it), the rest lowercase and at rest. Together they spell the collection's name.
 */
export const BANNER_LETTERS: readonly { char: string; upper: boolean; raised: boolean }[] = [
  { char: "L", upper: true, raised: true },
  ...[..."etters"].map((char) => ({ char, upper: false, raised: false })),
];

/** The Letters banner's measures, in its own pixels. `size` is each letter's width as the rig takes it. */
export const LETTERS_BANNER = {
  /** Small enough that the raised letter's glory stays inside the middle 16:9 a phone shows. */
  size: 196,
  /** Air between two letters: they stand apart, and never hold hands. */
  gap: 50,
  /** Where wall meets floor, the medallion's middle, and the line the shoes stand on (a little onto the floor). */
  horizon: 590,
  feet: 674,
  medallion: 400,
  /** The crosshatch's repeat: the game's six pixels when a computer shows the banner 1,400 wide. */
  weave: 12,
} as const;

/** One letter as the rig drew it: a whole `<svg>` and its size. */
export interface BannerLetter {
  svg: string;
  w: number;
  h: number;
}

const uri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

/**
 * The page the Letters banner is a photograph of. `fett` is Söhne Fett as a `data:` address (a
 * letter is only ever set in Söhne, and the page may fetch nothing).
 */
export function lettersBannerPage(letters: readonly BannerLetter[], fett: string): string {
  const { width: W, height: H } = COLLECTION_BANNER;
  const { gap, horizon, feet, medallion, weave } = LETTERS_BANNER;
  const total = letters.reduce((a, l) => a + l.w, 0) + gap * (letters.length - 1);
  let x = W / 2 - total / 2;
  let row = "";
  for (const l of letters) {
    row += `<div style="position:absolute;left:${x.toFixed(1)}px;top:${(feet - l.h).toFixed(1)}px;width:${l.w}px;height:${l.h}px">${l.svg}</div>`;
    x += l.w + gap;
  }
  return (
    `<!doctype html><html><head><meta charset="utf-8"><style>` +
    `@font-face{font-family:"Soehne";font-weight:800;src:url(${fett})}:root{--font-body:"Soehne"}` +
    `html,body{margin:0}body{position:relative;width:${W}px;height:${H}px;overflow:hidden}` +
    `</style></head><body>` +
    `<img src="${uri(paperStage(W, H, horizon, medallion, weave))}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px">` +
    row +
    `</body></html>`
  );
}

// ── The Words banner ───────────────────────────────────────────────────────────────────────────

/** The three cards, left to right: every letter UPPERCASE, on the stock face, with no number and no gilding. */
export const BANNER_WORDS = ["QUILL", "WORDS", "FUZZY"] as const;

/** The Words banner's measures: a card's width, the air between two, and how far the row sits under the table's light. */
export const WORDS_BANNER = { card: 860, gap: 60, drop: 44, ink: "#1b1714" } as const;

/**
 * The page the Words banner is a photograph of. `cards` are the three fronts as picture addresses
 * (the server's own card front, `wordCard` with `bare`), left to right.
 */
export function wordsBannerPage(cards: readonly string[]): string {
  const { width: W, height: H } = COLLECTION_BANNER;
  const { card: w, gap, drop, ink } = WORDS_BANNER;
  const h = Math.round((w * CARD_H) / CARD_W);
  const k = w / CARD_W;
  // the table's light is 42% down (lib/cardArt/table): the row sits a little under it
  const y = Math.round(H * 0.42 - h / 2) + drop;
  const x0 = (W - w) / 2 - (gap + w) * ((cards.length - 1) / 2);
  const bw = Math.max(2, Math.round(4 * k));
  const frame =
    `box-sizing:border-box;border-radius:${Math.round(CARD_CORNER * w) + bw}px;border:${bw}px solid ${ink};` +
    `box-shadow:${Math.round(7 * k)}px ${Math.round(9 * k)}px 0 rgba(0,0,0,0.42)`;
  const row = cards
    .map(
      (src, i) =>
        `<img src="${src}" style="position:absolute;left:${x0 + i * (w + gap) - bw}px;top:${y - bw}px;width:${w + 2 * bw}px;height:${h + 2 * bw}px;${frame}">`,
    )
    .join("");
  return (
    `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}body{position:relative;width:${W}px;height:${H}px;overflow:hidden}</style></head><body>` +
    `<img src="${uri(tableDoc(W, H))}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px">` +
    row +
    `</body></html>`
  );
}
