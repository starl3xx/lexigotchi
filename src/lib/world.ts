/**
 * The whole game in one read, for the leaderboard and the Dictionary's owners: every claimed word
 * and its owner, every wallet's letters, and every jackpot win.
 *
 * - Words: the keeper's scan (lib/keeper/scan), so the owner is the BENEFICIAL one (the staker of a
 *   staked word, else the holder) exactly as rewards treat it.
 * - Letters: rebuilt from the Letters contract's own transfer events (ERC-1155 TransferSingle /
 *   TransferBatch), which record every mint, burn, upgrade, and escrow. No per-wallet reads, and the
 *   game's contracts (Words holds escrowed letters) are left out: they aren't players.
 * - Wins: Jackpot's JackpotWon events.
 *
 * Like the keeper's scan, this reads every event since deploy on each call, so the API route caches
 * it. Fine for months; later it belongs on the event indexer (decisions.md #10).
 */
import { getAbiItem, parseAbiItem } from "viem";
import { getPublicClient, readChainTime, toWholeWord } from "@/lib/onchain/reads";
import { addressOf, allAddresses, deployBlock } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { scanAllWordsWithHistory } from "@/lib/keeper/scan";
import { bountyWeight, yieldWeight } from "@/lib/keeper/shares";
import { collabNow } from "@/lib/sets/server";
import { NO_COLLAB, tierFn } from "@/lib/rarity";
import { answerChainAbi, bountyAbi, feeRouterAbi, jackpotAbi, lettersAbi, rollsAbi, stakingAbi, wordsAbi } from "@/lib/onchain/abis";
import { DEFAULT_PARAMS } from "@/lib/params";
import { drawsOf } from "@/lib/jackpotDraws";
import { bountyPotOf } from "@/lib/bountyField";
import { currentBountyPeriod } from "@/lib/bountyThemes";
import type { BoardKey } from "@/lib/boardInfo";
import { GRAIL_LETTER_INDICES, LAUNCH_WEEK_END_MS, MAINNET_LAUNCH_MS } from "@/lib/wordmarks";

const TRANSFER_SINGLE = parseAbiItem(
  "event TransferSingle(address indexed operator, address indexed from, address indexed to, uint256 id, uint256 value)",
);
const TRANSFER_BATCH = parseAbiItem(
  "event TransferBatch(address indexed operator, address indexed from, address indexed to, uint256[] ids, uint256[] values)",
);
// From the generated ABIs, never a hand copy: a filter on a stale signature silently matches nothing.
const JACKPOT_WON = getAbiItem({ abi: jackpotAbi, name: "JackpotWon" });
const JACKPOT_ROLLED_OVER = getAbiItem({ abi: jackpotAbi, name: "JackpotRolledOver" });
const WORD_REVEALED = getAbiItem({ abi: answerChainAbi, name: "WordRevealed" });
const WORD_CLAIMED = getAbiItem({ abi: wordsAbi, name: "Claimed" });
const LETTERS_REVEALED = getAbiItem({ abi: lettersAbi, name: "Revealed" });
const ROLL_SUCCEEDED = getAbiItem({ abi: rollsAbi, name: "RollSucceeded" });
const STAKING_FED = getAbiItem({ abi: stakingAbi, name: "Fed" });
const ZERO = "0x0000000000000000000000000000000000000000";
const WEI = 10n ** 18n;
const DAY_SECONDS = 86_400;

export interface MonthlyActivity {
  /** Words spelled (Claimed events) per wallet this UTC month. */
  words: Record<string, number>;
  /** Letters opened (Revealed events) per wallet this UTC month. */
  letters: Record<string, number>;
  /** Letters raised to UPPERCASE (RollSucceeded events) per wallet this UTC month. */
  raised: Record<string, number>;
  /** Jackpot wins per wallet this UTC month. */
  wins: Record<string, { count: number; amount: number }>;
}

/** UTC timestamp (seconds) of the 1st of `nowMs`'s UTC month at 00:00:00Z. */
export function utcMonthStartSec(nowMs: number = Date.now()): number {
  const d = new Date(nowMs);
  return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000);
}

/** Stable cache key for `nowMs`'s UTC month, e.g. "2026-12". */
export function utcMonthKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

