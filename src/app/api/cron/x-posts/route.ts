import { NextResponse } from "next/server";
import { isChainBacked } from "@/lib/onchain/gameMode";
import { NETWORK } from "@/lib/onchain/network";
import { mayPostUnasked } from "@/lib/telegram";
import { readRecap } from "@/lib/telegramRecap";
import { ALERT_CARD_WAIT_MS, alertMark, leftAt, readAlertClaims, readFace, readOfferFacts } from "@/lib/telegramAlerts";
import { collabSoon } from "@/lib/raritySoon";
import { tierWith } from "@/lib/rarity";
import { DEFAULT_SCENE } from "@/lib/scenes";
import { SITE_URL } from "@/lib/site";
import { showcaseCardUrl, showcaseUrl, showcaseWordText } from "@/lib/showcase";
import { claimMark, hasMark, markAgeSeconds, releaseMark } from "@/lib/db/reminderMarks";
import { TypefullyPostFailed, TypefullyRefused, VIDEO_READY_MS, listFailedAutoPosts, publishPost, typefullyConfigured, uploadMedia } from "@/lib/typefully";
import { readVideoRun, startVideoRun, videoRunsConfigured } from "@/lib/videoRun";
import { mythicXPost, revealXPost, shareCardReply, type XPost } from "@/lib/xPosts";
import { findCrossedMilestones, MILESTONE_THRESHOLDS, milestoneMark, milestoneXPost } from "@/lib/xMilestones";
import { readMilestoneSnapshot } from "@/lib/xMilestoneRead";
import { drawMilestonePicture } from "@/app/_og/milestonePicture";
import { revealPictureText } from "@/lib/revealPicture";
import { RevealFactsUnread, drawRevealPicture, readRevealCard } from "@/app/_og/revealPicture";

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
/** How long the day's post waits for its video once the run is started: past it, the picture goes. */
const VIDEO_WAIT_S = 20 * 60;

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
 * - **A post with its link is scheduled, about 90 seconds ahead:** X's rules refuse a link in a post
 *   sent "now" (lib/typefully). One that fails then goes out at a later run without its link
 *   (`resendWithoutLinks`).
 * - **Only after today's reveal** (lib/telegramRecap `readRecap`), and never a word held back in a
 *   set (decisions.md #97): that day's post names no word, and its card lies face down. A reveal
 *   whose word couldn't be read waits for a later run.
 * - **No player is named,** and no player data goes to Typefully: the posts say "A player".
 * - **The reveal's picture is drawn here** (app/_og/revealPicture, decisions.md #130): the day's
 *   card beside a tag with the day and the jackpot, from the facts this run read. If it can't be
 *   drawn, the word's saved picture goes up in its place; without either the words go alone, and
 *   the log says why. A Mythic word's picture is its saved card, as its maker shows it.
 * - **The reveal carries the share video when it can** (decisions.md #132; lib/videoRun, the
 *   "Reveal video" workflow): the first run that reads the reveal reads the card's facts whole and
 *   starts a GitHub run that makes the video in headless Chrome from the live site; later runs wait
 *   for it, for `VIDEO_WAIT_S` at most from the start (the mark's age, by the database's clock).
 *   The video goes up in place of the picture. The picture goes instead when there is no token, the
 *   day is held back (its word never reaches GitHub, where a run is public), the run fails or is
 *   late, the video can't be fetched or uploaded, or X turns the post with it down (then the post
 *   goes again at once with its picture). After a refused post or a run GitHub wouldn't start,
 *   every later run of the day skips the video (`reveal-video`, `<day>:picture`).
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

  await resendWithoutLinks();
  const reveal = await postReveal();
  const mythic = await postMythic(lastStart);
  const milestone = await postMilestone(lastStart);
  const ok = reveal !== "failed" && reveal !== "refused" && mythic.failed === 0 && milestone !== "failed" && milestone !== "refused";
  return NextResponse.json({ ok, reveal, mythic: mythic.posted, milestone }, { status: ok ? 200 : 500 });
}

