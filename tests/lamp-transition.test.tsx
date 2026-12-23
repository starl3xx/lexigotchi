// @vitest-environment jsdom
/**
 * Guardrails for the Parlor Lamp GPU View Transition (lib/theme.ts + ParlorLampButton.tsx):
 * - Daylight -> Night draws Daylight back into the lamp (`to-night`, animating `::view-transition-old(root)`).
 * - Night -> Daylight expands Daylight outward from the lamp (`to-light`, animating `::view-transition-new(root)`).
 * - Respects `prefers-reduced-motion: reduce` and browsers without `startViewTransition`.
 * - Rapid double-clicks invert cleanly and an aborted transition never clears the newer one's state.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readAppTheme, setAppTheme, toggleAppTheme } from "@/lib/theme";
import { ParlorLampButton } from "@/components/game/ParlorLampButton";

type Deferred = { promise: Promise<void>; resolve: () => void; reject: (err?: unknown) => void };
function deferred(): Deferred {
  let resolve!: () => void;
  let reject!: (err?: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let reducedMotion = false;
const animateMock = vi.fn();
let startViewTransitionMock: ReturnType<typeof vi.fn> | undefined;

beforeEach(() => {
  reducedMotion = false;
  animateMock.mockReset();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.themeTransition;
  localStorage.clear();

  Object.defineProperty(window, "innerWidth", { writable: true, value: 1000 });
  Object.defineProperty(window, "innerHeight", { writable: true, value: 800 });
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: query.includes("prefers-reduced-motion") ? reducedMotion : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }),
  });
  Object.defineProperty(document.documentElement, "animate", {
    writable: true,
    configurable: true,
    value: animateMock,
  });
  startViewTransitionMock = vi.fn((cb: () => void) => {
    cb();
    return { ready: Promise.resolve(), finished: Promise.resolve() };
  });
  Object.defineProperty(document, "startViewTransition", {
    writable: true,
    configurable: true,
    value: startViewTransitionMock,
  });
});

afterEach(() => {
  cleanup();
});

describe("Parlor Lamp View Transition", () => {
  it("draws Daylight back into the lamp on Daylight -> Night, and expands Daylight outward on Night -> Daylight", async () => {
    const r1 = deferred();
    const f1 = deferred();
    startViewTransitionMock!.mockImplementationOnce((cb: () => void) => {
      cb();
      return { ready: r1.promise, finished: f1.promise };
    });

    // Daylight -> Night at (900, 40)
    expect(toggleAppTheme({ x: 900, y: 40 })).toBe("night");
    expect(readAppTheme()).toBe("night");
    expect(document.documentElement.dataset.themeTransition).toBe("to-night");

    r1.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(animateMock).toHaveBeenCalledTimes(1);
    const [kf1, opt1] = animateMock.mock.calls[0];
    expect(opt1.pseudoElement).toBe("::view-transition-old(root)");
    expect(opt1.fill).toBe("forwards");
    expect(kf1.clipPath[0]).toMatch(/^circle\(\d+px at 900px 40px\)$/);
    expect(kf1.clipPath[1]).toBe("circle(0px at 900px 40px)");

    f1.resolve();
    await f1.promise;
    await Promise.resolve();
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();

    // Night -> Daylight at (900, 40)
    const r2 = deferred();
    const f2 = deferred();
    startViewTransitionMock!.mockImplementationOnce((cb: () => void) => {
      cb();
      return { ready: r2.promise, finished: f2.promise };
    });

    expect(toggleAppTheme({ x: 900, y: 40 })).toBe("light");
    expect(readAppTheme()).toBe("light");
    expect(document.documentElement.dataset.themeTransition).toBe("to-light");

    r2.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(animateMock).toHaveBeenCalledTimes(2);
    const [kf2, opt2] = animateMock.mock.calls[1];
    expect(opt2.pseudoElement).toBe("::view-transition-new(root)");
    expect(kf2.clipPath[0]).toBe("circle(0px at 900px 40px)");
    expect(kf2.clipPath[1]).toMatch(/^circle\(\d+px at 900px 40px\)$/);

    f2.resolve();
    await f2.promise;
    await Promise.resolve();
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
  });

  it("bypasses startViewTransition when prefers-reduced-motion is enabled or unsupported", () => {
    reducedMotion = true;
    expect(toggleAppTheme({ x: 50, y: 50 })).toBe("night");
    expect(startViewTransitionMock).not.toHaveBeenCalled();
    expect(readAppTheme()).toBe("night");

    reducedMotion = false;
    Object.defineProperty(document, "startViewTransition", { writable: true, configurable: true, value: undefined });
    expect(toggleAppTheme({ x: 50, y: 50 })).toBe("light");
    expect(readAppTheme()).toBe("light");
  });

  it("handles rapid double-clicks cleanly without stale cleanup clearing the newer transition", async () => {
    const f1 = deferred();
    const f2 = deferred();
    const cbs: Array<() => void> = [];
    startViewTransitionMock!
      .mockImplementationOnce((cb: () => void) => {
        cbs.push(cb);
        return { ready: Promise.reject(new Error("aborted")), finished: f1.promise };
      })
      .mockImplementationOnce((cb: () => void) => {
        cbs.push(cb);
        return { ready: Promise.resolve(), finished: f2.promise };
      });

    // Rapid double click before the first callback even runs
    expect(toggleAppTheme({ x: 100, y: 100 })).toBe("night");
    expect(toggleAppTheme({ x: 100, y: 100 })).toBe("light");
    expect(document.documentElement.dataset.themeTransition).toBe("to-light");

    // Aborted first transition finishes early — must NOT clear the active `to-light` attribute
    f1.reject(new Error("aborted"));
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.dataset.themeTransition).toBe("to-light");

    cbs[1]();
    expect(readAppTheme()).toBe("light");
    f2.resolve();
    await f2.promise;
    await Promise.resolve();
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
  });

  it("ParlorLampButton passes its visual center coordinates on click", async () => {
    setAppTheme("light");
    render(<ParlorLampButton />);
    const btn = screen.getByRole("button", { name: "Lights off" });
    btn.getBoundingClientRect = () =>
      ({ left: 880, top: 20, width: 36, height: 36, right: 916, bottom: 56, x: 880, y: 20, toJSON: () => {} }) as DOMRect;

    fireEvent.click(btn);
    await Promise.resolve();
    await Promise.resolve();

    expect(readAppTheme()).toBe("night");
    expect(animateMock).toHaveBeenCalledTimes(1);
    const [kf] = animateMock.mock.calls[0];
    expect(kf.clipPath[1]).toBe("circle(0px at 898px 38px)");
  });

  it("does not overwrite a cross-tab storage change with a stale pending transition callback", () => {
    setAppTheme("light");
    render(<ParlorLampButton />); // attaches the storage listener via useAppTheme

    const cbs: Array<() => void> = [];
    startViewTransitionMock!.mockImplementationOnce((cb: () => void) => {
      cbs.push(cb);
      return { ready: new Promise(() => {}), finished: new Promise(() => {}) };
    });

    // Local click schedules a transition to night
    expect(toggleAppTheme({ x: 100, y: 100 })).toBe("night");

    // Before the view transition callback fires, another tab sets theme to light
    window.dispatchEvent(new StorageEvent("storage", { key: "lexigotchi:theme", newValue: "light" }));
    expect(readAppTheme()).toBe("light");
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();

    // When the stale local callback finally runs, it must not overwrite the cross-tab theme
    cbs[0]?.();
    expect(readAppTheme()).toBe("light");
  });
});
