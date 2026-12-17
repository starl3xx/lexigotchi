import { NextResponse } from "next/server";
import { clientIp } from "@/lib/auth/clientIp";
import { readValue } from "@/lib/db/appValues";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { allow } from "@/lib/ratelimit";
import {
  computeMilestoneProgress,
  parseTableMilestone,
  tableMilestoneKey,
  type PublicTableMilestone,
} from "@/lib/tableMilestone";
import { worldSoon } from "@/lib/worldSnapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const HEADERS = { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" };

export interface TableMilestoneResponse {
  ok: true;
  milestone: PublicTableMilestone | null;
}

/**
 * GET /api/table-milestone
 * Returns the active community Table Milestone progress bar for the current network, or `null`
 * when disabled, unconfigured, or when the live claimed-word count cannot be read.
 */
export async function GET(req: Request) {
  if (!(await allow("table-milestone", clientIp(req)))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }
  if (!isSuiteDeployed()) {
    return NextResponse.json({ ok: true, milestone: null } satisfies TableMilestoneResponse, { headers: HEADERS });
  }

  try {
    const stored = await readValue(tableMilestoneKey(NETWORK.id));
    if (!stored.ok) {
      return NextResponse.json({ ok: true, milestone: null } satisfies TableMilestoneResponse, { headers: HEADERS });
    }
    const config = parseTableMilestone(stored.value);
    if (!config.enabled || !config.title || !config.rewardText) {
      return NextResponse.json({ ok: true, milestone: null } satisfies TableMilestoneResponse, { headers: HEADERS });
    }
    const world = await worldSoon(2_500).catch(() => null);
    if (!world?.body.live || !world.body.owners) {
      // Never show a false 0 when the world hasn't loaded yet.
      return NextResponse.json({ ok: true, milestone: null } satisfies TableMilestoneResponse, { headers: HEADERS });
    }
    const claimedWords = Object.keys(world.body.owners).length;
    const progress = computeMilestoneProgress(config, claimedWords);
    return NextResponse.json(
      {
        ok: true,
        milestone: {
          title: config.title,
          rewardText: config.rewardText,
          ...progress,
        },
      } satisfies TableMilestoneResponse,
      { headers: HEADERS },
    );
  } catch (err) {
    console.error("[table-milestone] failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return NextResponse.json({ ok: true, milestone: null } satisfies TableMilestoneResponse, { headers: HEADERS });
  }
}
