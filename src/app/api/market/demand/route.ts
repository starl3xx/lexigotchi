import { NextResponse } from "next/server";
import { clientIp } from "@/lib/auth/clientIp";
import { getDb, isCampaignConfigured } from "@/lib/db/client";
import { swapOrders } from "@/lib/db/schema";
import { loadLinkMap } from "@/lib/db/walletLinks";
import { allWishRows } from "@/lib/db/wordWishes";
import { aggregateLetterDemand, type SwapWantRow } from "@/lib/market/demand";
import { addressOf, isSuiteDeployed } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import type { SeaportOrder } from "@/lib/onchain/seaport";
import { allow } from "@/lib/ratelimit";
import { worldSoon } from "@/lib/worldSnapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CACHE_TTL_MS = 5 * 60_000;
const HEADERS = { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" };
const ZEROS = Array.from({ length: 26 }, () => 0);

interface CachedDemand {
  chainId: number;
  counts: number[];
  at: number;
}
let cached: CachedDemand | null = null;

/**
 * GET /api/market/demand
 * Returns anonymous per-letter demand counts (length 26, a..z) combining live `swap_orders` wants
 * and anonymous letter-only counts from unclaimed words in `word_wishes`.
 * Letters wanted by fewer than 2 distinct canonical profiles are always returned as `0`.
 */
export async function GET(req: Request) {
  if (!(await allow("market-demand", clientIp(req)))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }
  if (!isSuiteDeployed() || !isCampaignConfigured()) {
    return NextResponse.json({ ok: true, counts: ZEROS, at: Date.now() }, { headers: HEADERS });
  }

  const nowMs = Date.now();
  if (cached && cached.chainId === NETWORK.id && nowMs - cached.at < CACHE_TTL_MS) {
    return NextResponse.json({ ok: true, counts: cached.counts, at: cached.at }, { headers: HEADERS });
  }

  try {
    const lettersContract = addressOf("letters").toLowerCase();
    const [rawSwaps, wishRows, linkMap, world] = await Promise.all([
      getDb()
        .select({ maker: swapOrders.maker, wantId: swapOrders.wantId, orderJson: swapOrders.orderJson })
        .from(swapOrders)
        .limit(500)
        .catch(() => []),
      allWishRows().catch(() => []),
      loadLinkMap(),
      worldSoon(2_000).catch(() => null),
    ]);

    const nowSec = Math.floor(nowMs / 1000);
    const liveSwaps: SwapWantRow[] = [];
    for (const row of rawSwaps) {
      try {
        const order = JSON.parse(row.orderJson) as SeaportOrder;
        if (Number(order.endTime) <= nowSec) continue;
        const targetToken = order.consideration?.[0]?.token?.toLowerCase();
        if (targetToken && targetToken !== lettersContract) continue;
        liveSwaps.push({ maker: row.maker, wantId: row.wantId });
      } catch {
        /* ignore malformed rows */
      }
    }

    const takenWords = new Set<string>(Object.keys(world?.body.owners ?? {}).map((w) => w.toUpperCase()));
    const counts = aggregateLetterDemand({
      swapRows: liveSwaps,
      wishRows,
      takenWords,
      accountOf: linkMap.accountOf,
    });

    cached = { chainId: NETWORK.id, counts, at: nowMs };
    return NextResponse.json({ ok: true, counts, at: nowMs }, { headers: HEADERS });
  } catch (err) {
    console.error("[market/demand] failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return NextResponse.json({ ok: true, counts: cached?.counts ?? ZEROS, at: cached?.at ?? nowMs }, { headers: HEADERS });
  }
}
