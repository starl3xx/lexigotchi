import { NextResponse } from "next/server";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { BETA_SNAPSHOT_ISO, isBetaCampaignOpen, MAINNET_LAUNCH_DATE } from "@/lib/betaCampaign";
import { evaluateBetaProfile } from "@/lib/db/betaCampaign";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { sessionAddress } from "@/lib/profile/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * GET /api/beta/status?address=0x...
 * Returns the 7-item Road to Opening Night (Dec 22) checklist status for a wallet's profile.
 * Returns only boolean/via checklist progress (no private emails or personal identifiers), so
 * connected players see live progress immediately without a wallet signature prompt.
 *
 * A Farcaster sign-in (Quick Auth) counts for step 1 when it verified one of the profile's wallets,
 * or when the request also carries a profile session (`x-lexigotchi-session`) from one of them, as
 * the free letters count it (the owner, 2026-12-11).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const raw = url.searchParams.get("address") ?? "";
  if (!ADDR_RE.test(raw)) {
    return json({ ok: false, error: "bad_address" }, 400);
  }
  const addr = raw.toLowerCase();
  const key = `${clientIp(req)}:${addr}`;
  if (!(await allow("beta-status", key))) {
    return json({ ok: false, error: "rate_limited" }, 429);
  }

  const authedFid = await getAuthedFid(req).catch(() => null);
  const fresh = url.searchParams.get("fresh") === "1";

  try {
    const status = await evaluateBetaProfile(addr, { authedFid, sessionWallet: sessionAddress(req), forceRefresh: fresh });
    return json({
      ok: true,
      active: isBetaCampaignOpen(),
      launchDate: MAINNET_LAUNCH_DATE,
      snapshotIso: BETA_SNAPSHOT_ISO,
      ...status,
    });
  } catch (err) {
    console.error("[beta/status] error:", err);
    return json({ ok: false, error: "server_error" }, 500);
  }
}
