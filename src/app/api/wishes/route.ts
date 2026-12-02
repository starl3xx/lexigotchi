import { NextResponse } from "next/server";
import { allow } from "@/lib/ratelimit";
import { isWord } from "@/lib/dictionary";
import { setWish, wishesOf } from "@/lib/db/wordWishes";
import { isMissingTable } from "@/lib/db/profiles";
import { sessionAccountOf } from "@/lib/profile/account";
import { profilesEnabled } from "@/lib/profile/session";

/**
 * The player's wishlist (decisions.md #92; lib/wishlist, lib/db/wordWishes). PRIVATE: both ways need
 * the profile's own session (`x-lexigotchi-session`), and there is no way to ask for anyone else's.
 *
 * GET — the profile's wished words, newest first.
 * PUT `{ word, on }` — wish for one word, or take the wish off. A wish past the limit is refused
 * (409 `full`): the server counts, so a browser can't save a thirteenth. One word at a time, never
 * the whole list, so a browser that is behind can't take off what another device added.
 *
 * A missing table answers `not_configured` (503): the game keeps the list in the browser until
 * migration 0027 has run.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: Request) {
  if (!profilesEnabled()) return json({ ok: false, error: "disabled" }, 404);
  const account = await sessionAccountOf(req);
  if (!account) return json({ ok: false, error: "no_session" }, 401);
  if (!(await allow("wishes-read", account))) return json({ ok: false, error: "rate_limited" }, 429);
  try {
    return json({ ok: true, words: await wishesOf(account) });
  } catch (err) {
    if (isMissingTable(err)) return json({ ok: false, error: "not_configured" }, 503);
    throw err;
  }
}

export async function PUT(req: Request) {
  if (!profilesEnabled()) return json({ ok: false, error: "disabled" }, 404);
  const account = await sessionAccountOf(req);
  if (!account) return json({ ok: false, error: "no_session" }, 401);
  if (!(await allow("wishes", account))) return json({ ok: false, error: "rate_limited" }, 429);
  const body = (await req.json().catch(() => null)) as { word?: unknown; on?: unknown } | null;
  const word = typeof body?.word === "string" ? body.word.toUpperCase() : "";
  if (!isWord(word) || typeof body?.on !== "boolean") return json({ ok: false, error: "bad_request" }, 400);
  try {
    if ((await setWish(account, word, body.on)) === "full") return json({ ok: false, error: "full" }, 409);
    return json({ ok: true });
  } catch (err) {
    if (isMissingTable(err)) return json({ ok: false, error: "not_configured" }, 503);
    throw err;
  }
}
