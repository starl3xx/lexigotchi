import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { readLetterpressStatus } from "@/lib/letterpressServer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/letterpress/status?wallet=0x...
 * Live weekend Letterpress window, remaining Grail reserve, price, and (when a wallet is passed)
 * the player's profile usage in the current/next window.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const wallet = searchParams.get("wallet");
  if (wallet && !isAddress(wallet)) {
    return NextResponse.json({ ok: false, error: "bad_wallet" }, { status: 400 });
  }
  try {
    const status = await readLetterpressStatus(wallet);
    return NextResponse.json({ ok: true, ...status }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const e = err as { code?: string; name?: string } | null;
    console.error("[letterpress/status] failed:", String(e?.code ?? e?.name ?? "error").slice(0, 40));
    return NextResponse.json({ ok: false, error: "unread" }, { status: 503 });
  }
}
