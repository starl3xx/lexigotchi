import { NextResponse } from "next/server";
import { isChainBacked } from "@/lib/onchain/gameMode";
import { NETWORK } from "@/lib/onchain/network";
import { mayPostUnasked, sendMessage, telegramConfigured } from "@/lib/telegram";
import { readValue, swapValue } from "@/lib/db/appValues";
import { claimMark, releaseMark } from "@/lib/db/reminderMarks";
import { salesSince } from "@/lib/db/market";
import { loadLinkMapStrict } from "@/lib/db/walletLinks";
import { collabSoonRead } from "@/lib/raritySoon";
import { tierWith } from "@/lib/rarity";
import { saleAlertSettingsOf } from "@/lib/telegramSaleSettings";
import { POSTS_KEY, SALES_PER_RUN, SALE_MARK, SALE_RUN_BUDGET_MS, SALE_WINDOW_S, SETTINGS_KEY, needsValue, postsInDay, saleCall, salePost, saleTxs, testnetGame } from "@/lib/telegramSales";
import { readWordNow } from "@/lib/telegramWord";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// The last post a run starts (no later than SALE_RUN_BUDGET_MS in) fits at its worst: its mark and
// a send tried twice (tests/telegram-sales.test.ts holds the sum).
export const maxDuration = 60;

/** Telegram's own "no": nothing was posted. After anything else (a timeout) the post may be in the group. */
const refused = (why: string) => /Bad Request|Forbidden|Unauthorized|Too Many Requests/i.test(why);

/**
 * GET: the beta group's Market sale post (lib/telegramSales.ts says the rules), run by vercel.json
 * every five minutes with the settings the operator keeps in the console's Broadcast tab
 * (`/api/admin/telegram/sales`): each fresh sale the game recorded, one post per transaction, word
 * sales and letter sales each from their own floor in US dollars, at most `perDay` a day.
 *
 * It posts to real people, unasked, so it carries the other news posts' guards:
 * - **The production deployment only** (lib/telegram `mayPostUnasked`).
 * - **Nothing without the settings.** No table (migration 0026) or a failed read is silence: the
 *   operator may have turned it off.
 * - **Once per transaction:** a send-once mark in `reminder_marks`, claimed before the send. With
 *   no mark to claim, nothing is posted. A send Telegram clearly refuses gives the mark back; after
 *   a timeout the post may be in the group, so it stays.
 * - **At most `SALES_PER_RUN` posts a run, and none started after `SALE_RUN_BUDGET_MS`:** the rest
 *   are still fresh at the next run, and a run is never stopped between a claimed mark and its post.
 * - **The day's limit counts what went out** (`telegram.sales.posts` in `app_values`). When it
 *   can't be read, nothing is posted: an unread count is not zero.
 * - **Every run logs what it saw,** posted or not, so a quiet group is told apart from a broken read
 *   (the lines start `[cron/telegram-sales]`; never a name or an address).
 *
 * It reads the sales the game has recorded (`market_sales`), never the chain: the buyer's own
 * browser records a sale seconds after it (the Market's `/api/market/sales?fresh=1`), and the
 * sales recorder must tell each seller their receipt as it records (lib/notify/sold.ts), which this
 * route would have to do too.
 *
 * Auth: Vercel sends `Authorization: Bearer ${CRON_SECRET}`; fails closed in production without it.
 */
