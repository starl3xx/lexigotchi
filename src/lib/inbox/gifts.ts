/**
 * Sending to every mailbox (decisions.md #77, part 4; the owner, 2026-11-28: "I can send
 * notifications to everyone. For example, one thing that I want to do is send every active player a
 * new free face for their cards"). Pure, so the console, the route, and the tests agree.
 *
 * - **A note only** goes to everyone ("all"): every player sees it for 30 days, a new one too.
 * - **A note with a card face** goes to the ACTIVE players (A-A: a profile that connected to the
 *   game in the last 30 days), taken when it is sent, one a profile. The face is theirs from that
 *   moment (G-A), whether or not they ever open the mail; opening is the ceremony.
 * - **Or to EVERYONE who has ever connected** (`everyone`; the owner, 2026-12-23, of the New Year
 *   face: "we'll send it to any wallet that's connected to the game"): every profile with a wallet
 *   the game ever saw, however long ago it last played, as they are when it is sent.
 * - **Which faces can be given** (GIVABLE_FACES): a gift-only face, always (lib/scenes
 *   GIFT_SCENES: Holidays 2026 is never sold, so nothing can stand beside it); and a face the game
 *   sells (SHOP_SCENES) that the Shop doesn't list now. A listed face is refused: a gift must never
 *   stand beside a Buy, and Outer Space is a limited edition (my reading; the owner's to change).
 *   No other face can be given: the two stock faces are everyone's, and a face that opens by words
 *   is earned. (The Bookshelf could be given while it was the Shop's, until 2026-11-28. A profile
 *   that was given it keeps it: lib/scenes `canUseScene`.)
 * - **Sent once:** the console names each send (`sendId`), and the note's id is made from it, so a
 *   second press of Send, or a retry, keeps nothing twice.
 */
import { GIFT_SCENES, SCENES, SHOP_SCENES, isGiftScene, type SceneId } from "@/lib/scenes";

/** The kinds a note can be besides a reminder's: a note from the owner, and a gift. */
export const NEWS = "news";
export const GIFT = "gift";

/** "Active" is a profile that connected to the game in this many days (A-A). */
export const ACTIVE_DAYS = 30;

export const TITLE_MAX = 60;
export const BODY_MAX = 300;

export interface Mailing {
  sendId: string;
  title: string;
  body: string;
  /** A card face to give, or null for a note only. */
  face: SceneId | null;
  /** With a face: give it to every profile that has ever connected, in place of the active ones. */
  everyone?: true;
}

/** A face as the console offers it: whether it can be given, and if not, why. */
export interface GiftableFace {
  id: SceneId;
  name: string;
  giftable: boolean;
  why: string | null;
}

/**
 * Every face the console can give at all: the gift-only faces first (they are what it is for), then
 * the Shop's. **The one list:** what the console offers (`giftableFaces`), what a send is checked
 * against (`mailingProblem`), and what a checked send keeps (`mailingOf`) all read it. Were
 * `mailingOf` to read a list of its own, a face missing from it would be dropped without a word,
 * and a send with no face is a plain note to EVERYONE: the gift would give nothing.
 */
export const GIVABLE_FACES: readonly SceneId[] = [...GIFT_SCENES, ...SHOP_SCENES];

/** The faces the console offers. `listed`: the faces the Shop lists now (a `shop_items` row). */
export function giftableFaces(listed: ReadonlySet<string>): GiftableFace[] {
  return GIVABLE_FACES.map((id) => {
    const name = SCENES.find((s) => s.id === id)?.name ?? id;
    // A gift-only face is never for sale, whatever a `shop_items` row may name: no item can grant
    // it (lib/shop/scenes `sceneOfItem`), so there is no Buy for a gift to stand beside.
    const onSale = !isGiftScene(id) && listed.has(id);
    return { id, name, giftable: !onSale, why: onSale ? "It is listed in the Shop: a gift must never stand beside a Buy." : null };
  });
}

/** A send's id: what the console names it, kept to letters, digits, and dashes. */
export const isSendId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{8,64}$/.test(v);

/** The mailbox note's id for a send: once per send, whatever presses Send twice. */
export const noteIdOf = (sendId: string): string => `mail-${sendId}`;

/** Whether a note's id is one of the owner's sends (never a reminder's note): only those can be deleted. */
export const isSendNoteId = (v: unknown): v is string => typeof v === "string" && /^mail-[a-z0-9-]{8,64}$/.test(v);

/** A send, as the console lists it to delete. */
export interface SentMailing {
  noteId: string;
  kind: typeof NEWS | typeof GIFT;
  title: string;
  body: string;
  face: SceneId | null;
  /** When it was sent, ISO. */
  at: string;
  /** Who it went to: everyone, or this many profiles. */
  to: "all" | number;
  /** How many of its faces are still given (a gift's); 0 for a note. */
  faces: number;
}

/** What is wrong with a send, in the console's words, or null when it can go. */
export function mailingProblem(m: { sendId?: unknown; title?: unknown; body?: unknown; face?: unknown; everyone?: unknown }, listed: ReadonlySet<string>): string | null {
  if (!isSendId(m.sendId)) return "This send has no id. Reload the tab and try again.";
  const title = typeof m.title === "string" ? m.title.trim() : "";
  const body = typeof m.body === "string" ? m.body.trim() : "";
  if (!title) return "Give it a title.";
  if (title.length > TITLE_MAX) return `The title is ${title.length} characters (${TITLE_MAX} at most).`;
  if (!body) return "Say something under the title.";
  if (body.length > BODY_MAX) return `The note is ${body.length} characters (${BODY_MAX} at most).`;
  // Refused rather than dropped without a word: a send that lost it would go to other people.
  if (m.everyone != null && m.everyone !== true) return "Who gets it isn't clear. Reload the tab and try again.";
  if (m.everyone && m.face == null) return "A note with no face goes to everyone already: choose who gets it only for a face.";
  if (m.face == null) return null;
  const face = giftableFaces(listed).find((f) => f.id === m.face);
  if (!face) return "That isn't a card face the game can give.";
  if (!face.giftable) return face.why;
  return null;
}

/** A send the route has checked: trimmed, with its face or none. */
export function mailingOf(m: { sendId: string; title: string; body: string; face?: unknown; everyone?: unknown }): Mailing {
  return {
    sendId: m.sendId,
    title: m.title.trim(),
    body: m.body.trim(),
    face: (GIVABLE_FACES as readonly string[]).includes(m.face as string) ? (m.face as SceneId) : null,
    ...(m.everyone === true ? { everyone: true as const } : {}),
  };
}
