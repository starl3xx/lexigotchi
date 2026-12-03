/**
 * Who the bot may TAG in the game's Telegram group (decisions.md #91, and #116 for its posts): the
 * one rule the bot's `/leaderboard` (lib/telegramLeaderboard) and its Mythic-word post
 * (/api/cron/telegram-alerts) both follow, because a tag shows the group which Telegram account
 * plays which profile, and notifies them. A player may be tagged only where ALL of these hold:
 * - their account linked Telegram (lib/db/telegramLinks);
 * - they left "Tag me on leaderboards and bot posts" on in their profile (lib/notify/kinds
 *   `TELEGRAM_TAG_KEY`; on unless turned off);
 * - Telegram says they are in the group now (`groupMember`, which also gives their name there today).
 * The post must go to THE beta group (never a private chat, where anyone on Telegram can ask): each
 * caller checks that itself. **A read that fails is never a yes:** links or choices that can't be
 * read tag nobody, and no answer from Telegram leaves that player untagged.
 *
 * How often one person may be pinged is the caller's: a `/leaderboard` anyone can ask for pings a
 * person at most once in ten minutes, and a Mythic post, which comes once per claim of a word the
 * player made, has no limit of its own.
 */
import { groupMember, type TgUser } from "./telegram";
import { accountsOf } from "./db/walletLinks";
import { telegramChats } from "./db/telegramLinks";
import { telegramTagsOff } from "./db/reminderPrefs";

/** A player's name as a post writes it: plain words, or with `mention` (a Telegram id) a tag of them. */
export interface ShownName {
  text: string;
  mention?: number;
}

/** How long the database's reads may take before the post goes without tags. */
export const TAG_DB_WAIT_MS = 5_000;

/** One player, as the rule sees them: not linked, turned tags off, not in the group (or unread), or in it now. */
export type TagState = "unlinked" | "off" | "away" | { id: number; user: TgUser };

/** The rule's reads for several players at once, or why nobody may be tagged. */
export type TagRead = { ok: false; why: "links" | "choices"; linked: number } | { ok: true; linked: number; each: TagState[] };

/** A read that answers within `ms`, or null when it fails or is late. */
export function within<T>(read: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([read.catch(() => null), late]).finally(() => clearTimeout(timer));
}

/**
 * What the rule allows for each of these players (wallet addresses), in order. Never throws: links
 * or choices that can't be read come back as `ok: false` (tag nobody), and a player Telegram didn't
 * answer for as "away". Telegram is asked only about the linked players who left tags on.
 *
 * The link and the switch are both kept by the profile's ACCOUNT (its first wallet), so each wallet
 * is read as its account first: a claim names whichever wallet of the profile made it. A wallet
 * whose account can't be read is read as itself, which can only fail to find a link: both reads
 * use the same key, so a switch turned off is never missed.
 */
export async function tagStates(addresses: readonly string[], ms = TAG_DB_WAIT_MS): Promise<TagRead> {
  if (addresses.length === 0) return { ok: true, linked: 0, each: [] };
  const owners = (await within(accountsOf(addresses), ms)) ?? new Map<string, string>();
  const accounts = addresses.map((a) => owners.get(a.toLowerCase()) ?? a.toLowerCase());
  const chats = await within(telegramChats(accounts), ms);
  if (!chats) return { ok: false, why: "links", linked: 0 };
  if (chats.size === 0) return { ok: true, linked: 0, each: addresses.map(() => "unlinked") };
  const off = await within(telegramTagsOff([...chats.keys()]).then((s) => ({ s })), ms);
  // Unread choices: someone may have turned tags off, so nobody is tagged.
  if (!off || off.s === null) return { ok: false, why: "choices", linked: chats.size };
  const tagsOff = off.s;
  const each = await Promise.all(
    accounts.map(async (account): Promise<TagState> => {
      const id = chats.get(account);
      if (id === undefined) return "unlinked";
      if (tagsOff.has(account)) return "off";
      const { member, user } = await groupMember(id);
      return member === true && user ? { id, user } : "away";
    }),
  );
  return { ok: true, linked: chats.size, each };
}
