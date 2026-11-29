import { NextResponse } from "next/server";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { runRepeg } from "@/lib/keeper/repegRun";

/**
 * GET /api/cron/repeg — the price keeper, every five minutes (vercel.json; decisions.md #78).
 *
 * Moves each onchain price (a pack, a roll, the claim fee, a snack, an ascension) toward its USD
 * target as $WORD moves: lib/keeper/repegRun.ts does the run, lib/keeper/repeg.ts holds the rules.
 * Five minutes is the contracts' own floor (`REPEG_COOLDOWN`), so this is as close to real time as
 * the deployed contracts allow. It needs PRICE_KEEPER_PRIVATE_KEY (Production only, its own key)
 * and that key wired as each contract's `priceKeeper`; without either it does nothing.
 * Read what a run did in its log, never by calling this route.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Five contracts, each a simulation, a send, and a receipt on a 2-second chain, plus up to
// COOLDOWN_WAIT_S (lib/keeper/repegRun.ts) waiting for a cooldown that is about to end.
export const maxDuration = 120;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (req.headers.get("authorization") !== `Bearer ${secret}`) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    console.error("[cron/repeg] CRON_SECRET not set: refusing in production");
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 401 });
  }
  if (!isSuiteDeployed()) return NextResponse.json({ ok: true, skipped: "not_deployed" });
  try {
    const run = await runRepeg({ dry: false });
    return NextResponse.json({ ok: true, ...run }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    const error = ((err as Error).message ?? "error").slice(0, 200);
    console.error(`[cron/repeg] ${error}`);
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }
}
