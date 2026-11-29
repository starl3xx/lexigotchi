/**
 * The beta group's post when $WORD moves (starl3xx, 2026-11-26: "$WORD price alerts (+10%, -10%,
 * huge buy, etc)"; 2026-11-29: "A... movement alerts first, big buys second", with every setting
 * in the console). `/api/cron/telegram-word` runs it every five minutes.
 *
 *   📈 $WORD moved
 *   -------------------
 *   $WORD is up 12% in the last 3 days. A pack in the game now costs 3.44M test $WORD (it was 3.85M).
 *
 * **The rule** (decisions.md #85): the bot remembers where $WORD stood when it last posted (the
 * "watch"). It posts when $WORD has moved `movePct` from there, the move has HELD for `holdMinutes`
 * (the reading that long ago was past the line too, on the same side), and fewer than `perDay`
 * posts went out in the last 24 hours. Each post moves the watch to the new level. A first run
 * only starts the watch.
 *
 * Why not "the change in the last 24 hours": a spike that is posted and then falls back shows a
 * day later as a fall of the same size, about a level that has stood still for a day. Measured
 * from the last post, the fall is posted when it happens, and never again. The words name the
 * true span ("in the last 3 days"). The hold is because the pool is about $20K deep: about $800
 * of buying moves $WORD 10%, and selling it straight back costs only the swap fees.
 *
 * **The words follow the house rules for bot posts** (docs/messaging.md, the owner's choice A):
 * a percent, never a dollar figure for $WORD, and never the word for what a thing costs in money;
 * a pack's cost in the game in (test) $WORD, which since decisions.md #78 follows $WORD, so the
 * post says what the move did in the game. A fact that couldn't be read is left out.
 *
 * $WORD's value is read straight from the pool on Base mainnet, times Chainlink's ETH/USD
 * (lib/oracle/onchainWordPrice): the same read the price keeper moves the game on.
 */
import { parseAbiItem } from "viem";
import { fmtWord } from "./wordAmount";
import { NETWORK } from "./onchain/network";
import { readOnchainWordPrice } from "./oracle/onchainWordPrice";
import { getMainnetClient } from "./onchain/mainnet";
import { blockAtTime } from "./onchain/blockAt";
import { getLogsAdaptive } from "./onchain/logs";
import { getPublicClient, toWholeWord } from "./onchain/reads";
import { addressOf } from "./onchain/addresses";
import { lettersAbi } from "./onchain/abis";
import { isChainBacked } from "./onchain/gameMode";
import { WORD_WETH_POOL_ID } from "./oracle/onchainWordPrice";

/** Where the console's settings are kept (`app_values`; lib/telegramWordSettings). */
export const SETTINGS_KEY = "telegram.word.settings";
/** Where the bot remembers $WORD at its last post (`app_values`). */
export const WATCH_KEY = "telegram.word.watch";
/** Where the bot remembers how far it has read the pool's buys (`app_values`). */
export const BUYS_KEY = "telegram.word.buys";

const DAY_S = 24 * 60 * 60;

/** What the bot remembers between runs. */
export interface WordWatch {
  /** $WORD in US dollars when it was remembered. */
  usd: number;
  /** When it was remembered, unix seconds. */
  at: number;
  /** A pack's cost in the game then, in whole (test) $WORD, or null when it couldn't be read. */
  pack: number | null;
  /** When the bot posted about $WORD, unix seconds: the last 24 hours' only. */
  posts: number[];
}

/** The watch from what is stored, or null when nothing usable is (a first run, or a broken value). */
export function watchOf(stored: unknown): WordWatch | null {
  const s = (stored && typeof stored === "object" ? stored : null) as Record<string, unknown> | null;
  if (!s) return null;
  const usd = s.usd;
  const at = s.at;
  if (typeof usd !== "number" || !Number.isFinite(usd) || usd <= 0) return null;
  if (typeof at !== "number" || !Number.isFinite(at) || at <= 0) return null;
  const pack = typeof s.pack === "number" && Number.isFinite(s.pack) && s.pack > 0 ? s.pack : null;
  const posts = Array.isArray(s.posts) ? s.posts.filter((p): p is number => typeof p === "number" && Number.isFinite(p)) : [];
  return { usd, at, pack, posts };
}

