// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, fireEvent, cleanup } from "@testing-library/react";
import { Tooltip, computeTooltipCoords } from "../src/components/game/Tooltip";

function mockMatchMedia(fineHover: boolean, smUp = true) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn((query: string) => ({
      matches: query.includes("pointer: fine") ? fineHover : query.includes("640px") ? smUp : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("Tooltip top-layer portal & viewport collision handling", () => {
  beforeEach(() => {
    mockMatchMedia(true, true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("portals out of overflow-hidden ancestors (e.g. Leaderboard card) into document.body", () => {
    const { container } = render(
      <div className="overflow-hidden" data-testid="clipped-card">
        <Tooltip label="$WORD Nerd" side="top">
          <span>Badge</span>
        </Tooltip>
      </div>,
    );

    const host = container.querySelector(".tt-host") as HTMLElement;
    expect(document.body.querySelector(".tt-bubble")).toBeNull();

    fireEvent.mouseEnter(host);

    const bubble = document.body.querySelector(".tt-bubble") as HTMLElement | null;
    expect(bubble).not.toBeNull();
    expect(bubble?.textContent).toBe("$WORD Nerd");
    expect(bubble?.parentElement).toBe(document.body);
    expect(container.querySelector(".tt-bubble")).toBeNull();

    fireEvent.mouseLeave(host);
    expect(document.body.querySelector(".tt-bubble")).toBeNull();
  });

  it("portals into the closest <dialog> when rendered inside a modal Sheet", () => {
    const { container } = render(
      <dialog open>
        <div className="overflow-hidden">
          <Tooltip label="Pinned Wordmark: Lexi OG" side="bottom">
            <span>Lexi OG</span>
          </Tooltip>
        </div>
      </dialog>,
    );

    const dialog = container.querySelector("dialog") as HTMLElement;
    const host = container.querySelector(".tt-host") as HTMLElement;
    fireEvent.mouseEnter(host);

    const bubble = dialog.querySelector(".tt-bubble") as HTMLElement | null;
    expect(bubble).not.toBeNull();
    expect(bubble?.parentElement).toBe(dialog);
  });

  it("never opens on hover for coarse/touch pointers", () => {
    mockMatchMedia(false, false);
    const { container } = render(
      <Tooltip label="$WORD Nerd" side="top">
        <span>Badge</span>
      </Tooltip>,
    );

    const host = container.querySelector(".tt-host") as HTMLElement;
    fireEvent.mouseEnter(host);
    expect(document.body.querySelector(".tt-bubble")).toBeNull();
  });

  it("dismisses immediately on scroll, Escape, or pointerdown", () => {
    const { container } = render(
      <Tooltip label="$WORD Nerd" side="top">
        <button type="button">Row</button>
      </Tooltip>,
    );
    const host = container.querySelector(".tt-host") as HTMLElement;

    fireEvent.mouseEnter(host);
    expect(document.body.querySelector(".tt-bubble")).not.toBeNull();
    fireEvent.scroll(window);
    expect(document.body.querySelector(".tt-bubble")).toBeNull();

    fireEvent.mouseEnter(host);
    expect(document.body.querySelector(".tt-bubble")).not.toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(document.body.querySelector(".tt-bubble")).toBeNull();

    fireEvent.mouseEnter(host);
    expect(document.body.querySelector(".tt-bubble")).not.toBeNull();
    fireEvent.pointerDown(host);
    expect(document.body.querySelector(".tt-bubble")).toBeNull();
  });

  it("keeps tooltip open while either hover or focus-visible remains active", () => {
    const { container } = render(
      <Tooltip label="Cheat sheet" side="top">
        <button type="button">Rules</button>
      </Tooltip>,
    );
    const host = container.querySelector(".tt-host") as HTMLElement;
    const btn = container.querySelector("button") as HTMLButtonElement;
    vi.spyOn(btn, "matches").mockImplementation((sel) => sel === ":focus-visible");

    // Keyboard focus opens tooltip, pointer enter + leave must NOT close it while still focused
    fireEvent.focus(btn);
    expect(document.body.querySelector(".tt-bubble")).not.toBeNull();
    fireEvent.mouseEnter(host);
    fireEvent.mouseLeave(host);
    expect(document.body.querySelector(".tt-bubble")).not.toBeNull();

    // Pointer re-enter + blur must NOT close it while still hovered
    fireEvent.mouseEnter(host);
    fireEvent.blur(btn);
    expect(document.body.querySelector(".tt-bubble")).not.toBeNull();

    // Leaving after blur closes it
    fireEvent.mouseLeave(host);
    expect(document.body.querySelector(".tt-bubble")).toBeNull();
  });

  it("resets open state if disabled flips true while hovered", () => {
    const { container, rerender } = render(
      <Tooltip label="$WORD Nerd" side="top">
        <span>Badge</span>
      </Tooltip>,
    );
    const host = container.querySelector(".tt-host") as HTMLElement;
    fireEvent.mouseEnter(host);
    expect(document.body.querySelector(".tt-bubble")).not.toBeNull();

    rerender(
      <Tooltip label="$WORD Nerd" side="top" disabled>
        <span>Badge</span>
      </Tooltip>,
    );
    expect(document.body.querySelector(".tt-bubble")).toBeNull();

    rerender(
      <Tooltip label="$WORD Nerd" side="top" disabled={false}>
        <span>Badge</span>
      </Tooltip>,
    );
    expect(document.body.querySelector(".tt-bubble")).toBeNull();
  });

  it("flips top ↔ bottom and clamps horizontally inside the viewport", () => {
    const viewport = { width: 390, height: 800 };
    const tip = { width: 160, height: 32 };

    // Near top edge of viewport: side="top" flips to "bottom"
    const nearTop = computeTooltipCoords(
      { left: 100, right: 124, top: 12, bottom: 36, width: 24, height: 24 },
      tip,
      viewport,
      "top",
      "center",
    );
    expect(nearTop.side).toBe("bottom");
    expect(nearTop.top).toBe(44);

    // Near bottom edge of viewport: side="bottom" flips to "top"
    const nearBottom = computeTooltipCoords(
      { left: 100, right: 124, top: 760, bottom: 784, width: 24, height: 24 },
      tip,
      viewport,
      "bottom",
      "center",
    );
    expect(nearBottom.side).toBe("top");
    expect(nearBottom.top).toBe(720);

    // Near right edge of viewport: clamps left to viewport.width - tip.width - 8
    const nearRight = computeTooltipCoords(
      { left: 360, right: 384, top: 200, bottom: 224, width: 24, height: 24 },
      tip,
      viewport,
      "top",
      "center",
    );
    expect(nearRight.left).toBe(390 - 160 - 8);

    // Near left edge of viewport: clamps left to 8
    const nearLeft = computeTooltipCoords(
      { left: 4, right: 24, top: 200, bottom: 224, width: 20, height: 24 },
      tip,
      viewport,
      "top",
      "center",
    );
    expect(nearLeft.left).toBe(8);
  });
});
