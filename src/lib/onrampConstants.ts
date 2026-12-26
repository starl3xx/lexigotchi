/** Shared browser-safe constants and URL validator for Base funding / Coinbase Onramp. */
export const ONRAMP_ASSETS = ["USDC", "ETH"] as const;
export type OnrampAsset = (typeof ONRAMP_ASSETS)[number];
export const ONRAMP_PRESET_USD = [10, 25, 50, 100] as const;

/** Safe public fallback link when CDP Onramp API credentials are not configured on this deploy. */
export const COINBASE_FUND_FALLBACK_URL = "https://www.coinbase.com/buy-usdc";

export function isAllowedOnrampUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname === "pay.coinbase.com";
  } catch {
    return false;
  }
}
