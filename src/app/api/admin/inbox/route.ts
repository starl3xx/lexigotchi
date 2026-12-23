import { NextResponse } from "next/server";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { activeAccounts, deleteMailing, everyAccount, listedFaces, MailboxNotReady, sendToMailboxes, sentMailings } from "@/lib/db/gifts";
import { giftableFaces, isSendNoteId, mailingOf, mailingProblem, type GiftableFace, type SentMailing } from "@/lib/inbox/gifts";

/**
 * Send to every mailbox (decisions.md #77, part 4; lib/inbox/gifts, lib/db/gifts), from the
 * console's Broadcast tab. Gated on the server like Players and the Telegram composer
 * (lib/admin/serverAuth), and never cached.
 *
 * GET — what the tab shows before it offers to send: how many profiles are active now (the same
 * query the send uses), how many have ever connected, and the faces it can give.
 * POST `{ sendId, title, body, face, everyone?, confirm: "SEND" }` — a note to everyone, or (with a
 * face) a note and its face to every active profile, or with `everyone: true` to every
 * profile that has ever connected, in one transaction. The same `sendId` again keeps nothing.
 * POST `{ action: "delete", noteId, takeBack, confirm: "DELETE" }` — take one send out of every
 * mailbox (a typo, a mistake). A gift's faces stay given unless `takeBack`. Only the owner's sends,
 * never a reminder's.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

export interface MailboxBroadcastState {
  ok: true;
  /** The database is set up on this deployment. */
  configured: boolean;
  /** Profiles active in the last 30 days, or null when that couldn't be read. */
  active: number | null;
  /** Profiles that have ever connected, or null when that couldn't be read. */
  everyone: number | null;
  /** The faces the tab offers, or null when the Shop's list couldn't be read (no face can be given then). */
  faces: GiftableFace[] | null;
  /** What was sent on this build, newest first, to delete one; null when that couldn't be read. */
  sent: SentMailing[] | null;
}

export async function GET(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  if (!process.env.DATABASE_URL) return NextResponse.json({ ok: true, configured: false, active: null, everyone: null, faces: null, sent: null } satisfies MailboxBroadcastState, { headers: NO_STORE });
  const [active, everyone, listed, sent] = await Promise.all([
    activeAccounts().then((a) => a.length).catch(() => null),
    everyAccount().then((a) => a.length).catch(() => null),
    listedFaces().catch(() => null),
    sentMailings().catch(() => null),
  ]);
  return NextResponse.json({ ok: true, configured: true, active, everyone, faces: listed ? giftableFaces(listed) : null, sent } satisfies MailboxBroadcastState, { headers: NO_STORE });
}

export async function POST(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  const refuse = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });
  if (!process.env.DATABASE_URL) return refuse("The database isn’t set up on this deployment.", 503);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.action === "delete") return deleteOne(body, refuse);
  if (body?.confirm !== "SEND") return refuse("Type SEND to send.");
  // The faces the Shop lists now are read fresh: a face can't be given while it is for sale.
  const listed = await listedFaces().catch(() => null);
  if (!listed && body.face != null) return refuse("The Shop’s list couldn’t be read, so no face can be given right now. Try again.", 503);
  const problem = mailingProblem(body, listed ?? new Set());
  if (problem) return refuse(problem);
  try {
    const result = await sendToMailboxes(mailingOf(body as { sendId: string; title: string; body: string; face?: unknown; everyone?: unknown }));
    return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof MailboxNotReady) return refuse("The mailbox’s tables aren’t there yet: run migrations 0024 and 0025 first.", 503);
    console.error("[admin/inbox] the send failed:", String((err as { code?: string })?.code ?? (err as Error)?.name ?? "error").slice(0, 40));
    return refuse("The send failed, and nothing was sent (it is all or nothing). Try again.", 500);
  }
}

/** Take one send out of every mailbox (the POST with `action: "delete"`). */
async function deleteOne(body: Record<string, unknown>, refuse: (error: string, status?: number) => NextResponse) {
  if (body.confirm !== "DELETE") return refuse("Type delete to delete it.");
  if (!isSendNoteId(body.noteId)) return refuse("That isn’t one of your sends.");
  try {
    const result = await deleteMailing(body.noteId, { takeBack: body.takeBack === true });
    return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof MailboxNotReady) return refuse("The mailbox’s tables aren’t there yet: run migrations 0024 and 0025 first.", 503);
    console.error("[admin/inbox] the delete failed:", String((err as { code?: string })?.code ?? (err as Error)?.name ?? "error").slice(0, 40));
    return refuse("The delete failed, and nothing was deleted (it is all or nothing). Try again.", 500);
  }
}
