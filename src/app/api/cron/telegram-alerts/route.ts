import { NextResponse } from "next/server";
import { isChainBacked } from "@/lib/onchain/gameMode";
import { mayPostUnasked, sendMessage, sendPhoto, telegramConfigured } from "@/lib/telegram";
import { ALERT_CARD_WAIT_MS, ALERT_RUN_BUDGET_MS, ALERTS_PER_RUN, alertMark, alertPost, leftAt, readAlertClaims, readFace, readMakerTag, readOfferFacts } from "@/lib/telegramAlerts";
import { gameName } from "@/lib/telegramLeaderboard";
import { collabSoon } from "@/lib/raritySoon";
import { tierWith } from "@/lib/rarity";
import { nameOf } from "@/lib/telegramCommands";
import { claimMark, hasMark, releaseMark } from "@/lib/db/reminderMarks";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// The last alert a run starts (no later than ALERT_RUN_BUDGET_MS in) fits at its worst waits: its
// reads, a card that takes ALERT_CARD_WAIT_MS, and every send's wait (tests/telegram-alerts.test.ts).
export const maxDuration = 300;

/** The send-once mark's owner and kind in `reminder_marks`: one alert per claim. */
const MARK = { account: "telegram:group", kind: "mythic" };

/**
 * GET — the beta group's Mythic-word alert (lib/telegramAlerts), scheduled by vercel.json every
 * five minutes: each fresh claim of a Mythic word is announced once, with the word's card.
 *
 * It posts to real people, unasked, so it carries the daily recap's guards
 * (/api/cron/telegram-recap):
 * - **The production deployment only** (lib/telegram `mayPostUnasked`): a preview build or a local
 *   server may hold the same secrets, and never posts.
 * - **Once per claim:** the claim's mark is CLAIMED in `reminder_marks` before the send, so the
 *   next run (the claim is still fresh for half an hour) finds it taken. With no mark to claim (no
 *   table, or the write failed) nothing is posted.
 * - **The mark is claimed last, right before the send.** The maker's name and tag, the word's face,
 *   and the card are fetched first: a run that dies while a card is being drawn has claimed nothing,
 *   so the next run still announces the word. (A claim already told is skipped before any of that
 *   work: `hasMark`.)
 * - **The maker is tagged where lib/telegramTags allows** (decisions.md #116). A post Telegram
 *   refuses with the tag goes once more with their game name, so a tag never costs the post; one
 *   line per alert logs whether they were tagged and why not, and the face (never a name or an id).
 * - A send Telegram clearly refuses gives the mark back; after a timeout the post may be in the
 *   group, so the mark stays.
 * - At most `ALERTS_PER_RUN` posts a run, and none started after `ALERT_RUN_BUDGET_MS`; the rest
 *   are still fresh at the next one.
 * - The card is waited for up to `ALERT_CARD_WAIT_MS` (it takes about 12.5 s to draw). Without it
 *   the words go alone, and the log says why (the word and the reason, nothing else).
 *
 * `TELEGRAM_ALERTS=off` mutes it. Auth: Vercel sends `Authorization: Bearer ${CRON_SECRET}`; fails
 * closed in production without it.
 */