/** The card as a picture on Typefully, or none (the words go alone): the log says why. */
async function picture(card: NonNullable<XPost["card"]>, url: string): Promise<string[]> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(ALERT_CARD_WAIT_MS) });
    if (!res.ok) throw new Error(`the card answered ${res.status}`);
    return [await uploadMedia(await res.arrayBuffer(), `${card.word.toLowerCase()}.png`, card.alt)];
  } catch (err) {
    const why = err instanceof Error && err.name === "TimeoutError" ? `not drawn within ${ALERT_CARD_WAIT_MS / 1000} s` : String(err instanceof Error ? err.message : err).slice(0, 160);
    console.warn(`[cron/x-posts] ${card.word}: no picture (${why})`);
    return [];
  }
}

/**
 * Claims the mark, then publishes. "posted", "taken" (made already, or can't tell), "refused"
 * (Typefully or X said no: the mark is given back), or "failed" (it may be out: the mark stays).
 */
async function send(kind: "reveal" | "mythic" | "milestone", mark: string, post: XPost, mediaIds: string[], reply?: string | null): Promise<"posted" | "taken" | "refused" | "failed"> {
  if ((await claimMark(X_MARK_ACCOUNT, kind, mark)) !== "claimed") return "taken";
  try {
    // A Mythic word's mark holds its player's transaction, and no player data goes to Typefully.
    const named = kind === "mythic" ? "claim" : mark;
    const { url, scheduledFor } = await publishPost(post.text, mediaIds, fetch, undefined, reply ? { text: reply, kind, mark: named } : null);
    console.log(`[cron/x-posts] ${kind} ${mark}: ${scheduledFor ? `scheduled with its link for ${scheduledFor}` : url ? `published (${url})` : "handed to X; not published yet when we stopped asking"}${mediaIds.length ? "" : ", without a picture"}`);
    return "posted";
  } catch (err) {
    // Typefully's or X's own "no": nothing was posted, so a later run may try again.
    const refused = err instanceof TypefullyRefused || err instanceof TypefullyPostFailed;
    if (refused) await releaseMark(X_MARK_ACCOUNT, kind, mark);
    console.error(`[cron/x-posts] ${kind} ${mark} not posted:`, String(err instanceof Error ? err.message : err).slice(0, 300));
    return refused ? "refused" : "failed";
  }
}

/**
 * A scheduled post that X turned down after all (lib/typefully): it goes out now without its link.
 * A plain no from Typefully (a rate limit, say) made nothing, so the next run tries again, for the
 * hour the failed post is listed. The second try is titled too: if X turns that down as well, a
 * later run finds it. The daily reveal may have failed over its video, so today's mark is then given
 * back, once, and the day is posted with its picture. Never in the way of today's posts.
 */
