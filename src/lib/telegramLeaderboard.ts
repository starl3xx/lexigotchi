/**
 * The bot's `/leaderboard` (starl3xx, 2026-11-30: "a /leaderboard command into the bot that tags the
 * people in TG (if it's connected) and uses their player usernames if not"): the game's own boards,
 * top 10, in the beta group or a private chat with the bot.
 *
 *   /leaderboard                 → words, all time (the game's screen opens there too)
 *   /leaderboard letters         → letters, all time
 *   /leaderboard all time wins   → jackpot wins, all time
 *   /leaderboard month words     → words spelled this UTC month
 *
 * - **The boards are the game's**, from the shared world (lib/worldSnapshot `worldSoon`: one row per
 *   player, linked wallets summed, the same numbers as the Leaderboard screen), and so are their
 *   words (lib/boardInfo). Nothing new is read from the chain.
 * - **A player is named by their game name** (their profile's X or Farcaster name, else a short
 *   address), written without an "@": in Telegram that would mention whoever has that username
 *   THERE, who is someone else.
 * - **A player who linked Telegram is TAGGED instead** (decisions.md #91), and only where all of
 *   these hold, because a tag shows which Telegram account plays which profile, and notifies them:
 *   the answer goes to THE beta group (never a private chat, where anyone on Telegram can ask);
 *   the rule the bot's posts share holds (lib/telegramTags: linked, "Tag me on leaderboards and bot
 *   posts" left on, and in the group now); and they weren't pinged by a leaderboard in the last 10
 *   minutes (`TAG_QUIET_S`), since anyone can ask for one. Inside those 10 minutes they show by their Telegram name with no "@", which
 *   notifies nobody; without Redis nobody is pinged. A read that fails is never a yes: no link
 *   table, a failed read of the links or of the choices, or no answer from Telegram, and the
 *   player shows by their game name.
 * - **Unknown is not "nobody":** a world that couldn't be read, or a month's board that couldn't,
 *   says so; only a board the world read as empty says nobody is on it.
 * - Nothing a person typed is written back (an unknown board gets the list of boards).
 */
import { boardInfo, type BoardKey, type BoardScope } from "./boardInfo";
import { fmtWord } from "./wordAmount";
import { mentionName, plainName, shortAddress, type TgMention } from "./telegram";
import { isChainBacked } from "./onchain/gameMode";
import { worldSoon } from "./worldSnapshot";
import { tagStates, type ShownName } from "./telegramTags";
import { getRedis } from "./redis";

export type { ShownName };

/** How many rows an answer shows (the world keeps the full board for /api/leaderboard). */
export const BOARD_TOP = 10;
/** A person is pinged by a leaderboard at most once in this long. */
export const TAG_QUIET_S = 10 * 60;
/** How long the answer waits for a world when none is kept (a scan reads every event since deploy). */
export const WORLD_WAIT_MS = 25_000;

// ── Which board ──────────────────────────────────────────────────────────────────────────────────

const BOARD_WORDS: Record<string, BoardKey> = {
  words: "words",
  word: "words",
  letters: "letters",
  letter: "letters",
  uppercase: "raised",
  upper: "raised",
  caps: "raised",
  capitals: "raised",
  raised: "raised",
  wins: "wins",
  win: "wins",
  jackpot: "wins",
  jackpots: "wins",
};
const SCOPE_WORDS: Record<string, BoardScope> = { month: "month", monthly: "month", all: "all", alltime: "all", ever: "all", overall: "all" };
/** Words that may sit around a board's name and change nothing: "this month", "all time", "the top". */
const FILLER = new Set(["this", "time", "the", "top", "board", "leaderboard", "for", "of"]);

/**
 * The board a `/leaderboard` asks for: words in any order, any case ("all-time" is "all time").
 * Words and all time unless it says otherwise. Not ok for a word it doesn't know, or two boards or
 * two times at once.
 */
