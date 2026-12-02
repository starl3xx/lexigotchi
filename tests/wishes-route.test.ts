/**
 * `/api/wishes` (decisions.md #92): the player's wishlist, PRIVATE. Both ways need the profile's
 * own session; a wish past twelve is refused; a change is one word at a time; and before migration
 * 0027 the route says `not_configured`, so the game keeps the list in the browser.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { WISH_LIMIT } from "@/lib/wishlist";

let account: string | null = "0x00000000000000000000000000000000000000a1";
let missingTable = false;
/** The store: profile → its wished words, newest first. */
const store = new Map<string, string[]>();

vi.mock("@/lib/profile/session", async (orig) => ({
  ...(await orig<typeof import("@/lib/profile/session")>()),
  profilesEnabled: () => true,
}));
vi.mock("@/lib/profile/account", () => ({ sessionAccountOf: async () => account }));
vi.mock("@/lib/ratelimit", () => ({ allow: async () => true }));
/** Is the word held back for a set? (decisions.md #111) Null: can't tell. */
let heldAnswer: boolean | null = false;
vi.mock("@/lib/sets/server", () => ({ isHeld: async () => heldAnswer }));
// The database is stood in for by a map; the limit it applies is the real one.
vi.mock("@/lib/db/wordWishes", async () => {
  const { WISH_LIMIT: LIMIT } = await import("@/lib/wishlist");
  const gone = () => Object.assign(new Error("relation does not exist"), { code: "42P01" });
  return {
    wishesOf: async (p: string) => {
      if (missingTable) throw gone();
      return store.get(p) ?? [];
    },
    setWish: async (p: string, word: string, on: boolean) => {
      if (missingTable) throw gone();
      const mine = store.get(p) ?? [];
      if (!on) return store.set(p, mine.filter((w) => w !== word)), "ok";
      if (mine.includes(word)) return "ok";
      if (mine.length >= LIMIT) return "full";
      store.set(p, [word, ...mine]);
      return "ok";
    },
  };
});

const req = (method: string, body?: unknown, session = true) =>
  new Request("http://localhost/api/wishes", {
    method,
    headers: { "content-type": "application/json", ...(session ? { "x-lexigotchi-session": "t" } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("/api/wishes", () => {
  afterEach(() => {
    store.clear();
    missingTable = false;
    heldAnswer = false;
    account = "0x00000000000000000000000000000000000000a1";
  });

  it("refuses a wish for a word held back for a set, for good; can't tell waits; taking one off always works (decisions.md #111)", async () => {
    const { PUT } = await import("@/app/api/wishes/route");
    heldAnswer = true;
    const refused = await PUT(req("PUT", { word: "NIGHT", on: true }));
    expect(refused.status).toBe(409); // a firm answer: the game drops it from its queue
    expect(await refused.json()).toEqual({ ok: false, error: "not_offered" });
    heldAnswer = null;
    expect((await PUT(req("PUT", { word: "NIGHT", on: true }))).status).toBe(503);
    expect(store.size).toBe(0);
    // a wish made before the word was held back can still come off
    store.set("0x00000000000000000000000000000000000000a1", ["NIGHT"]);
    heldAnswer = true;
    expect((await PUT(req("PUT", { word: "NIGHT", on: false }))).status).toBe(200);
    expect(store.get("0x00000000000000000000000000000000000000a1")).toEqual([]);
  });

  it("is private: no session, no list, and nothing saved", async () => {
    const { GET, PUT } = await import("@/app/api/wishes/route");
    account = null;
    expect((await GET(req("GET", undefined, false))).status).toBe(401);
    expect((await PUT(req("PUT", { word: "NIGHT", on: true }, false))).status).toBe(401);
    expect(store.size).toBe(0);
  });

  it("saves one wish at a time and reads the list back, never cached", async () => {
    const { GET, PUT } = await import("@/app/api/wishes/route");
    expect((await PUT(req("PUT", { word: "night", on: true }))).status).toBe(200);
    expect((await PUT(req("PUT", { word: "CRANE", on: true }))).status).toBe(200);
    const res = await GET(req("GET"));
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(await res.json()).toEqual({ ok: true, words: ["CRANE", "NIGHT"] });
    expect((await PUT(req("PUT", { word: "CRANE", on: false }))).status).toBe(200);
    expect((await (await GET(req("GET"))).json()).words).toEqual(["NIGHT"]);
  });

  it("refuses anything but a dictionary word and a yes or no", async () => {
    const { PUT } = await import("@/app/api/wishes/route");
    for (const body of [{ word: "QWXZY", on: true }, { word: "NIGHT" }, { word: 5, on: true }, { words: ["NIGHT"] }]) {
      expect((await PUT(req("PUT", body))).status, JSON.stringify(body)).toBe(400);
    }
    expect(store.size).toBe(0);
  });

  it(`refuses a wish past ${WISH_LIMIT}`, async () => {
    const { PUT } = await import("@/app/api/wishes/route");
    const { WORDS } = await import("@/lib/dictionary");
    for (const w of WORDS.slice(0, WISH_LIMIT)) expect((await PUT(req("PUT", { word: w, on: true }))).status).toBe(200);
    const res = await PUT(req("PUT", { word: "NIGHT", on: true }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ ok: false, error: "full" });
  });

  it("answers not_configured before the table exists", async () => {
    const { GET, PUT } = await import("@/app/api/wishes/route");
    missingTable = true;
    expect((await GET(req("GET"))).status).toBe(503);
    expect((await PUT(req("PUT", { word: "NIGHT", on: true }))).status).toBe(503);
  });
});
