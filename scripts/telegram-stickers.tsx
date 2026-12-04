/**
 * The game's Telegram packs, drawn from the game's own art (src/lib/telegramPacks.ts is the plan).
 *
 *   npm run telegram:stickers                     draw every picture into out/telegram-stickers/
 *   npm run telegram:stickers -- --only HEYOO,a   draw only these (a word as spelled, a letter, logo-a, icon-wake, or "icons")
 *   npm run telegram:stickers -- --edge none      no paper edge round the moving words
 *   npm run telegram:stickers -- --detail tile    emoji letters as plain tiles, without eyes (the default is "bust")
 *   npm run telegram:stickers -- --upload --owner <id>   create the two packs (the owner's word first; see `upload`)
 *   … --upload --owner <id> --replace icon-pot,icon-asleep   also swap these drawings in place (a changed drawing)
 *
 * - **Letters** are the rig (`flatLetter`), with Söhne Fett loaded into the page: the glyph is real
 *   text, and a missing font would fall back without a word.
 * - **A moving word is recorded, not filmed.** Every loop is paused and set to each frame's time, so
 *   a frame is the same on any machine. Each loop is run at the speed that makes it end the clip
 *   where it began (`loopRate`): Telegram plays a sticker round and round. The times start well
 *   past every loop's delay, so nothing waits to begin. The video is VP9 in WebM with its clear
 *   ground kept (`yuva420p`), checked after encoding: its length, its size, no sound, the clear
 *   ground decoded back, and its last frame against its first.
 * - **The logos** are `logo.ts` itself, drawn as `brand:art` draws them (A with its paper grain).
 * - **The icons** are the game's own (`GameIcon`, `TierMark`, `EngravedMark`), drawn for 32 px so
 *   their lines are the weight the game gives a small icon (one drawn for 100 px has hairlines that
 *   vanish at the 20 px of a chat line), on a thin paper edge so their ink outlines read on a dark
 *   chat.
 *
 * Drawing talks to nothing outside this computer. Uploading the packs is a separate step, taken
 * only on the owner's word (`--upload`).
 */
import React from "react";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { chromium, type Page } from "playwright";
import sharp from "sharp";
import { CLIP, CLIP_MS, EMOJI, PACKS, STICKERS, TELEGRAM, fileOf, loopRate, packName, pictureCycleMs, type EmojiItem, type StickerItem, type WordSticker } from "../src/lib/telegramPacks";

(globalThis as unknown as { React: typeof React }).React = React;
const { flatLetter } = await import("@/components/brand/flatLetter");
const { LINK_OVERLAP } = await import("@/components/scenes/layout");
const { leanFor } = await import("@/components/game/tileShapes");
const { LOGO, logoA, logoB } = await import("@/lib/cardArt/logo");
const { svgDoc } = await import("@/lib/cardArt/engrave");
const { RIG_MOTION_CSS } = await import("./rigMotionCss");
const { renderToStaticMarkup } = await import("react-dom/server");
const { GameIcon } = await import("@/components/game/GameIcon");
const { TierMark } = await import("@/components/game/TierMark");
const { EngravedMark } = await import("@/components/game/EngravedMark");

const ROOT = process.cwd();
const OUT = join(ROOT, "out", "telegram-stickers");
const INK = "#1b1714";
const PAPER = "#fbf4e3";
/** The size a letter is drawn at in the page; the camera's pixel ratio takes it to the file's size. */
const DRAW = 120;
/** The paper edge round a moving word, and the ink line round that, in the FILE's pixels. */
const EDGE = { paper: 9, ink: 2.5 } as const;
/** Clear pixels kept round an emoji, in the file's pixels. */
const EMOJI_MARGIN = 2;
/** The size an icon is drawn FOR (its line weight; `markStroke`), and its paper edge in the file's pixels (no ink line: the icon has its own). */
const ICON_DRAWN_FOR = 32;
const ICON_EDGE = { paper: 4, ink: 0 } as const;
/** The most a clip's last frame may differ from its first (the mean, 0 to 255 a channel). */
const SEAM_LIMIT = 1.5;
/** Every loop's time starts here, past any delay the rig gives a letter (ms). */
const T0 = 600_000;
/** The paper grain over logo A, as `brand:art` lays it (docs/icon). */
const GRAIN_OPACITY = 0.07;

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const only = flag("--only")?.split(",").map((s) => s.trim());
const edge = flag("--edge") !== "none";
/** Keep each moving sticker's frames (out/telegram-stickers/frames/) to look at. */
const keepFrames = args.includes("--keep-frames");
const fett = `data:font/ttf;base64,${readFileSync(join(ROOT, "public", "fonts", "soehne-fett.ttf")).toString("base64")}`;
const uri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

