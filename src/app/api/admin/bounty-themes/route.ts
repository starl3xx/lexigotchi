import { NextResponse } from "next/server";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import {
  currentBountyPeriod,
  validateBountyThemeOverride,
  type BountyThemeOverrides,
} from "@/lib/bountyThemes";
import { readBountyThemeStore, setBountyThemeOverride } from "@/lib/db/bountyThemes";
import { NETWORK } from "@/lib/onchain/network";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

export interface AdminBountyThemesState {
  ok: true;
  ready: true | "no_table" | "unread";
  chainId: number;
  currentPeriod: number;
  overrides: BountyThemeOverrides;
  saved: { by: string | null; at: string } | null;
}

async function buildState(): Promise<AdminBountyThemesState> {
  const store = await readBountyThemeStore(NETWORK.id);
  return {
    ok: true,
    ready: store.ready,
    chainId: NETWORK.id,
    currentPeriod: currentBountyPeriod(),
    overrides: store.overrides,
    saved: store.saved,
  };
}

export async function GET(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  return NextResponse.json(await buildState(), { headers: NO_STORE });
}

/**
 * POST /api/admin/bounty-themes
 * Body: `{ period: number, themeIdx: number | null }` (future periods only; active & past weeks are locked).
 */
export async function POST(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  const refuse = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });

  const body = await req.json().catch(() => null);
  const checked = validateBountyThemeOverride(body);
  if (!checked.ok) return refuse(checked.error);

  const saved = await setBountyThemeOverride(NETWORK.id, checked.period, checked.themeIdx, gate.who);
  if (!saved.ok) return refuse(saved.error, saved.status);

  console.log(
    `[admin/bounty-themes] ${gate.who} set period ${checked.period} on chain ${NETWORK.id} to ${
      checked.themeIdx === null ? "default" : checked.themeIdx
    }`,
  );
  return NextResponse.json(await buildState(), { headers: NO_STORE });
}
