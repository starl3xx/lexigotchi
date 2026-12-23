// @vitest-environment jsdom
/**
 * The Finances tab's refresh button says what it did (the owner, 2026-12-22: "I'm not sure this
 * button on Finances in admin does anything?"). It always read the live figures again, but the one
 * time beside it was the cost list's last edit, a failed refresh said nothing, and Clanker's kept
 * figures stood in for new ones without a word.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { AdminFinancesPayload } from "@/app/api/admin/finances/route";
import { STARTER_FINANCES_LEDGER, type ClankerWordFees } from "@/lib/admin/finances";
import { when } from "@/components/admin/time";

const NOW = Date.UTC(2026, 11, 23, 5, 0);
const EDITED = "2026-12-03T02:20:00.000Z";

const CLANKER: ClankerWordFees = {
  readAt: NOW,
  tokenAddress: "0x304e649e69979298BD1AEE63e175ADf07885fb4b",
  poolAddress: null,
  deployedAt: null,
  pairedSymbol: "WETH",
  feeConfig: { type: "dynamic", baseFeePct: 0.5, maxFeePct: null, protocolFeeSharePct: 20, creatorSharePct: 80, sniperStartPct: null, sniperEndPct: null, sniperDecaySeconds: null, recipients: [] },
  claimed: { totalWeth: 2, activeRecipientsWeth: 2, claimCount: 1, byRecipient: [] },
  uncollected: { totalWeth: 0.1, totalWord: 0, perRecipient: [] },
  recentPayments: [],
};

const PAYLOAD: AdminFinancesPayload = {
  ok: true,
  ready: true,
  isStarter: false,
  rev: 3,
  saved: { by: null, at: EDITED },
  ledger: STARTER_FINANCES_LEDGER,
  prices: { ethUsd: 3000, ethSource: "chainlink", wordUsd: 1e-7, wordSource: "onchain", wordVolume24hUsd: 100 },
  clanker: CLANKER,
  shop: { status: "live", network: "Base", shopAddress: null, revenueWallet: null, revenueBps: 8000, sales: 0, grossUsdc: "0", studioUsdc: "0" },
  fetchedAt: NOW,
};

const reload = vi.fn();
const clearError = vi.fn();
let api: Record<string, unknown>;
vi.mock("@/components/admin/useAdminApi", () => ({ useAdminApi: () => api }));

async function show(over: Record<string, unknown> = {}) {
  api = { data: PAYLOAD, loading: false, error: null, refusal: null, reload, clearError, send: vi.fn(), ...over };
  const { FinancesTab } = await import("@/components/admin/tabs/FinancesTab");
  render(<FinancesTab />);
  return document.body.textContent ?? "";
}

beforeEach(() => {
  reload.mockReset();
  clearError.mockReset();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the Finances refresh", () => {
  it("names both times: the live figures' and the cost list's", async () => {
    const text = await show();
    expect(text).toContain(`Live figures as of ${when(NOW)}`);
    expect(text).toContain(`Costs last edited ${when(EDITED)}`);
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(reload).toHaveBeenCalledWith(true); // past the server's minute of cache
  });

  it("says it is working, then says so when it failed, and keeps the figures", async () => {
    expect(await show({ loading: true })).toContain("Refreshing…");
    cleanup();
    const failed = await show({ error: "Failed to load (500)" });
    expect(failed).toContain("The refresh didn’t work (Failed to load (500))");
    expect(failed).toContain("Revenue to date");
  });

  it("forgets a failed refresh once a save brings fresh figures, and not when the save fails (Bugbot on #654)", async () => {
    const starter = { ...PAYLOAD, isStarter: true };
    for (const [answer, cleared] of [[{ ok: false, error: "conflict" }, 0], [{ ...PAYLOAD, fetchedAt: NOW + 60_000 }, 1]] as const) {
      const send = vi.fn(async () => answer);
      await show({ data: starter, error: "Failed to load (500)", send });
      fireEvent.click(screen.getByRole("button", { name: "Save starter ledger" }));
      await screen.findByText(cleared ? "Saved starter finances ledger." : "conflict");
      expect(clearError).toHaveBeenCalledTimes(cleared);
      cleanup();
    }
  });

  it("waits for a save in flight, so its answer can't hide a newer failure (Bugbot on #654)", async () => {
    await show({ data: { ...PAYLOAD, isStarter: true }, send: () => new Promise(() => {}) });
    const refresh = screen.getByRole("button", { name: "Refresh" }) as HTMLButtonElement;
    expect(refresh.disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Save starter ledger" }));
    expect(refresh.disabled).toBe(true);
    expect(refresh.innerHTML).not.toContain("animate-spin"); // it is waiting, not refreshing
  });

  it("says when Clanker's fees are old ones, and nothing when they are a minute's cache", async () => {
    expect(await show({ data: { ...PAYLOAD, clanker: { ...CLANKER, readAt: NOW - 3_600_000 } } })).toContain("Clanker didn’t answer");
    cleanup();
    expect(await show({ data: { ...PAYLOAD, clanker: { ...CLANKER, readAt: NOW - 59_000 } } })).not.toContain("Clanker didn’t answer");
  });
});

describe("Clanker's figures", () => {
  it("keep the time they were read when a later read fails", async () => {
    const { fetchClankerWordFees } = await import("@/lib/admin/financesServer");
    const body = { claimed: { total: "1" }, uncollected: { totalPaired: "1", totalClanker: "1" } };
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      vi.stubGlobal("fetch", vi.fn(async () => Response.json(body)));
      expect((await fetchClankerWordFees(true))?.readAt).toBe(NOW);
      vi.setSystemTime(NOW + 600_000);
      vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
      expect((await fetchClankerWordFees(true))?.readAt).toBe(NOW);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });
});
