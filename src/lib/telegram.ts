/**
 * The beta testers' Telegram group and its bot (@lexigotchi_bot).
 *
 * Telegram calls `/api/telegram/webhook` with every update the bot can see. The bot is an
 * ADMINISTRATOR of the beta group, and Telegram sends an administrator every message in the group,
 * whatever its privacy mode. So this module reads only what it acts on: a join (the welcome) and a
 * command typed to the bot (`commandOf`; lib/telegramCommands answers it). Nothing else in a
 * message is read, kept, or logged, and nothing here may start to. One command keeps what was
 * typed after it, because that is what it is for: `/bug` (lib/telegramReports).
 *
 * Dark until all three are set: TELEGRAM_BOT_TOKEN (from @BotFather), TELEGRAM_CHAT_ID (the beta
 * group, "-<id>" for a basic group), and TELEGRAM_WEBHOOK_SECRET (Telegram sends it back in the
 * X-Telegram-Bot-Api-Secret-Token header, so nobody else can drive the bot). The webhook itself is
 * registered by the "Telegram webhook" GitHub workflow.
 */
import { timingSafeEqual } from "node:crypto";
import { isPrelaunch } from "./site";
import { signOf } from "./telegramSigns";

export interface TgUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  username?: string;
}

/** A marked stretch of a message's text. Offsets are UTF-16 code units, as a JS string indexes. */
export interface TgEntity {
  type: string;
  offset: number;
  length: number;
}

export interface TgMessage {
  message_id?: number;
  /** For a group admin who posts anonymously this is Telegram's own stand-in bot, and `sender_chat` is the group. */
  from?: TgUser;
  sender_chat?: { id: number };
  /** `type` is "private" for a chat with one person; a group is "group" or "supergroup". */
  chat: { id: number; type?: string; title?: string };
  text?: string;
  entities?: TgEntity[];
  /** A picture's words, and their entities: a command can be typed under a screenshot. */
  caption?: string;
  caption_entities?: TgEntity[];
  /** A picture, in several sizes, smallest first. */
  photo?: { file_id: string }[];
  new_chat_members?: TgUser[];
  migrate_to_chat_id?: number;
}

export interface TgInlineQuery {
  id: string;
  from: TgUser;
  query: string;
  offset?: string;
  chat_type?: string;
}

export interface TgUpdate {
  update_id?: number;
  message?: TgMessage;
  inline_query?: TgInlineQuery;
}

export interface InlineKeyboardButton {
  text: string;
  url: string;
}

export interface InlineReplyMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

export type InlineQueryResult =
  | {
      type: "article";
      id: string;
      title: string;
      description?: string;
      input_message_content: {
        message_text: string;
        link_preview_options?: {
          is_disabled?: boolean;
          url?: string;
          prefer_large_media?: boolean;
          show_above_text?: boolean;
        };
      };
      reply_markup?: InlineReplyMarkup;
    }
  | {
      type: "photo";
      id: string;
      photo_url: string;
      thumbnail_url: string;
      photo_width?: number;
      photo_height?: number;
      title?: string;
      description?: string;
      caption?: string;
      reply_markup?: InlineReplyMarkup;
    };

/** The bot's @username, without the @: how a command names it in a group ("/status@lexigotchi_bot"). */
export function botUsername(): string {
  return (process.env.TELEGRAM_BOT_USERNAME ?? "lexigotchi_bot").replace(/^@/, "");
}

/**
 * The command a message opens with, or null: "/word CRANE" is `{ name: "word", args: "CRANE" }`.
 *
 * Only a command Telegram itself marked (a `bot_command` entity) at the very start of the text, or
 * of a picture's caption, and never one addressed to another bot ("/status@other_bot"). The name is
 * lowercased; `args` is the rest, trimmed. This is the ONLY reading of a group message's words in
 * the app: a message that opens with no command gives null, and its words go nowhere.
 */
export function commandOf(m: TgMessage | undefined, bot = botUsername()): { name: string; args: string } | null {
  if (!m) return null;
  const [text, entities] = m.text !== undefined ? [m.text, m.entities] : [m.caption ?? "", m.caption_entities];
  const mark = entities?.find((e) => e.type === "bot_command" && e.offset === 0);
  if (!mark || text[0] !== "/") return null;
  const [name, to] = text.slice(1, mark.length).split("@");
  if (!name || (to !== undefined && to.toLowerCase() !== bot.toLowerCase())) return null;
  return { name: name.toLowerCase(), args: text.slice(mark.length).trim() };
}

