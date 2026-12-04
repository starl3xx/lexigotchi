/**
 * POST /api/care/free-snack: today's free snack voucher for a staker's PROFILE (Staking.feedWithSnack).
 *
 * Body: `{ wallet, staker }`. `wallet` is the one that will send the feed (the staker, or a caretaker
 * it named); `staker` stakes the first Word fed. One free snack per profile per UTC day (starl3xx:
 * "only one wallet per profile should get a free anything"): the snack is the STAKER's profile's,
 * whoever feeds, and only this server knows which wallets share a profile, so it names the profile.
 *
 * Only for a profile that proves it is one person, as the free daily letter does (decisions.md #119;
 * the owner, 2026-12-03): a Farcaster account, an X account older than 90 days, or a Coinbase-verified
 * wallet, found by the free letters' own `resolveFreeIdentity` for the STAKER's profile (a caretaker's
 * Farcaster sign-in counts only where it counts for that profile). Before it, every wallet was a
 * profile of its own and a free snack, so a player who kept each word in its own wallet woke every
 * word free (the fourteenth audit pass, `free-snack-sybil`). And one identity gets one snack a day,
 * however many profiles it vouches for (`lib/onchain/snackIdentity.ts`, held before signing).
 *
 * No sign-in is needed for the voucher itself: it names the caller, so it's useless to anyone else,
 * and it names the staker, so it feeds only that staker's Words (the contract checks both, and that
 * the caller may feed them). Asking for a stranger's voucher spends nothing. The game sends its
 * Farcaster token and profile session when it has them, for the Farcaster identity.
 *
 * Refused, in this order, and the app then feeds paid:
 * - `used_today` when the profile, or any of its wallets as a profile of its own, already used today's
 *   snack (a wallet that spent its snack and then joined this profile can't add a second). Checked
 *   first, because the game asks on every wake and the identity check costs lookups.
 * - the free letters' refusals (`verification_required`, `x_too_young`, `farcaster_wallet_unverified`,
 *   and `verification_unavailable` when Coinbase couldn't be asked: unknown is not no).
 * - `used_today` when the identity already took today's snack for another profile.
 * - `try_again` on a database or Redis error: read as unlinked, a wallet would be a profile of its
 *   own, and an identity nobody could count could take a second snack.
 */
import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { addressOf, isSuiteDeployed } from "@/lib/onchain/addresses";
import { stakingAbi } from "@/lib/onchain/abis";
import { chainDay, freeSnackDigest } from "@/lib/onchain/digests";
import { signDigest } from "@/lib/onchain/signer";
import { getPublicClient, readChainTime } from "@/lib/onchain/reads";
import { accountWalletsStrict } from "@/lib/db/walletLinks";
import { resolveFreeIdentity } from "@/lib/onchain/freeIdentity";
import { holdSnackIdentity, peekSnackIdentity } from "@/lib/onchain/snackIdentity";
import { NETWORK } from "@/lib/onchain/network";

export type FreeSnackStatus = "available" | "used" | "unverified" | "unknown";

const UNVERIFIED_ERRORS = new Set(["verification_required", "x_too_young", "farcaster_wallet_unverified"]);

/**
 * GET /api/care/free-snack?wallet=0x…: read-only mirror of POST below, answering whether the
 * connected wallet's profile will receive today's free daily wake under the exact same onchain,
 * identity (`resolveFreeIdentity`), and Redis (`peekSnackIdentity`) rules as POST.
 * Never mutates Redis and never guesses `"available"` on any lookup/Redis failure (`"unknown"`).
 */
