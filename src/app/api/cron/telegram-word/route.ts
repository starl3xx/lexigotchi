import { NextResponse } from "next/server";
import { mayPostUnasked, sendMessage, telegramConfigured } from "@/lib/telegram";
import { readValue, swapValue } from "@/lib/db/appValues";
import { wordAlertSettingsOf } from "@/lib/telegramWordSettings";
import {
  SETTINGS_KEY,
  WATCH_KEY,
  moveOf,
  movePost,
  postsInDay,
  readPackCost,
  readWordUsdAgo,
  readWordUsdNow,
  testnetGame,
  watchOf,
  type WordWatch,
} from "@/lib/telegramWord";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// A handful of reads on two chains and one send.
export const maxDuration = 60;

const pct = (c: number | null) => (c === null ? "unread" : `${c >= 0 ? "+" : ""}${(c * 100).toFixed(1)}%`);

/**
 * GET: the beta group's post when $WORD moves (lib/telegramWord.ts, which says the rule), run by
 * vercel.json every five minutes, with the settings the operator keeps in the console's Broadcast
 * tab (`/api/admin/telegram/word`).
 *
 * It posts to real people, unasked, so it carries the daily recap's guards:
 * - **The production deployment only** (lib/telegram `mayPostUnasked`).
 * - **Nothing without the settings.** No table (migration 0026 hasn't run) or a failed read is
 *   silence: the operator may have turned it off. So the migration is the switch that starts it.
 * - **Once per move.** The new watch is SWAPPED in (`swapValue`, on the row's write count) before
 *   the send, so of two runs that see the same move, one posts. A send Telegram clearly refuses
 *   puts the old watch back; after a timeout the post may be in the group, so the new one stays.
 * - **Every run logs what it measured,** posted or not: a move of 10% comes about once in nine
 *   days, so a quiet group must be told apart from a broken read in the log.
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
  if (!settings.moves) return skip("off");

  const kept = await readValue(WATCH_KEY);
  if (!kept.ok) return skip(kept.missing ? "no_table" : "watch_unread");

  const nowS = Math.floor(Date.now() / 1000);
  const usd = await readWordUsdNow(nowS);
  if (usd === null) {
    console.error("[cron/telegram-word] $WORD couldn’t be read now");
    return NextResponse.json({ ok: false, error: "unread" }, { status: 503 });
  }

  const watch = watchOf(kept.value);
  if (!watch) {
    // A first run: start watching from here. Nothing is posted about a move nobody measured.
    const started: WordWatch = { usd, at: nowS, pack: await readPackCost(), posts: [] };
    const swap = await swapValue(WATCH_KEY, kept.rev, started);
    console.log(`[cron/telegram-word] started watching $WORD at ${usd} USD (${swap})`);
    return NextResponse.json({ ok: swap !== "unavailable", started: swap === "swapped" });
  }

  // The earlier reading only when the one now is past the line: most runs need just the two reads.
  const pastNow = moveOf(watch, usd, null, settings.movePct).due;
  const held = pastNow && settings.holdMinutes > 0 ? await readWordUsdAgo(nowS, settings.holdMinutes) : null;
  if (pastNow && settings.holdMinutes > 0 && !held) {
    console.error(`[cron/telegram-word] $WORD ${settings.holdMinutes} minutes ago couldn’t be read: nothing is posted`);
    return NextResponse.json({ ok: false, error: "unread" }, { status: 503 });
  }
  // Not past the line now: quiet, whatever the earlier reading would say.
  const move = pastNow ? moveOf(watch, usd, held, settings.movePct) : moveOf(watch, usd, null, settings.movePct);
  const recent = postsInDay(watch, nowS);
  const outcome = !move.due ? "quiet" : recent.length >= settings.perDay ? "capped" : "due";
  console.log(
    `[cron/telegram-word] $WORD ${pct(move.change)} since ${new Date(watch.at * 1000).toISOString()}${held ? ` (${settings.holdMinutes} min ago: ${pct(move.heldChange)})` : ""}; posts at ${settings.movePct}%, ${recent.length}/${settings.perDay} today: ${outcome}`,
  );
  if (outcome !== "due") return NextResponse.json({ ok: true, posted: false, outcome });

  const packNow = await readPackCost();
  const next: WordWatch = { usd, at: nowS, pack: packNow, posts: [...recent, nowS] };
  const claim = await swapValue(WATCH_KEY, kept.rev, next);
  // "lost": another run has this move. "unavailable": nothing could be kept, so nothing is posted.
  if (claim !== "swapped") return NextResponse.json({ ok: claim === "lost", posted: false, outcome: claim });

  const post = movePost({ change: move.change, since: nowS - watch.at, packNow, packThen: watch.pack, testnet: testnetGame() });
  try {
    await sendMessage(process.env.TELEGRAM_CHAT_ID!, post.text, { bold: post.bold });
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    // Telegram's own "no": nothing was posted, so the next run measures from the old watch again.
    if (/Bad Request|Forbidden|Unauthorized|Too Many Requests/i.test(why)) await swapValue(WATCH_KEY, kept.rev + 1, watch);
    console.error("[cron/telegram-word] not posted:", why);
    return NextResponse.json({ ok: false, error: "not_posted" }, { status: 500 });
  }
  console.log(`[cron/telegram-word] posted: ${pct(move.change)}`);
  return NextResponse.json({ ok: true, posted: true });
}
