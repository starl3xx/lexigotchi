import { NextResponse } from "next/server";
import { isChainBacked } from "@/lib/onchain/gameMode";
import { NETWORK } from "@/lib/onchain/network";
import { mayPostUnasked } from "@/lib/telegram";
import { readRecap } from "@/lib/telegramRecap";
import { ALERT_CARD_WAIT_MS, alertMark, leftAt, readAlertClaims, readFace, readOfferFacts } from "@/lib/telegramAlerts";
import { collabSoon } from "@/lib/raritySoon";
import { tierWith } from "@/lib/rarity";
import { DEFAULT_SCENE } from "@/lib/scenes";
import { showcaseCardUrl, showcaseWordText } from "@/lib/showcase";
import { claimMark, hasMark, releaseMark } from "@/lib/db/reminderMarks";
import { TypefullyPostFailed, TypefullyRefused, publishPost, typefullyConfigured, uploadPicture } from "@/lib/typefully";
import { mythicXPost, revealXPost, type XPost } from "@/lib/xPosts";
import { revealPictureText } from "@/lib/revealPicture";
import { RevealFactsUnread, drawRevealPicture } from "@/app/_og/revealPicture";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// A cold card takes about 12.5 s to draw, Typefully takes seconds to take a picture and to hand a
// post to X, and a run may make the reveal post and two Mythic posts.
export const maxDuration = 300;

/** The send-once marks' owner in `reminder_marks`: kind "reveal" (one per chain day) and "mythic" (one per claim). */
const X_MARK_ACCOUNT = "x:lexigotchi";
/** At most this many Mythic posts a run, and none started after `RUN_BUDGET_MS`: the rest are still fresh at the next run. */
const MYTHIC_PER_RUN = 2;
const RUN_BUDGET_MS = 150_000;

const DAY_MS = 86_400_000;

/**
 * GET: the game's own posts on X (@lexigotchi), through Typefully (lib/typefully, lib/xPosts), every
 * five minutes by vercel.json. The owner let these go out by themselves (decisions.md #127):
 * - **The daily reveal**, the first run after the keeper's (00:05 UTC) that reads today's word.
 * - **A Mythic word**, each fresh claim of one (the beta group's alert reads the same claims).
 *
 * They go to the public, unasked, so they carry the Telegram posts' guards (/api/cron/telegram-recap,
 * /api/cron/telegram-alerts):
 * - **The production deployment only** (lib/telegram `mayPostUnasked`): a preview build or a local
 *   server may hold the same key, and never posts. The chain game only: practice has no reveal.
 * - **Once:** a post's mark is CLAIMED in `reminder_marks` right before it is published, after the
 *   slow work (the card drawn and uploaded), so a run that dies while a card draws has claimed
 *   nothing. A post already made is skipped before any of that (`hasMark`), so most runs read
 *   nothing from the chain. With no mark to claim, nothing is posted.
 * - **A post Typefully or X refused gives the mark back** (`TypefullyRefused`, `TypefullyPostFailed`):
 *   nothing was posted, so a later run tries again. After a timeout or a 5xx it may be on X, so
 *   the mark stays.
 * - **Only after today's reveal** (lib/telegramRecap `readRecap`), and never a word held back in a
 *   set (decisions.md #97): that day's post names no word, and its card lies face down. A reveal
 *   whose word couldn't be read waits for a later run.
 * - **No player is named,** and no player data goes to Typefully: the posts say "A player".
 * - **The reveal's picture is drawn here** (app/_og/revealPicture, decisions.md #130): the day's
 *   card beside a tag with the day and the jackpot, from the facts this run read. If it can't be
 *   drawn, the word's saved picture goes up in its place; without either the words go alone, and
 *   the log says why. A Mythic word's picture is its saved card, as its maker shows it.
 *
 * `X_POSTS=off` mutes it. Auth: Vercel sends `Authorization: Bearer ${CRON_SECRET}`; fails closed in
 * production without it.
 */
export async function GET(req: Request) {
  const lastStart = Date.now() + RUN_BUDGET_MS;
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (req.headers.get("authorization") !== `Bearer ${secret}`) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    console.error("[cron/x-posts] CRON_SECRET not set: refusing in production");
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 401 });
  }

  const skip = (skipped: string) => NextResponse.json({ ok: true, skipped });
  if (!mayPostUnasked()) return skip("not_production");
  if (process.env.X_POSTS === "off") return skip("off");
  if (!typefullyConfigured()) return skip("typefully_not_configured");
  if (!isChainBacked()) return skip("practice_mode");

  const reveal = await postReveal();
  const mythic = await postMythic(lastStart);
  const ok = reveal !== "failed" && mythic.failed === 0;
  return NextResponse.json({ ok, reveal, mythic: mythic.posted }, { status: ok ? 200 : 500 });
}

/** The card as a picture on Typefully, or none (the words go alone): the log says why. */
async function picture(card: NonNullable<XPost["card"]>, url: string): Promise<string[]> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(ALERT_CARD_WAIT_MS) });
    if (!res.ok) throw new Error(`the card answered ${res.status}`);
    return [await uploadPicture(await res.arrayBuffer(), `${card.word.toLowerCase()}.png`, card.alt)];
  } catch (err) {
    const why = err instanceof Error && err.name === "TimeoutError" ? `not drawn within ${ALERT_CARD_WAIT_MS / 1000} s` : String(err instanceof Error ? err.message : err).slice(0, 160);
    console.warn(`[cron/x-posts] ${card.word}: no picture (${why})`);
    return [];
  }
}

