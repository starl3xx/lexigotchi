import { NextResponse } from "next/server";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { readValue, writeValue } from "@/lib/db/appValues";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import {
  DEFAULT_TABLE_MILESTONE,
  parseTableMilestone,
  tableMilestoneKey,
  validateTableMilestone,
  type TableMilestoneConfig,
} from "@/lib/tableMilestone";
import { worldSoon } from "@/lib/worldSnapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

export interface AdminTableMilestoneState {
  ok: true;
  ready: true | "no_table" | "unread";
  chainId: number;
  config: TableMilestoneConfig;
  saved: { by: string | null; at: string } | null;
  claimedWords: number | null;
}

async function readState(): Promise<AdminTableMilestoneState> {
  const key = tableMilestoneKey(NETWORK.id);
  const [stored, world] = await Promise.all([
    readValue(key),
    isSuiteDeployed() ? worldSoon(2_000).catch(() => null) : Promise.resolve(null),
  ]);
  const claimedWords = world?.body.live && world.body.owners ? Object.keys(world.body.owners).length : null;
  if (!stored.ok) {
    return {
      ok: true,
      ready: stored.missing ? "no_table" : "unread",
      chainId: NETWORK.id,
      config: { ...DEFAULT_TABLE_MILESTONE },
      saved: null,
      claimedWords,
    };
  }
  const config = parseTableMilestone(stored.value);
  const saved = stored.updatedAt ? { by: stored.updatedBy, at: stored.updatedAt.toISOString() } : null;
  return { ok: true, ready: true, chainId: NETWORK.id, config, saved, claimedWords };
}

export async function GET(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  return NextResponse.json(await readState(), { headers: NO_STORE });
}

export async function POST(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  const refuse = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });

  const body = (await req.json().catch(() => null)) as { config?: unknown } | null;
  const checked = validateTableMilestone(body?.config ?? body);
  if (!checked.ok) return refuse(checked.error);

  const key = tableMilestoneKey(NETWORK.id);
  const ready = await readValue(key);
  if (!ready.ok) {
    return refuse(
      ready.missing
        ? "The settings table isn’t there yet: migration 0026 is owed."
        : "The milestone settings couldn’t be read. Try again.",
      503,
    );
  }
  if (!(await writeValue(key, checked.config, gate.who))) {
    return refuse("The milestone couldn’t be saved. Try again.", 503);
  }
  console.log(`[admin/table-milestone] ${gate.who} saved milestone on chain ${NETWORK.id} (enabled=${checked.config.enabled})`);
  return NextResponse.json(await readState(), { headers: NO_STORE });
}
