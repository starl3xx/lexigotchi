import { NextResponse } from "next/server";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { profilesEnabled, sessionAddress } from "@/lib/profile/session";
import { clientIp } from "@/lib/auth/clientIp";
import { allow } from "@/lib/ratelimit";
import { accountWalletsStrict } from "@/lib/db/walletLinks";
import { lookupProfile } from "@/lib/neynar";
import { claimReferral, listReferredAccounts, referrerOf } from "@/lib/db/referrals";
import { parseRefSlug } from "@/lib/referrals";
import { invalidateCollectorCache, resolveCollectorSlug } from "@/lib/wordmarksServer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function fidOwnsAccountWallets(fid: number, wallets: readonly string[]): Promise<boolean> {
  if (!fid || fid <= 0 || wallets.length === 0) return false;
  const profile = await lookupProfile(fid).catch(() => null);
  if (!profile) return false;
  const set = new Set(wallets.map((w) => w.toLowerCase()));
  return profile.linkedWallets.some((w) => set.has(w.toLowerCase()));
}

async function resolveAuthedAccount(
  req: Request,
  rawAddress: unknown,
): Promise<{ account: string; wallets: string[] } | { status: 401 | 503; error: string }> {
  const sessionWallet = sessionAddress(req);
  if (sessionWallet) {
    try {
      return await accountWalletsStrict(sessionWallet);
    } catch {
      return { status: 503, error: "unavailable" };
    }
  }
  const fid = await getAuthedFid(req).catch(() => null);
  const addr = typeof rawAddress === "string" && ADDR_RE.test(rawAddress) ? rawAddress.toLowerCase() : null;
  if (!fid || !addr) return { status: 401, error: "no_session" };

  let account: string;
  let wallets: string[];
  try {
    ({ account, wallets } = await accountWalletsStrict(addr));
  } catch {
    return { status: 503, error: "unavailable" };
  }
  if (!(await fidOwnsAccountWallets(fid, wallets))) {
    return { status: 401, error: "no_session" };
  }
  return { account, wallets };
}

/** GET /api/referrals?address=<0x...> — the signed-in player's own referral count and claim status. */
export async function GET(req: Request) {
  if (!profilesEnabled()) return json({ ok: false, error: "disabled" }, 404);
  const addressHint = new URL(req.url).searchParams.get("address");
  const auth = await resolveAuthedAccount(req, addressHint);
  if ("error" in auth) return json({ ok: false, error: auth.error }, auth.status);

  try {
    const [invited, referredBy] = await Promise.all([
      listReferredAccounts(auth.wallets),
      referrerOf(auth.account),
    ]);
    return json({ ok: true, invited: invited.length, hasReferrer: referredBy !== null });
  } catch {
    return json({ ok: false, error: "unavailable" }, 503);
  }
}

/**
 * POST /api/referrals — record first-touch `?ref=<slug>` attribution for the signed-in account.
 * Requires SIWE wallet session or live-verified Farcaster Quick Auth JWT; prevents self-referrals
 * across all linked wallets and direct A <-> B ping-pong loops.
 */
export async function POST(req: Request) {
  if (!profilesEnabled()) return json({ ok: false, error: "disabled" }, 404);
  if (!(await allow("referral", clientIp(req)))) {
    return json({ ok: false, error: "rate_limited" }, 429);
  }

  let body: { ref?: unknown; address?: unknown };
  try {
    body = (await req.json()) as { ref?: unknown; address?: unknown };
  } catch {
    return json({ ok: false, error: "bad_body" }, 400);
  }

  const slug = parseRefSlug(typeof body.ref === "string" ? body.ref : null);
  if (!slug) return json({ ok: false, error: "bad_ref" }, 400);

  const auth = await resolveAuthedAccount(req, body.address);
  if ("error" in auth) return json({ ok: false, error: auth.error }, auth.status);

  let referrerAccount: string | null;
  try {
    referrerAccount = await resolveCollectorSlug(slug);
  } catch {
    return json({ ok: false, error: "unavailable" }, 503);
  }
  if (!referrerAccount) return json({ ok: false, error: "unknown_referrer" }, 404);

  // Canonicalize the referrer through wallet_links too: for a bare 0x slug, resolveCollectorSlug
  // returns that wallet directly, so a secondary linked wallet must still resolve to its canonical
  // account before self-referral, cycle, and attribution checks run.
  let canonicalRef: string;
  try {
    ({ account: canonicalRef } = await accountWalletsStrict(referrerAccount));
  } catch {
    return json({ ok: false, error: "unavailable" }, 503);
  }
  canonicalRef = canonicalRef.toLowerCase();
  if (canonicalRef === auth.account.toLowerCase() || auth.wallets.some((w) => w.toLowerCase() === canonicalRef)) {
    return json({ ok: false, error: "self_referral" }, 400);
  }

  const outcome = await claimReferral(auth.account, canonicalRef, slug);
  if (outcome === "unavailable") return json({ ok: false, error: "unavailable" }, 503);
  if (outcome === "self") return json({ ok: false, error: "self_referral" }, 400);
  if (outcome === "cycle") return json({ ok: false, error: "referral_cycle" }, 409);
  if (outcome === "already_claimed") return json({ ok: true, status: "already_claimed" }, 200);

  invalidateCollectorCache();
  return json({ ok: true, status: "claimed" }, 200);
}
