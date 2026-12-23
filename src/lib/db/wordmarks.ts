/**
 * Database persistence for Wordmarks (`player_wordmarks`) and Collector Card preferences
 * (`player_card_prefs`, migration 0030).
 *
 * Every helper degrades gracefully when migration 0030 hasn't been applied yet (`isMissingTable`),
 * so reads still return live onchain/DB evaluations and never break Profile or Leaderboard.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "./client";
import { playerCardPrefs, playerWordmarks } from "./schema";
import { isMissingTable } from "./profiles";
import {
  isWordmarkId,
  type PersistedWordmark,
  type PinnedWordmarkSummary,
  type PlayerCardPrefsView,
  type WordmarkId,
} from "@/lib/wordmarks";

export const DEFAULT_CARD_PREFS: PlayerCardPrefsView = {
  pinnedWordmark: null,
  showX: true,
  showFarcaster: true,
  showTelegram: false,
};

export interface StoredCardPrefs extends PlayerCardPrefsView {
  wakeStreak: number;
  bestWakeStreak: number;
  lastWakeDay: number | null;
}

export async function getPlayerWordmarks(
  chainId: number,
  account: string,
): Promise<Partial<Record<WordmarkId, PersistedWordmark>>> {
  const db = getDb();
  if (!db) return {};
  try {
    const rows = await db
      .select()
      .from(playerWordmarks)
      .where(and(eq(playerWordmarks.chainId, chainId), eq(playerWordmarks.account, account.toLowerCase())));
    const out: Partial<Record<WordmarkId, PersistedWordmark>> = {};
    for (const r of rows) {
      if (!isWordmarkId(r.wordmarkId)) continue;
      const tier = Math.max(1, Math.min(3, r.tier)) as 1 | 2 | 3;
      out[r.wordmarkId] = { tier, unlockedAt: r.unlockedAt.toISOString() };
    }
    return out;
  } catch (err) {
    if (isMissingTable(err)) return {};
    throw err;
  }
}

/**
 * Ratchet newly earned Wordmarks (or higher tiers) into `player_wordmarks`.
 * Uses `GREATEST(tier, excluded.tier)` so concurrent writes never downgrade an achieved tier.
 */
export async function upsertWordmarkUnlocks(
  chainId: number,
  account: string,
  unlocks: readonly { id: WordmarkId; tier: 1 | 2 | 3 }[],
): Promise<void> {
  if (unlocks.length === 0) return;
  const db = getDb();
  if (!db) return;
  const acct = account.toLowerCase();
  const now = new Date();
  try {
    await db
      .insert(playerWordmarks)
      .values(
        unlocks.map((u) => ({
          chainId,
          account: acct,
          wordmarkId: u.id,
          tier: u.tier,
          unlockedAt: now,
          updatedAt: now,
        })),
      )
      .onConflictDoUpdate({
        target: [playerWordmarks.chainId, playerWordmarks.account, playerWordmarks.wordmarkId],
        set: {
          tier: sql`GREATEST(${playerWordmarks.tier}, excluded.tier)`,
          updatedAt: now,
        },
      });
  } catch (err) {
    if (isMissingTable(err)) return;
    throw err;
  }
}

export async function getPlayerCardPrefs(account: string): Promise<StoredCardPrefs> {
  const fallback: StoredCardPrefs = { ...DEFAULT_CARD_PREFS, wakeStreak: 0, bestWakeStreak: 0, lastWakeDay: null };
  const db = getDb();
  if (!db) return fallback;
  try {
    const [row] = await db
      .select()
      .from(playerCardPrefs)
      .where(eq(playerCardPrefs.account, account.toLowerCase()))
      .limit(1);
    if (!row) return fallback;
    return {
      pinnedWordmark: isWordmarkId(row.pinnedWordmark) ? row.pinnedWordmark : null,
      showX: row.showX,
      showFarcaster: row.showFarcaster,
      showTelegram: row.showTelegram,
      wakeStreak: row.wakeStreak,
      bestWakeStreak: row.bestWakeStreak,
      lastWakeDay: row.lastWakeDay ?? null,
    };
  } catch (err) {
    if (isMissingTable(err)) return fallback;
    throw err;
  }
}

