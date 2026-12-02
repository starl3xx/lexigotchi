import type { ReactElement } from "react";
import { BAR_MODULES, CASE_INK, barcodeDoc, caseArtDoc, caseBackTintDoc, caseGlossDoc, caseImage, type CaseGeometry } from "@/lib/cardArt/caseArt";
import { svgDoc } from "@/lib/cardArt/engrave";
import { LOGO, logoB } from "@/lib/cardArt/logo";
import { cardDate } from "@/lib/cardFacts";
import { CARD_SHADOW } from "./wordCard";
import type { Ground } from "@/lib/cardArt/videoGround";

/**
 * A word's card in its Collector's case, as the server's pictures draw it (decisions.md #110; the
 * game's own is components/cards/CardCase). The slab stands flat on the table, the card in its well
 * under the sticker, with the case's streak of light over both. Its measures and its still drawing
 * are lib/cardArt/caseArt's; this lays the sticker's seal, words, and barcode over that drawing.
 *
 * - **The sticker says what the game's says, and nothing the card says** (decisions.md #89): the
 *   game's seal, "Authenticated" over the day the word went in its case, a made-up barcode from the
 *   word, and lexigotchi.fun, in the card's look's ink. Never the word, its number, or its rarity.
 * - **Set in Söhne, in the two weights the server has** (`SOEHNE_BOOK`, and the route's own bold):
 *   "Authenticated" and the site in the book weight, the day in the bold. The game sets them in
 *   500, 700, and 400; only 400 and 800 are files a picture route can read.
 * - **A block shadow under the slab,** as a card on the table has one (app/_og/wordCard): the case
 *   stands where the card lay.
 * - **The share video's two pictures of the case** (decisions.md #110; app/s/[text]/card with
 *   `face=1&case=1`, app/s/[text]/back with `case=1`) are the slab alone: no table, so no shadow,
 *   and no streak of light, which the video lays over the letters and the stamp itself
 *   (cards/loop/caseSlab). Its back is the case seen from behind (`side: "back"`): the card's back
 *   in the well, and the front's sticker seen through the clear plastic, mirrored and a little
 *   dimmed, as the game's case shows it (`.cc-label-back`). The sticker has no label of its own
 *   there (the owner, 2026-11-30).
 */

/** The family name the sticker's book weight is loaded under: a name of its own, so the bold the route sets everywhere else is never re-weighted. */
export const SOEHNE_BOOK = "Soehne Book";
/** That weight's file: a plain TTF, as every picture route's fonts are. */
export const SOEHNE_BOOK_FILE = "public/fonts/soehne-buch.ttf";

/** The game's seal in colour (lib/cardArt/logo, B), round with its concentric ink ring drawn in the
 *  same SVG so Satori/resvg never shifts the ring relative to the seal. */
function sealWithRing(ink: string, sealPx: number, ringPx: number): string {
  const ringUnits = (ringPx / sealPx) * LOGO;
  return caseImage(svgDoc(logoB({ round: true, ring: { ink, width: ringUnits } }), LOGO, LOGO));
}

export function caseCard({
  g,
  at,
  card,
  ink,
  since,
  code,
  ground,
  side = "front",
  gloss = true,
}: {
  /** The case's measures (lib/cardArt/caseArt, `caseFit`). */
  g: CaseGeometry;
  /** Where the slab's top left corner lies in the picture. */
  at: { x: number; y: number };
  /** The card, drawn `g.card.w` wide and `cased` (app/_og/wordCard). */
  card: ReactElement;
  /** The card's look's ink: the sticker's rules, seal ring, and authenticated date. */
  ink: string;
  /** When the word went in its case (null omits the date line). */
  since: Date | null;
  /** What the barcode is drawn from: the word, as the game's sticker's is. */
  code: string;
  /** The table under it: the slab's shadow ink. None (the video's pictures): no shadow. */
  ground?: Ground;
  /** Which side faces the viewer: the back shows the front's sticker through the plastic, mirrored. */
  side?: "front" | "back";
  /** The plastic's streak of light over everything (the video draws its own: none here). */
  gloss?: boolean;
}): ReactElement {
  const L = g.label;
  // Span the full inside of the sticker's outer rule so scaleX(-1) on the back mirrors symmetrically
  // around the label's exact center, with left padding = inset and extra right padding = rightPad.
  const content = {
    left: L.x + L.b,
    top: L.y + L.b,
    width: L.w - 2 * L.b,
    height: L.h - 2 * L.b,
    paddingLeft: L.inset,
    paddingRight: L.rightPad,
  };
  const type = { display: "flex", lineHeight: 1, whiteSpace: "nowrap" } as const;
  const sealSize = Math.round(L.seal);
  return (
    <div
      style={{
        position: "absolute",
        left: at.x,
        top: at.y,
        display: "flex",
        width: g.w,
        height: g.h,
        borderRadius: g.r,
        ...(ground ? { boxShadow: `${g.shadow.x}px ${g.shadow.y}px 0 ${CARD_SHADOW[ground]}` } : {}),
      }}
    >
      {/* the slab: its edge, the plastic, the sticker's paper and rules, the well (lib/cardArt/caseArt) */}
      <img src={caseImage(caseArtDoc(g, ink))} width={g.w} height={g.h} style={{ position: "absolute", left: 0, top: 0 }} />
      {/* the sticker's seal, words, and barcode, laid out as the game's (.cc-label: seal, words, barcode);
          from the back, the same sticker seen through the plastic, mirrored about its middle */}
      <div style={{ position: "absolute", ...content, display: "flex", alignItems: "center", gap: L.gapX, ...(side === "back" ? { transform: "scaleX(-1)" } : {}) }}>
        <img src={sealWithRing(ink, L.seal, L.sealRing)} width={sealSize} height={sealSize} style={{ flexShrink: 0 }} />
        {/* .cc-auth's gap is 0.3em of the page's 16 px type */}
        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, gap: 0.3 * 16 * g.px }}>
          <div style={{ ...type, color: CASE_INK, fontFamily: SOEHNE_BOOK, fontWeight: 400, fontSize: L.authSize }}>Authenticated</div>
          {since ? <div style={{ ...type, color: ink, fontWeight: 800, fontSize: L.dateSize }}>{cardDate(Math.floor(since.getTime() / 1000))}</div> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "stretch", gap: 0.25 * L.codeSize }}>
          <img src={caseImage(barcodeDoc(code, CASE_INK))} width={BAR_MODULES} height={L.barsH} style={{ width: "100%", height: L.barsH }} />
          <div style={{ ...type, color: CASE_INK, fontFamily: SOEHNE_BOOK, fontWeight: 400, fontSize: L.codeSize }}>lexigotchi.fun</div>
        </div>
      </div>
      {/* the plastic between the viewer and the sticker, from the back */}
      {side === "back" && <img src={caseImage(caseBackTintDoc(g))} width={g.w} height={g.h} style={{ position: "absolute", left: 0, top: 0 }} />}
      {/* the card in its well */}
      <div style={{ position: "absolute", left: g.card.x, top: g.card.y, display: "flex" }}>{card}</div>
      {/* the plastic's streak of light, over the card too */}
      {gloss && <img src={caseImage(caseGlossDoc(g))} width={g.w} height={g.h} style={{ position: "absolute", left: 0, top: 0 }} />}
    </div>
  );
}
