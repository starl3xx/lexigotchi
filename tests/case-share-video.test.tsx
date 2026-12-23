/**
 * A cased word's share video (decisions.md #110; the owner, 2026-12-02: "When cased, Share should
 * generate images/video of the card *in its case*, not uncased"): the case's two pictures for the
 * video, drawn only where the server says the word is in its case; the living letters on the card in
 * its well; the slab that turns in the card's place; and a word in no case, whose video is what it
 * always was.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";

// These tests are about a network with no contracts (tests/helpers/practiceRegistry).
vi.mock("../config/deployments.json", async (orig) => (await import("./helpers/practiceRegistry")).practiceRegistry(orig));

const chain = vi.hoisted(() => ({ deployed: false }));
vi.mock("@/lib/onchain/addresses", async (orig) => ({ ...(await orig<typeof import("@/lib/onchain/addresses")>()), isSuiteDeployed: () => chain.deployed }));
// whether the word is in its case: the server's answer, none by default
type CaseRead = { known: boolean; since: Date | null; day: string | null };
const casing = vi.hoisted(() => ({ caseSoon: vi.fn(async (_word: string, _ms?: number): Promise<CaseRead> => ({ known: true, since: null, day: null })) }));
vi.mock("@/lib/shop/caseSoon", () => ({ NOT_CASED: { known: true, since: null, day: null }, CASE_VIDEO_WAIT_MS: 6000, caseSoon: casing.caseSoon }));

const card = (await import("@/app/s/[text]/card/route")).GET;
const back = (await import("@/app/s/[text]/back/route")).GET;
const { CASE_INK, CASE_VIDEO, caseCardFace, caseGeometry, caseGlossDoc, caseVideoGeometry } = await import("@/lib/cardArt/caseArt");
const { CARD_H, CARD_W } = await import("@/lib/cardArt/engrave");
const { NUMBERED_HEADER } = await import("@/components/cards/stamp");
const { frontLayout } = await import("@/components/cards/loop/liveFront");
const { slabMeasures, slabOutline, SIDE_CORNER_STEPS } = await import("@/components/cards/loop/caseSlab");
const { unitPixels } = await import("@/components/cards/loop/camera");
const { VIDEO } = await import("@/components/cards/live/support");
const { lockupDoc } = await import("@/lib/cardArt/logo");
const { wordFootings, wordLayout } = await import("@/components/scenes/layout");
const { showcaseBackPath, showcaseFacePath, showcaseStagePath, CARD_LOOK } = await import("@/lib/showcase");
const sharp = (await import("sharp")).default;

const CASED: CaseRead = { known: true, since: new Date("2026-12-02T15:00:00Z"), day: "20261202" };
const NONE: CaseRead = { known: true, since: null, day: null };
const LONG = /max-age=86400, s-maxage=604800/;
const SHORT = /max-age=300, s-maxage=300/;
const read = (p: string) => readFileSync(p, "utf8");
const fetchCard = (text: string, query: string) => card(new Request(`https://lexigotchi.test/s/${text}/card${query}`), { params: Promise.resolve({ text }) });
const fetchBack = (text: string, query: string) => back(new Request(`https://lexigotchi.test/s/${text}/back${query}`), { params: Promise.resolve({ text }) });
const bytes = async (res: Response) => Buffer.from(await res.arrayBuffer());
const sizeOf = (png: Buffer): [number, number] => [png.readUInt32BE(16), png.readUInt32BE(20)];

/** A picture's pixels, to read colours from. */
async function pixels(png: Buffer) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number): [number, number, number] => {
    const i = (Math.round(y) * info.width + Math.round(x)) * 3;
    return [data[i], data[i + 1], data[i + 2]];
  };
  /** The mean colour of a disc. */
  const disc = (cx: number, cy: number, r: number): [number, number, number] => {
    const sum = [0, 0, 0];
    let n = 0;
    for (let y = Math.ceil(cy - r); y <= cy + r; y++)
      for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
        at(x, y).forEach((c, i) => (sum[i] += c));
        n++;
      }
    return sum.map((s) => s / n) as [number, number, number];
  };
  return { at, disc, w: info.width, h: info.height, data };
}
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

