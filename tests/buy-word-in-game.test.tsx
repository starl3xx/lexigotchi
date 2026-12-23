// @vitest-environment jsdom
/**
 * "Buy $WORD" in Your $WORD (the owner, 2026-12-23): on the web it opens the game's own swap in the
 * sheet, never an outside page, since only our swap carries the builder code. In Farcaster it is the
 * host's swap, as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let env: "loading" | "farcaster" | "web" = "web";
const buy = vi.fn(async () => {});
vi.mock("@/components/game/useBuyWord", () => ({ BUY_URL: "https://matcha.test", useBuyWord: () => ({ buy, env }) }));
vi.mock("@/components/game/SwapCard", () => ({ SwapCard: () => <div>the game’s swap</div> }));
vi.mock("@/components/game/EarningsLine", () => ({ EarningsLine: () => null }));
vi.mock("@/components/game/TestFaucets", () => ({ TestFaucets: () => null }));
vi.mock("@/components/game/SignInWithCoinbaseWallet", () => ({ OrDivider: () => null, SignInWithCoinbaseWallet: () => null }));
vi.mock("@/components/game/useViewer", () => ({ useViewer: () => ({ environment: "web" }) }));
vi.mock("@/components/game/DailyUnlock", () => ({ useDailyEligibility: () => ({ eligible: true, checking: false }) }));
vi.mock("@/components/game/useProfile", () => ({ useProfile: () => ({ profile: null }), resolveIdentity: () => ({}) }));
vi.mock("wagmi", () => ({ useAccount: () => ({ address: undefined }), useDisconnect: () => ({ disconnect: () => {} }) }));
vi.mock("@rainbow-me/rainbowkit", () => ({ useConnectModal: () => ({ openConnectModal: () => {}, connectModalOpen: false }) }));
vi.mock("@/components/game/UsdNote", () => ({ UsdLine: () => null }));
vi.mock("@/components/game/state", () => ({
  fmtUsd: () => "$1.00",
  fmtWord: (n: number) => String(n),
  usdApprox: () => null,
  useGame: () => ({ state: { chainBacked: true, balance: 5, sheet: { kind: "balance" } }, openSheet: () => {}, closeSheet: () => {} }),
}));
vi.mock("@/components/game/primitives", async (orig) => ({
  ...(await orig<typeof import("@/components/game/primitives")>()),
  Sheet: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import { BalanceSheet } from "@/components/game/sheets/BalanceSheet";

const open = vi.fn();
beforeEach(() => {
  buy.mockClear();
  open.mockClear();
  vi.stubGlobal("open", open);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const button = () => screen.queryByRole("button", { name: /Buy (real )?\$WORD/ }) as HTMLButtonElement | null;

describe("Buy $WORD in Your $WORD", () => {
  it("opens the game's own swap on the web, in the sheet, and hands it the focus", () => {
    env = "web";
    render(<BalanceSheet />);
    expect(screen.queryByText("the game’s swap")).toBeNull();
    fireEvent.click(button()!);
    expect(screen.getByText("the game’s swap")).toBeTruthy();
    expect(button()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Swap $WORD" }));
    expect(open).not.toHaveBeenCalled();
    expect(buy).not.toHaveBeenCalled();
  });

  it("opens Farcaster's swap in Farcaster", () => {
    env = "farcaster";
    render(<BalanceSheet />);
    fireEvent.click(button()!);
    expect(buy).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("the game’s swap")).toBeNull();
  });

  it("waits until it knows which", () => {
    env = "loading";
    render(<BalanceSheet />);
    expect(button()!.disabled).toBe(true);
  });
});

describe("the swap card, with another one on the page behind the sheet", () => {
  const two = async () => {
    const { SwapCard } = await vi.importActual<typeof import("@/components/game/SwapCard")>("@/components/game/SwapCard");
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SwapCard />
        <SwapCard />
      </QueryClientProvider>,
    );
  };

  it("labels its own amount", async () => {
    await two();
    const [a, b] = screen.getAllByLabelText("You pay");
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    expect(a.id).not.toBe(b.id);
  });

  it("takes Escape for its open slippage menu only, so the sheet stays open", async () => {
    await two();
    expect(fireEvent.keyDown(window, { key: "Escape" })).toBe(true); // nothing open: the sheet may close
    fireEvent.click(screen.getAllByRole("button", { name: /Slippage/ })[1]);
    expect(screen.getByText("Max slippage")).toBeTruthy();
    expect(fireEvent.keyDown(window, { key: "Escape" })).toBe(false);
    expect(screen.queryByText("Max slippage")).toBeNull();
  });

  it("closes the slippage menu when the focus goes elsewhere, so a menu behind a sheet never takes its Escape", async () => {
    await two();
    fireEvent.click(screen.getAllByRole("button", { name: /Slippage/ })[0]);
    act(() => screen.getByRole("button", { name: "3%" }).focus());
    expect(screen.getByText("Max slippage")).toBeTruthy();
    act(() => screen.getAllByLabelText("You pay")[1].focus());
    expect(screen.queryByText("Max slippage")).toBeNull();
    expect(fireEvent.keyDown(window, { key: "Escape" })).toBe(true);
  });
});
