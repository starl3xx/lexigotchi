import { NextResponse } from "next/server";
import { landingExamples } from "@/lib/sets/landingExamples";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The landing playground's quick picks: words on offer only. */
export interface ExamplesPayload {
  ok: true;
  quick: string[];
}

/**
 * GET /api/dictionary/examples (decisions.md #111): the landing playground's quick picks, for a page
 * that was made while the words on offer couldn't be read. The pool they come from stays on the
 * server (`lib/examplePool`; the owner, 2026-12-02: "Send the playground its picks from the
 * server"), so no example word is in the page's code. The same answer the page itself carries,
 * kept a minute (`landingExamples`).
 *
 * Can't be worked out: 503, and the playground offers no pick.
 */
export async function GET() {
  const slots = await landingExamples().catch(() => null);
  if (!slots) return NextResponse.json({ ok: false, error: "try_again" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const body: ExamplesPayload = { ok: true, quick: [...slots.quick] };
  return NextResponse.json(body, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" } });
}
