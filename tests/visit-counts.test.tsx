// @vitest-environment jsdom
/** The game's counted steps before a pack (useVisitCounts): once each, and never the wallet. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { sightingStorageKey } from "@/lib/sightings";

const WALLET = "0x00000000000000000000000000000000000000aA";
const now = vi.hoisted(() => ({
  address: undefined as string | undefined,
  open: false,
  environment: "loading" as string,
  hostable: false,
  page: vi.fn(),
  step: vi.fn(),
}));
vi.mock("wagmi", () => ({ useAccount: () => ({ address: now.address }) }));
vi.mock("@rainbow-me/rainbowkit", () => ({ useConnectModal: () => ({ connectModalOpen: now.open }) }));
vi.mock("@/components/game/useViewer", () => ({ useViewer: () => ({ environment: now.environment }) }));
vi.mock("@/lib/miniAppHost", () => ({ hostable: () => now.hostable }));
vi.mock("@/lib/analytics", () => ({ countPage: now.page, countStep: now.step }));

/** A fresh visit: the hook keeps what it counted outside the component. */
async function visit() {
  vi.resetModules();
  return import("@/components/game/useVisitCounts");
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(now, { address: undefined, open: false, environment: "loading", hostable: false });
  now.page.mockClear();
  now.step.mockClear();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useVisitCounts", () => {
  it("waits to know where the game runs, then counts the visit, the wallets list, and the wallet", async () => {
    const { useVisitCounts } = await visit();
    const h = renderHook(() => useVisitCounts());
    expect(now.page).not.toHaveBeenCalled();
    now.environment = "web";
    h.rerender();
    expect(now.page.mock.calls).toEqual([["/play"]]);
    now.open = true;
    h.rerender();
    now.open = false;
    now.address = WALLET;
    h.rerender();
    // A second wallet in the same visit is not a second player.
    now.address = "0x00000000000000000000000000000000000000bB";
    h.rerender();
    expect(now.step.mock.calls).toEqual([
      ["connectOpened", { via: "modal" }],
      ["walletConnected", { before: "no" }],
    ]);
  });

  it("tells a returning player by the day the browser already keeps", async () => {
    localStorage.setItem(sightingStorageKey(WALLET), "20000");
    Object.assign(now, { address: WALLET, environment: "farcaster" });
    const { useVisitCounts } = await visit();
    renderHook(() => useVisitCounts());
    expect(now.step.mock.calls).toEqual([["walletConnected", { before: "yes" }]]);
  });

  it("counts a slow host's visit once, when the host answers and the game mounts again", async () => {
    Object.assign(now, { address: WALLET, environment: "web", hostable: true });
    const { useVisitCounts, LATE_HOST_MS } = await visit();
    const asWeb = renderHook(() => useVisitCounts());
    act(() => void vi.advanceTimersByTime(LATE_HOST_MS - 1));
    localStorage.setItem(sightingStorageKey(WALLET), "20000"); // useWalletSighting, meanwhile
    expect(now.page).not.toHaveBeenCalled();
    asWeb.unmount();
    now.environment = "farcaster";
    renderHook(() => useVisitCounts()).unmount();
    renderHook(() => useVisitCounts());
    act(() => void vi.advanceTimersByTime(LATE_HOST_MS));
    expect(now.step.mock.calls).toEqual([["walletConnected", { before: "no" }]]);
  });

  it("asks about the wallet it counts, when a slow host brings another one", async () => {
    const HOSTS = "0x00000000000000000000000000000000000000bB";
    localStorage.setItem(sightingStorageKey(HOSTS), "20000");
    Object.assign(now, { address: WALLET, environment: "web", hostable: true });
    const { useVisitCounts } = await visit();
    renderHook(() => useVisitCounts()).unmount();
    Object.assign(now, { address: HOSTS, environment: "farcaster" });
    renderHook(() => useVisitCounts());
    expect(now.step.mock.calls).toEqual([["walletConnected", { before: "yes" }]]);
  });

  it("counts a wallet's browser, where no host ever answers, after the wait", async () => {
    Object.assign(now, { environment: "web", hostable: true });
    const { useVisitCounts, LATE_HOST_MS } = await visit();
    renderHook(() => useVisitCounts());
    act(() => void vi.advanceTimersByTime(LATE_HOST_MS));
    expect(now.page.mock.calls).toEqual([["/play"]]);
  });
});
