/**
 * Make the share loop as an MP4, in the player's browser: the turning card (./loopRenderer), with
 * its letters alive on its front (./liveFront, ./score; decisions.md #48, part 7), six
 * seconds at 30 frames a second, 1280×720 (X's video shape), with the game's name in a corner (a
 * saved picture or video travels without its link; decisions.md #23), in front of the engraved
 * table, light or dark as the player chose (lib/cardArt/videoGround; decisions.md #83). Encoded by the browser's own
 * H.264 encoder (WebCodecs) and packed into MP4 by mp4-muxer. MediaRecorder needs no package, but it
 * records in real time and drops frames on a slow device; this draws each frame and waits for the
 * encoder, so every device makes the same six seconds.
 *
 * Loaded only when the player asks for a video (OGL and the muxer stay out of the first download).
 * One WebGL context: the live back, if one is up, lets go first, and this context is lost when the
 * video is made, fails, or is called off (`signal`).
 *
 * A word in its Collector's case is made in its case (decisions.md #110): its three pictures ask for
 * the case (`case=1`), the server draws it only where it says the word is in one, and the video is
 * the case's only when BOTH faces came back as the case (`uncased` says more).
 */
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type { Tier } from "@/lib/economy";
import type { SceneId } from "@/lib/scenes";
import type { LiveFront } from "./liveFront";
import { EDGES, LOOP_SECONDS, SHADOWS, attachLoop } from "./loopRenderer";
import { restingCardWidth, unitPixels } from "./camera";
import { GROUND_INK, rgbOf, videoGroundDoc, type Ground } from "@/lib/cardArt/videoGround";
import { svgDataUri } from "@/lib/cardArt/engrave";
import { lockupDoc } from "@/lib/cardArt/logo";
import { markEyes, type Eyes } from "./score";
import { STAMP_FACE, STAMP_TURN, inkRgb, numberedFrom, oneInk, stampBox, stampRingSvg } from "../stamp";
import { LoopCancelled, loadImage } from "./loadImage";
import { VIDEO, pickVideoSpec, type VideoSpec } from "../live/support";
import type { TileTier } from "@/lib/rarityFinish";
import type { TileState } from "../../game/TileCharacter";
import { CASE_VIDEO, caseCardFace, caseVideoGeometry, type CaseGeometry } from "@/lib/cardArt/caseArt";

// The 1080p frame height is the scene's reference height for slab sizing (CASE_VIDEO.px * unitPixels(VIDEO_HEIGHT));
// actual output dimensions come from `pickVideoSpec()` (1920×1080 first, 1280×720 automatic fallback).
const VIDEO_HEIGHT = VIDEO.height;

/** Ask the server's bare `/s/` picture routes for 1080p (`hd=1`) when encoding a 1080p video. */
function withHd(src: string, hd: boolean): string {
  if (!hd || !src.startsWith("/s/") || src.includes("hd=1")) return src;
  return `${src}${src.includes("?") ? "&" : "?"}hd=1`;
}

/** How long the holder's picture may take before the video is made without the stamp. */
const STAMP_WAIT_MS = 4000;

/**
 * The back's picture, and what it says of itself: whether the card's number is on it (../stamp,
 * NUMBERED_HEADER). Fetched, not set as an image's address, because only a fetch can read the
 * header; the picture is then made from the bytes that came with it.
 *
 * **The caller lets the bytes go (`release`) only when the video is made.** The picture's address
 * stands for those bytes. WebKit may drop a picture's pixels and read them again from its address
 * when it is drawn: with the address already let go, the back would be drawn blank, with no error,
 * and the video would still be made (Bugbot on #257). If the picture can't be made, they go at once.
 */
