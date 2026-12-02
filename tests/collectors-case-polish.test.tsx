// @vitest-environment jsdom
/**
 * Collector's Case polish pass (decisions.md #112):
 * - Sticker uses ink-black (#1b1714) for barcode, "Authenticated", and lexigotchi.fun; rarity ink for date/rules/seal ring.
 * - Single-SVG centered seal ring (logoB with concentric ring).
 * - Word focus buttons order Face · Case · Share (Share always rightmost).
 * - Share's GroundChooser renders miniature cased slabs when cased.
 * - Today C3 Framed Inset Well (.tt-bay-wrap / .tt-bay) and Case icon next to Face.
 * - Collection BagWordCard displays a visible Cased pill.
 * - Shop Collector's case copy clarifies buy-once + small one-time $WORD fee per word, and ShopItemSheet renders draggable CardCase.
 * - /s/[text] share page renders ShowcaseCase when the server says the word is cased.
 * - 1080p video spec with automatic 720p fallback and 1920×1080 saved image sizing.
 */
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { CASE_INK, caseFit } from "@/lib/cardArt/caseArt";
import { CARD_LOOKS } from "@/lib/cardArt/looks";
import { logoB } from "@/lib/cardArt/logo";
import { caseCard } from "@/app/_og/caseCard";
import { cornerMarkBox } from "@/app/_og/wordCard";
import { GroundChooser } from "@/components/cards/GroundChooser";
import { itemWords } from "@/components/game/shop/ShopBuy";
import { VIDEO, VIDEO_FALLBACK } from "@/components/cards/live/support";
import type { OwnedWord } from "@/components/game/state";

const read = (p: string) => readFileSync(p, "utf8");

if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = ((q: string) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
}

const SAMPLE_WORD: OwnedWord = {
  word: "THUMP",
  tier: "Rare",
  upper: [true, true, true, true, true],
  staked: true,
  daysUnfed: 0,
  prestigeLevel: 0,
  prestigePity: 0,
  mine: true,
};

describe("Collector's Case polish pass (#112)", () => {
  it("draws seal + concentric ink ring in a single SVG and uses black ink for barcode, Authenticated, and site", () => {
    const svg = logoB({ round: true, ring: { ink: CARD_LOOKS.Rare.ink, width: 24 } });
    expect(svg).toContain(`stroke="${CARD_LOOKS.Rare.ink}"`);
    expect(svg).toContain("scale(");

    const { g } = caseFit(1920, 1080, cornerMarkBox(false, "light", 1920, 1080, 1.6), 1.6);
    expect(g.label.rightPad).toBeGreaterThan(g.label.inset);
    const html = renderToStaticMarkup(
      caseCard({
        g,
        at: { x: 0, y: 0 },
        card: <i />,
        ink: CARD_LOOKS.Rare.ink,
        since: new Date("2026-12-02T15:00:00Z"),
        code: "THUMP",
        ground: "light",
      }),
    );
    expect(html).toContain(`color:${CASE_INK}`);
    expect(html).toContain(`color:${CARD_LOOKS.Rare.ink}`);
    // Barcode SVG is drawn in CASE_INK, not rarity blue
    const caseCardSrc = read("src/app/_og/caseCard.tsx");
    expect(caseCardSrc).toContain("barcodeDoc(code, CASE_INK)");
  });

  it("renders miniature cased slabs in GroundChooser Light & Dark previews when caseSince is provided", () => {
    const { container: bare } = render(
      <GroundChooser word={SAMPLE_WORD} scene="rooftop" ground="light" disabled={false} onPick={() => {}} />,
    );
    expect(bare.querySelectorAll('[data-cased-preview="1"]')).toHaveLength(0);

    const { container: cased } = render(
      <GroundChooser
        word={SAMPLE_WORD}
        scene="rooftop"
        ground="light"
        caseSince={Date.UTC(2026, 11, 2)}
        disabled={false}
        onPick={() => {}}
      />,
    );
    expect(cased.querySelectorAll('[data-cased-preview="1"]')).toHaveLength(2);
  });

  it("keeps Share rightmost in WordSheetCard (Face · Case · Share) and shows Case beside Face in TodayStage C3 inset bay", () => {
    const wsc = read("src/components/cards/WordSheetCard.tsx");
    const faceIdx = wsc.indexOf('name="cardFace"');
    const caseIdx = wsc.indexOf('name="cardCase"');
    const shareIdx = wsc.indexOf("<ShareNetwork");
    expect(faceIdx).toBeGreaterThan(-1);
    expect(caseIdx).toBeGreaterThan(faceIdx);
    expect(shareIdx).toBeGreaterThan(caseIdx);

    const today = read("src/components/game/TodayStage.tsx");
    expect(today).toContain('className="tt-bay-wrap"');
    expect(today).toContain('className="tt-bay"');
    expect(today).toContain('name="cardCase"');
    expect(today).toContain("openCase: true");
  });

  it("shows a visible Cased pill on BagWordCard and keeps Shop copy clear with interactive 3D spin", () => {
    const bagCard = read("src/components/cards/BagWordCard.tsx");
    expect(bagCard).toContain('name="cardCase"');
    expect(bagCard).toContain("Cased");

    const copy = itemWords({ kind: "item" } as Parameters<typeof itemWords>[0], { scene: null, isCase: true });
    expect(copy).toMatch(/once/i);
    expect(copy).toMatch(/\$WORD/i);
    expect(copy).not.toMatch(/for one word/i);

    const shopSheet = read("src/components/game/sheets/ShopItemSheet.tsx");
    expect(shopSheet).toContain("<CardCase");
    expect(shopSheet).toContain("Drag to spin");
  });

  it("renders ShowcaseCase on /s/[text] share links when cased, and configures 1080p video with 720p fallback", () => {
    const sharePage = read("src/app/s/[text]/page.tsx");
    expect(sharePage).toContain("caseSoon(word)");
    expect(sharePage).toContain("<ShowcaseCase");

    expect([VIDEO.width, VIDEO.height]).toEqual([1920, 1080]);
    expect([VIDEO_FALLBACK.width, VIDEO_FALLBACK.height]).toEqual([1280, 720]);
    expect(VIDEO.codecs[0]).toBe("avc1.420028");
  });
});
