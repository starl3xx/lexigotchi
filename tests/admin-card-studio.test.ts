import sharp from "sharp";
import { describe, it, expect, afterEach } from "vitest";
import {
  applyCasePreset,
  desaturateSvgColors,
  isValidStampDataUrl,
  parseCardStudioRenderPayload,
  sanitizeStudioWord,
  studioFileName,
  syncUpper,
} from "@/lib/admin/cardStudio";
import { SCENE_IDS } from "@/lib/scenes";
import { NUMBERED_HEADER } from "@/components/cards/stamp";
import { POST as renderPost } from "@/app/api/admin/card-studio/render/route";

const ORIG_WALLETS = process.env.NEXT_PUBLIC_ADMIN_WALLETS;
const ORIG_FIDS = process.env.NEXT_PUBLIC_ADMIN_FIDS;

afterEach(() => {
  if (ORIG_WALLETS === undefined) delete process.env.NEXT_PUBLIC_ADMIN_WALLETS;
  else process.env.NEXT_PUBLIC_ADMIN_WALLETS = ORIG_WALLETS;
  if (ORIG_FIDS === undefined) delete process.env.NEXT_PUBLIC_ADMIN_FIDS;
  else process.env.NEXT_PUBLIC_ADMIN_FIDS = ORIG_FIDS;
});

const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("lib/admin/cardStudio helpers", () => {
  it("sanitizes arbitrary words to 1–10 uppercase ASCII letters", () => {
    expect(sanitizeStudioWord("heyoo!")).toBe("HEYOO");
    expect(sanitizeStudioWord("  gm 123 ")).toBe("GM");
    expect(sanitizeStudioWord("supercalifragilistic")).toBe("SUPERCALIF");
    expect(sanitizeStudioWord("12345")).toBe("");
  });

  it("resizes and applies per-letter casing presets", () => {
    expect(syncUpper([true, false], 4, true)).toEqual([true, false, true, true]);
    expect(syncUpper([true, false, true], 2)).toEqual([true, false]);
    expect(applyCasePreset(5, "lower")).toEqual([false, false, false, false, false]);
    expect(applyCasePreset(5, "upper")).toEqual([true, true, true, true, true]);
    expect(applyCasePreset(5, "title")).toEqual([true, false, false, false, false]);
    expect(applyCasePreset(4, "alternating")).toEqual([true, false, true, false]);
  });

  it("builds predictable filenames for images and videos", () => {
    expect(studioFileName("HEYOO", "marquee", "x", "light")).toBe("lexigotchi-heyoo-marquee-x-light.png");
    expect(studioFileName("CLANKER", "gondola", "front", "dark")).toBe("lexigotchi-clanker-gondola-front.png");
    expect(studioFileName("GM", "holidays2026", "back", "navy")).toBe("lexigotchi-gm-holidays2026-back.png");
    expect(studioFileName("HEYOO", "space", "video", "dark")).toBe("lexigotchi-heyoo-space-dark.mp4");
  });

  it("validates custom non-dictionary words, all 20 scenes, collab colors, and base64 stamps", () => {
    for (const scene of SCENE_IDS) {
      const res = parseCardStudioRenderPayload({
        word: "HEYOO",
        upper: [true, true, true, true, true],
        scene,
        tier: "Mythic",
        gild: 5,
        mood: "idle",
        number: 42,
        collab: { a: "#0052ff", b: "#9dc2ff", partner: "Base", stampDataUrl: TINY_PNG_DATA_URL },
        format: "x",
        ground: "light",
        watermark: true,
        back: { finder: "@lexigotchi", set: "Launch", subtitle: "Promo card" },
      });
      expect(res.ok, scene).toBe(true);
    }

    // 10-letter non-dictionary word + plain no-ribbon mode
    const longRes = parseCardStudioRenderPayload({
      word: "LEXIGOTCHI",
      upper: Array.from({ length: 10 }, () => true),
      scene: "stock",
      tier: null,
      gild: 0,
      mood: "hungry",
      number: null,
      collab: null,
      format: "square",
      ground: "navy",
      watermark: false,
      back: {},
    });
    expect(longRes.ok).toBe(true);
    if (longRes.ok) {
      expect(longRes.value.word).toBe("LEXIGOTCHI");
      expect(longRes.value.tier).toBeNull();
    }
  });

  it("rejects invalid payloads and remote stamp URLs", () => {
    expect(parseCardStudioRenderPayload({ word: "", scene: "stock" }).ok).toBe(false);
    expect(parseCardStudioRenderPayload({ word: "HEYOO", upper: [true], scene: "stock" }).ok).toBe(false);
    expect(parseCardStudioRenderPayload({ word: "HEYOO", scene: "nope" }).ok).toBe(false);
    expect(parseCardStudioRenderPayload({ word: "HEYOO", scene: "stock", gild: 9 }).ok).toBe(false);
    expect(parseCardStudioRenderPayload({ word: "HEYOO", scene: "stock", collab: { a: "red", b: "#ffffff" } }).ok).toBe(false);
    expect(isValidStampDataUrl("https://evil.example/logo.png")).toBe(false);
    expect(isValidStampDataUrl(TINY_PNG_DATA_URL)).toBe(true);
    expect(
      parseCardStudioRenderPayload({
        word: "HEYOO",
        scene: "stock",
        collab: { a: "#0052ff", b: "#ffffff", stampDataUrl: "https://evil.example/logo.png" },
      }).ok,
    ).toBe(false);
  });

  it("desaturates SVG paint colors with Rec. 709 luminance while preserving fragment references", () => {
    const sample = '<rect fill="#ff0000" stroke="#00ff00" /><path fill="url(#abc123)" style="stop-color:#0000ff" />';
    expect(desaturateSvgColors(sample, 1)).toBe(sample);
    const grey = desaturateSvgColors(sample, 0);
    // Pure red (255,0,0) -> luminance 0.2126*255 ≈ 54 = 0x36
    expect(grey).toContain('fill="#363636"');
    // Pure green (0,255,0) -> luminance 0.7152*255 ≈ 182 = 0xb6
    expect(grey).toContain('stroke="#b6b6b6"');
    // Pure blue (0,0,255) -> luminance 0.0722*255 ≈ 18 = 0x12
    expect(grey).toContain("stop-color:#121212");
    // Fragment id reference untouched
    expect(grey).toContain('fill="url(#abc123)"');
  });
});

