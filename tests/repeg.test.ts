/**
 * The price keeper's planner (src/lib/keeper/repeg.ts): every guard that stands between a price
 * feed and a change to what players pay.
 */
import { describe, it, expect } from "vitest";
import { DEFAULT_POLICY, planRepeg, targetWei, type LivePrice, type PricePoint } from "@/lib/keeper/repeg";

const WEI = 10n ** 18n;
const live = (priceUsd: number, over: Partial<LivePrice> = {}): LivePrice => ({
  priceUsd,
  reserveUsd: 20_000,
  source: "onchain",
  ...over,
});
// $1 pack at $2.5e-7 per $WORD = 4,000,000 $WORD
const PEG = 2.5e-7;
const pack = (currentTokens: bigint): PricePoint => ({ item: "pack", currentWei: currentTokens * WEI, targetUsd: 1 });

describe("planRepeg guards", () => {
  it("never moves money on the oracle's fallback constant", () => {
    expect(planRepeg(live(PEG, { source: "fallback" }), [pack(1_000_000n)], 2000)).toEqual({ ok: false, reason: "fallback_price" });
  });

  it("never moves money on one source alone: only a price the two sources agree on (decisions.md #78)", () => {
    expect(planRepeg(live(PEG, { source: "geckoterminal" }), [pack(1_000_000n)], 2000)).toEqual({ ok: false, reason: "unchecked_price" });
  });

  it("refuses a thin pool, or one whose depth is unknown", () => {
    expect(planRepeg(live(PEG, { reserveUsd: 4_999 }), [pack(1_000_000n)], 2000)).toEqual({ ok: false, reason: "thin_liquidity" });
    expect(planRepeg(live(PEG, { reserveUsd: null }), [pack(1_000_000n)], 2000)).toEqual({ ok: false, reason: "thin_liquidity" });
  });

  it("refuses a nonsense price", () => {
    expect(planRepeg(live(0), [pack(1n)], 2000)).toEqual({ ok: false, reason: "bad_price" });
    expect(planRepeg(live(Number.NaN), [pack(1n)], 2000)).toEqual({ ok: false, reason: "bad_price" });
  });

  it("leaves a price within 1% alone, and moves one just past it", () => {
    expect(DEFAULT_POLICY.driftBps).toBe(100);
    expect(planRepeg(live(PEG), [pack(3_970_000n)], 2000)).toEqual({ ok: true, moves: [] }); // 0.76% off
    const plan = planRepeg(live(PEG), [pack(3_940_000n)], 2000); // 1.5% off
    expect(plan).toEqual({ ok: true, moves: [{ item: "pack", fromWei: 3_940_000n * WEI, toWei: 4_000_000n * WEI, clamped: false }] });
  });

  it("never touches a zero price: the free daily stays free", () => {
    const daily: PricePoint = { item: "daily", currentWei: 0n, targetUsd: 0 };
    expect(planRepeg(live(PEG), [daily], 2000)).toEqual({ ok: true, moves: [] });
  });

  it("does nothing when repeg is disabled onchain (maxMoveBps 0)", () => {
    expect(planRepeg(live(PEG), [pack(1_000_000n)], 0)).toEqual({ ok: true, moves: [] });
  });
});

describe("planRepeg moves", () => {
  it("moves straight to the target when it is inside the band", () => {
    const plan = planRepeg(live(PEG), [pack(3_500_000n)], 2000); // target 4.0M, +14.3%
    expect(plan).toEqual({ ok: true, moves: [{ item: "pack", fromWei: 3_500_000n * WEI, toWei: 4_000_000n * WEI, clamped: false }] });
  });

  it("clamps a big gap one bps inside the onchain band, both directions", () => {
    const up = planRepeg(live(PEG), [pack(1_000_000n)], 2000);
    const down = planRepeg(live(PEG), [pack(10_000_000n)], 2000);
    if (!up.ok || !down.ok) throw new Error("expected plans");
    expect(up.moves[0]).toMatchObject({ toWei: 1_199_900n * WEI, clamped: true }); // +19.99%
    expect(down.moves[0]).toMatchObject({ toWei: 8_001_000n * WEI, clamped: true }); // −19.99%
  });

  it("would pass the contract's own clamp check (delta × 10000 ≤ current × maxMoveBps)", () => {
    for (const current of [1n, 7n, 999_999n, 1_234_567n, 10_000_000n]) {
      const plan = planRepeg(live(PEG), [pack(current)], 2000);
      if (!plan.ok) throw new Error("expected a plan");
      for (const m of plan.moves) {
        const delta = m.toWei > m.fromWei ? m.toWei - m.fromWei : m.fromWei - m.toWei;
        expect(delta * 10_000n <= m.fromWei * 2000n).toBe(true);
        expect(m.toWei > 0n).toBe(true);
      }
    }
  });

  it("the tighter of the onchain band and the 25% policy cap wins", () => {
    const plan = planRepeg(live(PEG), [pack(1_000_000n)], 10_000); // onchain allows 100%
    if (!plan.ok) throw new Error("expected a plan");
    expect(plan.moves[0].toWei).toBe(1_249_900n * WEI); // capped at the 25% policy
    expect(DEFAULT_POLICY.policyCapBps).toBe(2_500);
  });
});

