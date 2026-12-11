/**
 * POST /api/faucet/gas: a little test ETH for gas, sent by the server (decisions.md #134; the
 * owner, 2026-12-11). Base Sepolia only: on mainnet there is no drip, and this answers 404.
 *
 * Body: `{ wallet }`, the wallet to send to. Needs a Farcaster sign-in (Quick Auth in a Farcaster
 * host, or the web's Sign in with Farcaster): one drip per Farcaster account a week, at most
 * `GAS_DRIP_DAILY_CAP` a day in all (lib/onchain/gasDripHold). Only a wallet that reads as holding
 * less than `GAS_DRIP_LOW_WEI` gets one; a failed read refuses (unknown is not "empty"). The wallet
 * needn't be one the account verified: the Farcaster app's own wallet may not be among its verified
 * addresses, and the weekly hold per account is what bounds the drip.
 *
 * Answers: `{ ok: true, status: "sent" | "pending", txHash }`, or `{ ok: false, error }` with
 * `farcaster_required` (401), `bad_wallet` (400), `has_gas` / `used` (409), `rate_limited` /
 * `drip_cap` (429), `drip_empty` / `try_again` / `wallet_refuses` / `unconfirmed` (503). One drip is
 * sent at a time (a Redis lock), and a send that may have gone out is never repeated.
 */
import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { NETWORK } from "@/lib/onchain/network";
import { getPublicClient } from "@/lib/onchain/reads";
import { relayerConfigured, relayGasDrip } from "@/lib/onchain/relayer";
import { holdGasDrip, lockGasDrip, releaseGasDrip, unlockGasDrip } from "@/lib/onchain/gasDripHold";
import { GAS_DRIP_LOW_WEI, GAS_DRIP_NOTHING_SENT } from "@/lib/onchain/gasDrip";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
/** Half the drip lock's life (GAS_DRIP_LOCK_SECONDS), so a request never outlives its lock. */
export const maxDuration = 60;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  if (!NETWORK.isTestnet) return json({ ok: false, error: "no_faucet" }, 404);
  if (!relayerConfigured()) return json({ ok: false, error: "try_again" }, 503);
  if (!(await allow("gas-drip-ip", clientIp(req)))) return json({ ok: false, error: "rate_limited" }, 429);

  const fid = await getAuthedFid(req).catch(() => null);
  if (!fid || fid <= 0) return json({ ok: false, error: "farcaster_required" }, 401);

  const body = (await req.json().catch(() => null)) as { wallet?: string } | null;
  const raw = body?.wallet;
  if (!raw || !isAddress(raw)) return json({ ok: false, error: "bad_wallet" }, 400);
  const wallet = getAddress(raw);

  let balance: bigint;
  try {
    balance = await getPublicClient().getBalance({ address: wallet });
  } catch {
    return json({ ok: false, error: "try_again" }, 503);
  }
  if (balance >= GAS_DRIP_LOW_WEI) return json({ ok: false, error: "has_gas" }, 409);

  const hold = await holdGasDrip(NETWORK.id, fid);
  if (hold === "taken") return json({ ok: false, error: "used" }, 409);
  if (hold === "full") return json({ ok: false, error: "drip_cap" }, 429);
  if (hold === "unavailable") return json({ ok: false, error: "try_again" }, 503);

  // One drip at a time, so the reserve check can't be passed twice at once (Bugbot on #605).
  const lock = await lockGasDrip(NETWORK.id);
  if (typeof lock === "string") {
    await releaseGasDrip(NETWORK.id, fid);
    return json({ ok: false, error: "try_again" }, 503);
  }

  const sent = await relayGasDrip(wallet);
  if (sent.kind === "sent" || sent.kind === "reverted") await unlockGasDrip(NETWORK.id, lock.token);
  if (sent.kind === "sent" || sent.kind === "pending") {
    // A pending drip keeps the lock until it expires; the next one also counts the relayer's
    // pending sends against the reserve (relayGasDrip).
    return json({ ok: true, status: sent.kind, txHash: sent.txHash });
  }
  if (sent.kind === "unavailable" && GAS_DRIP_NOTHING_SENT.has(sent.reason)) {
    // Nothing went out: give the hold back so the account can ask again.
    await Promise.all([releaseGasDrip(NETWORK.id, fid), unlockGasDrip(NETWORK.id, lock.token)]);
    const error = sent.reason === "drip_empty" || sent.reason === "wallet_refuses" ? sent.reason : "try_again";
    return json({ ok: false, error }, 503);
  }
  if (sent.kind === "unavailable") {
    // The send failed in a way that may still have sent the ETH: keep the hold and the lock, and
    // never send again on this request.
    console.error("[faucet/gas] the drip may have gone out:", sent.reason);
    return json({ ok: false, error: "unconfirmed" }, 503);
  }
  // Broadcast and reverted: the ETH never moved, but the send was spent. Keep the hold, so a
  // recipient that refuses can't make the relayer pay again and again.
  console.error("[faucet/gas] the drip reverted:", sent.txHash);
  return json({ ok: false, error: "wallet_refuses" }, 503);
}
