// @vitest-environment jsdom
/**
 * Interactive landing page modules:
 * - LandingHeroCard switches across live faces/presets and flips front <-> back.
 * - LandingCardPlayground previews any 5-letter dictionary word, rejects unknown words cleanly,
 *   switches card faces and finishes, and flips front <-> back.
 * - WakeDemo wakes the sleeping letter on tap and toggles aria-pressed.
 * - OnchainSpecs renders the ERC-1155 / ERC-721 / fairness breakdown with derived dictionary count.
 * - The whole page: a row that scrolls in its own box sits in grid boxes that may shrink, so the
 *   hero fits a phone.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { LandingHeroCard, type HeroPreset } from "@/components/landing/LandingHeroCard";
import { LandingCardPlayground } from "@/components/landing/LandingCardPlayground";
import { WakeDemo } from "@/components/landing/WakeDemo";
import { OnchainSpecs } from "@/components/landing/OnchainSpecs";
import { LandingPage } from "@/components/landing/LandingPage";
import { WORDS } from "@/lib/howItWorks";

window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

afterEach(cleanup);

// The words the game offers (GET /api/dictionary/words, decisions.md #111): every word unless a test holds some back.
const offeredMock = vi.hoisted(() => ({ held: new Set<string>() }));
vi.mock("@/components/landing/useOfferedWords", async () => {
  const { WORDS: ALL } = await import("@/lib/dictionary");
  return {
    useOfferedWords: () => {
      const words = ALL.filter((w) => !offeredMock.held.has(w));
      return { words, offered: new Set(words), failed: false };
    },
  };
});

const PRESETS: readonly HeroPreset[] = [
  { word: "JAZZY", scene: "stage", faceName: "Stage", upper: [true, true, false, false, false], gild: 0 },
  { word: "QUILL", scene: "bookshelf", faceName: "Bookshelf", upper: [true, true, true, false, false], gild: 0 },
];

describe("interactive landing modules", () => {
  it("LandingHeroCard switches presets and flips to the engraved back", () => {
    render(<LandingHeroCard presets={PRESETS} initialFront={<div data-testid="ssr-front">JAZZY</div>} />);
    expect(screen.getByTestId("ssr-front")).toBeTruthy();

    // Flip to back
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "Back" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByAltText(/The back of JAzzy’s card/)).toBeTruthy();

    // Switch preset resets to front and updates caption
    fireEvent.click(screen.getByRole("button", { name: /QUILL/ }));
    expect(screen.getByRole("button", { name: "Front" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/Bookshelf/, { selector: "p" })).toBeTruthy();
  });

  it("LandingCardPlayground accepts dictionary words, flags invalid 5-letter input, and switches faces/finishes", () => {
    render(<LandingCardPlayground />);
    const input = screen.getByRole("searchbox", { name: /Try any 5-letter dictionary word/ });
    expect((input as HTMLInputElement).value).toBe("CRANE");

    // Invalid 5-letter word shows polite feedback and keeps previous valid word on card
    fireEvent.change(input, { target: { value: "zzzzz" } });
    expect(screen.getByText(/ZZZZZ isn’t in the dictionary/)).toBeTruthy();

    // Clicking a quick pick switches the live word
    fireEvent.click(screen.getByRole("button", { name: "JAZZY" }));
    expect((input as HTMLInputElement).value).toBe("JAZZY");

    // Switching face and finish updates aria-pressed (Shop face is clearly marked)
    const spaceBtn = screen.getByRole("button", { name: /Outer Space · Shop/ });
    fireEvent.click(spaceBtn);
    expect(spaceBtn.getAttribute("aria-pressed")).toBe("true");

    const holoBtn = screen.getByRole("button", { name: "Holographic" });
    fireEvent.click(holoBtn);
    expect(holoBtn.getAttribute("aria-pressed")).toBe("true");

    // Flip button turns to back
    fireEvent.click(screen.getByRole("button", { name: "Flip to back" }));
    expect(screen.getByRole("button", { name: "Show front" })).toBeTruthy();
  });

  it("LandingCardPlayground never draws or offers a word held back for a set (decisions.md #111)", () => {
    offeredMock.held = new Set(["CRANE", "JAZZY"]);
    try {
      render(<LandingCardPlayground />);
      const input = screen.getByRole("searchbox", { name: /Try any 5-letter dictionary word/ }) as HTMLInputElement;
      // the default word is held: the card moves to the first example on offer, and the held one isn't a pick
      expect(input.value).toBe("QUILL");
      expect(screen.queryByRole("button", { name: "JAZZY" })).toBeNull();
      expect(screen.getByRole("button", { name: "QUILL" })).toBeTruthy();
      // typed in, a held word is the game's one line
      fireEvent.change(input, { target: { value: "jazzy" } });
      expect(screen.getByText("JAZZY joins the game in an upcoming themed set.")).toBeTruthy();
    } finally {
      offeredMock.held = new Set();
    }
  });

  it("WakeDemo toggles sleeping y awake on tap", () => {
    render(<WakeDemo />);
    const btn = screen.getByRole("button", { name: /Tap to wake y/ });
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(btn);
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    expect(btn.textContent).toContain("Awake! Tap to nap");
  });

  it("OnchainSpecs displays ERC-1155, ERC-721, and derived dictionary count", () => {
    render(<OnchainSpecs />);
    expect(screen.getByText("ERC-1155")).toBeTruthy();
    expect(screen.getByText(/ERC-721/)).toBeTruthy();
    expect(screen.getByText(new RegExp(WORDS))).toBeTruthy();
  });

  it("a row that scrolls in its own box sits in grid boxes that may shrink, so the hero fits a phone", () => {
    // A grid item is never narrower than its contents unless it carries `min-w-0`, and a row that
    // does not wrap is as wide as all its chips. Without the class the hero’s one column was
    // 687 px wide on every phone: the card and the paragraph were cut at the right edge, and the
    // switcher had nothing to scroll, so its last chips could not be reached. jsdom lays nothing
    // out, so this holds the classes; the widths themselves were measured in Chromium and WebKit.
    const { container } = render(<LandingPage />);
    const switcher = screen.getByRole("group", { name: "Featured cards" });
    // one swipeable row on a phone: a scroller of its own, no wider than its column
    expect(switcher.classList.contains("overflow-x-auto")).toBe(true);
    expect(switcher.classList.contains("max-w-full")).toBe(true);

    const isGrid = (el: Element) => [...el.classList].some((c) => /(^|:)(inline-)?grid$/.test(c));
    const scrollers = [...container.querySelectorAll(`[class~="overflow-x-auto"]`)];
    expect(scrollers).toContain(switcher);
    for (const row of scrollers) {
      for (let el: Element = row; el.parentElement && el !== container; el = el.parentElement) {
        if (isGrid(el.parentElement)) expect(el.classList.contains("min-w-0"), `<${el.tagName.toLowerCase()} class="${el.className}"> holds a row that scrolls`).toBe(true);
      }
    }
  });
});