const wanted = (item: EmojiItem | StickerItem) => {
  if (!only) return true;
  if (item.kind === "icon" && only.includes("icons")) return true;
  const key = item.kind === "word" ? item.text : item.kind === "letter" ? (item.upper ? item.char.toUpperCase() : item.char) : fileOf(item);
  return only.includes(key);
};

// ── the pages ────────────────────────────────────────────────────────────────────────────────────

/**
 * The paper edge: a die-cut backing of the card's paper with a fine ink line round it, one shape for
 * the whole clip. A sticker sits on a chat's own ground, light or dark, and the rig's arms, legs,
 * and shoes are ink: on a dark ground they would vanish. The shape is everywhere the letters reach
 * in the clip (their confetti and rays excepted: those fly over it and past it), grown by the
 * edge's width, so the letters move on a still piece of paper and its outline never wobbles.
 *
 * `solid` marks the pixels the letters reach; the result is W × H RGBA.
 */
function paperEdge(solid: Uint8Array, W: number, H: number, edge: { paper: number; ink: number } = EDGE): Buffer {
  const d = distanceTo(solid, W, H);
  const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [paper, ink] = [hex(PAPER), hex(INK)];
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    // antialiased: a pixel half a pixel past the edge is half covered
    const p = Math.min(1, Math.max(0, edge.paper + 0.5 - d[i]));
    const a = Math.min(1, Math.max(0, edge.paper + edge.ink + 0.5 - d[i]));
    if (a === 0) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round((paper[c] * p + ink[c] * (a - p)) / a);
    out[i * 4 + 3] = Math.round(a * 255);
  }
  return out;
}

/** Each pixel's distance to the nearest marked one: the exact Euclidean transform (Felzenszwalb and Huttenlocher), by columns then rows. */
function distanceTo(marked: Uint8Array, W: number, H: number): Float64Array {
  const FAR = 1e20;
  const sq = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) sq[i] = marked[i] ? 0 : FAR;
  const n = Math.max(W, H);
  const f = new Float64Array(n), g = new Float64Array(n), z = new Float64Array(n + 1);
  const v = new Int32Array(n);
  const line = (len: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      g[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  };
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) f[y] = sq[y * W + x];
    line(H);
    for (let y = 0; y < H; y++) sq[y * W + x] = g[y];
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) f[x] = sq[y * W + x];
    line(W);
    for (let x = 0; x < W; x++) sq[y * W + x] = Math.sqrt(g[x]);
  }
  return sq;
}

/** What the backing is not cut round: the confetti and the rays fly past the paper's edge. */
const FLIES_FREE = ".animate-tc-confetti,.animate-tc-ray{visibility:hidden}";

/** Where the drawing sits in the page: far enough in that a jump, the confetti, or the rays never leave it. */
const AT = 400;

function letterPage(svgs: string[], overlap: number): string {
  const row = svgs.map((s, i) => `<div style="margin-left:${i ? -overlap : 0}px">${s}</div>`).join("");
  return (
    `<!doctype html><html><head><meta charset="utf-8"><style>` +
    `@font-face{font-family:"Soehne";font-weight:800;src:url(${fett})}:root{--font-body:"Soehne"}` +
    `html,body{margin:0;background:transparent}` +
    `#art{position:absolute;left:${AT}px;top:${AT}px;display:flex;align-items:flex-end}` +
    RIG_MOTION_CSS +
    `</style></head><body><div id="art">${row}</div></body></html>`
  );
}

function wordSvgs(w: WordSticker): string[] {
  return [...w.text].map(
    (ch, i, all) =>
      flatLetter(
        {
          char: ch.toLowerCase(),
          upper: ch !== ch.toLowerCase(),
          state: w.state,
          pose: w.pose,
          size: DRAW,
          detail: "full",
          index: i,
          linkLeft: i > 0,
          linkRight: i < all.length - 1,
          lean: leanFor(w.text, i),
        },
        `w${i}-`,
      ).svg,
  );
}

async function ready(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.fonts.check('800 40px "Soehne"'));
}

// ── time ─────────────────────────────────────────────────────────────────────────────────────────

/** Each running loop's speed for this clip, in the page's own order of its animations. */
async function ratesOf(page: Page): Promise<number[]> {
  const anims = await page.evaluate(() =>
    document.getAnimations().map((a) => ({ name: (a as CSSAnimation).animationName, ms: Number(a.effect?.getComputedTiming().duration ?? 0) })),
  );
  return anims.map((a) => (a.ms > 0 ? loopRate(pictureCycleMs(a.name, a.ms)) : 1));
}

