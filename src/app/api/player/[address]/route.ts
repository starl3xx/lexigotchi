import { NextResponse } from "next/server";
import { loadPlayerCollector } from "@/lib/wordmarksServer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const ETH_ADDR_RE = /^0x[0-9a-f]{40}$/i;

/**
 * GET /api/player/[address] — public Collector Card payload (stats, Top 2 words, Wordmarks,
 * pinned Wordmark, and opt-in public social links). Reused by both Profile (`Collector` tab)
 * and the clickable Leaderboard Player Peek.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ address: string }> },
) {
  const { address } = await context.params;
  if (!address || !ETH_ADDR_RE.test(address)) {
    return NextResponse.json({ ok: false, error: "invalid_address" }, { status: 400 });
  }
  const hasBust = new URL(req.url).searchParams.has("t");
  try {
    const data = await loadPlayerCollector(address, { bypassCoalescing: hasBust });
    return NextResponse.json(data, {
      headers: {
        // Never serve stale edge-cached copies so social link opt-outs and fresh pins take effect immediately.
        "cache-control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "collector_unavailable" }, { status: 503 });
  }
}
