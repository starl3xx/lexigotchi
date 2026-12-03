/**
 * The price keeper against the contracts' daily band (decisions.md #116; RepegKeeper.sol
 * `_clampRepeg`). On a suite with the band the keeper plans from the contract's own window
 * (`bandRefsFrom`), never from its rolling day: the fourteenth audit pass showed the two disagree
 * after a window restarts or an owner sets a price, and then every run asked for a move the
 * contract refused, for up to a day.
 *
 * `contractAccepts` is `_clampRepeg` line for line, so these hold the keeper to the contract.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DEFAULT_POLICY, planRepeg, type DayRefs, type LivePrice, type PricePoint } from "@/lib/keeper/repeg";
import { REPEG_DAY_S, bandRefsFrom, dayRefsFrom, pricesUnchanged, type BandWindow } from "@/lib/keeper/repegRun";

const SOL = readFileSync(resolve(process.cwd(), "contracts/src/RepegKeeper.sol"), "utf8");
const solConst = (name: string) => {
  const m = SOL.match(new RegExp(`${name}\\s*=\\s*([0-9_]+)(\\s*days)?;`));
  if (!m) throw new Error(`${name} not found in RepegKeeper.sol`);
  return Number(m[1].replace(/_/g, "")) * (m[2] ? 86_400 : 1);
};
const DAY_CAP_BPS = BigInt(solConst("REPEG_DAY_CAP_BPS"));
const MAX_MOVE_BPS = 2_000; // Deploy.s.sol's MAX_MOVE_BPS default

/** One price on chain: its current value and its band window. */
interface Chain {
  current: bigint;
  window: BandWindow;
}

/** `_clampRepeg`, line for line: applies the move and returns null, or names the revert. */
function contractAccepts(c: Chain, next: bigint, now: number): null | "RepegTooLarge" | "RepegPastDayCap" {
  if (next === c.current) return null;
  if (c.current === 0n || next === 0n) return "RepegTooLarge";
  const delta = next > c.current ? next - c.current : c.current - next;
  if (delta * 10_000n > c.current * BigInt(MAX_MOVE_BPS)) return "RepegTooLarge";
  const w = { ...c.window };
  if (w.since === 0n || BigInt(now) >= w.since + BigInt(REPEG_DAY_S)) {
    w.ref = c.current;
    w.since = BigInt(now);
  }
  const drift = next > w.ref ? next - w.ref : w.ref - next;
  if (drift * 10_000n > w.ref * DAY_CAP_BPS) return "RepegPastDayCap";
  c.window = w;
  c.current = next;
  return null;
}

const live = (priceUsd: number): LivePrice => ({ priceUsd, reserveUsd: 20_000, source: "onchain" });
const point = (current: bigint, targetUsd: number): PricePoint => ({ item: "roll", currentWei: current, targetUsd });
const H = 3_600;
/** A real block time: the contract reads `since` 0 as "no window", so a test clock must not start at 0. */
const T0 = 1_764_000_000;
/** $1 at `price` USD per $WORD is 1/price $WORD: a target of `tokens` $WORD for a $1 roll. */
const priceFor = (tokens: number) => 1 / tokens;
const T = (n: bigint) => n * 10n ** 18n;

/** The keeper's move for one run on a band contract, or null when it plans none. */
function keeperMove(c: Chain, targetTokens: number, now: number): bigint | null {
  const p = point(c.current, 1);
  const refs: DayRefs = bandRefsFrom({ roll: c.window }, [p], now);
  const plan = planRepeg(live(priceFor(targetTokens)), [p], MAX_MOVE_BPS, DEFAULT_POLICY, refs);
  if (!plan.ok) throw new Error(plan.reason);
  return plan.moves[0]?.toWei ?? null;
}

describe("the keeper's 25% is the contract's", () => {
  it("DEFAULT_POLICY.dayCapBps and REPEG_DAY are RepegKeeper.sol's", () => {
    expect(BigInt(DEFAULT_POLICY.dayCapBps)).toBe(DAY_CAP_BPS);
    expect(REPEG_DAY_S).toBe(solConst("REPEG_DAY"));
  });
});

describe("bandRefsFrom: the reference the contract will measure the next move from", () => {
  const p = point(T(95n), 1);
  it("the open window's ref", () => {
    expect(bandRefsFrom({ roll: { ref: T(80n), since: 1_000n } }, [p], 1_000 + 5 * 60)).toEqual({ roll: T(80n) });
  });
  it("the current price when no window is open: none yet, cleared by an owner setter, or run out", () => {
    expect(bandRefsFrom({}, [p], 0)).toEqual({ roll: T(95n) });
    expect(bandRefsFrom({ roll: { ref: 0n, since: 0n } }, [p], 5_000)).toEqual({ roll: T(95n) });
    expect(bandRefsFrom({ roll: { ref: T(80n), since: 1_000n } }, [p], 1_000 + REPEG_DAY_S)).toEqual({ roll: T(95n) });
  });
});

