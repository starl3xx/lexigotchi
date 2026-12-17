/**
 * Pixel-accurate card geometry & margin audit (decisions.md #100).
 *
 * The cards ARE the game. This suite rasterizes the real front frame and back plate SVGs with
 * `sharp` at every production width (160px thumbnail, 320px Bag card, 390px phone stage, 540px
 * desktop stage, and 1200px Share PNG) — using the exact inner box dimensions produced by CSS
 * `border-box` framing — and measures actual rendered pixels on all four sides and all four 45°
 * corners so no future edit can re-introduce:
 *   1. Unequal top/bottom/left/right cream margins (aspect-ratio clip or SVG letterboxing)
 *   2. 45° diagonal corner pinch between the card edge and corner medallions
 *   3. Borders painted on top of the card face instead of outside it (.cc-card, banner, video)
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { CARD_H, CARD_W, svgDoc } from "@/lib/cardArt/engrave";
import { CARD_CORNER, CARD_CORNER_UNITS, CARD_FRAME_PAD, CARD_PAPER } from "@/lib/cardArt/looks";
import { cardArt, cardFrame } from "@/lib/cardArt/scenes";
import { collabBack } from "@/lib/collabLook";
import { collabPlate, materialPlate } from "@/components/cards/material";

const ROOT = resolve(__dirname, "..");
const read = (f: string) => readFileSync(resolve(ROOT, f), "utf8");

/** Rasterize a card SVG (with `fill = true`, matching SceneFrame/CardBack) to raw RGB pixels. */
async function rasterize(innerSvg: string, w: number, h: number, bg: string) {
  const doc = svgDoc(`<rect width="${CARD_W}" height="${CARD_H}" fill="${bg}"/>${innerSvg}`, CARD_W, CARD_H, true);
  const { data, info } = await sharp(Buffer.from(doc))
    .resize(w, h, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    w: info.width,
    h: info.height,
    px(x: number, y: number): [number, number, number] {
      const cx = Math.max(0, Math.min(info.width - 1, Math.round(x)));
      const cy = Math.max(0, Math.min(info.height - 1, Math.round(y)));
      const i = (cy * info.width + cx) * 3;
      return [data[i], data[i + 1], data[i + 2]];
    },
  };
}