describe("the rolling 24-hour cap (decisions.md #78)", () => {
  // A day ago the pack was 1.0M $WORD; $WORD has since fallen to a quarter, so the target is 4.0M.
  const dayAgo = { pack: 1_000_000n * WEI };

  it("never moves a price more than 25% from its price 24 hours ago", () => {
    expect(DEFAULT_POLICY.dayCapBps).toBe(2_500);
    const plan = planRepeg(live(PEG), [pack(1_200_000n)], 2000, DEFAULT_POLICY, dayAgo); // already +20% today
    expect(plan).toEqual({ ok: true, moves: [{ item: "pack", fromWei: 1_200_000n * WEI, toWei: 1_250_000n * WEI, clamped: true }] });
    // at the day's edge, nothing more moves until the window slides
    expect(planRepeg(live(PEG), [pack(1_250_000n)], 2000, DEFAULT_POLICY, dayAgo)).toEqual({ ok: true, moves: [] });
  });

  it("caps a fall the same way", () => {
    // Back up toward a $1 target of 1.0M: inside the day's band, so only the run's 20% band holds it.
    const plan = planRepeg(live(1e-6), [pack(800_000n)], 2000, DEFAULT_POLICY, dayAgo);
    expect(plan).toEqual({ ok: true, moves: [{ item: "pack", fromWei: 800_000n * WEI, toWei: 959_920n * WEI, clamped: true }] });
    // Down toward 100K: the day's floor is 750K (25% under a day ago), and no run goes below it.
    const deep = planRepeg(live(1e-5), [pack(800_000n)], 2000, DEFAULT_POLICY, dayAgo);
    expect(deep).toEqual({ ok: true, moves: [{ item: "pack", fromWei: 800_000n * WEI, toWei: 750_000n * WEI, clamped: true }] });
  });

  it("only ever limits a move: a price already past the day's band is never moved away from its target", () => {
    // The pack sits at 1.3M (past 1.25M: the window slid, or the owner set it). The target is
    // higher still: nothing moves, never back down toward the band.
    expect(planRepeg(live(PEG), [pack(1_300_000n)], 2000, DEFAULT_POLICY, dayAgo)).toEqual({ ok: true, moves: [] });
    // The target is lower (back toward the band): it moves there, as far as the run allows.
    const back = planRepeg(live(1e-6), [pack(1_300_000n)], 2000, DEFAULT_POLICY, dayAgo); // target 1.0M
    expect(back).toEqual({ ok: true, moves: [{ item: "pack", fromWei: 1_300_000n * WEI, toWei: 1_040_130n * WEI, clamped: true }] });
  });

  it("closes a 30% jump in steps that never pass the day's cap, run after run", () => {
    // $WORD falls 30% at once: the pack's target goes from 4.0M to about 5.71M $WORD.
    let current = 4_000_000n * WEI;
    const ref = { pack: current };
    const price = PEG * 0.7;
    for (let run = 0; run < 12; run++) {
      const plan = planRepeg(live(price), [{ item: "pack", currentWei: current, targetUsd: 1 }], 2000, DEFAULT_POLICY, ref);
      if (!plan.ok) throw new Error("expected a plan");
      if (plan.moves.length === 0) break;
      current = plan.moves[0].toWei;
      expect(current <= (ref.pack * 12_500n) / 10_000n).toBe(true);
    }
    expect(current).toBe(5_000_000n * WEI); // 25% over the day's start: the rest waits for the window
  });
});

describe("targetWei", () => {
  it("is whole tokens of the USD target at the live price", () => {
    expect(targetWei(1, PEG)).toBe(4_000_000n * WEI);
    expect(targetWei(0.25, PEG)).toBe(1_000_000n * WEI);
  });
});
