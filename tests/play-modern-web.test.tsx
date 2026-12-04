// @vitest-environment jsdom
/**
 * Modern-web semantics & top-layer upgrades for /play:
 * - Sheet & Onboarding use native modal <dialog> with aria-labelledby -> <h1> and no redundant role/aria-modal.
 * - Toaster uses popover="manual" with role="region" + focus-pause on ToastItem.
 * - PityMeter & Bar expose native meter / progressbar ARIA attributes.
 * - DictionaryScreen uses type="search" (role="searchbox"), aria-pressed filter groups, and defers
 *   content-visibility: auto strictly to below-the-fold entries (index >= 12).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { Bar, PityMeter, Sheet, Toaster } from "@/components/game/primitives";
import { Onboarding } from "@/components/game/Onboarding";
import { GameProvider, useGame } from "@/components/game/state";

window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("native modal <dialog> semantics", () => {
  it("Sheet renders a native <dialog> named by its <h1>, with closedby=any and no redundant ARIA", () => {
    const onClose = vi.fn();
    const { container } = render(
      <Sheet open onClose={onClose} title="Cheat sheet">
        <p>Body</p>
      </Sheet>,
    );
    const dialog = container.querySelector("dialog")!;
    expect(dialog).toBeTruthy();
    expect(dialog.getAttribute("role")).toBeNull();
    expect(dialog.getAttribute("aria-modal")).toBeNull();
    expect(dialog.getAttribute("closedby")).toBe("any");
    const h1 = dialog.querySelector("h1")!;
    expect(h1.textContent).toBe("Cheat sheet");
    expect(dialog.getAttribute("aria-labelledby")).toBe(h1.id);

    // Native cancel event (Esc / closedby light-dismiss) delegates to onClose
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Sheet falls back to aria-label when no title is provided", () => {
    const { container } = render(
      <Sheet open onClose={() => {}}>
        <p>Untitled</p>
      </Sheet>,
    );
    const dialog = container.querySelector("dialog")!;
    expect(dialog.getAttribute("aria-labelledby")).toBeNull();
    expect(dialog.getAttribute("aria-label")).toBe("Dialog");
  });

  it("Onboarding renders a native <dialog> named by its step <h1> and dismisses on cancel", () => {
    const onDone = vi.fn();
    const { container } = render(<Onboarding onDone={onDone} />);
    const dialog = container.querySelector("dialog")!;
    expect(dialog).toBeTruthy();
    expect(dialog.getAttribute("role")).toBeNull();
    expect(dialog.getAttribute("aria-modal")).toBeNull();
    const h1 = dialog.querySelector("h1")!;
    expect(h1.textContent).toBeTruthy();
    expect(dialog.getAttribute("aria-labelledby")).toBe(h1.id);

    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("Sheet ignores stale close events while the dialog is still open, and closes when open is false", () => {
    const onClose = vi.fn();
    const { container } = render(
      <Sheet open onClose={onClose} title="Your earnings">
        <p>Body</p>
      </Sheet>,
    );
    const dialog = container.querySelector("dialog") as HTMLDialogElement;
    // Simulate a queued close event arriving after a synchronous showModal() (e.g. Strict Mode remount).
    dialog.setAttribute("open", "");
    fireEvent(dialog, new Event("close"));
    expect(onClose).not.toHaveBeenCalled();

    // When the browser actually closes the dialog, `dialog.open` is false and onClose fires.
    dialog.removeAttribute("open");
    fireEvent(dialog, new Event("close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

/**
 * The first focus lands on the dialog, never on its first button (primitives, showModalDialog). On
 * an iPhone a tap focuses nothing, so a button focused by `showModal()` wore the red keyboard ring:
 * every sheet opened with its X ringed, and the intro with Skip (starl3xx, 2026-11-30). jsdom has
 * no `showModal`, so each case stubs it as one kind of engine does it.
 */
