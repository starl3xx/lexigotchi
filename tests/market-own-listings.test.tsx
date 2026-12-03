// @vitest-environment jsdom
/**
 * The player's own letter listings load on every screen, not only the Market's (decisions.md #115):
 * letters for sale are out of play, so Spell, the Dictionary, and every roll need to know them. A
 * failed read never reads as "nothing for sale": it keeps the listings last read, and `mineKnown`
 * stays false until one read lands.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useChainMarket } from "@/components/game/market/useChainMarket";
import type { MyLetterListing } from "@/lib/market/types";

const W = "0x00000000000000000000000000000000000000aa";
const listing: MyLetterListing = {
  orderHash: "0x01",
  maker: W,
  letterId: 22,
  unitPrice: 2_200_000,
  available: 1,
  listedAt: "2026-12-02T00:00:00.000Z",
  qty: 1,
  unsold: 1,
  state: "live",
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Every route answers `answer()`; `calls` records what was asked. */
function setup(answer: (url: string) => unknown) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(String(url));
    const body = answer(String(url));
    return { json: async () => body } as Response;
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { calls, wrapper };
}

describe("the player's own letter listings", () => {
  it("load off the Market's screen, while the boards stay off", async () => {
    const { calls, wrapper } = setup(() => ({ ok: true, listings: [listing] }));
    const { result } = renderHook(() => useChainMarket({ enabled: true, onMarket: false, wallets: [W] }), { wrapper });
    await waitFor(() => expect(result.current.myLetters).toHaveLength(1));
    expect(result.current.mineKnown).toBe(true);
    expect(calls.some((u) => u.startsWith("/api/market/letters?mine="))).toBe(true);
    expect(calls).not.toContain("/api/market/letters");
  });

  it("keep the listings last read when a read fails, and mineNow says it failed", async () => {
    let ok = true;
    const { wrapper } = setup((url) => (ok || !url.includes("?mine=") ? { ok: true, listings: [listing] } : { ok: false }));
    const { result } = renderHook(() => useChainMarket({ enabled: true, onMarket: false, wallets: [W] }), { wrapper });
    await waitFor(() => expect(result.current.myLetters).toHaveLength(1));
    ok = false;
    let got: MyLetterListing[] | null | "unset" = "unset";
    await act(async () => {
      got = await result.current.mineNow();
    });
    expect(got).toBeNull();
    expect(result.current.myLetters).toHaveLength(1);
    // a refetch that fails keeps them too
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.myLetters).toHaveLength(1);
    expect(result.current.mineKnown).toBe(true);
  });

  it("are not known until a read lands: a failed first read is not 'nothing for sale'", async () => {
    const { wrapper } = setup(() => ({ ok: false }));
    const { result } = renderHook(() => useChainMarket({ enabled: true, onMarket: false, wallets: [W] }), { wrapper });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(result.current.mineKnown).toBe(false);
    expect(result.current.myLetters).toEqual([]);
  });

  it("are known (and empty) with no wallet to read", () => {
    const { wrapper } = setup(() => ({ ok: true, listings: [] }));
    const { result } = renderHook(() => useChainMarket({ enabled: true, onMarket: false, wallets: [] }), { wrapper });
    expect(result.current.mineKnown).toBe(true);
  });
});