/** Hold every loop at clip time `t` (ms). */
async function holdAt(page: Page, t: number, rates: number[]) {
  await page.evaluate(
    ([t, rates, t0]) => {
      document.getAnimations().forEach((a, i) => {
        a.pause();
        a.currentTime = t0 + t * (rates[i] ?? 1);
      });
    },
    [t, rates, T0] as [number, number[], number],
  );
}

// ── measuring ────────────────────────────────────────────────────────────────────────────────────

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The box of everything not clear in a picture, in its own pixels (null: all clear). */
async function inkBox(png: Buffer): Promise<Box | null> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 2) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

const union = (a: Box | null, b: Box | null): Box | null =>
  !a ? b : !b ? a : { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) };

/** The page's area a drawing may reach (page pixels). */
const STAGE = { x: 0, y: 0, width: 2000, height: 1100 };

/** Where the drawing reaches over the whole clip (or its one still frame), in page pixels. */
async function reach(page: Page, rates: number[] | null): Promise<Box> {
  let box: Box | null = null;
  const times = rates ? Array.from({ length: CLIP.frames }, (_, i) => (i * CLIP_MS) / CLIP.frames) : [0];
  for (const t of times) {
    if (rates) await holdAt(page, t, rates);
    box = union(box, await inkBox(await page.screenshot({ omitBackground: true, clip: STAGE })));
  }
  if (!box) throw new Error("nothing was drawn");
  return box;
}

const even = (n: number) => 2 * Math.round(n / 2);

/** The file's size for a drawing of `w` × `h`: its long side `side`, its short side in proportion (even, for video). */
function fileSize(w: number, h: number, side: number, video: boolean): { W: number; H: number } {
  const k = side / Math.max(w, h);
  const fit = (n: number) => Math.min(side, video ? even(n * k) : Math.round(n * k));
  return w >= h ? { W: side, H: fit(h) } : { W: fit(w), H: side };
}

// ── the pictures ─────────────────────────────────────────────────────────────────────────────────

interface Made {
  file: string;
  format: "static" | "video";
  bytes: number;
  w: number;
  h: number;
  notes: string[];
}

/** A camera at pixel ratio `ratio`, with the page loaded and its fonts in. */
async function camera(browser: import("playwright").Browser, html: string, ratio: number): Promise<{ page: Page; done: () => Promise<void> }> {
  const context = await browser.newContext({ deviceScaleFactor: ratio, viewport: { width: STAGE.width, height: STAGE.height } });
  const page = await context.newPage();
  await page.setContent(html);
  await ready(page);
  return { page, done: () => context.close() };
}

/** Fit a capture to exactly W × H on a clear ground (it is within a pixel of that already). */
const fitTo = (png: Buffer, W: number, H: number) =>
  sharp(png).resize(W, H, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 }).toBuffer();

