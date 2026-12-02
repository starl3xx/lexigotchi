import { NextResponse } from "next/server";
import { WORD_COUNT } from "@/lib/dictionary";
import { publicSets, type PublicSet } from "@/lib/sets/rules";
import { hasGate, loadSets, serving } from "@/lib/sets/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the game is told about reserved word sets. */
export interface SetsPayload {
  ok: true;
  /**
   * Draft sets as locked slots, revealed sets with their name and headliners (a themed set) or
   * their five words (a collab set), released sets with their words. A reserve is never in it.
   */
  sets: PublicSet[];
  /** How many words the game offers now: the dictionary less every word held back. A count only. Null: can't say right now. */
  released: number | null;
  /** The whole dictionary's size. */
  total: number;
  /** Does this network's Words enforce the first-day limit? (Until it does, a release opens to everyone at once.) */
  gate: boolean;
}

/**
 * GET /api/dictionary/sets: reserved word sets as ANY visitor may see them (decisions.md,
 * "Reserved word sets", and #97). Public, and cached at the edge for ten seconds.
 *
 * Everything about a SET goes through `publicSets` (lib/sets/rules.ts). Beside the sets there are
 * two counts, and NO list of the words held back (decisions.md #97, which reverses the "one
 * unlabeled list" of 2026-11-26): the dictionary is public, so a list of what is held, or of what is
 * offered, names every held word to everyone at once. The game learns that a word is held one word
 * at a time, when it asks for that word's proof (`/api/dictionary/proof`, limited per address).
 */
export async function GET() {
  // The chain's side first: asking it is what notices a release that has just landed (it marks the
  // set released and reads the sets again). So the sets shown must be the ones IT read, or one
  // answer could say "still revealed" beside a count that already lets the set's words go.
  const s = await serving().catch(() => null);
  // Without the chain's side the sets are still read for themselves: what a set is doesn't depend
  // on what the chain holds this minute. Can't read them at all: the game shows no sets rather
  // than wrong ones (unknown is never "none").
  const book = s?.ok && s.book.known ? s.book : await loadSets().catch(() => null);
  if (!book?.known) return NextResponse.json({ ok: false, error: "try_again" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  // The count needs the chain's side too (a word is offered only when both agree); without it, no count.
  const body: SetsPayload = {
    ok: true,
    sets: publicSets(book.sets),
    released: s?.ok ? WORD_COUNT - s.held.size : null,
    total: WORD_COUNT,
    gate: hasGate(),
  };
  // Kept only a few seconds: a release shows in the count and the sets soon after it lands.
  return NextResponse.json(body, { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=10" } });
}
