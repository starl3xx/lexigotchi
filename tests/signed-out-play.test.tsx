// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { render, cleanup, fireEvent } from "@testing-library/react";
import type { View } from "@/components/game/state";
import { GATED_VIEW_HOOK, WALLET_ONLY_VIEWS, isSignedOut, isWalletOnlyView } from "@/components/game/signedOut";

const ALL_VIEWS: readonly View[] = [
  "home",
  "bag",
  "mint",
  "claim",
  "jackpot",
  "leaderboard",
  "swap",
  "shop",
  "dictionary",
  "letterpress",
  "word",
  "lhaw",
  "more",
];

const app = readFileSync("src/components/game/GameApp.tsx", "utf8");
const quickJump = readFileSync("src/components/game/QuickJump.tsx", "utf8");
const quickGrid = readFileSync("src/components/game/QuickGrid.tsx", "utf8");

describe("signed-out /play architecture (A1)", () => {
  it("partitions every View cleanly between wallet-only views and PUBLIC_VIEWS", () => {
    const publicMatch = app.match(/export const PUBLIC_VIEWS[\s\S]*?new Set<View>\(\[([\s\S]*?)\]\)/);
    expect(publicMatch, "PUBLIC_VIEWS declaration in GameApp.tsx").not.toBeNull();
    const publicViews = new Set([...publicMatch![1].matchAll(/"([a-z]+)"/g)].map((m) => m[1] as View));

    for (const view of ALL_VIEWS) {
      const gated = isWalletOnlyView(view);
      expect(gated !== publicViews.has(view), `${view} must be in exactly one of WALLET_ONLY_VIEWS or PUBLIC_VIEWS`).toBe(true);
    }
    expect([...WALLET_ONLY_VIEWS].sort()).toEqual(["bag", "claim", "home", "mint"]);
    expect(publicViews.has("jackpot")).toBe(true);
    expect(publicViews.has("swap")).toBe(true);
  });

  it("only treats the live chain game with no-wallet as signed out", () => {
    expect(isSignedOut({ chainBacked: true, status: "no-wallet" })).toBe(true);
    expect(isSignedOut({ chainBacked: true, status: "loading" })).toBe(false);
    expect(isSignedOut({ chainBacked: true, status: "ready" })).toBe(false);
    expect(isSignedOut({ chainBacked: true, status: "error" })).toBe(false);
    expect(isSignedOut({ chainBacked: false, status: "no-wallet" })).toBe(false);
  });

  it("provides tailored hooks for collection, mint, and spell (never home)", () => {
    expect(GATED_VIEW_HOOK.home).toBeUndefined();
    expect(GATED_VIEW_HOOK.bag).toBeTruthy();
    expect(GATED_VIEW_HOOK.mint).toBeTruthy();
    expect(GATED_VIEW_HOOK.claim).toBeTruthy();
    for (const text of Object.values(GATED_VIEW_HOOK)) {
      expect(text).not.toContain("—");
      expect(text).not.toMatch(/\b(NFT|yield|fed|scene)\b/i);
    }
  });

  it("wires top-bar adaptive Connect CTA, quiet rail/QuickJump/QuickGrid locks, and signed-out mobile dock", () => {
    expect(app).toContain('variant={onGated ? "ghost" : "primary"}');
    expect(app).toContain("onGated ? focusConnectDoor() : nav(\"home\")");
    expect(app).toContain("SIGNED_OUT_TABS");
    expect(app).toMatch(/SIGNED_OUT_TABS[\s\S]*?view: "swap"/);
    expect(app).toMatch(/SIGNED_OUT_TABS[\s\S]*?view: "dictionary"/);
    expect(quickJump).toContain("locked: signedOut && isWalletOnlyView(view)");
    expect(quickJump).toContain('id: "act:connect"');
    expect(quickGrid).toContain("const locked = signedOut && isWalletOnlyView(t.to);");
  });

  it("guards public Jackpot, Bounty, and Market against pre-load zero pots and MOCK_PRICE math", () => {
    const jackpot = readFileSync("src/components/game/screens/JackpotScreen.tsx", "utf8");
    const bounty = readFileSync("src/components/game/screens/BountySection.tsx", "utf8");
    const wordsBoard = readFileSync("src/components/game/market/WordsBoard.tsx", "utf8");
    const lettersBoard = readFileSync("src/components/game/market/LettersBoard.tsx", "utf8");
    const connectPanel = readFileSync("src/components/game/ConnectPanel.tsx", "utf8");

    expect(jackpot).toContain('state.potsKnown ? <TweenNumber value={state.jackpotPot} format={fmtWord} /> : "–"');
    expect(bounty).toContain('state.potsKnown ? fmtWord(POOL) : "–"');
    expect(wordsBoard).toContain("if (g.state.chainBacked && !g.state.pricesKnown) return null;");
    expect(lettersBoard).toContain("g.state.chainBacked && !g.state.pricesKnown");
    expect(connectPanel).not.toContain("letterBook");
  });
});

