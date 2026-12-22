// @vitest-environment jsdom
/** The game's counted steps before a pack (useVisitCounts): once each, and never the wallet. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import { sightingStorageKey } from "@/lib/sightings";

const WALLET = "0x00000000000000000000000000000000000000aA";
const now = vi.hoisted(() => ({
  address: undefined as string | undefined,
  open: false,
  environment: "loading" as string,
  page: vi.fn(),
  step: vi.fn(),
}));
vi.mock("wagmi", () => ({ useAccount: () => ({ address: now.address }) }));
vi.mock("@rainbow-me/rainbowkit", () => ({ useConnectModal: () => ({ connectModalOpen: now.open }) }));
vi.mock("@/components/game/useViewer", () => ({ useViewer: () => ({ environment: now.environment }) }));
vi.mock("@/lib/analytics", () => ({ countPage: now.page, countStep: now.step }));

import { useVisitCounts } from "@/components/game/useVisitCounts";

beforeEach(() => {
  Object.assign(now, { address: undefined, open: false, environment: "loading" });
  now.page.mockClear();
  now.step.mockClear();
  localStorage.clear();
});
afterEach(cleanup);

describe("useVisitCounts", () => {
  it("waits to know where the game runs, then counts the visit, the wallets list, and the wallet", () => {
    const h = renderHook(() => useVisitCounts());
    expect(now.page).not.toHaveBeenCalled();
    now.environment = "web";
    h.rerender();
    expect(now.page).toHaveBeenCalledWith("/play", "web");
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

  it("tells a returning player by the day the browser already keeps", () => {
    localStorage.setItem(sightingStorageKey(WALLET), "20000");
    Object.assign(now, { address: WALLET, environment: "farcaster" });
    renderHook(() => useVisitCounts());
    expect(now.step.mock.calls).toEqual([["walletConnected", { before: "yes" }]]);
    expect(JSON.stringify(now.step.mock.calls)).not.toContain("0x");
  });
});
