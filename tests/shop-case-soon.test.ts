/**
 * Whether a word shows a case, as a server picture asks it (lib/shop/caseSoon; decisions.md #110):
 * quickly, and a read that fails or is slow is "unknown", never "in no case". The picture then
 * draws the bare card and keeps it for minutes (tests/card-picture.test.ts holds that side).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const db = vi.hoisted(() => ({ caseOfWord: vi.fn(async (_word: string): Promise<Date | null> => null) }));
vi.mock("@/lib/db/wordCases", () => ({ caseOfWord: db.caseOfWord }));
const { caseSoon, NOT_CASED } = await import("@/lib/shop/caseSoon");

beforeEach(() => {
  db.caseOfWord.mockReset();
});

describe("caseSoon", () => {
  it("names the day a cased word went in, and none for a word in no case", async () => {
    db.caseOfWord.mockResolvedValue(new Date("2026-12-02T23:30:00Z"));
    expect(await caseSoon("CRANE")).toEqual({ known: true, since: new Date("2026-12-02T23:30:00Z"), day: "20261202" });
    db.caseOfWord.mockResolvedValue(null);
    expect(await caseSoon("CRANE")).toEqual(NOT_CASED);
  });

  it("calls a read that fails unknown, never 'in no case'", async () => {
    db.caseOfWord.mockRejectedValue(new Error("connection refused"));
    expect(await caseSoon("CRANE")).toEqual({ known: false, since: null, day: null });
  });

  it("calls a read that is slower than its wait unknown", async () => {
    db.caseOfWord.mockReturnValue(new Promise(() => {}));
    expect(await caseSoon("CRANE", 20)).toEqual({ known: false, since: null, day: null });
  });
});

describe("caseOfWord with no database", () => {
  const url = process.env.DATABASE_URL;
  beforeEach(() => {
    delete process.env.DATABASE_URL;
  });
  afterEach(() => {
    if (url !== undefined) process.env.DATABASE_URL = url;
  });

  it("is a known 'in no case': no word was ever put in one, and nothing is asked", async () => {
    const { caseOfWord } = await vi.importActual<typeof import("@/lib/db/wordCases")>("@/lib/db/wordCases");
    const holds = vi.fn(async () => 1);
    expect(await caseOfWord("CRANE", holds)).toBeNull();
    expect(holds).not.toHaveBeenCalled();
  });
});
