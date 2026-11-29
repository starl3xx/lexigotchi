// @vitest-environment jsdom
/**
 * Interactive landing page modules:
 * - LandingHeroCard switches across live faces/presets and flips front <-> back.
 * - LandingCardPlayground previews any 5-letter dictionary word, rejects unknown words cleanly,
 *   switches card faces and finishes, and flips front <-> back.
 * - WakeDemo wakes the sleeping letter on tap and toggles aria-pressed.
 * - OnchainSpecs renders the ERC-1155 / ERC-721 / fairness breakdown with derived dictionary count.
 */
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { LandingHeroCard, type HeroPreset } from "@/components/landing/LandingHeroCard";
import { LandingCardPlayground } from "@/components/landing/LandingCardPlayground";
import { WakeDemo } from "@/components/landing/WakeDemo";
import { OnchainSpecs } from "@/components/landing/OnchainSpecs";
import { WORDS } from "@/lib/howItWorks";

window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

afterEach(cleanup);

const PRESETS: readonly HeroPreset[] = [
  { word: "JAZZY", scene: "stage", faceName: "The Stage", upper: [true, true, false, false, false], gild: 0 },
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
});
