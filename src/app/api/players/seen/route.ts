import { NextResponse } from "next/server";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { clientIp } from "@/lib/auth/clientIp";
import { allow } from "@/lib/ratelimit";
import { isCampaignConfigured } from "@/lib/db/client";
import { isMissingTable } from "@/lib/db/profiles";
import { recordSighting } from "@/lib/db/sightings";
import { accountWalletsStrict } from "@/lib/db/walletLinks";
import { hasAnyReferralRecord, recordReferralSighting } from "@/lib/db/referrals";
import { resolveCollectorSlug } from "@/lib/wordmarksServer";
import { parseSighting } from "@/lib/sightings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Exceeds resolveCollectorSlug's Neynar (4s) + worldSoon (4s) budgets so slow-but-valid Farcaster
// handles resolve cleanly instead of being dropped as unknown.
const REF_LOOKUP_TIMEOUT_MS = 9_000;
const LOOKUP_TIMED_OUT = Symbol("lookup_timed_out");
const LOOKUP_FAILED = Symbol("lookup_failed");

type RefSightingOutcome = "settled" | "retry";

/**
 * Best-effort first-touch `?ref=` sighting for wallets that connect without signing into a profile.
 * Returns `"settled"` once recorded or definitively skipped (already recorded, unknown handle,
 * self-referral, cycle), and `"retry"` ONLY on transient DB/lookup failures or timeouts so the
 * client knows whether to retry without revealing anything about the wallet.
 */
async function noteReferralSighting(wallet: string, slug: string): Promise<RefSightingOutcome> {
  try {
    const { account: inviteeAccount, wallets: inviteeWallets } = await accountWalletsStrict(wallet);
    const alreadyRecorded = await hasAnyReferralRecord(inviteeWallets);
    if (alreadyRecorded === null) return "retry";
    if (alreadyRecorded) return "settled";

    let timer: ReturnType<typeof setTimeout> | undefined;
    const resolved = await Promise.race([
      resolveCollectorSlug(slug).catch(() => LOOKUP_FAILED),
      new Promise<typeof LOOKUP_TIMED_OUT>((resolve) => {
        timer = setTimeout(() => resolve(LOOKUP_TIMED_OUT), REF_LOOKUP_TIMEOUT_MS);
      }),
    ]).finally(() => clearTimeout(timer));
    if (resolved === LOOKUP_TIMED_OUT || resolved === LOOKUP_FAILED) return "retry";
    if (typeof resolved !== "string") return "settled";

    const { account: canonicalRef } = await accountWalletsStrict(resolved);
    const refLower = canonicalRef.toLowerCase();
    if (refLower === inviteeAccount.toLowerCase() || inviteeWallets.some((w) => w.toLowerCase() === refLower)) {
      return "settled";
    }
    const write = await recordReferralSighting(inviteeAccount, refLower, slug);
    return write === "unavailable" ? "retry" : "settled";
  } catch (err) {
    console.error("[players/seen] referral sighting skipped:", (err as Error).message?.slice(0, 200));
    return "retry";
  }
}

/**
 * POST — "this wallet is connected to the game". Body: `{ address, via: "web" | "farcaster", ref?: string }`.
 * The game sends it once per wallet per UTC day (useWalletSighting), so the operator console can
 * count wallets that connect and then do nothing onchain. An optional Quick Auth token stores the
 * verified FID beside the wallet; a FID is never taken from the body. An optional `?ref=` slug
 * records a first-touch unverified referral sighting for the operator console (never Town Crier).
 *
 * UNSIGNED, on purpose: a signature would be a wallet popup for every visitor just to be counted.
 * So anyone can add an address, and the console says the count is unverified. Rate-limited by IP.
 * The response says nothing about the wallet, so the route can't be used to look anyone up.
 *
 * Dark until migration 0012: a missing table answers not_configured and the game stays quiet.
 */
export async function POST(req: Request) {
  if (!isCampaignConfigured()) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  }
  if (!(await allow("seen", clientIp(req)))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "bad_body" }, { status: 400 });
  }
  const parsed = parseSighting(body);
  if (!parsed) return NextResponse.json({ ok: false, error: "bad_body" }, { status: 400 });

  try {
    await recordSighting({ address: parsed.address, via: parsed.via, fid: await getAuthedFid(req) });
    const refOutcome = parsed.ref ? await noteReferralSighting(parsed.address, parsed.ref) : "settled";
    return NextResponse.json(refOutcome === "retry" ? { ok: true, refRetry: true } : { ok: true });
  } catch (err) {
    if (isMissingTable(err)) return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
    console.error("[players/seen] error:", (err as Error).message?.slice(0, 200));
    return NextResponse.json({ ok: false, error: "server_error" }, { status: 500 });
  }
}
