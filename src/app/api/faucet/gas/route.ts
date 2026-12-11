/**
 * POST /api/faucet/gas: a little test ETH for gas, sent by the server (decisions.md #134, #135; the
 * owner, 2026-12-11). Base Sepolia only: on mainnet there is no drip, and this answers 404.
 *
 * Body: `{ wallet }`, the wallet to send to. Two ways in, each with its own weekly hold and its own
 * day's count (lib/onchain/gasDripHold):
 * - **A Farcaster sign-in** (Quick Auth in a Farcaster host, or the web's Sign in with Farcaster):
 *   one drip per account a week, to any wallet. The wallet needn't be one the account verified:
 *   the Farcaster app's own wallet may not be among its verified addresses.
 * - **Otherwise, a wallet sign-in** (the profile session, `x-lexigotchi-session`; #135): one drip
 *   per wallet a week, only to the wallet that signed in, and only to one that has used Base
 *   mainnet (`hasUsedBase`), since wallets cost nothing to make. Its drips stop while the relayer
 *   still holds `GAS_DRIP_WALLET_FLOOR_WEI`, so they never use up what is kept for Farcaster.
 * A Farcaster sign-in is used whenever there is one, even when its week is used.
 *
 * Only a wallet that reads as holding less than `GAS_DRIP_LOW_WEI` gets one; a failed read refuses
 * (unknown is not "empty").
 *
 * Answers: `{ ok: true, status: "sent" | "pending", txHash }`, or `{ ok: false, error }` with
 * `sign_in_required` (401), `bad_wallet` (400), `wrong_wallet` / `no_base_history` (403),
 * `has_gas` / `used` / `wallet_used` (409), `rate_limited` / `drip_cap` (429), `drip_empty` /
 * `try_again` / `wallet_refuses` / `unconfirmed` (503). One drip is sent at a time (a Redis lock),
 * and a send that may have gone out is never repeated.
 */
import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { sessionAddress } from "@/lib/profile/session";
import { hasUsedBase } from "@/lib/onchain/mainnet";
import { NETWORK } from "@/lib/onchain/network";
import { getPublicClient } from "@/lib/onchain/reads";
import { GAS_DRIP_WALLET_FLOOR_WEI, relayerConfigured, relayGasDrip } from "@/lib/onchain/relayer";
import { holdGasDrip, lockGasDrip, releaseGasDrip, unlockGasDrip, type DripSubject } from "@/lib/onchain/gasDripHold";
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

  // Who asks: a Farcaster sign-in whenever there is one, else a wallet signed in on its own.
  const fid = await getAuthedFid(req).catch(() => null);
  const signedIn = fid && fid > 0 ? null : sessionAddress(req);
  if (!(fid && fid > 0) && !signedIn) return json({ ok: false, error: "sign_in_required" }, 401);

  const body = (await req.json().catch(() => null)) as { wallet?: string } | null;
  const raw = body?.wallet;
  if (!raw || !isAddress(raw)) return json({ ok: false, error: "bad_wallet" }, 400);
  const wallet = getAddress(raw);
  // A wallet sign-in sends only to the wallet that signed in (the session's address is lowercase).
  if (signedIn && signedIn !== wallet.toLowerCase()) return json({ ok: false, error: "wrong_wallet" }, 403);
  const subject: DripSubject = signedIn ? { kind: "wallet", wallet: signedIn } : { kind: "fid", fid: fid as number };

  let balance: bigint;
  try {
    balance = await getPublicClient().getBalance({ address: wallet });
  } catch {
    return json({ ok: false, error: "try_again" }, 503);
  }
  if (balance >= GAS_DRIP_LOW_WEI) return json({ ok: false, error: "has_gas" }, 409);

  // A wallet on its own must have used Base mainnet: a new wallet costs nothing, a mainnet
  // transaction or balance costs real ETH (decisions.md #135). A failed read refuses.
  if (subject.kind === "wallet") {
    let used: boolean;
    try {
      used = await hasUsedBase(wallet);
    } catch {
      return json({ ok: false, error: "try_again" }, 503);
    }
    if (!used) return json({ ok: false, error: "no_base_history" }, 403);
  }

  const hold = await holdGasDrip(NETWORK.id, subject);
  if (hold === "taken") return json({ ok: false, error: subject.kind === "fid" ? "used" : "wallet_used" }, 409);
  if (hold === "full") return json({ ok: false, error: "drip_cap" }, 429);
  if (hold === "unavailable") return json({ ok: false, error: "try_again" }, 503);

  // One drip at a time, so the reserve check can't be passed twice at once (Bugbot on #605).
  const lock = await lockGasDrip(NETWORK.id);
  if (typeof lock === "string") {
    await releaseGasDrip(NETWORK.id, subject);
    return json({ ok: false, error: "try_again" }, 503);
  }

  // A wallet's drip stops higher up, so it never spends what is kept for Farcaster testers.
  const sent = await relayGasDrip(wallet, subject.kind === "wallet" ? GAS_DRIP_WALLET_FLOOR_WEI : undefined);
  if (sent.kind === "sent" || sent.kind === "reverted") await unlockGasDrip(NETWORK.id, lock.token);
  if (sent.kind === "sent" || sent.kind === "pending") {
    // A pending drip keeps the lock until it expires; the next one also counts the relayer's
    // pending sends against the reserve (relayGasDrip).
    return json({ ok: true, status: sent.kind, txHash: sent.txHash });
  }
  if (sent.kind === "unavailable" && GAS_DRIP_NOTHING_SENT.has(sent.reason)) {
    // Nothing went out: give the hold back so the account can ask again.
    await Promise.all([releaseGasDrip(NETWORK.id, subject), unlockGasDrip(NETWORK.id, lock.token)]);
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