describe("the first focus in a modal dialog", () => {
  const proto = HTMLDialogElement.prototype as Partial<Pick<HTMLDialogElement, "showModal" | "close">>;
  afterEach(() => {
    delete proto.showModal;
    delete proto.close;
  });
  /** `honoursAutofocus`: today's rule (autofocus on the dialog focuses the dialog). Without it,
      the older one: the first button inside, whatever the dialog says. */
  const engine = (honoursAutofocus: boolean) => {
    proto.showModal = function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
      const target = honoursAutofocus && this.hasAttribute("autofocus") ? this : this.querySelector("button");
      (target as HTMLElement | null)?.focus();
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    };
  };

  for (const honoursAutofocus of [true, false]) {
    const kind = honoursAutofocus ? "an engine that honours autofocus" : "an older engine";
    it(`a sheet opens with the dialog focused, not its X (${kind})`, () => {
      engine(honoursAutofocus);
      const { container } = render(
        <Sheet open onClose={() => {}} title="Cheat sheet">
          <button type="button">Inside</button>
        </Sheet>,
      );
      const dialog = container.querySelector("dialog")!;
      expect(dialog.hasAttribute("open")).toBe(true);
      expect(dialog.getAttribute("tabindex")).toBe("-1");
      expect(document.activeElement).toBe(dialog);
      expect(document.activeElement).not.toBe(screen.getAllByRole("button", { name: "Close" }).pop());
    });

    it(`the intro opens with the dialog focused, not Skip (${kind})`, () => {
      engine(honoursAutofocus);
      const { container } = render(<Onboarding onDone={() => {}} />);
      const dialog = container.querySelector("dialog")!;
      expect(dialog.getAttribute("tabindex")).toBe("-1");
      expect(document.activeElement).toBe(dialog);
    });
  }

  it("the dialog itself draws no ring, and the buttons keep theirs", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toMatch(/dialog\.sheet-dialog:focus-visible,\s*dialog\.onboarding-dialog:focus-visible\s*\{\s*outline: none;/);
    // The game's one keyboard ring is still there for every control.
    expect(css).toMatch(/:where\(button, a, input, select, textarea, \[role="button"\], \[tabindex\]\):focus-visible \{\s*outline: 3px solid/);
  });
});

