import { NextResponse } from "next/server";
import { clientIp } from "@/lib/auth/clientIp";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { listVisiblePolls, resolvePollViewerAccount } from "@/lib/db/polls";
import { NETWORK } from "@/lib/onchain/network";
import { sessionAddress } from "@/lib/profile/session";
import { allow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * GET /api/polls
 * Returns currently open polls plus recently closed polls (< 48h) for the active network, along
 * with the viewer's own `myVote` when authenticated via profile session or Farcaster Quick Auth.
 */
export async function GET(req: Request) {
  if (!(await allow("polls-read", clientIp(req)))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429, headers: NO_STORE });
  }
  const sessionWallet = sessionAddress(req);
  const authedFid = await getAuthedFid(req).catch(() => null);
  const viewerAccount = await resolvePollViewerAccount({ sessionWallet, authedFid });

  try {
    const { tableReady, polls } = await listVisiblePolls(NETWORK.id, viewerAccount);
    return NextResponse.json({ ok: true, tableReady, polls }, { headers: NO_STORE });
  } catch (err) {
    console.error("[polls] read failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return NextResponse.json({ ok: true, tableReady: false, polls: [] }, { headers: NO_STORE });
  }
}
