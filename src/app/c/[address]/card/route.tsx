import { readFileSync } from "fs";
import { join } from "path";
import { ImageResponse } from "next/og";
import { CARD_EDGE, CARD_SERIF_FILE, CARD_SHADOW, wordCard } from "../../../_og/wordCard";
import { CARD_CORNER } from "@/lib/cardArt/looks";
import { SOEHNE_BOOK_FILE } from "../../../_og/caseCard";
import {
  collectorTableInk,
  ratioDimensions,
  renderCollectorCardElement,
  SERIF_BOLD,
  SOEHNE_BOLD,
  SOEHNE_BOOK_NAME,
} from "../../../_og/collectorCard";
import { lockupDoc } from "@/lib/cardArt/logo";
import { tableImage } from "@/lib/cardArt/table";
import { cardNo } from "@/lib/cardFacts";
import { collabSoon } from "@/lib/raritySoon";
import { stampDataOf } from "@/lib/sets/stampData";
import type { ShowcaseTile } from "@/lib/showcase";
import { loadPlayerCollector, resolveCollectorSlug } from "@/lib/wordmarksServer";
import {
  DEFAULT_SHARE_CARD_CONFIG,
  isShareCardFinish,
  isShareCardLayout,
  isWordmarkId,
  MAX_FEATURED_WORDMARKS,
  type ShareCardConfig,
  type ShareCardRatio,
  type TopWordCard,
  type WordmarkId,
} from "@/lib/wordmarks";

export const runtime = "nodejs";
export const maxDuration = 60;

const soehneBold = readFileSync(join(process.cwd(), "public/fonts/soehne-fett.ttf"));
const soehneBook = readFileSync(join(process.cwd(), SOEHNE_BOOK_FILE));
const serifBold = readFileSync(join(process.cwd(), CARD_SERIF_FILE));

const lockupSvgs = {
  dark: (() => {
    const doc = lockupDoc({ tone: "dark" });
    return {
      src: `data:image/svg+xml;base64,${Buffer.from(doc.svg).toString("base64")}`,
      aspect: doc.width / doc.height,
    };
  })(),
  paper: (() => {
    const doc = lockupDoc({ tone: "paper" });
    return {
      src: `data:image/svg+xml;base64,${Buffer.from(doc.svg).toString("base64")}`,
      aspect: doc.width / doc.height,
    };
  })(),
};

function parseQueryRatio(raw: string | null): ShareCardRatio | null {
  if (!raw) return null;
  if (raw === "3x2" || raw === "3:2") return "3:2";
  if (raw === "1x1" || raw === "1:1" || raw === "square") return "1:1";
  if (raw === "1.91x1" || raw === "1.91:1" || raw === "x") return "1.91:1";
  return null;
}

function parseBoolParam(raw: string | null, fallback: boolean): boolean {
  if (raw === "1" || raw === "true") return true;
  if (raw === "0" || raw === "false") return false;
  return fallback;
}

const PFP_CACHE_TTL_MS = 10 * 60 * 1000;
const PFP_MAX_BYTES = 1_500_000;
const PFP_MAX_REDIRECTS = 2;
const pfpDataUriCache = new Map<string, { at: number; uri: string | null }>();

function isSafeHttpsAvatarUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  const host = u.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    host.startsWith("[") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
  ) {
    return false;
  }
  return true;
}

