import { NextResponse } from "next/server";
import { mayPostUnasked, sendMessage, telegramConfigured } from "@/lib/telegram";
import { readValue, swapValue } from "@/lib/db/appValues";
import { claimMark, releaseMark } from "@/lib/db/reminderMarks";
import { wordAlertSettingsOf, type WordAlertSettings } from "@/lib/telegramWordSettings";
import {
  BUYS_KEY,
  SETTINGS_KEY,
  WATCH_KEY,
  buyPost,
  buysCursorOf,
  buysOf,
  moveOf,
  movePost,
  postsInDay,
  readBuyWindow,
  readPackCost,
  readPoolSwaps,
  readWordNow,
  readWordUsdAgo,
  testnetGame,
  watchOf,
  type WordWatch,
} from "@/lib/telegramWord";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// A handful of reads on two chains and a few sends.
export const maxDuration = 60;

const pct = (c: number | null) => (c === null ? "unread" : `${c >= 0 ? "+" : ""}${(c * 100).toFixed(1)}%`);
/** Telegram's own "no": nothing was posted. After anything else (a timeout) the post may be in the group. */
const refused = (why: string) => /Bad Request|Forbidden|Unauthorized|Too Many Requests/i.test(why);
const DAY_S = 24 * 60 * 60;

/** What one part of the run did, and the status it asks the route to answer with. */
type Part = { status: number; body: Record<string, unknown> };
const part = (body: Record<string, unknown>, status = 200): Part => ({ status, body: { ok: status < 400, ...body } });

/**
 * GET: the beta group's two $WORD posts (lib/telegramWord.ts says the rules), run by vercel.json
 * every five minutes with the settings the operator keeps in the console's Broadcast tab
 * (`/api/admin/telegram/word`): a post when $WORD MOVES, and a post when someone makes a BIG BUY.
 *
 * Both post to real people, unasked, so both carry the daily recap's guards:
 * - **The production deployment only** (lib/telegram `mayPostUnasked`).
 * - **Nothing without the settings.** No table (migration 0026 hasn't run) or a failed read is
 *   silence: the operator may have turned it off. So the migration is the switch that starts it.
 * - **Once per move:** the new watch is SWAPPED in (`swapValue`, on the row's write count) before
 *   the send, so of two runs that see the same move, one posts. **Once per buy:** a send-once mark
 *   per transaction in `reminder_marks`, claimed before the send.
 * - A send Telegram clearly refuses gives the claim back (the old watch; the buy's mark, and the
 *   pool is read again from that buy); after a timeout the post may be in the group, so it stays.
 * - **Every run logs what it measured,** posted or not: a quiet group must be told apart from a
 *   broken read in the log.
 *
 * Auth: Vercel sends `Authorization: Bearer ${CRON_SECRET}`; fails closed in production without it.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (req.headers.get("authorization") !== `Bearer ${secret}`) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    console.error("[cron/telegram-word] CRON_SECRET not set: refusing in production");
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 401 });
  }

  const skip = (skipped: string) => NextResponse.json({ ok: true, skipped });
  if (!mayPostUnasked()) return skip("not_production");
  if (!telegramConfigured()) return skip("telegram_not_configured");

  const stored = await readValue(SETTINGS_KEY);
  if (!stored.ok) {
    if (!stored.missing) console.error("[cron/telegram-word] the settings couldn’t be read: nothing is posted");
    return skip(stored.missing ? "no_table" : "settings_unread");
  }
  const settings = wordAlertSettingsOf(stored.value);
  if (!settings.moves && !settings.bigBuys) return skip("off");

  const nowS = Math.floor(Date.now() / 1000);
  const word = await readWordNow(nowS);
  if (!word) {
    console.error("[cron/telegram-word] $WORD couldn’t be read now");
    return NextResponse.json({ ok: false, error: "unread" }, { status: 503 });
  }

  const moves = settings.moves ? await runMoves(settings, nowS, word.usd) : part({ skipped: "off" });
  const buys = settings.bigBuys ? await runBuys(settings, nowS, word.ethUsd) : part({ skipped: "off" });
  const status = Math.max(moves.status, buys.status);
  return NextResponse.json({ ok: status < 400, moves: moves.body, buys: buys.body }, { status });
}

/** The move post: due when $WORD has moved the set percent from the last post's watch, and held. */
async function runMoves(settings: WordAlertSettings, nowS: number, usd: number): Promise<Part> {
  const kept = await readValue(WATCH_KEY);
  if (!kept.ok) return part({ skipped: kept.missing ? "no_table" : "watch_unread" });

  const watch = watchOf(kept.value);
  if (!watch) {
    // A first run: start watching from here. Nothing is posted about a move nobody measured.
    const started: WordWatch = { usd, at: nowS, pack: await readPackCost(), posts: [] };
    const swap = await swapValue(WATCH_KEY, kept.rev, started);
    console.log(`[cron/telegram-word] started watching $WORD at ${usd} USD (${swap})`);
    return part({ started: swap === "swapped" }, swap === "unavailable" ? 503 : 200);
  }

  // The earlier reading on EVERY run, though most runs are quiet: a move comes about once in nine
  // days, and a past-block read that production's RPC refused would otherwise first show then.
  const held = settings.holdMinutes > 0 ? await readWordUsdAgo(nowS, settings.holdMinutes) : null;
  if (settings.holdMinutes > 0 && !held) {
    console.error(`[cron/telegram-word] $WORD ${settings.holdMinutes} minutes ago couldn’t be read: nothing is posted`);
    return part({ error: "unread" }, 503);
  }
  const move = moveOf(watch, usd, held, settings.movePct);
  const recent = postsInDay(watch, nowS);
  const outcome = !move.due ? "quiet" : recent.length >= settings.perDay ? "capped" : "due";
  console.log(
    `[cron/telegram-word] $WORD ${pct(move.change)} since ${new Date(watch.at * 1000).toISOString()}${held ? ` (${settings.holdMinutes} min ago: ${pct(move.heldChange)})` : ""}; posts at ${settings.movePct}%, ${recent.length}/${settings.perDay} today: ${outcome}`,
  );
  if (outcome !== "due") return part({ posted: false, outcome });

  const packNow = await readPackCost();
  const next: WordWatch = { usd, at: nowS, pack: packNow, posts: [...recent, nowS] };
  const claim = await swapValue(WATCH_KEY, kept.rev, next);
  // "lost": another run has this move. "unavailable": nothing could be kept, so nothing is posted.
  if (claim !== "swapped") return part({ posted: false, outcome: claim }, claim === "lost" ? 200 : 503);

  const post = movePost({ change: move.change, since: nowS - watch.at, packNow, packThen: watch.pack, testnet: testnetGame() });
  try {
    await sendMessage(process.env.TELEGRAM_CHAT_ID!, post.text, { bold: post.bold, sign: true });
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    // Nothing was posted, so the next run measures from the old watch again.
    if (refused(why)) await swapValue(WATCH_KEY, kept.rev + 1, watch);
    console.error("[cron/telegram-word] move not posted:", why);
    return part({ error: "not_posted" }, 500);
  }
  console.log(`[cron/telegram-word] posted a move: ${pct(move.change)}`);
  return part({ posted: true });
}

