import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { profilesEnabled, sessionAddress } from "@/lib/profile/session";
import { clientIp } from "@/lib/auth/clientIp";
import { allow } from "@/lib/ratelimit";
import { isMissingTable } from "@/lib/db/profiles";
import { accountWalletsStrict } from "@/lib/db/walletLinks";
import {
  getPlayerCardPrefs,
  saveShareCardConfig,
  saveShowcaseWords,
  updatePlayerCardPrefs,
  upsertWordmarkUnlocks,
} from "@/lib/db/wordmarks";
import { lookupProfile } from "@/lib/neynar";
import { NETWORK } from "@/lib/onchain/network";
import { invalidateCollectorCache, loadPlayerCollector } from "@/lib/wordmarksServer";
import {
  isWordmarkId,
  normalizeShareCardConfig,
  normalizeShowcaseSlots,
  type PlayerCardPrefsView,
  type ShareCardConfig,
  type ShowcaseSlots,
} from "@/lib/wordmarks";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * Confirm that a cryptographically verified Farcaster FID currently owns at least one wallet in
 * this account via live Neynar verification. Fails closed (returns false) if Neynar is unavailable
 * or returns no profile so stale `wallet_links.fid` rows can never authorize writes after a wallet
 * is unlinked on Farcaster; the client cleanly falls back to wallet sign-in.
 */
async function fidOwnsAccountWallets(fid: number, wallets: readonly string[]): Promise<boolean> {
  if (!fid || fid <= 0 || wallets.length === 0) return false;
  const profile = await lookupProfile(fid).catch(() => null);
  if (!profile) return false;
  const set = new Set(wallets.map((w) => w.toLowerCase()));
  return profile.linkedWallets.some((w) => set.has(w.toLowerCase()));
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
): Promise<{ account: string; wallets: string[] } | { status: 401 | 503; error: string }> {
  const sessionWallet = sessionAddress(req);
  if (sessionWallet) {
    try {
      const { account, wallets } = await accountWalletsStrict(sessionWallet);
      return { account, wallets };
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
  return { account, wallets };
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
  const { account, wallets } = auth;

  const patch: Partial<PlayerCardPrefsView> = {};
  let nextShowcase: ShowcaseSlots | undefined;
  let nextShareCard: ShareCardConfig | undefined;
  let cachedCollector: Awaited<ReturnType<typeof loadPlayerCollector>> | null = null;
  const getCollector = async () => {
    cachedCollector ??= await loadPlayerCollector(account);
    return cachedCollector;
  };

  if ("pinnedWordmark" in body) {
    const raw = body.pinnedWordmark;
    if (raw === null) {
      patch.pinnedWordmark = null;
    } else if (isWordmarkId(raw)) {
      // Verify the player has actually unlocked this Wordmark and ensure its row is persisted
      // BEFORE saving the pin so Leaderboard batch queries immediately resolve the pinned tier.
      const collector = await getCollector();
      const found = collector.wordmarks.find((w) => w.id === raw && w.unlocked && w.tier > 0);
      if (!found) return json({ ok: false, error: "wordmark_locked" }, 409);
      await upsertWordmarkUnlocks(NETWORK.id, account, [{ id: raw, tier: found.tier as 1 | 2 | 3 }]).catch(() => {});
      patch.pinnedWordmark = raw;
    } else {
      return json({ ok: false, error: "invalid_wordmark" }, 400);
    }
  }

  if ("showcaseWords" in body) {
    const normalized = normalizeShowcaseSlots(body.showcaseWords);
    if (!normalized) return json({ ok: false, error: "invalid_showcase" }, 400);
    const chosen = normalized.filter((w): w is string => w !== null);
    if (chosen.length > 0) {
      const collector = await getCollector();
      const ownedSet = new Set((collector.ownedCatalog ?? []).map((w) => w.word.toUpperCase()));
      for (const w of chosen) {
        if (!ownedSet.has(w)) {
          return json({ ok: false, error: "word_not_owned" }, 409);
        }
      }
    }
    nextShowcase = normalized;
  }

  if ("shareCard" in body) {
    const normalized = normalizeShareCardConfig(body.shareCard);
    if (!normalized) return json({ ok: false, error: "invalid_share_card" }, 400);
    if (normalized.featuredWordmarks.length > 0) {
      const collector = await getCollector();
      const unlockedSet = new Set(
        collector.wordmarks.filter((w) => w.unlocked && w.tier > 0).map((w) => w.id),
      );
      for (const id of normalized.featuredWordmarks) {
        if (!unlockedSet.has(id)) {
          return json({ ok: false, error: "wordmark_locked" }, 409);
        }
      }
    }
    nextShareCard = normalized;
  }

  for (const key of ["showX", "showFarcaster", "showTelegram"] as const) {
    if (key in body) {
      if (typeof body[key] !== "boolean") return json({ ok: false, error: "bad_request" }, 400);
      patch[key] = body[key] as boolean;
    }
  }

  try {
    const hasCardPatch = Object.keys(patch).length > 0;
    const saved = hasCardPatch ? await updatePlayerCardPrefs(account, patch) : await getPlayerCardPrefs(account);
    const savedShowcase = nextShowcase !== undefined ? await saveShowcaseWords(account, wallets, nextShowcase) : undefined;
    const savedShareCard = nextShareCard !== undefined ? await saveShareCardConfig(account, wallets, nextShareCard) : undefined;
    invalidateCollectorCache();
    try {
      revalidatePath("/c/[address]", "page");
    } catch {
      // Ignore outside Next.js request context (e.g. unit tests)
    }
    return json({
      ok: true,
      prefs: {
        pinnedWordmark: saved.pinnedWordmark,
        showX: saved.showX,
        showFarcaster: saved.showFarcaster,
        showTelegram: saved.showTelegram,
        ...(savedShowcase !== undefined ? { showcaseWords: savedShowcase } : {}),
        ...(savedShareCard !== undefined ? { shareCard: savedShareCard } : {}),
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
    invalidateCollectorCache();
    const data = await loadPlayerCollector(account, { bypassCoalescing: true });
    return json({ ok: true, data });
  } catch (err) {
    if (isMissingTable(err)) return json({ ok: false, error: "not_configured" }, 503);
    return json({ ok: false, error: "collector_unavailable" }, 503);
  }
}
