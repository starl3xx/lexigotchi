import { NextResponse } from "next/server";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { bountyPollTargetPeriod, validateBountyPollOptions } from "@/lib/bountyThemes";
import { readBountyThemeOverridesStrict } from "@/lib/db/bountyThemes";
import { closePoll, createPoll, listAdminPolls, type AdminPollView } from "@/lib/db/polls";
import { NETWORK } from "@/lib/onchain/network";
import { validatePollInput } from "@/lib/polls";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

export interface AdminPollsState {
  ok: true;
  tableReady: boolean;
  chainId: number;
  polls: AdminPollView[];
}

export async function GET(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  try {
    const { tableReady, polls } = await listAdminPolls(NETWORK.id);
    return NextResponse.json({ ok: true, tableReady, chainId: NETWORK.id, polls } satisfies AdminPollsState, { headers: NO_STORE });
  } catch (err) {
    console.error("[admin/polls] read failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return NextResponse.json({ ok: false, error: "Could not load polls." }, { status: 500, headers: NO_STORE });
  }
}

/**
 * POST /api/admin/polls
 * - `{ action: "create", title, kind, options, durationHours | closesAt }`
 * - `{ action: "close", pollId }`
 */
export async function POST(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  const refuse = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return refuse("Invalid request body.");

  if (body.action === "close") {
    const pollId = Number(body.pollId);
    if (!Number.isInteger(pollId) || pollId <= 0) return refuse("Invalid poll id.");
    try {
      const res = await closePoll(NETWORK.id, pollId);
      if (!res.ok) return refuse(res.error, res.error.includes("0029") ? 503 : 404);
      console.log(`[admin/polls] ${gate.who} closed poll #${pollId}`);
      return NextResponse.json({ ok: true, poll: res.poll }, { headers: NO_STORE });
    } catch (err) {
      console.error("[admin/polls] close failed:", String((err as Error)?.message ?? err).slice(0, 160));
      return refuse("Could not close poll.", 500);
    }
  }

  const checked = validatePollInput(body);
  if (!checked.ok) return refuse(checked.error);
  if (checked.value.kind === "bounty") {
    let overrides;
    try {
      overrides = await readBountyThemeOverridesStrict(NETWORK.id);
    } catch (err) {
      console.error("[admin/polls] bounty cooldown read failed:", String((err as Error)?.message ?? err).slice(0, 160));
      return refuse("Could not verify bounty theme cooldowns right now. Try again.", 503);
    }
    const targetPeriod = bountyPollTargetPeriod(checked.value.closesAt.getTime());
    const cooldownCheck = validateBountyPollOptions(checked.value.options, targetPeriod, overrides);
    if (!cooldownCheck.ok) return refuse(cooldownCheck.error, 400);
  }
  try {
    const res = await createPoll(NETWORK.id, checked.value, gate.who);
    if (!res.ok) return refuse(res.error, res.error.includes("0029") ? 503 : 500);
    console.log(`[admin/polls] ${gate.who} created poll #${res.poll.id} (${res.poll.kind})`);
    return NextResponse.json({ ok: true, poll: res.poll }, { headers: NO_STORE });
  } catch (err) {
    console.error("[admin/polls] create failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return refuse("Could not create poll.", 500);
  }
}
