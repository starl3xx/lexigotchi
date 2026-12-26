import { NextResponse } from "next/server";
import { clientIp } from "@/lib/auth/clientIp";
import { allow } from "@/lib/ratelimit";
import { emailEnabled, normalizeEmail, sendEmail, waitlistConfirmEmail } from "@/lib/notify/email";
import { isWaitlistConfirmed } from "@/lib/db/waitlist";
import {
  parseWaitlistTopic,
  waitlistConfirmUrl,
  waitlistEmailHash,
  waitlistUnsubscribeUrl,
} from "@/lib/waitlist";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * POST /api/waitlist — pre-wallet collab-drop alert signup (double opt-in via Resend).
 *
 * Nothing is saved to Postgres until the owner clicks Confirm in their inbox. If the address is
 * already confirmed, returns `{ ok: true }` silently without re-sending or leaking subscription status.
 */
export async function POST(req: Request) {
  if (!emailEnabled()) return json({ ok: false, error: "disabled" }, 404);
  if (!(await allow("waitlist", clientIp(req)))) {
    return json({ ok: false, error: "rate_limited" }, 429);
  }

  let body: { email?: unknown; topic?: unknown };
  try {
    body = (await req.json()) as { email?: unknown; topic?: unknown };
  } catch {
    return json({ ok: false, error: "bad_body" }, 400);
  }

  const email = normalizeEmail(body.email);
  if (!email) return json({ ok: false, error: "bad_email" }, 400);
  const topic = parseWaitlistTopic(body.topic);
  if (!topic) return json({ ok: false, error: "bad_topic" }, 400);

  if (!(await allow("waitlist-email", waitlistEmailHash(email)))) {
    return json({ ok: false, error: "rate_limited" }, 429);
  }

  const confirmed = await isWaitlistConfirmed(topic, email);
  if (confirmed === null) {
    return json({ ok: false, error: "unavailable" }, 503);
  }
  if (confirmed) {
    return json({ ok: true });
  }

  const confirmUrl = waitlistConfirmUrl(topic, email);
  const unsubUrl = waitlistUnsubscribeUrl(topic, email);
  if (!confirmUrl || !unsubUrl) {
    return json({ ok: false, error: "unavailable" }, 503);
  }

  const sent = await sendEmail(waitlistConfirmEmail(email, confirmUrl, unsubUrl));
  if (!sent.ok) {
    return json({ ok: false, error: "send_failed" }, 503);
  }

  return json({ ok: true });
}
