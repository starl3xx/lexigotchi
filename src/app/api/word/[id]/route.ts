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
import { addressOf, isSuiteDeployed } from "@/lib/onchain/addresses";
import { wordsAbi } from "@/lib/onchain/abis";
import { getPublicClient } from "@/lib/onchain/reads";
import { cardNumberOf } from "@/lib/onchain/cardNumbers";
import { wordOfTokenId } from "@/lib/market/sales";
import { tierWith, NO_COLLAB, type CollabWords } from "@/lib/rarity";
import { collabLooksOf } from "@/lib/collabLook";
import { publicSets } from "@/lib/sets/rules";
import { SITE_URL } from "@/lib/site";
import { parseTokenId, wordMetadata } from "@/lib/wordMetadata";
import { afterResponse } from "@/lib/afterResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * The picture's warm-up (below) runs after the answer, inside this function's own time: a cold
 * 3000×3000 card takes 12 to 15 seconds on a laptop, more on a server, so the budget is the
 * picture route's own (Bugbot on #360: the default would end the warm-up mid-drawing).
 */
export const maxDuration = 60;

const OPEN = { "Access-Control-Allow-Origin": "*" };
const no = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { ...OPEN, "Cache-Control": status === 503 ? "no-store" : "public, s-maxage=60" } });

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = parseTokenId((await ctx.params).id);
  const word = id === null ? null : wordOfTokenId(id);
  if (id === null || !word) return no("not_a_word", 404);
  if (!isSuiteDeployed()) return no("not_minted", 404);

  const words = addressOf("words");
  let held: boolean;
  let level: number;
  let claimedAt: number;
  let upper: boolean[];
  try {
    const client = getPublicClient();
    // Two reads at once: the word's own state, and each letter's case (two shapes of answer).
    const [state, letters] = await Promise.all([
      client.multicall({
        allowFailure: false,
        contracts: [
          { address: words, abi: wordsAbi, functionName: "exists", args: [id] },
          { address: words, abi: wordsAbi, functionName: "prestigeLevel", args: [id] },
          // When this claim happened (0 for a word nobody holds; never reverts): the "Claimed" trait.
          { address: words, abi: wordsAbi, functionName: "claimedAt", args: [id] },
        ],
      }),
      client.multicall({
        // A word nobody holds has no escrow: its letters' reads may fail, and it is a 404 below.
        allowFailure: true,
        contracts: Array.from({ length: word.length }, (_, pos) => ({ address: words, abi: wordsAbi, functionName: "escrowLetter" as const, args: [id, pos] as const })),
      }),
    ]);
    held = Boolean(state[0]);
    level = Number(state[1]);
    claimedAt = Number(state[2]);
    if (held && !letters.every((l) => l.status === "success")) return no("try_again", 503);
    upper = letters.map((l) => (l.status === "success" ? Boolean((l.result as unknown as readonly [number, boolean])[1]) : false));
  } catch {
    return no("try_again", 503);
  }
  if (!held) return no("not_minted", 404);

  // What the sets say of it, as any visitor may be told. Unreadable: 503, never a rarity and
  // traits a marketplace would keep wrong. (No database configured: there are no sets, which
  // `loadSets` answers as known.)
  let setName: string | null = null;
  let collabPartner: string | null = null;
  let collabMark: string | null = null;
  let collab: CollabWords = NO_COLLAB;
  try {
    const { loadSets } = await import("@/lib/sets/server");
    const book = await loadSets();
    if (!book.known) return no("try_again", 503);
    // One lookup for the rarity, the trait, and the picture's address: what any visitor is told.
    const looks = collabLooksOf(publicSets(book.sets));
    collab = looks;
    const mine = book.sets.find((s) => s.status !== "draft" && s.words.some((w) => w.word === word));
    if (mine?.status === "released") setName = mine.name;
    const look = looks.get(word);
    if (look) {
      collabPartner = look.partner;
      collabMark = look.mark;
    }
  } catch {
    return no("try_again", 503);
  }

  const number = await cardNumberOf(word).catch(() => null);
  const body = wordMetadata({ word, upper, level, number, tier: tierWith(word, collab), setName, collabPartner, collabMark, claimedAt: claimedAt || null }, SITE_URL);
  // Warm the picture: it takes seconds to draw at 3000×3000 (decisions.md #73), and a marketplace
  // asks for it right after this answer. Drawn now, the edge holds it by the time it is asked for.
  afterResponse(async () => {
    await fetch(body.image, { signal: AbortSignal.timeout(55_000) }).then((r) => r.arrayBuffer()).catch(() => undefined);
  });
  // A minute: the word's case and stage can change with any transaction, and the picture's
  // address inside changes with them.
  return NextResponse.json(body, { headers: { ...OPEN, "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
}
