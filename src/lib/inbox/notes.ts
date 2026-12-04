/**
 * The mailbox's notes (decisions.md #77, part 3): news about a player's things, kept so they can
 * read it in the game. Pure, so the writer, the route, the game, and the tests agree.
 *
 * - **The reminders write them,** as one more channel ("in the game"), for the kinds that are news:
 *   a sale, a payday, a bounty share, the deal alert, and a jackpot win (to one account), and a
 *   set's moments (to everyone). Never sleep or today's letter: the mailbox's To do says those, as
 *   they are now.
 * - **A note follows "What to tell me"** (the owner's rule for every channel: a choice covers them
 *   all). The reminders keep a note only for a player who keeps its kind on; a note to everyone is
 *   left out, when it is read, for a player who turned its kind off.
 * - **Written once,** by the sender's own id for the event. A note without one isn't kept.
 * - **Public facts only.** Reading is unsigned (anyone can ask for any wallet's notes), so a note
 *   says only what anyone could work out from the chain, or what every player is told.
 */
import { REMINDER_KINDS, type ReminderKind } from "@/lib/notify/kinds";
import { SCENE_IDS, type SceneId } from "@/lib/scenes";
import { GIFT, NEWS } from "./gifts";
import type { Notification } from "@/lib/notify/templates";
import { goTarget, type GoKey } from "@/lib/gameLinks";

/** The kinds the mailbox keeps. */
// Never "wish": a wishlist alert names a word on the player's PRIVATE wishlist (decisions.md #92),
// and a note is public (above). It reaches the player on their own channels only.
export const KEPT_KINDS: readonly ReminderKind[] = ["sold", "payday", "bounty", "deal", "jackpot", "sets", "letterpress"];

/** Everyone: a note to every player (a set's moments). */
export const ALL = "all";

/** How far back the mailbox reads, and how many notes at most. */
export const NOTE_DAYS = 30;
export const NOTE_LIMIT = 30;

/** A note as the database keeps it. */
export interface NoteRow {
  /** An account (its first wallet, lowercase), or ALL. */
  audience: string;
  kind: ReminderKind;
  /** The sender's own id for the event: kept once. */
  noteId: string;
  title: string;
  body: string;
  /** Where its tap leads (the reminder's own link), or null. */
  link: string | null;
}

/** The notes to keep from a reminder: one a player, for a kept kind, and only with an event's id. */
export function noteRowsOf(kind: ReminderKind, notes: readonly { account: string; note: Notification }[]): NoteRow[] {
  if (!KEPT_KINDS.includes(kind)) return [];
  return notes.filter((n) => !!n.note.notificationId && !!n.account).map((n) => rowOf(n.account, kind, n.note));
}

/** One note to everyone (a set's moment): its id is the sender's send-once mark. */
export function noteForAll(kind: ReminderKind, id: string, note: Notification): NoteRow | null {
  return KEPT_KINDS.includes(kind) && id ? { ...rowOf(ALL, kind, note), noteId: id } : null;
}

const rowOf = (audience: string, kind: ReminderKind, note: Notification): NoteRow => ({
  audience: audience === ALL ? ALL : audience.toLowerCase(),
  kind,
  noteId: note.notificationId ?? "",
  title: note.title.slice(0, 200),
  body: note.body.slice(0, 1000),
  link: note.targetUrl ?? null,
});

/** A note's kind: a reminder's, a note from the owner ("news"), or a gift (lib/inbox/gifts). */
export type NoteKind = ReminderKind | typeof NEWS | typeof GIFT;
const NOTE_KINDS: readonly string[] = [...REMINDER_KINDS, NEWS, GIFT];
const isReminderKind = (k: string): k is ReminderKind => (REMINDER_KINDS as readonly string[]).includes(k);

/** The face a gift note carries (its `attach`), or null. */
export function faceOf(attach: unknown): SceneId | null {
  const face = (attach as { face?: unknown } | null)?.face;
  return typeof face === "string" && (SCENE_IDS as readonly string[]).includes(face) ? (face as SceneId) : null;
}

/** A note as the game shows it. */
export interface NoteView {
  id: number;
  kind: NoteKind;
  /** A gift's card face, or null. */
  face: SceneId | null;
  title: string;
  body: string;
  /** The place in the game its tap opens (lib/gameLinks), or null. */
  go: GoKey | null;
  /** When it was kept, ISO. */
  at: string;
}

/** The game's place a stored link names: only a known `go` key, never the link's own text. */
export function goOfLink(link: string | null | undefined): GoKey | null {
  if (!link) return null;
  try {
    const go = new URL(link, "https://x.invalid").searchParams.get("go");
    return goTarget(go) ? (go as GoKey) : null;
  } catch {
    return null;
  }
}

/**
 * What a reader is shown, newest first: their own notes, and the notes to everyone of a kind they
 * keep on. `wants` is the reader's choice for a kind (lib/notify/kinds `wantsKind`).
 */
export function notesForReader(
  rows: readonly { id: number; audience: string; kind: string; title: string; body: string; link: string | null; at: Date; attach?: unknown }[],
  wants: (kind: ReminderKind) => boolean,
): NoteView[] {
  return rows
    .filter((r) => NOTE_KINDS.includes(r.kind))
    // a reminder to everyone follows the reader's choice; the owner's own notes and gifts don't have one
    .filter((r) => r.audience !== ALL || !isReminderKind(r.kind) || wants(r.kind))
    .sort((a, b) => b.at.getTime() - a.at.getTime() || b.id - a.id)
    .slice(0, NOTE_LIMIT)
    .map((r) => ({ id: r.id, kind: r.kind as NoteKind, face: r.kind === GIFT ? faceOf(r.attach) : null, title: r.title, body: r.body, go: goOfLink(r.link), at: r.at.toISOString() }));
}

/** An answer from the notes route, read on the game's side: anything else is "couldn't read". */
export function parseNotes(v: unknown): NoteView[] | null {
  const o = v as { ok?: unknown; notes?: unknown } | null;
  if (!o || o.ok !== true || !Array.isArray(o.notes)) return null;
  const out: NoteView[] = [];
  for (const n of o.notes as Record<string, unknown>[]) {
    if (!n || !Number.isInteger(n.id) || typeof n.title !== "string" || typeof n.body !== "string" || typeof n.at !== "string") continue;
    if (!NOTE_KINDS.includes(n.kind as string)) continue;
    const face = n.kind === GIFT ? faceOf({ face: n.face }) : null;
    if (n.kind === GIFT && !face) continue; // a gift with no face it can show is no gift
    out.push({ id: n.id as number, kind: n.kind as NoteKind, face, title: n.title, body: n.body, go: goTarget(n.go as string) ? (n.go as GoKey) : null, at: n.at });
  }
  return out;
}
