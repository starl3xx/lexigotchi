// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LandingXPopup, X_POPUP_DISMISS_KEY } from "@/components/landing/LandingXPopup";
import type { PublishedXPost } from "@/lib/xFeedFormat";

const SAMPLE_POSTS: PublishedXPost[] = [
  {
    id: "101",
    text: "Mainnet opens Dec 22. Collect $WORD on Base #Lexigotchi",
    publishedAt: "2026-12-21T12:00:00.000Z",
    url: "https://x.com/lexigotchi/status/101",
    imageUrl: "/api/x-feed/media/550e8400-e29b-41d4-a716-446655440000",
    imageAlt: "MAGIC word card",
  },
  {
    id: "102",
    text: "This week’s bounty theme is Bookends.",
    publishedAt: "2026-12-19T12:00:00.000Z",
    url: "https://x.com/lexigotchi/status/102",
    imageUrl: null,
    imageAlt: "",
  },
];

describe("LandingXPopup", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
    Object.defineProperty(window, "innerWidth", { value: 1440, writable: true, configurable: true });
    window.matchMedia = ((q: string) => ({
      matches: false,
      media: q,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reveals after the delay, switches slides on segment click, auto-advances every 7s, and pauses on hover", () => {
    render(<LandingXPopup initialPosts={SAMPLE_POSTS} revealDelayMs={1500} />);

    const aside = screen.getByTestId("landing-x-popup");
    expect(aside.className).not.toContain("is-visible");

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(aside.className).toContain("is-visible");
    const avatar = aside.querySelector("img");
    expect(avatar?.getAttribute("src")).toBe("/brand/logo-b-192.png");
    expect(screen.getByText("Dec 21")).toBeTruthy();
    expect(screen.getByRole("link", { name: /View on X/ }).getAttribute("href")).toBe(SAMPLE_POSTS[0].url);
    expect(screen.getByRole("link", { name: "Follow on X" }).getAttribute("href")).toBe(
      "https://x.com/intent/follow?screen_name=lexigotchi",
    );

    // Click second segment to jump directly
    fireEvent.click(screen.getByRole("button", { name: "Show post 2 of 2" }));
    expect(screen.getByText("Dec 19")).toBeTruthy();
    expect(screen.getByRole("link", { name: /View on X/ }).getAttribute("href")).toBe(SAMPLE_POSTS[1].url);

    // Hover pauses 7s auto-advance
    fireEvent.pointerEnter(aside);
    act(() => {
      vi.advanceTimersByTime(7500);
    });
    expect(screen.getByText("Dec 19")).toBeTruthy();

    // Leaving resumes auto-advance back to slide 1
    fireEvent.pointerLeave(aside);
    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(screen.getByText("Dec 21")).toBeTruthy();

    // Pointer leave does not cancel focus pause while focus remains inside the popup
    const followLink = screen.getByRole("link", { name: "Follow on X" });
    fireEvent.focus(followLink);
    fireEvent.pointerEnter(aside);
    fireEvent.pointerLeave(aside);
    act(() => {
      vi.advanceTimersByTime(7500);
    });
    expect(screen.getByText("Dec 21")).toBeTruthy();
  });

  it("persists dismissal in sessionStorage and skips fetching /api/x-feed in a dismissed session", () => {
    render(<LandingXPopup initialPosts={SAMPLE_POSTS} revealDelayMs={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss X updates" }));
    expect(screen.queryByTestId("landing-x-popup")).toBeNull();
    expect(window.sessionStorage.getItem(X_POPUP_DISMISS_KEY)).toBe("1");

    cleanup();
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    render(<LandingXPopup />);
    expect(screen.queryByTestId("landing-x-popup")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("is one line on a phone: the newest post, a way to close it, and nothing that moves", () => {
    Object.defineProperty(window, "innerWidth", { value: 390, writable: true, configurable: true });
    render(<LandingXPopup initialPosts={SAMPLE_POSTS} revealDelayMs={100} />);
    act(() => void vi.advanceTimersByTime(20_000));
    const popup = screen.getByTestId("landing-x-popup");
    expect(popup.querySelectorAll("a")).toHaveLength(1);
    expect(popup.querySelector("a")?.getAttribute("href")).toBe(SAMPLE_POSTS[0].url);
    expect(popup.textContent).toBe(SAMPLE_POSTS[0].text);
    fireEvent.click(screen.getByLabelText("Dismiss X updates"));
    expect(screen.queryByTestId("landing-x-popup")).toBeNull();
    expect(window.sessionStorage.getItem(X_POPUP_DISMISS_KEY)).toBe("1");
  });

  it("starts at the newest post again when a turned phone brings the full card back", () => {
    render(<LandingXPopup initialPosts={SAMPLE_POSTS} revealDelayMs={100} />);
    act(() => void vi.advanceTimersByTime(200));
    fireEvent.click(screen.getByLabelText("Show post 2 of 2"));
    const turn = (w: number) => {
      Object.defineProperty(window, "innerWidth", { value: w, writable: true, configurable: true });
      act(() => void window.dispatchEvent(new Event("resize")));
    };
    fireEvent.pointerEnter(screen.getByTestId("landing-x-popup")); // paused, and it never says it left
    turn(390);
    turn(1440);
    expect(screen.getByLabelText("Show post 1 of 2").getAttribute("aria-current")).toBe("true");
    expect(screen.getByText("View on X").closest("a")?.getAttribute("href")).toBe(SAMPLE_POSTS[0].url);
    act(() => void vi.advanceTimersByTime(7_000));
    expect(screen.getByLabelText("Show post 2 of 2").getAttribute("aria-current")).toBe("true"); // and it moves again
  });
});