export async function GET(req: Request) {
  // The run's clock starts here, before any read: maxDuration is counted from the run's start.
  const lastStart = Date.now() + SALE_RUN_BUDGET_MS;
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (req.headers.get("authorization") !== `Bearer ${secret}`) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    console.error("[cron/telegram-sales] CRON_SECRET not set: refusing in production");
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 401 });
  }

  const skip = (skipped: string) => NextResponse.json({ ok: true, skipped });
  if (!mayPostUnasked()) return skip("not_production");
  if (!telegramConfigured()) return skip("telegram_not_configured");
  if (!isChainBacked()) return skip("practice_mode");

  const stored = await readValue(SETTINGS_KEY);
  if (!stored.ok) {
    if (!stored.missing) console.error("[cron/telegram-sales] the settings couldn’t be read: nothing is posted");
    return skip(stored.missing ? "no_table" : "settings_unread");
  }
  const settings = saleAlertSettingsOf(stored.value);
  if (!settings.words && !settings.letters) return skip("off");

  const nowS = Math.floor(Date.now() / 1000);
  let rows;
  try {
    rows = await salesSince(NETWORK.id, new Date((nowS - SALE_WINDOW_S) * 1000));
  } catch (err) {
    // Nothing is lost: the sales are still fresh at the next run.
    console.error("[cron/telegram-sales] the sales couldn’t be read:", String((err as Error)?.message ?? err).slice(0, 160));
    return NextResponse.json({ ok: false, error: "unread" }, { status: 503 });
  }
  if (rows.length === 0) return NextResponse.json({ ok: true, posted: 0, sales: 0 });

  // Which wallets are one player's, strictly: read as "no links", a sale between two wallets of one
  // player would post as a sale (Bugbot on #623). Unread, nothing is posted; the sales stay fresh.
  let links;
  try {
    links = await loadLinkMapStrict();
  } catch (err) {
    console.error("[cron/telegram-sales] the wallet links couldn’t be read: nothing is posted", String((err as Error)?.message ?? err).slice(0, 160));
    return NextResponse.json({ ok: false, error: "links_unread" }, { status: 503 });
  }
  const txs = saleTxs(rows, links.accountOf);

  const kept = await readValue(POSTS_KEY);
  if (!kept.ok) {
    console.error("[cron/telegram-sales] the day’s posts couldn’t be counted: nothing is posted");
    return NextResponse.json({ ok: false, error: "posts_unread" }, { status: 503 });
  }
  const recent = postsInDay(kept.value, nowS);

  // $WORD's value only when a floor needs it, and the collab sets only when a word may be posted:
  // each read once, BEFORE the posts, so no read sits between a post's time check and its mark
  // (Bugbot on #623).
  const wordUsd = txs.some((t) => needsValue(t, settings)) ? ((await readWordNow(nowS))?.usd ?? null) : null;
  const collab = settings.words && txs.some((t) => t.words.length > 0) ? await collabSoonRead() : null;
  const known = collab?.known ? collab.looks : null;

  const chatId = process.env.TELEGRAM_CHAT_ID!;
  const posted: number[] = [];
  const tally = { below: 0, off: 0, unpriced: 0, capped: 0, told: 0, later: 0 };
  let failed = false;
  for (const tx of txs) {
    const call = saleCall(tx, settings, wordUsd);
    if (!call.post) {
      tally[call.why]++;
      continue;
    }
    if (recent.length + posted.length >= settings.perDay) {
      tally.capped++;
      continue;
    }
    // Left for the next run, still fresh then: no burst, and no post started too late to finish.
    if (posted.length >= SALES_PER_RUN || Date.now() > lastStart) {
      tally.later++;
      continue;
    }
    const post = salePost(call, { tierOf: known ? (w) => tierWith(w, known) : null, testnet: testnetGame() });

    const mark = await claimMark(SALE_MARK.account, SALE_MARK.kind, tx.txHash);
    if (mark === "taken") {
      tally.told++;
      continue;
    }
    if (mark === "unavailable") {
      console.error("[cron/telegram-sales] no send-once mark could be kept: nothing is posted");
      failed = true;
      break;
    }
    try {
      await sendMessage(chatId, post.text, { bold: post.bold, sign: true });
      posted.push(nowS);
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      if (refused(why)) await releaseMark(SALE_MARK.account, SALE_MARK.kind, tx.txHash);
      console.error("[cron/telegram-sales] a sale not posted:", why);
      failed = true;
      break;
    }
  }

  // The day's count: kept only when something went out. A run that loses the swap to another run
  // logs it; the marks still stop every repeat, so the cost is at most a post over the day's limit.
  const save = posted.length > 0 ? await swapValue(POSTS_KEY, kept.rev, { posts: [...recent, ...posted] }) : "unchanged";
  console.log(
    `[cron/telegram-sales] ${rows.length} fills in ${txs.length} sales in the last ${SALE_WINDOW_S / 60} min; posted ${posted.length}, under the floor ${tally.below}, kinds off ${tally.off}, $WORD unread ${tally.unpriced}, over the day’s limit ${tally.capped}, left for the next run ${tally.later}, already posted ${tally.told} (${recent.length + posted.length}/${settings.perDay} today; count saved: ${save})`,
  );
  return NextResponse.json(
    { ok: !failed, posted: posted.length, sales: txs.length, ...tally },
    { status: failed ? 500 : tally.unpriced > 0 && posted.length === 0 ? 503 : 200 },
  );
}