/** The big-buy post: each buy of the pool since the last read, worth at least the set amount, once. */
async function runBuys(settings: WordAlertSettings, nowS: number, ethUsd: number): Promise<Part> {
  const kept = await readValue(BUYS_KEY);
  if (!kept.ok) return part({ skipped: kept.missing ? "no_table" : "cursor_unread" });
  const cursor = buysCursorOf(kept.value);

  let window: { latest: bigint; floor: bigint };
  let swaps;
  let from: bigint;
  try {
    window = await readBuyWindow(nowS);
    // From just past the last read, but never further back than half an hour: nothing is posted late.
    const after = cursor ? BigInt(cursor.block) + 1n : window.floor;
    from = after > window.floor ? after : window.floor;
    if (from > window.latest) return part({ posted: 0, read: "nothing new" });
    swaps = await readPoolSwaps(from, window.latest);
  } catch (err) {
    console.error(`[cron/telegram-word] the pool couldn’t be read: ${String((err as Error)?.message ?? err).slice(0, 160)}`);
    return part({ error: "unread" }, 503);
  }

  const buys = buysOf(swaps);
  const big = buys.filter((b) => b.eth * ethUsd >= settings.bigBuyUsd);
  const recent = (cursor?.posts ?? []).filter((p) => p > nowS - DAY_S && p <= nowS);
  const chatId = process.env.TELEGRAM_CHAT_ID!;
  const posted: number[] = [];
  // How far the next run may skip: up to the latest block, unless a buy has to be tried again.
  let through = window.latest;
  let failed = false;
  let capped = 0;
  for (const buy of big) {
    if (recent.length + posted.length >= settings.buysPerDay) {
      capped++;
      continue;
    }
    const mark = await claimMark("telegram:group", "word-buy", buy.transactionHash);
    if (mark === "taken") continue;
    if (mark === "unavailable") {
      // No mark can be kept, so nothing is posted, and the pool is read again from here.
      through = buy.blockNumber - 1n;
      break;
    }
    try {
      const post = buyPost(buy);
      await sendMessage(chatId, post.text, { bold: post.bold, sign: true });
      posted.push(nowS);
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      // Telegram's own "no": nothing was posted, so the mark is given back. After a timeout the post
      // may be in the group, so the mark stays. Either way the next run reads from this buy again,
      // so a big buy after it in this read is not skipped (the kept mark stops a repeat).
      if (refused(why)) await releaseMark("telegram:group", "word-buy", buy.transactionHash);
      through = buy.blockNumber - 1n;
      console.error("[cron/telegram-word] big buy not posted:", why);
      failed = true;
      break;
    }
  }
  const save = await swapValue(BUYS_KEY, kept.rev, { block: String(through), at: nowS, posts: [...recent, ...posted] });
  console.log(
    `[cron/telegram-word] buys: blocks ${from}-${window.latest}, ${swaps.length} swaps, ${buys.length} buys, ${big.length} at or over ${settings.bigBuyUsd} USD; posted ${posted.length}${capped ? `, ${capped} over the day's limit` : ""} (${recent.length + posted.length}/${settings.buysPerDay} today; read saved: ${save})`,
  );
  return part({ posted: posted.length, capped }, failed ? 500 : save === "unavailable" ? 503 : 200);
}