/**
 * True only where the game may post UNASKED (the group's daily recap and alerts, the game's own X
 * posts, the reveal ping): the production deployment, and nowhere else, and never while the game is
 * closed (lib/site `isPrelaunch`). A local server and a test are not production; and on
 * Vercel a PREVIEW build also runs with NODE_ENV "production" and may hold the same secrets, so
 * where VERCEL_ENV is set it must say "production" too.
 */
export function mayPostUnasked(): boolean {
  return process.env.NODE_ENV === "production" && (process.env.VERCEL_ENV || "production") === "production" && !isPrelaunch();
}

export function telegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID && process.env.TELEGRAM_WEBHOOK_SECRET);
}

/** Telegram's echo of our secret, compared in constant time. */
export function webhookSecretMatches(header: string | null, secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? ""): boolean {
  if (!header || !secret) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** A mention of a member with no @username: their name in the caption, linked to their account. */
export interface TgMention {
  type: "text_mention";
  /** In UTF-16 code units, which is how Telegram counts and how a JS string indexes. */
  offset: number;
  length: number;
  user: { id: number };
}

/** A wallet as a player reads it when it has no name: "0x12ab…cdef". */
export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/**
 * A member's name as plain words, to keep beside something they filed or to show without notifying
 * them: their username WITHOUT the "@" (so writing it never mentions anyone), else their first name,
 * else null. Control characters out, at most 40 characters, never cutting an emoji in half.
 */
export function plainName(u: TgUser | undefined): string | null {
  const raw = (u?.username || firstName(u) || "").replace(/[\u0000-\u001f\u007f]/g, "");
  return raw ? Array.from(raw).slice(0, 40).join("") : null;
}

/**
 * A first name with every "@" taken out: anyone can set their first name to "@someone", and
 * written as typed it would mention (and notify) that other person. A username can't hold one.
 */
function firstName(u: TgUser | undefined): string {
  return (u?.first_name ?? "").replace(/@/g, "").trim();
}

/**
 * A member's name that TAGS them (the welcome, and `/leaderboard` in the group): their @username,
 * which Telegram turns into a mention that notifies them; else (not everyone sets one) their first
 * name, with `mention` (their id) for the caller to make a `text_mention` of it, so it notifies them
 * too and Telegram doesn't read a name like "free-eth.example" as a link; else null. Control
 * characters out, at most 40 characters, never cutting an emoji in half.
 */
export function mentionName(u: TgUser): { text: string; mention?: number } | null {
  const raw = (u.username ? `@${u.username}` : firstName(u)).replace(/[\u0000-\u001f\u007f]/g, "");
  if (!raw) return null;
  const text = Array.from(raw).slice(0, 40).join("");
  return u.username ? { text } : { text, mention: u.id };
}

/**
 * The welcome for an update, or null. Only people (never bots, including this one being added)
 * joining THE beta group get one; one greeting covers several people joining at once: "Ann",
 * "Ann and Bo", "Ann, Bo, and Cy" (Oxford comma, the house style).
 */
export function welcomeFor(update: TgUpdate, chatId: string): { caption: string; mentions: TgMention[] } | null {
  const m = update.message;
  if (!m || String(m.chat.id) !== chatId) return null;
  const people = (m.new_chat_members ?? []).filter((u) => !u.is_bot);
  if (people.length === 0) return null;
  const names = people.flatMap((u) => mentionName(u) ?? []);

  let caption = "HEYOO, ";
  const mentions: TgMention[] = [];
  names.forEach((n, i) => {
    if (i > 0) caption += names.length === 2 ? " and " : i === names.length - 1 ? ", and " : ", ";
    if (n.mention !== undefined) mentions.push({ type: "text_mention", offset: caption.length, length: n.text.length, user: { id: n.mention } });
    caption += n.text;
  });
  if (names.length === 0) caption += "there";
  caption += isPrelaunch()
    ? "! 👋 Welcome to Lexigotchi. The game is paused for maintenance on Base right now. We’ll say so right here as soon as it’s back."
    : "! 👋 Welcome to Lexigotchi. The pinned message has everything you need to get set up, then jump in at lexigotchi.fun/play.";
  return { caption, mentions };
}

/**
 * How many members the beta group has (people and bots, the operator included), for the operator
 * console. Null when the bot isn't configured or Telegram doesn't answer in time. Never logs: the
 * request URL carries the bot token.
 */
export async function chatMemberCount(
  chatId = process.env.TELEGRAM_CHAT_ID ?? "",
  token = process.env.TELEGRAM_BOT_TOKEN ?? "",
): Promise<number | null> {
  if (!chatId || !token) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getChatMemberCount?chat_id=${encodeURIComponent(chatId)}`, {
      signal: AbortSignal.timeout(5_000),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: unknown } | null;
    return data?.ok && typeof data.result === "number" ? data.result : null;
  } catch {
    return null;
  }
}

/**
 * Someone's place in the beta group now, as Telegram tells it: `member` is true, false, or null
 * when Telegram didn't say, and `user` is who they are there now (their @username and first name
 * today, which a stored copy may not be). (The bot is an administrator of the group, which is what
 * makes this read dependable.) Never logs: the request URL carries the bot token.
 */
export async function groupMember(
  userId: number,
  chatId = process.env.TELEGRAM_CHAT_ID ?? "",
  token = process.env.TELEGRAM_BOT_TOKEN ?? "",
): Promise<{ member: boolean | null; user?: TgUser }> {
  if (!chatId || !token) return { member: null };
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent(chatId)}&user_id=${userId}`, {
      signal: AbortSignal.timeout(5_000),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: { status?: string; is_member?: boolean; user?: TgUser } } | null;
    if (!data?.ok || !data.result?.status) return { member: res.status === 400 ? false : null }; // 400: Telegram knows no such member
    const { status, is_member, user } = data.result;
    const member = status === "creator" || status === "administrator" || status === "member" || (status === "restricted" && is_member === true);
    return { member, user: member && user?.id === userId ? user : undefined };
  } catch {
    return { member: null };
  }
}

