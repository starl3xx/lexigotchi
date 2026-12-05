/**
 * The game's own icons in the bot's messages (starl3xx, 2026-12-02: "Heck yeah bot messages with
 * them! Maybe custom emoji/icons from our in-game set?", then "your recommendations are great!").
 *
 * A message the bot writes itself opens with an emoji for its kind: ⏰ for sleepy words, 🏷️ for a
 * sale, 💎 for a Mythic word. Sent with `sign` (`lib/telegram` sendMessage and sendPhoto), the bot
 * lays the game's icon for that kind over it, as a custom emoji from the "Lexigotchi letters" pack.
 * **The plain emoji stays in the text**: Telegram shows it wherever a custom emoji can't be (a
 * phone's notification, a forward by someone without Premium), so no words change and nothing is
 * lost if an icon is ever dropped.
 *
 * - **Only on what the bot writes itself**, never on what someone typed: the console's Broadcast
 *   goes out as typed, and a player's name or word never becomes an icon. Only the emoji the
 *   message OPENS with is ever covered.
 * - **Allowed** because the bot's owner has Telegram Premium (Bot API 9.4: a bot's custom emoji in
 *   what it sends to private chats and groups). Proven 2026-12-02 in the owner's own chat: Telegram
 *   kept one over its own emoji, over another emoji with a variation selector (✉️), and in a
 *   picture's caption. If Telegram ever refuses one, the send is tried again without it, so no
 *   message is lost to an icon.
 * - **The ids** are `config/telegram-emoji.json`, which the pack's upload writes
 *   (`npm run telegram:stickers -- --upload`, `scripts/telegram-stickers.tsx`). An icon with no id
 *   yet leaves the plain emoji.
 *
 * `tests/telegram-signs.test.ts` holds every kind's emoji to this table: each is an icon here or
 * kept plain in `PLAIN`, with its reason.
 */
import pack from "../../config/telegram-emoji.json";

/** The emoji a message opens with → the pack's icon laid over it (the item's file name in the pack). */
export const SIGN_ICONS: Readonly<Record<string, string>> = {
  // a player's own reminders (lib/notify/telegram `TELEGRAM_EMOJI`)
  "⏰": "icon-wake", // sleepy words: the alarm clock is the game's sign for waking them
  "✉️": "icon-pack", // the daily letter, which comes by mail
  "🎉": "icon-pot", // a jackpot win
  "🏷️": "icon-market", // a sale: the Market's tag
  "🎯": "icon-bounty", // a bounty share: the rosette
  "💰": "icon-wordCoin", // payday: the $WORD coin
  "🛒": "icon-stall", // a deal on the Market: the stall
  "📚": "icon-dictionary", // a word set: the Dictionary's book
  "🖨️": "icon-letterpress", // weekend Letterpress: the die stamp
  "💛": "icon-wishOn", // a word on the wishlist is for sale: the wishlist's own heart (decisions.md #122)
  "🔤": "icon-pot", // today's word is out: the jackpot's own reveal (decisions.md #128)
  // the beta group's posts and the bot's answers
  "📅": "icon-pot", // the daily recap, which opens with the day's jackpot draw
  "💎": "icon-tier-Mythic", // a Mythic word: the rarity's own mark
  "🐋": "icon-wordCoin", // a big buy of $WORD
  "🏆": "icon-leaderboard", // /leaderboard: the podium
};

/** A kind's emoji that stays plain, and why. */
export const PLAIN: Readonly<Record<string, string>> = {
  "📈": "$WORD moved up: the arrow says which way at a glance",
  "📉": "$WORD moved down: the arrow says which way at a glance",
};

/** A custom emoji over part of a message (UTF-16 offsets, as Telegram counts and a JS string indexes). */
export interface TgCustomEmoji {
  type: "custom_emoji";
  offset: number;
  length: number;
  custom_emoji_id: string;
}

/**
 * The game's icon over the emoji `text` opens with, if it opens with one of `SIGN_ICONS` and the
 * pack has that icon's id; else nothing. Never anywhere but the start.
 */
export function signOf(text: string, ids: Readonly<Record<string, string | undefined>> = pack.ids): TgCustomEmoji[] {
  for (const [emoji, item] of Object.entries(SIGN_ICONS)) {
    if (!text.startsWith(emoji)) continue;
    const id = ids[item];
    return id ? [{ type: "custom_emoji", offset: 0, length: emoji.length, custom_emoji_id: id }] : [];
  }
  return [];
}
