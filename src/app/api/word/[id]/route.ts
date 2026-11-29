/**
 * GET /api/word/{tokenId}: a word's token metadata, the JSON `Words.tokenURI` points to once the
 * owner sets the base URI to `<site>/api/word/` (lib/wordMetadata.ts; decisions.md, "Collab sets").
 *
 * - The id is the word's own (keccak256 of the word), so an id that is no dictionary word is 404.
 * - A word nobody holds is 404 too: `tokenURI` reverts for it on the chain, and there is no card.
 * - The chain's state decides the name, the picture, and the case and ascension traits. When the
 *   chain can't be read the answer is 503, never a guess a marketplace would keep.
 * - "Set" and "Collab" follow what any visitor may see: a draft set adds nothing here. If the sets
 *   can't be read the answer is 503 too. A marketplace keeps the first 200 it gets, whatever the
 *   cache header says, and a collab word served with its derived rarity and no Collab trait would
 *   stay that way there; an indexer asks again after a 503.
 * - The card's number is WAITED for (`cardNumberOf`), for the same reason: a first answer without
 *   it would be the one that is kept.
 *
 * (`/api/word` itself, with no id, is the $WORD token's numbers: another thing entirely.)
 */
import { NextResponse } from "next/server";
import { readWord } from "@/lib/onchain/wordFacts";
import { SITE_URL } from "@/lib/site";
import { wordMetadata } from "@/lib/wordMetadata";
import { afterResponse } from "@/lib/afterResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * The picture's warm-up (below) runs after the answer, inside this function's own time: a cold
 * 2048×2048 card takes several seconds on a laptop and more on Vercel, so the budget is the
 * picture route's own (Bugbot on #360: the default would end the warm-up mid-drawing).
 */
export const maxDuration = 60;

const OPEN = { "Access-Control-Allow-Origin": "*" };
const no = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { ...OPEN, "Cache-Control": status === 503 ? "no-store" : "public, s-maxage=60" } });

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  // The chain and the sets, read once for the metadata and the live card alike (lib/onchain/wordFacts).
  const read = await readWord((await ctx.params).id);
  if (!read.ok) return no(read.reason, read.reason === "try_again" ? 503 : 404);
  const body = wordMetadata(read.facts, SITE_URL);
  // Warm the picture: it takes seconds to draw at 2048×2048 (decisions.md #73), and a marketplace
  // asks for it right after this answer. Drawn now, the edge holds it by the time it is asked for.
  afterResponse(async () => {
    await fetch(body.image, { signal: AbortSignal.timeout(55_000) }).then((r) => r.arrayBuffer()).catch(() => undefined);
  });
  // A minute: the word's case and stage can change with any transaction, and the picture's
  // address inside changes with them.
  return NextResponse.json(body, { headers: { ...OPEN, "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
}