async function movingWord(browser: import("playwright").Browser, w: WordSticker): Promise<Made> {
  const svgs = wordSvgs(w);
  const overlap = DRAW * LINK_OVERLAP;
  // 1. measure, at the page's own pixels, with no edge
  const plain = await camera(browser, letterPage(svgs, overlap), 1);
  const rates = await ratesOf(plain.page);
  const box = await reach(plain.page, rates);
  await plain.done();
  // 2. the edge, in page pixels at the ratio that brings the long side to 512
  const out = edge ? EDGE.paper + EDGE.ink + 1 : 1;
  const ratio = (TELEGRAM.stickerSide - 2 * out) / Math.max(box.w, box.h);
  const pad = out / ratio;
  const clip = { x: box.x - pad, y: box.y - pad, width: box.w + 2 * pad, height: box.h + 2 * pad };
  const { W, H } = fileSize(clip.width, clip.height, TELEGRAM.stickerSide, true);
  const cam = await camera(browser, letterPage(svgs, overlap), ratio);
  const camRates = await ratesOf(cam.page);
  const shoot = async (i: number) => {
    await holdAt(cam.page, (i * CLIP_MS) / CLIP.frames, camRates);
    return fitTo(await cam.page.screenshot({ omitBackground: true, clip }), W, H);
  };
  let backing: Buffer | null = null;
  if (edge) {
    const hide = await cam.page.addStyleTag({ content: FLIES_FREE });
    const solid = new Uint8Array(W * H);
    for (let i = 0; i < CLIP.frames; i++) {
      const alpha = await sharp(await shoot(i)).ensureAlpha().extractChannel(3).raw().toBuffer();
      for (let p = 0; p < W * H; p++) if (alpha[p] > 8) solid[p] = 1;
    }
    await hide.evaluate((el) => (el as Element).remove());
    backing = await sharp(paperEdge(solid, W, H), { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  }
  const frames = join(OUT, "frames", fileOf(w));
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  for (let i = 0; i <= CLIP.frames; i++) {
    let png = await shoot(i);
    if (backing) png = await sharp(backing).composite([{ input: png }]).png().toBuffer();
    // frame CLIP.frames is the clip's end: kept only to compare with the first
    writeFileSync(join(frames, i === CLIP.frames ? "end.png" : `${String(i).padStart(3, "0")}.png`), png);
  }
  await cam.done();
  const notes: string[] = [];
  const seam = await difference(readFileSync(join(frames, "000.png")), readFileSync(join(frames, "end.png")));
  // a loop that doesn't close jumps every time Telegram plays the clip round. The raised letter's
  // turning rays differ a little at their antialiased edges (GRAIL: 0.45); a real jump is far more.
  if (seam > SEAM_LIMIT) throw new Error(`${fileOf(w)}: the clip ends ${seam.toFixed(2)} away from where it began`);
  notes.push(`loop seam: ${seam.toFixed(2)} (0 is seamless)`);
  const file = join(OUT, "stickers", `${fileOf(w)}.webm`);
  const bytes = encode(frames, file);
  notes.push(...checkVideo(file, W, H));
  if (!keepFrames) rmSync(frames, { recursive: true, force: true });
  return { file, format: "video", bytes, w: W, h: H, notes };
}

/** The mean difference between two pictures of one size, 0 to 255 a channel. */
async function difference(a: Buffer, b: Buffer): Promise<number> {
  const [x, y] = await Promise.all([sharp(a).ensureAlpha().raw().toBuffer(), sharp(b).ensureAlpha().raw().toBuffer()]);
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += Math.abs(x[i] - y[i]);
  return sum / x.length;
}

/**
 * VP9 in WebM with its clear ground, two passes aimed at just under Telegram's 256 KB: the most
 * the file may hold buys the sharpest letters. Aimed lower and tried again if it lands over.
 */
function encode(frames: string, file: string): number {
  mkdirSync(join(file, ".."), { recursive: true });
  const log = join(frames, "pass");
  const input = ["-framerate", String(CLIP.fps), "-i", join(frames, "%03d.png")];
  const vp9 = ["-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-deadline", "good", "-row-mt", "1", "-an", "-passlogfile", log];
  for (let share = 0.92; share > 0.4; share -= 0.06) {
    const kbps = Math.floor((TELEGRAM.maxVideoBytes * 8 * share) / CLIP_MS);
    const rate = ["-b:v", `${kbps}k`, "-maxrate", `${Math.floor(kbps * 1.2)}k`, "-bufsize", `${kbps * 2}k`];
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...input, ...vp9, ...rate, "-cpu-used", "4", "-pass", "1", "-f", "null", "-"]);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...input, ...vp9, ...rate, "-cpu-used", "1", "-pass", "2", file]);
    const bytes = statSync(file).size;
    if (bytes <= TELEGRAM.maxVideoBytes) return bytes;
  }
  throw new Error(`${file}: over ${TELEGRAM.maxVideoBytes} bytes at every rate`);
}

