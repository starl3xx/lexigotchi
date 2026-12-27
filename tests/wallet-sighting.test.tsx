// @vitest-environment jsdom
/**
 * The connect beacon every player runs (useWalletSighting, mounted in GameApp). Pinned: it waits
 * for the viewer to resolve so the web/Farcaster label is right, it says nothing without a wallet,
 * it posts once per wallet per UTC day, and it marks the day only when the server stored it (so a
 * server without migration 0012 hears again on the next visit, not never), and that a tab left open
 * across UTC midnight reports the new day.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, cleanup, waitFor, act } from "@testing-library/react";
import { sightingStorageKey, utcDay } from "@/lib/sightings";
import { REF_STORAGE_KEY, refSeenStorageKey } from "@/lib/referrals";

const W = "0x00000000000000000000000000000000000000A1";
let address: string | undefined = W;
let environment: "loading" | "web" | "farcaster" = "web";
let answer: { ok: boolean; error?: string; refRetry?: boolean } = { ok: true };
const post = vi.fn(async (_path: string, _body: unknown) => answer);

vi.mock("wagmi", () => ({ useAccount: () => ({ address }) }));
vi.mock("@/components/game/useViewer", () => ({ useViewer: () => ({ environment }) }));
vi.mock("@/components/game/campaignClient", () => ({
  maybeAuthedPostJson: (path: string, body: unknown) => post(path, body),
}));

const { useWalletSighting } = await import("@/components/game/useWalletSighting");

beforeEach(() => {
  address = W;
  environment = "web";
  answer = { ok: true };
  post.mockClear();
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(cleanup);

describe("useWalletSighting", () => {
  it("posts the wallet and where the game runs, then marks today", async () => {
    environment = "farcaster";
    renderHook(() => useWalletSighting());
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledWith("/api/players/seen", { address: W, via: "farcaster" });
    await waitFor(() => expect(localStorage.getItem(sightingStorageKey(W))).toBe(String(utcDay())));
  });

  it("says nothing while the viewer is loading, or without a wallet", async () => {
    environment = "loading";
    renderHook(() => useWalletSighting());
    address = undefined;
    environment = "web";
    renderHook(() => useWalletSighting());
    await new Promise((r) => setTimeout(r, 20));
    expect(post).not.toHaveBeenCalled();
  });

  it("posts once a day per wallet", async () => {
    localStorage.setItem(sightingStorageKey(W), String(utcDay()));
    renderHook(() => useWalletSighting());
    await new Promise((r) => setTimeout(r, 20));
    expect(post).not.toHaveBeenCalled();
  });

  it("leaves the day unmarked when the server didn't store it", async () => {
    answer = { ok: false, error: "not_configured" };
    renderHook(() => useWalletSighting());
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(localStorage.getItem(sightingStorageKey(W))).toBeNull();
  });

  it("reports the new day when the tab stays open across UTC midnight", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    try {
      vi.setSystemTime(Date.UTC(2026, 10, 24, 23, 59, 30));
      renderHook(() => useWalletSighting());
      await act(async () => {});
      expect(post).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem(sightingStorageKey(W))).toBe(String(utcDay(Date.UTC(2026, 10, 24, 12))));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000); // past midnight, no reload, same wallet
      });
      expect(post).toHaveBeenCalledTimes(2);
      expect(localStorage.getItem(sightingStorageKey(W))).toBe(String(utcDay(Date.UTC(2026, 10, 25, 12))));
    } finally {
      vi.useRealTimers();
    }
  });

  it("retries a referral sighting when the server reports a transient lookup failure (refRetry)", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      sessionStorage.setItem(REF_STORAGE_KEY, "starl3xx");
      answer = { ok: true, refRetry: true };
      renderHook(() => useWalletSighting());
      await act(async () => {});
      expect(post).toHaveBeenCalledTimes(1);
      expect(post).toHaveBeenLastCalledWith("/api/players/seen", { address: W, via: "web", ref: "starl3xx" });
      expect(localStorage.getItem(sightingStorageKey(W))).toBe(String(utcDay()));
      // Must NOT mark the ref delivered while refRetry is true.
      expect(sessionStorage.getItem(refSeenStorageKey(W))).toBeNull();

      answer = { ok: false, error: "rate_limited" };
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15_000);
      });
      expect(post).toHaveBeenCalledTimes(2);
      // A transient failure on a retry must schedule the remaining attempt rather than stopping.
      expect(sessionStorage.getItem(refSeenStorageKey(W))).toBeNull();

      answer = { ok: true };
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15_000);
      });
      expect(post).toHaveBeenCalledTimes(3);
      expect(sessionStorage.getItem(refSeenStorageKey(W))).toBe("starl3xx");
    } finally {
      vi.useRealTimers();
    }
  });
});
