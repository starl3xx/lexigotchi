import { lockupDoc } from "@/lib/cardArt/logo";
import type { ReactElement } from "react";
import { OgTile } from "./tile";
import { leanFor, toRigFooting } from "@/components/game/tileShapes";
import { wordFootings, wordLayout } from "@/components/scenes/layout";
import type { ShowcaseTile } from "@/lib/showcase";
import type { SceneId } from "@/lib/scenes";
import { isWord } from "@/lib/dictionary";
import type { Tier } from "@/lib/economy";
import { tierWith, type CollabWords } from "@/lib/rarity";
import { collabCardLook, tintOf, type CollabLooks } from "@/lib/collabLook";
import { tierMarkPaths } from "@/lib/tierMark";
import { CARD_H, CARD_W, svgDoc } from "@/lib/cardArt/engrave";
import { COLLAB_SEAL, collabSealDoc } from "@/lib/cardArt/collabSeal";
import { CARD_CORNER, CARD_LOOKS, CARD_PAPER, RIBBON_DIAMOND } from "@/lib/cardArt/looks";
import { mix } from "@/lib/cardArt/faceParts";
import { CREST_SCENES, PERCH_SCENES, cardArt, cardFrame } from "@/lib/cardArt/scenes";
import type { Ground } from "@/lib/cardArt/videoGround";
import { weaveSheet } from "@/lib/cardArt/stock";
import { CASE_INK } from "@/lib/cardArt/caseArt";
import { desaturateSvgColors } from "@/lib/admin/cardStudio";

/**
 * A word's card as a picture draws it (decisions.md #34): the card's own paper, the scene's art in
 * the frame's window, the word's tile characters standing in it, the frame in the rarity's ink, and
 * the ribbon. One drawing for every picture that shows a card: the word's own share picture
 * (`/s/<word>/card`, which says the rest about it) and the earnings share (`/e/<token>/card`),
 * where the player's top word lies on the table beside what their words have earned.
 *
 * `cardW` is the card's width in pixels (it is always 16:9). `no` is its number as the ribbon
 * prints it, or null; the caller reads it from the chain or leaves it out. `gild` is the word's
 * ascension stage, which its letters wear; the caller reads that from the chain too. `letters: false`
 * leaves the letters out: the card as a stage, for the share video, whose letters are drawn by the
 * player's browser so that they can breathe and blink (cards/loop/liveFront). `bare` is the card's
 * face alone, with no outline or shadow (the share loop turns it over). `cased` is the card in its
 * Collector's case (./caseCard, decisions.md #110): the game's ink edge (`.cc-card`) and no block
 * shadow, since the card lies in the case's well and the case stands on the table. The ribbon's
 * lettering is the card's serif, CARD_SERIF: a picture that draws a card loads it
 * (public/fonts/sourceserif4-bold.ttf).
 */

