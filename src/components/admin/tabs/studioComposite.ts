"use client";
/**
 * Client-side helpers for /admin Card Studio:
 * - Resizes uploaded stamp / avatar files into compact, valid PNG/SVG data URLs (<= 512 px).
 * - Composites a PNG when the operator chooses a non-idle mood (`peckish` / `hungry`) or raised
 *   arms (`armsUp`), combining the server-rendered empty stage with the real client `TileCharacter`
 *   rig (`makeLiveFront`) onto the chosen table ground (`light`, `dark`, `navy`, or bare `front`).
 */
import type { CardStudioFormat, CardStudioGround, CardStudioMood } from "@/lib/admin/cardStudio";
import { caseCardFace, caseFit, caseGlossDoc, caseVideoGeometry } from "@/lib/cardArt/caseArt";
import { CARD_H, CARD_W, svgDataUri } from "@/lib/cardArt/engrave";
import { CARD_CORNER } from "@/lib/cardArt/looks";
import { lockupDoc } from "@/lib/cardArt/logo";
import { LINK_PICTURE, NAVY_TABLE, TABLE_MIDDLE, tableArt } from "@/lib/cardArt/table";
import { GROUND_INK, videoGroundDoc } from "@/lib/cardArt/videoGround";
import type { TileTier } from "@/lib/rarityFinish";
import type { SceneId } from "@/lib/scenes";

const CARD_EDGE = { light: "#1b1714", dark: "#3d5669" } as const;
const CARD_SHADOW = { light: "rgba(0, 0, 0, 0.42)", dark: "#091016" } as const;

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Convert an uploaded image file into a clean data URL suitable for collab seals and holder stamps.
 * Raster images larger than 512px are downscaled cleanly via canvas so they always fit within the
 * API payload limit.
 */
export async function readStampUpload(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) {
    throw new Error("Please upload a PNG, JPEG, WebP, or SVG image.");
  }
  if (file.type === "image/svg+xml") {
    if (file.size > 400_000) throw new Error("SVG must be under 400 KB.");
    return readAsDataUrl(file);
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url);
    const maxSide = 512;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function tableSvg(ground: CardStudioGround, w: number, h: number, cardW: number): string {
  if (ground === "light" || ground === "dark") {
    return videoGroundDoc(ground, w, h, cardW);
  }
  const k = cardW / LINK_PICTURE.card;
  const linkCardH = (LINK_PICTURE.card * CARD_H) / CARD_W;
  const above = (LINK_PICTURE.h / 2 - LINK_PICTURE.h * TABLE_MIDDLE) / linkCardH;
  const cardH = (cardW * CARD_H) / CARD_W;
  return tableArt(
    w,
    h,
    {
      cx: Math.round(w / 2),
      cy: Math.round(h / 2 - above * cardH),
      size: LINK_PICTURE.w * k,
      r0: Math.round(120 * k),
      reach: Math.hypot(w, h),
      near: Math.round(Math.hypot(LINK_PICTURE.w, LINK_PICTURE.h) * 0.46 * k),
    },
    NAVY_TABLE,
  );
}

/**
 * Render a front PNG client-side using the exact `makeLiveFront` character rig over the server's
 * letter-free `stage` PNG. Used when `mood !== "idle"` or `armsUp` is enabled so Sleepy, Asleep,
 * and Curtain Call poses download faithfully in every aspect ratio.
 */
