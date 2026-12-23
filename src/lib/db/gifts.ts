/**
 * Sending to every mailbox, and the faces given as gifts (decisions.md #77, part 4; tables
 * `game_notes` and `gift_faces`, migrations 0024 and 0025). The rules are lib/inbox/gifts.ts.
 *
 * - **Active** (A-A) is a profile with a wallet the game saw in the last 30 days
 *   (`wallet_sightings.last_seen_at`). Sightings are UNSIGNED (a page posts them; the Players tab
 *   calls the count unverified), so a wallet could be "seen" without its owner: the worst that
 *   gives is a free face to a wallet that asked for nothing. Wallets are grouped by profile with
 *   the STRICT link read: one gift a profile, and a send that can't read the links sends nothing.
 * - **A send is one transaction:** every note and every face, or none of them. Each is kept once
 *   (the note by the send's id, the face by profile and face), so a retry adds nothing.
 * - **A face's owner** is asked here as well as in the wardrobe (lib/shop/owned `facesOf`). A
 *   database error throws there, as the wardrobe's does: the caller must not guess.
 */
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb } from "./client";
import { gameNotes, giftFaces, profiles, walletLinks, walletSightings } from "./schema";
import { isMissingTable } from "./profiles";
import { loadLinkMapStrict } from "./walletLinks";
import { itemMetadata } from "./shop";
import { currentBuild } from "./gameNotes";
import { NETWORK } from "@/lib/onchain/network";
import { shopAddress } from "@/lib/onchain/addresses";
import { SCENE_IDS, type SceneId } from "@/lib/scenes";
import { ALL } from "@/lib/inbox/notes";
import { ACTIVE_DAYS, GIFT, NEWS, isSendNoteId, noteIdOf, type Mailing, type SentMailing } from "@/lib/inbox/gifts";
import { faceOf } from "@/lib/inbox/notes";

/** The profiles active in the last `days` (their accounts, lowercase, sorted). Throws on a database error. */
export async function activeAccounts(days = ACTIVE_DAYS): Promise<string[]> {
  const rows = await getDb()
    .select({ address: walletSightings.address })
    .from(walletSightings)
    // the database's own clock, never a JS Date (lib/db/reminderMarks)
    .where(gte(walletSightings.lastSeenAt, sql`now() - make_interval(days => ${days})`));
  if (rows.length === 0) return [];
  const links = await loadLinkMapStrict();
  return [...new Set(rows.map((r) => links.accountOf(r.address.toLowerCase())))].sort();
}

/**
 * Every profile that has ever connected: one with a wallet the game saw, or a profile row (sightings
 * began after profiles did, so a row can stand with no sighting). Their accounts, lowercase, sorted,
 * one a profile. Throws on a database error: never "nobody".
 */
export async function everyAccount(): Promise<string[]> {
  const [seen, made] = await Promise.all([
    getDb().select({ address: walletSightings.address }).from(walletSightings),
    getDb().select({ address: profiles.address }).from(profiles),
  ]);
  if (seen.length + made.length === 0) return [];
  const links = await loadLinkMapStrict();
  return [...new Set([...seen, ...made].map((r) => links.accountOf(r.address.toLowerCase())))].sort();
}

/** The faces the Shop lists now (a `shop_items` row of kind "scene"): never giftable. Throws on a database error. */
export async function listedFaces(): Promise<Set<string>> {
  const shop = shopAddress();
  if (!shop) return new Set();
  const meta = await itemMetadata(NETWORK.id, shop);
  return new Set([...meta.values()].filter((m) => m.kind === "scene" && m.art).map((m) => m.art as string));
}

/**
 * The accounts of these wallets, strictly: a wallet with no link is its own account, and a failed
 * read THROWS (never "each wallet is its own", which would look a linked wallet's gifts up in the
 * wrong place and answer "none": Bugbot on #376). No link table yet: each wallet is its own.
 */
export async function accountsOfStrict(wallets: readonly string[]): Promise<string[]> {
  const lower = wallets.map((w) => w.toLowerCase());
  if (lower.length === 0) return [];
  try {
    const rows = await getDb().select({ address: walletLinks.address, account: walletLinks.account }).from(walletLinks).where(inArray(walletLinks.address, lower));
    const of = new Map(rows.map((r) => [r.address, r.account]));
    return [...new Set(lower.map((w) => of.get(w) ?? w))];
  } catch (err) {
    if (isMissingTable(err)) return [...new Set(lower)];
    throw err;
  }
}

/**
 * The faces given to a profile: its account's, and every one of its wallets', because a gift is
 * kept under the account a wallet had WHEN it was sent, and a wallet that joins a profile later
 * brings its gift with it (Bugbot on #376), as a Shop purchase found by wallet does. No table
 * yet: none. Throws on any other database error.
 */
export async function giftedFacesOf(accountAndWallets: readonly string[]): Promise<Set<SceneId>> {
  const keys = [...new Set(accountAndWallets.map((a) => a.toLowerCase()))];
  if (keys.length === 0) return new Set();
  try {
    const rows = await getDb()
      .select({ face: giftFaces.face })
      .from(giftFaces)
      .where(and(eq(giftFaces.chainId, NETWORK.id), inArray(giftFaces.account, keys)));
    return new Set(rows.map((r) => r.face).filter((f): f is SceneId => (SCENE_IDS as readonly string[]).includes(f)));
  } catch (err) {
    if (isMissingTable(err)) return new Set();
    throw err;
  }
}

export interface SendResult {
  /** Who it went to: everyone, or this many profiles. */
  to: "all" | number;
  /** Notes and faces newly kept (a retry of the same send keeps none). */
  notes: number;
  faces: number;
}

