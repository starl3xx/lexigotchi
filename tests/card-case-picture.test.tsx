/**
 * A cased word's share pictures (decisions.md #110; the owner, 2026-12-02: "When cased, Share
 * should generate images/video of the card *in its case*, not uncased"): the case's measures, its
 * corners one concentric chain from the card outward (decisions.md #99), its fit on every picture
 * the route draws it on, and its sticker, which never names the word.
 */
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { BAR_MODULES, CASE_EDGE, CASE_INK, CASE_MARGIN, MARK_CLEAR, barcodeBars, barcodeDoc, caseArtDoc, caseFit, caseGeometry, caseGlossDoc, cardBox, cardOfOuterWidth } from "@/lib/cardArt/caseArt";
import * as CardCaseModule from "@/components/cards/CardCase";
import { cornerMarkBox, wordCard } from "@/app/_og/wordCard";
import { caseCard } from "@/app/_og/caseCard";
import { CARD_CORNER, CARD_LOOKS } from "@/lib/cardArt/looks";
import { NO_LOOKS } from "@/lib/collabLook";

const tiles = [..."CRANE"].map((char) => ({ char, upper: false }));
/** The outer box's style of a card as the pictures draw it. */
const styleOf = (o: Parameters<typeof wordCard>[0]) => (wordCard(o).props as { style: Record<string, unknown> }).style;
/** Every picture a case is drawn on: a link's (X's and Farcaster's shapes) and a saved one on either table. */
const PICTURES = [
  { name: "link, X", W: 1200, H: 630, mark: null },
  { name: "link, Farcaster", W: 1200, H: 800, mark: null },
  ...(["dark", "light"] as const).flatMap((ground) => [
    { name: `saved, X, ${ground}`, W: 1200, H: 630, mark: cornerMarkBox(false, ground, 1200, 630) },
    { name: `saved, Farcaster, ${ground}`, W: 1200, H: 800, mark: cornerMarkBox(true, ground, 1200, 800) },
  ]),
];

describe("the card a case holds", () => {
  it("is measured as the server's pictures draw a card (app/_og/wordCard)", () => {
    for (const w of [600, 721, 806, 960, 1080]) {
      const c = cardBox(w);
      const style = styleOf({ tiles, scene: "stage", cardW: w, collab: NO_LOOKS });
      expect([style.width, style.height, style.borderRadius]).toEqual([c.outerW, c.outerH, c.r]);
      expect(String(style.border)).toMatch(new RegExp(`^${c.bw}px solid `));
      // the outer corner is the face's plus the ink edge (decisions.md #99)
      expect(c.r).toBe(Math.round(CARD_CORNER * w) + c.bw);
    }
  });

  it("in its case, has the case's ink edge and no shadow of its own; out of it, is drawn as it always was", () => {
    const cased = styleOf({ tiles, scene: "stage", cardW: 721, collab: NO_LOOKS, ground: "dark", cased: true });
    expect(cased.border).toBe(`${cardBox(721).bw}px solid ${CASE_INK}`);
    expect(cased.boxShadow).toBeUndefined();
    const bare = styleOf({ tiles, scene: "stage", cardW: 960, collab: NO_LOOKS, ground: "dark" });
    expect(bare.border).toBe("3px solid #3d5669");
    expect(bare.boxShadow).toBe("6px 7px 0 #091016");
  });

  it("is found from its outer width, exactly, or not at all", () => {
    for (let o = 300; o < 1100; o++) {
      const c = cardOfOuterWidth(o);
      if (c) expect(c.outerW).toBe(o);
    }
  });
});

describe("the case's measures", () => {
  it("are one concentric chain from the card outward, in whole pixels", () => {
    let drawn = 0;
    for (let S = 400; S <= 1080; S++) {
      const g = caseGeometry(S);
      if (!g) continue;
      drawn++;
      // the chain (decisions.md #99: outer = inner + padding)
      expect(g.well.r).toBe(g.card.r + g.well.pad);
      expect(g.label.r).toBe(g.well.r);
      expect(g.faceR).toBe(g.well.r + g.pad);
      expect(g.r).toBe(g.faceR + CASE_EDGE);
      for (const n of [g.w, g.h, g.r, g.faceR, g.pad, g.gap, g.well.r, g.well.pad, g.label.h, g.card.x, g.card.y, g.card.outerW, g.card.outerH]) expect(Number.isInteger(n)).toBe(true);
      // the card fills its well to the well's padding on every side
      expect(g.card.x - g.well.x).toBe(g.well.pad);
      expect(g.well.x + g.well.w - (g.card.x + g.card.outerW)).toBe(g.well.pad);
      expect(g.card.y - g.well.y).toBe(g.well.pad);
      expect(g.well.y + g.well.h - (g.card.y + g.card.outerH)).toBe(g.well.pad);
      // the sticker and the well stand the face's padding in from the slab's edge, the gap between them
      expect(g.label.x).toBe(CASE_EDGE + g.pad);
      expect(g.label.y).toBe(CASE_EDGE + g.pad);
      expect(g.well.y).toBe(g.label.y + g.label.h + g.gap);
      expect(g.h - (g.well.y + g.well.h)).toBe(g.pad + CASE_EDGE);
      expect(g.label.w).toBe(g.w - 2 * (CASE_EDGE + g.pad));
      // the seal stands inside the sticker's inner rule
      expect(g.label.seal + 2 * (g.label.b + g.label.inset)).toBeCloseTo(g.label.h, 6);
      expect(g.label.inset).toBeGreaterThan(g.label.ruleTo);
    }
    expect(drawn).toBeGreaterThan(400);
  });

  it("are the game's (.cc-*) at the slab's width, with the sticker's clamp", () => {
    const g = caseGeometry(800) ?? caseGeometry(801)!;
    const cq = g.w / 100;
    expect(g.pad).toBe(Math.round(2.6 * cq));
    expect(g.gap).toBe(Math.round(2 * cq));
    expect(g.well.pad).toBe(Math.round(1.1 * cq));
    expect(g.label.h).toBe(60); // clamp(40px, 9.4cqw, 60px)
    expect([g.label.authSize, g.label.dateSize, g.label.codeSize, g.label.barsH]).toEqual([15, 16, 14, 18]);
  });
});