async function resendWithoutLinks(): Promise<void> {
  try {
    for (const p of await listFailedAutoPosts()) {
      if ((await claimMark(X_MARK_ACCOUNT, "resend", String(p.id))) !== "claimed") continue;
      if (p.again) {
        console.error(`[cron/x-posts] ${p.kind} ${p.mark}: failed as scheduled, and again without its link`);
        // Only today's: postReveal never goes back to a past day.
        const today = p.kind === "reveal" && p.mark === String(Math.floor(Date.now() / DAY_MS));
        if (today && (await claimMark(X_MARK_ACCOUNT, "reveal-video", `${p.mark}:picture`)) === "claimed") await releaseMark(X_MARK_ACCOUNT, "reveal", p.mark);
        continue;
      }
      try {
        const { url } = await publishPost(p.text, p.mediaIds, fetch, undefined, { text: null, kind: p.kind, mark: p.mark });
        console.warn(`[cron/x-posts] ${p.kind} ${p.mark}: failed as scheduled, sent again without its link${url ? ` (${url})` : ""}`);
      } catch (err) {
        if (err instanceof TypefullyRefused) await releaseMark(X_MARK_ACCOUNT, "resend", String(p.id));
        console.error(`[cron/x-posts] ${p.kind} ${p.mark}: failed as scheduled, and the second try didn't go:`, String(err instanceof Error ? err.message : err).slice(0, 300));
      }
    }
  } catch (err) {
    console.warn("[cron/x-posts] couldn't ask for failed posts:", String(err instanceof Error ? err.message : err).slice(0, 200));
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
  const reply = draw.held || !draw.word
    ? shareCardReply(null, `${SITE_URL}/play`)
    : shareCardReply(draw.word, showcaseUrl(draw.word.toLowerCase(), DEFAULT_SCENE));
  const video = await revealVideo(draw, recap.day);
  // A fact on the card couldn't be read: nothing is claimed or started, and the next run tries again.
  if (video === "facts_unread") return video;
  if (video.state === "pending") {
    console.log(`[cron/x-posts] reveal ${recap.day}: waiting for its video (${video.why})`);
    return "video_pending";
  }
  if (video.state === "ready") {
    const sent = await send("reveal", String(recap.day), post, [video.mediaId], reply);
    if (sent !== "refused") return sent;
    // Turned down with the video: the post goes with its picture, now and at every later run today.
    await claimMark(X_MARK_ACCOUNT, "reveal-video", `${recap.day}:picture`);
    console.warn(`[cron/x-posts] reveal ${recap.day}: the post with its video was turned down; posting it with its picture`);
  } else if (video.why) console.log(`[cron/x-posts] reveal ${recap.day}: no video (${video.why}); posting it with its picture`);
  const media = await revealMedia(draw, pot, recap.day, post);
  // A fact on the card couldn't be read: nothing is claimed, and the next run tries again.
  if (media === "facts_unread") return media;
  return send("reveal", String(recap.day), post, media, reply);
}

type RevealVideo = { state: "none"; why: string | null } | { state: "pending"; why: string } | { state: "ready"; mediaId: string };

/**
 * The day's video (decisions.md #132): started at the first run that reads the reveal, then
 * waited for. "none" means the post goes with its picture (`why` says why, null when there is no
 * token: nothing to log every day). Never for a held-back day: its word would be public on GitHub.
 */
async function revealVideo(draw: Parameters<typeof revealXPost>[0], day: number): Promise<RevealVideo | "facts_unread"> {
  const none = (why: string | null): RevealVideo => ({ state: "none", why });
  if (!videoRunsConfigured()) return none(null);
  if (draw.held || !draw.word) return none("the day's word is held back");
  const word = draw.word.toLowerCase();
  if ((await hasMark(X_MARK_ACCOUNT, "reveal-video", `${day}:picture`)) !== false) return none("the video was turned down today, or that can't be told");
  const age = await markAgeSeconds(X_MARK_ACCOUNT, "reveal-video", String(day));
  if (age === null) return none("whether the run was started can't be told");
  if (age === undefined) {
    // Not started: the card's facts, read whole (the picture's own reads), go to the run.
    let card;
    try {
      card = await readRevealCard(word);
    } catch (err) {
      if (err instanceof RevealFactsUnread) {
        console.warn(`[cron/x-posts] reveal: ${err.message}; trying at the next run`);
        return "facts_unread";
      }
      return none(`the card couldn't be read (${String(err instanceof Error ? err.message : err).slice(0, 120)})`);
    }
    if (!card.tier) return none("not a dictionary word");
    const claim = await claimMark(X_MARK_ACCOUNT, "reveal-video", String(day));
    if (claim === "taken") return { state: "pending", why: "another run started it" };
    if (claim !== "claimed") return none("no mark could be kept for the run");
    try {
      const id = await startVideoRun({ word, day, tier: card.tier, gild: card.level });
      return { state: "pending", why: `started${id ? ` run ${id}` : ""}` };
    } catch (err) {
      // No video is coming: the post goes with its picture, now and at every later run today (Bugbot
      // on #596: a later run would otherwise wait out the deadline for a run that never started).
      await claimMark(X_MARK_ACCOUNT, "reveal-video", `${day}:picture`);
      return none(`GitHub didn't start the run (${String(err instanceof Error ? err.message : err).slice(0, 120)})`);
    }
  }
  const run = await readVideoRun(day);
  if (run.state === "ready") {
    try {
      return { state: "ready", mediaId: await uploadMedia(run.bytes, `${word}.mp4`, `The Lexigotchi card for ${word.toUpperCase()}, turning over to show its back.`, fetch, VIDEO_READY_MS) };
    } catch (err) {
      return none(`Typefully didn't take the video (${String(err instanceof Error ? err.message : err).slice(0, 120)})`);
    }
  }
  if (run.state === "failed") return none(run.why);
  return age < VIDEO_WAIT_S ? { state: "pending", why: run.why } : none(`no video ${Math.round(age / 60)} minutes after the start (${run.why})`);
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
      return [await uploadMedia(await drawRevealPicture(text), `${text.word?.toLowerCase() ?? "reveal"}.png`, text.alt)];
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
    const wordText = showcaseWordText(claim.word, claim.upper);
    const scene = face ?? DEFAULT_SCENE;
    const post = mythicXPost(claim.word, tier, facts?.counts[tier] ?? null, left, NETWORK.isTestnet);
    const url = showcaseCardUrl(wordText, "x", scene, true, undefined, collab.get?.(claim.word.toUpperCase())?.mark);
    const reply = shareCardReply(claim.word, showcaseUrl(wordText, scene));
    const media = post.card ? await picture(post.card, url) : [];
    const sent = await send("mythic", mark, post, media, reply);
    if (sent === "posted") out.posted.push(claim.word);
    if (sent === "failed" || sent === "refused") out.failed++;
  }
  return out;
}

