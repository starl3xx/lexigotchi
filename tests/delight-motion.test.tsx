// @vitest-environment jsdom
/**
 * Guardrails for the Tabletop Delight & Motion System (decisions.md #98).
 *
 * Keeps all eight tactile primitives intact across future edits and redesigns:
 *   #1 Traveling spring nav highlights (mobile BottomNav + desktop SideRail)
 *   #2 Rolling odometer digits (TweenNumber)
 *   #3 Morphing copy-to-check (CopyMorphIcon / CopyLink / WordScreen)
 *   #4 Swipe-down-to-dismiss mobile sheets (Sheet grab handle + drag physics)
 *   #5 Stacked index-card toasts with fan-out & swipe-to-dismiss (Toaster)
 *   #6 Tactile hold-to-confirm (HoldButton + WordSheet Dissolve)
 *   #7 Instant tabletop tooltips (Tooltip) + desktop ⌘K Quick Jump (QuickJump)
 *   #8 Gentle screen settle (.view-in) + fanned 3-card collectible deck (FannedDeck)
 * Plus `prefers-reduced-motion: reduce` coverage for every new animation/transition.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, afterEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CopyMorphIcon } from "@/components/game/CopyMorph";
import { Copy } from "@/components/game/ui/icons";
import { HoldButton } from "@/components/game/controls";
import { Sheet, TweenNumber } from "@/components/game/primitives";
import { Tooltip } from "@/components/game/Tooltip";
import { QuickJump } from "@/components/game/QuickJump";
import { GameProvider, useGame } from "@/components/game/state";
import { FannedDeck } from "@/components/landing/FannedDeck";

// The Letterpress reads its status through wagmi; Quick Jump only needs the badge, so a closed press.
vi.mock("@/components/game/useLetterpress", async (orig) => {
  const real = await orig<typeof import("@/components/game/useLetterpress")>();
  return { ...real, useLetterpressStatus: () => ({ status: null, deployed: false, loading: false, error: false, refetch: async () => undefined }) };
});

// The words the game offers (GET /api/dictionary/words, decisions.md #111): every word, here.
vi.mock("@/components/game/useSets", async (orig) => {
  const real = await orig<typeof import("@/components/game/useSets")>();
  const { WORDS } = await import("@/lib/dictionary");
  const offered = new Set(WORDS);
  return { ...real, useSets: () => ({ ...real.useSets(), offeredWords: WORDS, offered }) };
});


const ROOT = resolve(__dirname, "..");
const read = (f: string) => readFileSync(resolve(ROOT, f), "utf8");
const CSS = read("src/app/globals.css");

window.matchMedia = ((q: string) => ({
  matches: false,
  media: q,
  addEventListener() {},
  removeEventListener() {},
})) as unknown as typeof window.matchMedia;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Tabletop Delight & Motion System (decisions.md #98)", () => {
  it("#1 traveling nav pills exist for both mobile BottomNav and desktop SideRail", () => {
    const app = read("src/components/game/GameApp.tsx");
    expect(app).toContain("nav-dock-thumb");
    expect(app).toContain("rail-thumb");
    expect(app).toContain('data-rail-active={inScrollList && active ? "true" : undefined}');
    expect(CSS).toContain(".nav-dock-thumb");
    expect(CSS).toContain(".rail-thumb");
  });

  it("#2 TweenNumber renders clean text at rest and rolls only changed digits on update", () => {
    vi.useFakeTimers();
    const fmt = (n: number) => `${n.toLocaleString("en-US")}`;
    const { container, rerender } = render(<TweenNumber value={1200} format={fmt} />);
    expect(container.textContent).toBe("1,200");
    // Pure text at rest — no odometer slot spans until a change occurs.
    expect(container.querySelectorAll(".odo-slot").length).toBe(0);

    // Increase: only the changed digits roll upward.
    rerender(<TweenNumber value={1250} format={fmt} />);
    expect(container.textContent).toBe("1,250");
    expect(container.querySelectorAll(".odo-in-up").length).toBe(1);

    // After settle window, returns to pure text at rest.
    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(container.querySelectorAll(".odo-slot").length).toBe(0);

    // Decrease: changed digits roll downward.
    rerender(<TweenNumber value={1240} format={fmt} />);
    expect(container.querySelectorAll(".odo-in-down").length).toBe(1);
  });

  it("#3 CopyMorphIcon toggles data-copied and powers CopyLink and WordScreen", () => {
    const { container, rerender } = render(<CopyMorphIcon copied={false} Icon={Copy} />);
    expect(container.querySelector(".copy-morph-ic")?.getAttribute("data-copied")).toBe("false");
    rerender(<CopyMorphIcon copied={true} Icon={Copy} />);
    expect(container.querySelector(".copy-morph-ic")?.getAttribute("data-copied")).toBe("true");
    expect(read("src/components/game/CopyLink.tsx")).toContain("CopyMorphIcon");
    expect(read("src/components/game/screens/WordScreen.tsx")).toContain("CopyMorphIcon");
  });

  it("#4 Sheet renders the mobile swipe-down grab bar and spring panel class", () => {
    const { container } = render(
      <Sheet open={true} onClose={() => {}} title="Test Sheet">
        <p>Body</p>
      </Sheet>,
    );
    expect(container.querySelector(".sheet-grab-bar")).toBeTruthy();
    expect(container.querySelector(".sheet-panel-spring")).toBeTruthy();
  });

  it("#5 Toaster uses stacked index-card layout with fast exit override", () => {
    const prims = read("src/components/game/primitives.tsx");
    expect(prims).toContain("toast-stack");
    expect(CSS).toContain(".toast-stack .toast");
    expect(CSS).toContain('.toast-stack .toast[data-toast="exit"]');
  });

  it("#6 HoldButton confirms after holdMs, ignores late trailing click, and supports accessible 2-tap confirm", () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    render(
      <HoldButton holdMs={800} onConfirm={onConfirm}>
        Hold to dissolve
      </HoldButton>,
    );
    const btn = screen.getByRole("button", { name: "Hold to dissolve" });

    // Early release cancels hold without firing.
    fireEvent.pointerDown(btn, { button: 0, pointerType: "mouse" });
    expect(btn.getAttribute("data-holding")).toBe("true");
    act(() => {
      vi.advanceTimersByTime(400);
    });
    fireEvent.pointerUp(btn);
    expect(onConfirm).not.toHaveBeenCalled();

    // Full hold fires once; releasing >400ms later with trailing click must NOT re-arm or fire again.
    fireEvent.pointerDown(btn, { button: 0, pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    fireEvent.pointerUp(btn);
    fireEvent.click(btn);
    expect(btn.getAttribute("data-armed")).toBe("false");
    expect(onConfirm).toHaveBeenCalledTimes(1);

    // Assistive tech / quick click uses 2-step arm -> confirm.
    fireEvent.click(btn);
    expect(btn.getAttribute("data-armed")).toBe("true");
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(btn);
    expect(onConfirm).toHaveBeenCalledTimes(2);
    expect(btn.getAttribute("data-armed")).toBe("false");

    // Held key repeat cannot arm+confirm in one gesture.
    const ev = new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true });
    btn.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);

    // Wired into WordSheet Dissolve.
    expect(read("src/components/game/sheets/WordSheet.tsx")).toContain("HoldButton");
  });

  it("#7a Tooltip renders decorative cel bubble without duplicate accessible text", () => {
    const { container } = render(
      <Tooltip label="Lights off" side="top">
        <button type="button" aria-label="Turn lights off">
          Lamp
        </button>
      </Tooltip>,
    );
    // since #696 the bubble opens on fine hover or keyboard focus, in the top layer (tooltip-clipping.test.tsx)
    expect(document.body.querySelector(".tt-bubble")).toBeNull();
    const btn = container.querySelector("button") as HTMLButtonElement;
    vi.spyOn(btn, "matches").mockImplementation((sel) => sel === ":focus-visible");
    fireEvent.focus(btn);
    const bubble = document.body.querySelector(".tt-bubble");
    expect(bubble?.getAttribute("aria-hidden")).toBe("true");
    expect(bubble?.textContent).toBe("Lights off");
  });

  it("#7b QuickJump filters rooms, actions, and 5-letter dictionary words with keyboard selection", () => {
    let latestView = "";
    let latestSheetKind = "";
    let latestSheetWord = "";

    function Probe() {
      const { state } = useGame();
      latestView = state.view;
      latestSheetKind = state.sheet?.kind ?? "";
      latestSheetWord = state.sheet && "word" in state.sheet && typeof state.sheet.word === "string" ? state.sheet.word : "";
      return null;
    }

    const onClose = vi.fn();
    render(
      <GameProvider>
        <Probe />
        <QuickJump open={true} onClose={onClose} />
      </GameProvider>,
    );

    const input = screen.getByRole("searchbox", { name: /Jump to a room/ });

    // Filter to a room and press Enter.
    fireEvent.change(input, { target: { value: "jackpot" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(latestView).toBe("jackpot");

    // Search a 5-letter dictionary word and open its lookup or word sheet.
    fireEvent.change(input, { target: { value: "CRANE" } });
    const craneOption = screen.getByRole("option", { name: /CRANE/ });
    fireEvent.click(craneOption);
    expect(["word", "lookup"]).toContain(latestSheetKind);
    expect(latestSheetWord).toBe("CRANE");
  });

  it("#8 FannedDeck renders 3 one-of-one cards with authentic card-corner clipping and brings a clicked side card to the front", () => {
    render(<FannedDeck words={["QUILL", "CRANE", "JAZZY"]} />);
    const quill = screen.getByRole("button", { name: /QUILL/ });
    const crane = screen.getByRole("button", { name: /CRANE/ });
    expect(crane.className).toContain("card-corner");
    expect(crane.className).toContain("overflow-hidden");
    expect(crane.getAttribute("aria-pressed")).toBe("true");
    expect(quill.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(quill);
    expect(quill.getAttribute("aria-pressed")).toBe("true");
    expect(quill.getAttribute("data-slot")).toBe("center");
    expect(crane.getAttribute("aria-pressed")).toBe("false");
  });

  it("gates all Delight & Motion System animations under prefers-reduced-motion: reduce", () => {
    const reducedBlock = CSS.slice(CSS.indexOf("@media (prefers-reduced-motion: reduce)"));
    for (const cls of [
      ".nav-dock-thumb",
      ".rail-thumb",
      ".copy-morph-idle",
      ".sheet-panel-spring",
      ".tt-bubble",
      ".odo-in-up",
      ".toast-stack .toast",
      ".hold-fill-overlay",
      ".qj-dialog",
      ".fan-card",
    ]) {
      expect(reducedBlock, `missing ${cls} in reduced-motion block`).toContain(cls);
    }
  });
});
