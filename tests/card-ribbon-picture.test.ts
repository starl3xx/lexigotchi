/**
 * The ribbon on the server's picture of a card, MEASURED on a real picture: this draws a card's
 * front with the server's own renderer and finds, by colour, the rows the capitals' ink covers,
 * each diamond's middle, the rarity mark's box, and the flags' lowest ink.
 *
 * Why a real picture: the diamonds and the mark are put on the capitals' middle by arithmetic
 * (app/_og/wordCard, `ribbonCapsMiddle`), and one step of that arithmetic is the RENDERER'S OWN: it
 * rounds a line's baseline to a whole pixel. That was found by measuring, and a new version of the
 * renderer could round another way. tests/card-ribbon.test.tsx holds the arithmetic; this holds the
 * arithmetic to what is drawn. Before 2026-11-28 a diamond sat up to 0.8 px off the capitals'
 * middle and the mark's box up to 1.1 px, a different amount at every width (the owner: the
 * rarity's icon "always needs to be lined up vertically with the rarity itself").
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { ImageResponse } from "next/og";
import { CARD_SERIF, CARD_SERIF_FILE, ribbonMeasures, wordCard } from "@/app/_og/wordCard";
import { CARD_H, CARD_W } from "@/lib/cardArt/engrave";
import { mix } from "@/lib/cardArt/faceParts";
import { CARD_LOOKS, CARD_PAPER, RIBBON_DIAMOND } from "@/lib/cardArt/looks";
import { NO_LOOKS } from "@/lib/collabLook";
import { TIER_MARK, TIER_MARK_COLOR, TIER_MARK_INK } from "@/lib/tierMark";
import type { Tier } from "@/lib/economy";

const ROOT = join(__dirname, "..");
const fonts = [
  { name: "Soehne", data: readFileSync(join(ROOT, "public/fonts/soehne-fett.ttf")), weight: 800 as const, style: "normal" as const },
  { name: CARD_SERIF, data: readFileSync(join(ROOT, CARD_SERIF_FILE)), weight: 700 as const, style: "normal" as const },
];

type Rgb = [number, number, number];
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;

/** A PNG's pixels (8 bits a channel, colour with or without alpha: what the renderer writes). */
function pixels(png: Buffer) {
  expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  expect([png[24], png[28]]).toEqual([8, 0]); // 8 bits, not interlaced
  const bpp = png[25] === 6 ? 4 : png[25] === 2 ? 3 : 0;
  expect(bpp).not.toBe(0);
  const parts: Buffer[] = [];
  for (let o = 8; o < png.length; ) {
    const length = png.readUInt32BE(o);
    if (png.toString("latin1", o + 4, o + 8) === "IDAT") parts.push(png.subarray(o + 8, o + 8 + length));
    o += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * bpp;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y ? out[(y - 1) * stride + x] : 0;
      const c = y && x >= bpp ? out[(y - 1) * stride + x - bpp] : 0;
      const paeth = () => {
        const p = a + b - c;
        const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
        return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      };
      out[y * stride + x] = (v + (filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : paeth())) & 255;
    }
  }
  return { width, height, at: (x: number, y: number): Rgb => [out[y * stride + x * bpp], out[y * stride + x * bpp + 1], out[y * stride + x * bpp + 2]] };
}

/** How much of a pixel is one colour over another: its place on the line from `from` to `to`, 0 to 1. */
function cover(p: Rgb, from: Rgb, to: Rgb): number {
  let num = 0;
  let den = 0;
  for (let k = 0; k < 3; k++) {
    num += (p[k] - from[k]) * (to[k] - from[k]);
    den += (to[k] - from[k]) ** 2;
  }
  return Math.max(0, Math.min(1, num / den));
}
const near = (p: Rgb, c: Rgb, tol: number) => p.every((v, k) => Math.abs(v - c[k]) <= tol);