/**
 * Whether someone is in the beta group now: true, false, or null when Telegram didn't say. For a
 * request that arrives in a private chat with the bot, where anyone on Telegram can type.
 */
export async function inBetaGroup(userId: number, chatId?: string, token?: string): Promise<boolean | null> {
  return (await groupMember(userId, chatId, token)).member;
}

/**
 * A file someone sent the bot (a report's screenshot), by Telegram's id for it: its bytes and
 * type, or null when Telegram no longer has it or doesn't answer. Never logs: both URLs carry the
 * bot token.
 */
export async function telegramFile(fileId: string, token = process.env.TELEGRAM_BOT_TOKEN ?? ""): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  if (!fileId || !token) return null;
  try {
    const meta = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`, { signal: AbortSignal.timeout(5_000) });
    const data = (await meta.json().catch(() => null)) as { ok?: boolean; result?: { file_path?: string } } | null;
    const path = data?.ok ? data.result?.file_path : undefined;
    if (!path) return null;
    const file = await fetch(`https://api.telegram.org/file/bot${token}/${path}`, { signal: AbortSignal.timeout(15_000) });
    if (!file.ok) return null;
    return { bytes: await file.arrayBuffer(), type: /\.png$/i.test(path) ? "image/png" : /\.webp$/i.test(path) ? "image/webp" : "image/jpeg" };
  } catch {
    return null;
  }
}

/** How long a send may take: Telegram answers in well under a second when it answers at all. */
const SEND_TIMEOUT_MS = 10_000;

/** What a send may carry besides its words. */
export interface SendOptions {
  /** Mentions in the text (or the caption) of people with no @username. */
  mentions?: TgMention[];
  /** Stretches of the text to set in bold (UTF-16 offsets): formatting with no parse mode, so nothing in the text can be read as markup. */
  bold?: { offset: number; length: number }[];
  /** Stretches of the text to set as code (UTF-16 offsets): a tap copies one, so it suits an address. */
  code?: { offset: number; length: number }[];
  /** Stretches of the text that link to an address of our own (UTF-16 offsets): a `text_link`, so the address itself is never written. */
  links?: { offset: number; length: number; url: string }[];
  /**
   * Lay the game's icon over the emoji the text opens with (`lib/telegramSigns`). Only for words the
   * bot wrote itself, never for what someone typed.
   */
  sign?: boolean;
  /**
   * The message this one answers. If that message has been deleted by the time we answer, ours is
   * sent anyway, as an ordinary message.
   */
  replyTo?: number;
}

