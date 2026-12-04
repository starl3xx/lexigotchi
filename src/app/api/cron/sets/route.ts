import { noteForAll } from "@/lib/inbox/notes";
import { NextResponse } from "next/server";
import { notifiableFids } from "@/lib/db/queries";
import { sendNotification } from "@/lib/notify/send";
import { sendWebPush } from "@/lib/notify/webPush";
import { allWebPushSubscriptions } from "@/lib/db/webPush";
import { emailRecipients } from "@/lib/db/profiles";
import { loadLinkMap } from "@/lib/db/walletLinks";
import { loadPrefs } from "@/lib/db/reminderPrefs";
import { claimMark, releaseMark } from "@/lib/db/reminderMarks";
import { fidsByAddressesDetailed } from "@/lib/neynar";
import { emailEnabled, reminderEmail, sendEmails } from "@/lib/notify/email";
import { tellByTelegram, telegramRemindersOn } from "@/lib/notify/telegram";
import { allTelegramLinks } from "@/lib/db/telegramLinks";
import type { Notification } from "@/lib/notify/templates";
import type { ReminderKind } from "@/lib/notify/kinds";
import { setEvents, setRemindersOn, tellSetEvents } from "@/lib/notify/sets";
import { letterpressOpenEvent, letterpressRemindersOn } from "@/lib/notify/letterpress";
import { readLetterpressStatus } from "@/lib/letterpressServer";
import { letterpressAddress } from "@/lib/onchain/addresses";
import { mayPostUnasked, sendMessage, telegramConfigured } from "@/lib/telegram";
import { loadSets, reconcile } from "@/lib/sets/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Hourly: keep reserved word sets up to date, and tell players of a set's three moments
 * (decisions.md, "Reserved word sets"; lib/notify/sets.ts).
 *
 * 1. A draft whose reveal time has come is revealed (the read does it; one statement, once).
 * 2. A set whose release root is on the chain is marked released (`reconcile`; also done by the
 *    next claim's read, so this is the backstop for a quiet hour).
 * 3. Each moment (revealed, unlocked, first day over) is announced once, to players who keep "A
 *    new set of words" on. Muted by `SET_REMINDERS=off`.
 *
 * Its own route, not a keeper job: a job name that isn't in `KEEPER_JOBS` never runs, and the
 * keeper is daily. Auth mirrors the other crons: Vercel's `Authorization: Bearer ${CRON_SECRET}`,
 * failing CLOSED in production when the secret is absent.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  } else if (process.env.NODE_ENV === "production") {
    console.error("[cron/sets] CRON_SECRET not set: refusing in production");
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 401 });
  }

  try {
    await loadSets({ fresh: true }); // reveals what is due
    const released = await reconcile().catch(() => [] as number[]);
    const book = await loadSets({ fresh: true });
    let told: Awaited<ReturnType<typeof tellSetEvents>> = [];
    if (book.known && book.migrated) {
      const events = setRemindersOn() ? setEvents(book.sets, Date.now()) : [];
      if (events.length > 0) {
        told = await tellSetEvents(events, {
          claim: (mark) => claimMark("all", "sets", mark),
          release: (mark) => releaseMark("all", "sets", mark),
          send: (note) => tellEveryone("sets", note),
          // the game's mailbox keeps it too, to everyone (decisions.md #77, part 3)
          keep: async (e) => {
            const row = noteForAll("sets", e.mark, e.note);
            if (row) await (await import("@/lib/db/gameNotes")).keepNotes([row]);
          },
        });
        console.log(`[cron/sets] ${told.map((t) => `set ${t.setId} ${t.moment}: ${t.outcome}${t.reached ? ` (${t.reached})` : ""}`).join("; ")}`);
      }
    }

    // Weekend Letterpress opening alert: Mailbox + Farcaster/WebPush/Email/Telegram DM + Telegram beta group.
    let letterpress: { windowId: number; outcome: string; reached: number; telegramGroup?: boolean } | null = null;
    if (letterpressAddress() && letterpressRemindersOn()) {
      try {
        const lpStatus = await readLetterpressStatus(null);
        const ev = letterpressOpenEvent(lpStatus, Date.now());
        if (ev) {
          const claim = await claimMark("all", "letterpress", ev.mark).catch(() => "unavailable" as const);
          if (claim === "claimed") {
            const row = noteForAll("letterpress", ev.mark, ev.note);
            if (row) await (await import("@/lib/db/gameNotes")).keepNotes([row]).catch(() => {});
            let reached = 0;
            try {
              reached = await tellEveryone("letterpress", ev.note);
            } catch {
              reached = 0;
            }
            if (reached === 0) await releaseMark("all", "letterpress", ev.mark).catch(() => {});
            let telegramGroup = false;
            if (mayPostUnasked() && telegramConfigured() && process.env.TELEGRAM_ALERTS !== "off") {
              const tgClaim = await claimMark("telegram:group", "letterpress", ev.mark).catch(() => "unavailable" as const);
              if (tgClaim === "claimed") {
                try {
                  await sendMessage(process.env.TELEGRAM_CHAT_ID!, ev.telegram.text, {
                    bold: ev.telegram.bold,
                    links: ev.telegram.links,
                    sign: true,
                  });
                  telegramGroup = true;
                } catch {
                  await releaseMark("telegram:group", "letterpress", ev.mark).catch(() => {});
                }
              }
            }
            letterpress = { windowId: ev.windowId, outcome: reached > 0 ? "sent" : "nobody", reached, telegramGroup };
            console.log(`[cron/sets] letterpress window ${ev.windowId}: ${letterpress.outcome} (${reached}, tg=${telegramGroup})`);
          } else {
            letterpress = { windowId: ev.windowId, outcome: claim === "taken" ? "already" : "no_mark", reached: 0 };
          }
        }
      } catch (err) {
        const e = err as { code?: string; name?: string } | null;
        console.error("[cron/sets] letterpress check failed:", String(e?.code ?? e?.name ?? "error").slice(0, 40));
      }
    }

    return NextResponse.json({ ok: true, sets: book.known && book.migrated ? book.sets.length : 0, released, told, letterpress });
  } catch (err) {
    const e = err as { code?: string; name?: string } | null;
    console.error("[cron/sets] failed:", String(e?.code ?? e?.name ?? "error").slice(0, 40));
    return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
  }
}