describe("meter, progressbar, and top-layer Toaster", () => {
  it("PityMeter exposes role=meter and Bar exposes role=progressbar with value attributes", () => {
    render(
      <GameProvider>
        <PityMeter pity={2} />
        <Bar value={3} max={5} label="Letters collected" />
      </GameProvider>,
    );
    const meter = screen.getByRole("meter", { name: "Roll odds" });
    expect(meter.getAttribute("aria-valuemin")).toBe("0");
    expect(meter.getAttribute("aria-valuemax")).toBe("100");
    expect(Number(meter.getAttribute("aria-valuenow"))).toBeGreaterThan(40);

    const bar = screen.getByRole("progressbar", { name: "Letters collected" });
    expect(bar.getAttribute("aria-valuenow")).toBe("3");
    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("5");
  });

  it("Toaster uses popover=manual with region landmark and pauses auto-dismiss while focused", () => {
    vi.useFakeTimers();
    let pushToast!: (msg: string) => void;
    function Trigger() {
      const { toast } = useGame();
      pushToast = (msg) => toast(msg, "good");
      return null;
    }
    const { container } = render(
      <GameProvider>
        <Trigger />
        <Toaster />
      </GameProvider>,
    );
    const region = container.querySelector('[role="region"][aria-label="Notifications"]')!;
    expect(region).toBeTruthy();
    expect(region.getAttribute("popover")).toBe("manual");
    expect(region.getAttribute("aria-live")).toBe("polite");

    act(() => pushToast("Saved!"));
    const toastBtn = container.querySelector("button[data-toast]")!;
    expect(toastBtn.textContent).toContain("Saved!");
    fireEvent.focus(toastBtn);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    // Still present while focused
    expect(container.querySelector("button[data-toast]")?.textContent).toContain("Saved!");

    fireEvent.blur(toastBtn);
    act(() => {
      vi.advanceTimersByTime(3200);
    });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(container.querySelector("button[data-toast]")).toBeNull();
  });

  it("Toaster reparents into an open modal Sheet <dialog> so toasts stay non-inert and clickable without closing the sheet", () => {
    const onClose = vi.fn();
    let pushToast!: (msg: string) => void;
    function Harness({ sheetOpen }: { sheetOpen: boolean }) {
      const { toast } = useGame();
      pushToast = (msg) => toast(msg, "good");
      return (
        <>
          <Sheet open={sheetOpen} onClose={onClose} title="Open sheet">
            <p>Inside sheet</p>
          </Sheet>
          <Toaster />
        </>
      );
    }
    const { container, rerender } = render(
      <GameProvider>
        <Harness sheetOpen />
      </GameProvider>,
    );
    const dialog = container.querySelector("dialog")!;
    const region = container.querySelector('[role="region"][aria-label="Notifications"]')!;
    expect(dialog.contains(region)).toBe(true);

    act(() => pushToast("Copied!"));
    const toastBtn = dialog.querySelector("button[data-toast]")!;
    expect(toastBtn.textContent).toContain("Copied!");
    // Clicking the toast dismisses the toast, never the open sheet
    fireEvent.click(toastBtn);
    expect(onClose).not.toHaveBeenCalled();

    // Closing the sheet moves the toast host cleanly back out before the dialog unmounts
    rerender(
      <GameProvider>
        <Harness sheetOpen={false} />
      </GameProvider>,
    );
    expect(container.querySelector("dialog")).toBeNull();
    expect(container.querySelector('[role="region"][aria-label="Notifications"]')).toBe(region);
    expect(region.isConnected).toBe(true);
  });

  it("Toaster stays connected under spec-strict moveBefore() after a modal sheet closes", () => {
    const proto = Element.prototype as Element & { moveBefore?: (node: Node, child: Node | null) => void };
    const orig = proto.moveBefore;
    let moves = 0;
    proto.moveBefore = function (this: Element, node: Node, child: Node | null) {
      if (!this.isConnected || !node.isConnected) {
        throw new DOMException("Node must share a connected root", "HierarchyRequestError");
      }
      moves++;
      this.insertBefore(node, child);
    };
    try {
      let pushToast!: (msg: string) => void;
      function Harness({ sheetOpen }: { sheetOpen: boolean }) {
        const { toast } = useGame();
        pushToast = (msg) => toast(msg, "good");
        return (
          <>
            <Sheet open={sheetOpen} onClose={() => {}} title="Sheet">
              <p>Body</p>
            </Sheet>
            <Toaster />
          </>
        );
      }
      const { container, rerender } = render(
        <GameProvider>
          <Harness sheetOpen={false} />
        </GameProvider>,
      );
      // Open sheet: connected toast host atomically moves inside <dialog> via moveBefore()
      rerender(
        <GameProvider>
          <Harness sheetOpen />
        </GameProvider>,
      );
      expect(moves).toBe(1);

      // Close sheet: even if React removes <dialog> before cleanup runs, Toaster avoids
      // moveBefore() HierarchyRequestError, falls back to insertBefore(), and re-opens the popover.
      const region = container.querySelector('[role="region"][aria-label="Notifications"]') as HTMLElement;
      let reopens = 0;
      region.showPopover = () => {
        reopens++;
      };
      rerender(
        <GameProvider>
          <Harness sheetOpen={false} />
        </GameProvider>,
      );
      expect(container.querySelector('[role="region"][aria-label="Notifications"]')).toBe(region);
      expect(region.isConnected).toBe(true);
      expect(reopens).toBe(1);

      act(() => pushToast("After close"));
      expect(region.querySelector("button[data-toast]")?.textContent).toContain("After close");
    } finally {
      if (orig === undefined) delete proto.moveBefore;
      else proto.moveBefore = orig;
    }
  });
});