export async function GET(req: Request) {
  if (!(await allow("free-snack-ip", clientIp(req)))) {
    return NextResponse.json({ ok: true, status: "unknown" satisfies FreeSnackStatus }, { headers: { "Cache-Control": "no-store" } });
  }
  const u = new URL(req.url);
  const wallet = u.searchParams.get("wallet") ?? "";
  if (!isAddress(wallet)) {
    return NextResponse.json({ ok: false, error: "bad_wallet" }, { status: 400 });
  }
  if (!isSuiteDeployed()) {
    return NextResponse.json({ ok: true, status: "available" satisfies FreeSnackStatus }, { headers: { "Cache-Control": "no-store" } });
  }

  let profile: string;
  let wallets: string[];
  try {
    ({ account: profile, wallets } = await accountWalletsStrict(wallet));
  } catch {
    return NextResponse.json({ ok: true, status: "unknown" satisfies FreeSnackStatus }, { headers: { "Cache-Control": "no-store" } });
  }

  const staking = addressOf("staking");
  const keys = [...new Set([profile, ...wallets])] as `0x${string}`[];
  let now: number;
  let toggle: boolean;
  let used: unknown[];
  try {
    [now, toggle, ...used] = await Promise.all([
      readChainTime(),
      getPublicClient().readContract({ address: staking, abi: stakingAbi, functionName: "freeDailySnack" }),
      ...keys.map((k) => getPublicClient().readContract({ address: staking, abi: stakingAbi, functionName: "freeSnackDayPlusOne", args: [k] })),
    ]);
  } catch {
    return NextResponse.json({ ok: true, status: "unknown" satisfies FreeSnackStatus }, { headers: { "Cache-Control": "no-store" } });
  }
  const today = chainDay(now);
  const profileLower = profile.toLowerCase();
  if (!toggle || used.some((v) => Number(v) === today + 1)) {
    return NextResponse.json(
      { ok: true, status: "used" satisfies FreeSnackStatus, profile: profileLower, day: today },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const who = await resolveFreeIdentity(req, wallet, "care/free-status", { profile: { account: profile, wallets }, bucket: "free-snack" });
  if (!who.ok) {
    const status: FreeSnackStatus = UNVERIFIED_ERRORS.has(who.error) ? "unverified" : "unknown";
    return NextResponse.json(
      { ok: true, status, profile: profileLower, day: today },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const hold = await peekSnackIdentity({ chainId: NETWORK.id, staking, day: today, key: who.key, profile });
  const status: FreeSnackStatus = hold === "ok" ? "available" : hold === "taken" ? "used" : "unknown";
  return NextResponse.json(
    { ok: true, status, profile: profileLower, day: today },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Seconds a voucher stays spendable (and never past the UTC day it names: the contract binds the day). */
const VOUCHER_TTL_SECONDS = 600;

export async function POST(req: Request) {
  // Keyed by IP first: the wallet below is the request's own word (Bugbot on #182).
  if (!(await allow("free-snack-ip", clientIp(req)))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as { wallet?: string; staker?: string } | null;
  const wallet = body?.wallet;
  const staker = body?.staker;
  if (!wallet || !isAddress(wallet) || !staker || !isAddress(staker)) {
    return NextResponse.json({ ok: false, error: "bad_wallet" }, { status: 400 });
  }
  if (!(await allow("free-snack", wallet.toLowerCase()))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }
  if (!isSuiteDeployed()) return NextResponse.json({ ok: false, error: "not_deployed" }, { status: 503 });

  let profile: string;
  let wallets: string[];
  try {
    ({ account: profile, wallets } = await accountWalletsStrict(staker));
  } catch (err) {
    console.error("[care/free] couldn't read the staker's profile:", String((err as Error)?.message ?? err).slice(0, 120));
    return NextResponse.json({ ok: false, error: "try_again" }, { status: 503 });
  }

  const staking = addressOf("staking");
  const keys = [...new Set([profile, ...wallets])] as `0x${string}`[];
  const [now, toggle, ...used] = await Promise.all([
    readChainTime(),
    getPublicClient().readContract({ address: staking, abi: stakingAbi, functionName: "freeDailySnack" }),
    ...keys.map((k) => getPublicClient().readContract({ address: staking, abi: stakingAbi, functionName: "freeSnackDayPlusOne", args: [k] })),
  ]);
  if (!toggle) return NextResponse.json({ ok: false, error: "no_free_snack" }, { status: 409 });
  const today = chainDay(now);
  if (used.some((u) => Number(u) === today + 1)) {
    return NextResponse.json({ ok: false, error: "used_today" }, { status: 409 });
  }

  // One person: the staker's profile proves an identity, as the free letters do.
  const who = await resolveFreeIdentity(req, staker, "care/free", { profile: { account: profile, wallets }, bucket: "free-snack" });
  if (!who.ok) return NextResponse.json({ ok: false, error: who.error }, { status: who.status });
  // One snack a day per identity, whatever profile it vouches for (lib/onchain/snackIdentity.ts).
  const hold = await holdSnackIdentity({ chainId: NETWORK.id, staking, day: today, key: who.key, profile });
  if (hold === "taken") return NextResponse.json({ ok: false, error: "used_today" }, { status: 409 });
  if (hold === "unavailable") return NextResponse.json({ ok: false, error: "try_again" }, { status: 503 });

  const deadline = BigInt(Math.min(now + VOUCHER_TTL_SECONDS, (today + 1) * 86_400 - 1));
  const sig = await signDigest(
    freeSnackDigest({
      staking,
      caller: getAddress(wallet),
      staker: getAddress(staker),
      profile: getAddress(profile),
      today,
      deadline,
    }),
  );
  return NextResponse.json(
    { ok: true, voucher: { staker: getAddress(staker), profile: getAddress(profile), deadline: deadline.toString(), sig } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