/** Claims the mark, then publishes. "posted", "taken" (made already, or can't tell), or "failed". */
async function send(kind: "reveal" | "mythic", mark: string, post: XPost, mediaIds: string[]): Promise<"posted" | "taken" | "failed"> {
  if ((await claimMark(X_MARK_ACCOUNT, kind, mark)) !== "claimed") return "taken";
  try {
    const { url } = await publishPost(post.text, mediaIds);
    console.log(`[cron/x-posts] ${kind} ${mark}: ${url ? `published (${url})` : "handed to X; not published yet when we stopped asking"}${mediaIds.length ? "" : ", without a picture"}`);
    return "posted";
  } catch (err) {
    // Typefully's or X's own "no": nothing was posted, so a later run may try again.
    if (err instanceof TypefullyRefused || err instanceof TypefullyPostFailed) await releaseMark(X_MARK_ACCOUNT, kind, mark);
    console.error(`[cron/x-posts] ${kind} ${mark} not posted:`, String(err instanceof Error ? err.message : err).slice(0, 300));
    return "failed";
  }
}

async function postReveal(): Promise<string> {
  // The cheap check first: today's post is made (or it can't be told), so nothing is read.
  if ((await hasMark(X_MARK_ACCOUNT, "reveal", String(Math.floor(Date.now() / DAY_MS)))) !== false) return "done";
  const recap = await readRecap();
  if (!recap.ok) return recap.why;
  const { draw, pot, newTheme } = recap.facts;
  if (!draw.held && !draw.word) return "word_unread";
  const post = revealXPost(draw, pot, newTheme, NETWORK.isTestnet);
  const media = await revealMedia(draw, pot, recap.day, post);
  // A fact on the card couldn't be read: nothing is claimed, and the next run tries again.
  if (media === "facts_unread") return media;
  return send("reveal", String(recap.day), post, media);
}

/**
 * The reveal's picture on Typefully: the card beside its tag, drawn here. A fact on the card that
 * couldn't be read waits for the next run ("facts_unread": X keeps a post for good, so never a
 * guess; Bugbot on #594). If the drawing fails otherwise, the word's saved picture goes up (the
 * stock card, in lowercase, as the game draws it under the day's word); a held-back day has none
 * to fall back to.
 */
async function revealMedia(draw: Parameters<typeof revealXPost>[0], pot: number | null, day: number, post: XPost): Promise<string[] | "facts_unread"> {
  const text = revealPictureText(draw, pot, day, NETWORK.isTestnet);
  if (text) {
    try {
      // a held-back day's file is named for nothing about its word
      return [await uploadPicture(await drawRevealPicture(text), `${text.word?.toLowerCase() ?? "reveal"}.png`, text.alt)];
    } catch (err) {
      if (err instanceof RevealFactsUnread) {
        console.warn(`[cron/x-posts] reveal: ${err.message}; trying at the next run`);
        return "facts_unread";
      }
      console.warn("[cron/x-posts] reveal: the tagged picture failed, so the word's saved picture goes up:", String(err instanceof Error ? err.message : err).slice(0, 200));
    }
  }
  return post.card ? picture(post.card, showcaseCardUrl(post.card.word.toLowerCase(), "x", DEFAULT_SCENE, true)) : [];
}

async function postMythic(lastStart: number): Promise<{ posted: string[]; failed: number }> {
  const out = { posted: [] as string[], failed: 0 };
  const collab = await collabSoon();
  let claims;
  try {
    claims = await readAlertClaims(collab);
  } catch (err) {
    // Nothing is lost: the claims are still fresh at the next run.
    console.error("[cron/x-posts] couldn't read the claims:", String((err as Error)?.message ?? err).slice(0, 200));
    out.failed++;
    return out;
  }
  let facts: Awaited<ReturnType<typeof readOfferFacts>> | undefined;
  for (const [i, claim] of claims.entries()) {
    if (out.posted.length >= MYTHIC_PER_RUN || Date.now() > lastStart) break;
    const mark = alertMark(claim);
    if ((await hasMark(X_MARK_ACCOUNT, "mythic", mark)) !== false) continue;
    if (facts === undefined) facts = await readOfferFacts(collab);
    const tier = tierWith(claim.word, collab);
    const leftNow = facts?.left[tier];
    const left = facts && leftNow !== undefined ? leftAt(claims, i, collab, leftNow, facts.held) : null;
    // The card as its maker shows it: their face for it (the stock card when they picked none), their
    // case. A face that couldn't be read is not "none" (Bugbot on #586): the claim waits for the next
    // run (it is fresh for half an hour), with nothing claimed.
    const face = await readFace(claim.owner, claim.word);
    if (face === undefined) {
      console.warn(`[cron/x-posts] ${claim.word}: the maker's face couldn't be read; trying at the next run`);
      continue;
    }
    const post = mythicXPost(claim.word, tier, facts?.counts[tier] ?? null, left, NETWORK.isTestnet);
    const url = showcaseCardUrl(showcaseWordText(claim.word, claim.upper), "x", face ?? DEFAULT_SCENE, true, undefined, collab.get?.(claim.word.toUpperCase())?.mark);
    const media = post.card ? await picture(post.card, url) : [];
    const sent = await send("mythic", mark, post, media);
    if (sent === "posted") out.posted.push(claim.word);
    if (sent === "failed") out.failed++;
  }
  return out;
}