/**
 * Post at most one newly crossed onchain milestone per cron run, paired with its 1920x1080
 * Collector's Broadside graphic (`app/_og/milestonePicture`).
 *
 * Guards:
 * - `X_MILESTONES=off` mutes milestone posts independently of daily reveal & Mythic alerts.
 * - Fails closed if `hasMark` cannot read the DB (`marks_unread`), so a DB blip never double-posts.
 * - Fails closed if the graphic fails to draw or upload (`picture_failed`): milestones always ship
 *   with their art, never as plain text.
 * - Burst-coalescing: if one surge crosses multiple thresholds on the same track, only the highest
 *   threshold is posted and its superseded lower marks are claimed right after so they never backfill.
 */
async function postMilestone(lastStart: number): Promise<string> {
  if (process.env.X_MILESTONES === "off") return "off";
  if (Date.now() > lastStart) return "budget";

  const snap = await readMilestoneSnapshot();
  if (!snap) return "unread";

  const rawCrossed = findCrossedMilestones(snap, new Set());
  if (rawCrossed.length === 0) return "none";

  // Check marks for every track that has crossed at least one threshold (including higher marks on
  // those tracks so we never backfill after a higher threshold was already posted).
  const marksToCheck = new Set<string>();
  for (const c of rawCrossed) {
    if (c.track === "firstGilded" || c.track === "firstHolo") {
      marksToCheck.add(c.mark);
    } else {
      for (const t of MILESTONE_THRESHOLDS[c.track]) marksToCheck.add(milestoneMark(c.track, t));
    }
  }

  const checked = await Promise.all(
    [...marksToCheck].map(async (m) => ({ mark: m, seen: await hasMark(X_MARK_ACCOUNT, "milestone", m) })),
  );
  if (checked.some((c) => c.seen === null)) return "marks_unread";

  const posted = new Set(checked.filter((c) => c.seen === true).map((c) => c.mark));
  const candidates = findCrossedMilestones(snap, posted);
  if (candidates.length === 0) return "done";

  const top = candidates[0];
  const { text, spec } = milestoneXPost(top, snap, NETWORK.isTestnet);

  let mediaId: string;
  try {
    const png = await drawMilestonePicture(spec);
    mediaId = await uploadMedia(png, spec.filename, spec.alt);
  } catch (err) {
    console.warn(`[cron/x-posts] milestone ${top.mark}: picture failed (${String(err instanceof Error ? err.message : err).slice(0, 160)})`);
    return "picture_failed";
  }

  const reply = top.word
    ? shareCardReply(top.word, showcaseUrl(top.word.toUpperCase(), DEFAULT_SCENE))
    : shareCardReply(null, `${SITE_URL}/play`);
  const sent = await send("milestone", top.mark, { text, card: null }, [mediaId], reply);
  if (sent === "posted" || sent === "failed") {
    for (const lower of top.supersedes) {
      await claimMark(X_MARK_ACCOUNT, "milestone", lower);
    }
  }
  return sent === "posted" ? top.mark : sent;
}
