// @vitest-environment jsdom
/**
 * Two-tab Cheat sheet (How to play | Prices & odds) and sparing contextual CheatLink deep links
 * (decisions.md #120, Direction C).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { setLiveWordUsd } from "@/lib/params";

const openSheet = vi.fn();
const closeSheet = vi.fn();
const nav = vi.fn();

const mockGame = {
  state: { chainBacked: false },
  openSheet,
  closeSheet,
  nav,
  rollRounds: true,
  price: (item: "pack" | "roll" | "snack" | "prestigeSnack") =>
    ({ pack: 4_000_000, roll: 1_000_000, snack: 80_000, prestigeSnack: 80_000 })[item],
  tierClaimFee: (tier: string) =>
    ({ Common: 2_000_000, Uncommon: 4_000_000, Rare: 6_000_000, Legendary: 10_000_000, Mythic: 16_000_000 })[tier] ?? 2_000_000,
  prestigePrice: (level: number) => 2_000_000 * (level + 1),
};

vi.mock("@/components/game/state", async (orig) => {
  const actual = await orig<typeof import("@/components/game/state")>();
  return { ...actual, useGame: () => mockGame };
});
vi.mock("@/components/game/Onboarding", () => ({
  useOnboarding: () => ({ replay: vi.fn() }),
}));
vi.mock("@/components/game/useShare", () => ({
  useOpenUrl: () => vi.fn(),
}));
vi.mock("@/components/game/useProfile", () => ({
  usePublicProfile: () => ({ xEnabled: true, emailEnabled: true, telegramEnabled: true, profilesEnabled: true }),
}));
vi.mock("@/components/game/useLetterSupply", () => ({
  useLetterSupply: () => ({ data: undefined }),
}));

const { CheatSheet } = await import("@/components/game/sheets/CheatSheet");
const { CheatLink } = await import("@/components/game/CheatLink");

afterEach(() => {
  cleanup();
  openSheet.mockReset();
  closeSheet.mockReset();
  nav.mockReset();
});

describe("CheatSheet two-tab reference hub", () => {
  it("opens on How to play by default and switches cleanly to Prices & odds", () => {
    setLiveWordUsd(0.000_000_258, Date.now());
    render(<CheatSheet />);

    expect(screen.getByText("Collect letters")).toBeTruthy();
    expect(screen.queryByText("Where fees go")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Prices & odds" }));

    expect(screen.getByText("Live prices")).toBeTruthy();
    expect(screen.getByText("Daily earnings & rarity")).toBeTruthy();
    expect(screen.getByText("Odds & pity ladders")).toBeTruthy();
    expect(screen.getByText("Where fees go")).toBeTruthy();
    // Canonical USD_NOTE lives in Prices & odds
    expect(screen.getByText("Dollar figures (≈) are at current $WORD price.")).toBeTruthy();
    // Exact derived weights, roll ladder, ascension stages, and fee splits
    expect(screen.getByText("1.25×")).toBeTruthy();
    expect(screen.getByText("4×")).toBeTruthy();
    expect(screen.getByText("40% → 55% → 70% → 85%")).toBeTruthy();
    expect(screen.getByText("Holographic")).toBeTruthy();
    expect(screen.getByText("75% / 10% / 10% / 5%")).toBeTruthy();
    expect(screen.getByText("100% Burned")).toBeTruthy();
    expect(screen.getByText("90% Seller · 10% Pool")).toBeTruthy();
    expect(screen.getByText("80% Studio · 20% Pool buy")).toBeTruthy();
  });

  it("deep-links directly to a focused section and jumps to Mint for full 26-letter odds", () => {
    render(<CheatSheet tab="rates" focus="rates" />);

    const ratesSection = document.getElementById("cheat-rates");
    expect(ratesSection?.getAttribute("data-focused")).toBe("true");
    expect(document.getElementById("cheat-fees")?.getAttribute("data-focused")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "All 26 on Mint →" }));
    expect(closeSheet).toHaveBeenCalledTimes(1);
    expect(nav).toHaveBeenCalledWith("mint");
  });
  it("derives claim dollars from live tierClaimFee instead of static defaults and labels test $WORD on testnet", async () => {
    setLiveWordUsd(0.000_000_25, Date.now());
    // Override Mythic to a custom onchain tier fee (20M $WORD = ≈$5.00 at $0.25/M, not default $4.00)
    const origClaim = mockGame.tierClaimFee;
    mockGame.tierClaimFee = (tier: string) => (tier === "Mythic" ? 20_000_000 : origClaim(tier));
    try {
      render(<CheatSheet tab="rates" />);
      const ratesTable = document.getElementById("cheat-rates");
      expect(ratesTable?.textContent).toContain("20.00M");
      expect(ratesTable?.textContent).toContain("≈$5.00");
      expect(ratesTable?.textContent).not.toContain("$4");
    } finally {
      mockGame.tierClaimFee = origClaim;
    }
  });
});

describe("CheatLink contextual jump pill", () => {
  it("opens the Cheat sheet on Prices & odds focused on the requested section", () => {
    render(<CheatLink focus="odds" label="Odds" />);
    fireEvent.click(screen.getByRole("button", { name: "Odds" }));
    expect(openSheet).toHaveBeenCalledWith({ kind: "cheatsheet", tab: "rates", focus: "odds" });
  });
});
