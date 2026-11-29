import { NextResponse } from "next/server";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { accountsOfStrict, giftedFacesOf } from "@/lib/db/gifts";
import { parseWallets } from "@/lib/sceneSaves";

/**
 * The card faces given to a player as gifts (decisions.md #77, part 4; lib/db/gifts).
 *
 * GET `?wallets=a,b` — the faces given to those wallets' profiles. Public, like saved faces: a face
 * is for showing. `{ ok: true, faces }`; no table yet is none. A failed read is a 503: the game then
 * treats what the player has as unknown, so a saved gifted face keeps showing (never "you don't
 * have it" from a read that failed).
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: Request) {
  if (!(await allow("inbox-read", clientIp(req)))) return json({ ok: false, error: "rate_limited" }, 429);
  const wallets = parseWallets(new URL(req.url).searchParams.get("wallets"));
  if (!wallets) return json({ ok: false, error: "bad_wallets" }, 400);
  if (!process.env.DATABASE_URL) return json({ ok: true, faces: [] });
  try {
    // every wallet and its account: a gift is kept under the account a wallet had when it was sent
    const accounts = await accountsOfStrict(wallets);
    const faces = await giftedFacesOf([...accounts, ...wallets]);
    return json({ ok: true, faces: [...faces].sort() });
  } catch {
    return json({ ok: false, error: "try_again" }, 503);
  }
}