describe("every move the keeper plans is one the contract accepts", () => {
  it("the audit's restart case: the keeper reaches the contract's top, where the rolling day was refused", () => {
    // Window A opens at 100; the keeper moves 100 → 95, then 95 → 80 twenty hours later.
    const c: Chain = { current: T(100n), window: { ref: 0n, since: 0n } };
    expect(contractAccepts(c, T(95n), T0)).toBeNull();
    expect(contractAccepts(c, T(80n), T0 + 20 * H)).toBeNull();
    // Window A runs out; a move at 24h05 opens window B at 80 (80 → 95, inside 80 × 1.25 = 100).
    expect(contractAccepts(c, T(95n), T0 + 24 * H + 300)).toBeNull();
    // The target jumps to 120. The rolling day (its oldest event's oldPrice: 95) asks for 115,
    // which the contract refuses: 35 from 80 is past 25%.
    const rolling = dayRefsFrom([{ priceId: "0x" + Buffer.from("rollPrice").toString("hex").padEnd(64, "0"), oldPrice: T(95n), blockNumber: 1n, logIndex: 0 }], ["roll"]);
    const rollingPlan = planRepeg(live(priceFor(120)), [point(c.current, 1)], MAX_MOVE_BPS, DEFAULT_POLICY, rolling);
    expect(rollingPlan.ok && contractAccepts({ ...c, window: { ...c.window } }, rollingPlan.moves[0].toWei, T0 + 24 * H + 600)).toBe("RepegPastDayCap");
    // The band's own reference (80) plans exactly to the contract's top, and it lands.
    const next = keeperMove(c, 120, T0 + 24 * H + 600);
    expect(next).toBe(T(100n));
    expect(contractAccepts(c, next!, T0 + 24 * H + 600)).toBeNull();
  });

  it("the audit's owner case: after setRollPrice the keeper starts a new window at the owner's price", () => {
    // The keeper moved 1000 → 960 an hour ago (window open at 1000); the owner then set 2000,
    // which cleared the window. $WORD halves: the target is 4000.
    const c: Chain = { current: T(2_000n), window: { ref: 0n, since: 0n } };
    const next = keeperMove(c, 4_000, T0 + 2 * H);
    // One step of maxMoveBps (one bps inside): the rolling day (ref 1000) planned no move at all.
    expect(next).toBe(T(2_399_800n) / 1_000n);
    expect(contractAccepts(c, next!, T0 + 2 * H)).toBeNull();
    // The next run is inside the new window (ref 2000): it stops at 2500, the window's top.
    const again = keeperMove(c, 4_000, T0 + 2 * H + 300);
    expect(again).toBe(T(2_500n));
    expect(contractAccepts(c, again!, T0 + 2 * H + 300)).toBeNull();
    expect(keeperMove(c, 4_000, T0 + 2 * H + 600)).toBeNull(); // at the top: nothing until the window runs out
  });

  it("over three weeks of a moving $WORD, at one run every five minutes, the contract refuses nothing", () => {
    // A seeded walk: the target wanders and sometimes jumps; an owner reset now and then.
    let seed = 7;
    const rand = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
    const c: Chain = { current: T(1_000_000n), window: { ref: 0n, since: 0n } };
    let target = 1_000_000;
    let moves = 0;
    for (let now = T0; now < T0 + 21 * 24 * H; now += 300) {
      const r = rand();
      target = Math.max(10_000, Math.round(target * (r < 0.01 ? 0.6 : r < 0.02 ? 1.7 : 1 + (rand() - 0.5) * 0.02)));
      if (rand() < 0.001) {
        // an owner setter: a new price, and the window cleared
        c.current = T(BigInt(Math.round(target * (0.5 + rand()))));
        c.window = { ref: 0n, since: 0n };
      }
      const next = keeperMove(c, target, now);
      if (next === null) continue;
      expect(contractAccepts(c, next, now), `at ${(now - T0) / H} h: ${c.current} → ${next}`).toBeNull();
      moves++;
    }
    expect(moves).toBeGreaterThan(100);
  });
});

describe("pricesUnchanged: the keeper never sends a plan built before an owner price change", () => {
  const pack: PricePoint = { item: "pack", currentWei: T(1_000n), targetUsd: 1 };
  const daily: PricePoint = { item: "daily", currentWei: T(200n), targetUsd: 0.1 };
  it("sends when every price still reads what the plan read", () => {
    expect(pricesUnchanged([pack, daily], [T(1_000n), T(200n)])).toBe(true);
  });
  it("skips when the owner moved either price, even the one the plan leaves alone", () => {
    // The audit's case: the plan moves the pack only; the owner set the daily to 240 meanwhile.
    // Sending would pass 200 back for the daily, inside the band the owner's setter just cleared.
    expect(pricesUnchanged([pack, daily], [T(1_000n), T(240n)])).toBe(false);
    expect(pricesUnchanged([pack, daily], [T(700n), T(200n)])).toBe(false);
  });
  it("never reads a short answer as unchanged", () => {
    expect(pricesUnchanged([pack, daily], [T(1_000n)])).toBe(false);
  });
});