export function parseBoardArgs(args: string): { ok: true; board: BoardKey; scope: BoardScope } | { ok: false } {
  let board: BoardKey | undefined;
  let scope: BoardScope | undefined;
  for (const word of args.toLowerCase().replace(/[-_,.:;!?]/g, " ").split(/\s+/).filter(Boolean)) {
    const b = BOARD_WORDS[word];
    const s = SCOPE_WORDS[word];
    if (b) {
      if (board && board !== b) return { ok: false };
      board = b;
    } else if (s) {
      if (scope && scope !== s) return { ok: false };
      scope = s;
    } else if (!FILLER.has(word)) return { ok: false };
  }
  return { ok: true, board: board ?? "words", scope: scope ?? "all" };
}

export const BOARD_USAGE = "I keep four boards: words, letters, uppercase, and wins, for all time or this month. Like this: /leaderboard month letters";

// ── The words ────────────────────────────────────────────────────────────────────────────────────

export interface ShownRow {
  name: ShownName;
  value: number;
  /** Wins only: the $WORD those wins paid. */
  amount?: number;
}

/** A player's game name: their profile's X or Farcaster name, never with an "@", else their short address. */
export function gameName(address: string, face?: { username?: string | null } | null): string {
  const raw = (face?.username ?? "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/@/g, "").trim();
  return raw ? Array.from(raw).slice(0, 40).join("") : shortAddress(address);
}

/**
 * The answer's words, with the heading in bold and each tag at its place (UTF-16 offsets, as a JS
 * string counts and Telegram does). Pure.
 */
export function boardText(p: {
  board: BoardKey;
  scope: BoardScope;
  monthLabel?: string;
  rows: readonly ShownRow[];
  /** Total ranked players on this board. When greater than `rows.length`, a compact footer count is shown. */
  total?: number;
}): {
  text: string;
  mentions: TgMention[];
  bold: { offset: number; length: number }[];
} {
  const info = boardInfo(p.board);
  const month = p.scope === "month";
  const heading = `🏆 ${info.label}, ${month ? "this month" : "all time"}`;
  let text = `${heading}\n${month ? `${info.blurbMonth(p.monthLabel ?? "this month")} Resets on the 1st (UTC).` : info.blurbAll}\n\n`;
  const mentions: TgMention[] = [];
  if (p.rows.length === 0) text += month ? "Nobody’s on this month’s board yet. You could be first." : "Nobody’s on this board yet. You could be first.";
  p.rows.forEach((r, i) => {
    text += `${i > 0 ? "\n" : ""}${i + 1}. `;
    if (r.name.mention !== undefined) mentions.push({ type: "text_mention", offset: text.length, length: r.name.text.length, user: { id: r.name.mention } });
    text += `${r.name.text}: ${r.value.toLocaleString("en-US")} ${info.unit(r.value)}`;
    if (p.board === "wins" && r.amount) text += ` (${fmtWord(r.amount)} $WORD)`;
  });
  if (p.rows.length > 0 && p.total !== undefined && p.total > p.rows.length) {
    text += `\n\nTop ${p.rows.length} of ${p.total.toLocaleString("en-US")} players.`;
  }
  text += "\n\nMore: /leaderboard words, letters, uppercase, or wins, and add month for this month’s.";
  return { text, mentions, bold: [{ offset: 0, length: heading.length }] };
}

// ── The reads ────────────────────────────────────────────────────────────────────────────────────

/** True when this person may be pinged now, and marks it: at most once in `TAG_QUIET_S`. No Redis, or a failed write, is no. */
async function mayPing(telegramId: number): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;
  try {
    return (await redis.set(`tg:board-tag:${telegramId}`, 1, { nx: true, ex: TAG_QUIET_S })) !== null;
  } catch {
    return false;
  }
}

