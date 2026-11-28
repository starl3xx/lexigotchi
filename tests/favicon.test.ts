/**
 * `/favicon.ico` (lib/cardArt/ico): the owner's choice 6A from the share picture audit
 * (decisions.md #74). Every page names its icon in a tag, so a browser never asked for this
 * address; a robot or an old app that asks for it by habit got "not found".
 *
 * The file is made by `npm run brand:art` from logo A. No test here can run a browser, so what is
 * held is the encoder (pure), and that the file in the repository is whole: three pictures, each
 * sound, opaque, and not blank.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { FAVICON_FILE, FAVICON_SIZES, icoOf, icoPictures } from "@/lib/cardArt/ico";

const ROOT = resolve(__dirname, "..");

describe("the encoder", () => {
  // a 2 px picture: red, green / blue, and one clear pixel
  const rgba = Uint8Array.from([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 9, 9, 9, 0]);
  const bytes = icoOf([{ size: 2, rgba }]);

  it("writes an icon's header and one entry a picture", () => {
    expect([...bytes.subarray(0, 6)]).toEqual([0, 0, 1, 0, 1, 0]);
    // the entry: 2 wide, 2 high, 1 plane, 32 bits, then its length and where it starts
    expect([...bytes.subarray(6, 14)]).toEqual([2, 2, 0, 0, 1, 0, 32, 0]);
    expect(new DataView(bytes.buffer).getUint32(18, true)).toBe(22);
    expect(bytes.length).toBe(22 + 40 + 2 * 2 * 4 + 2 * 4);
  });

  it("stores rows from the bottom, each pixel blue, green, red, alpha", () => {
    const px = 22 + 40;
    // the bottom row first: blue, then the clear pixel; then the top row: red, green
    expect([...bytes.subarray(px, px + 16)]).toEqual([255, 0, 0, 255, 9, 9, 9, 0, 0, 0, 255, 255, 0, 255, 0, 255]);
  });

  it("masks a clear pixel for a reader that ignores alpha", () => {
    const mask = 22 + 40 + 16;
    // the bottom row's second pixel is clear; the top row has none
    expect([...bytes.subarray(mask, mask + 8)]).toEqual([0x40, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("reads back what it wrote", () => {
    const [p] = icoPictures(bytes);
    expect(p).toMatchObject({ size: 2, bits: 32, sound: true });
    expect(p!.pixel(0, 0)).toEqual([255, 0, 0, 255]);
    expect(p!.pixel(1, 0)).toEqual([0, 255, 0, 255]);
    expect(p!.pixel(0, 1)).toEqual([0, 0, 255, 255]);
    expect(p!.pixel(1, 1)).toEqual([9, 9, 9, 0]);
  });

  it("refuses a picture whose pixels don't fill its square, and a side the format can't hold", () => {
    expect(() => icoOf([{ size: 2, rgba: new Uint8Array(15) }])).toThrow(/16 bytes/);
    expect(() => icoOf([{ size: 256, rgba: new Uint8Array(256 * 256 * 4) }])).toThrow(/1 to 255/);
  });
});

describe("the file the site serves", () => {
  const file = join(ROOT, FAVICON_FILE);

  it("is in the folder the site serves at its root, and the app has no second favicon", () => {
    expect(FAVICON_FILE).toBe("public/favicon.ico");
    expect(existsSync(file), "run npm run brand:art").toBe(true);
    // a favicon in the app folder is a route of its own: the two would fight over one address
    expect(existsSync(join(ROOT, "src/app/favicon.ico"))).toBe(false);
  });

  it("holds logo A at 16, 32, and 48 pixels, each a sound uncompressed bitmap", () => {
    const pictures = icoPictures(new Uint8Array(readFileSync(file)));
    expect(pictures.map((p) => p.size)).toEqual([...FAVICON_SIZES]);
    for (const p of pictures) expect(p, `${p.size} px`).toMatchObject({ bits: 32, sound: true });
  });

  it("each picture is opaque (A stands on its own paper) and is a picture, not a blank", () => {
    for (const p of icoPictures(new Uint8Array(readFileSync(file)))) {
      const seen = new Set<string>();
      for (let y = 0; y < p.size; y++) {
        for (let x = 0; x < p.size; x++) {
          const [r, g, b, a] = p.pixel(x, y);
          expect(a, `${p.size} px at ${x},${y}`).toBe(255);
          seen.add(`${r},${g},${b}`);
        }
      }
      expect(seen.size, `${p.size} px`).toBeGreaterThan(20);
      // the four corners are the paper (its grain moves a channel by a shade or two), and the paper is warm
      const paper = p.pixel(0, 0);
      for (const [x, y] of [[p.size - 1, 0], [0, p.size - 1], [p.size - 1, p.size - 1]] as const) {
        p.pixel(x, y).forEach((c, i) => expect(Math.abs(c - paper[i]!), `${p.size} px corner ${x},${y}`).toBeLessThanOrEqual(3));
      }
      expect(paper[2]).toBeLessThan(paper[0]); // more red than blue
    }
  });

  it("every page still names its icon in a tag: a browser does not need this file", () => {
    expect(readFileSync(join(ROOT, "src/app/layout.tsx"), "utf8")).toContain('icons: { icon: "/icon-192.png", apple: "/icon-192.png" }');
  });
});
