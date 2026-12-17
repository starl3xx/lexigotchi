import { NextResponse } from "next/server";
import { clientIp } from "@/lib/auth/clientIp";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { castPollVote, verifyPollVoter } from "@/lib/db/polls";
import { NETWORK } from "@/lib/onchain/network";
import { sessionAddress } from "@/lib/profile/session";
import { allow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

/**
 * POST /api/polls/[id]/vote
 * Casts or changes a verified profile's vote on an open poll (1 vote per canonical profile).
 * Body: `{ optionIdx: number, wallet?: string }`.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const pollId = Number(id);
  if (!Number.isInteger(pollId) || pollId <= 0) {
    return json({ ok: false, error: "bad_poll_id" }, 400);
  }

  const body = (await req.json().catch(() => null)) as { optionIdx?: unknown; wallet?: unknown } | null;
  const optionIdx = typeof body?.optionIdx === "number" ? body.optionIdx : Number.NaN;
  if (!Number.isInteger(optionIdx) || optionIdx < 0 || optionIdx > 10) {
    return json({ ok: false, error: "bad_option" }, 400);
  }

  const ip = clientIp(req);
  if (!(await allow("polls-vote", ip))) {
    return json({ ok: false, error: "rate_limited" }, 429);
  }

  const sessionWallet = sessionAddress(req);
  const authedFid = await getAuthedFid(req).catch(() => null);
  const wallet = typeof body?.wallet === "string" ? body.wallet : null;

  const voter = await verifyPollVoter({ sessionWallet, authedFid, wallet });
  if (!voter.ok) {
    if (voter.reason === "sign_in_required") {
      return json({ ok: false, error: "sign_in_required" }, 401);
    }
    if (voter.reason === "verification_required") {
      return json(
        {
          ok: false,
          error: "verification_required",
          message: "Link Farcaster, an X account older than 90 days, or Coinbase Verified in Profile to vote.",
        },
        403,
      );
    }
    return json({ ok: false, error: "unavailable" }, 503);
  }

  if (!(await allow("polls-vote", `acct:${voter.account}`))) {
    return json({ ok: false, error: "rate_limited" }, 429);
  }

  try {
    const res = await castPollVote({
      chainId: NETWORK.id,
      pollId,
      account: voter.account,
      wallets: voter.wallets,
      optionIdx,
      verifiedVia: voter.verifiedVia,
    });
    if (!res.ok) {
      const status =
        res.error === "not_found" ? 404 : res.error === "poll_closed" ? 409 : res.error === "no_table" ? 503 : 400;
      return json({ ok: false, error: res.error }, status);
    }
    return json({ ok: true, poll: res.poll });
  } catch (err) {
    console.error("[polls/vote] failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return json({ ok: false, error: "server_error" }, 500);
  }
}