/** What Telegram checks, read back from the file itself. Throws on a fault; returns notes. */
function checkVideo(file: string, W: number, H: number): string[] {
  const probe = JSON.parse(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration,size:stream=codec_name,codec_type,width,height,r_frame_rate:stream_tags", "-of", "json", file]).toString(),
  ) as { format: { duration: string; size: string }; streams: { codec_name: string; codec_type: string; width: number; height: number; r_frame_rate: string; tags?: Record<string, string> }[] };
  const faults: string[] = [];
  const ms = Number(probe.format.duration) * 1000;
  if (!(ms <= TELEGRAM.maxVideoMs)) faults.push(`${ms} ms long`);
  if (probe.streams.length !== 1 || probe.streams[0].codec_type !== "video") faults.push(`streams: ${probe.streams.map((s) => s.codec_type).join(", ")}`);
  const v = probe.streams[0];
  if (v.codec_name !== "vp9") faults.push(`codec ${v.codec_name}`);
  if (v.width !== W || v.height !== H) faults.push(`${v.width} × ${v.height}, not ${W} × ${H}`);
  if (Math.max(v.width, v.height) !== TELEGRAM.stickerSide) faults.push("no side is 512");
  if (v.tags?.alpha_mode !== "1" && v.tags?.ALPHA_MODE !== "1") faults.push("no alpha_mode tag");
  // decode the first frame with libvpx (ffmpeg's own VP9 decoder drops the clear ground) and look at a corner
  const first = execFileSync("ffmpeg", ["-v", "error", "-c:v", "libvpx-vp9", "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "-"]);
  if (first[3] !== 0) faults.push(`the corner is not clear (alpha ${first[3]})`);
  if (faults.length) throw new Error(`${file}: ${faults.join("; ")}`);
  return [`${(ms / 1000).toFixed(3)} s, ${v.r_frame_rate} fps, ${v.width} × ${v.height}, clear ground kept`];
}

/** A still letter for the emoji pack: the tile, plain, filling the square. */
async function letterEmoji(browser: import("playwright").Browser, item: Extract<EmojiItem, { kind: "letter" }>, detail: "full" | "bust" | "tile"): Promise<Made> {
  const svg = flatLetter({ char: item.char, upper: item.upper, size: DRAW, detail, still: true }, "e-").svg;
  const plain = await camera(browser, letterPage([svg], 0), 1);
  const box = await reach(plain.page, null);
  await plain.done();
  const ratio = (TELEGRAM.emojiSide - 2 * EMOJI_MARGIN) / Math.max(box.w, box.h);
  const pad = EMOJI_MARGIN / ratio;
  const cam = await camera(browser, letterPage([svg], 0), ratio);
  const shot = await cam.page.screenshot({ omitBackground: true, clip: { x: box.x - pad, y: box.y - pad, width: box.w + 2 * pad, height: box.h + 2 * pad } });
  await cam.done();
  const { W, H } = fileSize(box.w + 2 * pad, box.h + 2 * pad, TELEGRAM.emojiSide, false);
  const png = await sharp(await fitTo(shot, W, H))
    .extend({ top: Math.floor((100 - H) / 2), bottom: Math.ceil((100 - H) / 2), left: Math.floor((100 - W) / 2), right: Math.ceil((100 - W) / 2), background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
  return still(png, join(OUT, "emoji", `${fileOf(item)}.png`), 100, 100);
}

/** The icon's own drawing, as the game draws it on a light surface, drawn for `ICON_DRAWN_FOR` px. */
function iconSvg(icon: Extract<EmojiItem, { kind: "icon" }>["icon"]): string {
  const el = icon.startsWith("tier-")
    ? React.createElement(TierMark, { tier: icon.slice(5) as "Mythic", size: ICON_DRAWN_FOR })
    : icon.startsWith("mark-")
      ? React.createElement(EngravedMark, { kind: icon.slice(5) as "star", size: ICON_DRAWN_FOR })
      : React.createElement(GameIcon, { name: icon as Parameters<typeof GameIcon>[0]["name"], size: ICON_DRAWN_FOR, surface: "light" });
  return renderToStaticMarkup(el);
}

/** An icon for the emoji pack: the game's drawing, centred, on a die-cut of the card's paper. */
async function iconEmoji(browser: import("playwright").Browser, item: Extract<EmojiItem, { kind: "icon" }>): Promise<Made> {
  const side = TELEGRAM.emojiSide;
  const inner = Math.round(side - 2 * (EMOJI_MARGIN + ICON_EDGE.paper + ICON_EDGE.ink + 0.5));
  const svg = iconSvg(item.icon).replace(/ width="[\d.]+"/, ` width="${inner}"`).replace(/ height="[\d.]+"/, ` height="${inner}"`);
  const context = await browser.newContext({ deviceScaleFactor: 1, viewport: { width: side, height: side } });
  const page = await context.newPage();
  await page.setContent(`<body style="margin:0;background:transparent"><div style="position:absolute;left:${(side - inner) / 2}px;top:${(side - inner) / 2}px;width:${inner}px;height:${inner}px">${svg}</div></body>`);
  const art = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: side, height: side } });
  await context.close();
  const alpha = await sharp(art).ensureAlpha().extractChannel(3).raw().toBuffer();
  const solid = new Uint8Array(side * side);
  for (let i = 0; i < solid.length; i++) if (alpha[i] > 8) solid[i] = 1;
  const backing = await sharp(paperEdge(solid, side, side, ICON_EDGE), { raw: { width: side, height: side, channels: 4 } }).png().toBuffer();
  const png = await sharp(backing).composite([{ input: art }]).png({ compressionLevel: 9 }).toBuffer();
  return still(png, join(OUT, "emoji", `${fileOf(item)}.png`), side, side);
}

/** A logo, as `brand:art` draws it, `side` pixels square. */
async function logoPicture(browser: import("playwright").Browser, logo: "a" | "b", side: number, file: string): Promise<Made> {
  const svg = logo === "a" ? svgDoc(logoA(), LOGO, LOGO) : svgDoc(logoB({ round: true }), LOGO, LOGO);
  const grain = logo === "a" ? grainUri() : null;
  const context = await browser.newContext({ deviceScaleFactor: 1, viewport: { width: side, height: side } });
  const page = await context.newPage();
  await page.setContent(
    `<body style="margin:0;background:transparent"><img src="${uri(svg)}" style="position:absolute;left:0;top:0;width:${side}px;height:${side}px">${
      grain ? `<img src="${grain}" style="position:absolute;left:0;top:0;width:${side}px;height:${side}px;opacity:${GRAIN_OPACITY}">` : ""
    }</body>`,
  );
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0));
  const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: side, height: side } });
  await context.close();
  return still(png, file, side, side);
}