/** Card outline and block shadow on each table ground (matches globals.css Daylight Linen & Night Table). */
export const CARD_EDGE: Record<Ground, string> = { light: "#1b1714", dark: "#3d5669" };
export const CARD_SHADOW: Record<Ground, string> = { light: "rgba(0, 0, 0, 0.42)", dark: "#091016" };
/** A picture as an address Satori's `<img>` takes. */
const image = (markup: string) => `data:image/svg+xml;base64,${Buffer.from(svgDoc(markup)).toString("base64")}`;
/** Scope SVG ids/url(#...) so merged layers (`art + frame + weave`) can never collide. */
const scopeSvgIds = (markup: string, prefix: string) =>
  markup
    .replace(/\bid="([\w-]+)"/g, `id="${prefix}$1"`)
    .replace(/url\(#([\w-]+)\)/g, `url(#${prefix}$1)`)
    .replace(/href="#([\w-]+)"/g, `href="#${prefix}$1"`);

/** Bounded memo cache for combined static card plates (art + frame + weave) and individual layers. */
const plateUriCache = new Map<string, string>();
function cachedPlateUri(key: string, build: () => string): string {
  const hit = plateUriCache.get(key);
  if (hit) return hit;
  if (plateUriCache.size > 160) plateUriCache.clear();
  const uri = image(build());
  plateUriCache.set(key, uri);
  return uri;
}
const frontWeaveMarkup = () => scopeSvgIds(weaveSheet("front"), "wv_");
const frontWeaveUri = (() => {
  let uri: string | null = null;
  return () => (uri ??= image(weaveSheet("front")));
})();
/** A card with no word's rarity to wear (a house card) is printed as Common, with no ribbon. */
const PLAIN: Tier = "Common";

/**
 * The card's serif on the server's pictures: Source Serif 4, as in the game (globals.css,
 * --font-card; decisions.md #52). A server has no fonts of its own, so each picture's route loads
 * the bold file and names it this.
 */
export const CARD_SERIF = "Source Serif 4";

/**
 * The game's lockup in the corner of a SAVED picture (decisions.md #56, part 2): the picture leaves
 * the game alone, so it says whose it is. On the dark background the name is in paper, and on the
 * light one in ink: the lockup's own drawing for each ground, so the eyes never invert (decisions.md
 * #84). A link card carries no name (X and Farcaster show the site under it).
 */
const cornerDocs = { dark: lockupDoc({ tone: "dark" }), light: lockupDoc({ tone: "paper" }) };
const cornerSrcs = {
  dark: `data:image/svg+xml;base64,${Buffer.from(cornerDocs.dark.svg).toString("base64")}`,
  light: `data:image/svg+xml;base64,${Buffer.from(cornerDocs.light.svg).toString("base64")}`,
};
export function cornerMark(tall: boolean, ground: "light" | "dark" = "dark", scale = 1) {
  const { w, h, right, bottom } = cornerMarkSize(tall, ground, scale);
  // the drawing has air under the name's baseline (a quarter of its height), so it sits lower than the type did
  return <img src={cornerSrcs[ground]} width={w} height={h} style={{ position: "absolute", right, bottom, opacity: 0.94 }} />;
}
/** The corner mark's size and its distance from the picture's right and bottom edges. */
function cornerMarkSize(tall: boolean, ground: "light" | "dark", scale = 1) {
  const doc = cornerDocs[ground];
  const h = Math.round((tall ? 40 : 36) * scale);
  return { w: Math.round((h * doc.width) / doc.height), h, right: Math.round((tall ? 30 : 24) * scale), bottom: Math.round((tall ? 12 : 5) * scale) };
}
/** Where the corner mark lies in a `W` by `H` picture: a cased card keeps clear of it (lib/cardArt/caseArt, `caseFit`). */
export function cornerMarkBox(tall: boolean, ground: "light" | "dark", W: number, H: number, scale = 1) {
  const { w, h, right, bottom } = cornerMarkSize(tall, ground, scale);
  return { x: W - right - w, y: H - bottom - h, w, h };
}
/** The file every picture loads for it: a plain TTF, because the renderer can't read the game's woff2. */
export const CARD_SERIF_FILE = "public/fonts/sourceserif4-bold.ttf";
/**
 * That file's own measures, as shares of the type's size: what the ribbon needs to put a small mark
 * on the middle of its capitals (`ribbonCapsMiddle`).
 * - `ascent` and `descent` are the file's (its `hhea` table: 1036 and -335 of 1000), which the
 *   picture renderer sets a line by. tests/card-ribbon.test.tsx reads them from the file.
 * - `caps` is the height of a flat capital. MEASURED on this renderer's own drawing (2026-11-28:
 *   "HEFT" at 400 px covered 262.75 rows, 0.6569 of the size), and the same number the game's
 *   ribbon is built on (globals.css, --rb-cap). The file's own table says 670, which is not what
 *   its bold capitals measure. A round capital overshoots by the same 0.017 above and below, so
 *   its middle is a flat capital's.
 */
export const CARD_SERIF_MEASURES = { ascent: 1.036, descent: -0.335, caps: 0.657 } as const;
/**
 * Where the middle of a line of capitals falls, from the top of a line `line` pixels tall set in
 * the card's serif at `size` pixels, AS THIS RENDERER DRAWS IT. It puts the baseline at the line's
 * middle plus half of (ascent + descent), and ROUNDS that to a whole pixel. The rounding is the one
 * step here that is the renderer's own. It was found by measuring (on pictures 680 to 1802 pixels
 * wide the baseline came out on a whole pixel every time, as far as half a pixel from where the
 * font alone puts it) and then read in the renderer's code, which rounds each line's baseline. A
 * later version could round another way: tests/card-ribbon-picture.test.ts measures a real
 * picture, so that would fail there. The capitals' middle is half a capital above the baseline.
 */
export function ribbonCapsMiddle(line: number, size: number): number {
  const { ascent, descent, caps } = CARD_SERIF_MEASURES;
  return Math.round(line / 2 + ((ascent + descent) / 2) * size) - (caps / 2) * size;
}

/**
 * THE RIBBON'S MEASURES on a picture whose card is `cardW` pixels wide: the game's own (globals.css,
 * "The ribbon's measures"), in this picture's pixels. The game's are shares of the card's width
 * with floors in pixels for a small card; a picture's card is 680 pixels wide or more, where no
 * floor binds, so the shares are all there is. Whole pixels wherever an edge shows, so the
 * renderer draws it crisp. Pure, so tests/card-ribbon.test.tsx can hold the rules at every width
 * a route draws a card at.
 *
 * - `font`, `line`: the ribbon's type size and the weight of its outline. Both as they always were
 *   (the picture's ribbon is set a little larger for its card than the game's, 2.3% of the width).
 * - `up` (the game's --rb-b): how far the band sits above the card's lower edge. It sat `was` above
 *   it until 2026-11-28. The band is slimmer by exactly the difference, so its TOP EDGE IS WHERE IT
 *   WAS and no face loses room under it.
 * - `inner`, `bandH`: the band's inside height and its whole height. The inside was what its padding
 *   (0.46em above and below) and its tallest item (the mark, 1.15em) made it; now it is given, as in
 *   the game, so nothing hangs on a font's box.
 * - `low`: how far the flags' lowest ink is below the band: the room under the band, less the gap
 *   that is ALWAYS left between the flags and the card's border (--rb-g, 0.3% of the width; the
 *   owner, 2026-11-28: "the flags under the ribbon should *always* be slightly higher than the
 *   card's border, in every size"), rounded DOWN, so the gap is never less than the game's.
 * - `hang` (--rb-d): the flags' own lower edge below the band, half an outline above their lowest
 *   ink; never more than 0.52em, as in the game.
 * - `round`: the band's corners, a little round (0.26em). `under`, `out`: each flag reaches 0.85em
 *   under the band and 1.05em out of it.
 */
export function ribbonMeasures(cardW: number) {
  const font = Math.round(cardW * 0.023);
  const line = Math.max(2, Math.round(cardW * 0.0026));
  const was = Math.round(cardW * 0.0105);
  const up = Math.round(cardW * 0.012);
  const inner = Math.round(font * 2.07) - (up - was);
  const low = Math.min(Math.floor(up - cardW * 0.003), Math.floor(font * 0.52 + line / 2));
  return { font, line, was, up, inner, bandH: inner + 2 * line, low, hang: low - line / 2, round: font * 0.26, under: Math.round(font * 0.85), out: Math.round(font * 1.05) };
}

/**
 * The word's rarity, from the word itself: a link can't claim a tier. A house card (HEYOO) isn't a
 * dictionary word, so it has none. `collab` is the collab words in force (lib/raritySoon.ts): a
 * collab word is Legendary on its pictures as it is in the game.
 */
export function cardTier(tiles: readonly ShowcaseTile[], collab: CollabWords): Tier | undefined {
  const word = tiles.map((t) => t.char).join("");
  return isWord(word) ? tierWith(word, collab) : undefined;
}

export function wordCard({
  tiles,
  scene,
  cardW,
  collab,
  stamp = null,
  no = null,
  gild = 0,
  bare = false,
  clipCorners = false,
  letters = true,
  ground = "dark",
  cased = false,
  tierOverride,
  collabOverride,
  artOpacity = 1,
  artSaturation = 1,
}: {
  tiles: readonly ShowcaseTile[];
  scene: SceneId;
  cardW: number;
  /** The collab looks in force (lib/raritySoon.ts `collabSoon`): the word's rarity and its card look come from here. */
  collab: CollabLooks;
  /** The word's set's stamp as a `data:` address (lib/sets/stampData.ts), when it is a collab word with one. */
  stamp?: string | null;
  no?: string | null;
  gild?: number;
  bare?: boolean;
  /** When `bare` is true, clip outer corners to `CARD_CORNER * cardW` with transparent corners (for standalone PNGs; leave false for WebGL video textures). */
  clipCorners?: boolean;
  letters?: boolean;
  /** Table ground behind the framed card: picks the border and shadow ink (Daylight Linen vs Night Table). */
  ground?: Ground;
  /** In its case: the case's ink edge, and no shadow of its own. */
  cased?: boolean;
  /** Admin Card Studio override: force a specific rarity tier (or `null` for plain/no ribbon) on any word. */
  tierOverride?: Tier | null;
  /** Admin Card Studio override: force custom collab primary/secondary colors on any word. */
  collabOverride?: { a: string; b: string } | null;
  /** Optional scene art opacity override (default 1). */
  artOpacity?: number;
  /** Optional scene art color saturation override 0–1 (default 1). */
  artSaturation?: number;
}): ReactElement {
  const k = cardW / CARD_W; // pixels per card unit
  const cardH = Math.round(CARD_H * k);
  const word = tiles.map((t) => t.char).join("");
  const tier = tierOverride !== undefined ? (tierOverride ?? undefined) : cardTier(tiles, collab);
  // A collab word's card is the collab stock in its set's two colors (lib/collabLook.ts), as in
  // the game: the look takes the place of the rarity's on the frame, the stock card's wash, the
  // ribbon, and the tiles. Its rarity still names the ribbon.
  const mine = collabOverride !== undefined ? collabOverride : collab.get(word.toUpperCase());
  const collabLook = mine ? collabCardLook(mine) : undefined;
  const look = collabLook ?? CARD_LOOKS[tier ?? PLAIN];
  const tileTier = mine ? tintOf(mine) : tier;

  // The same layout the game uses (scenes/layout.ts), at this card's scale.
  const L = wordLayout(tiles.length, k);
  const footings = wordFootings(scene, tiles.length, k);
  // on a crest (Spring's hill, Outer Space's world) a letter's shadow stops at the line its shoes rest on, as in the game
  const crest = CREST_SCENES.has(scene);
  // on a perch (the Telephone Wire's cable) a letter has no ground shadow at all, as in the game: under a wire there is only air
  const perch = PERCH_SCENES.has(scene);
  // the ribbon's measures at this card's width (ribbonMeasures, above, says what each is)
  const { font, line, up, inner, bandH, hang, round, under, out } = ribbonMeasures(cardW);

  // THE LETTERING'S MIDDLE. The diamonds and the rarity's mark are centred on the CAPITALS, never on
  // the text's box (the owner, 2026-11-28: the rarity's icon "always needs to be lined up vertically
  // with the rarity itself"; the game does it from the baseline, globals.css --rb-cap). Here each
  // run of capitals is a box as tall as the band's inside, with a line as tall as that box, so
  // where its baseline falls is known (`ribbonCapsMiddle`, above: the font's own measures and this
  // renderer's one rounding), and `mid` is the capitals' middle from the top of the band's inside.
  // The lettering was centred by its box, and the diamonds and the mark by theirs. MEASURED on the
  // pictures as they were (the rows each thing's ink covers, found by colour, on cards 680, 800,
  // 960, 1080, 1200, and 1802 pixels wide in every rarity): a diamond sat up to 0.8 px above the
  // capitals' middle and the mark's box up to 1.1 px off it, by a different amount at every width,
  // and the runs of lettering themselves stood up to 1.2 px apart (each box was rounded on its own).
  // Measured the same way now: every diamond is within 0.15 px of the capitals' middle at every one
  // of those widths, and the mark's box within 0.2 px on a card 800 pixels wide or more (within
  // 0.45 px on the 680 pixel card, where the whole mark is 18 pixels and its edge is harder to
  // read). tests/card-ribbon-picture.test.ts draws a real picture and measures it again.
  const capsSize = font * 0.9;
  const mid = ribbonCapsMiddle(inner, capsSize);
  const caps = { display: "flex", height: inner, textTransform: "uppercase" as const, letterSpacing: font * 0.09, fontSize: capsSize, lineHeight: inner / capsSize };
  // A small diamond between the ribbon's words, drawn (a turned box sat low in this renderer), in a
  // box as tall as the band's inside so that its middle can be put on the capitals' middle to a
  // part of a pixel. One graphite on every card (lib/cardArt/looks, RIBBON_DIAMOND).
  const dw = font * 0.46;
  const diamond = (
    <svg width={dw} height={inner} viewBox={`0 0 ${dw} ${inner}`}>
      <polygon points={`${dw / 2},${mid - dw / 2} ${dw},${mid} ${dw / 2},${mid + dw / 2} 0,${mid}`} fill={RIBBON_DIAMOND} />
    </svg>
  );
  // The rarity's mark (20 units square), in a box as tall as the band's inside for the same reason:
  // its own box's middle goes on the capitals' middle, for every rarity alike.
  const mw = font * 1.15;
  const mu = mw / 20; // pixels a unit of the mark
  // A flag, drawn in this picture's own pixels (so its outline is one weight all round, as the
  // game's is): from `under` beneath the band to `out` beyond it, as tall as the band, `hang`
  // lower. Its box has a line's room on every side, because this renderer cuts a drawing at its box.
  const fw = under + out;
  const fy = hang - Math.floor(hang) + line; // the flag's top edge inside its box
  const flag = (side: "l" | "r") => {
    const x = (v: number) => (side === "l" ? line + v : line + fw - v); // v: from the flag's outer end
    const pts = [[0, 0], [fw, 0], [fw, bandH], [0, bandH], [(fw * 11) / 30, bandH / 2]].map(([px, py]) => `${x(px)},${fy + py}`).join(" ");
    return (
      <svg
        width={fw + 2 * line}
        height={Math.ceil(fy + bandH + line)}
        viewBox={`0 0 ${fw + 2 * line} ${Math.ceil(fy + bandH + line)}`}
        style={{ position: "absolute", top: Math.floor(hang) - line, ...(side === "l" ? { left: -(out + line) } : { right: -(out + line) }) }}
      >
        <polygon points={pts} fill={look.ground} stroke={look.ink} strokeWidth={line} strokeLinejoin="round" />
      </svg>
    );
  };
  // THE FOLD: the ribbon's underside where the band turns back into a flag, which makes the ribbon
  // one piece (the owner, 2026-11-28). A dark triangle from where the band's round corner ends down
  // to the flag's lower edge, with NO outline of its own, so it can never poke out past the band or
  // the flag; one pixel of it is tucked up under the band. The rarity's ink, 66% into the ribbon's
  // ground (the game's own mix: globals.css, .cf-fold).
  const foldInk = mix(look.ground, look.ink, 0.66);
  const fold = (side: "l" | "r") => {
    const x = (v: number) => (side === "l" ? v : under - v); // v: from the band's outer edge
    return (
      <svg width={under} height={Math.ceil(hang + 1)} viewBox={`0 0 ${under} ${Math.ceil(hang + 1)}`} style={{ position: "absolute", top: bandH - 1, ...(side === "l" ? { left: 0 } : { right: 0 }) }}>
        <polygon points={`${x(round)},0 ${x(under)},0 ${x(under)},${hang + 1} ${x(round)},1`} fill={foldInk} />
      </svg>
    );
  };

  // Satori uses border-box sizing: add 2 * bw to the outer box and bw to the outer radius so the
  // card face inside stays exactly cardW × cardH with inner corner radius CARD_CORNER * cardW
  // (concentric with the engraved frame, with zero right/bottom clipping). A case is built around
  // these numbers (lib/cardArt/caseArt, `cardBox`: tests/card-case-picture.test.ts holds them equal).
  const bw = bare ? 0 : Math.round(4 * k);

  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        width: cardW + 2 * bw,
        height: cardH + 2 * bw,
        overflow: "hidden",
        background: CARD_PAPER,
        ...(bare
          ? clipCorners
            ? { borderRadius: Math.round(CARD_CORNER * cardW) }
            : {}
          : {
              borderRadius: Math.round(CARD_CORNER * cardW) + bw,
              border: `${bw}px solid ${cased ? CASE_INK : CARD_EDGE[ground]}`,
              ...(cased ? {} : { boxShadow: `${Math.round(7 * k)}px ${Math.round(9 * k)}px 0 ${CARD_SHADOW[ground]}` }),
            }),
      }}
    >
      {artOpacity === 1 && artSaturation === 1 ? (
        <img
          src={cachedPlateUri(
            `combo:${scene}:${tier ?? PLAIN}:${collabLook ? `${collabLook.ink}:${collabLook.ground}:${collabLook.tint}:${collabLook.tint2 ?? ""}:${collabLook.accent ?? ""}` : ""}`,
            () =>
              `${cardArt(scene, tier ?? PLAIN, collabLook)}${scopeSvgIds(cardFrame(tier ?? PLAIN, collabLook), "cf_")}${frontWeaveMarkup()}`,
          )}
          width={cardW}
          height={cardH}
          style={{ position: "absolute", left: 0, top: 0 }}
        />
      ) : (
        <>
          {artSaturation < 1 ? (
            <img src={image(desaturateSvgColors(cardArt(scene, tier ?? PLAIN, collabLook), artSaturation))} width={cardW} height={cardH} style={{ position: "absolute", left: 0, top: 0, opacity: artOpacity }} />
          ) : (
            <img
              src={cachedPlateUri(
                `art:${scene}:${tier ?? PLAIN}:${collabLook ? `${collabLook.ink}:${collabLook.tint}:${collabLook.tint2 ?? ""}` : ""}`,
                () => cardArt(scene, tier ?? PLAIN, collabLook),
              )}
              width={cardW}
              height={cardH}
              style={{ position: "absolute", left: 0, top: 0, opacity: artOpacity }}
            />
          )}
          <img
            src={cachedPlateUri(
              `frame:${tier ?? PLAIN}:${collabLook ? `${collabLook.ink}:${collabLook.ground}` : ""}`,
              () => cardFrame(tier ?? PLAIN, collabLook),
            )}
            width={cardW}
            height={cardH}
            style={{ position: "absolute", left: 0, top: 0 }}
          />
          {/* The card's stock (lib/cardArt/stock): the crosshatch the game presses into every card, over
              the art and the frame and UNDER the letters, as in the game. The frame is drawn before the
              letters for it, which is the game's own order (no picture changed when it moved). */}
          <img src={frontWeaveUri()} width={cardW} height={cardH} style={{ position: "absolute", left: 0, top: 0 }} />
        </>
      )}
      <div style={{ position: "absolute", left: L.rowLeft, top: L.rowTop, display: "flex", alignItems: "flex-end" }}>
        {(letters ? tiles : []).map((t, i) => {
          const f = footings[i];
          return (
            <div
              key={i}
              style={{
                display: "flex",
                marginLeft: i ? -L.overlap : 0,
              }}
            >
              <OgTile
                char={t.char}
                upper={t.upper}
                w={L.tileW}
                tier={tileTier}
                gild={gild}
                index={i}
                uid={`t${i}`}
                linkLeft={i > 0}
                linkRight={i < tiles.length - 1}
                lean={leanFor(word, i)}
                crest={crest}
                perch={perch}
                footing={toRigFooting(f, L.tileW)}
                leftFooting={i > 0 ? toRigFooting(footings[i - 1], L.tileW) : undefined}
                rightFooting={i < tiles.length - 1 ? toRigFooting(footings[i + 1], L.tileW) : undefined}
                pose={f.drop || f.deg ? f : undefined}
                vectorGlyph
              />
            </div>
          );
        })}
      </div>
      {/* The set's seal, where the game draws it (globals.css, .cf-seal; lib/cardArt/collabSeal): the
          card's own drawing in the frame's ink, and in it the set's mark, in its own colors and only
          ever scaled. After the stock's crosshatch, so nothing of the card is drawn over the mark. */}
      {collabLook && stamp && (
        <div
          style={{
            position: "absolute",
            left: Math.round(COLLAB_SEAL.x * k),
            top: Math.round(COLLAB_SEAL.y * k),
            width: Math.round(COLLAB_SEAL.size * k),
            height: Math.round(COLLAB_SEAL.size * k),
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <img src={`data:image/svg+xml;base64,${Buffer.from(collabSealDoc(collabLook.ink, collabLook.accent)).toString("base64")}`} width={Math.round(COLLAB_SEAL.size * k)} height={Math.round(COLLAB_SEAL.size * k)} style={{ position: "absolute", left: 0, top: 0 }} />
          <img src={stamp} width={Math.round(COLLAB_SEAL.mark * k)} height={Math.round(COLLAB_SEAL.mark * k)} style={{ objectFit: "contain" }} />
        </div>
      )}
      {/* The ribbon: "one of one", the number when the chain has given one, the rarity. Never the word.
          One piece, as in the game: the two flags, the folds that join the band to them, then the band. */}
      {tier && (
        <div style={{ position: "absolute", left: 0, bottom: up, width: cardW, display: "flex", justifyContent: "center" }}>
          <div style={{ position: "relative", display: "flex" }}>
            {flag("l")}
            {flag("r")}
            {fold("l")}
            {fold("r")}
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                gap: font * 0.55,
                height: bandH,
                padding: `0 ${font * 1.1}px`,
                border: `${line}px solid ${look.ink}`,
                borderRadius: round,
                backgroundColor: CARD_PAPER,
                // fine ruled lines in the rarity's ink, as on the game's ribbon
                backgroundImage: `linear-gradient(to bottom, ${look.ink}1f 0px, ${look.ink}1f 1px, transparent 1px, transparent 4px)`,
                backgroundSize: "100% 4px",
                fontFamily: CARD_SERIF,
                fontWeight: 700,
                fontSize: font,
                lineHeight: 1,
                color: look.ink,
              }}
            >
              <div style={caps}>One of one</div>
              {diamond}
              {no ? <div style={caps}>{no}</div> : null}
              {no ? diamond : null}
              <div style={{ display: "flex", alignItems: "center", gap: font * 0.4 }}>
                {/* the tier's mark, the game's own (lib/tierMark): plain paths, every attribute given (Satori's rules) */}
                <svg width={mw} height={inner} viewBox={`0 0 20 ${inner / mu}`}>
                  <g transform={`translate(0 ${mid / mu - 10})`}>
                    {tierMarkPaths(tier).map((p, i) => (
                      <path key={i} d={p.d} fill={p.fill} opacity={p.opacity} stroke={p.stroke} strokeWidth={p.strokeWidth} strokeLinejoin="round" />
                    ))}
                  </g>
                </svg>
                <div style={caps}>{tier}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
