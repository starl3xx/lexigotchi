import { NextResponse } from "next/server";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { readValue, writeValue } from "@/lib/db/appValues";
import { checkSaleAlertSettings, saleAlertSettingsOf, type SaleAlertSettings } from "@/lib/telegramSaleSettings";
import { POSTS_KEY, SETTINGS_KEY, postsInDay } from "@/lib/telegramSales";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

/** What the Broadcast tab's sale card reads (`TelegramSaleAlerts`). */
export interface TelegramSalesState {
  ok: true;
  /**
   * Whether the settings can be kept: false before migration 0026 runs ("no_table"), or when the
   * read failed ("unread"). Either way the bot posts no sales.
   */
  ready: true | "no_table" | "unread";
  /** The settings the bot follows (the defaults until someone saves). */
  settings: SaleAlertSettings;
  /** Whether anyone has saved them, who, and when (ISO). */
  saved: { by: string | null; at: string } | null;
  /** Sale posts in the last 24 hours, or null when the count couldn't be read (never zero then). */
  postsToday: number | null;
}

async function state(): Promise<TelegramSalesState> {
  const stored = await readValue(SETTINGS_KEY);
  if (!stored.ok) return { ok: true, ready: stored.missing ? "no_table" : "unread", settings: saleAlertSettingsOf(null), saved: null, postsToday: null };
  const settings = saleAlertSettingsOf(stored.value);
  const saved = stored.updatedAt ? { by: stored.updatedBy, at: stored.updatedAt.toISOString() } : null;
  const kept = await readValue(POSTS_KEY);
  const postsToday = kept.ok ? postsInDay(kept.value, Math.floor(Date.now() / 1000)).length : null;
  return { ok: true, ready: true, settings, saved, postsToday };
}

/**
 * GET: the bot's Market sale post settings. GATED on the server like the Broadcast tab's posting
 * (lib/admin/serverAuth.ts).
 */
export async function GET(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  return NextResponse.json(await state(), { headers: NO_STORE });
}

/**
 * POST `{ settings: { words, wordMinUsd, letters, letterMinUsd, perDay } }`: save them. Every field
 * is checked (lib/telegramSaleSettings `checkSaleAlertSettings`) and the whole set is stored, so
 * what the bot reads is exactly what the console showed. The next run (within five minutes)
 * follows them.
 */
export async function POST(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });
  const refuse = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });
  const body = (await req.json().catch(() => null)) as { settings?: unknown } | null;
  const checked = checkSaleAlertSettings(body?.settings);
  if (!checked.ok) return refuse(checked.why);
  const ready = await readValue(SETTINGS_KEY);
  if (!ready.ok) return refuse(ready.missing ? "The settings table isn’t there yet: migration 0026 is owed." : "The settings couldn’t be read. Try again.", 503);
  if (!(await writeValue(SETTINGS_KEY, checked.settings, gate.who))) return refuse("The settings couldn’t be saved. Try again.", 503);
  console.log(`[admin/telegram/sales] ${gate.who} saved the Market sale post settings`);
  return NextResponse.json(await state(), { headers: NO_STORE });
}
