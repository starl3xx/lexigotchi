/** Shared browser-safe constants and URL validator for Base funding / Coinbase Onramp. */
export const ONRAMP_ASSETS = ["USDC", "ETH"] as const;
export type OnrampAsset = (typeof ONRAMP_ASSETS)[number];
export const ONRAMP_PRESET_USD = [10, 25, 50, 100] as const;

/** Safe public fallback links per asset when CDP Onramp API credentials are not configured. */
export const COINBASE_FUND_FALLBACK_URLS: Record<OnrampAsset, string> = {
  USDC: "https://www.coinbase.com/buy-usdc",
  ETH: "https://www.coinbase.com/how-to-buy/ethereum",
};

export const COINBASE_FUND_FALLBACK_URL = COINBASE_FUND_FALLBACK_URLS.USDC;

export function coinbaseFundFallbackUrl(asset: OnrampAsset = "USDC"): string {
  return COINBASE_FUND_FALLBACK_URLS[asset];
}

export function isAllowedOnrampUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname === "pay.coinbase.com";
  } catch {
    return false;
  }
}
