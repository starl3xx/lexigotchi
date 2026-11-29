import { NextResponse } from "next/server";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { accountsOfStrict, giftedFacesOf } from "@/lib/db/gifts";
import { walletsOfAccount } from "@/lib/db/walletLinks";
import { cosmeticsAddress } from "@/lib/onchain/addresses";
import { readGiftCosmeticScenes } from "@/lib/shop/onchainWardrobe";
import { parseWallets } from "@/lib/sceneSaves";

/**
 * The card faces given to a player as gifts (decisions.md #77, part 4; lib/db/gifts; and gift-only
 * ERC-1155 tokens in `Cosmetics`).
 *
 * GET `?wallets=a,b` — the faces given to those wallets' profiles (mailbox gifts plus any gift-only
 * `Cosmetics` ERC-1155 tokens held by linked wallets). Public, like saved faces: a face is for
 * showing. `{ ok: true, faces }`; no table yet is none. A failed DB or RPC read is a 503: the game
 * then treats what the player has as unknown, so a saved gifted face keeps showing (never "you
 * don't have it" from a read that failed). Works even when the Shop UI is hidden.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: Request) {
  if (!(await allow("inbox-read", clientIp(req)))) return json({ ok: false, error: "rate_limited" }, 429);
  const wallets = parseWallets(new URL(req.url).searchParams.get("wallets"));
  if (!wallets) return json({ ok: false, error: "bad_wallets" }, 400);
  const hasCosmetics = cosmeticsAddress() !== null;
  if (!process.env.DATABASE_URL && !hasCosmetics) return json({ ok: true, faces: [] });
  try {
    if (!process.env.DATABASE_URL) {
      const onchain = await readGiftCosmeticScenes(wallets);
      return json({ ok: true, faces: [...onchain].sort() });
    }
    // every wallet and its account: a gift is kept under the account a wallet had when it was sent
    const accounts = await accountsOfStrict(wallets);
    const allWallets = new Set(wallets);
    if (hasCosmetics) {
      for (const account of new Set(accounts)) {
        for (const w of await walletsOfAccount(account)) allWallets.add(w.toLowerCase());
      }
    }
    const [mailFaces, tokenFaces] = await Promise.all([
      giftedFacesOf([...accounts, ...wallets]),
      hasCosmetics ? readGiftCosmeticScenes([...allWallets]) : Promise.resolve(new Set<string>()),
    ]);
    return json({ ok: true, faces: [...new Set([...mailFaces, ...tokenFaces])].sort() });
  } catch {
    return json({ ok: false, error: "try_again" }, 503);
  }
}
