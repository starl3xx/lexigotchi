// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OpeningCountdown } from "@/components/OpeningCountdown";
import { OPENS_AT_MS } from "@/lib/opening";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the closed game's clock (decisions.md #141)", () => {
  it("counts down to the hour, then asks for a refresh and never says the game is open", () => {
    vi.useFakeTimers({ now: OPENS_AT_MS - 61_000 });
    const { container } = render(<OpeningCountdown />);
    expect(container.textContent).toContain("0h 01m 01s");
    act(() => void vi.advanceTimersByTime(60_000));
    expect(container.textContent).toContain("0h 00m 01s");
    act(() => void vi.advanceTimersByTime(5_000));
    expect(container.textContent).toContain("0h 00m 00s");
    expect(container.textContent).toContain("Opening any minute now");
    expect(container.textContent).toContain("Refresh this page to play.");
  });
});
