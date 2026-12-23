/**
 * Server-only live data loaders for `/api/admin/finances`:
 * - `$WORD`'s live Clanker v4 swap fees on Base mainnet (public Clanker token fees API)
 * - Live ETH/USD and `$WORD`/USD prices + 24h `$WORD` volume (Base mainnet Chainlink + GeckoTerminal)
 * - Eventual Base mainnet USDC Shop studio revenue (`config/deployments.json`, never Sepolia MockUSDC)
 *
 * Never imported as a value by any client component — types live in `finances.ts`.
 * Every external read is time-capped and degrades to `null` / `"unread"` rather than crashing or
 * fabricating zero ("unknown is not no").
 */
import { formatUnits, getAbiItem, isAddress, type PublicClient } from "viem";
import mainnetDeployments from "../../../config/deployments.json";
import { shopAbi } from "@/lib/onchain/abis";
import { getLogsAdaptive } from "@/lib/onchain/logs";
import { getMainnetClient } from "@/lib/onchain/mainnet";
import { readOnchainWordPrice, WORD_TOKEN } from "@/lib/oracle/onchainWordPrice";
import { fetchWordPrice } from "@/lib/oracle/wordPrice";
import { shopTotals } from "@/lib/admin/shopStats";
import {
  WORD_CLANKER_FALLBACK_CONFIG,
  type ClankerClaimedRecipient,
  type ClankerRecentPayment,
  type ClankerRecipientShare,
  type ClankerUncollectedRecipient,
  type ClankerWordFees,
  type LiveFinancePrices,
  type MainnetShopRevenue,
} from "./finances";

export const CLANKER_WORD_FEES_URL = `https://www.clanker.world/api/tokens/${WORD_TOKEN.toLowerCase()}/fees`;
const WETH_BASE_PRICE_URL =
  "https://api.geckoterminal.com/api/v2/networks/base/tokens/0x4200000000000000000000000000000000000006";

const CACHE_TTL_MS = 60_000;
const FETCH_TIMEOUT_MS = 6_000;

