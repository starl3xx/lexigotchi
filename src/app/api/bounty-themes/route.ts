import { NextResponse } from "next/server";
import { clientIp } from "@/lib/auth/clientIp";
import { readBountyThemeOverridesStrict } from "@/lib/db/bountyThemes";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { allow } from "@/lib/ratelimit";
import type { BountyThemeOverrides } from "@/lib/bountyThemes";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PUBLIC_HEADERS = { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" };
const NO_STORE = { "Cache-Control": "no-store" };

export interface BountyThemesResponse {
  ok: true;
  overrides: BountyThemeOverrides;
}

/**
 * GET /api/bounty-themes
 * Returns the active network's per-period bounty theme overrides (from player polls / operator schedule).
 * Returns `503` with `no-store` on DB failure so bad/empty overrides are never cached.
 */
export async function GET(req: Request) {
  if (!(await allow("bounty-themes", clientIp(req)))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429, headers: NO_STORE });
  }
  if (!isSuiteDeployed()) {
    return NextResponse.json({ ok: true, overrides: {} } satisfies BountyThemesResponse, { headers: PUBLIC_HEADERS });
  }
  try {
    const overrides = await readBountyThemeOverridesStrict(NETWORK.id);
    return NextResponse.json({ ok: true, overrides } satisfies BountyThemesResponse, { headers: PUBLIC_HEADERS });
  } catch (err) {
    console.error("[bounty-themes] failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return NextResponse.json({ ok: false, error: "bounty_themes_unavailable" }, { status: 503, headers: NO_STORE });
  }
}
