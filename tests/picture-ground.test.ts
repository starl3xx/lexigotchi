/**
 * A word's pictures lie on the share video's backgrounds (decisions.md #84): a link's picture on
 * the dark one (pewter, quieter), a saved picture on the one the player chose, and the NFT's square
 * picture on the navy table, as before. The owner, 2026-11-29: "yes, save image should have the
 * choice / yes the link and saved pictures should be updated / light is the right default".
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { describe, it, expect, vi } from "vitest";
import { GROUND_INK, LINK_GROUND, parseGround } from "@/lib/cardArt/videoGround";
import { NAVY_TABLE, TABLE, tableDoc } from "@/lib/cardArt/table";
import { showcaseCardPath, CARD_LOOK } from "@/lib/showcase";
import { EARNINGS_CARD_LOOK } from "@/lib/earningsShare";

// These tests are about a network with no contracts (tests/helpers/practiceRegistry).
vi.mock("../config/deployments.json", async (orig) => (await import("./helpers/practiceRegistry")).practiceRegistry(orig));

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
type Rgb = [number, number, number];

/** A PNG's pixels (8 bits a channel, colour with or without alpha: what the renderer writes). */
function pixels(png: Buffer) {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const bpp = png[25] === 6 ? 4 : 3;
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
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      out[y * stride + x] = (v + (filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : paeth)) & 255;
    }
  }
  /** The mean colour of a square of side `n` at (x, y): the table's own colour, its fine lines averaged in. */
  const mean = (x0: number, y0: number, n: number): Rgb => {
    const sum = [0, 0, 0];
    for (let y = y0; y < y0 + n; y++) for (let x = x0; x < x0 + n; x++) for (let k = 0; k < 3; k++) sum[k] += out[y * stride + x * bpp + k];
    return sum.map((s) => s / (n * n)) as Rgb;
  };
  return { width, height, mean };
}
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const far = (a: Rgb, b: Rgb) => Math.max(...a.map((v, k) => Math.abs(v - b[k])));

async function picture(query: string) {
  const { GET } = await import("@/app/s/[text]/card/route");
  const res = await GET(new Request(`https://lexigotchi.test/s/CRANE/card?scene=stock&${query}`), { params: Promise.resolve({ text: "CRANE" }) });
  expect(res.status).toBe(200);
  return pixels(Buffer.from(await res.arrayBuffer()));
}

describe("a word's pictures lie on the share video's backgrounds", () => {
  it("a link's picture lies on Night Table Engraved Cross-Twill (#14212b)", async () => {
    expect(LINK_GROUND).toBe("dark");
    const p = await picture(`v=${CARD_LOOK}`);
    expect([p.width, p.height]).toEqual([1200, 630]);
    const corner = p.mean(4, 4, 24);
    expect(far(corner, hex(GROUND_INK.dark.ground))).toBeLessThan(20);
  }, 60_000);

  it("a saved picture lies on the one the player chose, named in its address", async () => {
    const light = await picture(`saved=1&ground=light&v=${CARD_LOOK}`);
    expect(far(light.mean(4, 4, 24), hex(GROUND_INK.light.ground))).toBeLessThan(20);
  }, 60_000);

  it("a saved picture whose address names no background (the Telegram welcome's) is on the dark one", () => {
    const src = read("src/app/s/[text]/card/route.tsx");
    expect(src).toContain('const ground = saved ? (parseGround(url.searchParams.get("ground")) ?? LINK_GROUND) : LINK_GROUND;');
    expect(parseGround(null)).toBeNull();
    expect(parseGround("navy")).toBeNull();
    expect(parseGround("light")).toBe("light");
  });

  it("the NFT's square picture uses Night Table Engraved Cross-Twill", () => {
    const src = read("src/app/s/[text]/card/route.tsx");
    expect(src).toContain("const ink = square ? NAVY_TABLE : GROUND_INK[ground];");
    expect(NAVY_TABLE).toEqual({ ...TABLE, ridge: "#091016", strength: 0.54, ridgeOpacity: 0.24 });
    // the table's drawing is the one the NFT's pictures and the collection banner were made with
    expect(tableDoc(1200, 630)).toBe(tableDoc(1200, 630, NAVY_TABLE));
  });

  it("the corner mark on a saved picture is the lockup's drawing for its ground (the eyes never invert)", () => {
    const card = read("src/app/_og/wordCard.tsx");
    expect(card).toContain('const cornerDocs = { dark: lockupDoc({ tone: "dark" }), light: lockupDoc({ tone: "paper" }) };');
    expect(read("src/app/s/[text]/card/route.tsx")).toContain("{saved && cornerMark(tall, ground, scale)}");
  });

  it("the earnings picture, a link's picture too, lies on the dark one", () => {
    const src = read("src/app/e/[token]/card/route.tsx");
    expect(src).toContain("const TABLE_INK = GROUND_INK[LINK_GROUND];");
    expect(src).toContain("tableImage(CARD_W, H, TABLE_INK)");
    expect(src).not.toMatch(/TABLE\.ground/);
    expect(EARNINGS_CARD_LOOK).toBeGreaterThanOrEqual(3);
  });

  it("names a saved picture's background in its address, and a link's picture's never", () => {
    expect(showcaseCardPath("CRANE", "x", "stock", true, 0, null, "light")).toContain("ground=light");
    expect(showcaseCardPath("CRANE", "x", "stock", true, 0, null, "dark")).toContain("ground=dark");
    expect(showcaseCardPath("CRANE", "x", "stock", false, 0, null, "light")).not.toContain("ground=");
    expect(CARD_LOOK).toBeGreaterThanOrEqual(22);
  });
});

describe("the player's choice (the owner's C1), for Save image and the video", () => {
  const chooser = read("src/components/cards/GroundChooser.tsx");
  const sheet = read("src/components/cards/WordSheetCard.tsx");
  const video = read("src/components/cards/ShareVideo.tsx");

  it("is two pictures with the game's radio button, kept on the device, Light first", () => {
    // "light is the right default"
    expect(chooser).toContain('return useStoredChoice<Ground>(GROUND_KEY, GROUNDS, "light");');
    expect(chooser).toContain('export const GROUND_KEY = "lexigotchi:video-ground";');
    expect(chooser).toContain("<Radio name={name} value={gr} checked={ground === gr} onChange={() => onPick(gr)} />");
    expect(chooser).toContain(">Background</legend>");
    // kept as it is while the video is made: ten letters drawn again on each progress tick would slow the phone
    expect(chooser).toContain("export const GroundChooser = memo(function GroundChooser(");
    // each picture a thumbnail: the card still, so it doesn't watch the mouse
    expect(chooser).toMatch(/<SceneFrame [^>]*animated=\{false\} small \/>/);
  });

  it("is one choice for both: Save image's picture and the video", () => {
    expect(sheet).toContain("showcaseCardPath(text, \"x\", scene, true, word.prestigeLevel, look?.mark, ground, caseDay)");
    expect(sheet).toContain("<ShareVideo word={word} text={text} scene={scene} ground={ground} link={link} caseDay={caseDay} onMaking={videoMaking} />");
    expect(sheet).toContain("<GroundChooser word={word} scene={scene} ground={ground} caseSince={caseSince} disabled={making || savingImage} onPick={setGround} />");
    expect(video).toMatch(/makeLoop\(\{[\s\S]*?\n\s+ground,\n/);
    // and the case it shows (decisions.md #110): putting the word in its case, or taking it out, lets a made video go too
    expect(video).toContain("}, [text, scene, ground, caseDay]);");
  });
});
