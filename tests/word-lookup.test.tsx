/**
 * @vitest-environment jsdom
 *
 * components/game/useWordLookup: the browser's one-word question to the server (decisions.md #111).
 * Unknown is not "no": null until the answer comes, and after a failed read. "held" is never kept
 * (a release changes it); "offered" and "none" are.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor, cleanup } from "@testing-library/react";

const answers: Record<string, unknown> = {
  CRANE: { ok: true, word: "CRANE", status: "offered", rank: 4000 },
  QQQQQ: { ok: true, word: "QQQQQ", status: "none" },
  ABCDE: { ok: true, word: "ABCDE", status: "held" },
};
const calls: string[] = [];
vi.stubGlobal("fetch", async (url: string) => {
  const w = new URL(url, "http://x").searchParams.get("w")!;
  calls.push(w);
  if (w === "FAILS") return new Response("{}", { status: 503 });
  return new Response(JSON.stringify(answers[w]), { status: 200 });
});

const { useWordLookup, isWordBy, rankBy } = await import("@/components/game/useWordLookup");

afterEach(cleanup);

describe("useWordLookup", () => {
  it("asks nothing of no word or of anything but five letters", () => {
    expect(renderHook(() => useWordLookup(null)).result.current).toBeNull();
    expect(renderHook(() => useWordLookup("abc")).result.current).toBeNull();
    expect(calls).toEqual([]);
  });

  it("is null until the answer comes, then the answer; kept for the next view", async () => {
    const { result } = renderHook(() => useWordLookup("crane"));
    expect(result.current).toBeNull();
    await waitFor(() => expect(result.current).toEqual({ status: "offered", rank: 4000 }));
    expect(rankBy(result.current)).toBe(4000);
    expect(isWordBy(result.current)).toBe(true);
    const again = renderHook(() => useWordLookup("CRANE"));
    expect(again.result.current).toEqual({ status: "offered", rank: 4000 }); // at once, from what was kept
    expect(calls.filter((w) => w === "CRANE")).toHaveLength(1);
  });

  it("no word: false", async () => {
    const { result } = renderHook(() => useWordLookup("QQQQQ"));
    await waitFor(() => expect(isWordBy(result.current)).toBe(false));
  });

  it("a held word is a word with no rank, and is asked again by the next view", async () => {
    const first = renderHook(() => useWordLookup("ABCDE"));
    await waitFor(() => expect(first.result.current).toEqual({ status: "held" }));
    expect(rankBy(first.result.current)).toBeNull();
    const next = renderHook(() => useWordLookup("ABCDE"));
    expect(next.result.current).toBeNull();
    await waitFor(() => expect(next.result.current).toEqual({ status: "held" }));
    expect(calls.filter((w) => w === "ABCDE")).toHaveLength(2);
  });

  it("a failed read is unknown, never 'no word'", async () => {
    const { result } = renderHook(() => useWordLookup("FAILS"));
    await waitFor(() => expect(calls).toContain("FAILS"));
    expect(result.current).toBeNull();
    expect(isWordBy(result.current)).toBeNull();
  });
});
