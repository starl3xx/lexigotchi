// @vitest-environment jsdom
/**
 * Consistent loading feedback for Save image (`useSaveImage`, `WordSheetCard`, `EarningsSheet`)
 * and Make a video (`ShareVideo`): while a 1080p image or video is rendering, the button dims,
 * disables, spins a CircleNotch icon, sets aria-busy, and ignores duplicate taps.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { readFileSync } from "node:fs";

window.matchMedia = ((q: string) => ({
  matches: false,
  media: q,
  addEventListener() {},
  removeEventListener() {},
})) as unknown as typeof window.matchMedia;

const toasts: [string, string][] = [];
vi.mock("@/components/game/useViewer", () => ({
  useViewer: () => ({ environment: "web" }),
}));
vi.mock("@/components/game/state", () => ({
  useGame: () => ({ toast: (msg: string, tone: string) => toasts.push([msg, tone]) }),
}));
vi.mock("@farcaster/miniapp-sdk", () => ({
  default: { isInMiniApp: async () => false, actions: { openUrl: async () => {} } },
}));

const { useSaveImage } = await import("@/components/game/useShare");

beforeEach(() => {
  toasts.length = 0;
  URL.createObjectURL = vi.fn(() => "blob:test-image");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Save image and Make video loading feedback", () => {
  it("sets saving=true while fetching, ignores double-taps, and resets once the download triggers", async () => {
    let resolveFetch!: (res: Response) => void;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const { result } = renderHook(() => useSaveImage("/s/THUMP/card?saved=1", "lexigotchi-thump.png"));
    expect(result.current.saving).toBe(false);

    let firstPromise!: Promise<void>;
    act(() => {
      firstPromise = result.current.save();
    });
    expect(result.current.saving).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Duplicate tap while in flight is ignored
    act(() => {
      void result.current.save();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFetch(new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), { status: 200, headers: { "content-type": "image/png" } }));
      await firstPromise;
    });

    expect(result.current.saving).toBe(false);
    expect(toasts).toEqual([["Saving the picture to your downloads", "good"]]);
  });

  it("aborts an in-flight save cleanly when the source URL changes", async () => {
    let signalAborted = false;
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            signalAborted = true;
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );

    const { result, rerender } = renderHook(
      ({ src }: { src: string }) => useSaveImage(src, "lexigotchi-thump.png"),
      { initialProps: { src: "/s/THUMP/card?saved=1&ground=light" } },
    );

    act(() => {
      void result.current.save();
    });
    expect(result.current.saving).toBe(true);

    rerender({ src: "/s/THUMP/card?saved=1&ground=dark" });
    expect(signalAborted).toBe(true);
    expect(result.current.saving).toBe(false);
    // Aborted save should never emit a spurious error toast
    expect(toasts).toEqual([]);
  });

  it("uses consistent CircleNotch spinner, disabled state, and aria-busy across Save image and ShareVideo", () => {
    const wordSheet = readFileSync("src/components/cards/WordSheetCard.tsx", "utf8");
    const earningsSheet = readFileSync("src/components/game/sheets/EarningsSheet.tsx", "utf8");
    const shareVideo = readFileSync("src/components/cards/ShareVideo.tsx", "utf8");

    for (const [name, src] of [
      ["WordSheetCard", wordSheet],
      ["EarningsSheet", earningsSheet],
    ] as const) {
      expect(src, name).toContain("savingImage ? <CircleNotch");
      expect(src, name).toContain('savingImage ? "Saving image…" : "Save image"');
      expect(src, name).toContain("disabled={savingImage}");
      expect(src, name).toContain("aria-busy={savingImage || undefined}");
    }
    expect(wordSheet).toContain("disabled={making || savingImage}");

    expect(shareVideo).toContain("busy ? <CircleNotch");
    expect(shareVideo).toContain("aria-busy={busy || undefined}");
    expect(shareVideo).toContain("Preparing video…");
    expect(shareVideo).toContain("Making the video…");
  });
});