function weiToNumber(raw: unknown, decimals = 18): number | null {
  if (typeof raw !== "string" && typeof raw !== "number" && typeof raw !== "bigint") return null;
  try {
    const str = typeof raw === "bigint" ? raw.toString() : String(raw).trim();
    if (!/^\d+$/.test(str)) return null;
    const n = Number(formatUnits(BigInt(str), decimals));
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch {
    return null;
  }
}

function posNum(v: unknown): number | null {
  const n = typeof v === "string" || typeof v === "number" ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Pure parser for Clanker's `/api/tokens/:address/fees` response. Returns `null` if the payload
 * lacks the core fee fields so callers treat a broken upstream response as unknown rather than $0.
 */
export function parseClankerFees(json: unknown): ClankerWordFees | null {
  if (!json || typeof json !== "object") return null;
  const root = json as Record<string, unknown>;
  const token = (root.token && typeof root.token === "object" ? root.token : null) as Record<string, unknown> | null;
  const cfg = (root.feeConfig && typeof root.feeConfig === "object" ? root.feeConfig : null) as Record<string, unknown> | null;
  const claimed = (root.claimed && typeof root.claimed === "object" ? root.claimed : null) as Record<string, unknown> | null;
  const uncollected = (root.uncollected && typeof root.uncollected === "object" ? root.uncollected : null) as Record<string, unknown> | null;
  if (!claimed || !uncollected) return null;

  const pairedDecimals = typeof token?.pairedTokenDecimals === "number" && token.pairedTokenDecimals > 0 ? token.pairedTokenDecimals : 18;
  const totalClaimedWeth = weiToNumber(claimed.total, pairedDecimals);
  const totalUncollectedWeth = weiToNumber(uncollected.totalPaired, pairedDecimals);
  const totalUncollectedWord = weiToNumber(uncollected.totalClanker, 18);
  if (totalClaimedWeth === null || totalUncollectedWeth === null || totalUncollectedWord === null) return null;

  // Deduplicate active recipients (Clanker v4 often assigns multiple reward slots to one address).
  const recipMap = new Map<string, { address: string; bps: number; slots: number }>();
  if (Array.isArray(cfg?.recipients)) {
    for (const r of cfg.recipients) {
      if (!r || typeof r !== "object") continue;
      const rec = r as Record<string, unknown>;
      const addr = typeof rec.address === "string" ? rec.address.trim() : "";
      const bps = posNum(rec.bps);
      if (!addr || bps === null) continue;
      const key = addr.toLowerCase();
      const prev = recipMap.get(key);
      if (prev) {
        prev.bps += bps;
        prev.slots += 1;
      } else {
        recipMap.set(key, { address: addr, bps, slots: 1 });
      }
    }
  }
  const recipients: ClankerRecipientShare[] = [...recipMap.values()].sort((a, b) => b.bps - a.bps);
  const activeSet = new Set(recipients.map((r) => r.address.toLowerCase()));

  const byRecipient: ClankerClaimedRecipient[] = [];
  if (claimed.byRecipient && typeof claimed.byRecipient === "object") {
    for (const [addr, rawAmt] of Object.entries(claimed.byRecipient as Record<string, unknown>)) {
      const weth = weiToNumber(rawAmt, pairedDecimals);
      if (weth === null) continue;
      byRecipient.push({ address: addr, weth, isActive: activeSet.has(addr.toLowerCase()) });
    }
    byRecipient.sort((a, b) => b.weth - a.weth);
  }
  const activeRecipientsWeth =
    activeSet.size > 0
      ? byRecipient.filter((r) => r.isActive).reduce((a, r) => a + r.weth, 0)
      : totalClaimedWeth;

  const perRecipient: ClankerUncollectedRecipient[] = [];
  if (uncollected.perRecipient && typeof uncollected.perRecipient === "object") {
    for (const [addr, rawObj] of Object.entries(uncollected.perRecipient as Record<string, unknown>)) {
      if (!rawObj || typeof rawObj !== "object") continue;
      const o = rawObj as Record<string, unknown>;
      const weth = weiToNumber(o.pairedFees, pairedDecimals) ?? 0;
      const word = weiToNumber(o.clankerFees, 18) ?? 0;
      perRecipient.push({ address: addr, weth, word });
    }
    perRecipient.sort((a, b) => b.weth - a.weth);
  }

  // Clanker reports fee rates in 1e6 pips (5000 = 0.50%, 1000 = 0.10% = 20% of 0.50% LP fee).
  const buyFeeRate = posNum(cfg?.buyFeeRate);
  const protocolFeeRate = posNum(cfg?.protocolFeeRate);
  const feeType = typeof cfg?.type === "string" ? cfg.type : WORD_CLANKER_FALLBACK_CONFIG.type;
  const baseFeePct = buyFeeRate !== null ? buyFeeRate / 10_000 : WORD_CLANKER_FALLBACK_CONFIG.baseFeePct;
  const protocolFeeSharePct =
    buyFeeRate !== null && buyFeeRate > 0 && protocolFeeRate !== null
      ? Math.round((protocolFeeRate / buyFeeRate) * 1000) / 10
      : WORD_CLANKER_FALLBACK_CONFIG.protocolFeeSharePct;
  const creatorSharePct = Math.max(0, Math.round((100 - protocolFeeSharePct) * 10) / 10);

  const sniper = (cfg?.sniperTax && typeof cfg.sniperTax === "object" ? cfg.sniperTax : null) as Record<string, unknown> | null;
  const sniperStartRaw = posNum(sniper?.startingFee);
  const sniperEndRaw = posNum(sniper?.endingFee);
  const sniperDecay = posNum(sniper?.secondsToDecay);

  const recentPayments: ClankerRecentPayment[] = [];
  const paymentsObj = (root.payments && typeof root.payments === "object" ? root.payments : null) as Record<string, unknown> | null;
  if (Array.isArray(paymentsObj?.recent)) {
    for (const p of paymentsObj.recent.slice(0, 20)) {
      if (!p || typeof p !== "object") continue;
      const row = p as Record<string, unknown>;
      const txHash = typeof row.txHash === "string" ? row.txHash : "";
      const time = typeof row.time === "string" ? row.time : "";
      const totalFeeWeth = weiToNumber(row.totalFee, pairedDecimals);
      const slotFeeWeth = weiToNumber(row.creatorFee, pairedDecimals);
      if (!txHash || !time || totalFeeWeth === null || slotFeeWeth === null) continue;
      recentPayments.push({ txHash, time, totalFeeWeth, slotFeeWeth });
    }
  }

  return {
    tokenAddress: typeof token?.address === "string" ? token.address : WORD_TOKEN,
    poolAddress: typeof token?.poolAddress === "string" ? token.poolAddress : null,
    deployedAt: typeof token?.deployedAt === "string" ? token.deployedAt : null,
    pairedSymbol: typeof token?.pairedTokenSymbol === "string" ? token.pairedTokenSymbol : "WETH",
    feeConfig: {
      type: feeType,
      baseFeePct,
      maxFeePct: feeType === "dynamic" ? WORD_CLANKER_FALLBACK_CONFIG.maxFeePct : null,
      protocolFeeSharePct,
      creatorSharePct,
      sniperStartPct: sniperStartRaw !== null ? Math.round((sniperStartRaw / 10_000) * 100) / 100 : null,
      sniperEndPct: sniperEndRaw !== null ? (sniperEndRaw <= 10 ? 0 : Math.round((sniperEndRaw / 10_000) * 100) / 100) : null,
      sniperDecaySeconds: sniperDecay,
      recipients,
    },
    claimed: {
      totalWeth: totalClaimedWeth,
      activeRecipientsWeth,
      claimCount: typeof claimed.claimCount === "number" ? claimed.claimCount : byRecipient.length,
      byRecipient,
    },
    uncollected: {
      totalWeth: totalUncollectedWeth,
      totalWord: totalUncollectedWord,
      perRecipient,
    },
    recentPayments,
  };
}

let clankerCache: { at: number; data: ClankerWordFees } | null = null;

export async function fetchClankerWordFees(fresh = false): Promise<ClankerWordFees | null> {
  const now = Date.now();
  if (!fresh && clankerCache && now - clankerCache.at < CACHE_TTL_MS) return clankerCache.data;
  try {
    const res = await fetch(CLANKER_WORD_FEES_URL, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (res.ok) {
      const parsed = parseClankerFees(await res.json());
      if (parsed) {
        const data = { ...parsed, readAt: now };
        clankerCache = { at: now, data };
        return data;
      }
    }
    console.error("[admin/finances] Clanker fees API returned status", res.status);
  } catch (err) {
    console.error("[admin/finances] Clanker fees fetch failed:", String((err as Error)?.message ?? err).slice(0, 160));
  }
  return clankerCache?.data ?? null;
}

let wethFallbackCache: { at: number; usd: number } | null = null;

async function fetchGeckoWethUsd(fresh = false): Promise<number | null> {
  const now = Date.now();
  if (!fresh && wethFallbackCache && now - wethFallbackCache.at < CACHE_TTL_MS) return wethFallbackCache.usd;
  try {
    const res = await fetch(WETH_BASE_PRICE_URL, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(5_000),
    });
    if (res.ok) {
      const json = (await res.json()) as { data?: { attributes?: { price_usd?: unknown } } };
      const usd = Number(json?.data?.attributes?.price_usd);
      if (Number.isFinite(usd) && usd > 0) {
        wethFallbackCache = { at: now, usd };
        return usd;
      }
    }
  } catch (err) {
    console.error("[admin/finances] GeckoTerminal WETH fallback failed:", String((err as Error)?.message ?? err).slice(0, 160));
  }
  return wethFallbackCache?.usd ?? null;
}

export async function fetchFinancePrices(fresh = false): Promise<LiveFinancePrices> {
  const [onchain, gecko] = await Promise.all([
    readOnchainWordPrice().catch(() => null),
    fetchWordPrice().catch(() => null),
  ]);

  let ethUsd: number | null = onchain?.ethUsd ?? null;
  let ethSource: LiveFinancePrices["ethSource"] = ethUsd !== null ? "chainlink" : null;
  if (ethUsd === null) {
    const fallback = await fetchGeckoWethUsd(fresh);
    if (fallback !== null) {
      ethUsd = fallback;
      ethSource = "geckoterminal";
    }
  }

  const wordUsd = onchain?.priceUsd ?? gecko?.priceUsd ?? null;
  const wordSource: LiveFinancePrices["wordSource"] = onchain
    ? "onchain"
    : gecko
      ? gecko.source
      : null;

  return {
    ethUsd,
    ethSource,
    wordUsd,
    wordSource,
    wordVolume24hUsd: gecko?.volume24hUsd ?? null,
  };
}

const PURCHASED = getAbiItem({ abi: shopAbi, name: "Purchased" });
let shopCache: { at: number; data: MainnetShopRevenue } | null = null;

/**
 * Reads Base MAINNET USDC Shop studio revenue from `config/deployments.json` — regardless of
 * whether the app is currently running on Base Sepolia. Testnet MockUSDC is never counted as USD.
 */
export async function readMainnetShopRevenue(fresh = false): Promise<MainnetShopRevenue> {
  const shopBlock = (mainnetDeployments as { shop?: { shop?: string | null; deployBlock?: number | null } }).shop;
  const rawAddr = shopBlock?.shop;
  if (!rawAddr || !isAddress(rawAddr)) {
    return {
      status: "not_deployed",
      network: "Base",
      shopAddress: null,
      revenueWallet: null,
      revenueBps: null,
      sales: 0,
      grossUsdc: "0",
      studioUsdc: "0",
    };
  }

  const now = Date.now();
  if (!fresh && shopCache && now - shopCache.at < CACHE_TTL_MS) return shopCache.data;

  const addr = rawAddr as `0x${string}`;
  const fromBlock = BigInt(shopBlock?.deployBlock ?? 0);

  try {
    const client = getMainnetClient();
    const [purchases, settings] = await Promise.all([
      getLogsAdaptive(client as unknown as PublicClient, { address: addr, event: PURCHASED, fromBlock }),
      client.multicall({
        allowFailure: false,
        contracts: [
          { address: addr, abi: shopAbi, functionName: "revenueWallet" },
          { address: addr, abi: shopAbi, functionName: "revenueBps" },
        ],
      }),
    ]);
    const totals = shopTotals(
      purchases.map((l) => ({
        itemId: Number(l.args.itemId),
        priceUsdc: l.args.priceUsdc!,
        toStudio: l.args.toStudio!,
        wordToPool: l.args.wordToPool!,
        deferredUsdc: l.args.deferredUsdc!,
      })),
      [],
    );
    const [revenueWallet, revenueBps] = settings as unknown as [string, number];
    const data: MainnetShopRevenue = {
      status: "live",
      network: "Base",
      shopAddress: addr,
      revenueWallet,
      revenueBps: Number(revenueBps),
      sales: totals.sales,
      grossUsdc: totals.grossUsdc.toString(),
      studioUsdc: totals.revenueUsdc.toString(),
    };
    shopCache = { at: now, data };
    return data;
  } catch (err) {
    console.error("[admin/finances] Mainnet Shop read failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return {
      status: "unread",
      network: "Base",
      shopAddress: addr,
      revenueWallet: null,
      revenueBps: null,
      sales: null,
      grossUsdc: null,
      studioUsdc: null,
    };
  }
}
