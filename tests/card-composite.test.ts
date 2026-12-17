import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { CARD_EDGE, CARD_SHADOW } from "@/app/_og/wordCard";
import {
  COMPOSITE_BG,
  COMPOSITE_EDGE,
  COMPOSITE_H,
  COMPOSITE_SHADOW,
  COMPOSITE_W,
  cardFrameMetrics,
  cardGridLayout,
  composeCardGrid,
} from "@/lib/cardArt/cardComposite";
import { CARD_H, CARD_W } from "@/lib/cardArt/engrave";
import { CARD_CORNER } from "@/lib/cardArt/looks";

const PAPER_RGB: [number, number, number] = [0xfc, 0xf7, 0xea];

function hexRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function pixelAt(data: Buffer, width: number, x: number, y: number): [number, number, number, number] {
  const idx = (y * width + x) * 4;
  return [data[idx], data[idx + 1], data[idx + 2], data[idx + 3]];
}

function isNearRgb(actual: [number, number, number, number], expected: [number, number, number], tol = 4): boolean {
  return (
    Math.abs(actual[0] - expected[0]) <= tol &&
    Math.abs(actual[1] - expected[1]) <= tol &&
    Math.abs(actual[2] - expected[2]) <= tol
  );
}

async function solidPaperCardPng(): Promise<Buffer> {
  return sharp({
    create: {
      width: CARD_W,
      height: CARD_H,
      channels: 4,
      background: { r: PAPER_RGB[0], g: PAPER_RGB[1], b: PAPER_RGB[2], alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

describe("cardComposite multi-card social graphics", () => {
  it("stays synced with wordCard CARD_EDGE / CARD_SHADOW and concentric CARD_CORNER geometry", () => {
    expect(COMPOSITE_EDGE.light).toBe(CARD_EDGE.light);
    expect(COMPOSITE_EDGE.dark).toBe(CARD_EDGE.dark);
    expect(COMPOSITE_EDGE.navy).toBe(CARD_EDGE.dark);
    expect(COMPOSITE_SHADOW.light).toBe(CARD_SHADOW.light);
    expect(COMPOSITE_SHADOW.dark).toBe(CARD_SHADOW.dark);
    expect(COMPOSITE_SHADOW.navy).toBe(CARD_SHADOW.dark);

    for (const w of [840, 870, 1200]) {
      const m = cardFrameMetrics(w);
      expect(m.innerR).toBe(Math.round(CARD_CORNER * w));
      expect(m.outerR).toBe(m.innerR + m.bw);
      expect(m.bw).toBeGreaterThanOrEqual(2);
    }
  });

  it("clips all four corners of every card in a 2up navy composite and paints concentric borders", async () => {
    const card = await solidPaperCardPng();
    const out = await composeCardGrid([card, card], { layout: "2up", ground: "navy" });
    const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

    expect(info.width).toBe(COMPOSITE_W);
    expect(info.height).toBe(COMPOSITE_H);

    const edgeRgb = hexRgb(COMPOSITE_EDGE.navy);
    const slots = cardGridLayout("2up");
    for (const slot of slots) {
      const m = cardFrameMetrics(slot.w);
      // Every outer corner pixel of the card bounding box must be clipped away (never paper)
      for (const [cx, cy] of [
        [slot.x, slot.y],
        [slot.x + slot.w - 1, slot.y],
        [slot.x, slot.y + slot.h - 1],
        [slot.x + slot.w - 1, slot.y + slot.h - 1],
      ]) {
        expect(isNearRgb(pixelAt(data, info.width, cx, cy), PAPER_RGB)).toBe(false);
      }
      // Interior stays paper
      expect(isNearRgb(pixelAt(data, info.width, slot.x + m.innerR + 12, slot.y + m.innerR + 12), PAPER_RGB)).toBe(true);
      // Border outside the left edge matches COMPOSITE_EDGE.navy
      expect(isNearRgb(pixelAt(data, info.width, slot.x - 1, slot.y + Math.floor(slot.h / 2)), edgeRgb)).toBe(true);
    }
  });

  it("clips all four corners of every card in a 2x2 light composite and renders rgba shadow", async () => {
    const card = await solidPaperCardPng();
    const out = await composeCardGrid([card, card, card, card], { layout: "2x2", ground: "light" });
    const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

    expect(info.width).toBe(COMPOSITE_W);
    expect(info.height).toBe(COMPOSITE_H);

    const bgRgb = hexRgb(COMPOSITE_BG.light);
    const edgeRgb = hexRgb(COMPOSITE_EDGE.light);
    const slots = cardGridLayout("2x2");
    for (const slot of slots) {
      const m = cardFrameMetrics(slot.w);
      for (const [cx, cy] of [
        [slot.x, slot.y],
        [slot.x + slot.w - 1, slot.y],
        [slot.x, slot.y + slot.h - 1],
        [slot.x + slot.w - 1, slot.y + slot.h - 1],
      ]) {
        expect(isNearRgb(pixelAt(data, info.width, cx, cy), PAPER_RGB)).toBe(false);
      }
      expect(isNearRgb(pixelAt(data, info.width, slot.x + m.innerR + 12, slot.y + m.innerR + 12), PAPER_RGB)).toBe(true);
      expect(isNearRgb(pixelAt(data, info.width, slot.x - 1, slot.y + Math.floor(slot.h / 2)), edgeRgb)).toBe(true);
      // Offset drop shadow below bottom edge is visibly darker than the light table ground
      const shadowPx = pixelAt(data, info.width, slot.x + Math.floor(slot.w / 2), slot.y + slot.h + m.bw + 2);
      expect(shadowPx[0]).toBeLessThan(bgRgb[0] - 40);
    }
  });

  it("throws when the number of cards does not match the layout", async () => {
    const card = await solidPaperCardPng();
    await expect(composeCardGrid([card], { layout: "2up" })).rejects.toThrow(/requires exactly 2 cards/i);
    await expect(composeCardGrid([card, card], { layout: "2x2" })).rejects.toThrow(/requires exactly 4 cards/i);
  });
});