/** Color distance from a reference RGB. */
function dist(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Parse `#rrggbb` to RGB tuple. */
function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Measure straight margin from each of the 4 edges to the first engraved border pixel. */
function measureStraightMargins(
  img: Awaited<ReturnType<typeof rasterize>>,
  bgRgb: [number, number, number],
  threshold = 28,
) {
  const mx = Math.floor(img.w / 2);
  const my = Math.floor(img.h / 2);
  const scan = (startX: number, startY: number, dx: number, dy: number, limit: number) => {
    for (let s = 0; s < limit; s++) {
      if (dist(img.px(startX + dx * s, startY + dy * s), bgRgb) > threshold) return s;
    }
    return limit;
  };
  return {
    top: scan(mx, 0, 0, 1, Math.floor(img.h / 4)),
    bottom: scan(mx, img.h - 1, 0, -1, Math.floor(img.h / 4)),
    left: scan(0, my, 1, 0, Math.floor(img.w / 4)),
    right: scan(img.w - 1, my, -1, 0, Math.floor(img.w / 4)),
  };
}

describe("card pixel-perfection audit (decisions.md #100)", () => {
  const CREAM = hexRgb(CARD_PAPER);

  // Exact inner content-box dimensions produced by CSS `.sc.sc-framed` (border-box 2px/3px) and OG PNG.
  const SIZES = [
    { name: "160px thumbnail (2px border)", w: 156, h: 86 },
    { name: "320px Bag card (2px border)", w: 316, h: 176 },
    { name: "390px phone Today stage (3px border)", w: 384, h: 213 },
    { name: "540px desktop Today stage (3px border)", w: 534, h: 298 },
    { name: "1200px full-res Share PNG", w: 1200, h: 675 },
  ] as const;

  for (const { name, w, h } of SIZES) {
    it(`front card has equal top/bottom/left/right cream margins at ${name}`, async () => {
      const inner = `${cardArt("space", "Rare")}${cardFrame("Rare")}`;
      const img = await rasterize(inner, w, h, CARD_PAPER);
      const m = measureStraightMargins(img, CREAM);

      // Every margin must be visible (> 0) and all four sides must match within 1px (rounding floor).
      expect(m.top, `${name} top`).toBeGreaterThan(0);
      expect(Math.abs(m.top - m.bottom), `${name} top=${m.top} vs bottom=${m.bottom}`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.left - m.right), `${name} left=${m.left} vs right=${m.right}`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.top - m.left), `${name} top=${m.top} vs left=${m.left}`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.bottom - m.right), `${name} bottom=${m.bottom} vs right=${m.right}`).toBeLessThanOrEqual(1);

      // At >= 500px, verify all four 45° diagonal corner gaps match the straight margin (zero corner pinch!).
      if (w >= 500) {
        const rx = CARD_CORNER * w;
        const ry = (CARD_CORNER_UNITS / CARD_H) * h;
        const expectedDiag = (CARD_FRAME_PAD / CARD_W) * w;
        const inv = Math.SQRT1_2;
        const corners = [
          { label: "TL", cx: rx, cy: ry, dirX: 1, dirY: 1 },
          { label: "TR", cx: w - 1 - rx, cy: ry, dirX: -1, dirY: 1 },
          { label: "BL", cx: rx, cy: h - 1 - ry, dirX: 1, dirY: -1 },
          { label: "BR", cx: w - 1 - rx, cy: h - 1 - ry, dirX: -1, dirY: -1 },
        ];
        for (const c of corners) {
          // Point on the card's inner paper arc at 45°:
          const startX = c.cx - c.dirX * rx * inv;
          const startY = c.cy - c.dirY * ry * inv;
          let diag = 0;
          for (let s = 0; s < Math.ceil(expectedDiag * 2); s += 0.5) {
            const x = startX + c.dirX * s * inv;
            const y = startY + c.dirY * s * inv;
            if (dist(img.px(x, y), CREAM) > 28) {
              diag = s;
              break;
            }
          }
          // Account for half the 2.2u stroke width (~1.1u): diagonal gap must equal straight margin within 1.5px.
          expect(
            Math.abs(diag - m.top),
            `${name} ${c.label} diag=${diag.toFixed(1)}px vs straight=${m.top}px (pinch detected!)`,
          ).toBeLessThanOrEqual(1.5);
        }
      }
    });
  }

  it("back plate has equal outer margins on all four sides (Rare lace & two-color collab)", async () => {
    const cb = collabBack({ a: "#1b4965", b: "#d9b99b" });
    for (const [label, plate, bg] of [
      ["Rare back @ 320px", materialPlate("rare"), "#0b1f40"],
      ["Rare back @ 1200px", materialPlate("rare"), "#0b1f40"],
      ["Collab back @ 540px", collabPlate(cb), cb.base2],
    ] as const) {
      const dims = label.includes("320") ? [316, 176] : label.includes("540") ? [534, 298] : [1200, 675];
      const img = await rasterize(plate, dims[0], dims[1], bg);
      // Sample the actual background color at the outer corner edge (collab band uses its border color).
      const edgeBg = img.px(Math.floor(img.w / 2), 1);
      const m = measureStraightMargins(img, edgeBg, 24);
      const expected = (16 / CARD_W) * dims[0];
      expect(Math.abs(m.top - expected), `${label} top=${m.top} vs expected=${expected.toFixed(1)}`).toBeLessThanOrEqual(2);
      expect(Math.abs(m.top - m.bottom), `${label} top=${m.top} vs bottom=${m.bottom}`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.left - m.right), `${label} left=${m.left} vs right=${m.right}`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.top - m.left), `${label} top=${m.top} vs left=${m.left}`).toBeLessThanOrEqual(1);
    }
  });

  it("enforces all structural Card Pixel-Perfection invariants across UI, Case, Banner, and Video", () => {
    const css = read("src/app/globals.css");
    // 1. All card SVGs rendered inside bordered CSS boxes use fill = true (preserveAspectRatio="none")
    expect(read("src/components/scenes/SceneFrame.tsx")).toContain("svgDoc(make(), CARD_W, CARD_H, true)");
    expect(read("src/components/cards/CardBack.tsx")).toContain("svgDoc(make(), CARD_W, CARD_H, true)");
    expect(read("src/components/cards/FaceDownCard.tsx")).toContain('svgDoc(materialPlate("common"), CARD_W, CARD_H, true)');
    // 2. Both .sc-face and .cc-card fill .cf edge-to-edge without bottom clipping, and front wells use paper ground
    expect(css).toContain(".sc-face .cf { position: absolute; inset: 0; height: 100%; aspect-ratio: auto; }");
    expect(css).toContain(".cc-card .cf { position: absolute; inset: 0; height: 100%; aspect-ratio: auto; }");
    expect(css).toContain(".cc-frontface .cc-card { background: #fcf7ea; }");
    // 3. .cc-card draws its border on .cc-card itself, never via ::after eating the cream margin
    expect(css).not.toContain(".cc-card::after");
    // 4. Server PNGs, Words collection banner, and WebGL share video all draw ink borders OUTSIDE the card face
    expect(read("src/app/_og/wordCard.tsx")).toContain("borderRadius: Math.round(CARD_CORNER * cardW) + bw");
    expect(read("src/lib/cardArt/collectionArt.ts")).toContain("border-radius:${Math.round(CARD_CORNER * w) + bw}px");
    expect(read("src/components/cards/loop/loopRenderer.ts")).toContain("const PLANE_W = CARD_ASPECT + 2 * LOOP_EDGE;");
  });
});
