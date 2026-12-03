// @vitest-environment jsdom
/**
 * Market letter shelf lower/UPPER cues, Counter filter respect, and dual-case sell links
 * (components/game/market/LettersBoard.tsx).
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { LetterBook } from "@/lib/market/types";

const mockState = {
  chainBacked: false,
  pricesKnown: true,
  lower: Array.from({ length: 26 }, (_, i) => (i === 4 ? 3 : i === 0 ? 2 : 0)), // 3 × e, 2 × a
  upper: Array.from({ length: 26 }, (_, i) => (i === 4 ? 2 : 0)), // 2 × E
  allLower: Array.from({ length: 26 }, () => 0),
  allUpper: Array.from({ length: 26 }, () => 0),
  connected: true,
  address: "0x0000000000000000000000000000000000000001",
  balance: 100_000_000,
};

const letterBook: Record<number, LetterBook> = {
  // a: lowercase only
  0: {
    asks: [{ orderHash: "0xlower-a", maker: "0x00000000000000000000000000000000000000aa", letterId: 0, unitPrice: 1_000_000, available: 2, listedAt: new Date().toISOString() }],
    more: false,
  },
  // e: BOTH lowercase (4) and UPPERCASE (30)
  4: {
    asks: [{ orderHash: "0xlower-e", maker: "0x00000000000000000000000000000000000000bb", letterId: 4, unitPrice: 1_200_000, available: 3, listedAt: new Date().toISOString() }],
    more: false,
  },
  30: {
    asks: [{ orderHash: "0xupper-e", maker: "0x00000000000000000000000000000000000000cc", letterId: 30, unitPrice: 4_500_000, available: 1, listedAt: new Date().toISOString() }],
    more: false,
  },
};

vi.mock("@/components/game/state", () => ({
  useGame: () => ({
    state: mockState,
    price: (k: "pack" | "roll") => (k === "pack" ? 4_000_000 : 1_000_000),
    nav: vi.fn(),
    openSheet: vi.fn(),
    market: {
      loading: false,
      letterBook,
      letterStats: {},
      faces: {},
      isMine: () => false,
      isHere: () => false,
      buyLetters: vi.fn(),
      cancelLetterListing: vi.fn(),
      moreAsks: vi.fn(),
    },
  }),
  mineLower: (s: typeof mockState) => s.lower,
  mineUpper: (s: typeof mockState) => s.upper,
  fmtWord: (n: number) => `${(n / 1_000_000).toFixed(1)}M`,
  wordUnit: () => "$WORD",
  wordAndUsd: (_s: unknown, n: number) => `${(n / 1_000_000).toFixed(1)}M $WORD`,
}));

Element.prototype.scrollIntoView = vi.fn();

vi.mock("@/components/game/useDictionary", () => ({
  useOpenWord: () => vi.fn(),
}));

vi.mock("@/components/game/useRarity", () => ({
  useTierOf: () => () => "Common",
}));

vi.mock("@/components/game/UsdNote", () => ({
  UsdFig: () => null,
}));

vi.mock("@/components/game/PlayerChip", () => ({
  PlayerChip: ({ address }: { address: string }) => <span>{address.slice(0, 6)}</span>,
}));

vi.mock("@/components/game/LetterTile", () => ({
  LetterTile: ({ char, upper }: { char: string; upper?: boolean }) => (
    <span data-testid={`tile-${upper ? "upper" : "lower"}-${char}`}>{char}</span>
  ),
}));

const { LettersBoard } = await import("@/components/game/market/LettersBoard");

function Harness({ onSell }: { onSell: (id: number) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <LettersBoard
      open={open}
      setOpen={setOpen}
      short={new Map()}
      here={{ lower: mockState.lower, upper: mockState.upper }}
      all={{ lower: mockState.lower, upper: mockState.upper }}
      flagged={new Set()}
      onSell={onSell}
    />
  );
}

afterEach(() => {
  cleanup();
});

describe("Market LettersBoard lower/UPPER polish", () => {
  it("flags letters that have both cases stocked in All mode and shows separate Sell links when holding both", () => {
    const onSell = vi.fn();
    render(<Harness onSell={onSell} />);

    // Legend appears when at least one letter has both cases stocked
    expect(screen.getByText("UPPERCASE also for sale.")).toBeTruthy();

    // 'e' has both lower and upper: aria-label names both and tile shows the blue raised dot
    const eSlot = screen.getByRole("button", { name: /^e \(lowercase and UPPERCASE E\): 4 for sale/ });
    expect(eSlot.querySelector('[title="UPPERCASE E also for sale"]')).toBeTruthy();

    // 'a' only has lowercase: no blue dot
    const aSlot = screen.getByRole("button", { name: /^a: 2 for sale/ });
    expect(aSlot.querySelector('[title*="also for sale"]')).toBeNull();

    // Open 'e' (player holds 3 × e and 2 × E): both sell actions are offered
    fireEvent.click(eSlot);
    fireEvent.click(screen.getByRole("button", { name: "Sell e" }));
    expect(onSell).toHaveBeenLastCalledWith(4);
    fireEvent.click(screen.getByRole("button", { name: "Sell UPPERCASE E" }));
    expect(onSell).toHaveBeenLastCalledWith(30);

    // Open 'a' (player holds only lowercase): keeps the single "Sell some" link
    fireEvent.click(aSlot);
    fireEvent.click(screen.getByRole("button", { name: "Sell some" }));
    expect(onSell).toHaveBeenLastCalledWith(0);
  });

  it("respects the active lowercase/UPPERCASE filter inside the Counter and offers Show all cases when the other case is stocked", () => {
    render(<Harness onSell={vi.fn()} />);

    // Switch filter to UPPERCASE and open E
    fireEvent.click(screen.getByRole("button", { name: "UPPERCASE" }));
    const eSlot = screen.getByRole("button", { name: /^UPPERCASE E: 1 for sale/ });
    fireEvent.click(eSlot);

    expect(screen.getByRole("heading", { name: "Who’s selling UPPERCASE E" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "UPPERCASE E" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "lowercase e" })).toBeNull();

    // Open A (which only has lowercase asks): tells player lowercase is on the shelf with one-tap Show all cases
    fireEvent.click(screen.getByRole("button", { name: /^UPPERCASE A: none for sale/ }));
    expect(screen.getByRole("heading", { name: "No UPPERCASE A for sale" })).toBeTruthy();
    expect(screen.getByText(/Lowercase a is on the shelf\./)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Show all cases" }));
    expect(screen.getByRole("heading", { name: "Who’s selling a" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "lowercase a" })).toBeTruthy();
  });
});
