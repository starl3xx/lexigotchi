/**
 * Read-only queries for the operator console's Players and System tabs. Server-only, and only ever
 * called behind the admin gate (lib/admin/serverAuth.ts).
 *
 * Each query SELECTS ONLY what the console shows: whether an email is confirmed, never the email;
 * how many browsers a wallet subscribed, never an endpoint. A missing table (a migration the owner
 * hasn't applied) reads as empty, with `missing` set so the tab can say which.
 */
import { count, isNotNull, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { getDb } from "./client";
import { gameWallets, letterListings, profiles, reminderPrefs, swapOrders, users, webPushSubscriptions, wordListings } from "./schema";
import { isMissingTable } from "./profiles";
import type { ProfileFlags } from "@/lib/admin/playerRows";
import { maybeAddressOf } from "@/lib/onchain/addresses";

export interface Read<T> {
  value: T;
  /** The table isn't there yet (its migration is owed). */
  missing: boolean;
}

async function read<T>(empty: T, q: () => Promise<T>): Promise<Read<T>> {
  try {
    return { value: await q(), missing: false };
  } catch (err) {
    if (isMissingTable(err)) return { value: empty, missing: true };
    throw err;
  }
}

export function profileFlags(): Promise<Read<ProfileFlags[]>> {
  return read([], async () => {
    const rows = await getDb()
      .select({
        address: profiles.address,
        xUsername: profiles.xUsername,
        emailConfirmed: sql<boolean>`${profiles.emailVerifiedAt} is not null`,
        emailReminders: profiles.emailReminders,
      })
      .from(profiles);
    return rows.map((r) => ({ ...r, emailConfirmed: Boolean(r.emailConfirmed) }));
  });
}

/** The game wallet each account chose (lib/db/gameWallet), account → wallet, lowercase. */
export function gameWalletRows(): Promise<Read<Map<string, string>>> {
  return read(new Map(), async () => {
    const rows = await getDb().select({ account: gameWallets.account, wallet: gameWallets.wallet }).from(gameWallets);
    return new Map(rows.map((r) => [r.account.toLowerCase(), r.wallet.toLowerCase()]));
  });
}

export function pushBrowserCounts(): Promise<Read<Map<string, number>>> {
  return read(new Map(), async () => {
    const rows = await getDb()
      .select({ address: webPushSubscriptions.address, n: count() })
      .from(webPushSubscriptions)
      .groupBy(webPushSubscriptions.address);
    return new Map(rows.map((r) => [r.address.toLowerCase(), Number(r.n)]));
  });
}

/**
 * Market listings made, per wallet: words and letters for sale (decisions.md #18, #30), plus any old
 * letter swap still on file. Rows, not what can fill now: the boards' routes are the judge of that.
 * A table that isn't there yet (letters, before migration 0017) counts as none.
 *
 * Only orders that offer THIS network's Letters or Words count: the tables have no chain column, and
 * Base Sepolia's rows stay in the same database (the boards leave them out the same way: `ours` in
 * market/wordBoard, `foreign` in market/letterBoard).
 */
export function listingCounts(): Promise<Read<Map<string, number>>> {
  return read(new Map(), async () => {
    const db = getDb();
    const none = (err: unknown) => {
      if (isMissingTable(err)) return [] as { maker: string; n: number }[];
      throw err;
    };
    const lettersAt = maybeAddressOf("letters");
    const wordsAt = maybeAddressOf("words");
    if (!lettersAt || !wordsAt) return new Map<string, number>(); // no suite here: nothing was listed on it
    const offers = (orderJson: AnyPgColumn, token: string) => sql`lower((${orderJson}::json) -> 'offer' -> 0 ->> 'token') = ${token.toLowerCase()}`;
    const [swaps, words, letters] = await Promise.all([
      db.select({ maker: swapOrders.maker, n: count() }).from(swapOrders).where(offers(swapOrders.orderJson, lettersAt)).groupBy(swapOrders.maker).catch(none),
      db.select({ maker: wordListings.maker, n: count() }).from(wordListings).where(offers(wordListings.orderJson, wordsAt)).groupBy(wordListings.maker).catch(none),
      db.select({ maker: letterListings.maker, n: count() }).from(letterListings).where(offers(letterListings.orderJson, lettersAt)).groupBy(letterListings.maker).catch(none),
    ]);
    const out = new Map<string, number>();
    for (const r of [...swaps, ...words, ...letters]) out.set(r.maker.toLowerCase(), (out.get(r.maker.toLowerCase()) ?? 0) + Number(r.n));
    return out;
  });
}

/** Farcaster players the campaign backend knows (by FID), and how many added the mini app. */
export function farcasterUserCounts(): Promise<Read<{ users: number; added: number }>> {
  return read({ users: 0, added: 0 }, async () => {
    const [all] = await getDb().select({ n: count() }).from(users);
    const [added] = await getDb().select({ n: count() }).from(users).where(isNotNull(users.addedMiniAppAt));
    return { users: Number(all?.n ?? 0), added: Number(added?.n ?? 0) };
  });
}

/**
 * Every player's reminder choices (migration 0018): only players who changed something have a row,
 * and only the account, the kinds, and the email cadence are read. Missing before 0018: then nobody
 * has chosen, and everyone gets the defaults.
 */
export function reminderPrefRows(): Promise<Read<{ account: string; kinds: unknown; emailCadence: unknown }[]>> {
  return read([], () =>
    getDb().select({ account: reminderPrefs.account, kinds: reminderPrefs.kinds, emailCadence: reminderPrefs.emailCadence }).from(reminderPrefs),
  );
}

/** The Farcaster ids that added the mini app: the ones the Farcaster pass can notify (as `notifiableFids`). */
export function addedMiniAppFids(): Promise<Read<number[]>> {
  return read([], async () => (await getDb().select({ fid: users.fid }).from(users).where(isNotNull(users.addedMiniAppAt))).map((r) => r.fid));
}

/** Opted-in counts for the Notifications tab: confirmed emails with reminders on, and browsers. */
export function reminderAudience(): Promise<Read<{ emailOptedIn: number; pushBrowsers: number; pushWallets: number }>> {
  return read({ emailOptedIn: 0, pushBrowsers: 0, pushWallets: 0 }, async () => {
    const db = getDb();
    const [email] = await db
      .select({ n: count() })
      .from(profiles)
      .where(sql`${profiles.emailVerifiedAt} is not null and ${profiles.emailReminders}`);
    const [push] = await db
      .select({ n: count(), wallets: sql<number>`count(distinct ${webPushSubscriptions.address})` })
      .from(webPushSubscriptions);
    return { emailOptedIn: Number(email?.n ?? 0), pushBrowsers: Number(push?.n ?? 0), pushWallets: Number(push?.wallets ?? 0) };
  });
}

/**
 * Which tables exist, and the newest migration drizzle recorded as applied (`created_at` there is
 * the journal entry's `when`). Null for the latter when drizzle's own table can't be read.
 */
export async function schemaState(): Promise<{ tables: string[]; appliedThrough: number | null }> {
  const db = getDb();
  const tables = (await db.execute(sql`select table_name from information_schema.tables where table_schema = 'public'`)) as unknown as {
    table_name: string;
  }[];
  let appliedThrough: number | null = null;
  try {
    const r = (await db.execute(sql`select max(created_at) as at from drizzle.__drizzle_migrations`)) as unknown as { at: string | number | null }[];
    appliedThrough = r[0]?.at != null ? Number(r[0].at) : null;
  } catch {
    appliedThrough = null;
  }
  return { tables: tables.map((t) => t.table_name).sort(), appliedThrough };
}
