import { NextResponse } from "next/server";
import { releasedWords } from "@/lib/sets/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The words the game offers now, A to Z: the only list of dictionary words the browser is sent. */
export interface OfferedPayload {
  ok: true;
  words: string[];
}

/**
 * GET /api/dictionary/words (decisions.md #111): every word the game offers now, A to Z, and no
 * other word. A word held back in a set that hasn't unlocked is not in it, so no list, search,
 * word view, wishlist, or claim in the game can show one (the owner, 2026-12-02: "they shouldn't
 * even be viewable, let alone wishlist-able or claimable").
 *
 * The full dictionary is public (this repository), so comparing the two names the held words: the
 * owner chose that over showing them as unclaimed (#111). A set's name, its grouping, its
 * headliners, and its dates still never leave the server (`publicSets`).
 *
 * Can't be worked out (the sets or the chain can't be read): 503, never the full dictionary.
 * Public, and kept at the edge for ten seconds, as the sets are: a release shows soon after it lands.
 */
export async function GET() {
  const words = await releasedWords();
  if (!words) return NextResponse.json({ ok: false, error: "try_again" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const body: OfferedPayload = { ok: true, words };
  return NextResponse.json(body, { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=10" } });
}
