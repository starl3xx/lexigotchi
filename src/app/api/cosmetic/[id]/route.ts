/**
 * `GET /api/cosmetic/{id}`: a Shop cosmetic's ERC-1155 token metadata (`Cosmetics.uri`).
 * Accepts ERC-1155's 64 lowercase hex digits or plain positive decimal digits. Returns 404 for
 * unknown ids, 503 (`no-store`) when the database or chain can't be read so marketplaces never
 * cache a wrong answer.
 */
import { NextResponse } from "next/server";
import { cosmeticsAbi, shopAbi } from "@/lib/onchain/abis";
import { cosmeticsAddress, shopAddress } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { getPublicClient } from "@/lib/onchain/reads";
import { itemMetadata } from "@/lib/db/shop";
import { SITE_URL } from "@/lib/site";
import { cosmeticMetadata, GIFT_COSMETICS, parseCosmeticId } from "@/lib/cosmeticMetadata";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OPEN = { "Access-Control-Allow-Origin": "*" };
const no = (error: string, status: number) =>
  NextResponse.json(
    { error },
    { status, headers: { ...OPEN, "Cache-Control": status === 503 ? "no-store" : "public, s-maxage=60" } },
  );

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = parseCosmeticId((await ctx.params).id);
  if (id === null) return no("not_a_cosmetic", 404);
  const shop = shopAddress();
  if (!shop) return no("not_deployed", 404);

  // Gift-only ERC-1155 cosmetics (minted via Cosmetics.mintGift, never listed in Shop):
  // stay 404 until at least one copy has been minted onchain so unminted surprises stay hidden.
  const gift = GIFT_COSMETICS.get(id);
  if (gift) {
    const cosmetics = cosmeticsAddress();
    if (!cosmetics) return no("not_a_cosmetic", 404);
    try {
      const minted = (await getPublicClient().readContract({
        address: cosmetics,
        abi: cosmeticsAbi,
        functionName: "totalSupply",
        args: [BigInt(id)],
      })) as bigint;
      if (minted <= 0n) return no("not_a_cosmetic", 404);
    } catch {
      return no("try_again", 503);
    }
    return NextResponse.json(cosmeticMetadata(id, gift, { kind: "gift" }, SITE_URL), {
      headers: { ...OPEN, "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    });
  }

  let metaMap;
  try {
    metaMap = await itemMetadata(NETWORK.id, shop);
  } catch {
    return no("try_again", 503);
  }
  const meta = metaMap.get(id);
  if (!meta) return no("not_a_cosmetic", 404);

  let maxSupply: number;
  try {
    const client = getPublicClient();
    const count = Number(await client.readContract({ address: shop, abi: shopAbi, functionName: "itemCount" }));
    if (id > count) return no("not_a_cosmetic", 404);
    const it = (await client.readContract({
      address: shop,
      abi: shopAbi,
      functionName: "item",
      args: [BigInt(id)],
    })) as { maxSupply: number };
    maxSupply = Number(it.maxSupply);
  } catch {
    return no("try_again", 503);
  }

  return NextResponse.json(cosmeticMetadata(id, meta, { kind: "shop", maxSupply }, SITE_URL), {
    headers: { ...OPEN, "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
