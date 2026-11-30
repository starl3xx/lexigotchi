// @vitest-environment jsdom
/**
 * The wishlist in the game (components/game/useWishlist; decisions.md #92): kept in the browser
 * first, per wallet, so a heart answers at once and never asks for a signature; the profile's list
 * is the truth once there is a session, with the browser's waiting changes laid over it and sent
 * one word at a time; unknown is not "none"; one wallet's list is never sent under another's
 * session; and a word the player holds comes off.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WISH_LIMIT } from "@/lib/wishlist";
import { WORDS } from "@/lib/dictionary";

const A = "0x00000000000000000000000000000000000000a1";
const B = "0x00000000000000000000000000000000000000b2";
const session = vi.hoisted(() => ({ enabled: true, address: null as string | null, token: null as string | null, forget: vi.fn() }));
vi.mock("@/components/game/useProfile", () => ({ useProfileSession: () => session }));

const { GameCtx, useGame } = await import("@/components/game/state");
const { useWishlist, useWishlistSync } = await import("@/components/game/useWishlist");
type GameApi = ReturnType<typeof useGame>;

type Call = { method: string; body?: { word: string; on: boolean }; token: string | null };
let calls: Call[] = [];
let server: { words: string[]; get: number; put: number } = { words: [], get: 200, put: 200 };

beforeEach(() => {
  localStorage.clear();
  calls = [];
  server = { words: [], get: 200, put: 200 };
  session.address = null;
  session.token = null;
  session.forget.mockReset();
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const token = (init?.headers as Record<string, string> | undefined)?.["x-lexigotchi-session"] ?? null;
    const body = init?.body ? (JSON.parse(String(init.body)) as { word: string; on: boolean }) : undefined;
    calls.push({ method, body, token });
    if (method === "GET") return new Response(JSON.stringify({ ok: server.get === 200, words: server.words }), { status: server.get });
    if (server.put === 200 && body) server.words = body.on ? [body.word, ...server.words.filter((w) => w !== body.word)] : server.words.filter((w) => w !== body.word);
    return new Response(JSON.stringify({ ok: server.put === 200 }), { status: server.put });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

let list!: ReturnType<typeof useWishlist>;
function Probe({ sync }: { sync: boolean }) {
  if (sync) useWishlistSync();
  list = useWishlist();
  return null;
}
const play = (opts: { chain: boolean; words?: string[]; sync?: boolean }) => {
  const api = { state: { chainBacked: opts.chain, words: (opts.words ?? []).map((word) => ({ word })), wordsLoading: false } } as unknown as GameApi;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <GameCtx.Provider value={api}>
        <Probe sync={opts.sync ?? opts.chain} />
      </GameCtx.Provider>
    </QueryClientProvider>,
  );
};
const kept = (who: string) => JSON.parse(localStorage.getItem(`lexigotchi:wishes:v1:${who}`) ?? "null") as { words: string[]; queue: unknown[] } | null;

describe("in the practice game", () => {
  it("a heart answers at once and the list stays in this browser", () => {
    play({ chain: false });
    expect(list.on).toBe(true);
    act(() => void expect(list.toggle("night")).toBe("added"));
    expect(list.has("NIGHT")).toBe(true);
    expect(kept("practice")?.words).toEqual(["NIGHT"]);
    act(() => void expect(list.toggle("NIGHT")).toBe("removed"));
    expect(list.words).toEqual([]);
    expect(calls).toEqual([]); // nothing goes to a server
  });

  it(`holds ${WISH_LIMIT} and no more`, () => {
    play({ chain: false });
    act(() => {
      for (const w of WORDS.slice(0, WISH_LIMIT)) list.toggle(w);
    });
    act(() => void expect(list.toggle("NIGHT")).toBe("full"));
    expect(list.words).toHaveLength(WISH_LIMIT);
    expect(list.has("NIGHT")).toBe(false);
  });
});

describe("in the chain game", () => {
  it("shows no list until a wallet is connected", () => {
    play({ chain: true });
    expect(list.on).toBe(false);
    expect(list.toggle("NIGHT")).toBe("off");
  });

  it("with no session it keeps the heart in this browser, waiting, and asks for nothing", async () => {
    session.address = A;
    play({ chain: true });
    await waitFor(() => expect(list.on).toBe(true));
    act(() => void list.toggle("NIGHT"));
    expect(list.has("NIGHT")).toBe(true);
    expect(list.waiting).toBe(1);
    expect(calls).toEqual([]);
  });

  it("with a session it reads the profile's list, lays the waiting changes over it, and sends them one word at a time", async () => {
    localStorage.setItem(`lexigotchi:wishes:v1:${A}`, JSON.stringify({ words: ["NIGHT"], queue: [{ word: "NIGHT", on: true }] }));
    server.words = ["CRANE"];
    session.address = A;
    session.token = "tA";
    play({ chain: true });
    await waitFor(() => expect(list.waiting).toBe(0));
    expect(calls.filter((c) => c.method === "PUT")).toEqual([{ method: "PUT", body: { word: "NIGHT", on: true }, token: "tA" }]);
    // read first, then sent, then read again
    expect(calls.map((c) => c.method)).toEqual(["GET", "PUT", "GET"]);
    await waitFor(() => expect([...list.words].sort()).toEqual(["CRANE", "NIGHT"]));
    expect(kept(A)?.words.slice().sort()).toEqual(["CRANE", "NIGHT"]);
  });

  it("a read the server can't answer keeps the list and the queue, and sends nothing (unknown is not none)", async () => {
    localStorage.setItem(`lexigotchi:wishes:v1:${A}`, JSON.stringify({ words: ["NIGHT"], queue: [{ word: "NIGHT", on: true }] }));
    server = { words: [], get: 503, put: 200 };
    session.address = A;
    session.token = "tA";
    play({ chain: true });
    await waitFor(() => expect(calls.some((c) => c.method === "GET")).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    expect(list.words).toEqual(["NIGHT"]);
    expect(list.waiting).toBe(1);
  });

  it("a send the server can't answer keeps the change waiting", async () => {
    localStorage.setItem(`lexigotchi:wishes:v1:${A}`, JSON.stringify({ words: ["NIGHT"], queue: [{ word: "NIGHT", on: true }] }));
    server = { words: [], get: 200, put: 503 };
    session.address = A;
    session.token = "tA";
    play({ chain: true });
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
    expect(list.words).toEqual(["NIGHT"]);
    expect(list.waiting).toBe(1);
  });

  it("a refused session is forgotten, and the list stays", async () => {
    localStorage.setItem(`lexigotchi:wishes:v1:${A}`, JSON.stringify({ words: ["NIGHT"], queue: [] }));
    server.get = 401;
    session.address = A;
    session.token = "old";
    play({ chain: true });
    await waitFor(() => expect(session.forget).toHaveBeenCalled());
    expect(list.words).toEqual(["NIGHT"]);
  });

  it("never sends one wallet's list under another wallet's session", async () => {
    localStorage.setItem(`lexigotchi:wishes:v1:${A}`, JSON.stringify({ words: ["NIGHT"], queue: [{ word: "NIGHT", on: true }] }));
    session.address = B;
    session.token = "tB";
    play({ chain: true });
    await waitFor(() => expect(calls.some((c) => c.method === "GET")).toBe(true));
    expect(calls.filter((c) => c.method === "PUT")).toEqual([]);
    expect(list.words).toEqual([]);
    expect(kept(A)?.queue).toHaveLength(1);
  });

  it("a word the player holds comes off the list", async () => {
    localStorage.setItem(`lexigotchi:wishes:v1:${A}`, JSON.stringify({ words: ["NIGHT", "CRANE"], queue: [] }));
    session.address = A;
    play({ chain: true, words: ["NIGHT"] });
    await waitFor(() => expect(list.words).toEqual(["CRANE"]));
  });
});