/** The box around every pixel where two pictures of one size differ: there, one has letters and the other none. */
async function changed(a: Buffer, b: Buffer) {
  const [p, q] = await Promise.all([pixels(a), pixels(b)]);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      const i = (y * p.w + x) * 3;
      if (Math.abs(p.data[i] - q.data[i]) + Math.abs(p.data[i + 1] - q.data[i + 1]) + Math.abs(p.data[i + 2] - q.data[i + 2]) < 60) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return { x0, y0, x1, y1 };
}

/**
 * Where, at height `y`, the plastic's streak of light would cross a case's picture `at` of the way
 * along it (.cc-gloss: CSS's linear-gradient(115deg) over the face inside the ink edge), as x.
 */
function alongGloss(g: { w: number; h: number; edge: number }, at: number, y: number): number {
  const a = (115 * Math.PI) / 180;
  const [dx, dy] = [Math.sin(a), -Math.cos(a)];
  const reach = (g.w - 2 * g.edge) * dx + (g.h - 2 * g.edge) * dy;
  return g.w / 2 + ((at - 0.5) * reach - (y - g.h / 2) * dy) / dx;
}

/**
 * The case's picture has no streak of light (the video lays its own over the letters and the stamp):
 * inside the streak's band, over the card's dark art, the card in the well is the bare card's own
 * colour. With the streak, half white over it would lift every channel there by over 25.
 */
async function noGloss(cased: Buffer, bare: Buffer, g: ReturnType<typeof caseVideoGeometry>) {
  const [c, b] = await Promise.all([pixels(cased), pixels(bare)]);
  const f = caseCardFace(g);
  const k = f.w / CARD_W;
  for (const share of [0.25, 0.4]) {
    const y = f.y + share * f.h;
    const x = alongGloss(g, 0.2, y);
    expect(x).toBeGreaterThan(f.x + 10);
    const under = b.disc((x - f.x) / k, (y - f.y) / k, 3 / k);
    expect(Math.max(...under)).toBeLessThan(200);
    expect(dist(c.disc(x, y, 3), under)).toBeLessThan(20);
  }
}

beforeEach(() => {
  chain.deployed = false;
  casing.caseSoon.mockReset();
  casing.caseSoon.mockResolvedValue(NONE);
});

