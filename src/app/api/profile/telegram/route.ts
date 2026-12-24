import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { clientIp } from "@/lib/auth/clientIp";
import { invalidateCollectorCache } from "@/lib/wordmarksServer";
import { allow } from "@/lib/ratelimit";
import { sessionAccountOf } from "@/lib/profile/account";
import { profilesEnabled } from "@/lib/profile/session";
import { isMissingTable } from "@/lib/db/profiles";
import { createTelegramCode, telegramLinkOf, unlinkTelegram } from "@/lib/db/telegramLinks";
import { saveTelegramTag, telegramTagOf } from "@/lib/db/reminderPrefs";
import { botUsername, telegramConfigured } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

/** What the profile's Telegram card reads. */
export interface TelegramLinkState {
  ok: true;
  /**
   * The Telegram account linked to this profile: its name there (no "@"), or null. `tagged`: may
   * the bot tag them where it names them in the beta group (decisions.md #91, #116); null when it couldn't be
   * read, which the card never shows as either. `linkedAt`: when, so the card can tell a link it just
   * made from an older one (Bugbot on #665).
   */
  linked: { name: string; tagged: boolean | null; linkedAt: string } | null;
}

/** The link's state, with its tag choice. Throws when the link can't be read; a tag choice that can't be read is null. */
async function stateOf(account: string): Promise<TelegramLinkState> {
  const link = await telegramLinkOf(account);
  if (!link) return { ok: true, linked: null };
  const tagged = await telegramTagOf(account).catch((err) => {
    console.error("[profile/telegram] the tag choice couldn’t be read:", String((err as Error)?.message ?? err).slice(0, 160));
    return null;
  });
  return { ok: true, linked: { name: link.name, tagged, linkedAt: link.linkedAt.toISOString() } };
}

/**
 * A profile's Telegram account, for the profile's own Telegram card. Every method needs the
 * profile's session (lib/profile/session.ts) and acts on the session wallet's ACCOUNT, as every
 * profile route does. Dark (404) while profiles or the bot aren't set up here.
 *
 * - GET → `{ linked: { name, tagged, linkedAt } | null }`.
 * - POST → `{ url, madeAt, expiresAt }`: a `t.me/<bot>?start=<code>` link carrying a single-use
 *   code (`madeAt` only while nothing is linked: linking again turns nothing on). The player opens
 *   it and presses Start; the bot links whoever does (lib/telegramLink). The code is the proof, so
 *   it is made only here, under the session, and never returned by GET.
 * - PUT `{ tagged: false }` → the bot's /leaderboard stops tagging them (true turns it back on), and
 *   answers the state again. Kept with the reminder choices (lib/db/reminderPrefs, migration 0018).
 * - DELETE → unlinks.
 *
 * Before migration 0020 runs, GET says nobody is linked and POST answers not_configured.
 */
function dark() {
  return !profilesEnabled() || !telegramConfigured();
}

export async function GET(req: Request) {
  if (dark()) return NextResponse.json({ ok: false, error: "disabled" }, { status: 404 });
  const account = await sessionAccountOf(req);
  if (!account) return NextResponse.json({ ok: false, error: "no_session" }, { status: 401 });
  return NextResponse.json((await stateOf(account)) satisfies TelegramLinkState, { headers: NO_STORE });
}

export async function PUT(req: Request) {
  if (dark()) return NextResponse.json({ ok: false, error: "disabled" }, { status: 404 });
  const account = await sessionAccountOf(req);
  if (!account) return NextResponse.json({ ok: false, error: "no_session" }, { status: 401 });
  if (!(await allow("profile", clientIp(req)))) return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  const body = (await req.json().catch(() => null)) as { tagged?: unknown } | null;
  if (typeof body?.tagged !== "boolean") return NextResponse.json({ ok: false, error: "bad_tagged" }, { status: 400 });
  try {
    await saveTelegramTag(account, body.tagged);
    return NextResponse.json((await stateOf(account)) satisfies TelegramLinkState, { headers: NO_STORE });
  } catch (err) {
    if (isMissingTable(err)) return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
    console.error("[profile/telegram] the tag choice couldn’t be saved:", String((err as Error)?.message ?? err).slice(0, 160));
    return NextResponse.json({ ok: false, error: "server_error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (dark()) return NextResponse.json({ ok: false, error: "disabled" }, { status: 404 });
  const account = await sessionAccountOf(req);
  if (!account) return NextResponse.json({ ok: false, error: "no_session" }, { status: 401 });
  if (!(await allow("profile", clientIp(req)))) return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  try {
    const already = await telegramLinkOf(account);
    const { code, madeAt, expiresAt } = await createTelegramCode(account);
    return NextResponse.json({ ok: true, url: `https://t.me/${botUsername()}?start=${code}`, ...(already ? {} : { madeAt: madeAt.toISOString() }), expiresAt: expiresAt.toISOString() }, { headers: NO_STORE });
  } catch (err) {
    if (isMissingTable(err)) return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
    throw err;
  }
}

export async function DELETE(req: Request) {
  if (dark()) return NextResponse.json({ ok: false, error: "disabled" }, { status: 404 });
  const account = await sessionAccountOf(req);
  if (!account) return NextResponse.json({ ok: false, error: "no_session" }, { status: 401 });
  if (!(await allow("profile", clientIp(req)))) return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  try {
    await unlinkTelegram(account);
    invalidateCollectorCache();
    try {
      revalidatePath("/c/[address]", "page");
    } catch {
      /* ignore outside request context */
    }
    return NextResponse.json({ ok: true, linked: null } satisfies TelegramLinkState, { headers: NO_STORE });
  } catch (err) {
    if (isMissingTable(err)) return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
    throw err;
  }
}