/** Human label for `nowMs`'s UTC month, e.g. "December 2026". */
export function utcMonthLabel(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  return `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const monthBlockCache = new Map<string, bigint>();

/**
 * First block at or after `targetSec` (and at least `floorBlock`), or null if even the chain tip
 * has not reached `targetSec` yet. Cached per chain + deploy + UTC month because once a month's
 * opening block is mined it never changes.
 */
async function findMonthStartBlock(targetSec: number, floorBlock: bigint, cacheKey: string): Promise<bigint | null> {
  const hit = monthBlockCache.get(cacheKey);
  if (hit !== undefined) return hit;

  const client = getPublicClient();
  const [floor, latest] = await Promise.all([
    client.getBlock({ blockNumber: floorBlock }),
    client.getBlock({ blockTag: "latest" }),
  ]);
  const target = BigInt(targetSec);
  if (latest.timestamp < target) return null;
  if (floor.timestamp >= target) {
    monthBlockCache.set(cacheKey, floorBlock);
    return floorBlock;
  }

  let lo = floorBlock;
  let hi = latest.number;
  while (lo < hi) {
    const mid = lo + (hi - lo) / 2n;
    const b = await client.getBlock({ blockNumber: mid });
    if (b.timestamp < target) lo = mid + 1n;
    else hi = mid;
  }
  monthBlockCache.set(cacheKey, lo);
  return lo;
}

export interface WorldWord {
  word: string;
  /** Beneficial owner, lowercase. */
  owner: string;
  staked: boolean;
  /** UPPERCASE letters in the word, 0..5. */
  raised: number;
  /** Per-position UPPERCASE flags for rendering real word cards. */
  upper?: boolean[];
  /** Ascension stage (0 = Plain, 1–4 = Gilded, 5 = Holographic). */
  prestigeLevel?: number;
  /** Whole days since last wake. */
  daysUnfed?: number;
  /** Raw `Staking.lastFed` unix timestamp (0 = freshly claimed / never fed). */
  lastFed?: number;
  /** Its card number: #1 is the first word anyone made (lib/cardFacts `madeOrder`). */
  number?: number;
}

export interface WalletLetterHistory {
  /** Ever received or sent a letter onchain. */
  any: boolean;
  /** Ever received or held an UPPERCASE letter (id 26..51). */
  upper: boolean;
  /** Ever received or held any of the 5 grail letters (q, x, z, j, k). */
  grail: boolean;
  /** True when at least one letter transfer occurred strictly within Base mainnet launch week. */
  inLaunchWeek?: boolean;
}

export interface WorldSnapshot {
  words: WorldWord[];
  /** Loose letters per wallet (lowercase address): lowercase and UPPERCASE counts. */
  letters: Record<string, { lower: number; upper: number }>;
  /** Distinct letter indices (0..25) currently held loose per wallet (for Grail Chaser & Pangram). */
  letterIds?: Record<string, number[]>;
  /** Distinct UPPERCASE letter indices (0..25) currently held loose per wallet (for the Alphabet matrix). */
  letterUpperIds?: Record<string, number[]>;
  /** Historical letter milestones per wallet derived from the full ERC-1155 transfer log. */
  letterEver?: Record<string, WalletLetterHistory>;
  /** Every distinct word each wallet has ever claimed onchain (even if later sold/dissolved). */
  claimedEver?: Record<string, string[]>;
  /** Wallets with a confirmed onchain letter transfer or word claim strictly within Base mainnet launch week. */
  launchWeekWallets?: Record<string, true>;
  /** Distinct UTC calendar days each lowercase staker woke a word (`Staking.Fed`), bundled atomically with the matching `chainNowSec` clock. Absent when the Fed log read failed. */
  fedSnapshot?: { days: Record<string, number[]>; chainNowSec: number };
  /** Latest chain block timestamp in unix seconds at scan time. */
  chainNowSec?: number;
  /** Jackpot wins per wallet: how many, and the whole $WORD they paid. */
  wins: Record<string, { count: number; amount: number }>;
  /** The keeper's total yield weight right now (Σ `yieldWeight` over every word). */
  yieldWeight: number;
  /** Each word's own part of that weight (0 for a word that earns nothing now). */
  weights: Record<string, number>;
  /** Each word's weight in a bounty whose theme it fits (0 for one that is unstaked or asleep). */
  bountyWeights: Record<string, number>;
  /** Activity in the current UTC calendar month, for the resetting monthly leaderboards. */
  monthly?: MonthlyActivity;
  /** Human label for the current UTC month, e.g. "December 2026". */
  monthLabel?: string;
}

/** One ERC-1155 movement: `ids[i]` moved `values[i]` from `from` to `to`. */
export interface LetterTransfer {
  from: string;
  to: string;
  ids: readonly bigint[];
  values: readonly bigint[];
  blockNumber?: bigint | null;
}

/**
 * Each wallet's loose letters from the transfer log. Ids 0-25 are lowercase, 26-51 UPPERCASE.
 * `skip` holds addresses that aren't players (the zero address, the game's own contracts).
 */
export function letterTotals(transfers: readonly LetterTransfer[], skip: ReadonlySet<string>) {
  const bal = new Map<string, { lower: bigint; upper: bigint }>();
  const move = (addr: string, id: bigint, delta: bigint) => {
    const a = addr.toLowerCase();
    if (skip.has(a)) return;
    const cur = bal.get(a) ?? { lower: 0n, upper: 0n };
    if (id < 26n) cur.lower += delta;
    else cur.upper += delta;
    bal.set(a, cur);
  };
  for (const t of transfers) {
    t.ids.forEach((id, i) => {
      move(t.from, id, -t.values[i]);
      move(t.to, id, t.values[i]);
    });
  }
  const out: Record<string, { lower: number; upper: number }> = {};
  for (const [a, b] of bal) {
    if (b.lower > 0n || b.upper > 0n) out[a] = { lower: Number(b.lower), upper: Number(b.upper) };
  }
  return out;
}

/**
 * Distinct 0..25 letter indices each wallet currently holds (combining lowercase 0..25 and UPPERCASE 26..51).
 * Computed from the exact same transfer log as `letterTotals`, zero extra RPC calls.
 */
export function letterDistinctIds(transfers: readonly LetterTransfer[], skip: ReadonlySet<string>): Record<string, number[]> {
  const bal = new Map<string, Map<number, bigint>>();
  const move = (addr: string, id: bigint, delta: bigint) => {
    const a = addr.toLowerCase();
    if (skip.has(a)) return;
    const raw = Number(id);
    if (!Number.isInteger(raw) || raw < 0 || raw >= 52) return;
    const letter = raw % 26;
    let m = bal.get(a);
    if (!m) {
      m = new Map();
      bal.set(a, m);
    }
    m.set(letter, (m.get(letter) ?? 0n) + delta);
  };
  for (const t of transfers) {
    t.ids.forEach((id, i) => {
      move(t.from, id, -t.values[i]);
      move(t.to, id, t.values[i]);
    });
  }
  const out: Record<string, number[]> = {};
  for (const [a, m] of bal) {
    const held: number[] = [];
    for (const [letter, qty] of m) {
      if (qty > 0n) held.push(letter);
    }
    if (held.length > 0) out[a] = held.sort((x, y) => x - y);
  }
  return out;
}

/**
 * Distinct UPPERCASE loose letter indices (0..25) currently held per lowercase wallet.
 * ERC-1155 IDs 26..51 represent UPPERCASE A..Z.
 */
export function letterUpperDistinctIds(transfers: readonly LetterTransfer[], skip: ReadonlySet<string>): Record<string, number[]> {
  const bal = new Map<string, Map<number, bigint>>();
  const move = (addr: string, id: bigint, delta: bigint) => {
    const a = addr.toLowerCase();
    if (skip.has(a)) return;
    const raw = Number(id);
    if (!Number.isInteger(raw) || raw < 26 || raw >= 52) return;
    const letter = raw - 26;
    let m = bal.get(a);
    if (!m) {
      m = new Map();
      bal.set(a, m);
    }
    m.set(letter, (m.get(letter) ?? 0n) + delta);
  };
  for (const t of transfers) {
    t.ids.forEach((id, i) => {
      move(t.from, id, -t.values[i]);
      move(t.to, id, t.values[i]);
    });
  }
  const out: Record<string, number[]> = {};
  for (const [a, m] of bal) {
    const held: number[] = [];
    for (const [letter, qty] of m) {
      if (qty > 0n) held.push(letter);
    }
    if (held.length > 0) out[a] = held.sort((x, y) => x - y);
  }
  return out;
}

/**
 * Historical per-wallet letter milestones from the full transfer log (zero extra RPC calls):
 * survives spending/selling letters so Glow Up, Grail Chaser, and Lexi OG never miss a player.
 */
export function letterHistory(
  transfers: readonly LetterTransfer[],
  skip: ReadonlySet<string>,
  launchWindow?: { startBlock: number; endBlock: number } | null,
): Record<string, WalletLetterHistory> {
  const out: Record<string, WalletLetterHistory> = {};
  const touch = (addr: string, inWindow: boolean): WalletLetterHistory | null => {
    const a = addr.toLowerCase();
    if (skip.has(a)) return null;
    let cur = out[a];
    if (!cur) {
      cur = { any: true, upper: false, grail: false };
      out[a] = cur;
    }
    if (inWindow) cur.inLaunchWeek = true;
    return cur;
  };
  for (const t of transfers) {
    const bn = t.blockNumber != null ? Number(t.blockNumber) : undefined;
    const inWindow = Boolean(
      launchWindow && bn !== undefined && bn >= launchWindow.startBlock && bn <= launchWindow.endBlock,
    );
    const to = touch(t.to, inWindow);
    const from = touch(t.from, inWindow);
    t.ids.forEach((id, i) => {
      if ((t.values[i] ?? 0n) <= 0n) return;
      const raw = Number(id);
      if (!Number.isInteger(raw) || raw < 0 || raw >= 52) return;
      const isUpper = raw >= 26;
      const isGrail = GRAIL_LETTER_INDICES.has(raw % 26);
      if (to) {
        if (isUpper) to.upper = true;
        if (isGrail) to.grail = true;
      }
      if (from) {
        if (isUpper) from.upper = true;
        if (isGrail) from.grail = true;
      }
    });
  }
  return out;
}

export async function scanWorld(): Promise<WorldSnapshot> {
  const client = getPublicClient();
  const fromBlock = deployBlock();
  const letters = addressOf("letters");
  const [wordsScan, singles, batches, won, fedLogs, chainNowSec] = await Promise.all([
    scanAllWordsWithHistory(),
    client.getLogs({ address: letters, event: TRANSFER_SINGLE, fromBlock, toBlock: "latest" }),
    client.getLogs({ address: letters, event: TRANSFER_BATCH, fromBlock, toBlock: "latest" }),
    client.getLogs({ address: addressOf("jackpot"), event: JACKPOT_WON, fromBlock, toBlock: "latest" }),
    client.getLogs({ address: addressOf("staking"), event: STAKING_FED, fromBlock, toBlock: "latest" }).catch(() => null),
    readChainTime().catch(() => Math.floor(Date.now() / 1000)),
  ]);
  const keeperWords = wordsScan.words;

  // The weights are an ESTIMATE for the cards ("earns about X a day"), weighed as the keeper
  // weighs: a collab word at Legendary. Unlike the keeper, an unreadable sets table doesn't stop
  // it: the derived tiers are close, and nothing is paid from this number.
  const tier = tierFn((await collabNow().catch(() => null))?.words ?? NO_COLLAB);

  const skip = new Set<string>([ZERO, ...Object.values(allAddresses()).map((a) => a.toLowerCase())]);
  const transfers: LetterTransfer[] = [
    ...singles.map((l) => ({ from: l.args.from!, to: l.args.to!, ids: [l.args.id!], values: [l.args.value!], blockNumber: l.blockNumber })),
    ...batches.map((l) => ({ from: l.args.from!, to: l.args.to!, ids: l.args.ids!, values: l.args.values!, blockNumber: l.blockNumber })),
  ];

  const nowMs = Date.now();
  const monthStartSec = utcMonthStartSec(nowMs);
  const monthStartDay = Math.floor(monthStartSec / DAY_SECONDS);
  const monthLabel = utcMonthLabel(nowMs);
  const monthCacheKey = `${NETWORK.id}:${fromBlock}:${utcMonthKey(nowMs)}`;

  const wins: WorldSnapshot["wins"] = {};
  const monthlyWins: MonthlyActivity["wins"] = {};
  for (const l of won) {
    const w = String(l.args.winner).toLowerCase();
    const amount = Number((l.args.amount ?? 0n) / WEI);
    const cur = wins[w] ?? { count: 0, amount: 0 };
    cur.count += 1;
    cur.amount += amount;
    wins[w] = cur;
    if (Number(l.args.day ?? 0) >= monthStartDay) {
      const mcur = monthlyWins[w] ?? { count: 0, amount: 0 };
      mcur.count += 1;
      mcur.amount += amount;
      monthlyWins[w] = mcur;
    }
  }

  // Monthly activity scan is best-effort: an RPC hiccup here never takes down the main world.
  let monthly: MonthlyActivity | undefined;
  try {
    const monthFromBlock = await findMonthStartBlock(monthStartSec, fromBlock, monthCacheKey);
    const mWords: Record<string, number> = {};
    const mLetters: Record<string, number> = {};
    const mRaised: Record<string, number> = {};
    if (monthFromBlock !== null) {
      const [claimedLogs, revealedLogs, rollLogs] = await Promise.all([
        client.getLogs({ address: addressOf("words"), event: WORD_CLAIMED, fromBlock: monthFromBlock, toBlock: "latest" }),
        client.getLogs({ address: letters, event: LETTERS_REVEALED, fromBlock: monthFromBlock, toBlock: "latest" }),
        client.getLogs({ address: addressOf("rolls"), event: ROLL_SUCCEEDED, fromBlock: monthFromBlock, toBlock: "latest" }),
      ]);
      for (const l of claimedLogs) {
        const who = String(l.args.owner ?? "").toLowerCase();
        if (who && !skip.has(who)) mWords[who] = (mWords[who] ?? 0) + 1;
      }
      for (const l of revealedLogs) {
        const who = String(l.args.buyer ?? "").toLowerCase();
        const count = l.args.letterIds?.length ?? 0;
        if (who && count > 0 && !skip.has(who)) mLetters[who] = (mLetters[who] ?? 0) + count;
      }
      for (const l of rollLogs) {
        const who = String(l.args.owner ?? "").toLowerCase();
        if (who && !skip.has(who)) mRaised[who] = (mRaised[who] ?? 0) + 1;
      }
    }
    monthly = { words: mWords, letters: mLetters, raised: mRaised, wins: monthlyWins };
  } catch {
    monthly = undefined;
  }

  // Resolve exact [launchWeekStartBlock, launchWeekEndBlock] on Base mainnet so Lexi OG strictly
  // checks actions inside [MAINNET_LAUNCH_MS, LAUNCH_WEEK_END_MS] (never pre-launch activity, and
  // still verifiable permanently years after launch week ends).
  let launchWindow: { startBlock: number; endBlock: number } | null = null;
  if (NETWORK.id === 8453 && nowMs >= MAINNET_LAUNCH_MS) {
    try {
      const startSec = Math.floor(MAINNET_LAUNCH_MS / 1000);
      const startBlock = await findMonthStartBlock(startSec, fromBlock, `launch-week-start:${NETWORK.id}:${fromBlock}`);
      if (startBlock !== null) {
        let endBlock = Number.MAX_SAFE_INTEGER;
        if (nowMs > LAUNCH_WEEK_END_MS) {
          const endSec = Math.floor(LAUNCH_WEEK_END_MS / 1000) + 1;
          const firstAfter = await findMonthStartBlock(endSec, fromBlock, `launch-week-end:${NETWORK.id}:${fromBlock}`);
          if (firstAfter !== null && firstAfter > 0n) endBlock = Number(firstAfter - 1n);
          else endBlock = -1;
        }
        if (endBlock >= Number(startBlock)) {
          launchWindow = { startBlock: Number(startBlock), endBlock };
        }
      }
    } catch {
      launchWindow = null;
    }
  }

  const letterEver = letterHistory(transfers, skip, launchWindow);
  const launchWeekWallets: Record<string, true> = {};
  for (const [addr, hist] of Object.entries(letterEver)) {
    if (hist.inLaunchWeek) launchWeekWallets[addr] = true;
  }
  if (launchWindow) {
    for (const [owner, blocks] of Object.entries(wordsScan.claimBlocks)) {
      if (blocks.some((bn) => {
        const n = Number(bn);
        return n >= launchWindow!.startBlock && n <= launchWindow!.endBlock;
      })) {
        launchWeekWallets[owner] = true;
      }
    }
  }

  // Best-effort: a Fed-only RPC failure never takes down `/api/world` or the leaderboard.
  // Bundle `days` with its matching `chainNowSec` so callers never pair stale Fed days with a newer clock.
  let fedSnapshot: WorldSnapshot["fedSnapshot"];
  if (fedLogs !== null) {
    const fedDaySets = new Map<string, Set<number>>();
    for (const l of fedLogs) {
      const staker = String(l.args.staker ?? "").toLowerCase();
      const atSec = Number(l.args.at ?? 0n);
      if (!staker || skip.has(staker) || atSec <= 0) continue;
      let s = fedDaySets.get(staker);
      if (!s) {
        s = new Set();
        fedDaySets.set(staker, s);
      }
      s.add(Math.floor(atSec / DAY_SECONDS));
    }
    const days: Record<string, number[]> = {};
    for (const [staker, set] of fedDaySets) {
      days[staker] = [...set].sort((a, b) => a - b);
    }
    fedSnapshot = { days, chainNowSec };
  }

  return {
    words: keeperWords.map((w) => ({
      word: w.word,
      owner: w.owner.toLowerCase(),
      staked: w.staked,
      raised: w.raised ?? (w.upperAll ? 5 : 0),
      upper: w.upper,
      prestigeLevel: w.prestigeLevel,
      daysUnfed: w.daysUnfed,
      lastFed: w.lastFed,
      number: w.number,
    })),
    letters: letterTotals(transfers, skip),
    letterIds: letterDistinctIds(transfers, skip),
    letterUpperIds: letterUpperDistinctIds(transfers, skip),
    letterEver,
    claimedEver: wordsScan.claimedEver,
    launchWeekWallets,
    fedSnapshot,
    chainNowSec,
    wins,
    yieldWeight: keeperWords.reduce((a, w) => a + yieldWeight(w, tier), 0),
    weights: Object.fromEntries(keeperWords.map((w) => [w.word, yieldWeight(w, tier)])),
    bountyWeights: Object.fromEntries(keeperWords.map((w) => [w.word, bountyWeight(w, tier)])),
    monthly,
    monthLabel,
  };
}

/**
 * Today's yield pot in whole $WORD: the Rewards Pool × the daily rate, the same pot the keeper's
 * `yield` job opens (lib/keeper/jobs.ts). It moves through the day as fees come in.
 */
export async function readYieldPot(): Promise<number> {
  const pool = (await getPublicClient().readContract({
    address: addressOf("feeRouter"),
    abi: feeRouterAbi,
    functionName: "poolBalance",
  })) as bigint;
  return (Number(pool / 10n ** 12n) / 1e6) * DEFAULT_PARAMS.staking.dailyDistributionRate;
}

/**
 * What this week's bounty would split now, in whole $WORD, or null while the bucket may still hold
 * last week's (lib/bountyField `bountyPotOf`). One multicall, so the bucket and last week's epoch
 * are read at the same block.
 */
export async function readBountyPot(nowMs: number): Promise<number | null> {
  const [bucket, last] = await getPublicClient().multicall({
    allowFailure: false,
    contracts: [
      { address: addressOf("feeRouter"), abi: feeRouterAbi, functionName: "bountyBalance" },
      { address: addressOf("bounty"), abi: bountyAbi, functionName: "epochs", args: [BigInt(currentBountyPeriod(nowMs) - 1)] },
    ],
  }) as unknown as [bigint, readonly [string, bigint, bigint, bigint, boolean, bigint]];
  return bountyPotOf(toWholeWord(bucket), Math.floor(nowMs / 86_400_000), last[4]);
}

/** One past day of the jackpot, as /api/world serves it (lib/jackpotDraws `PastDraw` in whole $WORD). */
export interface WorldDraw {
  /** The UTC day it was revealed on (the jackpot event's `day`, never AnswerChain's counter). */
  day: number;
  /** The word, UPPERCASE, or null when its reveal couldn't be matched to the result. */
  word: string | null;
  /** Who held it, staked and awake (lowercase address); absent when the pot rolled over. */
  winner?: string;
  /** What the winner was paid, whole $WORD. */
  amount?: number;
  /** The pot it rolled over into the next day, whole $WORD; absent when someone won. */
  rolled?: number;
  /**
   * The word isn't shown: it is held back in a set that isn't released yet, or the sets couldn't be
   * read (decisions.md #97, lib/sets/sealed). `word` is then null.
   */
  held?: true;
  /** The word was held on its day and its set has been released since: the set's name ("revealed at the X drop"). */
  drop?: string;
}

/** How many past days /api/world carries: the Jackpot page lists the latest of them. */
export const DRAWS_KEPT = 30;

/**
 * The jackpot's past days and every secret word revealed so far, from one read of each event.
 * Each is absent when a read it needs failed: `drawn` needs the reveals, `draws` all three.
 *
 * - `drawn`: each revealed word → its draw number (AnswerChain's WordRevealed). The event's `day` is
 *   AnswerChain's `revealedDay`, a COUNTER (1 = the first reveal), not a calendar day, so it's never
 *   shown as a date. The locked schedule never repeats a word (answerChain.ts seededSchedule), so a
 *   revealed word won't be drawn again in it: a buyer should know that (the Market).
 * - `draws`: the latest `DRAWS_KEPT` days, newest first, each the jackpot's own result (JackpotWon
 *   or JackpotRolledOver) with its word paired by lib/jackpotDraws `drawsOf`, and its day the
 *   jackpot event's UTC day.
 */
export async function scanDraws(): Promise<{ drawn?: Record<string, number>; draws?: WorldDraw[] }> {
  const client = getPublicClient();
  const range = { fromBlock: deployBlock(), toBlock: "latest" as const };
  const jackpot = addressOf("jackpot");
  // Each read fails on its own: the Market's `drawn` needs only the reveals, and a failed read of
  // the jackpot's results must not take it away (it was the reveals alone before `draws`).
  const [revealedR, wonR, rolledR] = await Promise.allSettled([
    client.getLogs({ address: addressOf("answerChain"), event: WORD_REVEALED, ...range }),
    client.getLogs({ address: jackpot, event: JACKPOT_WON, ...range }),
    client.getLogs({ address: jackpot, event: JACKPOT_ROLLED_OVER, ...range }),
  ]);
  if (revealedR.status === "rejected") return {};
  const revealed = revealedR.value;
  const drawn: Record<string, number> = {};
  for (const l of revealed) if (l.args.word) drawn[String(l.args.word).toUpperCase()] = Number(l.args.day);
  // the days need both results: one missing would read as a day that never happened
  if (wonR.status === "rejected" || rolledR.status === "rejected") return { drawn };
  const at = (l: { blockNumber: bigint; logIndex: number; transactionHash: string }) => ({ blockNumber: l.blockNumber, logIndex: l.logIndex, transactionHash: l.transactionHash });
  const past = drawsOf(
    [
      ...wonR.value.map((l) => ({ ...at(l), day: Number(l.args.day ?? 0), tokenId: l.args.tokenId ?? 0n, winner: String(l.args.winner).toLowerCase(), amount: l.args.amount ?? 0n })),
      ...rolledR.value.map((l) => ({ ...at(l), day: Number(l.args.day ?? 0), tokenId: l.args.tokenId ?? 0n, potBalance: l.args.potBalance ?? 0n })),
    ],
    revealed.map((l) => ({ transactionHash: l.transactionHash, word: String(l.args.word ?? "") })),
  );
  const draws = past.slice(0, DRAWS_KEPT).map((d): WorldDraw => ({
    day: d.day ?? 0,
    word: d.word,
    ...(d.winner ? { winner: d.winner, amount: toWholeWord(d.amount ?? 0n) } : { rolled: toWholeWord(d.rolled ?? 0n) }),
  }));
  return { drawn, draws };
}

export type { BoardKey } from "@/lib/boardInfo";
export interface BoardRow {
  /** The player: their account (its first wallet), which is the wallet itself when nothing is linked. */
  address: string;
  value: number;
  /** Wins only: the $WORD those wins paid. */
  amount?: number;
  /** How many of the account's wallets count toward this row, when more than one. */
  wallets?: number;
}

/**
 * The leaderboards, most first, at most `top` rows each, one row per PLAYER: every wallet in an
 * account (Link another wallet, lib/db/walletLinks.ts) counts toward the account's row, summed
 * before the cut, so two wallets that each miss the top 25 can make it together.
 * - words: words owned (staked or held); ties broken by UPPERCASE letters, total letters, earliest word card #, then address.
 * - letters: every letter a wallet has, loose or spelled into its words (5 per word); ties broken by UPPERCASE letters, words, then address.
 * - raised: UPPERCASE letters, loose or in words; ties broken by words, total letters, then address.
 * - wins: jackpot wins; ties broken by $WORD won, words owned, then address.
 */
export function buildLeaderboards(
  s: WorldSnapshot,
  top = 25,
  accountOf: (address: string) => string = (a) => a.toLowerCase(),
): Record<BoardKey, BoardRow[]> {
  const words = new Map<string, number>();
  const letters = new Map<string, number>();
  const raised = new Map<string, number>();
  const earliestWord = new Map<string, number>(); // account → smallest positive card # owned
  const contributors = new Map<string, Set<string>>(); // board:account → wallets with a nonzero part
  const add = (board: string, m: Map<string, number>, wallet: string, n: number) => {
    if (n <= 0) return;
    const a = accountOf(wallet);
    m.set(a, (m.get(a) ?? 0) + n);
    const key = `${board}:${a}`;
    const set = contributors.get(key) ?? new Set<string>();
    set.add(wallet.toLowerCase());
    contributors.set(key, set);
  };
  for (const w of s.words) {
    const a = accountOf(w.owner);
    add("words", words, w.owner, 1);
    add("letters", letters, w.owner, 5);
    add("raised", raised, w.owner, w.raised);
    if (w.number !== undefined && w.number > 0) {
      const prev = earliestWord.get(a);
      if (prev === undefined || w.number < prev) earliestWord.set(a, w.number);
    }
  }
  for (const [a, l] of Object.entries(s.letters)) {
    add("letters", letters, a, l.lower + l.upper);
    add("raised", raised, a, l.upper);
  }
  const winsBy = new Map<string, { count: number; amount: number }>();
  for (const [a, w] of Object.entries(s.wins)) {
    if (w.count <= 0) continue;
    const acct = accountOf(a);
    const cur = winsBy.get(acct) ?? { count: 0, amount: 0 };
    winsBy.set(acct, { count: cur.count + w.count, amount: cur.amount + w.amount });
    const key = `wins:${acct}`;
    const set = contributors.get(key) ?? new Set<string>();
    set.add(a.toLowerCase());
    contributors.set(key, set);
  }
  const many = (board: string, address: string) => {
    const n = contributors.get(`${board}:${address}`)?.size ?? 1;
    return n > 1 ? { wallets: n } : {};
  };
  const earliestDiff = (x: string, y: string) => {
    const nx = earliestWord.get(x);
    const ny = earliestWord.get(y);
    if (nx === ny) return 0;
    if (nx === undefined) return 1;
    if (ny === undefined) return -1;
    return nx - ny;
  };
  const rank = (
    board: string,
    m: Map<string, number>,
    tieBreak: (x: string, y: string) => number,
  ) =>
    [...m.entries()]
      .filter(([, v]) => v > 0)
      .sort((x, y) => y[1] - x[1] || tieBreak(x[0], y[0]) || x[0].localeCompare(y[0]))
      .slice(0, top)
      .map(([address, value]) => ({ address, value, ...many(board, address) }));
  const wins = [...winsBy.entries()]
    .sort(
      (x, y) =>
        y[1].count - x[1].count ||
        y[1].amount - x[1].amount ||
        (words.get(y[0]) ?? 0) - (words.get(x[0]) ?? 0) ||
        x[0].localeCompare(y[0]),
    )
    .slice(0, top)
    .map(([address, w]) => ({ address, value: w.count, amount: w.amount, ...many("wins", address) }));
  return {
    words: rank(
      "words",
      words,
      (x, y) => (raised.get(y) ?? 0) - (raised.get(x) ?? 0) || (letters.get(y) ?? 0) - (letters.get(x) ?? 0) || earliestDiff(x, y),
    ),
    letters: rank(
      "letters",
      letters,
      (x, y) => (raised.get(y) ?? 0) - (raised.get(x) ?? 0) || (words.get(y) ?? 0) - (words.get(x) ?? 0),
    ),
    raised: rank(
      "raised",
      raised,
      (x, y) => (words.get(y) ?? 0) - (words.get(x) ?? 0) || (letters.get(y) ?? 0) - (letters.get(x) ?? 0),
    ),
    wins,
  };
}

/**
 * Resetting monthly leaderboards (current UTC calendar month), grouped per account just like
 * `buildLeaderboards` so linked wallets sum together before the top-N cut:
 * - words: words spelled this month; ties broken by monthly UPPERCASE letters, monthly letters, then address.
 * - letters: letters opened this month; ties broken by monthly UPPERCASE letters, monthly words, then address.
 * - raised: letters raised to UPPERCASE this month; ties broken by monthly words, monthly letters, then address.
 * - wins: daily jackpots won this month; ties broken by $WORD won, monthly words, then address.
 */
export function buildMonthlyLeaderboards(
  m: MonthlyActivity,
  top = 25,
  accountOf: (address: string) => string = (a) => a.toLowerCase(),
): Record<BoardKey, BoardRow[]> {
  const contributors = new Map<string, Set<string>>();
  const sumCounts = (board: string, src: Record<string, number>) => {
    const out = new Map<string, number>();
    for (const [wallet, n] of Object.entries(src)) {
      if (n <= 0) continue;
      const acct = accountOf(wallet);
      out.set(acct, (out.get(acct) ?? 0) + n);
      const key = `${board}:${acct}`;
      const set = contributors.get(key) ?? new Set<string>();
      set.add(wallet.toLowerCase());
      contributors.set(key, set);
    }
    return out;
  };
  const words = sumCounts("words", m.words);
  const letters = sumCounts("letters", m.letters);
  const raised = sumCounts("raised", m.raised);
  const many = (board: string, address: string) => {
    const n = contributors.get(`${board}:${address}`)?.size ?? 1;
    return n > 1 ? { wallets: n } : {};
  };
  const rank = (
    board: string,
    map: Map<string, number>,
    tieBreak: (x: string, y: string) => number,
  ) =>
    [...map.entries()]
      .filter(([, v]) => v > 0)
      .sort((x, y) => y[1] - x[1] || tieBreak(x[0], y[0]) || x[0].localeCompare(y[0]))
      .slice(0, top)
      .map(([address, value]) => ({ address, value, ...many(board, address) }));

  const winsBy = new Map<string, { count: number; amount: number }>();
  for (const [wallet, w] of Object.entries(m.wins)) {
    if (w.count <= 0) continue;
    const acct = accountOf(wallet);
    const cur = winsBy.get(acct) ?? { count: 0, amount: 0 };
    winsBy.set(acct, { count: cur.count + w.count, amount: cur.amount + w.amount });
    const key = `wins:${acct}`;
    const set = contributors.get(key) ?? new Set<string>();
    set.add(wallet.toLowerCase());
    contributors.set(key, set);
  }
  const wins = [...winsBy.entries()]
    .sort(
      (x, y) =>
        y[1].count - x[1].count ||
        y[1].amount - x[1].amount ||
        (words.get(y[0]) ?? 0) - (words.get(x[0]) ?? 0) ||
        x[0].localeCompare(y[0]),
    )
    .slice(0, top)
    .map(([address, w]) => ({ address, value: w.count, amount: w.amount, ...many("wins", address) }));

  return {
    words: rank(
      "words",
      words,
      (x, y) => (raised.get(y) ?? 0) - (raised.get(x) ?? 0) || (letters.get(y) ?? 0) - (letters.get(x) ?? 0),
    ),
    letters: rank(
      "letters",
      letters,
      (x, y) => (raised.get(y) ?? 0) - (raised.get(x) ?? 0) || (words.get(y) ?? 0) - (words.get(x) ?? 0),
    ),
    raised: rank(
      "raised",
      raised,
      (x, y) => (words.get(y) ?? 0) - (words.get(x) ?? 0) || (letters.get(y) ?? 0) - (letters.get(x) ?? 0),
    ),
    wins,
  };
}
