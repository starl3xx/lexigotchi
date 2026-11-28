/**
 * `GET /api/letter/{id}`: a letter's token metadata, what `Letters.uri` points at (decisions.md #73).
 * The id is what ERC-1155's `{id}` becomes (64 lowercase hex digits), or plain decimal digits. The
 * metadata is lib/letterMetadata; the one thing read here is the letter's supply cap, from the
 * chain, because a deployment's caps are its constructor's (the test build kept 2.5× until its
 * 2026-12-01 redeploy). Unreadable: 503, never a cap a marketplace would keep wrong.
 */
import { NextResponse } from "next/server";
import { addressOf, isSuiteDeployed } from "@/lib/onchain/addresses";
import { lettersAbi } from "@/lib/onchain/abis";
import { getPublicClient } from "@/lib/onchain/reads";
import { SITE_URL } from "@/lib/site";
import { CARD_LOOK } from "@/lib/showcase";
import { letterMetadata, parseLetterId } from "@/lib/letterMetadata";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OPEN = { "Access-Control-Allow-Origin": "*" };
const no = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { ...OPEN, "Cache-Control": status === 503 ? "no-store" : "public, s-maxage=60" } });

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = parseLetterId((await ctx.params).id);
  if (id === null) return no("not_a_letter", 404);
  if (!isSuiteDeployed()) return no("not_minted", 404);

  let cap: number;
  try {
    cap = Number(await getPublicClient().readContract({ address: addressOf("letters"), abi: lettersAbi, functionName: "cap", args: [BigInt(id % 26)] }));
  } catch {
    return no("try_again", 503);
  }
  // A letter's metadata changes only with a redeploy (its cap) or the game's drawing (the picture's
  // address carries CARD_LOOK): an hour at the edge, a day stale while it is fetched again.
  return NextResponse.json(letterMetadata(id, cap, SITE_URL, CARD_LOOK), {
    headers: { ...OPEN, "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
