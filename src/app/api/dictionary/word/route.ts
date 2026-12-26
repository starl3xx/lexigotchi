import { NextResponse } from "next/server";
import { isWord } from "@/lib/dictionary";
import { rarityRank } from "@/lib/ranking";
import { publicSets } from "@/lib/sets/rules";
import { serving } from "@/lib/sets/server";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import type { WordAvailability } from "@/lib/wordAvailability";
import { readWordAvailability } from "@/lib/wordAvailabilityServer";

export const runtime = "nodejs";
// The answer follows the sets (a release turns "held" into "offered"): never cached.
export const dynamic = "force-dynamic";

/**
 * One word, as the server knows it: on offer (with its rank, and optional live availability when
 * requested with `?live=1`), held back for a set, or no word. A held word has a rank only once its
 * set's reveal has made it public (a word the game shows under its set's chip); a word of a set
 * nobody has seen has none.
 */
export type WordLookup =
  | { status: "offered"; rank: number; availability?: WordAvailability | null }
  | { status: "held"; rank?: number }
  | { status: "none" };

export type WordLookupPayload = ({ ok: true; word: string } & WordLookup) | { ok: false; error: "bad_word" | "rate_limited" | "try_again" };

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * GET /api/dictionary/word?w=CRANE
 *
 * What the browser can't tell without the whole word list, which it no longer has (decisions.md
 * #111): whether five typed letters are a word at all, or a word held back for a set ("X joins the
 * game in an upcoming themed set."), and a word's rank across the whole dictionary (the word view's
 * "the Nth rarest of 4,382"; 1 is the rarest, lib/ranking `rarityRank`). The game asks only of a
 * word it doesn't find among the words on offer, or for a rank.
 *
 * Says nothing more of a held word: not its set, not when it comes, and no rank unless its set's reveal
 * already shows it (lib/sets/rules `publicSets`, as the game is told). One word a request,
 * and a limit per address for a dictionary word, because the answers together are the list of what is
 * held back (slow to gather, never secret: the dictionary is public). The limit is its own, so word
 * views never use up the claims' (`proof`).
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const raw = (sp.get("w") ?? "").trim();
  const wantLive = sp.get("live") === "1";
  if (!/^[A-Za-z]{5}$/.test(raw)) {
    return NextResponse.json({ ok: false, error: "bad_word" } satisfies WordLookupPayload, { status: 400, headers: NO_STORE });
  }
  const word = raw.toUpperCase();
  if (!isWord(word)) return NextResponse.json({ ok: true, word, status: "none" } satisfies WordLookupPayload, { headers: NO_STORE });
  if (!(await allow("word", clientIp(req)))) {
    return NextResponse.json({ ok: false, error: "rate_limited" } satisfies WordLookupPayload, { status: 429, headers: NO_STORE });
  }
  const s = await serving().catch(() => null);
  // Unknown is not "offered": no answer while the sets can't be read.
  if (!s?.ok) return NextResponse.json({ ok: false, error: "try_again" } satisfies WordLookupPayload, { status: 503, headers: NO_STORE });
  const rank = rarityRank(word);
  if (s.held.has(word)) {
    const shown = s.book.known && publicSets(s.book.sets).some((p) => p.kind === "revealed" && p.words.some((x) => x.word === word));
    return NextResponse.json({ ok: true, word, status: "held", ...(shown && rank !== null ? { rank } : {}) } satisfies WordLookupPayload, { headers: NO_STORE });
  }
  if (rank === null) return NextResponse.json({ ok: false, error: "try_again" } satisfies WordLookupPayload, { status: 503, headers: NO_STORE });
  const availability = wantLive ? await readWordAvailability(word).catch(() => null) : undefined;
  return NextResponse.json(
    { ok: true, word, status: "offered", rank, ...(wantLive ? { availability } : {}) } satisfies WordLookupPayload,
    { headers: NO_STORE },
  );
}