/** The paper grain `brand:art` lays over A (docs/icon/make_grain.py makes it when it is missing). */
function grainUri(): string {
  const dir = join(ROOT, "docs", "icon");
  const path = join(dir, "grain.png");
  if (!existsSync(path)) execFileSync("python3", ["make_grain.py"], { cwd: dir, stdio: "inherit" });
  return `data:image/png;base64,${readFileSync(path).toString("base64")}`;
}

function still(png: Buffer, file: string, w: number, h: number): Made {
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, png);
  if (png.length > TELEGRAM.maxStillBytes) throw new Error(`${file}: ${png.length} bytes`);
  return { file, format: "static", bytes: png.length, w, h, notes: [] };
}

// ── the upload ───────────────────────────────────────────────────────────────────────────────────

/** Where the drawing step wrote an item's file, and Telegram's name for its format. */
function fileFor(pack: "emoji" | "stickers", item: EmojiItem | StickerItem): { path: string; format: "static" | "video" } {
  const video = item.kind === "word";
  return { path: join(OUT, pack, `${fileOf(item)}.${video ? "webm" : "png"}`), format: video ? "video" : "static" };
}

/**
 * Creates the two packs through the bot, from the files the drawing step wrote. **Only on the
 * owner's word:** a pack can be found by anyone the moment it exists. It never moves or removes a
 * sticker already in a pack (the bot's messages name the emoji by their ids, matched by place): a
 * run only adds what is missing from a pack's end, so a run that stopped part way is finished by
 * running it again, and a whole pack is left as it is.
 *
 * A changed drawing is swapped with `--replace <names>` (`fileOf`'s names, such as `icon-pot`):
 * Telegram's `replaceStickerInSet` puts the new picture in the old one's place, with its emoji and
 * keywords from the plan. The swapped emoji gets a new id, which the run records with the rest.
 * Each swap is made once per run, after the pack is checked to be in the plan's order.
 *
 *   TELEGRAM_BOT_TOKEN=… npm run telegram:stickers -- --upload --owner <the owner's Telegram user id>
 *
 * The token is a Vercel Secret, which `vercel env pull` never hands out (it writes "[SENSITIVE]").
 * The owner copies it from @BotFather (/mybots, the bot, API Token: never "Revoke", which would
 * stop the live bot) and runs it from the clipboard, so it is never typed or shown:
 *
 *   TELEGRAM_BOT_TOKEN="$(pbpaste)" npm run telegram:stickers -- --upload --owner <id>; printf '' | pbcopy
 *
 * The token is trimmed. If Telegram doesn't know it, the run says what shape it has: never the token.
 *
 * The packs belong to the owner's own Telegram account (he can edit them in @Stickers), so he must
 * have started a chat with the bot. His id is given on the command line and never kept in the
 * repository. The token is in every request's address, so no address and no whole error is ever
 * printed. What Telegram made (the links, and each emoji's id) is written to `uploaded.json` as
 * each pack is done, and the emoji's ids to `config/telegram-emoji.json` (committed: the bot reads
 * them, `lib/telegramSigns`), once the pack is checked to be in the plan's order.
 */