/**
 * One note to every player the game can reach who keeps "A new set of words" on. Farcaster, else
 * the player's browsers; email and Telegram to those who asked for them. Returns how many it
 * reached (0 when the choices can't be read: no licence to send).
 */
async function tellEveryone(kind: ReminderKind, note: Notification): Promise<number> {
  const [prefs, links] = await Promise.all([loadPrefs(), loadLinkMap()]);
  if (!prefs.known) return 0;
  const wants = (address: string) => prefs.wants(links.accountOf(address), kind);
  let reached = 0;

  // ── Farcaster ── reached by FID, a choice is kept by account: look up the FIDs of the accounts
  // that turned it off. If Farcaster can't say who they are, nobody is told there this run.
  const fids = await notifiableFids().catch(() => [] as number[]);
  const offWallets = prefs.chose(kind, false).flatMap((account) => links.walletsOf(account));
  const off = offWallets.length > 0 ? await fidsByAddressesDetailed(offWallets) : { fids: new Map<string, number[]>(), answered: true };
  const offFids = new Set([...off.fids.values()].flat());
  const targets = off.answered ? fids.filter((f) => !offFids.has(f)) : [];
  let farcasterFids = new Set<number>();
  if (targets.length > 0) {
    const res = await sendNotification({ ...note, targetFids: targets });
    // The service says how MANY it took (`delivered`), never which. So what it took is what
    // counts as reached, and a player's browser is skipped only when it took every one of them:
    // when it took some, or none (muted, or it knows no way to reach them), every browser is told.
    // A few players may then hear it twice; nobody misses it.
    const got = res.delivered ?? 0;
    reached += got;
    if (res.ok && got >= targets.length) farcasterFids = new Set(targets);
  }

  // ── Browsers ── a player Farcaster reminded this run isn't told twice.
  const subs = (await allWebPushSubscriptions().catch(() => [])).filter((sub) => wants(sub.address) && !(sub.fid !== null && farcasterFids.has(sub.fid)));
  if (subs.length > 0) {
    const res = await sendWebPush(subs, note);
    reached += res.delivered ?? 0;
  }

  // ── Email ── to players who confirmed one and kept reminders on (it never waits for a weekly digest: a set's moments are timed).
  if (emailEnabled()) {
    try {
      const recips = (await emailRecipients()).filter((r) => wants(r.address));
      const messages = recips.flatMap((r) => reminderEmail(r.email, r.address, note) ?? []);
      if (messages.length > 0) reached += (await sendEmails(messages, { idempotency: note.notificationId })).sent;
    } catch (err) {
      console.error("[cron/sets] email pass failed:", String((err as { code?: string })?.code ?? "error").slice(0, 40));
    }
  }

  // ── Telegram ── to linked players, under its own send-once mark per player.
  if (telegramRemindersOn()) {
    try {
      const linked = (await allTelegramLinks())
        .map((l) => l.account.toLowerCase())
        .filter((account) => links.accountOf(account).toLowerCase() === account && wants(account));
      const res = await tellByTelegram(kind, linked.map((account) => ({ account, note, mark: note.notificationId ?? kind })));
      reached += res?.sent ?? 0;
    } catch (err) {
      console.error("[cron/sets] telegram pass failed:", String((err as { code?: string })?.code ?? "error").slice(0, 40));
    }
  }
  return reached;
}