/** The posts of the 24 hours before `nowS`. */
export function postsInDay(watch: WordWatch, nowS: number): number[] {
  return watch.posts.filter((p) => p > nowS - DAY_S && p <= nowS);
}

export interface Move {
  /** Now against the watch: 0.12 is up 12%. */
  change: number;
  /** The reading `holdMinutes` ago against the watch, or null when none was taken. */
  heldChange: number | null;
  /** Past the line now, and it held. */
  due: boolean;
}

/**
 * Whether $WORD has moved enough to post, from the watch, the reading now, and the reading
 * `holdMinutes` ago (`held`: its value and its time; null when the hold is 0). A hold reaching back
 * before the watch began can't have held since the last post, so it isn't due yet.
 */
export function moveOf(watch: WordWatch, nowUsd: number, held: { usd: number; at: number } | null, movePct: number): Move {
  const line = movePct / 100;
  const change = nowUsd / watch.usd - 1;
  const heldChange = held ? held.usd / watch.usd - 1 : null;
  const past = (c: number) => Math.abs(c) >= line - 1e-12;
  const due = past(change) && (held === null || (held.at >= watch.at && heldChange !== null && past(heldChange) && Math.sign(heldChange) === Math.sign(change)));
  return { change, heldChange, due };
}

/** "in the last 40 minutes", "in the last 5 hours", "in the last day", "in the last 3 days", "in the last 2 weeks". */
export function movedSpan(seconds: number): string {
  const s = Math.max(0, seconds);
  if (s < 50 * 60) {
    const m = Math.max(1, Math.round(s / 60));
    return m === 1 ? "in the last minute" : `in the last ${m} minutes`;
  }
  if (s < 22.5 * 60 * 60) {
    const h = Math.max(1, Math.round(s / 3600));
    return h === 1 ? "in the last hour" : `in the last ${h} hours`;
  }
  if (s < 13.5 * DAY_S) {
    const d = Math.max(1, Math.round(s / DAY_S));
    return d === 1 ? "in the last day" : `in the last ${d} days`;
  }
  return `in the last ${Math.round(s / (7 * DAY_S))} weeks`;
}

/**
 * The heading, in the update posts' own shape (.github/scripts/tester-note.mjs): a bold label over
 * a line of hyphens about as wide as it (19 in SF Pro for "📈 $WORD moved", measured 2026-11-29 the
 * way "📅 Daily recap" measured its 15; measure again if the label changes).
 */
export const MOVE_HEADING = { label: "$WORD moved", rule: 19 } as const;

/**
 * The post: its words and where its bold heading sits. `change` is the move (0.12 is up 12%),
 * written in whole percent rounded toward zero, so it never says more than happened.
 */
export function movePost(a: { change: number; since: number; packNow: number | null; packThen: number | null; testnet: boolean }): { text: string; bold: { offset: number; length: number }[] } {
  const up = a.change > 0;
  const pct = Math.floor(Math.abs(a.change) * 100 + 1e-9);
  const head = `${up ? "📈" : "📉"} `;
  const moved = `$WORD is ${up ? "up" : "down"} ${pct}% ${movedSpan(a.since)}.`;
  const unit = a.testnet ? "test $WORD" : "$WORD";
  const packNow = a.packNow === null ? null : fmtWord(a.packNow);
  const packThen = a.packThen === null ? null : fmtWord(a.packThen);
  // Only a change the game shows: unread, or the same as before, says nothing.
  const pack = packNow && packThen && packNow !== packThen ? ` A pack in the game now costs ${packNow} ${unit} (it was ${packThen}).` : "";
  return {
    text: `${head}${MOVE_HEADING.label}\n${"-".repeat(MOVE_HEADING.rule)}\n${moved}${pack}`,
    bold: [{ offset: head.length, length: MOVE_HEADING.label.length }],
  };
}

/** $WORD and ETH in US dollars now, from the pool and Chainlink; null when they couldn't be read. */
export async function readWordNow(nowS: number): Promise<{ usd: number; ethUsd: number } | null> {
  const read = await readOnchainWordPrice(nowS);
  return read ? { usd: read.priceUsd, ethUsd: read.ethUsd } : null;
}

