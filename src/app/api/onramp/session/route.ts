import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { clientIp } from "@/lib/auth/clientIp";
import {
  COINBASE_FUND_FALLBACK_URL,
  ONRAMP_ASSETS,
  coinbaseFundFallbackUrl,
  createOnrampSession,
  onrampConfigured,
  type OnrampAsset,
} from "@/lib/onramp";
import { allow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VALID_ASSETS = new Set<string>(ONRAMP_ASSETS);

/** GET /api/onramp/session — safe capability probe for whether CDP Onramp is configured. */
export async function GET() {
  return NextResponse.json(
    { ok: true, configured: onrampConfigured(), fallbackUrl: COINBASE_FUND_FALLBACK_URL },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * POST /api/onramp/session — mints a single-use Coinbase Onramp URL for funding a wallet with
 * ETH or USDC on Base mainnet. Never logs wallet or IP addresses.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await allow("onramp", ip))) {
    return NextResponse.json(
      { ok: false, error: "rate_limited", fallbackUrl: COINBASE_FUND_FALLBACK_URL },
      { status: 429, headers: { "Cache-Control": "no-store" } },
    );
  }

  const body = (await req.json().catch(() => null)) as {
    address?: unknown;
    asset?: unknown;
    presetUsd?: unknown;
  } | null;

  const address = typeof body?.address === "string" ? body.address.trim() : "";
  if (!isAddress(address)) {
    return NextResponse.json(
      { ok: false, error: "invalid_address", fallbackUrl: COINBASE_FUND_FALLBACK_URL },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const rawAsset = typeof body?.asset === "string" ? body.asset.toUpperCase() : "USDC";
  const asset: OnrampAsset = VALID_ASSETS.has(rawAsset) ? (rawAsset as OnrampAsset) : "USDC";
  const fallbackUrl = coinbaseFundFallbackUrl(asset);
  const presetUsd = typeof body?.presetUsd === "number" && Number.isFinite(body.presetUsd) ? body.presetUsd : undefined;

  if (!onrampConfigured()) {
    return NextResponse.json(
      { ok: false, configured: false, error: "not_configured", fallbackUrl },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const res = await createOnrampSession({ address, asset, presetUsd, clientIp: ip });
  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: res.error, fallbackUrl },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { ok: true, url: res.url },
    { headers: { "Cache-Control": "no-store" } },
  );
}