/**
 * Each row's name, in order: a tag, a Telegram name that pings nobody, or the game name (the rules
 * are in the header). Never throws: any read that fails leaves its rows at their game names.
 *
 * In the group it logs one line of COUNTS (never a name, an address, or an id), because a row can
 * fall back to its game name for six reasons, and the first real answers are the proof of tags.
 */
export async function namesFor(
  addresses: readonly string[],
  profiles: Record<string, { username?: string | null } | undefined>,
  inGroup: boolean,
): Promise<ShownName[]> {
  const plain = addresses.map((a) => ({ text: gameName(a, profiles[a] ?? profiles[a.toLowerCase()]) }));
  if (!inGroup || addresses.length === 0) return plain;
  const say = (what: string) => console.log(`[telegram] /leaderboard in the group: ${addresses.length} rows, ${what}`);
  // The rule (lib/telegramTags): linked, tags left on, and in the group now.
  const read = await tagStates(addresses);
  if (!read.ok) {
    say(read.why === "links" ? "the links couldn’t be read: nobody tagged" : `${read.linked} linked, but who turned tags off couldn’t be read: nobody tagged`);
    return plain;
  }
  if (read.linked === 0) {
    say("none linked Telegram");
    return plain;
  }
  const count = { off: 0, away: 0, quiet: 0, tagged: 0 };
  const names = await Promise.all(
    read.each.map(async (state, i): Promise<ShownName> => {
      if (state === "unlinked") return plain[i];
      if (state === "off") {
        count.off++;
        return plain[i];
      }
      const quiet = state === "away" ? null : plainName(state.user);
      if (state === "away" || !quiet) {
        count.away++;
        return plain[i];
      }
      if (await mayPing(state.id)) {
        const tag = mentionName(state.user);
        if (tag) {
          count.tagged++;
          return tag;
        }
      }
      count.quiet++;
      return { text: quiet };
    }),
  );
  say(
    `${read.linked} linked: ${count.tagged} tagged, ${count.quiet} named without a ping (pinged in the last 10 minutes${getRedis() ? "" : ", or no Redis"}), ${count.off} turned tags off, ${count.away} not in the group or unread`,
  );
  return names;
}

/** The answer to `/leaderboard <args>`. `inGroup`: it goes to the beta group, the one place it may tag anyone. Never throws. */
export async function answerLeaderboard(
  args: string,
  where: { inGroup: boolean },
): Promise<{ text: string; mentions?: TgMention[]; bold?: { offset: number; length: number }[] }> {
  const pick = parseBoardArgs(args);
  if (!pick.ok) return { text: BOARD_USAGE };
  if (!isChainBacked()) return { text: "The leaderboard opens when the game is onchain. This is practice mode." };
  // A kept world up to a quarter of an hour old comes at once (and a new one is started); with none
  // kept, the answer waits for a scan, but not past WORLD_WAIT_MS.
  const world = await worldSoon(WORLD_WAIT_MS).catch(() => null);
  const body = world?.body;
  if (!body?.boards) return { text: "I can’t read the leaderboard right now. Try again in a minute." };
  const rows = pick.scope === "month" ? body.monthlyBoards?.[pick.board] : body.boards[pick.board];
  if (!rows) return { text: "I can’t read this month’s board right now. Try again in a minute." };
  const total =
    pick.scope === "month"
      ? (world?.allMonthlyBoards?.[pick.board]?.length ?? body.monthlyBoardTotals?.[pick.board] ?? rows.length)
      : (world?.allBoards?.[pick.board]?.length ?? body.boardTotals?.[pick.board] ?? rows.length);
  const top = rows.slice(0, BOARD_TOP);
  const names = await namesFor(
    top.map((r) => r.address),
    body.profiles ?? {},
    where.inGroup,
  );
  const reply = boardText({
    board: pick.board,
    scope: pick.scope,
    monthLabel: body.monthLabel,
    rows: top.map((r, i) => ({ name: names[i], value: r.value, amount: r.amount })),
    total,
  });
  return reply.mentions.length ? reply : { text: reply.text, bold: reply.bold };
}