describe("the video's pictures of a word in its case", () => {
  const g = caseVideoGeometry();
  const PICTURES = [
    { name: "the front", get: fetchCard, bare: "?face=1&scene=stage" },
    { name: "the front without its letters", get: fetchCard, bare: "?face=1&letters=0&scene=stage" },
    { name: "the back", get: fetchBack, bare: "?g=0" },
  ];

  it.each(PICTURES)("$name: in its case only when the address asks AND the server says so; otherwise the bare card's very picture", async ({ get, bare }) => {
    const plain = await bytes(await get("CRAne", bare));
    const asks = `${bare}&case=1&k=20261202`;
    // the server says it is in no case, or couldn't say in time: the bare card's very picture
    expect((await bytes(await get("CRAne", asks))).equals(plain)).toBe(true);
    expect(casing.caseSoon).toHaveBeenCalledWith("CRANE", 6000);
    casing.caseSoon.mockResolvedValue({ known: false, since: null, day: null });
    expect((await bytes(await get("CRAne", asks))).equals(plain)).toBe(true);
    // in its case: the case alone, at the video's size
    casing.caseSoon.mockResolvedValue(CASED);
    expect(sizeOf(await bytes(await get("CRAne", asks)))).toEqual([g.w, g.h]);
    // never because the address names a day: without `case=1` nothing is asked, and the picture is what it was
    casing.caseSoon.mockClear();
    expect((await bytes(await get("CRAne", `${bare}&k=20261202`))).equals(plain)).toBe(true);
    expect(casing.caseSoon).not.toHaveBeenCalled();
  }, 120_000);

  it("a house card never asks", async () => {
    await fetchCard("HEYOO", "?face=1&letters=0&case=1&k=20261202");
    await fetchBack("HEYOO", "?case=1&k=20261202");
    expect(casing.caseSoon).not.toHaveBeenCalled();
  }, 60_000);

  it("keeps the case's front for a week only at the address that names the day it went in", async () => {
    casing.caseSoon.mockResolvedValue(CASED);
    expect((await fetchCard("CRAne", "?face=1&letters=0&case=1&k=20261202")).headers.get("cache-control")).toMatch(LONG);
    expect((await fetchCard("CRAne", "?face=1&letters=0&case=1&k=20261130")).headers.get("cache-control")).toMatch(SHORT);
    // out of its case: a video's address from while it was in one is asked for again soon
    casing.caseSoon.mockResolvedValue(NONE);
    expect((await fetchCard("CRAne", "?face=1&letters=0&case=1&k=20261202")).headers.get("cache-control")).toMatch(SHORT);
    // and the bare front's own address is kept as it always was
    expect((await fetchCard("CRAne", "?face=1&letters=0")).headers.get("cache-control")).toMatch(LONG);
  }, 60_000);

  it("the front: the sticker over the well, and the card's face in it, inside the card's ink edge", async () => {
    casing.caseSoon.mockResolvedValue(CASED);
    const p = await pixels(await bytes(await fetchCard("CRAne", "?face=1&letters=0&scene=stage&case=1&k=20261202")));
    const L = g.label;
    // the sticker's paper between its words and its barcode
    expect(dist(p.at(L.x + L.w * 0.6, L.y + L.h / 2), hex("#fcf7ea"))).toBeLessThan(8);
    // the card's ink edge just outside its face, and the card's own paper just inside it
    const f = caseCardFace(g);
    for (const y of [f.y + f.h * 0.3, f.y + f.h * 0.7]) {
      expect(dist(p.at(f.x - 1.5, y), hex(CASE_INK))).toBeLessThan(30);
      expect(dist(p.at(f.x + f.w + 0.5, y), hex(CASE_INK))).toBeLessThan(30);
      expect(dist(p.at(f.x + 2, y), hex(CASE_INK))).toBeGreaterThan(120);
    }
    // no streak of light in the picture: the video lays it over the letters itself
    await noGloss(await bytes(await fetchCard("CRAne", "?face=1&letters=0&scene=stage&case=1&k=20261202")), await bytes(await fetchCard("CRAne", "?face=1&letters=0&scene=stage")), g);
  }, 60_000);

  it("the back: the card's back in the well, and the front's sticker seen through the plastic, mirrored", async () => {
    casing.caseSoon.mockResolvedValue(CASED);
    const [front, backRes] = await Promise.all([fetchCard("CRAne", "?face=1&letters=0&scene=stage&case=1&k=20261202"), fetchBack("CRAne", "?case=1&k=20261202")]);
    // the back still says whether it drew the card's number: the video places the holder's stamp by it
    expect(backRes.headers.get(NUMBERED_HEADER)).toBe("0");
    const casedBack = await bytes(backRes);
    const [f, b] = await Promise.all([pixels(await bytes(front)), pixels(casedBack)]);
    const L = g.label;
    const r = L.seal / 2 - L.sealRing;
    const left = L.x + L.b + L.inset + L.seal / 2;
    const right = L.x + L.w - (L.b + L.inset) - L.seal / 2;
    const y = L.y + L.h / 2;
    // the seal is on the left of the front's sticker and on the right of the back's, under the plastic's tint
    const tinted = f.disc(left, y, r).map((c, i) => 0.7 * c + 0.3 * hex("#d6e8f4")[i]);
    expect(dist(b.disc(right, y, r), tinted)).toBeLessThan(6);
    expect(dist(b.disc(left, y, r), tinted)).toBeGreaterThan(30);
    // the card's back (a dark engraved plate) fills the well's card
    const c = caseCardFace(g);
    expect(Math.max(...b.disc(c.x + c.w * 0.75, c.y + c.h * 0.85, 10))).toBeLessThan(110);
    // and no streak of light over it
    await noGloss(casedBack, await bytes(await fetchBack("CRAne", "?g=0")), g);
  }, 60_000);

  it("the letters stand on the card in the well exactly where the server stands them on a bare card, at the card's width", async () => {
    const bare = await changed(await bytes(await fetchCard("CRAne", "?face=1&scene=stage")), await bytes(await fetchCard("CRAne", "?face=1&letters=0&scene=stage")));
    casing.caseSoon.mockResolvedValue(CASED);
    const cased = await changed(await bytes(await fetchCard("CRAne", "?face=1&scene=stage&case=1&k=20261202")), await bytes(await fetchCard("CRAne", "?face=1&letters=0&scene=stage&case=1&k=20261202")));
    const f = caseCardFace(g);
    const k = f.w / CARD_W;
    // where the letters are in the case, put back into the card's own units: the bare card's, to a few units (a pixel or two)
    expect(Math.abs((cased.x0 - f.x) / k - bare.x0)).toBeLessThan(3);
    expect(Math.abs((cased.x1 - f.x) / k - bare.x1)).toBeLessThan(3);
    expect(Math.abs((cased.y0 - f.y) / k - bare.y0)).toBeLessThan(3);
    expect(Math.abs((cased.y1 - f.y) / k - bare.y1)).toBeLessThan(3);
    // and inside the card's face
    expect(cased.x0).toBeGreaterThan(f.x);
    expect(cased.x1).toBeLessThan(f.x + f.w);
    expect(cased.y1).toBeLessThan(f.y + f.h);
  }, 120_000);
});