describe("the case on each picture", () => {
  it.each(PICTURES)("fits $name: inside the margins, the sticker's corner the well's, clear of the corner mark", ({ W, H, mark }) => {
    const { x, y, g } = caseFit(W, H, mark);
    expect(x).toBeGreaterThanOrEqual(CASE_MARGIN.x);
    expect(y).toBeGreaterThanOrEqual(CASE_MARGIN.y);
    expect(x + g.w).toBeLessThanOrEqual(W - CASE_MARGIN.x);
    expect(y + g.h).toBeLessThanOrEqual(H - CASE_MARGIN.y);
    // centred, to the pixel
    expect(Math.abs(x - (W - x - g.w))).toBeLessThanOrEqual(1);
    expect(Math.abs(y - (H - y - g.h))).toBeLessThanOrEqual(1);
    // the sticker can take the well's corner: it is no more than half its height
    expect(2 * g.label.r).toBeLessThanOrEqual(g.label.h);
    if (mark) {
      const clear = x + g.w + g.shadow.x + MARK_CLEAR <= mark.x || y + g.h + g.shadow.y + MARK_CLEAR <= mark.y;
      expect(clear).toBe(true);
    }
  });

  it("holds a smaller card than the bare picture's, as large as the picture allows", () => {
    expect(caseFit(1200, 630).g.card.w).toBeLessThan(960);
    expect(caseFit(1200, 800).g.card.w).toBeLessThan(1080);
    // one pixel wider would no longer fit (or would have no whole-pixel card)
    const { g } = caseFit(1200, 630);
    for (let S = g.w + 1; S <= g.w + 3; S++) {
      const wider = caseGeometry(S);
      if (wider) expect(wider.h + 2 * CASE_MARGIN.y > 630 || 2 * wider.well.r > wider.label.h).toBe(true);
    }
  });
});

describe("the case's drawing", () => {
  const g = caseFit(1200, 630).g;
  const docs = [caseArtDoc(g, CARD_LOOKS.Mythic.ink), caseGlossDoc(g), barcodeDoc("CRANE", CARD_LOOKS.Rare.ink)];

  it("is what the server's renderer draws faithfully: no text, pattern, filter, or mask, no opacity on a group, every number a number", () => {
    for (const doc of docs) {
      expect(doc).not.toMatch(/<(text|pattern|filter|mask|style|image|script|foreignObject)\b/);
      expect(doc).not.toMatch(/<g[^>]*opacity/);
      expect(doc).not.toMatch(/NaN|Infinity|undefined/);
      const ids = [...doc.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(ids).size).toBe(ids.length);
      for (const [, ref] of doc.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(ref);
    }
  });

  it("rules the sticker in the card's ink, and draws the slab's edge in the case's", () => {
    const art = docs[0];
    expect(art).toContain(`fill="${CARD_LOOKS.Mythic.ink}"`);
    expect(art).toContain(`fill="${CASE_INK}"`);
  });

  it("draws the game's own barcode for the word, which the game's case imports from here", () => {
    expect(CardCaseModule.barcodeBars).toBe(barcodeBars);
    expect(CardCaseModule.BAR_MODULES).toBe(BAR_MODULES);
    expect(docs[2].match(/M\d+ 0h\d+v10h-\d+z/g)).toHaveLength(barcodeBars("CRANE").length);
  });

  it("puts on the sticker what the game's says, and never the word, its number, or its rarity", () => {
    // the card itself is left out: the sticker is what is read here (its pictures' addresses aside)
    const html = renderToStaticMarkup(caseCard({ g, at: { x: 0, y: 0 }, card: <i />, ink: CARD_LOOKS.Common.ink, since: new Date("2026-12-02T15:00:00Z"), code: "CRANE", ground: "dark" })).replace(/src="[^"]*"/g, "");
    expect(html).toContain("Authenticated");
    expect(html).toContain("2 Dec 2026");
    expect(html).toContain("lexigotchi.fun");
    expect(html).not.toMatch(/crane|common|one of one|0042/i);
  });
});
