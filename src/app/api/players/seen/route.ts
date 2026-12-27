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

const REF_LOOKUP_TIMEOUT_MS = 2_500;

/**
 * Best-effort first-touch `?ref=` sighting for wallets that connect without signing into a profile.
 * Never fails the sighting response, never overwrites an existing verified or seen referral, skips
 * unknown slugs and self-referrals (across linked wallets), and never counts toward Town Crier.
 */
async function noteReferralSighting(wallet: string, slug: string): Promise<void> {
  const { account: inviteeAccount, wallets: inviteeWallets } = await accountWalletsStrict(wallet);
  const alreadyRecorded = await hasAnyReferralRecord(inviteeWallets);
  if (alreadyRecorded !== false) return;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const resolved = await Promise.race([
    resolveCollectorSlug(slug).catch(() => null),
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), REF_LOOKUP_TIMEOUT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
  if (!resolved) return;

  const { account: canonicalRef } = await accountWalletsStrict(resolved);
  const refLower = canonicalRef.toLowerCase();
  if (refLower === inviteeAccount.toLowerCase() || inviteeWallets.some((w) => w.toLowerCase() === refLower)) {
    return;
  }
  await recordReferralSighting(inviteeAccount, refLower, slug);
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
    if (parsed.ref) {
      try {
        await noteReferralSighting(parsed.address, parsed.ref);
      } catch (err) {
        console.error("[players/seen] referral sighting skipped:", (err as Error).message?.slice(0, 200));
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (isMissingTable(err)) return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
    console.error("[players/seen] error:", (err as Error).message?.slice(0, 200));
    return NextResponse.json({ ok: false, error: "server_error" }, { status: 500 });
  }
}
