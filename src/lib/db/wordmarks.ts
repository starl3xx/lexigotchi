/**
 * Database persistence for Wordmarks (`player_wordmarks`) and Collector Card preferences
 * (`player_card_prefs`, migration 0030).
 *
 * Every helper degrades gracefully when migration 0030 hasn't been applied yet (`isMissingTable`),
 * so reads still return live onchain/DB evaluations and never break Profile or Leaderboard.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "./client";
import { playerCardPrefs, playerWordmarks, wordPicks } from "./schema";
import { isMissingTable } from "./profiles";
import {
  isWordmarkId,
  type PersistedWordmark,
  type PinnedWordmarkSummary,
  type PlayerCardPrefsView,
  type ShareCardConfig,
  type ShowcaseSlots,
  type WordmarkId,
} from "@/lib/wordmarks";

export const SHARE_CARD_PICK_WORD = "__SHARE_CARD__";
export const SHARE_CARD_PICK_KIND = "share_card";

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
 * Save a player's 3-slot curated Showcase words in existing `word_picks` (`kind = "showcase"`,
 * `value = "0" | "1" | "2"`). Runs atomically inside a transaction so swapping or clearing slots
 * never leaves duplicate slot rows, and `clearPicksOffLeftWords` automatically cleans up sold or
 * dissolved words.
 */
export async function saveShowcaseWords(
  account: string,
  wallets: readonly string[],
  slots: ShowcaseSlots,
): Promise<ShowcaseSlots> {
  const db = getDb();
  if (!db) throw new Error("db_unconfigured");
  const canonical = account.toLowerCase();
  const keys = [...new Set([canonical, ...wallets.map((w) => w.toLowerCase())])];
  const now = new Date();

  const rows = slots
    .map((word, idx) =>
      word
        ? {
            profile: canonical,
            word: word.toUpperCase(),
            kind: "showcase" as const,
            value: String(idx),
            updatedAt: now,
          }
        : null,
    )
    .filter((r): r is NonNullable<typeof r> => r !== null);

  await db.transaction(async (tx) => {
    // Serialize concurrent Showcase saves per account so interleaved delete+insert transactions
    // can never leave duplicate or mixed slot rows.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`showcase:${canonical}`}))`);
    await tx
      .delete(wordPicks)
      .where(and(inArray(wordPicks.profile, keys), eq(wordPicks.kind, "showcase")));
    if (rows.length > 0) {
      await tx.insert(wordPicks).values(rows);
    }
  });

  return slots;
}

/**
 * Save a player's Share Card Studio preferences in existing `word_picks`
 * (`word = "__SHARE_CARD__"`, `kind = "share_card"`, JSON payload) — zero DB migration needed,
 * serialized per account with a transactional advisory lock.
 */
export async function saveShareCardConfig(
  account: string,
  wallets: readonly string[],
  config: ShareCardConfig,
): Promise<ShareCardConfig> {
  const db = getDb();
  if (!db) throw new Error("db_unconfigured");
  const canonical = account.toLowerCase();
  const keys = [...new Set([canonical, ...wallets.map((w) => w.toLowerCase())])];
  const now = new Date();
  const serialized = JSON.stringify(config);

  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`share_card:${canonical}`}))`);
    await tx
      .delete(wordPicks)
      .where(and(inArray(wordPicks.profile, keys), eq(wordPicks.kind, SHARE_CARD_PICK_KIND)));
    await tx.insert(wordPicks).values({
      profile: canonical,
      word: SHARE_CARD_PICK_WORD,
      kind: SHARE_CARD_PICK_KIND,
      value: serialized,
      updatedAt: now,
    });
  });

  return config;
}

/**
 * Ratchet an account's onchain-derived `bestWakeStreak` (and latest observed `wakeStreak`) into
 * `player_card_prefs` so transient RPC log failures never regress Clockwork progress.
 */
export async function ratchetWakeStreak(
  account: string,
  currentStreak: number,
  bestStreak: number,
  lastWakeDay: number | null,
): Promise<void> {
  if (bestStreak <= 0 && lastWakeDay === null) return;
  const db = getDb();
  if (!db) return;
  const acct = account.toLowerCase();
  const now = new Date();
  try {
    await db
      .insert(playerCardPrefs)
      .values({
        account: acct,
        wakeStreak: currentStreak,
        bestWakeStreak: bestStreak,
        lastWakeDay,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: playerCardPrefs.account,
        set: {
          // Only update `wakeStreak` when this observation is at least as recent as `last_wake_day`
          // so a stale concurrent read can never overwrite a newer wake streak.
          wakeStreak:
            lastWakeDay !== null
              ? sql`CASE WHEN ${lastWakeDay} >= COALESCE(${playerCardPrefs.lastWakeDay}, -1) THEN ${currentStreak} ELSE ${playerCardPrefs.wakeStreak} END`
              : sql`CASE WHEN ${playerCardPrefs.lastWakeDay} IS NULL THEN ${currentStreak} ELSE ${playerCardPrefs.wakeStreak} END`,
          bestWakeStreak: sql`GREATEST(${playerCardPrefs.bestWakeStreak}, ${bestStreak})`,
          ...(lastWakeDay !== null
            ? { lastWakeDay: sql`GREATEST(COALESCE(${playerCardPrefs.lastWakeDay}, -1), ${lastWakeDay})` }
            : {}),
          updatedAt: now,
        },
      });
  } catch (err) {
    if (isMissingTable(err)) return;
    throw err;
  }
}