async function readBoundedBytes(res: Response, maxBytes: number): Promise<Uint8Array | null> {
  const body = res.body;
  if (!body) return null;
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch {
    await reader.cancel().catch(() => {});
    return null;
  }
  if (total === 0) return null;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

/**
 * Pre-fetch and cache the collector's avatar as a base64 data URI with a short timeout, manual
 * HTTPS redirect validation, and a streaming byte cap so slow, oversized, or redirected remote
 * avatars can never stall Satori or exhaust memory.
 */
async function loadPfpDataUri(url: string | null | undefined): Promise<string | null> {
  if (!url || !isSafeHttpsAvatarUrl(url)) return null;
  const hit = pfpDataUriCache.get(url);
  if (hit && Date.now() - hit.at < PFP_CACHE_TTL_MS) return hit.uri;
  try {
    let current = url;
    let res: Response | null = null;
    for (let hop = 0; hop <= PFP_MAX_REDIRECTS; hop++) {
      res = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(1_500),
        headers: { accept: "image/png,image/jpeg,image/gif;q=0.9,*/*;q=0.1" },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        await res.body?.cancel().catch(() => {});
        if (!loc || hop === PFP_MAX_REDIRECTS) {
          res = null;
          break;
        }
        const nextUrl = new URL(loc, current).toString();
        if (!isSafeHttpsAvatarUrl(nextUrl)) {
          res = null;
          break;
        }
        current = nextUrl;
        continue;
      }
      break;
    }
    if (!res || !res.ok) {
      if (res && res.status >= 400 && res.status < 500) {
        if (pfpDataUriCache.size > 200) pfpDataUriCache.clear();
        pfpDataUriCache.set(url, { at: Date.now(), uri: null });
      }
      return null;
    }
    const contentLen = Number(res.headers.get("content-length") ?? "0");
    if (contentLen > PFP_MAX_BYTES) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    const ct = (res.headers.get("content-type") ?? "image/png").split(";")[0]!.trim().toLowerCase();
    // Satori decodes PNG/JPEG/GIF/SVG reliably; fall back cleanly to initials on WebP/AVIF.
    if (!/^image\/(png|jpeg|jpg|gif|svg\+xml)$/.test(ct)) {
      await res.body?.cancel().catch(() => {});
      if (pfpDataUriCache.size > 200) pfpDataUriCache.clear();
      pfpDataUriCache.set(url, { at: Date.now(), uri: null });
      return null;
    }
    const bytes = await readBoundedBytes(res, PFP_MAX_BYTES);
    if (!bytes) return null;
    const uri = `data:${ct};base64,${Buffer.from(bytes).toString("base64")}`;
    if (pfpDataUriCache.size > 200) pfpDataUriCache.clear();
    pfpDataUriCache.set(url, { at: Date.now(), uri });
    return uri;
  } catch {
    return null;
  }
}

