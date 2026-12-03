/**
 * One run of the price keeper (decisions.md #78): every five minutes from `/api/cron/repeg`, and by
 * hand from the keeper CLI (`createKeeper`'s `repeg` job). The rules are lib/keeper/repeg.ts (pure);
 * this file reads the chain, applies them, and sends.
 *
 * Per contract, in order: is this key its `priceKeeper` (else skip); is it inside the contract's
 * five-minute `REPEG_COOLDOWN` (skip: the call could only revert `RepegTooSoon`); the plan; only
 * when the plan moves something, the day's reference and the plan again; a simulation; then the
 * send, and its receipt. The day's reference is the contract's own daily band where the registry
 * says it has one (`repegDayCapsOn`: each price's `repegDay` window, decisions.md #116), else the
 * contract's `Repegged` events of the last 24 hours (the keeper's rolling day). A failure on one
 * contract never stops the others. A DISTINCT hot key (PRICE_KEEPER_PRIVATE_KEY), never the
 * owner's and never the resolution keeper's: the cron and the daily keeper would race one nonce.
 */
import { createWalletClient, parseAbiItem, publicActions, stringToHex, type PublicClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { rpcTransport } from "@/lib/onchain/transport";
import { ACTIVE_CHAIN } from "@/lib/onchain/chain";
import { addressOf, deployBlock, repegDayCapsOn } from "@/lib/onchain/addresses";
import { BUILDER_DATA_SUFFIX } from "@/lib/onchain/builderCode";
import { lettersAbi, prestigeAbi, rollsAbi, stakingAbi, wordsAbi } from "@/lib/onchain/abis";
import { getPublicClient, readGameParams } from "@/lib/onchain/reads";
import { getLogsAdaptive } from "@/lib/onchain/logs";
import { DEFAULT_PARAMS } from "@/lib/params";
import { readRepegPrice, type CheckedPrice } from "@/lib/oracle/repegPrice";
import { planRepeg, type DayRefs, type PriceMove, type PricePoint, type RepegItem } from "@/lib/keeper/repeg";

/** The contracts' own REPEG_COOLDOWN (RepegKeeper.sol): one move per contract per five minutes. */
export const REPEG_COOLDOWN_S = 5 * 60;
/**
 * A contract whose cooldown ends within this many seconds is waited for in the same run. A move
 * lands some seconds after its run starts (the price, the reads, the log query, the simulation, the
 * receipt), so the next five-minute run starts a little BEFORE that contract's cooldown ends, and
 * without the wait it would move only every other run (Bugbot on #368). The wait drifts a few
 * seconds a run; past this it skips one run and starts again on time.
 */
export const COOLDOWN_WAIT_S = 40;

/** Seconds until a contract may move again (0 = now), or null when that is too far to wait for. */
export function cooldownWait(lastRepegAt: bigint, now: number, maxWaitS = COOLDOWN_WAIT_S): number | null {
  if (lastRepegAt === 0n) return 0;
  const left = Number(lastRepegAt) + REPEG_COOLDOWN_S - now;
  if (left <= 0) return 0;
  return left <= maxWaitS ? left : null;
}
/** Base makes a block every 2 seconds, on mainnet and Sepolia: a day is 43,200 blocks. */
export const DAY_BLOCKS = 43_200n;

/** Each price's id in the contract's `Repegged(bytes32 priceId, …)` event: the string, as bytes32. */
export const PRICE_IDS: Record<RepegItem, string> = {
  pack: "packPrice",
  daily: "dailyPrice",
  roll: "rollPrice",
  claim: "claimPrice",
  snack: "snackPrice",
  prestige: "prestigeFee",
  prestigeSnack: "snackCost",
};

const REPEGGED = parseAbiItem("event Repegged(bytes32 indexed priceId, uint256 oldPrice, uint256 newPrice)");

export type ContractKey = "letters" | "rolls" | "words" | "staking" | "prestige";

export interface ContractResult {
  key: ContractKey;
  result: "not_wired" | "cooling_down" | "in_band" | "moved" | "dry_run" | "failed" | "price_changed";
  moves: { item: RepegItem; from: string; to: string; clamped: boolean }[];
  tx?: string;
  error?: string;
}

export type RepegRun =
  | { status: "no_key" }
  | { status: "no_price"; price: CheckedPrice }
  | { status: "no_moves"; reason: string; price: CheckedPrice }
  | { status: "ran"; price: CheckedPrice; contracts: ContractResult[] };

/**
 * The price 24 hours ago for each item that moved since: the OLDEST `Repegged` in the window gives
 * its `oldPrice`. Pure, so the window's rule is tested without a chain.
 */
export function dayRefsFrom(events: readonly { priceId: string; oldPrice: bigint; blockNumber: bigint; logIndex: number }[], items: readonly RepegItem[]): DayRefs {
  const refs: DayRefs = {};
  const sorted = [...events].sort((a, b) => (a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1));
  for (const item of items) {
    const id = stringToHex(PRICE_IDS[item], { size: 32 }).toLowerCase();
    const first = sorted.find((e) => e.priceId.toLowerCase() === id);
    if (first) refs[item] = first.oldPrice;
  }
  return refs;
}

/** The contracts' REPEG_DAY (RepegKeeper.sol): how long a daily band's window stays open. */
export const REPEG_DAY_S = 24 * 60 * 60;

/** A price's window as the contract holds it (`repegDay(priceId)`): `since` 0 means none is open. */
export interface BandWindow {
  ref: bigint;
  since: bigint;
}

/**
 * On a contract with the daily band (decisions.md #116), the reference each item's NEXT move is
 * measured from, exactly as `_clampRepeg` measures it: the open window's `ref`, or, when no window
 * is open (none yet, the last one ran out, or an owner setter cleared it), the current price,
 * because the move itself opens a new window there. Pure, so the rule is tested against a copy of
 * the contract's check.
 *
 * It REPLACES the rolling day (`dayRefsFrom`) on such a contract, never adds to it: the two windows
 * disagree after a window restarts or an owner sets a price, and the rolling one then asked for
 * moves the contract refused (`RepegPastDayCap`) for up to a day, or held a price the owner had
 * reset (the fourteenth audit pass). A window still open at the plan and gone when the move lands
 * is safe while `maxMoveBps` is at most the band (Deploy's 20%): the new window starts at the
 * current price and one move stays inside it. Above 25%, that one run's simulation refuses the move
 * and the next run plans from the new window.
 */
export function bandRefsFrom(windows: Partial<Record<RepegItem, BandWindow>>, points: readonly PricePoint[], now: number): DayRefs {
  const refs: DayRefs = {};
  for (const p of points) {
    const w = windows[p.item];
    const open = !!w && w.since !== 0n && BigInt(now) < w.since + BigInt(REPEG_DAY_S);
    refs[p.item] = open ? w!.ref : p.currentWei;
  }
  return refs;
}

/**
 * True when every price still reads what the plan was built from. Each repeg call carries only the
 * new prices, an unmoved one passed through as read, so a call built before an owner price change
 * would set the owner's price back (inside the band, since the owner's setter cleared the window;
 * the fourteenth audit pass). Pure, so the rule is tested without a chain.
 */
export function pricesUnchanged(points: readonly PricePoint[], nowWei: readonly bigint[]): boolean {
  return points.length === nowWei.length && points.every((p, k) => p.currentWei === nowWei[k]);
}

/** Each candidate's band windows, in one multicall (`repegDay(bytes32)` per price). */
async function readBandRefsAll(
  client: PublicClient,
  wanted: readonly { address: `0x${string}`; points: readonly PricePoint[] }[],
  now: number,
): Promise<Map<string, DayRefs>> {
  const out = new Map<string, DayRefs>();
  const calls = wanted.flatMap((w) =>
    w.points.map((p) => ({ address: w.address, abi: rollsAbi, functionName: "repegDay" as const, args: [stringToHex(PRICE_IDS[p.item], { size: 32 })] as const })),
  );
  if (calls.length === 0) return out;
  // allowFailure false: a window that can't be read is never "no window" (the cap can't be kept).
  const read = (await client.multicall({ allowFailure: false, contracts: calls })) as unknown as (readonly [bigint, bigint])[];
  let k = 0;
  for (const w of wanted) {
    const windows: Partial<Record<RepegItem, BandWindow>> = {};
    for (const p of w.points) {
      const [ref, since] = read[k++];
      windows[p.item] = { ref, since: BigInt(since) };
    }
    out.set(w.address.toLowerCase(), bandRefsFrom(windows, w.points, now));
  }
  return out;
}

/**
 * The day's `Repegged` events of every contract about to move, in ONE log read (a public RPC
 * allows 200 blocks a request: a day is 216 of them, so one read for all, never one each).
 */
async function readDayRefsAll(
  client: PublicClient,
  wanted: readonly { address: `0x${string}`; items: readonly RepegItem[] }[],
  notBefore?: bigint,
): Promise<Map<string, DayRefs>> {
  const out = new Map<string, DayRefs>();
  if (wanted.length === 0) return out;
  // Never viem's cached block number (it keeps one for 4 s): a move made seconds ago must be in it.
  const latest = await client.getBlockNumber({ cacheTime: 0 });
  const floor = notBefore !== undefined && notBefore > deployBlock() ? notBefore : deployBlock();
  const from = latest > DAY_BLOCKS ? latest - DAY_BLOCKS : 0n;
  const logs = await getLogsAdaptive(client, { address: wanted.map((w) => w.address), event: REPEGGED, fromBlock: from > floor ? from : floor, toBlock: latest });
  for (const w of wanted) {
    const mine = logs.filter((l) => l.address.toLowerCase() === w.address.toLowerCase());
    out.set(
      w.address.toLowerCase(),
      dayRefsFrom(mine.map((l) => ({ priceId: l.args.priceId as string, oldPrice: l.args.oldPrice as bigint, blockNumber: l.blockNumber, logIndex: l.logIndex })), w.items),
    );
  }
  return out;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const whole = (wei: bigint) => (wei / 10n ** 18n).toString();
const moveOut = (m: PriceMove) => ({ item: m.item, from: whole(m.fromWei), to: whole(m.toWei), clamped: m.clamped });

export async function runRepeg(opts: {
  dry: boolean;
  env?: Record<string, string | undefined>;
  /** A price to use instead of reading one: for the fork check (scripts/repeg-fork-check.ts) only. */
  price?: CheckedPrice;
  /** The day's history starts no earlier than this block: for the fork check only (a fork's own blocks). */
  historyFrom?: bigint;
}): Promise<RepegRun> {
  const env = opts.env ?? process.env;
  const key = env.PRICE_KEEPER_PRIVATE_KEY?.trim();
  if (!key) {
    console.log("repeg: PRICE_KEEPER_PRIVATE_KEY not set — skipped");
    return { status: "no_key" };
  }
  const price = opts.price ?? (await readRepegPrice());
  if (!price.ok) {
    console.log(`repeg: no moves — ${price.reason} (onchain ${price.onchainUsd ?? "?"}, cross-check ${price.checkUsd ?? "?"})`);
    return { status: "no_price", price };
  }
  const account = privateKeyToAccount(key as `0x${string}`);
  const client = getPublicClient() as PublicClient;
  const [params, block] = await Promise.all([readGameParams(), client.getBlock()]);
  const now = Number(block.timestamp);
  // The wall clock when `now` was read: a wait for a cooldown is measured from here. The block's
  // time trails the wall clock, so this errs toward waiting a little long, never too short.
  const nowWall = Date.now();
  const P = DEFAULT_PARAMS.prices;
  const snackUsd = P.snack * DEFAULT_PARAMS.prestige.snacksPerAttempt;

  // One call per contract, each carrying ALL of that contract's prices (an unchanged one is
  // passed through as-is, which the contract treats as "no change").
  const targets = [
    { key: "letters" as const, abi: lettersAbi, fn: "repegPrices" as const,
      points: [{ item: "pack", currentWei: params.wei.pack, targetUsd: P.pack }, { item: "daily", currentWei: params.wei.daily, targetUsd: P.dailyMint }] },
    { key: "rolls" as const, abi: rollsAbi, fn: "repegRollPrice" as const,
      points: [{ item: "roll", currentWei: params.wei.roll, targetUsd: P.roll }] },
    { key: "words" as const, abi: wordsAbi, fn: "repegClaimPrice" as const,
      points: [{ item: "claim", currentWei: params.wei.claim, targetUsd: P.claim }] },
    { key: "staking" as const, abi: stakingAbi, fn: "repegSnackPrice" as const,
      points: [{ item: "snack", currentWei: params.wei.snack, targetUsd: P.snack }] },
    { key: "prestige" as const, abi: prestigeAbi, fn: "repegFees" as const,
      points: [
        { item: "prestige", currentWei: params.wei.prestigeFee, targetUsd: DEFAULT_PARAMS.prestige.commitFeeUsd },
        { item: "prestigeSnack", currentWei: params.wei.prestigeSnackCost, targetUsd: snackUsd },
      ] },
  ] satisfies { key: ContractKey; abi: unknown; fn: string; points: PricePoint[] }[];

  const w = createWalletClient({
    account,
    chain: ACTIVE_CHAIN,
    transport: rpcTransport(env.NEXT_PUBLIC_RPC_URL || undefined),
  }).extend(publicActions);

  // Pass 1: who may move, and who would. A contract that would is read for its day of history in
  // pass 2, all of them in one log read, and only then planned for real and sent.
  const results: ContractResult[] = [];
  type Candidate = (typeof targets)[number] & { address: `0x${string}`; maxMoveBps: number; readyIn: number };
  const candidates: Candidate[] = [];
  for (const t of targets) {
    const address = addressOf(t.key);
    const abi = t.abi as typeof lettersAbi;
    try {
      const [wired, maxMoveBps, lastRepegAt] = await Promise.all([
        client.readContract({ address, abi, functionName: "priceKeeper" }) as Promise<string>,
        client.readContract({ address, abi, functionName: "maxMoveBps" }) as Promise<number>,
        client.readContract({ address, abi, functionName: "lastRepegAt" }) as Promise<bigint>,
      ]);
      if (wired.toLowerCase() !== account.address.toLowerCase()) {
        console.log(`repeg: ${t.key} — this key is not its priceKeeper; skipped`);
        results.push({ key: t.key, result: "not_wired", moves: [] });
        continue;
      }
      const readyIn = cooldownWait(lastRepegAt, now);
      if (readyIn === null) {
        console.log(`repeg: ${t.key} — moved ${now - Number(lastRepegAt)} s ago; waits for its cooldown`);
        results.push({ key: t.key, result: "cooling_down", moves: [] });
        continue;
      }
      const plan = planRepeg(price.live, t.points, Number(maxMoveBps));
      if (!plan.ok) {
        console.log(`repeg: no moves — ${plan.reason}`); // the same reason for every contract
        return { status: "no_moves", reason: plan.reason, price };
      }
      if (plan.moves.length === 0) {
        results.push({ key: t.key, result: "in_band", moves: [] });
        continue;
      }
      candidates.push({ ...t, address, maxMoveBps: Number(maxMoveBps), readyIn });
    } catch (err) {
      const error = ((err as { shortMessage?: string }).shortMessage ?? (err as Error).message ?? "error").slice(0, 200);
      console.log(`repeg: ${t.key} failed — ${error}`);
      results.push({ key: t.key, result: "failed", moves: [], error });
    }
  }

  // Pass 2: the day's reference (the contracts' daily band, or the rolling day before it), then the
  // real plan, a simulation, and the send.
  let refs: Map<string, DayRefs>;
  try {
    refs = repegDayCapsOn()
      ? await readBandRefsAll(client, candidates.map((c) => ({ address: c.address, points: c.points })), now)
      : await readDayRefsAll(client, candidates.map((c) => ({ address: c.address, items: c.points.map((p) => p.item) })), opts.historyFrom);
  } catch (err) {
    // Without the day's history the cap can't be kept: move nothing this run.
    const error = ((err as Error).message ?? "error").slice(0, 200);
    console.log(`repeg: the day's history couldn't be read — ${error}; nothing moved`);
    for (const c of candidates) results.push({ key: c.key, result: "failed", moves: [], error: "day_history_unreadable" });
    return { status: "ran", price, contracts: results };
  }
  for (const t of candidates) {
    const abi = t.abi as typeof lettersAbi;
    try {
      const plan = planRepeg(price.live, t.points, t.maxMoveBps, undefined, refs.get(t.address.toLowerCase()) ?? {});
      if (!plan.ok) return { status: "no_moves", reason: plan.reason, price };
      if (plan.moves.length === 0) {
        results.push({ key: t.key, result: "in_band", moves: [] });
        continue;
      }
      const moves = plan.moves;
      for (const m of moves) {
        console.log(`repeg: ${t.key}.${m.item} ${whole(m.fromWei)} → ${whole(m.toWei)} $WORD${m.clamped ? " (capped; continues next run)" : ""}`);
      }
      if (opts.dry) {
        results.push({ key: t.key, result: "dry_run", moves: moves.map(moveOut) });
        continue;
      }
      if (t.readyIn > 0) {
        // Its cooldown ends in a few seconds: wait for it, plus a block, so the simulation below
        // runs on a block past it (the simulation stops an early send anyway).
        const until = nowWall + (t.readyIn + 3) * 1000;
        console.log(`repeg: ${t.key} — its cooldown ends in ${t.readyIn} s; waiting`);
        await sleep(Math.max(0, until - Date.now()));
      }
      // The prices again, just before the send: an owner price change since the run's first read
      // is the owner's to keep. The next run plans from it.
      const nowWei = (await client.multicall({
        allowFailure: false,
        contracts: t.points.map((p) => ({ address: t.address, abi, functionName: PRICE_IDS[p.item] as "packPrice" })),
      })) as bigint[];
      if (!pricesUnchanged(t.points, nowWei)) {
        console.log(`repeg: ${t.key} — its prices changed since this run read them (an owner setter); moved nothing`);
        results.push({ key: t.key, result: "price_changed", moves: [] });
        continue;
      }
      const next = t.points.map((p) => moves.find((m) => m.item === p.item)?.toWei ?? p.currentWei);
      const call = { address: t.address, abi, functionName: t.fn as "repegPrices", args: next as [bigint, bigint] };
      await w.simulateContract({ dataSuffix: BUILDER_DATA_SUFFIX, ...call }); // a revert stops here, unsent
      // ERC-8021: the keeper's writes are app writes too.
      const hash = await w.writeContract({ dataSuffix: BUILDER_DATA_SUFFIX, ...call });
      const rcpt = await w.waitForTransactionReceipt({ hash });
      console.log(`repeg: ${t.key} ${rcpt.status} in block ${rcpt.blockNumber} (${hash}), gas ${rcpt.gasUsed}`);
      results.push({ key: t.key, result: rcpt.status === "success" ? "moved" : "failed", moves: moves.map(moveOut), tx: hash });
    } catch (err) {
      const error = ((err as { shortMessage?: string }).shortMessage ?? (err as Error).message ?? "error").slice(0, 200);
      console.log(`repeg: ${t.key} failed — ${error}`);
      results.push({ key: t.key, result: "failed", moves: [], error });
    }
  }
  return { status: "ran", price, contracts: results };
}