describe("POST /api/admin/card-studio/render", () => {
  it("refuses unauthenticated requests when an admin allowlist is configured", async () => {
    process.env.NEXT_PUBLIC_ADMIN_WALLETS = "0x1111111111111111111111111111111111111111";
    delete process.env.NEXT_PUBLIC_ADMIN_FIDS;

    const req = new Request("http://localhost/api/admin/card-studio/render", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ word: "HEYOO", scene: "marquee" }),
    });
    const res = await renderPost(req);
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("returns 400 on invalid payloads when authorized", async () => {
    delete process.env.NEXT_PUBLIC_ADMIN_WALLETS;
    delete process.env.NEXT_PUBLIC_ADMIN_FIDS;

    const req = new Request("http://localhost/api/admin/card-studio/render", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ word: "1234", scene: "marquee" }),
    });
    const res = await renderPost(req);
    expect(res.status).toBe(400);
  });

  it("renders valid PNG images for custom non-dictionary words (front/x and numbered back)", async () => {
    delete process.env.NEXT_PUBLIC_ADMIN_WALLETS;
    delete process.env.NEXT_PUBLIC_ADMIN_FIDS;

    const frontRes = await renderPost(
      new Request("http://localhost/api/admin/card-studio/render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          word: "HEYOO",
          upper: [true, true, true, true, true],
          scene: "gondola",
          tier: "Mythic",
          gild: 5,
          mood: "idle",
          number: 7,
          collab: { a: "#0052ff", b: "#9dc2ff", partner: "Base", stampDataUrl: TINY_PNG_DATA_URL },
          format: "x",
          ground: "light",
          watermark: true,
          back: {},
        }),
      }),
    );
    expect(frontRes.status).toBe(200);
    expect(frontRes.headers.get("content-type")).toContain("image/png");
    expect(frontRes.headers.get("cache-control")).toBe("no-store");
    const frontBytes = new Uint8Array(await frontRes.arrayBuffer());
    // PNG magic header: 89 50 4E 47
    expect(Array.from(frontBytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);

    const backRes = await renderPost(
      new Request("http://localhost/api/admin/card-studio/render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          word: "LEXIGOTCHI",
          upper: Array.from({ length: 10 }, () => true),
          scene: "holidays2026",
          tier: "Legendary",
          gild: 3,
          mood: "idle",
          number: 42,
          collab: null,
          format: "back",
          ground: "dark",
          watermark: false,
          back: { finder: "@lexigotchi", set: "Launch", subtitle: "Promo edition" },
        }),
      }),
    );
    expect(backRes.status).toBe(200);
    expect(backRes.headers.get("content-type")).toContain("image/png");
    expect(backRes.headers.get(NUMBERED_HEADER)).toBe("1");
    const backBytes = new Uint8Array(await backRes.arrayBuffer());
    expect(Array.from(backBytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    // 1080p bare front/x and back dimensions
    const dvFront = new DataView(frontBytes.buffer, frontBytes.byteOffset, frontBytes.byteLength);
    expect([dvFront.getUint32(16), dvFront.getUint32(20)]).toEqual([1920, 1080]);
    const dvBack = new DataView(backBytes.buffer, backBytes.byteOffset, backBytes.byteLength);
    expect([dvBack.getUint32(16), dvBack.getUint32(20)]).toEqual([1920, 1080]);
  }, 30_000);

  it("renders valid cased PNGs (framed 1080p and cased back) when Collector's case is enabled", async () => {
    delete process.env.NEXT_PUBLIC_ADMIN_WALLETS;
    delete process.env.NEXT_PUBLIC_ADMIN_FIDS;

    const casedX = await renderPost(
      new Request("http://localhost/api/admin/card-studio/render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          word: "THUMP",
          upper: [true, true, true, true, true],
          scene: "rooftop",
          tier: "Rare",
          gild: 0,
          mood: "idle",
          number: 1,
          collab: null,
          cased: true,
          caseDate: "2026-12-02",
          format: "x",
          ground: "light",
          watermark: true,
          back: {},
        }),
      }),
    );
    expect(casedX.status).toBe(200);
    const xBuf = Buffer.from(await casedX.arrayBuffer());
    expect([xBuf.readUInt32BE(16), xBuf.readUInt32BE(20)]).toEqual([1920, 1080]);

    const casedBack = await renderPost(
      new Request("http://localhost/api/admin/card-studio/render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          word: "THUMP",
          upper: [true, true, true, true, true],
          scene: "rooftop",
          tier: "Rare",
          gild: 0,
          mood: "idle",
          number: 1,
          collab: null,
          cased: true,
          caseDate: null,
          format: "back",
          ground: "dark",
          watermark: false,
          back: {},
        }),
      }),
    );
    expect(casedBack.status).toBe(200);
    expect(casedBack.headers.get(NUMBERED_HEADER)).toBe("1");
    const backBuf = Buffer.from(await casedBack.arrayBuffer());
    expect(Array.from(backBuf.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
  }, 30_000);

  it("clips standalone bare front corners by default and keeps square corners only when squareCorners is true", async () => {
    delete process.env.NEXT_PUBLIC_ADMIN_WALLETS;
    delete process.env.NEXT_PUBLIC_ADMIN_FIDS;

    const basePayload = {
      word: "MAGIC",
      upper: [true, true, true, true, true],
      scene: "rooftop",
      tier: "Rare",
      gild: 0,
      mood: "idle",
      number: 31,
      collab: null,
      format: "front",
      ground: "dark",
      watermark: false,
      back: {},
    };

    const roundedRes = await renderPost(
      new Request("http://localhost/api/admin/card-studio/render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(basePayload),
      }),
    );
    expect(roundedRes.status).toBe(200);
    const roundedBuf = Buffer.from(await roundedRes.arrayBuffer());
    const roundedRaw = await sharp(roundedBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([roundedRaw.info.width, roundedRaw.info.height]).toEqual([1920, 1080]);
    // Outer (0, 0) corner is transparent (rounded card face) while interior is opaque
    expect(roundedRaw.data[3]).toBe(0);
    expect(roundedRaw.data[(80 * roundedRaw.info.width + 80) * 4 + 3]).toBe(255);

    const squareRes = await renderPost(
      new Request("http://localhost/api/admin/card-studio/render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...basePayload, squareCorners: true }),
      }),
    );
    expect(squareRes.status).toBe(200);
    const squareBuf = Buffer.from(await squareRes.arrayBuffer());
    const squareRaw = await sharp(squareBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([squareRaw.info.width, squareRaw.info.height]).toEqual([1920, 1080]);
    // WebGL video front texture keeps opaque square corners for in-shader clipping
    expect(squareRaw.data[3]).toBe(255);
  }, 30_000);
});
