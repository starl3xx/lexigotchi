/**
 * The $WORD price read straight from Base MAINNET (decisions.md #78): the WORD/WETH pool's own
 * price (Uniswap v4, through its StateView lens) times Chainlink's ETH/USD. Real time, with no
 * third party between the pool and the price keeper.
 *
 * Why not GeckoTerminal alone: $WORD trades a handful of times a day, so its USD price moves mostly
 * with ETH. GeckoTerminal's token price is the pool's last TRADE price times the ETH price it saw at
 * that trade (measured 2026-11-28: its ETH was $1,645.71 while Chainlink read $1,638.87), so between
 * trades it lags every ETH move. The pool's ratio is current by definition, and Chainlink's ETH/USD
 * updates on a 0.15% move or every 20 minutes. GeckoTerminal stays as the cross-check and the pool
 * depth (lib/keeper/repeg.ts `readRepegPrice`).
 *
 * Server-side only (the mainnet client stamps our RPC origin). Whatever network the game runs on,
 * the price is mainnet's: the test build prices in test $WORD pegged to the real token.
 */
import { getMainnetClient } from "@/lib/onchain/mainnet";

/** $WORD on Base mainnet: the token, never a pool. */
export const WORD_TOKEN = "0x304e649e69979298BD1AEE63e175ADf07885fb4b" as const;
/** The deepest $WORD pool: WORD/WETH on Uniswap v4 (GeckoTerminal's top pool, ~$19.6K deep on 2026-11-28). */
export const WORD_WETH_POOL_ID = "0xc5db937916d2c6f96142a6886ba8b5b74e14949c9cc1080a676ab2a5eb1ea275" as const;
/** Uniswap v4's StateView on Base: reads a pool's slot0 by its id. */
export const V4_STATE_VIEW = "0xA3c0c9b65baD0b08107Aa264b0f3dB444b867A71" as const;
/** Chainlink ETH/USD on Base (8 decimals). */
export const ETH_USD_FEED = "0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70" as const;
/**
 * WORD (0x304e…) sorts below WETH (0x4200…0006), so it is the pool's currency0 and the pool's price
 * is WETH per WORD. Both have 18 decimals, so no decimal shift. A test pins this against
 * GeckoTerminal's own "base token price in quote token".
 */
export const WORD_IS_CURRENCY0 = true;
/** Chainlink's heartbeat on Base ETH/USD is 20 minutes; an answer older than an hour is a stopped feed. */
export const MAX_FEED_AGE_S = 60 * 60;

const stateViewAbi = [
  {
    type: "function",
    name: "getSlot0",
    stateMutability: "view",
    inputs: [{ name: "poolId", type: "bytes32" }],
    outputs: [
      { name: "sqrtPriceX96", type: "uint160" },
      { name: "tick", type: "int24" },
      { name: "protocolFee", type: "uint24" },
      { name: "lpFee", type: "uint24" },
    ],
  },
] as const;

const feedAbi = [
  {
    type: "function",
    name: "latestRoundData",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "roundId", type: "uint80" },
      { name: "answer", type: "int256" },
      { name: "startedAt", type: "uint256" },
      { name: "updatedAt", type: "uint256" },
      { name: "answeredInRound", type: "uint80" },
    ],
  },
] as const;

const Q96 = 2 ** 96;

/** WETH per WORD from a pool's sqrtPriceX96 (currency1 per currency0, inverted when WORD is currency1). */
export function wethPerWord(sqrtPriceX96: bigint, wordIsCurrency0 = WORD_IS_CURRENCY0): number {
  const root = Number(sqrtPriceX96) / Q96;
  const oneInZero = root * root;
  return wordIsCurrency0 ? oneInZero : 1 / oneInZero;
}

export interface OnchainWordPrice {
  priceUsd: number;
  wethPerWord: number;
  ethUsd: number;
  /** Chainlink's own update time (unix seconds). */
  feedUpdatedAt: number;
}

/**
 * The price from the two reads, or null when either is unusable: a zero or absurd pool price, a
 * non-positive or stale ETH answer. Pure, so every guard is tested without a chain.
 */
export function wordPriceFrom(a: { sqrtPriceX96: bigint; ethAnswer: bigint; feedUpdatedAt: bigint; nowS: number }): OnchainWordPrice | null {
  if (a.sqrtPriceX96 <= 0n || a.ethAnswer <= 0n) return null;
  const updated = Number(a.feedUpdatedAt);
  if (!Number.isFinite(updated) || a.nowS - updated > MAX_FEED_AGE_S) return null;
  const ratio = wethPerWord(a.sqrtPriceX96);
  const ethUsd = Number(a.ethAnswer) / 1e8;
  const priceUsd = ratio * ethUsd;
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return null;
  return { priceUsd, wethPerWord: ratio, ethUsd, feedUpdatedAt: updated };
}

/**
 * Read the pool and the feed on Base mainnet. Null on any failure: the keeper then moves nothing.
 *
 * `blockNumber` reads both as they were at that block (the bot's $WORD post asks whether a move has
 * held: lib/telegramWord.ts). Then `nowS` must be THAT block's time, or the feed's age is measured
 * from today and every past answer reads as a stopped feed. The keeper passes neither.
 */
export async function readOnchainWordPrice(nowS = Math.floor(Date.now() / 1000), blockNumber?: bigint): Promise<OnchainWordPrice | null> {
  try {
    const client = getMainnetClient();
    const at = blockNumber === undefined ? {} : { blockNumber };
    const [slot0, round] = await Promise.all([
      client.readContract({ address: V4_STATE_VIEW, abi: stateViewAbi, functionName: "getSlot0", args: [WORD_WETH_POOL_ID], ...at }),
      client.readContract({ address: ETH_USD_FEED, abi: feedAbi, functionName: "latestRoundData", ...at }),
    ]);
    return wordPriceFrom({ sqrtPriceX96: slot0[0], ethAnswer: round[1], feedUpdatedAt: round[3], nowS });
  } catch (err) {
    console.warn(`[oracle] onchain $WORD price failed: ${(err as Error).message?.slice(0, 160)}`);
    return null;
  }
}
