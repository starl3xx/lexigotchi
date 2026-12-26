/**
 * Coinbase Developer Platform (CDP) Onramp v2 session helper for buying ETH or USDC on Base.
 *
 * Uses Node's built-in `crypto` to sign short-lived CDP JWTs (both Ed25519 `EdDSA` and legacy
 * ECDSA P-256 `ES256` keys) so we add zero third-party SDK dependencies. When `CDP_API_KEY_ID`
 * and `CDP_API_KEY_SECRET` are unset, `onrampConfigured()` returns false and the UI degrades
 * cleanly to Coinbase's public Base funding link.
 */
import { createPrivateKey, randomBytes, sign } from "node:crypto";
import { isAddress } from "viem";
import { SITE_URL } from "./site";
import {
  COINBASE_FUND_FALLBACK_URL,
  COINBASE_FUND_FALLBACK_URLS,
  ONRAMP_ASSETS,
  ONRAMP_PRESET_USD,
  coinbaseFundFallbackUrl,
  isAllowedOnrampUrl,
  type OnrampAsset,
} from "./onrampConstants";

export {
  COINBASE_FUND_FALLBACK_URL,
  COINBASE_FUND_FALLBACK_URLS,
  ONRAMP_ASSETS,
  ONRAMP_PRESET_USD,
  coinbaseFundFallbackUrl,
  isAllowedOnrampUrl,
  type OnrampAsset,
};
export const ONRAMP_HOST = "api.cdp.coinbase.com";
export const ONRAMP_PATH = "/platform/v2/onramp/sessions";

const ED25519_PKCS8_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

export function onrampConfigured(): boolean {
  return Boolean(process.env.CDP_API_KEY_ID?.trim() && process.env.CDP_API_KEY_SECRET?.trim());
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

/**
 * Normalize a CDP secret from Vercel env (which may escape newlines as `\\n` for PEM EC keys,
 * or store a 64-byte / 32-byte base64 Ed25519 secret).
 */
function parseCdpSigningKey(rawSecret: string): { alg: "ES256" | "EdDSA"; key: ReturnType<typeof createPrivateKey> } {
  const normalized = rawSecret.trim().replace(/\\n/g, "\n");
  if (normalized.includes("BEGIN ")) {
    return { alg: "ES256", key: createPrivateKey(normalized) };
  }
  const raw = Buffer.from(normalized, "base64");
  // CDP Ed25519 keys are 64 bytes (32-byte seed + 32-byte pubkey) or a bare 32-byte seed.
  if (raw.length === 64 || raw.length === 32) {
    const seed = raw.subarray(0, 32);
    const der = Buffer.concat([ED25519_PKCS8_PREFIX, seed]);
    return { alg: "EdDSA", key: createPrivateKey({ key: der, format: "der", type: "pkcs8" }) };
  }
  throw new Error("Unsupported CDP API key secret format");
}

/** Build a short-lived (120 s) CDP REST API Bearer JWT bound to one method + host + path. */
export function buildCdpJwt(opts: {
  keyId: string;
  keySecret: string;
  method?: string;
  host?: string;
  path?: string;
  nowSec?: number;
}): string {
  const method = (opts.method ?? "POST").toUpperCase();
  const host = opts.host ?? ONRAMP_HOST;
  const path = opts.path ?? ONRAMP_PATH;
  const now = opts.nowSec ?? Math.floor(Date.now() / 1000);
  const { alg, key } = parseCdpSigningKey(opts.keySecret);

  const header = {
    alg,
    typ: "JWT",
    kid: opts.keyId.trim(),
    nonce: randomBytes(16).toString("hex"),
  };
  const payload = {
    sub: opts.keyId.trim(),
    iss: "cdp",
    nbf: now,
    exp: now + 120,
    uris: [`${method} ${host}${path}`],
  };

  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const sig =
    alg === "EdDSA"
      ? sign(null, Buffer.from(signingInput), key)
      : sign("sha256", Buffer.from(signingInput), { key, dsaEncoding: "ieee-p1363" });
  return `${signingInput}.${b64url(sig)}`;
}

/** Request a single-use Coinbase Onramp URL for funding a wallet on Base mainnet. */
export async function createOnrampSession(opts: {
  address: string;
  asset: OnrampAsset;
  presetUsd?: number;
  clientIp?: string;
}): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const keyId = process.env.CDP_API_KEY_ID?.trim();
  const keySecret = process.env.CDP_API_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return { ok: false, error: "not_configured" };
  if (!isAddress(opts.address)) return { ok: false, error: "invalid_address" };

  let jwt: string;
  try {
    jwt = buildCdpJwt({ keyId, keySecret });
  } catch {
    return { ok: false, error: "invalid_key" };
  }
  const body: Record<string, string> = {
    destinationAddress: opts.address,
    destinationNetwork: "base",
    purchaseCurrency: opts.asset,
    redirectUrl: `${SITE_URL}/play`,
  };
  if (opts.presetUsd && Number.isFinite(opts.presetUsd) && opts.presetUsd >= 5 && opts.presetUsd <= 500) {
    body.paymentCurrency = "USD";
    body.paymentAmount = opts.presetUsd.toFixed(2);
  }
  if (opts.clientIp && opts.clientIp !== "unknown" && !opts.clientIp.startsWith("127.") && opts.clientIp !== "::1") {
    body.clientIp = opts.clientIp;
  }

  try {
    const res = await fetch(`https://${ONRAMP_HOST}${ONRAMP_PATH}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${jwt}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, error: `cdp_${res.status}` };
    const data = (await res.json().catch(() => null)) as { session?: { onrampUrl?: string } } | null;
    const url = data?.session?.onrampUrl;
    if (!url || !isAllowedOnrampUrl(url)) return { ok: false, error: "invalid_session_url" };
    return { ok: true, url };
  } catch {
    return { ok: false, error: "upstream_failed" };
  }
}
