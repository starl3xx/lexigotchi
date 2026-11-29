/**
 * DexScreener's $WORD price: the price keeper's SECOND cross-check (decisions.md #77), asked only
 * when GeckoTerminal can't answer (its free tier answers 429 to a busy address, and Vercel's
 * addresses are shared). Let's Have A Word's oracle reads DexScreener first for the same token.
 * Server-side; never cached here (the keeper asks once a run).
 */
import { WORD_TOKEN } from "./onchainWordPrice";

export const DEXSCREENER_URL = `https://api.dexscreener.com/latest/dex/tokens/${WORD_TOKEN}`;
const FETCH_TIMEOUT_MS = 5_000;

export interface CrossCheck {
  priceUsd: number;
  /** The pool's $WORD side in USD (the liquidity floor reads this). */
  reserveUsd: number | null;
  source: "geckoterminal" | "dexscreener";
}

const num = (v: unknown): number | null => {
  const n = typeof v === "string" || typeof v === "number" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Pure: the deepest Base pair whose base token is $WORD, as a cross-check, or null. */
export function parseDexScreener(json: unknown): CrossCheck | null {
  const pairs = (json as { pairs?: unknown[] })?.pairs;
  if (!Array.isArray(pairs)) return null;
  let best: { priceUsd: number; reserveUsd: number | null; depth: number } | null = null;
  for (const raw of pairs) {
    const p = raw as { chainId?: string; baseToken?: { address?: string }; priceUsd?: unknown; liquidity?: { usd?: unknown; base?: unknown } };
    if (p.chainId !== "base" || p.baseToken?.address?.toLowerCase() !== WORD_TOKEN.toLowerCase()) continue;
    const priceUsd = num(p.priceUsd);
    if (priceUsd === null) continue;
    const depth = num(p.liquidity?.usd) ?? 0;
    const baseTokens = num(p.liquidity?.base);
    if (!best || depth > best.depth) best = { priceUsd, reserveUsd: baseTokens === null ? null : baseTokens * priceUsd, depth };
  }
  return best ? { priceUsd: best.priceUsd, reserveUsd: best.reserveUsd, source: "dexscreener" } : null;
}

export async function fetchDexScreener(): Promise<CrossCheck | null> {
  try {
    const res = await fetch(DEXSCREENER_URL, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) return null;
    return parseDexScreener(await res.json());
  } catch {
    return null;
  }
}
