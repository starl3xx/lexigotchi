import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { profilesEnabled, sessionAddress } from "@/lib/profile/session";
import { clientIp } from "@/lib/auth/clientIp";
import { allow } from "@/lib/ratelimit";
import { getDb, isCampaignConfigured } from "@/lib/db/client";
import { isMissingTable } from "@/lib/db/profiles";
import { walletLinks } from "@/lib/db/schema";
import { accountWalletsStrict } from "@/lib/db/walletLinks";
import { getPlayerCardPrefs, updatePlayerCardPrefs, upsertWordmarkUnlocks } from "@/lib/db/wordmarks";
import { lookupProfile } from "@/lib/neynar";
import { NETWORK } from "@/lib/onchain/network";
import { loadPlayerCollector } from "@/lib/wordmarksServer";
import { isWordmarkId, type PlayerCardPrefsView } from "@/lib/wordmarks";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * Confirm that a cryptographically verified Farcaster FID owns at least one wallet in this
 * account. Prefers live Neynar verification; falls back to synced `wallet_links.fid` rows ONLY
 * when Neynar is unreachable so a wallet unlinked on Farcaster can never reuse a stale link row.
 */
async function fidOwnsAccountWallets(fid: number, wallets: readonly string[]): Promise<boolean> {
  if (!fid || fid <= 0 || wallets.length === 0) return false;
  const set = new Set(wallets.map((w) => w.toLowerCase()));
  const profile = await lookupProfile(fid).catch(() => null);
  if (profile) {
    return profile.linkedWallets.some((w) => set.has(w.toLowerCase()));
  }
  if (!isCampaignConfigured()) return false;
  const rows = await getDb()
    .select({ fid: walletLinks.fid })
    .from(walletLinks)
    .where(and(inArray(walletLinks.address, [...set]), eq(walletLinks.fid, fid)))
    .limit(1)
    .catch(() => []);
  return rows.length > 0;
}

/**
 * Resolve the authenticated canonical account for Wordmark prefs:
 * 1. Wallet profile session (`x-lexigotchi-session`), OR
 * 2. Farcaster Quick Auth JWT (`Authorization: Bearer …`) whose verified FID owns a wallet in
 *    the requested `address`'s account.
 *
 * Uses strict wallet-link resolution so a transient DB error returns 503 instead of splitting
 * preferences onto a secondary wallet.
 */
async function resolveAuthedAccount(
  req: Request,
  rawAddress: unknown,
): Promise<{ account: string } | { status: 401 | 503; error: string }> {
  const sessionWallet = sessionAddress(req);
  if (sessionWallet) {
    try {
      const { account } = await accountWalletsStrict(sessionWallet);
      return { account };
    } catch {
      return { status: 503, error: "unavailable" };
    }
  }

  const fid = await getAuthedFid(req).catch(() => null);
  const addr = typeof rawAddress === "string" && ADDR_RE.test(rawAddress) ? rawAddress.toLowerCase() : null;
  if (!fid || !addr) {
    return { status: 401, error: "no_session" };
  }

  let account: string;
  let wallets: string[];
  try {
    ({ account, wallets } = await accountWalletsStrict(addr));
  } catch {
    return { status: 503, error: "unavailable" };
  }

  const owned = await fidOwnsAccountWallets(fid, wallets);
  if (!owned) {
    return { status: 401, error: "no_session" };
  }
  return { account };
}

/** GET — the signed-in player's Collector Card preferences (pinned Wordmark + public social visibility). */
export async function GET(req: Request) {
  if (!profilesEnabled()) return json({ ok: false, error: "disabled" }, 404);
  const addressHint = new URL(req.url).searchParams.get("address");
  const auth = await resolveAuthedAccount(req, addressHint);
  if ("error" in auth) return json({ ok: false, error: auth.error }, auth.status);
  const { account } = auth;
  try {
    const prefs = await getPlayerCardPrefs(account);
    return json({
      ok: true,
      prefs: {
        pinnedWordmark: prefs.pinnedWordmark,
        showX: prefs.showX,
        showFarcaster: prefs.showFarcaster,
        showTelegram: prefs.showTelegram,
      } satisfies PlayerCardPrefsView,
    });
  } catch (err) {
    if (isMissingTable(err)) return json({ ok: false, error: "not_configured" }, 503);
    throw err;
  }
}

/**
 * PATCH — update the player's 1 pinned Wordmark (must be unlocked, or `null` to unpin)
 * and/or opt-in public social visibility flags (`showX`, `showFarcaster`, `showTelegram`).
 */
export async function PATCH(req: Request) {
  if (!profilesEnabled()) return json({ ok: false, error: "disabled" }, 404);
  if (!(await allow("profile", clientIp(req)))) return json({ ok: false, error: "rate_limited" }, 429);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return json({ ok: false, error: "bad_request" }, 400);

  const auth = await resolveAuthedAccount(req, body.address);
  if ("error" in auth) return json({ ok: false, error: auth.error }, auth.status);
  const { account } = auth;

  const patch: Partial<PlayerCardPrefsView> = {};

  if ("pinnedWordmark" in body) {
    const raw = body.pinnedWordmark;
    if (raw === null) {
      patch.pinnedWordmark = null;
    } else if (isWordmarkId(raw)) {
      // Verify the player has actually unlocked this Wordmark and ensure its row is persisted
      // BEFORE saving the pin so Leaderboard batch queries immediately resolve the pinned tier.
      const collector = await loadPlayerCollector(account);
      const found = collector.wordmarks.find((w) => w.id === raw && w.unlocked && w.tier > 0);
      if (!found) return json({ ok: false, error: "wordmark_locked" }, 409);
      await upsertWordmarkUnlocks(NETWORK.id, account, [{ id: raw, tier: found.tier as 1 | 2 | 3 }]).catch(() => {});
      patch.pinnedWordmark = raw;
    } else {
      return json({ ok: false, error: "invalid_wordmark" }, 400);
    }
  }

  for (const key of ["showX", "showFarcaster", "showTelegram"] as const) {
    if (key in body) {
      if (typeof body[key] !== "boolean") return json({ ok: false, error: "bad_request" }, 400);
      patch[key] = body[key] as boolean;
    }
  }

  try {
    const saved = await updatePlayerCardPrefs(account, patch);
    return json({
      ok: true,
      prefs: {
        pinnedWordmark: saved.pinnedWordmark,
        showX: saved.showX,
        showFarcaster: saved.showFarcaster,
        showTelegram: saved.showTelegram,
      } satisfies PlayerCardPrefsView,
    });
  } catch (err) {
    if (isMissingTable(err)) return json({ ok: false, error: "not_configured" }, 503);
    throw err;
  }
}

/**
 * POST — trigger an immediate collector evaluation & wake-day check right after an onchain action
 * (such as waking staked words) so Clockwork streaks and unlock ratchets persist even if the player
 * leaves without opening Profile.
 */
export async function POST(req: Request) {
  if (!profilesEnabled()) return json({ ok: false, error: "disabled" }, 404);
  if (!(await allow("profile", clientIp(req)))) return json({ ok: false, error: "rate_limited" }, 429);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const auth = await resolveAuthedAccount(req, body?.address);
  if ("error" in auth) return json({ ok: false, error: auth.error }, auth.status);
  const { account } = auth;
  try {
    const data = await loadPlayerCollector(account);
    return json({ ok: true, data });
  } catch (err) {
    if (isMissingTable(err)) return json({ ok: false, error: "not_configured" }, 503);
    return json({ ok: false, error: "collector_unavailable" }, 503);
  }
}