export async function loadBack(src: string, signal?: AbortSignal): Promise<{ img: HTMLImageElement; numbered: boolean | null; release: () => void }> {
  const res = await fetch(src, { signal });
  if (!res.ok) throw new Error(`could not load ${src}`);
  const numbered = numberedFrom(res.headers);
  const url = URL.createObjectURL(await res.blob());
  try {
    const img = await loadImage(url, { signal });
    return { img, numbered, release: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

/** The corner mark's height on a 720p video, in pixels (scaled by frameHeight / 720 for 1080p). */
const MARK_HEIGHT_720 = 52;
const MARK_POSES: readonly Eyes[] = ["open", "shut", "left", "right"];
type Mark = { eyes: Record<Eyes, HTMLImageElement>; w: number; h: number };

/**
 * The game's lockup for the video's corner (decisions.md #56, part 2): one still picture for each
 * way its eyes can stand, drawn by the logo's own source, so a frame only picks one. Null if a
 * picture didn't load: the name is then set in type, as it was, because a video is always made.
 */
async function loadMark(ground: Ground, frameHeight: number, signal?: AbortSignal): Promise<Mark | null> {
  try {
    const h = Math.round((MARK_HEIGHT_720 * frameHeight) / 720);
    // on the dark background, the lockup's drawing for a dark ground: its eyes never invert
    const docs = MARK_POSES.map((pose) => lockupDoc({ pose, tone: ground === "dark" ? "dark" : "paper" }));
    const imgs = await Promise.all(docs.map((d) => loadImage(svgDataUri(d.svg), { signal, ms: STAMP_WAIT_MS })));
    return { eyes: Object.fromEntries(MARK_POSES.map((p, i) => [p, imgs[i]])) as Record<Eyes, HTMLImageElement>, w: Math.round((h * docs[0].width) / docs[0].height), h };
  } catch (err) {
    if (err instanceof LoopCancelled) throw err;
    return null;
  }
}

/**
 * The game's mark, quiet, in the bottom right corner, with its eyes as the score has them at
 * time `t`. The video's corners are its background, not a scene: the name is ink on the light
 * background and paper on the dark (loadMark picks the drawing; the type below, the ink).
 */
function drawMark(g: CanvasRenderingContext2D, mark: Mark | null, t: number, ground: Ground, width: number, height: number) {
  const scale = height / 720;
  if (mark) {
    // the name's baseline sits where the type's did: 26 px up at 720p, scaled cleanly for 1080p
    g.drawImage(mark.eyes[markEyes(t)], width - Math.round(31 * scale) - mark.w, height - Math.round(16 * scale) - mark.h, mark.w, mark.h);
    return;
  }
  g.save();
  g.font = `800 ${Math.round(24 * scale)}px "Soehne", system-ui, sans-serif`;
  g.textAlign = "right";
  g.textBaseline = "alphabetic";
  g.fillStyle = ground === "dark" ? "rgba(244, 234, 210, 0.75)" : "rgba(27, 23, 20, 0.6)";
  g.fillText("LEXIGOTCHI", width - Math.round(32 * scale), height - Math.round(26 * scale));
  g.restore();
}

/** The holder's stamp for the video's back: their picture and the back's ink. Where it sits is the back's picture's to say (loadBack). */
export interface LoopStamp {
  src: string;
  ink: string;
}

/**
 * The back's picture with the holder's stamp drawn on it (../stamp: one ink, an engraved ring,
 * turned a little), as the game's back shows it. `face` is the holder's picture, already loaded
 * (or null: it didn't come). It is from another site (Farcaster's or X's), asked for openly: if
 * that site doesn't allow its pixels to be read, it doesn't load, or reading it here throws, and
 * the back is used as it is. `numbered` is what the back's picture said of itself. Nothing here
 * can stop a video from being made, or hold it up: the only wait is the ring, which is the page's own.
 * `card`: where the card's back lies in the picture, in the case's well when the word is in its case
 * (lib/cardArt/caseArt, `caseCardFace`); the whole picture when it is the bare back.
 */
async function stampedBack(back: HTMLImageElement, stamp: LoopStamp, face: HTMLImageElement | null, numbered: boolean, card: { x: number; y: number; w: number } | null = null): Promise<TexImageSource> {
  if (!face) return back;
  try {
    const ring = await loadImage(svgDataUri(stampRingSvg(stamp.ink)), { ms: STAMP_WAIT_MS });
    const W = back.naturalWidth || 1200;
    const H = back.naturalHeight || 675;
    const box = stampBox(numbered);
    // placed on the card's back, by the card's width: the whole picture, or the card in the case's well
    const at = card ?? { x: 0, y: 0, w: W };
    const size = box.size * at.w;
    const d = Math.round(size * STAMP_FACE);
    // the picture, cut square from its middle, in one ink
    const one = document.createElement("canvas");
    one.width = d;
    one.height = d;
    const og = one.getContext("2d")!;
    const side = Math.min(face.naturalWidth, face.naturalHeight);
    og.drawImage(face, (face.naturalWidth - side) / 2, (face.naturalHeight - side) / 2, side, side, 0, 0, d, d);
    const px = og.getImageData(0, 0, d, d); // throws if the site didn't allow it
    oneInk(px.data, inkRgb(stamp.ink));
    og.putImageData(px, 0, 0);

    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const g = out.getContext("2d")!;
    g.drawImage(back, 0, 0, W, H);
    g.translate(at.x + box.cx * at.w, at.y + box.cy * at.w);
    g.rotate((STAMP_TURN * Math.PI) / 180);
    // a soft shadow under the stamp, as on the game's back
    g.save();
    g.shadowColor = "rgba(0, 0, 0, 0.4)";
    g.shadowBlur = 3;
    g.shadowOffsetY = 2;
    g.fillStyle = stamp.ink;
    g.beginPath();
    g.arc(0, 0, d / 2, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.save();
    g.beginPath();
    g.arc(0, 0, d / 2, 0, Math.PI * 2);
    g.clip();
    g.drawImage(one, -d / 2, -d / 2);
    g.restore();
    g.drawImage(ring, -size / 2, -size / 2, size, size);
    return out;
  } catch {
    return back;
  }
}

/**
 * The background's picture (lib/cardArt/videoGround), drawn into a canvas the frame's size, as
 * the stamp's ring is. Null if it didn't load: the video is then made on the background's flat
 * colour, because a video is always made.
 */
async function loadGround(ground: Ground, width: number, height: number, signal?: AbortSignal): Promise<HTMLCanvasElement | null> {
  try {
    const img = await loadImage(svgDataUri(videoGroundDoc(ground, width, height, restingCardWidth(height))), { signal, ms: STAMP_WAIT_MS });
    const sheet = document.createElement("canvas");
    sheet.width = width;
    sheet.height = height;
    sheet.getContext("2d")!.drawImage(img, 0, 0, width, height);
    return sheet;
  } catch (err) {
    if (err instanceof LoopCancelled) throw err;
    return null;
  }
}

/** A file from this site, as a data: address (the letters' font goes inside each of their pictures). */
async function dataUrlOf(src: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch(src, { signal });
  if (!res.ok) throw new Error(`could not load ${src}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error(`could not read ${src}`));
    r.readAsDataURL(blob);
  });
}

/** What the living front needs: the card without its letters, and the word to stand on it. */
export interface LoopLive {
  /** The same-origin path of the card's front without its letters (lib/showcase, showcaseStagePath). */
  stage: string;
  word: string;
  upper: readonly boolean[];
  /** The word's rarity, or its collab colors in place of it (lib/rarityFinish.ts `TileTier`). */
  tier?: TileTier;
  gild: number;
  scene: SceneId;
  /** Optional letter care mood (default `"idle"`). */
  state?: TileState;
  /** Optional curtain-call raised arms pose. */
  armsUp?: boolean;
}

export { LoopCancelled };

/**
 * The video for one word: `front` and `back` are the same-origin paths of its share card and its
 * back picture. `live` makes the front's letters live; if they can't be drawn (a piece doesn't
 * load, a browser can't read one back), the still `front` is used, as before: a video is always
 * made. `onProgress` gets 0–1 as the frames go.
 *
 * `uncased`: the bare card's three addresses, given when `front`, `back`, and `live.stage` ask for
 * the card in its case. Where the server says the word is in no case it draws the bare card's very
 * picture at the case's address, so each face is known by its size (`caseVideoGeometry`): both the
 * case's, and the video is the case's; neither, and it is the bare card's, as it always was; one
 * of each (a read that failed for one), and the other is asked for again, bare. Never a bare
 * card's picture on the case's shape, or the case's on the card's.
 */
export async function makeLoop({
  front,
  back,
  stamp,
  live,
  uncased,
  ground = "light",
  backNumbered,
  showMark = true,
  signal,
  onProgress,
}: {
  front: string;
  back: string;
  /** The bare card's addresses, when the others ask for the card in its case. */
  uncased?: { front: string; back: string; stage: string };
  /** The background the card turns in front of: the player's choice (cards/ShareVideo). */
  ground?: Ground;
  /** The front's living letters. Without it the front is the still picture. */
  live?: LoopLive;
  /** The holder's stamp for the back, where they show one. */
  stamp?: LoopStamp;
  /** Explicit override for whether the back carries a card number (for blob: URLs without response headers). */
  backNumbered?: boolean;
  /** Whether to draw the Lexigotchi lockup in the bottom-right corner (default true). */
  showMark?: boolean;
  signal?: AbortSignal;
  onProgress?: (done: number) => void;
}): Promise<Blob> {
  const spec = await pickVideoSpec();
  if (!spec) throw new Error("no H.264 encoder");
  const hd = spec.height > 720;
  // The holder's picture is asked for beside the card's two faces, with a limit of its own: it is
  // from another site, and a slow or silent one must not hold the video up. Late or refused: no stamp.
  const stampFace = stamp ? loadImage(stamp.src, { open: true, signal, ms: STAMP_WAIT_MS }).catch(() => null) : Promise.resolve(null);
  const markReady = showMark ? loadMark(ground, spec.height, signal) : Promise.resolve(null);
  markReady.catch(() => {}); // a cancel is reported where it is awaited
  const groundReady = loadGround(ground, spec.width, spec.height, signal);
  groundReady.catch(() => {});
  // Whether a picture is the case's (the server drew the word in its case), by its size: asked only
  // when the video asked for the case.
  const caseG = uncased ? caseVideoGeometry() : null;
  const isCase = (img: HTMLImageElement) => !!caseG && img.naturalWidth === caseG.w && img.naturalHeight === caseG.h;
  // The front: living letters on the card's stage, or (where that can't be drawn) the still picture.
  // In its case, the stage is the whole case, and the letters stand on the card in its well.
  const frontFace = async (live: LoopLive | undefined, front: string): Promise<{ img: TexImageSource; living: LiveFront | null; cased: boolean }> => {
    if (live) {
      try {
        const [stage, fontDataUrl, { makeLiveFront }] = await Promise.all([loadImage(withHd(live.stage, hd), { signal }), dataUrlOf("/fonts/soehne-fett.woff2", signal), import("./liveFront")]);
        const cased = isCase(stage);
        const slab = cased && caseG ? { w: caseG.w, h: caseG.h, face: caseCardFace(caseG) } : undefined;
        const living = await makeLiveFront({ word: live.word, upper: live.upper, tier: live.tier, gild: live.gild, scene: live.scene, state: live.state, armsUp: live.armsUp, stage, fontDataUrl, slab });
        return { img: living.canvas, living, cased };
      } catch {
        // a piece didn't load, or this browser couldn't read one back: the still front, as before.
        // (A video that was called off ends just below: the still's own load stops at once.)
      }
    }
    const img = await loadImage(withHd(front, hd), { signal });
    return { img, living: null, cased: isCase(img) };
  };
  const backLoad = loadBack(withHd(back, hd), signal);
  let [frontLoaded, backLoaded] = await Promise.all([frontFace(live, front), backLoad, document.fonts.load('800 30px "Soehne"').catch(() => [])]).catch((err) => {
    // the front failed, or the video was called off: a back that did load is let go
    backLoad.then((b) => b.release()).catch(() => {});
    throw signal?.aborted ? new LoopCancelled() : err;
  });
  // In its case, both faces must be the case's. One that came back bare is the bare card's very
  // picture, so the other is asked for again, bare: the video is then the bare card's.
  if (uncased && frontLoaded.cased !== isCase(backLoaded.img)) {
    const casedBack = backLoaded;
    try {
      if (frontLoaded.cased) frontLoaded = await frontFace(live && { ...live, stage: uncased.stage }, uncased.front);
      else backLoaded = await loadBack(withHd(uncased.back, hd), signal);
    } catch (err) {
      casedBack.release();
      throw signal?.aborted ? new LoopCancelled() : err;
    }
    if (backLoaded !== casedBack) casedBack.release();
  }
  const slab = frontLoaded.cased && isCase(backLoaded.img) ? caseG : null;
  // the back's bytes are kept until the last frame is drawn (loadBack says why)
  try {
    return await film({
      spec,
      frontImg: frontLoaded.img,
      living: frontLoaded.living,
      backImg: backLoaded.img,
      numbered: backNumbered ?? backLoaded.numbered,
      slab,
      stamp,
      stampFace,
      markReady,
      showMark,
      ground,
      groundReady,
      signal,
      onProgress,
    });
  } finally {
    backLoaded.release();
  }
}

/** The frames, drawn and encoded: makeLoop, once both faces are in hand. */
async function film({
  spec,
  frontImg,
  living,
  backImg,
  numbered,
  slab,
  stamp,
  stampFace,
  markReady,
  showMark,
  ground,
  groundReady,
  signal,
  onProgress,
}: {
  spec: VideoSpec;
  /** The front: the still picture, or the living front's own canvas, drawn again for each frame. */
  frontImg: TexImageSource;
  living: LiveFront | null;
  backImg: HTMLImageElement;
  numbered: boolean | null;
  /** In its case: the case's measures (both faces are its pictures). */
  slab: CaseGeometry | null;
  stamp?: LoopStamp;
  stampFace: Promise<HTMLImageElement | null>;
  /** The corner mark's pictures, loading since the start; null when one failed (the name is then set in type). */
  markReady: Promise<Mark | null>;
  showMark: boolean;
  ground: Ground;
  /** The background's picture, loading since the start; null when it failed (the background's flat colour is used). */
  groundReady: Promise<HTMLCanvasElement | null>;
  signal?: AbortSignal;
  onProgress?: (done: number) => void;
}): Promise<Blob> {
  if (signal?.aborted) throw new LoopCancelled();
  const { codec, width, height, fps, bitrate } = spec;
  const frames = LOOP_SECONDS * fps;

  const glCanvas = document.createElement("canvas");
  // the stamp sits where the back's picture says its number is; a picture that doesn't say gets none.
  // In its case, on the card's back in the well.
  const backFace = stamp && numbered !== null ? await stampedBack(backImg, stamp, await stampFace, numbered, slab ? caseCardFace(slab) : null) : backImg;
  if (signal?.aborted) throw new LoopCancelled();
  const mark = await markReady;
  const groundPicture = await groundReady;
  if (signal?.aborted) throw new LoopCancelled();
  const loop = attachLoop(glCanvas, {
    front: frontImg,
    back: backFace,
    width,
    height,
    ground: { picture: groundPicture, paper: rgbOf(GROUND_INK[ground].ground), shadow: SHADOWS[ground], edge: EDGES[ground] },
    // in its case: the case turns in the card's place, as large in the frame as its pictures are drawn finer than it is shown
    slab: slab ? { g: slab, perUnit: CASE_VIDEO.px * unitPixels(VIDEO_HEIGHT) } : undefined,
  });
  // each frame: the turning card, then the name over it, on a plain canvas the encoder reads
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const g = out.getContext("2d")!;

  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: "avc", width, height, frameRate: fps }, fastStart: "in-memory" });
  let failure: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      failure = e;
    },
  });
  try {
    encoder.configure({ codec, width, height, bitrate, framerate: fps });
    for (let i = 0; i < frames; i++) {
      if (signal?.aborted) throw new LoopCancelled();
      if (failure) throw failure;
      if (living) {
        // the letters as they are at this moment, then the card with them on it
        living.draw(i / fps);
        loop.setFront(living.canvas);
      }
      loop.render(i / fps);
      g.drawImage(glCanvas, 0, 0);
      if (showMark) drawMark(g, mark, i / fps, ground, width, height);
      const frame = new VideoFrame(out, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();
      // the encoder sets the pace: never more than a few frames ahead of it; and the page breathes
      while (encoder.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 0));
      await new Promise((r) => setTimeout(r, 0));
      onProgress?.((i + 1) / frames);
    }
    await encoder.flush();
    if (failure) throw failure;
    muxer.finalize();
    return new Blob([muxer.target.buffer], { type: "video/mp4" });
  } finally {
    if (encoder.state !== "closed") encoder.close();
    loop.destroy();
  }
}
