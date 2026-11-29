import { NextResponse } from "next/server";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { accountOf } from "@/lib/db/walletLinks";
import { prefsOf } from "@/lib/db/reminderPrefs";
import { readNotes } from "@/lib/db/gameNotes";
import { wantsKind } from "@/lib/notify/kinds";
import { ALL, notesForReader } from "@/lib/inbox/notes";

/**
 * The mailbox's notes (decisions.md #77, part 3; lib/inbox/notes.ts).
 *
 * GET `?wallet=0x…` — the notes of that wallet's account (its linked wallets are one account), and
 * the notes to everyone of a kind the account keeps on, newest first, from the last 30 days.
 *
 * Unsigned, like saved scenes and cases: a note says only what anyone could work out from the
 * chain, or what every player is told (lib/inbox/notes). Rate-limited by IP.
 *
 * `{ ok: true, notes }`, where no table yet (the migration hasn't run) is a true empty list: nothing
 * was ever kept. A failed read is `{ ok: false }` with 503, and the game says it couldn't read the
 * notes, never "no notes".
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: Request) {
  if (!(await allow("inbox-read", clientIp(req)))) return json({ ok: false, error: "rate_limited" }, 429);
  const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) return json({ ok: false, error: "bad_wallet" }, 400);
  if (!process.env.DATABASE_URL) return json({ ok: true, notes: [] });

  const account = await accountOf(wallet); // never throws: an unlinked wallet is its own account
  const rows = await readNotes([account, ALL]);
  if (rows === null) return json({ ok: false, error: "try_again" }, 503);
  if (rows === "missing") return json({ ok: true, notes: [] });
  // The reader's choices for a note to everyone. Unreadable choices: each kind's default.
  const choices = await prefsOf(account).then((p) => p.choices).catch(() => ({}));
  return json({ ok: true, notes: notesForReader(rows, (kind) => wantsKind(choices, kind)) });
}
