/**
 * The Market shows only this deployment's sales (the owner, 2026-11-28: "don't keep old sales";
 * docs/next-redeploy.md, decision 2). Every read of `market_sales` in lib/db/market.ts must take
 * `sinceDeploy()`; only the table-exists probe may go without. A new read that forgets it would
 * bring the old suite's sales back after the next reset.
 */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const source = readFileSync(resolve(__dirname, "../src/lib/db/market.ts"), "utf8");

describe("market sales: this deployment's only", () => {
  it("every read of market_sales takes sinceDeploy() (the table-exists probe aside)", () => {
    const reads = [...source.matchAll(/\.from\(marketSales\)/g)].map((m) => m.index!);
    expect(reads.length).toBeGreaterThan(5);
    const missing = reads.filter((at) => {
      const before = source.slice(Math.max(0, at - 120), at);
      if (/there\(\(\) =>/.test(before)) return false; // "is the table there?": reads no sale
      const query = source.slice(at, source.indexOf(";", at));
      return !query.includes("sinceDeploy()");
    });
    expect(missing.map((at) => source.slice(0, at).split("\n").length), "lines in lib/db/market.ts reading market_sales without sinceDeploy()").toEqual([]);
  });

  it("starts at the registry's deploy block", async () => {
    vi.resetModules();
    vi.doMock("@/lib/onchain/addresses", () => ({ deployBlock: () => 63_309_448n }));
    const { sinceDeploy } = await import("@/lib/db/market");
    const { PgDialect } = await import("drizzle-orm/pg-core");
    const q = new PgDialect().sqlToQuery(sinceDeploy()!);
    expect(q.sql).toBe(`"market_sales"."block_number" >= $1`);
    expect(q.params).toEqual([63_309_448]);
    vi.doUnmock("@/lib/onchain/addresses");
  });
});