async function upload() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const owner = Number(flag("--owner"));
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  if (!Number.isSafeInteger(owner) || owner <= 0) throw new Error("--owner <the owner's Telegram user id> is required");
  const replace = [...new Set((flag("--replace") ?? "").split(",").map((n) => n.trim()).filter(Boolean))];
  type Answer = { ok: boolean; result?: unknown; description?: string; parameters?: { retry_after?: number } };
  const call = async <T,>(method: string, body: Record<string, unknown> | FormData): Promise<T> => {
    for (let tries = 0; ; tries++) {
      let answer: Answer;
      try {
        const init: RequestInit = body instanceof FormData ? { method: "POST", body } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
        answer = (await (await fetch(`https://api.telegram.org/bot${token}/${method}`, init)).json()) as Answer;
      } catch {
        throw new Error(`${method}: the request failed`);
      }
      if (answer.ok) return answer.result as T;
      const wait = answer.parameters?.retry_after;
      if (wait && tries < 5) {
        await new Promise((r) => setTimeout(r, (wait + 1) * 1000));
        continue;
      }
      throw new Error(`${method}: ${answer.description ?? "refused"}`);
    }
  };
  // the bot's id (before the colon) is public; the part after it is the secret and is never shown
  const shape = (t: string) => {
    const m = /^(\d+):([A-Za-z0-9_-]+)$/.exec(t);
    return m
      ? `it has a bot token's shape (bot ${m[1]}, ${m[2].length} characters after the colon)`
      : `it is ${t.length} characters and not in a bot token's shape (digits, a colon, then letters)`;
  };
  const me = await call<{ username: string }>("getMe", {}).catch((e: Error) => {
    throw new Error(`${e.message}: Telegram doesn't know this token, and ${shape(token)}`);
  });
  const packs = [
    { key: "emoji", items: EMOJI, type: "custom_emoji", link: "addemoji" },
    { key: "stickers", items: STICKERS, type: "regular", link: "addstickers" },
  ] as const;
  // every file is there before anything is sent
  for (const p of packs) for (const item of p.items) if (!existsSync(fileFor(p.key, item).path)) throw new Error(`${fileFor(p.key, item).path} is missing: draw the packs first`);
  // and every name to swap is an item of a pack
  const known = new Set(packs.flatMap((p) => p.items.map(fileOf)));
  const strangers = replace.filter((n) => !known.has(n));
  if (strangers.length) throw new Error(`--replace: ${strangers.join(", ")} is not in either pack (names as fileOf gives them, such as icon-pot)`);
  const record = join(OUT, "uploaded.json");
  const made: Record<string, unknown> = existsSync(record) ? JSON.parse(readFileSync(record, "utf8")) : {};
  type StickerSet = { sticker_type: string; stickers: { file_id: string; emoji?: string; custom_emoji_id?: string }[] };
  // An id is matched to its item by its PLACE in the pack, so the pack must still be in our order:
  // someone may have moved or removed a sticker in @Stickers. Each sticker's first emoji must be its
  // item's (every icon opens with one no other item has; Telegram may drop the variation selector).
  const bare = (e: string | undefined) => (e ?? "").replace(/\uFE0F/g, "");
  const inOrder = (name: string, items: readonly (EmojiItem | StickerItem)[], set: StickerSet, then: string) => {
    const astray = set.stickers.findIndex((st, i) => !items[i] || bare(st.emoji) !== bare(items[i].emoji[0]));
    if (astray >= 0) {
      const ours = items[astray] ? fileOf(items[astray]) : "none of ours";
      throw new Error(`${name}: sticker ${astray + 1} is not where the plan has it (${ours}): it was moved or changed in @Stickers, so ${then}`);
    }
  };
  for (const p of packs) {
    const name = packName(PACKS[p.key].name, me.username);
    const read = () =>
      call<StickerSet>("getStickerSet", { name }).then(
        (set) => set,
        (e: Error) => {
          if (/STICKERSET_INVALID/.test(e.message)) return null;
          throw e;
        },
      );
    const before = await read();
    if (before && before.sticker_type !== p.type) throw new Error(`${name} is already there as a ${before.sticker_type} pack`);
    // a pack someone rearranged is left alone: adding or swapping by place would put a picture astray
    if (before) inOrder(name, p.items, before, "nothing was added or swapped");
    const have = before?.stickers.length ?? 0;
    // one file at a time, each sent just before it is added
    const input = async (item: EmojiItem | StickerItem, bytes?: Buffer, fileName?: string) => {
      const { path, format } = fileFor(p.key, item);
      const form = new FormData();
      form.set("user_id", String(owner));
      form.set("sticker_format", format);
      form.set("sticker", new Blob([bytes ?? readFileSync(path)]), fileName ?? basename(path));
      const file = await call<{ file_id: string }>("uploadStickerFile", form);
      return { sticker: file.file_id, format, emoji_list: item.emoji, keywords: item.keywords };
    };
    // Telegram sometimes can't process a still it took ("IMAGE_PROCESS_FAILED", 2026-12-02, on
    // one of the icons, with no word on which): the same file once more after a pause, then the
    // same picture as lossless WEBP, which it takes for a still too. Nothing was added or swapped
    // by a refused call, so trying again never puts an item out of its place; if every try is
    // refused, the run stops there, naming the item.
    const send = async (item: EmojiItem | StickerItem, act: (sticker: Record<string, unknown>) => Promise<unknown>) => {
      const { path, format } = fileFor(p.key, item);
      const tries: (() => Promise<Record<string, unknown>>)[] = [() => input(item), () => input(item)];
      if (format === "static") tries.push(async () => input(item, await sharp(readFileSync(path)).webp({ lossless: true }).toBuffer(), `${fileOf(item)}.webp`));
      const refusals: string[] = [];
      for (const [i, sticker] of tries.entries()) {
        try {
          await act(await sticker());
          if (refusals.length) console.log(`${fileOf(item)}: taken on try ${i + 1}`);
          return;
        } catch (e) {
          const why = (e as Error).message;
          if (!/IMAGE_PROCESS_FAILED/.test(why)) throw new Error(`${fileOf(item)}: ${why}`);
          refusals.push(why);
          await new Promise((r) => setTimeout(r, 5000));
        }
      }
      throw new Error(`${fileOf(item)}: Telegram couldn't process it, ${refusals.length} times (the PNG twice, then as WEBP)`);
    };
    if (have >= p.items.length) {
      console.log(`${name} already has ${have} stickers: none to add`);
    } else {
      const add = (item: EmojiItem | StickerItem) => send(item, (sticker) => call("addStickerToSet", { user_id: owner, name, sticker }));
      let missing = p.items.slice(have);
      if (!before) {
        const first = [];
        for (const item of missing.slice(0, TELEGRAM.firstCall)) first.push(await input(item));
        await call("createNewStickerSet", { user_id: owner, name, title: PACKS[p.key].title, sticker_type: p.type, stickers: first });
        missing = missing.slice(TELEGRAM.firstCall);
      }
      for (const item of missing) await add(item);
    }
    // the changed drawings, each in its own place
    const items: readonly (EmojiItem | StickerItem)[] = p.items;
    const swaps = items.flatMap((item, place) => (replace.includes(fileOf(item)) ? [{ item, place }] : []));
    if (swaps.length) {
      const now = (await read())!;
      inOrder(name, items, now, "nothing was swapped");
      for (const { item, place } of swaps) {
        const old = now.stickers[place];
        if (!old) throw new Error(`${name}: ${fileOf(item)} isn't in the pack yet, so there is nothing to swap`);
        await send(item, (sticker) => call("replaceStickerInSet", { user_id: owner, name, old_sticker: old.file_id, sticker }));
        console.log(`${name}: ${fileOf(item)} swapped in its place`);
      }
    }
    const set = (await read())!;
    inOrder(name, p.items, set, "no id was recorded");
    made[p.key] = {
      name,
      link: `https://t.me/${p.link}/${name}`,
      stickers: set.stickers.map((s, i) => ({ item: p.items[i] ? fileOf(p.items[i]) : null, custom_emoji_id: s.custom_emoji_id ?? null })),
    };
    writeFileSync(record, JSON.stringify(made, null, 2) + "\n");
    // The ids the bot uses (lib/telegramSigns): committed, so a deploy carries them.
    if (p.key === "emoji") {
      const ids = Object.fromEntries(set.stickers.map((st, i) => [fileOf(p.items[i]), st.custom_emoji_id]));
      writeFileSync(join(ROOT, "config", "telegram-emoji.json"), JSON.stringify({ pack: name, ids }, null, 2) + "\n");
    }
    console.log(`${name}: ${set.stickers.length} stickers, https://t.me/${p.link}/${name}`);
  }
}

