import { NextResponse } from "next/server";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { accountOf } from "@/lib/db/walletLinks";
import { giftedFacesOf } from "@/lib/db/gifts";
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
    const accounts = [...new Set(await Promise.all(wallets.map((w) => accountOf(w))))];
    const faces = new Set<string>();
    for (const a of accounts) for (const f of await giftedFacesOf(a)) faces.add(f);
    return json({ ok: true, faces: [...faces].sort() });
  } catch {
    return json({ ok: false, error: "try_again" }, 503);
  }
}
