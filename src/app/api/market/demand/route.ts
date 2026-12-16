import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { clientIp } from "@/lib/auth/clientIp";
import { getDb, isCampaignConfigured } from "@/lib/db/client";
import { isMissingTable } from "@/lib/db/profiles";
import { swapOrders } from "@/lib/db/schema";
import { linkMapFrom, loadLinkMapStrict } from "@/lib/db/walletLinks";
import { allWishRows } from "@/lib/db/wordWishes";
import { aggregateLetterDemand, type SwapWantRow } from "@/lib/market/demand";
import { addressOf, isSuiteDeployed } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { getPublicClient } from "@/lib/onchain/reads";
import { SEAPORT, seaportAbi, type SeaportOrder } from "@/lib/onchain/seaport";
import { allow } from "@/lib/ratelimit";
import { worldSoon } from "@/lib/worldSnapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CACHE_TTL_MS = 5 * 60_000;
const PUBLIC_HEADERS = { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" };
const NO_STORE = { "Cache-Control": "no-store" };
const ZEROS = Array.from({ length: 26 }, () => 0);

interface CachedDemand {
  chainId: number;
  counts: number[];
  at: number;
}
let cached: CachedDemand | null = null;

/**
 * Filter `swap_orders` rows down to genuinely fillable orders on the active `Letters` contract:
 * unexpired, targeting `lettersContract`, and still uncancelled/unfilled on Seaport.
 * Throws if the onchain Seaport status check fails so spent orders are never miscounted.
 */
async function readLiveSwapWants(lettersContract: string, nowSec: number): Promise<SwapWantRow[]> {
  const rows = await getDb()
    .select({
      maker: swapOrders.maker,
      wantId: swapOrders.wantId,
      orderHash: swapOrders.orderHash,
      orderJson: swapOrders.orderJson,
    })
    .from(swapOrders)
    .orderBy(desc(swapOrders.createdAt))
    .catch((err) => {
      if (isMissingTable(err)) return [];
      throw err;
    });

  const candidates: { maker: string; wantId: number; orderHash: `0x${string}`; order: SeaportOrder }[] = [];
  for (const row of rows) {
    try {
      const order = JSON.parse(row.orderJson) as SeaportOrder;
      if (Number(order.endTime) <= nowSec) continue;
      const targetToken = order.consideration?.[0]?.token?.toLowerCase();
      if (targetToken !== lettersContract) continue;
      candidates.push({
        maker: row.maker.toLowerCase(),
        wantId: row.wantId,
        orderHash: row.orderHash as `0x${string}`,
        order,
      });
    } catch {
      /* skip malformed rows */
    }
  }

  if (candidates.length === 0) return [];

  const uniqueMakers = [...new Set(candidates.map((c) => c.maker))];
  const client = getPublicClient();
  const [statuses, counters] = await Promise.all([
    client.multicall({
      allowFailure: true,
      contracts: candidates.map((c) => ({
        address: SEAPORT,
        abi: seaportAbi,
        functionName: "getOrderStatus" as const,
        args: [c.orderHash] as const,
      })),
    }),
    client.multicall({
      allowFailure: true,
      contracts: uniqueMakers.map((m) => ({
        address: SEAPORT,
        abi: seaportAbi,
        functionName: "getCounter" as const,
        args: [m as `0x${string}`] as const,
      })),
    }),
  ]);

  const counterOf = new Map<string, bigint>();
  uniqueMakers.forEach((m, i) => {
    if (counters[i]?.status === "success") {
      counterOf.set(m, counters[i].result as bigint);
    }
  });

  const live: SwapWantRow[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const st = statuses[i];
    const counter = counterOf.get(c.maker);
    // Require confirmed onchain status + maker counter so spent orders never count as demand.
    if (st?.status !== "success" || counter === undefined) continue;
    const [, isCancelled, totalFilled] = st.result as unknown as readonly [boolean, boolean, bigint, bigint];
    if (isCancelled || totalFilled > 0n || counter !== BigInt(c.order.counter)) continue;
    live.push({ maker: c.maker, wantId: c.wantId });
  }
  return live;
}

/**
 * GET /api/market/demand
 * Returns anonymous per-letter demand counts (length 26, a..z) combining live onchain-verified
 * `swap_orders` wants and anonymous letter-only counts from unclaimed words in `word_wishes`.
 *
 * Privacy & integrity guarantees:
 * - Letters wanted by fewer than 2 distinct canonical profiles are always returned as `0`.
 * - Requires strict `wallet_links` resolution so a DB error never splits one profile across two
 *   wallets and breaches the `>= 2` privacy floor.
 * - Requires a live world snapshot so wishes for already-claimed words are never counted.
 * - Transient failures return `503` with `Cache-Control: no-store` so empty counts are never cached.
 */
export async function GET(req: Request) {
  if (!(await allow("market-demand", clientIp(req)))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429, headers: NO_STORE });
  }
  if (!isSuiteDeployed() || !isCampaignConfigured()) {
    return NextResponse.json({ ok: true, counts: ZEROS, at: Date.now() }, { headers: PUBLIC_HEADERS });
  }

  const nowMs = Date.now();
  if (cached && cached.chainId === NETWORK.id && nowMs - cached.at < CACHE_TTL_MS) {
    return NextResponse.json({ ok: true, counts: cached.counts, at: cached.at }, { headers: PUBLIC_HEADERS });
  }

  try {
    const lettersContract = addressOf("letters").toLowerCase();
    const nowSec = Math.floor(nowMs / 1000);

    const [liveSwaps, wishRows, linkMap, world] = await Promise.all([
      readLiveSwapWants(lettersContract, nowSec),
      allWishRows().catch((err) => {
        if (isMissingTable(err)) return [];
        throw err;
      }),
      loadLinkMapStrict().catch((err) => {
        if (isMissingTable(err)) return linkMapFrom([]);
        throw err;
      }),
      worldSoon(2_500),
    ]);

    if (!world?.body.live || !world.body.owners) {
      return NextResponse.json({ ok: false, error: "world_unavailable" }, { status: 503, headers: NO_STORE });
    }

    const takenWords = new Set<string>(Object.keys(world.body.owners).map((w) => w.toUpperCase()));
    const counts = aggregateLetterDemand({
      swapRows: liveSwaps,
      wishRows,
      takenWords,
      accountOf: linkMap.accountOf,
    });

    cached = { chainId: NETWORK.id, counts, at: nowMs };
    return NextResponse.json({ ok: true, counts, at: nowMs }, { headers: PUBLIC_HEADERS });
  } catch (err) {
    console.error("[market/demand] failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return NextResponse.json({ ok: false, error: "demand_unavailable" }, { status: 503, headers: NO_STORE });
  }
}
