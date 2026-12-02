/**
 * GET /api/dictionary/word (decisions.md #111): what the browser can't tell without the whole list.
 * A word on offer with its rank, a held word with nothing more (a rank only once its set's reveal
 * shows it), no word, and "try again" while the sets can't be read. The words here are picked by
 * their place in the ranking, never by name: the held ones are made up.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RANKED_WORDS, rarityRank } from "@/lib/ranking";

const OFFERED = RANKED_WORDS[100].word;
const HELD = RANKED_WORDS[200].word;
const SHOWN = RANKED_WORDS[300].word; // held, in a revealed set the game is shown

const state = vi.hoisted(() => ({ ok: true, allow: true, held: new Set<string>(), shown: [] as string[], asked: 0 }));

vi.mock("@/lib/ratelimit", () => ({
  allow: async () => {
    state.asked += 1;
    return state.allow;
  },
}));
vi.mock("@/lib/sets/rules", async (orig) => ({
  ...(await orig<typeof import("@/lib/sets/rules")>()),
  publicSets: () => [{ kind: "revealed", words: state.shown.map((word) => ({ word, headliner: true })) }],
}));
vi.mock("@/lib/sets/server", () => ({
  serving: async () => (state.ok ? { ok: true, held: state.held, book: { known: true, sets: [] } } : { ok: false, error: "try_again" }),
}));

const { GET } = await import("@/app/api/dictionary/word/route");
const ask = async (w: string) => {
  const res = await GET(new Request(`http://localhost/api/dictionary/word?w=${w}`));
  return { status: res.status, body: await res.json(), cache: res.headers.get("cache-control") };
};

beforeEach(() => {
  Object.assign(state, { ok: true, allow: true, held: new Set([HELD, SHOWN]), shown: [SHOWN], asked: 0 });
});

describe("GET /api/dictionary/word", () => {
  it("a word on offer: its rank across the whole dictionary, 1 the rarest", async () => {
    const r = await ask(OFFERED.toLowerCase());
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, word: OFFERED, status: "offered", rank: rarityRank(OFFERED) });
    expect(r.body.rank).toBe(RANKED_WORDS.length - 100);
    expect(r.cache).toBe("no-store");
  });

  it("a held word: held, and nothing more", async () => {
    expect((await ask(HELD)).body).toEqual({ ok: true, word: HELD, status: "held" });
  });

  it("a held word its set's reveal shows: held, with its rank", async () => {
    expect((await ask(SHOWN)).body).toEqual({ ok: true, word: SHOWN, status: "held", rank: rarityRank(SHOWN) });
  });

  it("no word: said without touching the limit or the sets", async () => {
    state.ok = false;
    const r = await ask("zzzzz");
    expect(r.body).toEqual({ ok: true, word: "ZZZZZ", status: "none" });
    expect(state.asked).toBe(0);
  });

  it("a dictionary word counts against the limit, and over it gets no answer", async () => {
    state.allow = false;
    const r = await ask(HELD);
    expect(r.status).toBe(429);
    expect(r.body).toEqual({ ok: false, error: "rate_limited" });
    expect(state.asked).toBe(1);
  });

  it("the sets can't be read: try again, never 'offered'", async () => {
    state.ok = false;
    const r = await ask(OFFERED);
    expect(r.status).toBe(503);
    expect(r.body).toEqual({ ok: false, error: "try_again" });
  });

  it("refuses anything but five letters", async () => {
    for (const w of ["", "abcd", "abcdef", "ab1de"]) expect((await ask(w)).status).toBe(400);
  });
});
