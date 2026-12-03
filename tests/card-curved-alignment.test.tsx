// @vitest-environment node
/**
 * Server-rendered curved-scene alignment and vector letter centering (`src/app/_og/tile.tsx`,
 * `src/app/_og/wordCard.tsx`, `src/lib/cardArt/soehneGlyphs.ts`).
 *
 * Satori rounds CSS `matrix()` entries to 2 decimal places (`toFixed(2)`) and composes
 * `translateY() rotate()` in reversed order, which previously sank right-hand tiles into the
 * Moon horizon and shifted glyphs up to ~15px off-center inside their tiles at 1080p.
 * Applying both the curved-ground `pose` and the Söhne Fett glyph outline inside one SVG keeps
 * all 5 tiles symmetric on the curve and every letter dead-center inside its tile face.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { wordCard, CARD_SERIF, CARD_SERIF_FILE } from "@/app/_og/wordCard";
import { NO_LOOKS } from "@/lib/collabLook";
import { GROUND_INK } from "@/lib/cardArt/videoGround";
import { SOEHNE_GLYPHS } from "@/lib/cardArt/soehneGlyphs";

const ROOT = join(__dirname, "..");
const soehneBold = readFileSync(join(ROOT, "public/fonts/soehne-fett.ttf"));
const serifBold = readFileSync(join(ROOT, CARD_SERIF_FILE));
const soehneBook = readFileSync(join(ROOT, "public/fonts/soehne-buch.ttf"));

describe("curved-scene tile & letter alignment in Satori cards", () => {
  it("provides exact Söhne Fett SVG outlines for all 52 A–Z / a–z characters", () => {
    for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz") {
      const g = SOEHNE_GLYPHS[ch];
      expect(g, ch).toBeDefined();
      expect(g.adv, ch).toBeGreaterThan(200);
      expect(g.d, ch).toMatch(/^M.*Z$/);
    }
  });

  it("keeps curved-ground pose and glyph inside SVG in wordCard (no Satori CSS transform on tile wrappers)", () => {
    const src = readFileSync(join(ROOT, "src/app/_og/wordCard.tsx"), "utf8");
    expect(src).toContain("pose={f.drop || f.deg ? f : undefined}");
    expect(src).toContain("vectorGlyph");
    expect(src).not.toContain("translateY(${f.drop");
  });

  it("aligns BASED symmetrically on Outer Space at 1920×1080 with every letter centered inside its tile", async () => {
    const W = 1920;
    const H = 1080;
    const tiles = [..."BASED"].map((char) => ({ char, upper: true }));
    const card = wordCard({ tiles, scene: "space", cardW: 1536, collab: NO_LOOKS, tierOverride: "Common", ground: "light" });
    const res = new ImageResponse(
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: W,
          height: H,
          fontFamily: "Soehne",
          backgroundColor: GROUND_INK.light.ground,
        }}
      >
        {card}
      </div>,
      {
        width: W,
        height: H,
        fonts: [
          { name: "Soehne", data: soehneBold, weight: 800, style: "normal" },
          { name: CARD_SERIF, data: serifBold, weight: 700, style: "normal" },
          { name: "SoehneBook", data: soehneBook, weight: 400, style: "normal" },
        ],
      },
    );
    const png = Buffer.from(await res.arrayBuffer());
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

    const bands = [
      ["B", 440, 665],
      ["A", 650, 865],
      ["S", 855, 1065],
      ["E", 1060, 1270],
      ["D", 1260, 1490],
    ] as const;

    const centers: Record<string, { bcx: number; bcy: number; dx: number; dy: number }> = {};
    for (const [label, x0, x1] of bands) {
      let bx0 = 1e9;
      let bx1 = 0;
      let by0 = 1e9;
      let by1 = 0;
      for (let y = 450; y < 720; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * info.width + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // LHAW blue border (#3b82f6 -> 59, 130, 246)
          if (Math.abs(r - 59) < 25 && Math.abs(g - 130) < 25 && Math.abs(b - 246) < 25) {
            if (x < bx0) bx0 = x;
            if (x > bx1) bx1 = x;
            if (y < by0) by0 = y;
            if (y > by1) by1 = y;
          }
        }
      }
      // Measure the dark glyph (#111827) strictly inside the inner tile box
      let gx0 = 1e9;
      let gx1 = 0;
      let gy0 = 1e9;
      let gy1 = 0;
      for (let y = by0 + 25; y <= by1 - 25; y++) {
        for (let x = bx0 + 25; x <= bx1 - 25; x++) {
          const i = (y * info.width + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          if (r < 30 && g < 35 && b < 55 && b > r + 5) {
            if (x < gx0) gx0 = x;
            if (x > gx1) gx1 = x;
            if (y < gy0) gy0 = y;
            if (y > gy1) gy1 = y;
          }
        }
      }
      const bcx = (bx0 + bx1) / 2;
      const bcy = (by0 + by1) / 2;
      const gcx = (gx0 + gx1) / 2;
      const gcy = (gy0 + gy1) / 2;
      centers[label] = { bcx, bcy, dx: gcx - bcx, dy: gcy - bcy };
    }

    // Outer symmetric tiles B & D (and A & E) must sit at the same height on the Moon curve (<= 2px)
    expect(Math.abs(centers.B.bcy - centers.D.bcy)).toBeLessThanOrEqual(2);
    expect(Math.abs(centers.A.bcy - centers.E.bcy)).toBeLessThanOrEqual(2);
    // Every printed letter must sit centered inside its tile face (<= 4px in either axis at 1920px)
    for (const [label, c] of Object.entries(centers)) {
      expect(Math.abs(c.dx), `${label} horizontal centering (${c.dx.toFixed(1)}px)`).toBeLessThanOrEqual(4);
      expect(Math.abs(c.dy), `${label} vertical centering (${c.dy.toFixed(1)}px)`).toBeLessThanOrEqual(4);
    }
  }, 30_000);
});
