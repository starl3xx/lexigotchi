/**
 * A profile's wishlist (schema `wordWishes`, migration 0027; decisions.md #92; lib/wishlist says what
 * a wish is). PRIVATE: the route reads and writes it only under the profile's own session.
 *
 * Rows are keyed by the profile (its account's first wallet), as picks are. A row saved under a
 * wallet's own key before it joined a profile still counts for that profile: the read and the count
 * both look under every key of the profile, and taking a wish off deletes it under every key.
 */
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "./client";
import { wordWishes } from "./schema";
import { walletsOfAccount } from "./walletLinks";
import { WISH_LIMIT } from "@/lib/wishlist";

/** Every key a profile's rows may sit under: the profile itself and each of its wallets. */
async function keysOf(profile: string): Promise<string[]> {
  const p = profile.toLowerCase();
  const wallets = await walletsOfAccount(p).catch(() => [p]);
  return [...new Set([p, ...wallets.map((w) => w.toLowerCase())])];
}

/** The profile's wished words, newest first, each once. Throws on a database error. */
export async function wishesOf(profile: string): Promise<string[]> {
  const rows = await getDb()
    .select({ word: wordWishes.word })
    .from(wordWishes)
    .where(inArray(wordWishes.profile, await keysOf(profile)))
    .orderBy(desc(wordWishes.createdAt));
  return [...new Set(rows.map((r) => r.word))];
}

/**
 * Wish for a word, or take the wish off, for one profile. A wish goes on only while the profile has
 * fewer than `WISH_LIMIT` (counted under every key of the profile); one already on stays as it was,
 * with its date. One profile's changes run one at a time (an advisory lock for the transaction), so
 * two at once can't both take the last place.
 */
export async function setWish(profile: string, word: string, on: boolean): Promise<"ok" | "full"> {
  const p = profile.toLowerCase();
  const keys = await keysOf(p);
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`lexigotchi:word_wish:${p}`}))`);
    if (!on) {
      await tx.delete(wordWishes).where(and(inArray(wordWishes.profile, keys), eq(wordWishes.word, word)));
      return "ok";
    }
    const rows = await tx.select({ word: wordWishes.word }).from(wordWishes).where(inArray(wordWishes.profile, keys));
    const wished = new Set(rows.map((r) => r.word));
    if (wished.has(word)) return "ok";
    if (wished.size >= WISH_LIMIT) return "full";
    await tx
      .insert(wordWishes)
      .values({ profile: p, word, createdAt: new Date() })
      .onConflictDoNothing({ target: [wordWishes.profile, wordWishes.word] });
    return "ok";
  });
}

/**
 * Every wish, for the keeper's wishlist alert (lib/notify/wishes): each row's key (a profile, or a
 * wallet's own key from before it joined one: the caller maps it to its account) and its word,
 * newest first.
 * Server-side only, never served. Throws on a database error.
 */
export async function allWishRows(): Promise<{ profile: string; word: string }[]> {
  return getDb().select({ profile: wordWishes.profile, word: wordWishes.word }).from(wordWishes).orderBy(desc(wordWishes.createdAt));
}
