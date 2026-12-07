import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { isBetaCampaignOpen } from "@/lib/betaCampaign";
import { evaluateBetaProfile, recordBetaAction } from "@/lib/db/betaCampaign";
import { getDb, isCampaignConfigured } from "@/lib/db/client";
import { markShareAttempted, recordCastProof } from "@/lib/db/queries";
import { walletSightings } from "@/lib/db/schema";
import { accountOf } from "@/lib/db/walletLinks";
import { lookupProfile, verifyShareCast } from "@/lib/neynar";
import { sessionAccountOf } from "@/lib/profile/account";
import { allow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
const ACTIONS = new Set(["share_farcaster", "share_x", "telegram_group"] as const);
type BetaActionKind = "share_farcaster" | "share_x" | "telegram_group";

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * POST /api/beta/action — record a verified share or Telegram group join on the Dec 22 checklist.
 * Auth: either a cryptographic wallet profile session (`x-lexigotchi-session`) OR a Farcaster
 * Quick Auth JWT whose verified FID owns the supplied wallet address.
 */
export async function POST(req: Request) {
  if (!isBetaCampaignOpen()) {
    return json({ ok: false, error: "campaign_closed" }, 409);
  }

  const body = (await req.json().catch(() => null)) as { action?: unknown; address?: unknown } | null;
  const action = typeof body?.action === "string" && ACTIONS.has(body.action as BetaActionKind) ? (body.action as BetaActionKind) : null;
  if (!action) return json({ ok: false, error: "bad_request" }, 400);

  const rawAddress = typeof body?.address === "string" && ADDR_RE.test(body.address) ? body.address.toLowerCase() : null;
  const [sessionAcct, authedFid] = await Promise.all([
    sessionAccountOf(req).catch(() => null),
    getAuthedFid(req).catch(() => null),
  ]);

  let account: string | null = sessionAcct;
  if (!account && authedFid && rawAddress) {
    // Confirm the passed wallet belongs to this verified Farcaster FID before accepting a write.
    const profile = await lookupProfile(authedFid).catch(() => null);
    let owned = Boolean(profile?.linkedWallets.includes(rawAddress));
    if (!owned && isCampaignConfigured()) {
      const sighting = await getDb()
        .select({ fid: walletSightings.fid })
        .from(walletSightings)
        .where(and(eq(walletSightings.address, rawAddress), eq(walletSightings.fid, authedFid)))
        .limit(1)
        .catch(() => []);
      owned = sighting.length > 0;
    }
    if (owned) {
      account = await accountOf(rawAddress).catch(() => rawAddress);
    }
  }

  if (!account) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  if (!(await allow("beta-action", account))) {
    return json({ ok: false, error: "rate_limited" }, 429);
  }

  try {
    if (action === "share_farcaster") {
      if (!authedFid) return json({ ok: false, error: "farcaster_required" }, 401);
      const cast = await verifyShareCast(authedFid);
      if (!cast) {
        await markShareAttempted(authedFid).catch(() => {});
        const status = await evaluateBetaProfile(account, { authedFid });
        return json({ ok: true, verified: false, ...status });
      }
      await recordCastProof(authedFid, cast.castHash, cast.castUrl).catch(() => {});
      const status = await recordBetaAction(account, { kind: "share_farcaster", proof: cast.castHash });
      return json({ ok: true, verified: true, ...status });
    }

    if (action === "share_x") {
      const status = await recordBetaAction(account, { kind: "share_x" });
      return json({ ok: true, verified: true, ...status });
    }

    const status = await recordBetaAction(account, { kind: "telegram_group" });
    return json({ ok: true, verified: true, ...status });
  } catch (err) {
    console.error("[beta/action] error:", err);
    return json({ ok: false, error: "server_error" }, 500);
  }
}
