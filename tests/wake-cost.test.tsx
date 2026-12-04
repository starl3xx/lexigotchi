// @vitest-environment jsdom
/**
 * Live wake cost context across the Mailbox and all Wake surfaces (wakeCost.ts, useWakeCost.ts,
 * InboxList.tsx). Verifies exact cost math for free-available, used, unverified, and unknown/caretaker
 * states, plus Mailbox rendering.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

window.matchMedia = ((q: string) => ({
  matches: false,
  media: q,
  addEventListener() {},
  removeEventListener() {},
})) as unknown as typeof window.matchMedia;
import {
  eachWakeCostLine,
  resolveWakeFreeState,
  todayBothWakeCostLine,
  wakeCostSummary,
} from "@/components/game/wakeCost";

const fmt = (n: number) => `${Math.round(n / 1_000)}K $WORD (≈$${(n / 4_000_000).toFixed(2)})`;

describe("resolveWakeFreeState", () => {
  it("resolves practice mode synchronously from freeSnackUsed", () => {
    expect(
      resolveWakeFreeState({
        chainBacked: false,
        freeSnackUsed: false,
        targets: [{ mine: true }],
      }),
    ).toBe("available");
    expect(
      resolveWakeFreeState({
        chainBacked: false,
        freeSnackUsed: true,
        targets: [{ mine: true }],
      }),
    ).toBe("used");
  });

  it("handles chain mode server states and caretaker targets honestly", () => {
    const base = {
      chainBacked: true,
      freeSnackUsed: false,
      serverState: "available" as const,
      targets: [{ mine: true }],
    };
    expect(resolveWakeFreeState(base)).toBe("available");
    expect(resolveWakeFreeState({ ...base, serverState: "unverified" })).toBe("unverified");
    expect(resolveWakeFreeState({ ...base, serverState: "used" })).toBe("used");
    expect(resolveWakeFreeState({ ...base, serverState: "unknown" })).toBe("unknown");
    expect(resolveWakeFreeState({ ...base, serverState: undefined })).toBe("unknown");
    // Caretaker waking another staker's word cannot rely on the connected wallet's own profile
    expect(resolveWakeFreeState({ ...base, targets: [{ mine: false }] })).toBe("unknown");
    // Independent multi-button lists check anyFirst across all listed targets
    expect(
      resolveWakeFreeState({ ...base, targets: [{ mine: true }, { mine: false }], anyFirst: true }),
    ).toBe("unknown");
    expect(
      resolveWakeFreeState({ ...base, targets: [{ mine: true }, { mine: false }], anyFirst: false }),
    ).toBe("available");
  });
});

describe("wakeCostSummary and helpers", () => {
  it("formats 1 word and multi-word wakes across all free states", () => {
    const oneFree = wakeCostSummary({ count: 1, snackPrice: 80_000, freeState: "available", formatAmount: fmt });
    expect(oneFree).toMatchObject({ paidCount: 0, total: 0, isFree: true, text: "Free today" });

    const twoFree = wakeCostSummary({ count: 2, snackPrice: 80_000, freeState: "available", formatAmount: fmt });
    expect(twoFree).toMatchObject({
      paidCount: 1,
      total: 80_000,
      isFree: false,
      text: "80K $WORD (≈$0.02) · 1st free today",
      shortText: "80K $WORD (≈$0.02) (1st free)",
    });

    const twoUsed = wakeCostSummary({ count: 2, snackPrice: 80_000, freeState: "used", formatAmount: fmt });
    expect(twoUsed).toMatchObject({ paidCount: 2, total: 160_000, isFree: false, text: "160K $WORD (≈$0.04)" });

    const twoUnverified = wakeCostSummary({ count: 2, snackPrice: 80_000, freeState: "unverified", formatAmount: fmt });
    expect(twoUnverified).toMatchObject({ paidCount: 2, total: 160_000, isFree: false, text: "160K $WORD (≈$0.04)" });

    const twoUnknown = wakeCostSummary({ count: 2, snackPrice: 80_000, freeState: "unknown", formatAmount: fmt });
    expect(twoUnknown).toMatchObject({ paidCount: 2, total: 160_000, isFree: false, text: "Up to 160K $WORD (≈$0.04)" });
  });

  it("formats combined TodayStage and partial RunningWords lines", () => {
    expect(todayBothWakeCostLine({ allCount: 3, snackPrice: 80_000, freeState: "available", formatAmount: fmt })).toBe(
      "1st free today · all 3: 160K $WORD (≈$0.04)",
    );
    expect(todayBothWakeCostLine({ allCount: 3, snackPrice: 80_000, freeState: "used", formatAmount: fmt })).toBe(
      "80K $WORD (≈$0.02) each · all 3: 240K $WORD (≈$0.06)",
    );
    expect(eachWakeCostLine({ snackPrice: 80_000, freeState: "available", formatAmount: fmt })).toBe(
      "1st free today, then 80K $WORD (≈$0.02) each",
    );
    expect(eachWakeCostLine({ snackPrice: 80_000, freeState: "used", formatAmount: fmt })).toBe(
      "80K $WORD (≈$0.02) each",
    );
  });
});

// Component verification: Mailbox wake row shows live cost context
const mockState = {
  chainBacked: false,
  pricesKnown: true,
  freeSnackUsed: false,
  freeSnackKnown: true,
  words: [
    { word: "THUMP", mine: true, staked: true, daysUnfed: 1, upper: [true, true, true, true, true], tier: "Common", prestigeLevel: 0, prestigePity: 0, lastFedAt: 0 },
    { word: "ULTRA", mine: true, staked: true, daysUnfed: 1, upper: [true, true, true, true, true], tier: "Common", prestigeLevel: 0, prestigePity: 0, lastFedAt: 0 },
  ],
};

vi.mock("@/components/game/state", async (orig) => {
  const actual = await orig<typeof import("@/components/game/state")>();
  return {
    ...actual,
    useGame: () => ({
      state: mockState,
      price: () => 80_000,
      nav: vi.fn(),
      openSheet: vi.fn(),
      openPending: vi.fn(),
      dailyMint: vi.fn(),
      toast: vi.fn(),
      nextMail: null,
    }),
    wordAndUsd: (_s: unknown, n: number) => fmt(n),
  };
});
vi.mock("@/components/game/wake/wakeRun", () => ({
  useWake: () => vi.fn(),
}));

const { InboxList } = await import("@/components/game/inbox/InboxList");

afterEach(cleanup);

describe("Mailbox wake cost context", () => {
  const baseInbox = {
    todos: [{ kind: "wake" as const, key: "wake", n: 2, words: ["THUMP", "ULTRA"], asleep: [], sleepy: ["THUMP", "ULTRA"] }],
    notes: [],
    milestones: [],
    milestonesTried: new Set<number>(),
    openedGifts: new Set<number>(),
    markGiftOpened: vi.fn(),
    markMilestoneTried: vi.fn(),
    notesLoading: false,
    notesFailed: false,
    refetchNotes: vi.fn(),
    count: 1,
    markSeen: vi.fn(),
  };

  it("shows exact cost with 1st free today when free wake is available", () => {
    mockState.freeSnackUsed = false;
    render(<InboxList inbox={baseInbox as never} fresh={new Set()} onDone={vi.fn()} />);
    expect(screen.getByText("Wake all 2")).toBeTruthy();
    expect(screen.getByText("80K $WORD (≈$0.02) · 1st free today")).toBeTruthy();
  });

  it("shows full cost when free wake is already used today", () => {
    mockState.freeSnackUsed = true;
    render(<InboxList inbox={baseInbox as never} fresh={new Set()} onDone={vi.fn()} />);
    expect(screen.getByText("160K $WORD (≈$0.04)")).toBeTruthy();
  });
});