/**
 * $WORD in US dollars `minutesAgo` before `nowS`, read at the block made then, with that block's
 * own time (the feed's age is measured from it). Null when it couldn't be read.
 */
export async function readWordUsdAgo(nowS: number, minutesAgo: number): Promise<{ usd: number; at: number } | null> {
  try {
    const block = await blockAtTime(getMainnetClient(), nowS - minutesAgo * 60);
    const read = await readOnchainWordPrice(block.timestamp, block.number);
    return read ? { usd: read.priceUsd, at: block.timestamp } : null;
  } catch (err) {
    console.warn(`[telegram-word] the earlier reading failed: ${String((err as Error)?.message ?? err).slice(0, 160)}`);
    return null;
  }
}

/** A pack's cost in the game now, in whole (test) $WORD, or null when the game isn't onchain or it couldn't be read. */
export async function readPackCost(): Promise<number | null> {
  if (!isChainBacked()) return null;
  try {
    const wei = await getPublicClient().readContract({ address: addressOf("letters"), abi: lettersAbi, functionName: "packPrice" });
    const whole = toWholeWord(wei as bigint);
    return Number.isFinite(whole) && whole > 0 ? whole : null;
  } catch (err) {
    console.warn(`[telegram-word] the pack’s cost couldn’t be read: ${String((err as Error)?.message ?? err).slice(0, 160)}`);
    return null;
  }
}

/** Whether this deployment's game is on a test network: the pack's cost is in test $WORD there. */
export const testnetGame = (): boolean => NETWORK.isTestnet;

// ---------------------------------------------------------------------------
// Big buys (decisions.md #85, part 2)
// ---------------------------------------------------------------------------
//
//   🐋 Big buy
//   -----------
//   Someone just bought 115.01M $WORD for 0.018 ETH.
//
// Read from the pool's own swaps on Base mainnet (Uniswap v4 logs every swap from its one
// PoolManager, with the pool's id), never from a third party. A buy is worth a post when the ETH it
// paid is worth at least the console's `bigBuyUsd` at Chainlink's ETH/USD now. The post names
// nobody: a buyer is an address, and buying $WORD is nobody's news but theirs. It gives the $WORD
// bought and the ETH paid, never a dollar figure (docs/messaging.md).

/** Uniswap v4's PoolManager on Base: every pool's swaps are its logs. */
export const V4_POOL_MANAGER = "0x498581fF718922c3f8e6A244956aF099B2652b2b" as const;

/**
 * The swap event, by hand: Uniswap's, not one of ours, so there is no generated ABI. Checked on Base
 * mainnet 2026-11-29 against GeckoTerminal's trades and each transaction's own $WORD transfers: the
 * amounts are the SWAPPER's side, so a buy of $WORD (currency0) is amount0 > 0 with amount1 < 0
 * (the WETH paid), and a sell the other way round.
 */
export const SWAP_EVENT = parseAbiItem("event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)");

/** How old a buy may be and still be posted ("just bought"), in seconds: a missed run loses nothing, a down hour is never posted late. */
export const BUY_WINDOW_S = 30 * 60;

/** How far the bot has read the pool, and when it posted big buys (the last 24 hours' only). */
export interface BuysCursor {
  /** The last block read, as a decimal string (JSON has no bigint). */
  block: string;
  /** When that read was, unix seconds. */
  at: number;
  posts: number[];
}

export function buysCursorOf(stored: unknown): BuysCursor | null {
  const s = (stored && typeof stored === "object" ? stored : null) as Record<string, unknown> | null;
  if (!s || typeof s.block !== "string" || !/^\d+$/.test(s.block)) return null;
  const at = typeof s.at === "number" && Number.isFinite(s.at) ? s.at : 0;
  const posts = Array.isArray(s.posts) ? s.posts.filter((p): p is number => typeof p === "number" && Number.isFinite(p)) : [];
  return { block: s.block, at, posts };
}

/** One swap of the pool, as its log carries it. */
export interface PoolSwap {
  transactionHash: string;
  blockNumber: bigint;
  logIndex: number;
  amount0: bigint;
  amount1: bigint;
}

