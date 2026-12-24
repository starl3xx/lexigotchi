// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CollectorView } from "@/components/game/CollectorView";
import type { PlayerCollectorResponse } from "@/lib/wordmarks";

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

const SAMPLE_DATA: PlayerCollectorResponse = {
  ok: true,
  live: true,
  account: "0x1111111111111111111111111111111111111111",
  pinnedWordmark: null,
  socials: {},
  stats: {
    words: 1,
    dictionaryPct: 0.02,
    claimedTotal: 100,
    claimedSharePct: 1,
    rank: 1,
    totalPlayers: 10,
    awake: 1,
    staked: 1,
    wins: 0,
    jackpotWins: 0,
    bountyWins: 0,
    streak: 1,
    bestStreak: 1,
    dailySharePct: 1,
    earliestCardNumber: 68,
    spelledAllTime: 1,
    ascendedWords: 0,
    casedWords: 0,
    trades: 0,
    rarityMix: { Common: 0, Uncommon: 0, Rare: 1, Legendary: 0, Mythic: 0 },
  },
  alphabet: Array.from({ length: 26 }, () => 0),
  showcaseSlots: [
    {
      word: "STRLX",
      tier: "Rare",
      upper: [true, true, true, true, true],
      staked: true,
      daysUnfed: 0,
      prestigeLevel: 0,
      scene: "stock",
      cased: false,
      number: 68,
    },
    null,
    null,
  ],
  hasCustomShowcase: true,
  topWords: [],
  wordmarks: [],
};

describe("Public Collector card flip (outside /play providers)", () => {
  it("flips a Showcase card cleanly without GameProvider, WagmiProvider, or QueryClientProvider", () => {
    render(<CollectorView mode="public" data={SAMPLE_DATA} />);

    // Flip button mounted by CardTurn; clicking it mounts CardBack (`mini` + `publicView`)
    const flipBtn = screen.getByRole("button", { name: /turn .* over|flip/i });
    fireEvent.click(flipBtn);

    expect(screen.getAllByText(/0068/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/One of one · Not ascended/i)).toBeTruthy();
  });
});
