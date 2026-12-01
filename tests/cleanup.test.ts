/**
 * The daily cleanup (lib/db/cleanup.ts, GET /api/cron/cleanup): what /privacy's "deleted within two
 * days" rests on. Pinned here: every table with an `expires_at` is cleaned or kept on purpose, the
 * delete each table gets, the grace outlasting the email cap's hour, one table's failure never
 * keeping another's rows, and who may call the route.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { getTableConfig, PgDialect, PgTable } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import * as schema from "@/lib/db/schema";

const world = vi.hoisted(() => ({
  queries: [] as { table: string; sql: string; params: unknown[] }[],
  fail: {} as Record<string, { code?: string; cause?: { code?: string } }>,
}));

vi.mock("@/lib/db/client", async () => {
  const { getTableConfig, PgDialect } = await import("drizzle-orm/pg-core");
  const dialect = new PgDialect();
  return {
    // Stands in for the database: records each delete's table and condition, and answers with two rows.
    getDb: () => ({
      delete: (table: Parameters<typeof getTableConfig>[0]) => ({
        where: (cond: SQL) => ({
          returning: async () => {
            const name = getTableConfig(table).name;
            if (world.fail[name]) throw world.fail[name];
            const q = dialect.sqlToQuery(cond);
            world.queries.push({ table: name, sql: q.sql, params: q.params });
            return [{}, {}];
          },
        }),
      }),
    }),
  };
});

import { CODE_GRACE_HOURS, CODE_ROW_MAX_HOURS, CODE_TABLES, KEPT_WITH_EXPIRY, codeCutoff, deleteExpiredCodes } from "@/lib/db/cleanup";
import { CODE_TTL_MS } from "@/lib/notify/email";
import { GET } from "@/app/api/cron/cleanup/route";

beforeEach(() => {
  world.queries = [];
  world.fail = {};
  vi.unstubAllEnvs();
});

const tablesWithExpiry = (Object.values(schema) as unknown[])
  .filter((v): v is PgTable => v instanceof PgTable)
  .map((t) => getTableConfig(t))
  .filter((c) => c.columns.some((col) => col.name === "expires_at"))
  .map((c) => c.name)
  .sort();

describe("which tables the cleanup covers", () => {
  it("finds the tables that expire", () => expect(tablesWithExpiry.length).toBeGreaterThanOrEqual(5));

  it("cleans or keeps, on purpose, every table with an expires_at", () => {
    const covered = [...CODE_TABLES.map((t) => t.name), ...Object.keys(KEPT_WITH_EXPIRY)].sort();
    expect(covered).toEqual(tablesWithExpiry);
  });

  it("never cleans the free-letter ledger", () => expect(CODE_TABLES.map((t) => t.name)).not.toContain("free_claims"));

  it("names each table by its real name", () => {
    for (const t of CODE_TABLES) expect(getTableConfig(t.table).name).toBe(t.name);
  });
});

describe("the grace", () => {
  it("outlasts the email cap's hour, so deleting never resets it", () => {
    // codesSentSince counts a wallet's codes from the last hour; a code row is deleted only after its
    // expiry (CODE_TTL_MS after it was made) plus the grace.
    expect(CODE_GRACE_HOURS * 3_600_000 + CODE_TTL_MS).toBeGreaterThan(3_600_000);
  });

  it("bounds a row's life at two days, as the privacy policy says", () => expect(CODE_ROW_MAX_HOURS).toBe(48));

  it("cuts off a day before now", () => {
    const now = new Date("2026-12-01T03:40:00Z");
    expect(codeCutoff(now).toISOString()).toBe("2026-11-30T03:40:00.000Z");
  });
});

describe("deleteExpiredCodes", () => {
  const now = new Date("2026-12-01T03:40:00Z");

  it("deletes, from each table, only the rows that expired before the cutoff", async () => {
    const out = await deleteExpiredCodes(now);
    expect(out).toEqual({ email_codes: 2, x_link_states: 2, wallet_link_codes: 2, telegram_link_codes: 2 });
    expect(world.queries.map((q) => q.table)).toEqual(CODE_TABLES.map((t) => t.name));
    for (const q of world.queries) {
      expect(q.sql).toBe(`"${q.table}"."expires_at" < $1`);
      expect(q.params).toEqual([codeCutoff(now).toISOString()]);
    }
  });

  it("goes on past a table that fails, and says which one with null", async () => {
    world.fail.x_link_states = { cause: { code: "57014" } };
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await deleteExpiredCodes(now);
    expect(out).toEqual({ email_codes: 2, x_link_states: null, wallet_link_codes: 2, telegram_link_codes: 2 });
    // The log carries Postgres's code, never the error whole.
    expect(errors).toHaveBeenCalledWith("[cleanup] couldn't clean x_link_states:", "57014");
    errors.mockRestore();
  });

  it("reads a table the database hasn't made yet as nothing to delete", async () => {
    world.fail.telegram_link_codes = { cause: { code: "42P01" } };
    const out = await deleteExpiredCodes(now);
    expect(out.telegram_link_codes).toBe(0);
  });
});

describe("GET /api/cron/cleanup", () => {
  const call = (auth?: string) => GET(new Request("https://lexigotchi.fun/api/cron/cleanup", { headers: auth ? { authorization: auth } : {} }));

  it("refuses a caller without the cron secret, and deletes nothing", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const res = await call("Bearer wrong");
    expect(res.status).toBe(401);
    expect(world.queries).toEqual([]);
  });

  it("refuses in production when the secret isn't set", async () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await call();
    expect(res.status).toBe(401);
    expect(world.queries).toEqual([]);
    errors.mockRestore();
  });

  it("cleans with the secret, and says how many rows went", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const logs = vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await call("Bearer s3cret");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, deleted: { email_codes: 2, x_link_states: 2, wallet_link_codes: 2, telegram_link_codes: 2 } });
    logs.mockRestore();
  });

  it("answers 500 when a table couldn't be cleaned, so the log shows it", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    world.fail.email_codes = { code: "57014" };
    const quiet = [vi.spyOn(console, "log").mockImplementation(() => {}), vi.spyOn(console, "error").mockImplementation(() => {})];
    const res = await call("Bearer s3cret");
    expect(res.status).toBe(500);
    expect((await res.json()).ok).toBe(false);
    quiet.forEach((s) => s.mockRestore());
  });
});
