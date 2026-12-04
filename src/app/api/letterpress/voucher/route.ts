import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { letterpressAbi } from "@/lib/onchain/abis";
import { letterpressAddress } from "@/lib/onchain/addresses";
import { letterpressCommitDigest } from "@/lib/onchain/digests";
import { getPublicClient, readChainTime } from "@/lib/onchain/reads";
import { signDigest } from "@/lib/onchain/signer";
import { findPendingCommit, letterpressProfileKey } from "@/lib/letterpressServer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VOUCHER_TTL_SECONDS = 600;
const NO_STORE = { "Cache-Control": "no-store" };
const no = (error: string, status: number, more: Record<string, unknown> = {}) =>
  NextResponse.json({ ok: false, error, ...more }, { status, headers: NO_STORE });

/**
 * POST /api/letterpress/voucher
 * Body: `{ wallet: "0x..." }`
 *
 * Issues a single-use commit voucher binding `(buyer, profileKey, windowId, used, deadline)` so
 * linked wallets of one profile share the weekend cap (default 2 presses per 48h window).
 * Deadline is clamped to the earlier of `chainNow + 10m` and `closesAt` so a voucher never
 * straddles window close.
 */
export async function POST(req: Request) {
  if (!(await allow("record-add", clientIp(req)))) return no("rate_limited", 429);

  const press = letterpressAddress();
  if (!press) return no("not_deployed", 404);

  let walletRaw: unknown;
  try {
    walletRaw = (await req.json())?.wallet;
  } catch {
    /* handled below */
  }
  if (typeof walletRaw !== "string" || !isAddress(walletRaw)) return no("bad_wallet", 400);
  const buyer = getAddress(walletRaw);

  try {
    const { account, fid } = await letterpressProfileKey(buyer);
    if (!(await allow("record-add", `lp:${account}`))) return no("rate_limited", 429);

    const client = getPublicClient();
    const [win, paused, maxPerProfile, windowCap, remainingPool, priceWei, pendingPressesRaw, chainNow] =
      await Promise.all([
        client.readContract({ address: press, abi: letterpressAbi, functionName: "windowState" }),
        client.readContract({ address: press, abi: letterpressAbi, functionName: "paused" }),
        client.readContract({ address: press, abi: letterpressAbi, functionName: "maxPerProfile" }),
        client.readContract({ address: press, abi: letterpressAbi, functionName: "windowCap" }),
        client.readContract({ address: press, abi: letterpressAbi, functionName: "remainingPool" }),
        client.readContract({ address: press, abi: letterpressAbi, functionName: "pressPrice" }),
        client.readContract({ address: press, abi: letterpressAbi, functionName: "pendingPresses" }),
        readChainTime(),
      ]);

    const [open, winIdRaw, opensAtRaw, closesAtRaw] = win;
    const windowId = Number(winIdRaw);
    const closesAt = Number(closesAtRaw);
    if (paused || !open || windowId <= 0) {
      return no("window_closed", 409, { opensAt: Number(opensAtRaw), closesAt });
    }
    if (remainingPool === 0n) return no("pool_empty", 409);
    if (priceWei === 0n) return no("zero_price", 503);

    const pending = await findPendingCommit(press, buyer, Number(pendingPressesRaw));
    if (pending) return no("pending_commit", 409, { commitId: pending.commitId });

    const [usedRaw, countRaw] = await Promise.all([
      client.readContract({ address: press, abi: letterpressAbi, functionName: "windowUsed", args: [windowId, fid] }),
      client.readContract({ address: press, abi: letterpressAbi, functionName: "windowCount", args: [windowId] }),
    ]);
    const used = Number(usedRaw);
    const max = Number(maxPerProfile);
    if (max === 0 || used >= max) return no("allowance_used", 409, { used, maxPerProfile: max, closesAt });
    if (windowCap > 0 && Number(countRaw) >= Number(windowCap)) return no("window_sold_out", 409);

    const deadline = BigInt(Math.min(chainNow + VOUCHER_TTL_SECONDS, closesAt));
    if (deadline <= BigInt(chainNow)) return no("window_closed", 409, { closesAt });

    const digest = letterpressCommitDigest({
      letterpress: press,
      buyer,
      fid,
      windowId,
      used,
      deadline,
    });
    const signature = await signDigest(digest);

    return NextResponse.json(
      {
        ok: true,
        fid: fid.toString(),
        windowId,
        used,
        maxPerProfile: max,
        deadline: deadline.toString(),
        priceWei: priceWei.toString(),
        signature,
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    const e = err as { code?: string; name?: string } | null;
    console.error("[letterpress/voucher] failed:", String(e?.code ?? e?.name ?? "error").slice(0, 40));
    return no("try_again", 503);
  }
}