describe("the video's case", () => {
  const g = caseVideoGeometry();

  it("is the game's case at the size it is shown in the 1080p video, drawn finer, its corners one chain", () => {
    expect(g.px).toBe(CASE_VIDEO.px * CASE_VIDEO.cssScale);
    // shown about as wide as the 1080p frame's case (1140px at rest, drawn 4/3× finer = ~1520px texture)
    expect(g.w / CASE_VIDEO.px).toBeLessThanOrEqual(CASE_VIDEO.width);
    expect(g.w / CASE_VIDEO.px).toBeGreaterThan(CASE_VIDEO.width - 5);
    // the CSS's fixed pixels at the 1080p texture density (px = 2): sticker 120px, edge 6px, side 36px
    expect(g.label.h).toBe(Math.round(60 * g.px));
    expect(g.edge).toBe(Math.round(3 * g.px));
    expect(g.thick).toBe(18 * g.px);
    expect(g.sideLine).toBe(2 * g.px);
    // the chain from the card outward, and a sticker that can take the well's corner
    expect(g.well.r).toBe(g.card.r + g.well.pad);
    expect(g.r).toBe(g.faceR + g.edge);
    expect(2 * g.well.r).toBeLessThanOrEqual(g.label.h);
    for (const n of [g.w, g.h, g.r, g.faceR, g.pad, g.edge, g.label.h, g.card.x, g.card.y, g.card.outerW, g.card.outerH]) expect(Number.isInteger(n)).toBe(true);
    // the link's and the saved pictures' case is measured as it was (one game pixel to a picture's pixel at 1200w)
    expect(caseGeometry(800)).toEqual(caseGeometry(800, 1));
    expect(caseGeometry(800)?.label.h).toBe(60);
  });

  it("puts the card's face inside the card's ink edge, in the well", () => {
    expect(caseCardFace(g)).toEqual({ x: g.card.x + g.card.bw, y: g.card.y + g.card.bw, w: g.card.w, h: g.card.h });
  });

  it("stands at rest inside the 1080p frame, clear of the game's mark in its corner", () => {
    const perUnit = CASE_VIDEO.px * unitPixels(VIDEO.height);
    const m = slabMeasures({ g, perUnit });
    const px = unitPixels(VIDEO.height);
    const w = m.width * px;
    const h = m.height * px;
    expect(Math.abs(w - CASE_VIDEO.width)).toBeLessThan(5);
    const box = { x0: (VIDEO.width - w) / 2, y0: (VIDEO.height - h) / 2, x1: (VIDEO.width + w) / 2, y1: (VIDEO.height + h) / 2 };
    expect(box.y0).toBeGreaterThan(90);
    // the mark (cards/loop/makeLoop, drawMark): 52 * 1.5 = 78 px tall at 1080p
    const scale = VIDEO.height / 720;
    const mh = Math.round(52 * scale);
    const doc = lockupDoc({ pose: "open", tone: "paper" });
    const mark = { x0: VIDEO.width - Math.round(31 * scale) - (mh * doc.width) / doc.height, y0: VIDEO.height - Math.round(16 * scale) - mh };
    expect(box.x1 < mark.x0 || box.y1 < mark.y0).toBe(true);
    // its side is 18 * 1.5 = 27 px at 1080p (exact 1.5× of 720p's 18 px)
    expect(m.thick * px).toBeCloseTo(18 * CASE_VIDEO.cssScale, 5);
  });

  it("has a side all the way round: one closed outline, every corner on its curve", () => {
    const { width, height, r } = slabMeasures({ g, perUnit: 100 });
    const ring = slabOutline(width, height, r);
    expect(ring).toHaveLength(4 * (SIDE_CORNER_STEPS + 1));
    // each corner's points are on its circle, and the straight runs join one corner to the next
    for (let c = 0; c < 4; c++) {
      const pts = ring.slice(c * (SIDE_CORNER_STEPS + 1), (c + 1) * (SIDE_CORNER_STEPS + 1));
      const cx = (c === 0 || c === 3 ? 1 : -1) * (width / 2 - r);
      const cy = (c < 2 ? 1 : -1) * (height / 2 - r);
      for (const [x, y] of pts) expect(Math.hypot(x - cx, y - cy)).toBeCloseTo(r, 9);
    }
    for (const [x, y] of ring) {
      expect(Math.abs(x)).toBeLessThanOrEqual(width / 2 + 1e-9);
      expect(Math.abs(y)).toBeLessThanOrEqual(height / 2 + 1e-9);
    }
    // a chord is never more than a tenth of a pixel inside the faces' true curve, in the frame at rest
    const sag = g.r * (1 - Math.cos(Math.PI / 4 / SIDE_CORNER_STEPS)) / g.px;
    expect(sag).toBeLessThan(0.1);
  });
});

