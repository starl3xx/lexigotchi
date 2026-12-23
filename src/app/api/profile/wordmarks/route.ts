import { NextResponse } from "next/server";
import { sessionAccountOf } from "@/lib/profile/account";
import { profilesEnabled } from "@/lib/profile/session";
import { clientIp } from "@/lib/auth/clientIp";
import { allow } from "@/lib/ratelimit";
import { isMissingTable } from "@/lib/db/profiles";
import { getPlayerCardPrefs, updatePlayerCardPrefs } from "@/lib/db/wordmarks";
import { loadPlayerCollector } from "@/lib/wordmarksServer";
import { isWordmarkId, type PlayerCardPrefsView } from "@/lib/wordmarks";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** GET — the signed-in player's Collector Card preferences (pinned Wordmark + public social visibility). */
export async function GET(req: Request) {
  if (!profilesEnabled()) return json({ ok: false, error: "disabled" }, 404);
  const account = await sessionAccountOf(req);
  if (!account) return json({ ok: false, error: "no_session" }, 401);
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
  const account = await sessionAccountOf(req);
  if (!account) return json({ ok: false, error: "no_session" }, 401);
  if (!(await allow("profile", clientIp(req)))) return json({ ok: false, error: "rate_limited" }, 429);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return json({ ok: false, error: "bad_request" }, 400);

  const patch: Partial<PlayerCardPrefsView> = {};

  if ("pinnedWordmark" in body) {
    const raw = body.pinnedWordmark;
    if (raw === null) {
      patch.pinnedWordmark = null;
    } else if (isWordmarkId(raw)) {
      // Verify the player has actually unlocked this Wordmark before pinning it.
      const collector = await loadPlayerCollector(account);
      const found = collector.wordmarks.find((w) => w.id === raw && w.unlocked);
      if (!found) return json({ ok: false, error: "wordmark_locked" }, 409);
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
