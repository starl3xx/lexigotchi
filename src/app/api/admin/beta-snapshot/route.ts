import { NextResponse } from "next/server";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { loadPlayers, operatorWallets } from "@/lib/admin/playersData";
import { isBetaCampaignOpen } from "@/lib/betaCampaign";
import { evaluateBetaProfile, loadBetaSnapshot } from "@/lib/db/betaCampaign";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const NO_STORE = { "cache-control": "no-store" };

/**
 * Admin endpoint for the Road to Opening Night (Dec 22) Holidays 2026 campaign snapshot.
 * - GET: reads `beta_campaign_progress`, deduplicates by canonical profile (team excluded), and
 *   returns funnel counts + ready-to-run `Cosmetics.mintGift(address[], 1001)` batches.
 * - POST: backfills `beta_campaign_progress` across all active testnet profiles from `loadPlayers()`
 *   so testers who played before the checklist shipped receive automatic retroactive credit.
 */
export async function GET(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  try {
    const snap = await loadBetaSnapshot(operatorWallets());
    return NextResponse.json(snap, { headers: NO_STORE });
  } catch (err) {
    console.error("[admin/beta-snapshot] GET failed:", err);
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503, headers: NO_STORE });
  }
}

export async function POST(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  if (!isBetaCampaignOpen()) {
    return NextResponse.json({ ok: false, error: "campaign_closed" }, { status: 409, headers: NO_STORE });
  }
  try {
    const playersPayload = await loadPlayers();
    const candidates = playersPayload.players.filter((p) => !p.operator);
    let scanned = 0;
    // Process in small sequential batches to avoid overwhelming the RPC.
    for (let i = 0; i < candidates.length; i += 5) {
      const slice = candidates.slice(i, i + 5);
      await Promise.all(
        slice.map(async (p) => {
          const primary = p.address;
          if (!primary) return;
          const fid = p.fids[0] ?? null;
          await evaluateBetaProfile(primary, { authedFid: fid });
          scanned += 1;
        }),
      );
    }
    const snap = await loadBetaSnapshot(operatorWallets());
    return NextResponse.json({ ...snap, backfilled: scanned }, { headers: NO_STORE });
  } catch (err) {
    console.error("[admin/beta-snapshot] POST backfill failed:", err);
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503, headers: NO_STORE });
  }
}