describe("the living front in its case", () => {
  it("lays the word out on the card in the well at the card's width, as the server lays out a card that wide; the bare card exactly as before", () => {
    const bare = frontLayout(5, "stage");
    expect(bare.face).toEqual({ x: 0, y: 0, w: CARD_W, h: CARD_H });
    expect(bare.L).toEqual(wordLayout(5, 1));
    expect(bare.footings).toEqual(wordFootings("stage", 5, 1));
    const g = caseVideoGeometry();
    const face = caseCardFace(g);
    const cased = frontLayout(5, "spring", { w: g.w, h: g.h, face });
    expect(cased.face).toEqual(face);
    expect(cased.L).toEqual(wordLayout(5, face.w / CARD_W));
    expect(cased.footings).toEqual(wordFootings("spring", 5, face.w / CARD_W));
    // the server's card at that width lays its letters out with the same call
    expect(read("src/app/_og/wordCard.tsx")).toContain("const L = wordLayout(tiles.length, k);");
  });

  it("draws the case's picture whole and the letters from the card's corner, clipped to the card", () => {
    const src = read("src/components/cards/loop/liveFront.tsx");
    expect(src).toContain("g.drawImage(spec.stage, 0, 0, canvas.width, canvas.height);");
    expect(src).toMatch(/if \(spec\.slab\) \{\s*\/\/[^\n]*\n\s*g\.save\(\);\s*g\.beginPath\(\);\s*g\.rect\(face\.x, face\.y, face\.w, face\.h\);\s*g\.clip\(\);\s*g\.translate\(face\.x, face\.y\);/);
  });
});

describe("the video in its case", () => {
  const maker = read("src/components/cards/loop/makeLoop.ts");
  const slab = read("src/components/cards/loop/caseSlab.ts");
  const renderer = read("src/components/cards/loop/loopRenderer.ts");
  const video = read("src/components/cards/ShareVideo.tsx");

  it("is the case's only when both faces came back as the case; otherwise the bare card's, with the other face asked for again bare", () => {
    expect(maker).toContain("const isCase = (img: HTMLImageElement) => !!caseG && img.naturalWidth === caseG.w && img.naturalHeight === caseG.h;");
    expect(maker).toContain("if (uncased && frontLoaded.cased !== isCase(backLoaded.img)) {");
    expect(maker).toContain("if (frontLoaded.cased) frontLoaded = await frontFace(live && { ...live, stage: uncased.stage }, uncased.front);");
    expect(maker).toContain("else backLoaded = await loadBack(withHd(uncased.back, hd), signal);");
    expect(maker).toContain("const slab = frontLoaded.cased && isCase(backLoaded.img) ? caseG : null;");
    // a video that asked for no case never looks at the pictures' size
    expect(maker).toContain("const caseG = uncased ? caseVideoGeometry() : null;");
  });

  it("presses the holder's stamp on the card's back in the well", () => {
    expect(maker).toContain("stampedBack(backImg, stamp, await stampFace, numbered, slab ? caseCardFace(slab) : null)");
    expect(maker).toContain("g.translate(at.x + box.cx * at.w, at.y + box.cy * at.w);");
  });

  it("turns the slab in the card's place, at its pictures' size in the frame, and the bare card as before", () => {
    expect(maker).toContain("slab: slab ? { g: slab, perUnit: CASE_VIDEO.px * unitPixels(VIDEO_HEIGHT) } : undefined,");
    expect(renderer).toContain("const cased = slab ? caseSlab(gl, { front: tFront, back: tBack, slab, veil: VEIL }) : null;");
    expect(renderer).toContain("cased?.slab ?? new Mesh(gl, { geometry: new Plane(gl, { width: PLANE_W, height: PLANE_H }), program });");
    expect(renderer).toContain("shadow.position.set(0, cased ? -(cased.height / 2 + 0.18) : -0.68, -0.2);");
  });

  it("keeps the case's shine, the game's streak of light, over the letters; the light crossing it is the card's veil, never a glare", () => {
    // .cc-gloss: linear-gradient(115deg, ... 0.5 white at 18-22%, 0.28 at 26-28%), as the still pictures draw it
    expect(slab).toContain("col = mix(col, vec3(1.0), 0.5 * band(at, 0.18, 0.22, soft) + 0.28 * band(at, 0.26, 0.28, soft));");
    const doc = caseGlossDoc(caseVideoGeometry());
    for (const stop of ['offset="0.18" stop-color="#ffffff" stop-opacity="0.5"', 'offset="0.22" stop-color="#ffffff" stop-opacity="0.5"', 'offset="0.26" stop-color="#ffffff" stop-opacity="0.28"', 'offset="0.28" stop-color="#ffffff" stop-opacity="0.28"']) expect(doc).toContain(stop);
    const a = (115 * Math.PI) / 180;
    expect(slab).toContain(`vec2 d = vec2(${Math.sin(a).toFixed(6)}, ${(-Math.cos(a)).toFixed(6)});`);
    expect(slab).toContain("col = 1.0 - (1.0 - col) * (1.0 - g * uVeil);");
    expect(slab).not.toMatch(/col \+=|\* 0\.55/);
  });

  it("asks for the case's pictures only when the game shows the word in its case, with the bare card's beside them", () => {
    expect(video).toContain("front: showcaseFacePath(text, scene, word.prestigeLevel, look?.mark, caseDay),");
    expect(video).toContain("back: showcaseBackPath(text, word.prestigeLevel, caseDay),");
    expect(video).toContain("live: { stage: showcaseStagePath(text, scene, word.prestigeLevel, look?.mark, caseDay),");
    expect(video).toMatch(/uncased: caseDay\s*\? \{ front: showcaseFacePath\(text, scene, word\.prestigeLevel, look\?\.mark\), back: showcaseBackPath\(text, word\.prestigeLevel\), stage: showcaseStagePath\(text, scene, word\.prestigeLevel, look\?\.mark\) \}\s*: undefined,/);
    expect(read("src/components/cards/WordSheetCard.tsx")).toContain("link={link} caseDay={caseDay} onMaking={videoMaking} />");
  });

  it("names the case in the three addresses only when asked, and leaves a bare card's addresses as they were", () => {
    expect(showcaseFacePath("CRAne", "stock", 2, null, "20261202")).toBe(`/s/CRAne/card?face=1&v=${CARD_LOOK}&g=2&case=1&k=20261202&scene=stock`);
    expect(showcaseStagePath("CRAne", "stock", 2, null, "20261202")).toBe(`/s/CRAne/card?face=1&letters=0&v=${CARD_LOOK}&g=2&case=1&k=20261202&scene=stock`);
    expect(showcaseBackPath("CRAne", 2, "20261202")).toBe(`/s/CRAne/back?v=${CARD_LOOK}&g=2&case=1&k=20261202`);
    for (const day of [null, undefined, ""]) {
      expect(showcaseFacePath("CRAne", "stock", 2, "1-2", day)).toBe(showcaseFacePath("CRAne", "stock", 2, "1-2"));
      expect(showcaseStagePath("CRAne", "stock", 2, "1-2", day)).toBe(showcaseStagePath("CRAne", "stock", 2, "1-2"));
      expect(showcaseBackPath("CRAne", 2, day)).toBe(showcaseBackPath("CRAne", 2));
    }
  });
});