export async function updatePlayerCardPrefs(
  account: string,
  patch: Partial<PlayerCardPrefsView>,
): Promise<StoredCardPrefs> {
  const db = getDb();
  if (!db) throw new Error("db_unconfigured");
  const acct = account.toLowerCase();
  const now = new Date();
  // Atomic partial-column upsert: only columns present in `patch` are updated on conflict,
  // preventing concurrent saves (e.g. pinning a Wordmark + toggling a social link) from
  // overwriting each other with stale reads.
  const setFields: Partial<typeof playerCardPrefs.$inferInsert> = { updatedAt: now };
  if ("pinnedWordmark" in patch) setFields.pinnedWordmark = patch.pinnedWordmark ?? null;
  if (typeof patch.showX === "boolean") setFields.showX = patch.showX;
  if (typeof patch.showFarcaster === "boolean") setFields.showFarcaster = patch.showFarcaster;
  if (typeof patch.showTelegram === "boolean") setFields.showTelegram = patch.showTelegram;

  const [saved] = await db
    .insert(playerCardPrefs)
    .values({
      account: acct,
      pinnedWordmark: "pinnedWordmark" in patch ? (patch.pinnedWordmark ?? null) : DEFAULT_CARD_PREFS.pinnedWordmark,
      showX: typeof patch.showX === "boolean" ? patch.showX : DEFAULT_CARD_PREFS.showX,
      showFarcaster: typeof patch.showFarcaster === "boolean" ? patch.showFarcaster : DEFAULT_CARD_PREFS.showFarcaster,
      showTelegram: typeof patch.showTelegram === "boolean" ? patch.showTelegram : DEFAULT_CARD_PREFS.showTelegram,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: playerCardPrefs.account,
      set: setFields,
    })
    .returning();

  return {
    pinnedWordmark: isWordmarkId(saved.pinnedWordmark) ? saved.pinnedWordmark : null,
    showX: saved.showX,
    showFarcaster: saved.showFarcaster,
    showTelegram: saved.showTelegram,
    wakeStreak: saved.wakeStreak,
    bestWakeStreak: saved.bestWakeStreak,
    lastWakeDay: saved.lastWakeDay ?? null,
  };
}

/**
 * Batch-resolve pinned Wordmarks (+ their achieved tier) for a list of canonical accounts.
 * Used by `/api/leaderboard` and `/api/world` so Leaderboard rows display quiet 22px medallions
 * with a single Postgres read.
 */
export async function getPinnedWordmarksBatch(
  chainId: number,
  accounts: readonly string[],
): Promise<Record<string, PinnedWordmarkSummary>> {
  const unique = [...new Set(accounts.map((a) => a.toLowerCase()).filter(Boolean))];
  if (unique.length === 0) return {};
  const db = getDb();
  if (!db) return {};
  try {
    const [prefs, marks] = await Promise.all([
      db.select().from(playerCardPrefs).where(inArray(playerCardPrefs.account, unique)),
      db
        .select()
        .from(playerWordmarks)
        .where(and(eq(playerWordmarks.chainId, chainId), inArray(playerWordmarks.account, unique))),
    ]);
    const tierByKey = new Map<string, 1 | 2 | 3>();
    for (const m of marks) {
      if (!isWordmarkId(m.wordmarkId)) continue;
      tierByKey.set(`${m.account}:${m.wordmarkId}`, Math.max(1, Math.min(3, m.tier)) as 1 | 2 | 3);
    }
    const out: Record<string, PinnedWordmarkSummary> = {};
    for (const p of prefs) {
      if (!isWordmarkId(p.pinnedWordmark)) continue;
      const tier = tierByKey.get(`${p.account}:${p.pinnedWordmark}`);
      if (tier) out[p.account] = { id: p.pinnedWordmark, tier };
    }
    return out;
  } catch (err) {
    if (isMissingTable(err)) return {};
    throw err;
  }
}

/**
 * Atomically record a UTC day when the player kept their staked words awake.
 * Uses SQL-side guards on `last_wake_day` so a stale/out-of-order request from yesterday can
 * never overwrite a newer day or reset `wake_streak`, and concurrent writes for the same day
 * never double-increment.
 */
export async function recordWakeDay(
  account: string,
  utcDay: number,
): Promise<{ streak: number; best: number; lastWakeDay: number | null }> {
  const db = getDb();
  if (!db) return { streak: 0, best: 0, lastWakeDay: null };
  const acct = account.toLowerCase();
  const now = new Date();
  const nextStreakExpr = sql`CASE
    WHEN ${playerCardPrefs.lastWakeDay} IS NULL OR ${playerCardPrefs.lastWakeDay} < ${utcDay - 1} THEN 1
    WHEN ${playerCardPrefs.lastWakeDay} = ${utcDay - 1} THEN ${playerCardPrefs.wakeStreak} + 1
    ELSE ${playerCardPrefs.wakeStreak}
  END`;
  try {
    const [saved] = await db
      .insert(playerCardPrefs)
      .values({
        account: acct,
        wakeStreak: 1,
        bestWakeStreak: 1,
        lastWakeDay: utcDay,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: playerCardPrefs.account,
        set: {
          wakeStreak: nextStreakExpr,
          bestWakeStreak: sql`GREATEST(${playerCardPrefs.bestWakeStreak}, ${nextStreakExpr})`,
          lastWakeDay: sql`GREATEST(COALESCE(${playerCardPrefs.lastWakeDay}, -1), ${utcDay})`,
          updatedAt: now,
        },
      })
      .returning();
    return {
      streak: saved?.wakeStreak ?? 1,
      best: saved?.bestWakeStreak ?? 1,
      lastWakeDay: saved?.lastWakeDay ?? utcDay,
    };
  } catch (err) {
    if (isMissingTable(err)) return { streak: 0, best: 0, lastWakeDay: null };
    throw err;
  }
}
