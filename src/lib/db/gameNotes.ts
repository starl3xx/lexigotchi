/**
 * The mailbox's notes in the database (`game_notes`, migration 0024; decisions.md #77, part 3).
 * The rules are lib/inbox/notes.ts; this file only keeps and reads.
 *
 * - **Keeping never fails its caller** (a reminder pass, a keeper job): an error is logged by its
 *   code and counted as nothing kept. No table (the migration hasn't run) keeps nothing, quietly.
 * - **Reading says when it couldn't:** "missing" (no table: nothing was ever kept, a true empty)
 *   is not `null` (the read failed: the game says it couldn't read the notes, never "no notes").
 * - **By build** (`currentBuild`): the network, and the Words contract, which a redeploy changes.
 */
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb } from "./client";
import { gameNotes } from "./schema";
import { isMissingTable } from "./profiles";
import { NETWORK } from "@/lib/onchain/network";
import { maybeAddressOf } from "@/lib/onchain/addresses";
import { NOTE_DAYS, NOTE_LIMIT, type NoteRow } from "@/lib/inbox/notes";

export interface Build {
  chainId: number;
  build: string;
}

/** The deployment notes are about now: the network and its Words contract ("none" before a deploy). */
export function currentBuild(): Build {
  return { chainId: NETWORK.id, build: maybeAddressOf("words")?.toLowerCase() ?? "none" };
}

const codeOf = (err: unknown): string => String((err as { code?: string; cause?: { code?: string } })?.code ?? (err as { cause?: { code?: string } })?.cause?.code ?? "unknown");

/** Keep notes, once each. The audiences of the notes newly kept; none when none could be. Never throws. */
export async function keepNotes(rows: readonly NoteRow[], where: Build = currentBuild()): Promise<string[]> {
  if (rows.length === 0 || !process.env.DATABASE_URL) return [];
  try {
    const kept = await getDb()
      .insert(gameNotes)
      .values(rows.map((r) => ({ ...where, audience: r.audience, kind: r.kind, noteId: r.noteId, title: r.title, body: r.body, link: r.link })))
      .onConflictDoNothing()
      .returning({ audience: gameNotes.audience });
    return kept.map((k) => k.audience);
  } catch (err) {
    if (!isMissingTable(err)) console.error("[inbox] couldn't keep notes:", codeOf(err));
    return [];
  }
}

export interface StoredNote {
  id: number;
  audience: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  at: Date;
  /** What it carries (a gift's face), or null. */
  attach: unknown;
}

/**
 * The notes of these audiences (an account, and "all"), newest first, from the last NOTE_DAYS.
 * "missing": no table yet. null: the read failed.
 */
export async function readNotes(audiences: readonly string[], where: Build = currentBuild()): Promise<StoredNote[] | "missing" | null> {
  try {
    return await getDb()
      .select({ id: gameNotes.id, audience: gameNotes.audience, kind: gameNotes.kind, title: gameNotes.title, body: gameNotes.body, link: gameNotes.link, at: gameNotes.at, attach: gameNotes.attach })
      .from(gameNotes)
      .where(
        and(
          eq(gameNotes.chainId, where.chainId),
          eq(gameNotes.build, where.build),
          inArray(gameNotes.audience, audiences.map((a) => a.toLowerCase())),
          // the database's own clock, never a JS Date (a Date parameter shifts by the server's offset: lib/db/reminderMarks)
          gte(gameNotes.at, sql`now() - make_interval(days => ${NOTE_DAYS})`),
        ),
      )
      .orderBy(desc(gameNotes.at), desc(gameNotes.id))
      .limit(NOTE_LIMIT * 2); // the reader's choices may leave some of everyone's out
  } catch (err) {
    if (isMissingTable(err)) return "missing";
    console.error("[inbox] couldn't read notes:", codeOf(err));
    return null;
  }
}