/** One buy: a transaction whose swaps of the pool, added up, took $WORD out for ETH. */
export interface Buy {
  transactionHash: string;
  blockNumber: bigint;
  /** Whole $WORD bought. */
  word: number;
  /** ETH paid. */
  eth: number;
}

/**
 * The buys among the pool's swaps, oldest first. A transaction's swaps are added up first: one
 * purchase can carry several (a hook's small fee swap rides along), and a buy and a sell in one
 * transaction net out.
 */
export function buysOf(swaps: readonly PoolSwap[]): Buy[] {
  const byTx = new Map<string, { blockNumber: bigint; logIndex: number; amount0: bigint; amount1: bigint }>();
  for (const sw of swaps) {
    const t = byTx.get(sw.transactionHash);
    if (t) {
      t.amount0 += sw.amount0;
      t.amount1 += sw.amount1;
    } else byTx.set(sw.transactionHash, { blockNumber: sw.blockNumber, logIndex: sw.logIndex, amount0: sw.amount0, amount1: sw.amount1 });
  }
  return [...byTx.entries()]
    .filter(([, t]) => t.amount0 > 0n && t.amount1 < 0n)
    .sort(([, a], [, b]) => (a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1))
    .map(([transactionHash, t]) => ({ transactionHash, blockNumber: t.blockNumber, word: Number(t.amount0) / 1e18, eth: Number(-t.amount1) / 1e18 }));
}

/** ETH to two significant figures, never in exponent form: "0.018", "0.25", "1.25", "12.5". */
export function fmtEth(eth: number): string {
  if (eth >= 100) return Math.round(eth).toLocaleString("en-US");
  if (eth >= 10) return eth.toFixed(1);
  if (eth >= 1) return eth.toFixed(2);
  if (!(eth > 0)) return "0";
  const rounded = Number(eth.toPrecision(2));
  return rounded.toFixed(Math.min(8, Math.max(2, 1 - Math.floor(Math.log10(rounded)))));
}

/** The heading: 11 hyphens in SF Pro for "🐋 Big buy" (measured 2026-11-29, as MOVE_HEADING was). */
export const BUY_HEADING = { label: "Big buy", rule: 11 } as const;

export function buyPost(buy: Pick<Buy, "word" | "eth">): { text: string; bold: { offset: number; length: number }[] } {
  const head = "🐋 ";
  return {
    text: `${head}${BUY_HEADING.label}\n${"-".repeat(BUY_HEADING.rule)}\nSomeone just bought ${fmtWord(buy.word)} $WORD for ${fmtEth(buy.eth)} ETH.`,
    bold: [{ offset: head.length, length: BUY_HEADING.label.length }],
  };
}

/** The pool's latest block, and the one made `BUY_WINDOW_S` ago: no buy older than that is posted. Throws when unread. */
export async function readBuyWindow(nowS: number): Promise<{ latest: bigint; floor: bigint }> {
  const client = getMainnetClient();
  const [latest, floor] = await Promise.all([client.getBlockNumber(), blockAtTime(client, nowS - BUY_WINDOW_S)]);
  return { latest, floor: floor.number };
}

/**
 * The pool's swaps in a stretch of blocks (at most half an hour's: `BUY_WINDOW_S`, about 9,000
 * blocks). Through `getLogsAdaptive`, which halves the stretch while the RPC refuses it as too wide
 * (Bugbot on #409: one refused wide read would fail every run the same way, and big buys would
 * never post). Throws when unread.
 */
export async function readPoolSwaps(fromBlock: bigint, toBlock: bigint): Promise<PoolSwap[]> {
  // The mainnet client is typed for Base's own transactions (deposits), which the plain client type
  // the helper takes doesn't list; only getLogs and getBlockNumber are used.
  const client = getMainnetClient() as unknown as Parameters<typeof getLogsAdaptive>[0];
  const logs = await getLogsAdaptive(client, { address: V4_POOL_MANAGER, event: SWAP_EVENT, args: { id: WORD_WETH_POOL_ID }, fromBlock, toBlock });
  return logs.map((l) => ({ transactionHash: l.transactionHash, blockNumber: l.blockNumber, logIndex: l.logIndex, amount0: l.args.amount0 ?? 0n, amount1: l.args.amount1 ?? 0n }));
}