export async function GET(req: Request) {
  // The run's clock starts here, before any read: the chain's reads have no wait of their own, and
  // maxDuration is counted from the run's start (Bugbot on #555).
  const lastStart = Date.now() + ALERT_RUN_BUDGET_MS;
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (req.headers.get("authorization") !== `Bearer ${secret}`) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    console.error("[cron/telegram-alerts] CRON_SECRET not set: refusing in production");
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 401 });
  }

  const skip = (skipped: string) => NextResponse.json({ ok: true, skipped });
  if (!mayPostUnasked()) return skip("not_production");
  if (process.env.TELEGRAM_ALERTS === "off") return skip("off");
  if (!telegramConfigured()) return skip("telegram_not_configured");
  if (!isChainBacked()) return skip("practice_mode");

  // Which claims are worth an alert, and what the alert says of the word's rarity, follow the
  // game's tiers (a collab word is Legendary). Asked once for the whole run.
  const collab = await collabSoon();
  let claims;
  try {
    claims = await readAlertClaims(collab);
  } catch (err) {
    // Nothing is lost: the claims are still fresh at the next run.
    console.error("[cron/telegram-alerts] couldn't read the claims:", String((err as Error)?.message ?? err).slice(0, 200));
    return NextResponse.json({ ok: false, error: "unread" }, { status: 503 });
  }

  const chatId = process.env.TELEGRAM_CHAT_ID!;
  // How many words of each tier the game offers (decisions.md #111), and how many of the word's tier
  // nobody holds, read once and only when there is a claim to tell: null (can't tell) leaves the
  // numbers out of the post.
  let facts: Awaited<ReturnType<typeof readOfferFacts>> | undefined;
  const posted: string[] = [];
  let failed = 0;
  for (const [i, claim] of claims.entries()) {
    if (posted.length >= ALERTS_PER_RUN) break;
    if (Date.now() > lastStart) {
      console.warn(`[cron/telegram-alerts] out of time this run; ${claims.length - i} claim(s) left for the next`);
      break;
    }
    const mark = alertMark(claim);
    // Told already (or it can't be told whether it was): nothing to do, and nothing to fetch.
    if ((await hasMark(MARK.account, MARK.kind, mark)) !== false) continue;
    // The slow work first, the claim last: see the route's header.
    if (facts === undefined) facts = await readOfferFacts(collab);
    // The chain was read after every claim of this run, so each post says what was left at its own
    // moment (`leftAt`).
    const leftNow = facts?.left[tierWith(claim.word, collab)];
    const left = facts && leftNow !== undefined ? leftAt(claims, i, collab, leftNow, facts.held) : null;
    // Who made it (a tag where the rule allows, else their game name) and the face the word wears, at once.
    const [name, maker, face] = await Promise.all([nameOf(claim.owner), readMakerTag(claim.owner), readFace(claim.owner, claim.word)]);
    const game = gameName(claim.owner, { username: name });
    const counts = facts?.counts ?? null;
    const post = alertPost(claim, maker.tag ?? game, collab, counts, left, face);
    // The same words with the game name, for a post Telegram refuses with the tag.
    const untagged = maker.tag ? alertPost(claim, game, collab, counts, left, face) : null;
    // The card, uploaded by us as the welcome's is; without it the words still go, and the log says why.
    const card = await fetch(post.photoUrl, { signal: AbortSignal.timeout(ALERT_CARD_WAIT_MS) })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(`status ${res.status}`))))
      .catch((err) => {
        const why = err instanceof Error && err.name === "TimeoutError" ? `not drawn within ${ALERT_CARD_WAIT_MS / 1000} s` : String(err instanceof Error ? err.message : err).slice(0, 120);
        console.warn(`[cron/telegram-alerts] ${claim.word}: no card (${why})`);
        return null;
      });
    if ((await claimMark(MARK.account, MARK.kind, mark)) !== "claimed") continue;
    console.log(`[cron/telegram-alerts] ${claim.word}: the maker ${maker.tag ? "tagged" : `by game name (${maker.why})`}; ${face ? `the link and the picture on ${face}` : face === null ? "no face picked: the link and the picture on stock" : "no face (the picks couldn’t be read)"}`);
    const refused = (err: unknown) => err instanceof Error && /Bad Request/i.test(err.message);
    const deliver = async (p: typeof post) => {
      const opts = { bold: p.bold, mentions: p.mentions, links: p.links, sign: true };
      // A picture Telegram clearly refuses is not a reason to say nothing: the words go alone.
      // (Only on a clear refusal: after a timeout the picture may already be in the group.)
      const pictured = card
        ? await sendPhoto(chatId, card, p.text, opts).then(
            () => true,
            (err) => {
              if (!refused(err)) throw err;
              console.warn(`[cron/telegram-alerts] ${claim.word}: picture refused, sending the words alone:`, (err as Error).message);
              return false;
            },
          )
        : false;
      if (!pictured) await sendMessage(chatId, p.text, opts);
    };
    try {
      try {
        await deliver(post);
      } catch (err) {
        // Refused with the tag: once more with the game name, so a tag never costs the post.
        if (!untagged || !refused(err)) throw err;
        console.warn(`[cron/telegram-alerts] ${claim.word}: refused with the tag, posting with the game name:`, (err as Error).message);
        await deliver(untagged);
      }
      posted.push(claim.word);
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      // Telegram's own "no": nothing was posted, so the next run may try this claim again.
      if (/Bad Request|Forbidden|Unauthorized|Too Many Requests/i.test(why)) await releaseMark(MARK.account, MARK.kind, mark);
      console.error(`[cron/telegram-alerts] ${claim.word} not posted:`, why);
      failed++;
    }
  }
  return NextResponse.json({ ok: failed === 0, posted }, { status: failed === 0 ? 200 : 500 });
}