const replyTo = (id: number | undefined) => (id ? { message_id: id, allow_sending_without_reply: true } : undefined);

/**
 * What the operator marked in a message they typed: `**bold**` and `` `code` ``, each on one line. The
 * marks come out of the text and become offsets, so there is still no parse mode, and a mark without
 * its pair stays as typed. Only for the console's own message, never for a player's words.
 */
export function marked(typed: string): { text: string; bold: { offset: number; length: number }[]; code: { offset: number; length: number }[] } {
  const bold: { offset: number; length: number }[] = [];
  const code: { offset: number; length: number }[] = [];
  let text = "";
  let at = 0;
  for (const m of typed.matchAll(/\*\*([^\s*](?:[^*\n]*[^\s*])?)\*\*|`([^`\n]*[^`\s][^`\n]*)`/g)) {
    text += typed.slice(at, m.index);
    const words = m[1] ?? m[2];
    (m[1] !== undefined ? bold : code).push({ offset: text.length, length: words.length });
    text += words;
    at = m.index + m[0].length;
  }
  return { text: text + typed.slice(at), bold, code };
}

/** The entities for a send: the icon over the opening emoji (when asked and `icons`), the bold, the mentions, and the links. */
function entitiesOf(text: string, opts: SendOptions, icons: boolean): object[] {
  return [
    ...(icons && opts.sign ? signOf(text) : []),
    ...(opts.bold ?? []).map((b) => ({ type: "bold", ...b })),
    ...(opts.code ?? []).map((c) => ({ type: "code", ...c })),
    ...(opts.mentions ?? []),
    ...(opts.links ?? []).map((l) => ({ type: "text_link", ...l })),
  ];
}

/**
 * Send with the game's icon, and if Telegram clearly refuses the message, once more without it: an
 * icon must never cost a message (lib/telegramSigns). Never after a timeout or a server error,
 * when the first may have arrived.
 */
async function withIcon(text: string, opts: SendOptions, send: (icons: boolean) => Promise<void>): Promise<void> {
  if (!opts.sign || signOf(text).length === 0) return send(false);
  try {
    await send(true);
  } catch (err) {
    if (!(err instanceof Error && /Bad Request/i.test(err.message))) throw err;
    console.warn("[telegram] refused with the icon, sending without:", err.message);
    await send(false);
  }
}

/** Telegram's answer to a call, or a throw carrying its own description (never the URL: it holds the token). */
async function sent(method: string, res: Response): Promise<void> {
  const data = (await res.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
  if (!data?.ok) throw new Error(`${method}: ${data?.description ?? res.status}`);
}

/**
 * Send `text` to the chat, as typed: no parse mode, so a player's name or a word can't be read as
 * formatting, and no link preview. Throws with Telegram's own description on failure.
 */
export async function sendMessage(
  chatId: string | number,
  text: string,
  opts: SendOptions = {},
  token = process.env.TELEGRAM_BOT_TOKEN ?? "",
): Promise<void> {
  await withIcon(text, opts, async (icons) => {
    const entities = entitiesOf(text, opts, icons);
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        ...(entities.length ? { entities } : {}),
        link_preview_options: { is_disabled: true },
        reply_parameters: replyTo(opts.replyTo),
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    await sent("sendMessage", res);
  });
}

/** Line breaks as a form sends them: each one "\r\n" (the HTML form encoding, which Node's `FormData` follows). */
const asFormSends = (text: string) => text.replace(/\r\n|\r|\n/g, "\r\n");

/**
 * The caption's entities moved onto the caption as the form sends it. Telegram counts entities on
 * the words as they arrive, and a form sends every line break as two characters, so an entity
 * after a line break would land one character early per break: the Mythic post's link sat on
 * "e KUD" of "made KUDZU" (2026-12-03). `entities` are counted on `caption` (UTF-16, like the rest).
 */
function entitiesAsSent(caption: string, entities: object[]): object[] {
  const at = (i: number) => asFormSends(caption.slice(0, i)).length;
  return (entities as { offset: number; length: number }[]).map((e) => {
    const offset = at(e.offset);
    return { ...e, offset, length: at(e.offset + e.length) - offset };
  });
}

/**
 * Send `png` with `caption` to the chat as a photo, with `opts.mentions` (and the bold, the links,
 * and with `sign` the game's icon) as the caption's entities, counted on `caption` as for
 * `sendMessage`: the form's line breaks are accounted for here (`entitiesAsSent`).
 * Throws with Telegram's own description on failure.
 */
export async function sendPhoto(
  chatId: string | number,
  png: Blob,
  caption: string,
  opts: SendOptions = {},
  token = process.env.TELEGRAM_BOT_TOKEN ?? "",
): Promise<void> {
  await withIcon(caption, opts, async (icons) => {
    const form = new FormData();
    form.set("chat_id", String(chatId));
    // Set with its line breaks as the form sends them, so the entities below are counted on what arrives.
    form.set("caption", asFormSends(caption));
    const entities = entitiesAsSent(caption, entitiesOf(caption, opts, icons));
    if (entities.length) form.set("caption_entities", JSON.stringify(entities));
    const reply = replyTo(opts.replyTo);
    if (reply) form.set("reply_parameters", JSON.stringify(reply));
    form.set("photo", png, "card.png");
    const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", body: form, signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
    await sent("sendPhoto", res);
  });
}

/** A poll to send: its question, its answers, and how it is asked. */
export interface PollToSend {
  question: string;
  options: string[];
  /** The group sees who chose what. Anonymous when false. */
  named?: boolean;
  /** A voter may pick more than one answer. */
  multiple?: boolean;
}

// Telegram's limits for a poll (Bot API, sendPoll). The same numbers as the workflows' own check
// (.github/scripts/tester-note.mjs `pollProblem`, which must stay plain JavaScript with nothing
// installed); tests/telegram-broadcast.test.ts holds the two to the same answers.
const POLL_QUESTION_MAX = 300;
const POLL_OPTION_MAX = 100;
const POLL_OPTIONS_MIN = 2;
const POLL_OPTIONS_MAX = 12;
/** The longest message Telegram takes. */
export const MESSAGE_MAX = 4096;

/** Why a poll can't be sent, or null when it can. */
export function pollError(poll: Pick<PollToSend, "question" | "options">): string | null {
  const { question, options } = poll;
  if (!question) return "It has no question.";
  if (question.length > POLL_QUESTION_MAX) return `Its question is ${question.length} characters (Telegram takes ${POLL_QUESTION_MAX}).`;
  if (options.length < POLL_OPTIONS_MIN) return `It needs at least ${POLL_OPTIONS_MIN} answers.`;
  if (options.length > POLL_OPTIONS_MAX) return `It has ${options.length} answers (Telegram takes ${POLL_OPTIONS_MAX}).`;
  if (options.some((o) => !o)) return "One of its answers is empty.";
  if (options.some((o) => o.length > POLL_OPTION_MAX)) return `One of its answers is over ${POLL_OPTION_MAX} characters.`;
  if (new Set(options.map((o) => o.toLowerCase())).size < options.length) return "Two of its answers are the same.";
  return null;
}

/** Send a poll to the chat. Throws with Telegram's own description on failure. */
export async function sendPoll(chatId: string | number, poll: PollToSend, token = process.env.TELEGRAM_BOT_TOKEN ?? ""): Promise<void> {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendPoll`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      question: poll.question,
      options: poll.options.map((text) => ({ text })),
      is_anonymous: !poll.named,
      allows_multiple_answers: Boolean(poll.multiple),
    }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  await sent("sendPoll", res);
}

/**
 * Answer a Telegram inline query (`@lexigotchi_bot <query>`). Results use plain text (no parse mode)
 * and short caching so live availability stays fresh. Throws with Telegram's description on failure.
 */
export async function answerInlineQuery(
  inlineQueryId: string,
  results: readonly InlineQueryResult[],
  opts: { cacheTime?: number; isPersonal?: boolean } = {},
  token = process.env.TELEGRAM_BOT_TOKEN ?? "",
): Promise<void> {
  const res = await fetch(`https://api.telegram.org/bot${token}/answerInlineQuery`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      inline_query_id: inlineQueryId,
      results,
      cache_time: opts.cacheTime ?? 15,
      is_personal: opts.isPersonal ?? false,
    }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  await sent("answerInlineQuery", res);
}