// ── the run ──────────────────────────────────────────────────────────────────────────────────────

async function main() {
  const detail = (flag("--detail") ?? "bust") as "full" | "bust" | "tile";
  const browser = await chromium.launch();
  const made: Made[] = [];
  try {
    for (const item of EMOJI.filter(wanted)) {
      made.push(
        item.kind === "letter"
          ? await letterEmoji(browser, item, detail)
          : item.kind === "icon"
            ? await iconEmoji(browser, item)
            : await logoPicture(browser, item.logo, TELEGRAM.emojiSide, join(OUT, "emoji", `${fileOf(item)}.png`)),
      );
    }
    for (const item of STICKERS.filter(wanted)) {
      made.push(item.kind === "word" ? await movingWord(browser, item) : await logoPicture(browser, item.logo, TELEGRAM.stickerSide, join(OUT, "stickers", `${fileOf(item)}.png`)));
    }
  } finally {
    await browser.close();
  }
  for (const m of made) console.log(`${m.file.slice(ROOT.length + 1)}  ${m.w}×${m.h}  ${(m.bytes / 1024).toFixed(1)} KB  ${m.notes.join("; ")}`);
  writeFileSync(join(OUT, "made.json"), JSON.stringify(made.map((m) => ({ ...m, file: m.file.slice(OUT.length + 1) })), null, 2) + "\n");
}

if (args.includes("--upload")) await upload();
else await main();
