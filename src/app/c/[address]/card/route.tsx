import { readFileSync } from "fs";
import { join } from "path";
import { ImageResponse } from "next/og";
import { CARD_SERIF_FILE, wordCard } from "../../../_og/wordCard";
import { SOEHNE_BOOK_FILE } from "../../../_og/caseCard";
import {
  ratioDimensions,
  renderCollectorCardElement,
  SERIF_BOLD,
  SOEHNE_BOLD,
  SOEHNE_BOOK_NAME,
} from "../../../_og/collectorCard";
import { lockupDoc } from "@/lib/cardArt/logo";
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
  const canonical = await resolveCollectorSlug(rawSlug);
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

  // Pre-load collab set stamps for whichever cards are rendered
  const showcaseCards = data.hasCustomShowcase
    ? data.showcaseSlots.filter((c): c is TopWordCard => c !== null)
    : data.topWords;
  const stamps = new Map<string, string | null>();
  await Promise.all(
    showcaseCards.map(async (c) => {
      const upper = c.word.toUpperCase();
      const look = collab.get(upper);
      if (look) {
        stamps.set(upper, await stampDataOf(look.setId).catch(() => null));
      }
    }),
  );

  const lockupTone = config.finish === "night" ? "dark" : "paper";
  const lockupH = Math.round(34 * scale);
  const lockupW = Math.round(lockupH * lockupSvgs[lockupTone].aspect);

  const hasCustomParams =
    layoutParam !== null ||
    finishParam !== null ||
    ratioParam !== null ||
    wmParam !== null ||
    isDownload;

  const img = new ImageResponse(
    renderCollectorCardElement({
      data,
      config,
      footerUrl,
      scale,
      brandLockup: (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={lockupSvgs[lockupTone].src} alt="" width={lockupW} height={lockupH} />
      ),
      renderWordCard: (card, slotW, _slotH, { ground }) => {
        // Account for wordCard's outer border `bw = Math.round(4 * cardW / 1200)` so the rendered
        // framed card fits cleanly inside `slotW` without clipping or overflow.
        const estBw = Math.round((4 * slotW) / 1200);
        const innerCardW = Math.max(120, slotW - 2 * estBw);
        return wordCard({
          tiles: toShowcaseTiles(card),
          scene: card.scene,
          cardW: innerCardW,
          collab,
          stamp: stamps.get(card.word.toUpperCase()) ?? null,
          no: cardNo(card.number),
          gild: card.prestigeLevel,
          ground,
          tierOverride: card.tier,
        });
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
