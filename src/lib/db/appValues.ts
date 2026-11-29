/**
 * Small values kept by name (`app_values`, migration 0026): the console's settings, and what a
 * sender remembers between runs. The owner of a name reads the JSON and checks it; this file only
 * stores it.
 *
 * A missing table and a failed read are told apart (`missing`), and neither is ever "no value":
 * a sender that can't read its settings can't know whether the operator turned it off, so it does
 * nothing (lib/telegramWord.ts).
 */
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "./client";
import { appValues } from "./schema";
import { isMissingTable } from "./profiles";

export type ValueRead =
  | { ok: true; value: unknown; rev: number; updatedAt: Date; updatedBy: string | null }
  /** Read, and nothing is stored under the name. */
  | { ok: true; value: null; rev: 0; updatedAt: null; updatedBy: null }
  /** Couldn't be read: `missing` when the table isn't there yet (the migration hasn't run). */
  | { ok: false; missing: boolean };

export async function readValue(key: string): Promise<ValueRead> {
  try {
    const rows = await getDb().select().from(appValues).where(eq(appValues.key, key)).limit(1);
    const row = rows[0];
    if (!row) return { ok: true, value: null, rev: 0, updatedAt: null, updatedBy: null };
    return { ok: true, value: row.value, rev: row.rev, updatedAt: row.updatedAt, updatedBy: row.updatedBy };
  } catch (err) {
    const missing = isMissingTable(err);
    if (!missing) console.error(`[app-values] couldn’t read ${key}:`, String((err as Error)?.message ?? err).slice(0, 160));
    return { ok: false, missing };
  }
}

/** Store a value whatever was there (the console's settings). False when it couldn't be written. */
export async function writeValue(key: string, value: unknown, by: string | null): Promise<boolean> {
  try {
    await getDb()
      .insert(appValues)
      .values({ key, value, updatedBy: by })
      .onConflictDoUpdate({ target: appValues.key, set: { value, updatedBy: by, rev: sql`${appValues.rev} + 1`, updatedAt: sql`now()` } });
    return true;
  } catch (err) {
    console.error(`[app-values] couldn’t write ${key}:`, String((err as Error)?.message ?? err).slice(0, 160));
    return false;
  }
}

export type Swap = "swapped" | "lost" | "unavailable";

/**
 * Store a value only if nobody wrote the name since it was read at `rev` (0: nothing was stored).
 * One statement, so of two runs that read the same value, exactly one swaps. "lost": somebody wrote
 * it first. "unavailable": no table, or the write failed.
 */
export async function swapValue(key: string, rev: number, value: unknown, by: string | null = null): Promise<Swap> {
  try {
    const db = getDb();
    const rows =
      rev === 0
        ? await db.insert(appValues).values({ key, value, updatedBy: by }).onConflictDoNothing().returning({ rev: appValues.rev })
        : await db
            .update(appValues)
            .set({ value, updatedBy: by, rev: sql`${appValues.rev} + 1`, updatedAt: sql`now()` })
            .where(and(eq(appValues.key, key), eq(appValues.rev, rev)))
            .returning({ rev: appValues.rev });
    return rows.length > 0 ? "swapped" : "lost";
  } catch (err) {
    if (!isMissingTable(err)) console.error(`[app-values] couldn’t swap ${key}:`, String((err as Error)?.message ?? err).slice(0, 160));
    return "unavailable";
  }
}
