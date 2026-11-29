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
import { and, eq, gte, sql } from "drizzle-orm";
import { getDb } from "./client";
import { gameNotes, giftFaces, walletSightings } from "./schema";
import { isMissingTable } from "./profiles";
import { loadLinkMapStrict } from "./walletLinks";
import { itemMetadata } from "./shop";
import { currentBuild } from "./gameNotes";
import { NETWORK } from "@/lib/onchain/network";
import { shopAddress } from "@/lib/onchain/addresses";
import { SCENE_IDS, type SceneId } from "@/lib/scenes";
import { ALL } from "@/lib/inbox/notes";
import { ACTIVE_DAYS, GIFT, NEWS, noteIdOf, type Mailing } from "@/lib/inbox/gifts";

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

/** The faces the Shop lists now (a `shop_items` row of kind "scene"): never giftable. Throws on a database error. */
export async function listedFaces(): Promise<Set<string>> {
  const shop = shopAddress();
  if (!shop) return new Set();
  const meta = await itemMetadata(NETWORK.id, shop);
  return new Set([...meta.values()].filter((m) => m.kind === "scene" && m.art).map((m) => m.art as string));
}

/** The faces a profile was given. No table yet: none. Throws on any other database error. */
export async function giftedFacesOf(account: string): Promise<Set<SceneId>> {
  try {
    const rows = await getDb()
      .select({ face: giftFaces.face })
      .from(giftFaces)
      .where(and(eq(giftFaces.chainId, NETWORK.id), eq(giftFaces.account, account.toLowerCase())));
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

/** Send it: a note to everyone, or a note and its face to every active profile, in one transaction. */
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
    const accounts = await activeAccounts();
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
