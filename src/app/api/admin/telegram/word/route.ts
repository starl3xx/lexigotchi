import { NextResponse } from "next/server";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { readValue, writeValue } from "@/lib/db/appValues";
import { checkWordAlertSettings, wordAlertSettingsOf, type WordAlertSettings } from "@/lib/telegramWordSettings";
import { BUYS_KEY, SETTINGS_KEY, WATCH_KEY, buysCursorOf, postsInDay, readWordNow, watchOf } from "@/lib/telegramWord";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

/** What the Broadcast tab's $WORD card reads (`TelegramWordAlerts`). */
export interface TelegramWordState {
  ok: true;
  /**
   * Whether the settings can be kept: false before migration 0026 runs ("no_table"), or when the
   * read failed ("unread"). Either way the bot posts nothing about $WORD.
   */
  ready: true | "no_table" | "unread";
  /** The settings the bot follows (the defaults until someone saves). */
  settings: WordAlertSettings;
  /** Whether anyone has saved them, who, and when (ISO). */
  saved: { by: string | null; at: string } | null;
  /** What the bot remembers, and how far $WORD has moved since (null when unread). Null before its first run. */
  watch: { at: string; change: number | null; postsToday: number } | null;
  /** When the bot last read the pool for big buys (ISO), and its big-buy posts in the last 24 hours. Null before its first read. */
  buys: { at: string; postsToday: number } | null;
  /** The bot's memory couldn't be read: `watch` / `buys` null then means unknown, never "before its first run". */
  unread: { watch: boolean; buys: boolean };
}

async function state(): Promise<TelegramWordState> {
  const stored = await readValue(SETTINGS_KEY);
  if (!stored.ok) return { ok: true, ready: stored.missing ? "no_table" : "unread", settings: wordAlertSettingsOf(null), saved: null, watch: null, buys: null, unread: { watch: false, buys: false } };
  const settings = wordAlertSettingsOf(stored.value);
  const saved = stored.updatedAt ? { by: stored.updatedBy, at: stored.updatedAt.toISOString() } : null;
  const nowS = Math.floor(Date.now() / 1000);
  const [kept, read] = await Promise.all([readValue(WATCH_KEY), readValue(BUYS_KEY)]);
  const cursor = read.ok ? buysCursorOf(read.value) : null;
  const buys = cursor && cursor.at > 0 ? { at: new Date(cursor.at * 1000).toISOString(), postsToday: cursor.posts.filter((p) => p > nowS - 86_400 && p <= nowS).length } : null;
  // A missing row is "before its first run"; a failed read is unknown (`readValue` says which).
  const unread = { watch: !kept.ok && !kept.missing, buys: !read.ok && !read.missing };
  const watch = kept.ok ? watchOf(kept.value) : null;
  if (!watch) return { ok: true, ready: true, settings, saved, watch: null, buys, unread };
  const word = await readWordNow(nowS);
  return {
    ok: true,
    ready: true,
    settings,
    saved,
    watch: { at: new Date(watch.at * 1000).toISOString(), change: word === null ? null : word.usd / watch.usd - 1, postsToday: postsInDay(watch, nowS).length },
    buys,
    unread,
  };
}

/**
 * GET: the bot's $WORD post settings, and what it is watching. GATED on the server like the
 * Broadcast tab's posting (lib/admin/serverAuth.ts).
 */
export async function GET(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  return NextResponse.json(await state(), { headers: NO_STORE });
}

/**
 * POST `{ settings: { moves, movePct, holdMinutes, perDay, bigBuys, bigBuyUsd, buysPerDay } }`: save them. Every field is checked
 * (lib/telegramWordSettings `checkWordAlertSettings`) and the whole set is stored, so what the bot
 * reads is exactly what the console showed. The next run (within five minutes) follows them.
 */
export async function POST(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  const refuse = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });
  const body = (await req.json().catch(() => null)) as { settings?: unknown } | null;
  const checked = checkWordAlertSettings(body?.settings);
  if (!checked.ok) return refuse(checked.why);
  const ready = await readValue(SETTINGS_KEY);
  if (!ready.ok) return refuse(ready.missing ? "The settings table isn’t there yet: migration 0026 is owed." : "The settings couldn’t be read. Try again.", 503);
  if (!(await writeValue(SETTINGS_KEY, checked.settings, gate.who))) return refuse("The settings couldn’t be saved. Try again.", 503);
  console.log(`[admin/telegram/word] ${gate.who} saved the $WORD post settings`);
  return NextResponse.json(await state(), { headers: NO_STORE });
}