export async function composeCustomMoodPng({
  stageBlob,
  word,
  upper,
  tier,
  gild,
  scene,
  mood,
  armsUp,
  cased = false,
  format,
  ground,
  watermark,
}: {
  stageBlob: Blob;
  word: string;
  upper: readonly boolean[];
  tier?: TileTier;
  gild: number;
  scene: SceneId;
  mood: CardStudioMood;
  armsUp: boolean;
  cased?: boolean;
  format: Exclude<CardStudioFormat, "back" | "stage">;
  ground: CardStudioGround;
  watermark: boolean;
}): Promise<Blob> {
  const stageUrl = URL.createObjectURL(stageBlob);
  try {
    const [stageImg, fontRes, { makeLiveFront }] = await Promise.all([
      loadImg(stageUrl),
      fetch("/fonts/soehne-fett.woff2"),
      import("@/components/cards/loop/liveFront"),
    ]);
    if (!fontRes.ok) throw new Error("Could not load tile font");
    const fontDataUrl = await readAsDataUrl(await fontRes.blob());
    const videoCase = cased ? caseVideoGeometry() : null;
    const isCasedStage = Boolean(videoCase && stageImg.naturalWidth === videoCase.w && stageImg.naturalHeight === videoCase.h);
    const live = await makeLiveFront({
      word,
      upper,
      tier,
      gild,
      scene,
      state: mood,
      armsUp,
      stage: stageImg,
      fontDataUrl,
      slab: isCasedStage && videoCase ? { w: videoCase.w, h: videoCase.h, face: caseCardFace(videoCase) } : undefined,
    });
    live.draw(0);

    if (isCasedStage && videoCase) {
      try {
        const glossImg = await loadImg(svgDataUri(caseGlossDoc(videoCase)));
        live.canvas.getContext("2d")?.drawImage(glossImg, 0, 0, videoCase.w, videoCase.h);
      } catch {
        // skip gloss if SVG fails to load
      }
    }

    if (format === "front") {
      let exportCanvas: HTMLCanvasElement = live.canvas;
      if (!isCasedStage) {
        // Match server `"Bare front"` exports: clip to Lexigotchi's exact concentric card corner
        // (`CARD_CORNER = 26/1200`) with transparent outer corners so downloaded fronts never paste square.
        const rounded = document.createElement("canvas");
        rounded.width = live.canvas.width;
        rounded.height = live.canvas.height;
        const rctx = rounded.getContext("2d");
        if (rctx) {
          const r = Math.round(CARD_CORNER * rounded.width);
          roundedRectPath(rctx, 0, 0, rounded.width, rounded.height, r);
          rctx.clip();
          rctx.drawImage(live.canvas, 0, 0);
          exportCanvas = rounded;
        }
      }
      return await new Promise<Blob>((resolve, reject) => {
        exportCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode PNG"))), "image/png");
      });
    }

    const square = format === "square";
    const tall = format === "farcaster";
    const W = square ? 2048 : 1920;
    const H = square ? 2048 : tall ? 1280 : 1080;
    const caseScale = W / CARD_W;
    // Square 2048² keeps its existing watermark size; 1920-wide 16:9/3:2 formats scale by 1920/1200.
    const markScale = square ? 1 : W / CARD_W;
    const cardW = square ? Math.round(2048 * 0.88) : tall ? 1728 : 1536;
    const cardH = Math.round((cardW * CARD_H) / CARD_W);
    const k = cardW / CARD_W;
    const bw = Math.round(4 * k);
    const radius = Math.round(CARD_CORNER * cardW);
    const edgeGround = ground === "light" ? "light" : "dark";
    const bgHex = ground === "navy" ? NAVY_TABLE.ground : GROUND_INK[edgeGround].ground;

    const markDoc = lockupDoc({ tone: edgeGround === "light" ? "paper" : "dark" });
    const mh = Math.round((tall || square ? 40 : 36) * markScale);
    const mw = Math.round((mh * markDoc.width) / markDoc.height);
    const mr = Math.round((tall || square ? 30 : 24) * markScale);
    const mb = Math.round((tall || square ? 12 : 5) * markScale);

    // Compute uniform slab placement upfront so the engraved table aligns with the cased card
    // and the stage texture is never stretched non-uniformly across differing slab aspect ratios.
    let slabDraw: { x: number; y: number; w: number; h: number; r: number; sx: number; sy: number; cardW: number } | null = null;
    if (isCasedStage && videoCase) {
      const avoid = watermark ? { x: W - mr - mw, y: H - mb - mh, w: mw, h: mh } : null;
      const fit = caseFit(W, H, avoid, caseScale);
      const s = Math.min(fit.g.w / videoCase.w, fit.g.h / videoCase.h);
      const w = Math.round(videoCase.w * s);
      const h = Math.round(videoCase.h * s);
      slabDraw = {
        x: Math.round((W - w) / 2),
        y: Math.round((H - h) / 2),
        w,
        h,
        r: Math.round(videoCase.r * s),
        sx: Math.round(videoCase.shadow.x * s),
        sy: Math.round(videoCase.shadow.y * s),
        cardW: Math.round(videoCase.card.w * s),
      };
    }

    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const ctx = out.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, W, H);

    try {
      const tblImg = await loadImg(svgDataUri(tableSvg(ground, W, H, slabDraw ? slabDraw.cardW : cardW)));
      ctx.drawImage(tblImg, 0, 0, W, H);
    } catch {
      // flat ground fallback already painted
    }

    if (slabDraw) {
      ctx.save();
      roundedRectPath(ctx, slabDraw.x + slabDraw.sx, slabDraw.y + slabDraw.sy, slabDraw.w, slabDraw.h, slabDraw.r);
      ctx.fillStyle = CARD_SHADOW[edgeGround];
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundedRectPath(ctx, slabDraw.x, slabDraw.y, slabDraw.w, slabDraw.h, slabDraw.r);
      ctx.clip();
      ctx.drawImage(live.canvas, slabDraw.x, slabDraw.y, slabDraw.w, slabDraw.h);
      ctx.restore();
    } else {
      const outerW = cardW + 2 * bw;
      const outerH = cardH + 2 * bw;
      const x = Math.round((W - outerW) / 2);
      const y = Math.round((H - outerH) / 2);
      const sx = Math.round(7 * k);
      const sy = Math.round(9 * k);

      // Block shadow
      ctx.save();
      roundedRectPath(ctx, x + sx, y + sy, outerW, outerH, radius + bw);
      ctx.fillStyle = CARD_SHADOW[edgeGround];
      ctx.fill();
      ctx.restore();

      // Outer border
      ctx.save();
      roundedRectPath(ctx, x, y, outerW, outerH, radius + bw);
      ctx.fillStyle = CARD_EDGE[edgeGround];
      ctx.fill();
      ctx.restore();

      // Inner clipped card face
      ctx.save();
      roundedRectPath(ctx, x + bw, y + bw, cardW, cardH, radius);
      ctx.clip();
      ctx.drawImage(live.canvas, x + bw, y + bw, cardW, cardH);
      ctx.restore();
    }

    // Optional corner watermark
    if (watermark) {
      try {
        const markImg = await loadImg(svgDataUri(markDoc.svg));
        ctx.save();
        ctx.globalAlpha = 0.94;
        ctx.drawImage(markImg, W - mr - mw, H - mb - mh, mw, mh);
        ctx.restore();
      } catch {
        // skip mark on svg load error
      }
    }

    return await new Promise<Blob>((resolve, reject) => {
      out.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode PNG"))), "image/png");
    });
  } finally {
    URL.revokeObjectURL(stageUrl);
  }
}
