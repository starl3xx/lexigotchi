// @vitest-environment jsdom
/**
 * Guardrails for the players' Telegram group link inside `/play`:
 * - Single env-overridable constant (`TELEGRAM_GROUP_URL` in lib/site.ts)
 * - Dismissible Today strip for real connected wallets (hidden for visitors / practice mode)
 * - Wired across Sidebar, More, Quick Jump, and Profile -> Reminders
 * - Kept inside `/play` only (not on LandingPage, Onboarding, or Mintlify docs)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TELEGRAM_GROUP_URL } from "@/lib/site";

const openUrl = vi.fn();
let mockState: {
  chainBacked: boolean;
  status: "ready" | "connecting" | "signed-out";
  lower?: number[];
  upper?: number[];
  words?: unknown[];
  mintCount?: number;
  dailyMinted?: boolean;
} = {
  chainBacked: true,
  status: "ready",
  lower: [1],
  upper: [],
  words: [],
  mintCount: 0,
  dailyMinted: false,
};

vi.mock("@/components/game/state", () => ({
  useGame: () => ({ state: mockState }),
}));
vi.mock("@/components/game/useShare", () => ({
  useOpenUrl: () => openUrl,
}));

const { TelegramGroupBanner, TG_GROUP_DISMISSED_KEY } = await import(
  "@/components/game/TelegramGroupBanner"
);

beforeEach(() => {
  localStorage.clear();
  openUrl.mockClear();
  mockState = {
    chainBacked: true,
    status: "ready",
    lower: [1],
    upper: [],
    words: [],
    mintCount: 0,
    dailyMinted: false,
  };
});

afterEach(cleanup);

describe("TelegramGroupBanner", () => {
  it("renders for a connected wallet and hides + persists on Join or Dismiss", () => {
    const { container } = render(<TelegramGroupBanner />);
    expect(screen.getByText("Join the players’ Telegram group")).toBeTruthy();

    // House copy rules: no em dashes, no banned vocab
    const text = container.textContent ?? "";
    expect(text).not.toContain("—");
    expect(text).not.toMatch(/\b(yield|fed|NFT|scene|lottery|ticket|drawn)\b/i);

    fireEvent.click(screen.getByRole("button", { name: "Join ↗" }));
    expect(openUrl).toHaveBeenCalledWith(TELEGRAM_GROUP_URL);
    expect(localStorage.getItem(TG_GROUP_DISMISSED_KEY)).toBe("1");
    expect(screen.queryByText("Join the players’ Telegram group")).toBeNull();
  });

  it("hides and persists when dismissed", () => {
    render(<TelegramGroupBanner />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss Telegram group banner" }));
    expect(openUrl).not.toHaveBeenCalled();
    expect(localStorage.getItem(TG_GROUP_DISMISSED_KEY)).toBe("1");
    expect(screen.queryByText("Join the players’ Telegram group")).toBeNull();
  });

  it("stays hidden when already dismissed, signed out, or in practice mode", () => {
    localStorage.setItem(TG_GROUP_DISMISSED_KEY, "1");
    const { rerender } = render(<TelegramGroupBanner />);
    expect(screen.queryByText("Join the players’ Telegram group")).toBeNull();

    localStorage.clear();
    mockState = { chainBacked: true, status: "signed-out" };
    rerender(<TelegramGroupBanner />);
    expect(screen.queryByText("Join the players’ Telegram group")).toBeNull();

    mockState = { chainBacked: false, status: "ready", lower: [1] };
    rerender(<TelegramGroupBanner />);
    expect(screen.queryByText("Join the players’ Telegram group")).toBeNull();
  });

  it("waits until a brand-new wallet has at least one letter, word, or mint", () => {
    mockState = {
      chainBacked: true,
      status: "ready",
      lower: [],
      upper: [],
      words: [],
      mintCount: 0,
      dailyMinted: false,
    };
    const { rerender } = render(<TelegramGroupBanner />);
    expect(screen.queryByText("Join the players’ Telegram group")).toBeNull();

    mockState = { ...mockState, dailyMinted: true };
    rerender(<TelegramGroupBanner />);
    expect(screen.getByText("Join the players’ Telegram group")).toBeTruthy();
  });
});

describe("Telegram group cross-surface wiring", () => {
  const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

  it("surfaces TELEGRAM_GROUP_URL across all /play navigation and reminder touchpoints", () => {
    expect(read("src/components/game/GameApp.tsx")).toContain("TELEGRAM_GROUP_URL");
    expect(read("src/components/game/screens/MoreScreen.tsx")).toContain("TELEGRAM_GROUP_URL");
    expect(read("src/components/game/QuickJump.tsx")).toContain("TELEGRAM_GROUP_URL");
    expect(read("src/components/game/TelegramRow.tsx")).toContain("TELEGRAM_GROUP_URL");
    expect(read("src/components/game/screens/HomeScreen.tsx")).toContain("<TelegramGroupBanner />");
  });

  it("keeps the invite link out of public landing, onboarding, and docs", () => {
    expect(read("src/components/landing/LandingPage.tsx")).not.toContain("TELEGRAM_GROUP_URL");
    expect(read("src/components/landing/LandingPage.tsx")).not.toContain("t.me/");
    expect(read("src/components/game/Onboarding.tsx")).not.toContain("TELEGRAM_GROUP_URL");
    expect(read("docs-site/docs.json")).not.toContain("t.me/");
  });
});
