/**
 * GET /api/admin/words (decisions.md #111): the operator console's word list. The browser carries
 * none, so the console asks here, and only an admin gets an answer: the list holds the words held
 * back for sets. Counts and comparisons only; no word is named.
 */
import { describe, expect, it, vi } from "vitest";
import { WORDS } from "@/lib/dictionary";
import { DOUBLED_ULTRA_RARES, MYTHICS, Q_WORDS } from "@/lib/ranking";

const gate = vi.hoisted(() => ({ ok: true }));
vi.mock("@/lib/admin/serverAuth", () => ({
  checkAdmin: async () => (gate.ok ? { ok: true, via: "wallet", who: "0xop" } : { ok: false, status: 401, error: "sign_in" }),
  refusalBody: (g: { error: string }) => ({ ok: false, error: g.error }),
}));

const { GET } = await import("@/app/api/admin/words/route");
const ask = async () => {
  const res = await GET(new Request("http://localhost/api/admin/words"));
  return { status: res.status, body: await res.json(), cache: res.headers.get("cache-control") };
};

describe("GET /api/admin/words", () => {
  it("refuses anyone but an admin, with no word in the answer", async () => {
    gate.ok = false;
    const r = await ask();
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ ok: false, error: "sign_in" });
    expect(r.cache).toBe("no-store");
    gate.ok = true;
  });

  it("gives an admin every word, A to Z, never cached", async () => {
    const r = await ask();
    expect(r.status).toBe(200);
    expect(r.cache).toBe("no-store");
    expect(r.body.words).toHaveLength(WORDS.length);
    expect(r.body.words).toEqual([...WORDS].sort());
  });

  it("labels only dictionary words, each under one label at most", async () => {
    const { categories } = (await ask()).body as { categories: Record<string, string[]> };
    const all = Object.values(categories).flat();
    const words = new Set<string>(WORDS);
    expect(all.every((w) => words.has(w))).toBe(true);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeGreaterThan(0);
  });

  it("carries the Supply tab's lists as the server derives them", async () => {
    const { body } = await ask();
    expect(body.mythics).toEqual([...MYTHICS]);
    expect(body.qWords).toEqual([...Q_WORDS]);
    expect(body.doubledUltraRares).toEqual([...DOUBLED_ULTRA_RARES]);
  });
});
