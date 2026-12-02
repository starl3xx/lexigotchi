/**
 * GET /api/dictionary/examples (decisions.md #111): the landing playground's picks, from the server,
 * so the example pool never ships in the page's code. Made-up slots only.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExampleSlots } from "@/lib/examples";

const slots = vi.hoisted(() => ({ value: null as ExampleSlots | null, fail: false }));
vi.mock("@/lib/sets/landingExamples", () => ({
  landingExamples: async () => {
    if (slots.fail) throw new Error("down");
    return slots.value;
  },
}));
const { GET } = await import("@/app/api/dictionary/examples/route");

afterEach(() => Object.assign(slots, { value: null, fail: false }));

describe("GET /api/dictionary/examples", () => {
  it("answers the page's own quick picks, kept a minute", async () => {
    slots.value = { rarest: "AAAAA", lead: "BBBBB", hero: [], deck: [], quick: ["BBBBB", "CCCCC"] };
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, quick: ["BBBBB", "CCCCC"] });
    expect(res.headers.get("cache-control")).toContain("s-maxage=60");
  });

  it("can't tell (no slots, or the read failed): 503, no-store, and no word", async () => {
    for (const fail of [false, true]) {
      slots.fail = fail;
      const res = await GET();
      expect(res.status).toBe(503);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(JSON.stringify(await res.json())).not.toMatch(/[A-Z]{5}/);
    }
  });
});
