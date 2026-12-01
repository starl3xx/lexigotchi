// @vitest-environment jsdom
/**
 * A round of rolls (decisions.md #94; starl3xx, 2026-11-30: "I would only consider it possible if it
 * retained the same relative odds"): several loose letters rolled at once, each an ordinary roll at
 * its own odds and its own full fee. Pinned here: the rules (components/game/rollRound.ts), the
 * practice game's round, and the sheet's money rule (a round that may be paid is never offered again
 * until it is finished; a roll still finishing is never shown as a miss).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, renderHook, screen, fireEvent, cleanup, act } from "@testing-library/react";
import type { ReactNode } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DEFAULT_PARAMS, rollSuccessProbability } from "@/lib/params";
import {
  ROUND_MAX,
  allRaisedPercent,
  pickForMe,
  raisedChances,
  roundHeadline,
  roundLetters,
  tally,
  togglePick,
  type RoundOutcome,
} from "@/components/game/rollRound";

window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
vi.mock("@/components/game/DailyUnlock", () => ({ useDailyEligibility: () => ({ eligible: false, checking: false }) }));

const { GameCtx, GameProvider, useGame } = await import("@/components/game/state");
const { RollRoundSheet } = await import("@/components/game/sheets/RollRoundSheet");
type GameApi = ReturnType<typeof useGame>;

afterEach(cleanup);

describe("the round's rules", () => {
  it("the limit is params.ts's, and the contract's own limit (one roll per letter) is above it", () => {
    expect(ROUND_MAX).toBe(DEFAULT_PARAMS.roll.roundMax);
    expect(ROUND_MAX).toBeGreaterThan(1);
    expect(ROUND_MAX).toBeLessThanOrEqual(26);
  });

  it("offers one of each lowercase letter the connected wallet holds, a to z", () => {
    const lower = Array(26).fill(0);
    lower[4] = 3; // e ×3: still one roll in a round
    lower[16] = 1;
    lower[0] = 1;
    expect(roundLetters(lower)).toEqual([0, 4, 16]);
    expect(roundLetters([])).toEqual([]);
  });

  it("picks for the player by the best odds first, then a to z, up to the limit", () => {
    const pity = Array(26).fill(0);
    pity[25] = 3; // z has three misses behind it
    pity[2] = 1;
    expect(pickForMe([0, 1, 2, 3, 4, 5, 25], pity, 3)).toEqual([25, 2, 0]);
    expect(pickForMe([7, 3], pity)).toEqual([3, 7]);
  });

  it("a pick never passes the limit, and a second tap leaves a letter out", () => {
    let p: number[] = [];
    for (let i = 0; i < ROUND_MAX + 2; i++) p = togglePick(p, i);
    expect(p).toHaveLength(ROUND_MAX);
    expect(togglePick(p, 0)).not.toContain(0);
  });

  it("the chance of each number raised is each letter's own odds multiplied out (three at 40%: 6.4% all three)", () => {
    const [none, one, two, three] = raisedChances([0.4, 0.4, 0.4]);
    expect(none).toBeCloseTo(0.216, 10);
    expect(one).toBeCloseTo(0.432, 10);
    expect(two).toBeCloseTo(0.288, 10);
    expect(three).toBeCloseTo(0.064, 10);
    const mixed = raisedChances([0.4, 0.7, 0.85]);
    expect(mixed.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(mixed[3]).toBeCloseTo(0.4 * 0.7 * 0.85, 12);
    expect(allRaisedPercent(Array(26).fill(0), [0, 1, 2])).toBe(6);
  });

  it("a roll still finishing is never counted as a miss", () => {
    expect(tally([{ idx: 0, success: true }, { idx: 1, success: false }, { idx: 2, success: null }])).toEqual({ raised: 1, missed: 1, finishing: 1 });
    expect(roundHeadline([{ idx: 0, success: true }, { idx: 1, success: true }, { idx: 2, success: true }])).toBe("All 3 raised!");
    expect(roundHeadline([{ idx: 0, success: true }, { idx: 1, success: false }])).toBe("1 of 2 raised!");
    expect(roundHeadline([{ idx: 0, success: false }, { idx: 1, success: false }])).toBe("No luck this time");
    expect(roundHeadline([{ idx: 0, success: false }, { idx: 1, success: null }])).toBe("Still rolling");
  });
});

describe("the practice game's round", () => {
  const wrapper = ({ children }: { children: ReactNode }) => <GameProvider>{children}</GameProvider>;

  it("rolls each letter once, at its own odds, for one full roll fee each", () => {
    const { result } = renderHook(() => useGame(), { wrapper });
    const letters = roundLetters(result.current.state.lower).slice(0, 3);
    expect(letters.length).toBe(3);
    const before = result.current.state;
    let out!: RoundOutcome;
    act(() => {
      out = result.current.rollMany(letters) as RoundOutcome;
    });
    expect(out.status).toBe("rolled");
    if (out.status !== "rolled") return;
    expect(out.results.map((r) => r.idx)).toEqual(letters);
    const after = result.current.state;
    expect(before.balance - after.balance).toBeCloseTo(result.current.price("roll") * 3, 6);
    for (const r of out.results) {
      expect(typeof r.success).toBe("boolean");
      if (r.success) {
        expect(after.upper[r.idx]).toBe(before.upper[r.idx] + 1);
        expect(after.lower[r.idx]).toBe(before.lower[r.idx] - 1);
        expect(after.pity[r.idx]).toBe(0);
      } else {
        expect(after.lower[r.idx]).toBe(before.lower[r.idx]); // a miss never harms the letter
        expect(after.pity[r.idx]).toBe(before.pity[r.idx] + 1);
      }
    }
  });

  it("refuses a repeated letter, one not held, or more than the limit, and charges nothing", () => {
    const { result } = renderHook(() => useGame(), { wrapper });
    const held = roundLetters(result.current.state.lower);
    const notHeld = Array.from({ length: 26 }, (_, i) => i).find((i) => !held.includes(i));
    const before = result.current.state.balance;
    const tries: number[][] = [[held[0], held[0]], [], Array.from({ length: ROUND_MAX + 1 }, (_, i) => i)];
    if (notHeld !== undefined) tries.push([held[0], notHeld]);
    for (const t of tries) {
      act(() => {
        expect((result.current.rollMany(t) as RoundOutcome).status).toBe("not-started");
      });
    }
    expect(result.current.state.balance).toBe(before);
  });
});

describe("the sheet", () => {
  const lower = Array(26).fill(0);
  [0, 4, 16, 25].forEach((i) => (lower[i] = 1));

  function fakeGame(over: Partial<GameApi> = {}) {
    let settle!: (o: RoundOutcome) => void;
    const rollMany = vi.fn(() => new Promise<RoundOutcome>((resolve) => (settle = resolve)));
    const api = {
      state: { lower, upper: Array(26).fill(0), pity: Array(26).fill(0), wallets: null, sheet: { kind: "rollRound" } },
      rollRounds: true,
      rollProb: (p: number) => rollSuccessProbability(p),
      price: () => 2,
      canAfford: () => true,
      closeSheet: vi.fn(),
      openSheet: vi.fn(),
      toast: vi.fn(),
      rollMany,
      ...over,
    } as unknown as GameApi;
    return { api, rollMany, settle: (o: RoundOutcome) => settle(o) };
  }
  const show = (api: GameApi, picked?: number[]) =>
    render(
      <GameCtx.Provider value={api}>
        <RollRoundSheet picked={picked} />
      </GameCtx.Provider>,
    );
  const pass = async () => {
    await act(async () => {
      await Promise.resolve();
    });
  };

  beforeEach(() => vi.useRealTimers());

  it("prices the round as one roll per letter, and says the chance that all of them are raised", () => {
    show(fakeGame().api, [0, 4, 16]);
    expect(screen.getByRole("button", { name: /^Roll 3 letters · 6 \$WORD/ })).toBeTruthy();
    expect(screen.getByText(/All 3 raised at once/).textContent).toContain("6%");
  });

  it("rolls the letters picked, and shows each one's own result", async () => {
    const g = fakeGame();
    show(g.api, [0, 4, 16]);
    fireEvent.click(screen.getByRole("button", { name: /^Roll 3 letters/ }));
    expect(g.rollMany).toHaveBeenCalledWith([0, 4, 16]);
    g.settle({ status: "rolled", results: [{ idx: 0, success: true }, { idx: 4, success: false }, { idx: 16, success: true }] });
    await pass();
    expect(screen.getByText("2 of 3 raised!")).toBeTruthy();
    // The miss can roll again, alone, at one roll's price.
    fireEvent.click(screen.getByRole("button", { name: /^Roll it again · 2 \$WORD/ }));
    expect(g.rollMany).toHaveBeenLastCalledWith([4]);
  });

  it("shows only the letters the round rolled (an unfinished roll finished instead), never the rest as finishing", async () => {
    const g = fakeGame();
    show(g.api, [0, 4, 16]);
    fireEvent.click(screen.getByRole("button", { name: /^Roll 3 letters/ }));
    g.settle({ status: "rolled", results: [{ idx: 4, success: false }], note: "These rolls were already paid for." });
    await pass();
    expect(screen.getByText("No luck this time")).toBeTruthy();
    expect(screen.queryByText("Finishing")).toBeNull();
    expect(screen.getAllByText(/^Next/)).toHaveLength(1);
    expect(screen.getByRole("button", { name: /^Roll it again/ })).toBeTruthy();
  });

  it("result tiles are drawn large enough to show the letter's face (rolling, a raise, a shrug)", () => {
    // The rig draws a face from 60 px (TileCharacter's auto detail); under it, only the glyph.
    const src = readFileSync(resolve(__dirname, "../src/components/game/sheets/RollRoundSheet.tsx"), "utf8");
    const sizes = [...src.matchAll(/upper=\{win\} state=\{state_\} size=\{(\d+)\}/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBe(1);
    expect(sizes[0]).toBeGreaterThanOrEqual(60);
  });

  it("nothing spent (cancelled): back to the pick, the same letters still picked", async () => {
    const g = fakeGame();
    show(g.api, [0, 4]);
    fireEvent.click(screen.getByRole("button", { name: /^Roll 2 letters/ }));
    g.settle({ status: "not-started" });
    await pass();
    expect(screen.getByRole("button", { name: /^Roll 2 letters/ })).toBeTruthy();
  });

  it("a roll still finishing is said, never shown as a miss, and nothing is offered again while it is", async () => {
    const g = fakeGame();
    show(g.api, [0, 4]);
    fireEvent.click(screen.getByRole("button", { name: /^Roll 2 letters/ }));
    g.settle({ status: "rolled", results: [{ idx: 0, success: false }, { idx: 4, success: null }], note: "Your rolls are paid for." });
    await pass();
    expect(screen.getByText("Still rolling")).toBeTruthy();
    expect(screen.getByText("Finishing")).toBeTruthy();
    expect(screen.getByText("Your rolls are paid for.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /again/ })).toBeNull();
    expect(screen.getByRole("button", { name: /we’ll finish it/ })).toBeTruthy();
  });

  it("a rejected round is treated as paid: no roll is offered again", async () => {
    let fail!: (e: unknown) => void;
    const rollMany = vi.fn(() => new Promise<RoundOutcome>((_, reject) => (fail = reject)));
    show(fakeGame({ rollMany } as Partial<GameApi>).api, [0, 4]);
    fireEvent.click(screen.getByRole("button", { name: /^Roll 2 letters/ }));
    fail(new Error("lost"));
    await pass();
    expect(screen.getByText("Still rolling")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Roll / })).toBeNull();
  });

  it("can't be rolled without a pick or the $WORD for every letter", () => {
    show(fakeGame({ canAfford: () => false }).api, [0, 4]);
    expect((screen.getByRole("button", { name: /^Roll 2 letters/ }) as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    show(fakeGame().api);
    expect((screen.getByRole("button", { name: "Pick letters to roll" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
