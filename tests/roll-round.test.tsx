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
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DEFAULT_PARAMS, rollSuccessProbability } from "@/lib/params";
import {
  ROUND_MAX,
  allRaisedPercent,
  nextWordRound,
  pickForMe,
  raisedChances,
  registerWordRoundLaunch,
  roundHeadline,
  roundLetters,
  sanitizeWordPick,
  tally,
  togglePick,
  toggleWordPosition,
  wordHasDuplicateLower,
  wordLowerPositions,
  wordRoundPositions,
  type RoundOutcome,
  type WordRoundOutcome,
} from "@/components/game/rollRound";

window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
vi.mock("@/components/game/DailyUnlock", () => ({ useDailyEligibility: () => ({ eligible: false, checking: false }) }));

const { GameCtx, GameProvider, useGame } = await import("@/components/game/state");
const { RollRoundSheet } = await import("@/components/game/sheets/RollRoundSheet");
const { WordRollRoundSheet } = await import("@/components/game/sheets/WordRollRoundSheet");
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

  it("result tiles render full character rigs (arms, legs, shoes, shadow) on the roll stage", () => {
    const src = readFileSync(resolve(__dirname, "../src/components/game/sheets/RollRoundSheet.tsx"), "utf8");
    const matches = [...src.matchAll(/upper=\{win\} state=\{state_\} size=\{(\d+)\} detail="full" fluid/g)].map((m) => Number(m[1]));
    expect(matches.length).toBe(1);
    expect(matches[0]).toBeGreaterThanOrEqual(60);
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

  it("can't be rolled without a pick or the $WORD for every letter, and links straight to Get more when short", () => {
    const g = fakeGame({ canAfford: () => false });
    show(g.api, [0, 4]);
    expect((screen.getByRole("button", { name: /^Roll 2 letters/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/You don’t have enough \$WORD for these rolls\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Get more" }));
    expect(g.api.openSheet).toHaveBeenCalledWith({ kind: "balance", need: { amount: 4, action: "2 rolls" } });
    cleanup();
    show(fakeGame().api);
    expect((screen.getByRole("button", { name: "Pick letters to roll" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Get more" })).toBeNull();
  });
});

describe("word rounds (inline multi-roll on word cards)", () => {
  it("picks one slot per distinct lowercase letter and swaps cleanly on repeated letters like APPLE", () => {
    expect(wordLowerPositions("CRANE", [true, true, false, false, false])).toEqual([2, 3, 4]);
    expect(wordRoundPositions("SPARK", [false, false, false, false, false])).toEqual([0, 1, 2, 3, 4]);
    expect(wordRoundPositions("APPLE", [false, false, false, false, false])).toEqual([0, 1, 3, 4]);
    expect(wordHasDuplicateLower("APPLE", [false, false, false, false, false])).toBe(true);
    expect(wordHasDuplicateLower("APPLE", [false, true, false, false, false])).toBe(false);

    // Tapping slot 2 (second 'p') swaps cleanly from slot 1 (first 'p') while keeping word order.
    const swapped = toggleWordPosition("APPLE", [false, false, false, false, false], [0, 1, 3, 4], 2);
    expect(swapped).toEqual([0, 2, 3, 4]);
    // Tapping an already-picked slot removes it.
    expect(toggleWordPosition("APPLE", [false, false, false, false, false], swapped, 2)).toEqual([0, 3, 4]);
    // Raised slots are ignored.
    expect(toggleWordPosition("CRANE", [true, false, false, false, false], [1, 2], 0)).toEqual([1, 2]);
    // Sanitize prunes raised slots and duplicates.
    expect(sanitizeWordPick("APPLE", [true, false, false, false, false], [0, 1, 2, 4])).toEqual([1, 4]);
  });

  it("practice store rolls word positions at one full fee each and refuses duplicate letters or raised slots", () => {
    const wrapper = ({ children }: { children: ReactNode }) => <GameProvider>{children}</GameProvider>;
    const { result } = renderHook(() => useGame(), { wrapper });
    const w = result.current.state.words.find((x) => wordRoundPositions(x.word, x.upper).length >= 2);
    expect(w).toBeTruthy();
    if (!w) return;
    const positions = wordRoundPositions(w.word, w.upper).slice(0, 2);
    const balBefore = result.current.state.balance;
    let out!: WordRoundOutcome;
    act(() => {
      out = result.current.rollWordMany(w.word, positions) as WordRoundOutcome;
    });
    expect(out.status).toBe("rolled");
    if (out.status !== "rolled") return;
    expect(out.results.map((r) => r.pos)).toEqual(positions);
    expect(balBefore - result.current.state.balance).toBeCloseTo(result.current.price("roll") * 2, 6);

    // Invalid calls charge nothing
    const balNow = result.current.state.balance;
    act(() => {
      expect((result.current.rollWordMany(w.word, []) as WordRoundOutcome).status).toBe("not-started");
      expect((result.current.rollWordMany(w.word, [0, 0]) as WordRoundOutcome).status).toBe("not-started");
    });
    expect(result.current.state.balance).toBe(balNow);
  });

  it("WordRollRoundSheet attaches to a click-launched run without double-rolling on remount, draws 60px tiles, and offers Roll remaining", async () => {
    let settle!: (o: WordRoundOutcome) => void;
    const rollWordMany = vi.fn((_word: string, _positions: number[]) => new Promise<WordRoundOutcome>((resolve) => (settle = resolve)));
    const apple = { word: "APPLE", upper: [false, false, false, false, false], mine: true, care: false, staked: false, prestigeLevel: 0, prestigePity: 0, tier: "Common", daysUnfed: 0 };
    const api = {
      state: { lower: Array(26).fill(0), upper: Array(26).fill(0), pity: Array(26).fill(0), words: [apple], wallets: null, network: "practice" },
      rollRounds: true,
      rollProb: (p: number) => rollSuccessProbability(p),
      pityOf: (_w: string, p: number[]) => p,
      price: () => 2,
      canAfford: () => true,
      closeSheet: vi.fn(),
      openSheet: vi.fn(),
      toast: vi.fn(),
      rollWordMany,
    } as unknown as GameApi;

    // Simulate WordSheet's Roll click: starts rollWordMany once and registers its launchId.
    const launchId = registerWordRoundLaunch(rollWordMany("APPLE", [0, 1, 3, 4]));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const mount = () =>
      render(
        <QueryClientProvider client={qc}>
          <GameCtx.Provider value={api}>
            <WordRollRoundSheet word="APPLE" positions={[0, 1, 3, 4]} launchId={launchId} />
          </GameCtx.Provider>
        </QueryClientProvider>,
      );

    // Unmount and remount mid-flight: must NOT call rollWordMany a second time and must still receive the outcome.
    const first = mount();
    first.unmount();
    mount();
    expect(rollWordMany).toHaveBeenCalledTimes(1);
    expect(rollWordMany).toHaveBeenCalledWith("APPLE", [0, 1, 3, 4]);

    // All 4 hit -> only the second 'p' (pos 2) remains lowercase, so the sheet offers "Roll p · 2 $WORD"
    settle({
      status: "rolled",
      results: [
        { pos: 0, idx: 0, success: true },
        { pos: 1, idx: 15, success: true },
        { pos: 3, idx: 11, success: true },
        { pos: 4, idx: 4, success: true },
      ],
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText("All 4 raised!")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Roll p · 2 \$WORD/ }));
    expect(rollWordMany).toHaveBeenCalledTimes(2);
    expect(rollWordMany).toHaveBeenLastCalledWith("APPLE", [2]);

    // Rendered check: full character rig viewBox (240x340 with legs/arms/shoes) is drawn for every rolled tile
    const fullSvgs = document.querySelectorAll('.char-stage svg[viewBox="0 0 240 340"]');
    expect(fullSvgs.length).toBeGreaterThanOrEqual(4);

    // Source check: result tiles explicitly request full character rigs
    const src = readFileSync(resolve(__dirname, "../src/components/game/sheets/WordRollRoundSheet.tsx"), "utf8");
    const matches = [...src.matchAll(/upper=\{win\} state=\{state_\} size=\{(\d+)\} detail="full" fluid/g)].map((m) => Number(m[1]));
    expect(matches.length).toBe(1);
    expect(matches[0]).toBeGreaterThanOrEqual(60);
  });

  const up = (word: string) => [...word].map((c) => c !== c.toLowerCase());
  const res = (word: string, hits: number[], misses: number[]) =>
    [...hits, ...misses].map((pos) => ({ pos, idx: word.toUpperCase().charCodeAt(pos) - 65, success: hits.includes(pos) }));

  it("offers the misses and the next copy of each repeated letter that was raised (sCifi)", () => {
    // Rolled s, i, f in sCifi: i and f raised, s missed, so s and the second i are next.
    expect(nextWordRound("SCIFI", up("sCIFi"), res("SCIFI", [2, 3], [0]))).toEqual({ positions: [0, 4], copies: 1 });
    // The i missed: that slot rolls again, and only one i a round.
    expect(nextWordRound("SCIFI", up("sCiFi"), res("SCIFI", [3], [0, 2]))).toEqual({ positions: [0, 2], copies: 0 });
    // A triple: one raised, one of the other two joins.
    expect(nextWordRound("MAMMA", up("MammA"), res("MAMMA", [0, 4], [])).positions).toEqual([1, 2]);
    expect(nextWordRound("GEESE", up("gEese"), res("GEESE", [1], [0]))).toEqual({ positions: [0, 2], copies: 1 });
    // A letter the player left out (a, l) isn't added while something they picked is still to do.
    expect(nextWordRound("APPLE", up("aPple"), res("APPLE", [1], [4]))).toEqual({ positions: [2, 4], copies: 1 });
    // Nothing missed: the rest of the word, as before.
    expect(nextWordRound("APPLE", up("aPplE"), res("APPLE", [1, 4], []))).toEqual({ positions: [0, 2, 3], copies: 0 });
  });

  it("the sCifi result rolls s and the second i together, and never offers a slot it raised while the chain's read lags", async () => {
    const settles: ((o: WordRoundOutcome) => void)[] = [];
    const rollWordMany = vi.fn((_w: string, _p: number[]) => new Promise<WordRoundOutcome>((resolve) => settles.push(resolve)));
    // `upper` never changes here: the chain's read is behind for the whole test.
    const scifi = { word: "SCIFI", upper: up("sCifi"), mine: true, care: false, staked: false, prestigeLevel: 0, prestigePity: 0, tier: "Common", daysUnfed: 0 };
    const api = {
      state: { lower: Array(26).fill(0), upper: Array(26).fill(0), pity: Array(26).fill(0), words: [scifi], wallets: null, network: "practice" },
      rollRounds: true,
      rollProb: (p: number) => rollSuccessProbability(p),
      pityOf: (_w: string, p: number[]) => p,
      price: () => 2,
      canAfford: () => true,
      closeSheet: vi.fn(),
      openSheet: vi.fn(),
      toast: vi.fn(),
      rollWordMany,
    } as unknown as GameApi;
    const launchId = registerWordRoundLaunch(rollWordMany("SCIFI", [0, 2, 3]));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <GameCtx.Provider value={api}>
          <WordRollRoundSheet word="SCIFI" positions={[0, 2, 3]} launchId={launchId} />
        </GameCtx.Provider>
      </QueryClientProvider>,
    );
    const land = (hits: number[], misses: number[]) =>
      act(async () => settles.at(-1)!({ status: "rolled", results: res("SCIFI", hits, misses) }));

    await land([2, 3], [0]);
    expect(screen.getByText("Next roll: s again and the next i.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Roll 2 letters · 4 \$WORD/ }));
    expect(rollWordMany).toHaveBeenLastCalledWith("SCIFI", [0, 4]);

    // The second i lands, s misses: only s is left, though the chain still reads the first i lowercase.
    await land([4], [0]);
    fireEvent.click(screen.getByRole("button", { name: /^Roll it again · 2 \$WORD/ }));
    expect(rollWordMany).toHaveBeenLastCalledWith("SCIFI", [0]);
    await land([0], []);
    expect(screen.getByText(/All five letters of SCIFI are UPPERCASE now/)).toBeTruthy();
  });

  it("WordRollRoundSheet keeps all rolled positions when a synchronous practice launch already raised them", () => {
    vi.useFakeTimers();
    try {
      // Practice store already flipped all 5 slots to UPPERCASE synchronously before the sheet mounts.
      const spark = { word: "SPARK", upper: [true, true, true, true, true], mine: true, care: false, staked: false, prestigeLevel: 0, prestigePity: 0, tier: "Common", daysUnfed: 0 };
      const syncOut: WordRoundOutcome = {
        status: "rolled",
        results: [0, 1, 2, 3, 4].map((pos) => ({ pos, idx: spark.word.charCodeAt(pos) - 65, success: true })),
      };
      const launchId = registerWordRoundLaunch(syncOut);
      const api = {
        state: { lower: Array(26).fill(0), upper: Array(26).fill(0), pity: Array(26).fill(0), words: [spark], wallets: null, network: "practice" },
        rollRounds: true,
        rollProb: (p: number) => rollSuccessProbability(p),
        pityOf: (_w: string, p: number[]) => p,
        price: () => 2,
        canAfford: () => true,
        closeSheet: vi.fn(),
        openSheet: vi.fn(),
        toast: vi.fn(),
        rollWordMany: vi.fn(),
      } as unknown as GameApi;

      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={qc}>
          <GameCtx.Provider value={api}>
            <WordRollRoundSheet word="SPARK" positions={[0, 1, 2, 3, 4]} launchId={launchId} />
          </GameCtx.Provider>
        </QueryClientProvider>,
      );

      // Must start in "rolling", NOT "pick"
      expect(screen.getByRole("button", { name: "Rolling…" })).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(900);
      });
      expect(screen.getByText("All 5 raised!")).toBeTruthy();
      expect(api.rollWordMany).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("Collection > Letters places Roll several at once in Part's action slot with cel-shadow spacing", () => {
    const bagSrc = readFileSync(resolve(__dirname, "../src/components/game/screens/BagScreen.tsx"), "utf8");
    const bitsSrc = readFileSync(resolve(__dirname, "../src/components/game/market/bits.tsx"), "utf8");
    expect(bagSrc).toContain("action={");
    expect(bagSrc).toContain("Roll several at once");
    expect(bitsSrc).toContain("items-center justify-between gap-2.5 border-b-[3px] border-ink pb-3");
  });

  it("selected multi-roll tiles use the ink odds pill underneath instead of a candy-red ring on the tile, and WordSheet starts deselected with singular 4/5 copy", () => {
    const tileSrc = readFileSync(resolve(__dirname, "../src/components/game/TileCharacter.tsx"), "utf8");
    expect(tileSrc).not.toContain("ring-candy");
    const pillSrc = readFileSync(resolve(__dirname, "../src/components/game/sheets/RollOddsPill.tsx"), "utf8");
    expect(pillSrc).toContain("bg-ink text-paper");
    expect(pillSrc).toContain("export function RollShortfall");
    const wordSheetSrc = readFileSync(resolve(__dirname, "../src/components/game/sheets/WordSheet.tsx"), "utf8");
    expect(wordSheetSrc).toContain("useState<number[]>([])");
    expect(wordSheetSrc).toContain("Tap the last lowercase tile");
    expect(wordSheetSrc).toContain("Pick a letter to roll");
    const wordRoundSrc = readFileSync(resolve(__dirname, "../src/components/game/sheets/WordRollRoundSheet.tsx"), "utf8");
    expect(wordRoundSrc).toContain("showingDupSwap");
    expect(wordRoundSrc).toContain("Select all");
    for (const file of ["RollRoundSheet.tsx", "RollSheet.tsx", "AscendSheet.tsx"]) {
      const src = readFileSync(resolve(__dirname, `../src/components/game/sheets/${file}`), "utf8");
      expect(src).toContain("wordUnit(");
    }
  });
});
