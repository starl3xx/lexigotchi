// @vitest-environment jsdom
/**
 * Guardrails for the calm Parlor Lamp GPU dimmer View Transition (lib/theme.ts + globals.css):
 * - Marks `data-theme-transition="dim"` during the transition (pausing DOM CSS transitions so
 *   buttons never stutter) and cleans it up once `finished` settles.
 * - Respects `prefers-reduced-motion: reduce` and browsers without `startViewTransition`.
 * - Rapid double-clicks invert cleanly and an aborted transition never clears the newer one's state.
 * - Cross-tab `storage` updates cancel any stale pending transition callback.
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
let startViewTransitionMock: ReturnType<typeof vi.fn> | undefined;

beforeEach(() => {
  reducedMotion = false;
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.themeTransition;
  localStorage.clear();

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

describe("Parlor Lamp calm dimmer View Transition", () => {
  it("sets data-theme-transition='dim' during the transition and cleans it up on finish", async () => {
    const f1 = deferred();
    startViewTransitionMock!.mockImplementationOnce((cb: () => void) => {
      cb();
      return { ready: Promise.resolve(), finished: f1.promise };
    });

    expect(toggleAppTheme()).toBe("night");
    expect(readAppTheme()).toBe("night");
    expect(document.documentElement.dataset.themeTransition).toBe("dim");

    f1.resolve();
    await f1.promise;
    await Promise.resolve();
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
  });

  it("bypasses startViewTransition when prefers-reduced-motion is enabled or unsupported", () => {
    reducedMotion = true;
    expect(toggleAppTheme()).toBe("night");
    expect(startViewTransitionMock).not.toHaveBeenCalled();
    expect(readAppTheme()).toBe("night");
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();

    reducedMotion = false;
    Object.defineProperty(document, "startViewTransition", { writable: true, configurable: true, value: undefined });
    expect(toggleAppTheme()).toBe("light");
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

    expect(toggleAppTheme()).toBe("night");
    expect(toggleAppTheme()).toBe("light");
    expect(document.documentElement.dataset.themeTransition).toBe("dim");

    // Aborted first transition finishes early — must NOT clear the active `dim` attribute
    f1.reject(new Error("aborted"));
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.dataset.themeTransition).toBe("dim");

    cbs[1]();
    expect(readAppTheme()).toBe("light");
    f2.resolve();
    await f2.promise;
    await Promise.resolve();
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
  });

  it("does not overwrite a cross-tab storage change with a stale pending transition callback", () => {
    setAppTheme("light");
    render(<ParlorLampButton />);

    const cbs: Array<() => void> = [];
    startViewTransitionMock!.mockImplementationOnce((cb: () => void) => {
      cbs.push(cb);
      return { ready: new Promise(() => {}), finished: new Promise(() => {}) };
    });

    expect(toggleAppTheme()).toBe("night");
    window.dispatchEvent(new StorageEvent("storage", { key: "lexigotchi:theme", newValue: "light" }));
    expect(readAppTheme()).toBe("light");
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();

    cbs[0]?.();
    expect(readAppTheme()).toBe("light");
  });

  it("ParlorLampButton toggles smoothly through startViewTransition", () => {
    setAppTheme("light");
    render(<ParlorLampButton />);
    fireEvent.click(screen.getByRole("button", { name: "Lights off" }));
    expect(startViewTransitionMock).toHaveBeenCalledTimes(1);
    expect(readAppTheme()).toBe("night");
  });
});
