import { NextResponse } from "next/server";
import { isChainBacked } from "@/lib/onchain/gameMode";
import { NETWORK } from "@/lib/onchain/network";
import { mayPostUnasked } from "@/lib/telegram";
import { readRecap } from "@/lib/telegramRecap";
import { claimMark, hasMark } from "@/lib/db/reminderMarks";
import { wordRevealed } from "@/lib/notify/templates";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

/** The send-once mark's owner and kind in `reminder_marks`: one ping a chain day, for everyone. */
const MARK = { account: "all", kind: "reveal" } as const;
const DAY_MS = 86_400_000;

/**
 * GET: "Today’s word is out" (decisions.md #128), every five minutes from 00:00 to 02:55 UTC by
 * vercel.json: the first run after the keeper's (00:05) that reads today's word tells each player who
 * turned the kind on (it starts off), on every channel they keep on (lib/notify/players
 * `notifyPlayers`: Farcaster, else their browsers; email, unless they take the weekly digest;
 * Telegram). Never in the game's mailbox: it comes every day, and the Jackpot page says the same.
 *
 * - **Opt-in, at most once a day** (starl3xx, 2026-12-05: "Send at most one a day, to players who
 *   opted in. Farcaster mini-app notifications are rate-limited"). Only the accounts that CHOSE it
 *   are told; choices that can't be read tell nobody.
 * - **Once:** the chain day's mark is claimed before the send and kept, whoever was reached (a day
 *   nobody opted in is still told). A day already told is skipped before anything is read.
 * - **Only after today's reveal** (lib/telegramRecap `readRecap`). A word held back in a set is
 *   never named (decisions.md #97); a reveal whose word couldn't be read waits for a later run.
 * - **The winner isn't told twice:** they hear "I won the jackpot" (the keeper), so they are left out.
 * - **The production deployment only** (lib/telegram `mayPostUnasked`), the chain game only.
 *
 * `REVEAL_PINGS=off` mutes it. Auth: Vercel sends `Authorization: Bearer ${CRON_SECRET}`; fails
 * closed in production without it.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (req.headers.get("authorization") !== `Bearer ${secret}`) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    console.error("[cron/reveal-ping] CRON_SECRET not set: refusing in production");
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 401 });
  }

  const skip = (skipped: string) => NextResponse.json({ ok: true, skipped });
  if (!mayPostUnasked()) return skip("not_production");
  if (process.env.REVEAL_PINGS === "off") return skip("off");
  if (!isChainBacked()) return skip("practice_mode");

  // The cheap check first: today is told (or it can't be told whether it was), so nothing is read.
  if ((await hasMark(MARK.account, MARK.kind, String(Math.floor(Date.now() / DAY_MS)))) !== false) return skip("done");
  const recap = await readRecap();
  if (!recap.ok) return skip(recap.why);
  const { draw, pot } = recap.facts;
  if (!draw.held && !draw.word) return skip("word_unread");

  const { loadPrefs } = await import("@/lib/db/reminderPrefs");
  const prefs = await loadPrefs();
  if (!prefs.known) return skip("choices_unread");
  const optedIn = prefs.chose("reveal", true);

  if ((await claimMark(MARK.account, MARK.kind, String(recap.day))) !== "claimed") return skip("already_told");
  const note = wordRevealed(draw, pot, NETWORK.isTestnet ? "test $WORD" : "$WORD", recap.day);
  const { notifyPlayers } = await import("@/lib/notify/players");
  const told = await notifyPlayers("reveal", (accountOf) => {
    const winner = draw.winner?.address ? accountOf(draw.winner.address).toLowerCase() : null;
    return optedIn.filter((account) => account.toLowerCase() !== winner).map((account) => ({ account: account.toLowerCase(), wallet: account.toLowerCase(), note }));
  });
  console.log(`[cron/reveal-ping] day ${recap.day}: ${optedIn.length} opted in; ${told ? `${told.players} told` : "nobody told (nobody opted in, or nothing armed)"}`);
  return NextResponse.json({ ok: true, told: recap.day, players: told?.players ?? 0 });
}