/** The tables aren't there yet: the migrations are owed. */
export class MailboxNotReady extends Error {
  constructor() {
    super("not_ready");
    this.name = "MailboxNotReady";
  }
}

const CHUNK = 500;

/** Send it: a note to everyone, or a note and its face to every active profile (or, with `everyone`, every one that ever connected), in one transaction. */
export async function sendToMailboxes(m: Mailing): Promise<SendResult> {
  const build = currentBuild();
  const noteId = noteIdOf(m.sendId);
  try {
    if (!m.face) {
      const kept = await getDb()
        .insert(gameNotes)
        .values({ ...build, audience: ALL, kind: NEWS, noteId, title: m.title, body: m.body, link: null })
        .onConflictDoNothing()
        .returning({ id: gameNotes.id });
      return { to: "all", notes: kept.length, faces: 0 };
    }
    const face = m.face;
    const accounts = m.everyone ? await everyAccount() : await activeAccounts();
    let notes = 0;
    let faces = 0;
    await getDb().transaction(async (tx) => {
      for (let i = 0; i < accounts.length; i += CHUNK) {
        const part = accounts.slice(i, i + CHUNK);
        notes += (
          await tx
            .insert(gameNotes)
            .values(part.map((account) => ({ ...build, audience: account, kind: GIFT, noteId, title: m.title, body: m.body, link: null, attach: { face } })))
            .onConflictDoNothing()
            .returning({ id: gameNotes.id })
        ).length;
        faces += (
          await tx
            .insert(giftFaces)
            .values(part.map((account) => ({ chainId: NETWORK.id, account, face, noteId })))
            .onConflictDoNothing()
            .returning({ account: giftFaces.account })
        ).length;
      }
    });
    return { to: accounts.length, notes, faces };
  } catch (err) {
    if (isMissingTable(err)) throw new MailboxNotReady();
    throw err;
  }
}

/**
 * The owner's sends on this build, newest first: one line per send (a gift's many notes are one
 * send), how many it went to, and how many of its faces are still given. For the console to delete
 * one. No table yet: none. Throws on any other database error.
 */
export async function sentMailings(limit = 50): Promise<SentMailing[]> {
  const where = currentBuild();
  try {
    const rows = await getDb()
      .select({
        noteId: gameNotes.noteId,
        kind: sql<string>`min(${gameNotes.kind})`,
        title: sql<string>`min(${gameNotes.title})`,
        body: sql<string>`min(${gameNotes.body})`,
        attach: sql<unknown>`(array_agg(${gameNotes.attach}))[1]`,
        at: sql<Date>`min(${gameNotes.at})`,
        audience: sql<string>`min(${gameNotes.audience})`,
        notes: sql<number>`count(*)::int`,
      })
      .from(gameNotes)
      .where(and(eq(gameNotes.chainId, where.chainId), eq(gameNotes.build, where.build), inArray(gameNotes.kind, [NEWS, GIFT])))
      .groupBy(gameNotes.noteId)
      .orderBy(desc(sql`min(${gameNotes.at})`))
      .limit(limit);
    const gifts = rows.filter((r) => r.kind === GIFT).map((r) => r.noteId);
    const faces = new Map<string, number>();
    if (gifts.length) {
      const counted = await getDb()
        .select({ noteId: giftFaces.noteId, n: sql<number>`count(*)::int` })
        .from(giftFaces)
        .where(and(eq(giftFaces.chainId, where.chainId), inArray(giftFaces.noteId, gifts)))
        .groupBy(giftFaces.noteId);
      for (const c of counted) faces.set(c.noteId, c.n);
    }
    return rows
      .filter((r) => isSendNoteId(r.noteId))
      .map((r) => ({
        noteId: r.noteId,
        kind: r.kind === GIFT ? GIFT : NEWS,
        title: r.title,
        body: r.body,
        face: r.kind === GIFT ? faceOf(r.attach) : null,
        at: new Date(r.at).toISOString(),
        to: r.audience === ALL ? "all" : r.notes,
        faces: faces.get(r.noteId) ?? 0,
      }));
  } catch (err) {
    if (isMissingTable(err)) return [];
    throw err;
  }
}

export interface DeleteResult {
  /** Notes taken out of mailboxes (a gift's, one a profile). */
  notes: number;
  /** Faces taken back (only when asked). */
  faces: number;
}

/**
 * Delete one of the owner's sends: its notes leave every mailbox (each game drops it at its next
 * read, within five minutes). A gift's faces stay given unless `takeBack` (a typo in the words is
 * no reason to take a face back; the wrong face is). Only a send's own id (`mail-…`) and its own
 * kinds: a reminder's note can never be deleted here. One transaction.
 */
export async function deleteMailing(noteId: string, opts: { takeBack: boolean }): Promise<DeleteResult> {
  if (!isSendNoteId(noteId)) throw new Error("not_a_send");
  const where = currentBuild();
  try {
    return await getDb().transaction(async (tx) => {
      const notes = await tx
        .delete(gameNotes)
        .where(and(eq(gameNotes.chainId, where.chainId), eq(gameNotes.build, where.build), eq(gameNotes.noteId, noteId), inArray(gameNotes.kind, [NEWS, GIFT])))
        .returning({ id: gameNotes.id });
      const faces = opts.takeBack
        ? await tx.delete(giftFaces).where(and(eq(giftFaces.chainId, where.chainId), eq(giftFaces.noteId, noteId))).returning({ account: giftFaces.account })
        : [];
      return { notes: notes.length, faces: faces.length };
    });
  } catch (err) {
    if (isMissingTable(err)) throw new MailboxNotReady();
    throw err;
  }
}