/** The ribbon on a bare picture of a card (the card fills the picture), measured by colour. */
function measure(png: Buffer, tier: Tier) {
  const { width: W, height: H, at } = pixels(png);
  const look = CARD_LOOKS[tier];
  const [ink, paper, ground, mink, mfill, grey] = [rgb(look.ink), rgb(CARD_PAPER), rgb(look.ground), rgb(TIER_MARK_INK), rgb(TIER_MARK_COLOR[tier]), rgb(RIBBON_DIAMOND)];
  const { font, line } = ribbonMeasures(W);
  // the band's upper outline: the first row, from four fifths down, with a long unbroken run of the rarity's ink
  let top = -1;
  let [x0, x1] = [0, 0];
  for (let y = Math.round(H * 0.8); y < H && top < 0; y++) {
    let [run, best, end] = [0, 0, 0];
    for (let x = 0; x < W; x++) {
      if (near(at(x, y), ink, 10)) {
        if (++run > best) [best, end] = [run, x];
      } else run = 0;
    }
    if (best > font * 8) [top, x0, x1] = [y, end - best + 1, end];
  }
  expect(top, "the band").toBeGreaterThan(0);
  // its sides, on a row through its middle (the first row found is its round corner's, which is shorter)
  const through = top + Math.round(font * 1.1);
  while (!near(at(x0, through), ink, 10)) x0--;
  while (near(at(x0 - 1, through), ink, 10)) x0--;
  while (!near(at(x1, through), ink, 10)) x1++;
  while (near(at(x1 + 1, through), ink, 10)) x1++;
  // its inside: down a column in its left padding, past the outline, to the outline again
  const empty = x0 + line + Math.round(font * 0.45);
  let innerTop = top;
  while (near(at(empty, innerTop), ink, 10)) innerTop++;
  let innerBottom = innerTop;
  while (!near(at(empty, innerBottom), ink, 10)) innerBottom++;
  const [ya, yb] = [innerTop + 1, innerBottom - 1];
  // what stands in the band, as runs of columns that hold something darker than its ruled paper, parted by 0.3em of nothing
  const filled = (x: number) => {
    for (let y = ya; y < yb; y++) if (Math.hypot(...at(x, y).map((v, k) => v - paper[k])) > 70) return true;
    return false;
  };
  const blobs: [number, number][] = [];
  let gap = Infinity;
  for (let x = x0 + line + 2; x <= x1 - line - 2; x++) {
    if (!filled(x)) gap++;
    else {
      if (gap >= font * 0.3) blobs.push([x, x]);
      else blobs[blobs.length - 1][1] = x;
      gap = 0;
    }
  }
  const count = ([a, b]: [number, number], is: (p: Rgb) => boolean) => {
    let n = 0;
    for (let x = a; x <= b; x++) for (let y = ya; y < yb; y++) if (is(at(x, y))) n++;
    return n;
  };
  const unit = (font * 1.15) / 20; // pixels a unit of the mark's 20-unit box
  const kind = (blob: [number, number]) => (count(blob, (p) => near(p, mfill, 22)) > unit * unit * 6 ? "mark" : count(blob, (p) => near(p, grey, 8)) > count(blob, (p) => near(p, ink, 14)) ? "diamond" : "text");
  const kinds = blobs.map(kind);
  // An edge, to a part of a pixel: each row's fullest cover by the thing's colour (less what an
  // empty column shows on that row: the band's faint ruled lines); the edge is the first full row,
  // less the cover of the part rows before it.
  const edges = (a: number, b: number, colour: Rgb): [number, number] => {
    const c = (y: number) => {
      const bg = cover(at(empty, y), paper, colour);
      let m = 0;
      for (let x = a; x <= b; x++) m = Math.max(m, cover(at(x, y), paper, colour));
      return Math.max(0, (m - bg) / (1 - bg));
    };
    let first = ya;
    while (c(first) < 0.9) first++;
    let last = yb - 1;
    while (c(last) < 0.9) last--;
    let [t, bt] = [first, last + 1];
    for (let y = first - 1; y >= ya && y >= first - 3; y--) t -= c(y);
    for (let y = last + 1; y < yb && y <= last + 3; y++) bt += c(y);
    return [t, bt];
  };
  // the capitals: the lettering's runs (a piece of lettering's words are less than 0.75em apart)
  const runs: { a: number; b: number; last: number }[] = [];
  blobs.forEach(([a, b], i) => {
    if (kinds[i] !== "text") return;
    const r = runs[runs.length - 1];
    if (r && r.last === i - 1 && a - r.b <= font * 0.75) [r.b, r.last] = [b, i];
    else runs.push({ a, b, last: i });
  });
  const caps = runs.map(({ a, b }) => edges(a, b, ink)).map(([t, bt]) => (t + bt) / 2);
  // each diamond: the centre of its ink
  const diamonds = blobs
    .filter((_, i) => kinds[i] === "diamond")
    .map(([a, b]) => {
      let [sy, sw] = [0, 0];
      for (let y = ya; y < yb; y++)
        for (let x = a - 1; x <= b + 1; x++) {
          const c = cover(at(x, y), paper, grey) - cover(at(empty, y), paper, grey);
          if (c > 0.05) [sy, sw] = [sy + (y + 0.5) * c, sw + c];
        }
      return { middle: sy / sw, colour: at(Math.round((a + b) / 2), Math.round((innerTop + innerBottom) / 2)) };
    });
  // the mark's box, from the lowest ink of its outline: its base's lowest point and half its line (0.6 of a unit)
  const [mx0, mx1] = blobs[kinds.indexOf("mark")];
  const lowest = Math.max(...[...TIER_MARK[tier][0].d.matchAll(/[ML ]?(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[2])));
  const markBox = edges(mx0, mx1, mink)[1] - (lowest + 0.6 - 10) * unit;
  // the flags' lowest ink: down the column 0.6em beyond the band's left end, the flag's pale ground and then its lower outline
  let y = innerBottom - line;
  const column = x0 - Math.round(font * 0.6);
  while (!near(at(column, y), ground, 30)) y++;
  while (near(at(column, y), ground, 30)) y++;
  while (y < H && cover(at(column, y), ground, ink) > 0.5) y++;
  return { W, H, top, inner: innerBottom - innerTop, bottom: innerBottom + line, kinds, caps, diamonds, markBox, flagLow: y, fold: at(x0 + Math.round(font * 0.7), innerBottom + line + 2) };
}

async function front(word: string, cardW: number): Promise<Buffer> {
  const tiles = [...word].map((char, i) => ({ char, upper: i < 2 }));
  const res = new ImageResponse(wordCard({ tiles, scene: "stock", cardW, collab: NO_LOOKS, no: "No. 0020", bare: true }), { width: cardW, height: Math.round((cardW * CARD_H) / CARD_W), fonts });
  return Buffer.from(await res.arrayBuffer());
}

describe("the server's picture of a card: its ribbon, measured on the picture", () => {
  // Rare's mark has a flat base (a square), so its lowest ink is exact; ALBUM is a Rare word
  it("on the 1200 pixel front: the diamonds and the mark's box are within half a pixel of the capitals' middle", async () => {
    const m = measure(await front("ALBUM", 1200), "Rare");
    // "ONE OF ONE", a diamond, "NO. 0020", a diamond, the mark, "RARE"
    expect(m.kinds.filter((k) => k !== "text")).toEqual(["diamond", "diamond", "mark"]);
    expect(m.caps).toHaveLength(3);
    const capitals = m.caps.reduce((a, v) => a + v, 0) / m.caps.length;
    // the three runs of lettering stand on one line
    for (const c of m.caps) expect(Math.abs(c - capitals)).toBeLessThan(0.25);
    expect(m.diamonds).toHaveLength(2);
    for (const d of m.diamonds) {
      expect(Math.abs(d.middle - capitals), "a diamond against the capitals' middle").toBeLessThan(0.5);
      // one graphite, whatever the rarity
      expect(d.colour).toEqual(rgb(RIBBON_DIAMOND));
    }
    expect(Math.abs(m.markBox - capitals), "the mark's box against the capitals' middle").toBeLessThan(0.5);
  }, 30_000);

  it("on the 1200 pixel front: the band is where the measures put it, the flags clear the card's edge, and the fold is drawn", async () => {
    const m = measure(await front("ALBUM", 1200), "Rare");
    const r = ribbonMeasures(1200);
    expect(m.H - m.bottom).toBe(r.up);
    expect(m.inner).toBe(r.inner);
    // the band's top edge where it was before it was raised: 13 pixels above the edge, 64 tall
    expect(m.top).toBe(m.H - 13 - 64);
    // the flags' lowest ink is below the band and above the card's lower edge, by the gap or more
    expect(m.flagLow).toBeGreaterThan(m.bottom + 2);
    expect(m.H - m.flagLow).toBeGreaterThanOrEqual(1200 * 0.003);
    expect(m.flagLow - m.bottom).toBe(r.low);
    // under the band's lower corner: the fold, the rarity's ink 66% into the ribbon's ground
    expect(m.fold).toEqual(rgb(mix(CARD_LOOKS.Rare.ground, CARD_LOOKS.Rare.ink, 0.66)));
  }, 30_000);

  it("at X's card width too (960), where the old ribbon was furthest out: within half a pixel", async () => {
    const m = measure(await front("ALBUM", 960), "Rare");
    const capitals = m.caps.reduce((a, v) => a + v, 0) / m.caps.length;
    for (const d of m.diamonds) expect(Math.abs(d.middle - capitals)).toBeLessThan(0.5);
    expect(Math.abs(m.markBox - capitals)).toBeLessThan(0.5);
    expect(m.H - m.flagLow).toBeGreaterThanOrEqual(960 * 0.003);
  }, 30_000);
});