function toShowcaseTiles(card: TopWordCard): ShowcaseTile[] {
  return card.word.split("").map((ch, i) => ({
    char: ch.toUpperCase(),
    upper: Boolean(card.upper[i]),
  }));
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ address: string }> },
) {
  const rawSlug = (await params).address;
  let canonical: string | null;
  try {
    canonical = await resolveCollectorSlug(rawSlug);
  } catch {
    return new Response("Collector temporarily unavailable", { status: 503 });
  }
  if (!canonical) {
    return new Response("Collector not found", { status: 404 });
  }

  let data;
  let collab;
  try {
    [data, collab] = await Promise.all([
      loadPlayerCollector(canonical),
      collabSoon().catch(() => new Map()),
    ]);
  } catch {
    return new Response("Collector temporarily unavailable", { status: 503 });
  }

  const url = new URL(req.url);
  const sp = url.searchParams;
  const saved = data.shareCard ?? DEFAULT_SHARE_CARD_CONFIG;

  const layoutParam = sp.get("layout");
  const finishParam = sp.get("finish");
  const ratioParam = parseQueryRatio(sp.get("ratio"));
  const wmParam = sp.get("wm");
  const isDownload = sp.get("download") === "1";

  // Query params may only select Wordmarks this collector actually unlocked (no spoofing).
  const unlockedIds = new Set(
    data.wordmarks.filter((w) => w.unlocked && w.tier > 0).map((w) => w.id),
  );
  let featuredWordmarks: WordmarkId[] = saved.featuredWordmarks.filter((id) => unlockedIds.has(id));
  if (wmParam !== null) {
    featuredWordmarks = wmParam
      .split(",")
      .map((s) => s.trim())
      .filter((s): s is WordmarkId => isWordmarkId(s) && unlockedIds.has(s))
      .slice(0, MAX_FEATURED_WORDMARKS);
  }

  const config: ShareCardConfig = {
    layout: isShareCardLayout(layoutParam) ? layoutParam : saved.layout,
    finish: isShareCardFinish(finishParam) ? finishParam : saved.finish,
    ratio: ratioParam ?? saved.ratio,
    featuredWordmarks,
    showLedger: parseBoolParam(sp.get("ledger"), saved.showLedger),
    showRarity: parseBoolParam(sp.get("rarity"), saved.showRarity),
    showAz: parseBoolParam(sp.get("az"), saved.showAz),
    showPin: parseBoolParam(sp.get("pin"), saved.showPin),
    showWm: parseBoolParam(sp.get("wms"), saved.showWm),
    showUrl: parseBoolParam(sp.get("url"), saved.showUrl),
  };

  // Export saved images at 1.6× Retina resolution (1920px wide for 1.91:1 & 3:2, 1728px for 1:1)
  // while keeping OG crawler images at standard 1× (1200×630 / 1200×800 / 1080×1080).
  const scale = isDownload ? 1.6 : 1;
  const { width, height } = ratioDimensions(config.ratio, scale);
  const publicHandle = data.socials.x ?? data.socials.farcaster ?? null;
  const footerUrl = publicHandle ? `lexigotchi.fun/c/${publicHandle}` : "lexigotchi.fun";

  // Pre-load collab set stamps and avatar in parallel with bounded timeouts
  const showcaseCards = data.hasCustomShowcase
    ? data.showcaseSlots.filter((c): c is TopWordCard => c !== null)
    : data.topWords;
  const stamps = new Map<string, string | null>();
  const [resolvedPfp] = await Promise.all([
    loadPfpDataUri(data.face?.pfpUrl),
    ...showcaseCards.map(async (c) => {
      const upper = c.word.toUpperCase();
      const look = collab.get(upper);
      if (look) {
        stamps.set(upper, await stampDataOf(look).catch(() => null));
      }
    }),
  ]);
  const renderData = data.face
    ? { ...data, face: { ...data.face, pfpUrl: resolvedPfp } }
    : data;

  const lockupTone = config.finish === "night" ? "dark" : "paper";
  const lockupH = Math.round(34 * scale);
  const lockupW = Math.round(lockupH * lockupSvgs[lockupTone].aspect);

  const hasCustomParams =
    layoutParam !== null ||
    finishParam !== null ||
    ratioParam !== null ||
    wmParam !== null ||
    isDownload;
  const hasVersionParam = Boolean(sp.get("v"));

  const leadTier = showcaseCards[0]?.tier ?? data.topWords[0]?.tier;
  const tableSrc = tableImage(width, height, collectorTableInk(config.finish, leadTier));

  const img = new ImageResponse(
    renderCollectorCardElement({
      data: renderData,
      config,
      footerUrl,
      scale,
      tableBackground: (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={tableSrc} alt="" width={width} height={height} style={{ position: "absolute", top: 0, left: 0 }} />
      ),
      brandLockup: (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={lockupSvgs[lockupTone].src} alt="" width={lockupW} height={lockupH} />
      ),
      renderWordCard: (card, slotW, _slotH, { ground }) => {
        // Render `wordCard` with `bare: true, clipCorners: true` inside a solid-offset backdrop
        // wrapper instead of CSS `boxShadow` so Satori/resvg skips slow feDropShadow filter passes
        // while matching `wordCard.tsx`'s exact proportional border (`4*k`) and shadow (`7*k`, `9*k`).
        const estBw = Math.round((4 * slotW) / 1200);
        const innerCardW = Math.max(120, slotW - 2 * estBw);
        const innerCardH = Math.round((innerCardW * 9) / 16);
        const k = innerCardW / 1200;
        const bw = Math.round(4 * k);
        const outerW = innerCardW + 2 * bw;
        const outerH = innerCardH + 2 * bw;
        const outerR = Math.round(CARD_CORNER * innerCardW) + bw;
        const shX = Math.round(7 * k);
        const shY = Math.round(9 * k);
        return (
          <div style={{ display: "flex", position: "relative", width: outerW, height: outerH }}>
            {(shX > 0 || shY > 0) && (
              <div
                style={{
                  display: "flex",
                  position: "absolute",
                  top: shY,
                  left: shX,
                  width: outerW,
                  height: outerH,
                  borderRadius: outerR,
                  background: CARD_SHADOW[ground],
                }}
              />
            )}
            <div
              style={{
                display: "flex",
                position: "relative",
                width: outerW,
                height: outerH,
                borderRadius: outerR,
                ...(bw > 0 ? { border: `${bw}px solid ${CARD_EDGE[ground]}` } : {}),
                overflow: "hidden",
              }}
            >
              {wordCard({
                tiles: toShowcaseTiles(card),
                scene: card.scene,
                cardW: innerCardW,
                collab,
                stamp: stamps.get(card.word.toUpperCase()) ?? null,
                no: cardNo(card.number),
                gild: card.prestigeLevel,
                ground,
                tierOverride: card.tier,
                bare: true,
                clipCorners: true,
              })}
            </div>
          </div>
        );
      },
    }),
    {
      width,
      height,
      fonts: [
        { name: SOEHNE_BOLD, data: soehneBold, weight: 800, style: "normal" },
        { name: SOEHNE_BOOK_NAME, data: soehneBook, weight: 400, style: "normal" },
        { name: SERIF_BOLD, data: serifBold, weight: 700, style: "normal" },
      ],
      headers: {
        "Cache-Control": hasCustomParams
          ? "public, max-age=30, s-maxage=60"
          : hasVersionParam
            ? "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
            : "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
        ...(isDownload
          ? {
              "Content-Disposition": `attachment; filename="lexigotchi-${(data.face?.username ?? canonical.slice(0, 8)).replace(/[^a-zA-Z0-9_-]/g, "")}.png"`,
            }
          : {}),
      },
    },
  );

  return img;
}
