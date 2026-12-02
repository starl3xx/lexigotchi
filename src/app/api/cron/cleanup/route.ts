import { NextResponse } from "next/server";
import { deleteExpiredCodes } from "@/lib/db/cleanup";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Daily: delete the short-lived codes a day after they expire (lib/db/cleanup.ts says which, and
 * why the privacy policy depends on it).
 *
 * Its own route, not a keeper job: the keeper's jobs are the chain's, run one at a time on one key,
 * and this touches only the database. Auth mirrors the other crons: Vercel's
 * `Authorization: Bearer ${CRON_SECRET}`, failing CLOSED in production when the secret is absent.
 * A table that couldn't be cleaned answers `null` in `deleted` and makes `ok` false, so the run
 * shows in the log; the next day's run tries again.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  } else if (process.env.NODE_ENV === "production") {
    console.error("[cron/cleanup] CRON_SECRET not set: refusing in production");
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 401 });
  }

  const deleted = await deleteExpiredCodes();
  const ok = Object.values(deleted).every((n) => n !== null);
  console.log("[cron/cleanup]", JSON.stringify(deleted));
  return NextResponse.json({ ok, deleted }, { status: ok ? 200 : 500 });
}