// Component behavior when signed out: RunningWords must show an inline Connect prompt instead of
// hanging on "Reading your words…".
const navMock = vi.fn();

vi.mock("@/components/game/state", () => ({
  useGame: () => ({
    state: {
      chainBacked: true,
      status: "no-wallet",
      words: [],
      wordsLoading: false,
      wordsError: false,
      lower: Array(26).fill(0),
      upper: Array(26).fill(0),
    },
    nav: navMock,
    toggleStake: vi.fn(),
    wordBoard: [],
    market: {
      isMine: () => false,
      isHere: () => false,
      myLetters: [],
      oldSwaps: [],
    },
    price: () => 0,
    claimFee: () => 0,
    prestigePrice: () => 0,
  }),
  hunger: () => "fed",
  fmtWord: (n: number) => String(n),
  idxToChar: (i: number) => String.fromCharCode(97 + i),
  mineLower: () => Array(26).fill(0),
  mineUpper: () => Array(26).fill(0),
  wordUnit: () => "test $WORD",
  wordAndUsd: (_state: unknown, n: number) => `${n} test $WORD`,
}));

vi.mock("@/components/game/useForSale", () => ({ useForSale: () => new Map() }));
vi.mock("@/components/game/useDictionary", () => ({ useOpenWord: () => vi.fn() }));
vi.mock("@/components/game/useRarity", () => ({ useTierOf: () => () => "Common" }));
vi.mock("@/components/game/wake/wakeRun", () => ({ useWake: () => vi.fn() }));
vi.mock("@/components/game/motionPrefs", () => ({ usePrefersReducedMotion: () => false }));

const { RunningWords } = await import("@/components/game/RunningWords");
const { SellDesk } = await import("@/components/game/market/SellDesk");

describe("signed-out public screen cards", () => {
  afterEach(() => {
    cleanup();
    navMock.mockReset();
  });

  it("RunningWords shows a Connect wallet CTA instead of hanging on Reading your words…", () => {
    const { getByText, queryByText } = render(
      <RunningWords
        words={[]}
        heading={(n) => (n === null ? "Your words in the running" : `In: ${n}`)}
        intro="Every staked and awake word is in."
        sitsOut="the jackpot"
        putIn="in the running"
        empty={<p>No words yet.</p>}
      />,
    );
    expect(queryByText("Reading your words…")).toBeNull();
    expect(getByText(/Connect a wallet to see your words in the running\./)).toBeTruthy();
    fireEvent.click(getByText("Connect wallet"));
    expect(navMock).toHaveBeenCalledWith("home");
  });

  it("SellDesk shows a clean signed-out connect prompt inside Your Stall", () => {
    const { getByText } = render(<SellDesk kind="words" setKind={vi.fn()} />);
    expect(getByText("Your Stall")).toBeTruthy();
    fireEvent.click(getByText("Connect wallet"));
    expect(navMock).toHaveBeenCalledWith("home");
  });
});
