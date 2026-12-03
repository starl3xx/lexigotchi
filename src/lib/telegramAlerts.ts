/**
 * The beta group's alert when someone makes a Mythic word (starl3xx, 2026-11-26: "would also be
 * cool to get notifications when mythic words are spelled"): a post from @lexigotchi_bot with the
 * word's card, within minutes of the claim (`/api/cron/telegram-alerts`, every five minutes).
 *
 *   💎 Mythic word
 *   ----------------
 *   ann just made OXBOW, one of the game’s 44 Mythic words. 37 are left to claim.
 *
 * - **The word links to its card** (the owner, 2026-12-02: "could also include a link to the card's
 *   share URL, like ZIPPY links to https://lexigotchi.fun/s/zippy?scene=space or whatever I have it
 *   set as"): the word is a `text_link` to the link the game's Share gives (`showcaseUrl`), on the
 *   face its maker picked for it when the post goes out (`readFace`: no pick is the stock card, as
 *   in the game; picks that can't be read name no face). The picture shows a PICKED face; without
 *   a pick it stays as it always was (it names no face, which the card route draws as the Stage).
 * - **The maker is TAGGED where the rule allows** (decisions.md #116; the owner, 2026-12-02: "Tag me
 *   on leaderboards and bot posts"): lib/telegramTags, the `/leaderboard`'s own rule, with no ten
 *   minutes of quiet (a post comes once per claim). Otherwise their game name, never with an "@".
 *
 * - **Only the rarest tier.** The dictionary has 50 Mythic words, so this can't become a feed. To
 *   alert on another tier, add it to `ALERT_TIERS`; the words below name whichever tier the word has.
 * - **The count is of the words the game offers** (decisions.md #111: a held word is never counted
 *   where a player reads it), so it grows as sets come out. When they can't be read, no number:
 *   "ann just made OXBOW, a Mythic word." Never the whole dictionary's count.
 * - **How many are left** (the owner, 2026-12-02: "X mythics left to claim"): the words of its tier
 *   on offer that nobody holds, asked of the chain once a run (`readOfferFacts`, Words `exists`, so
 *   a dissolved word is left again). The last one says so. Left out when the chain can't say.
 * - **Only a fresh claim** (`ALERT_WINDOW_S`): the post says "just". A claim older than the window
 *   (the check was down, or this is the first run after a deploy) is never announced late.
 * - **Public game facts only,** sent with no parse mode: the heading is bold by an entity, so a
 *   player's name can't be read as formatting. A game name is never written with an "@" (in
 *   Telegram that mentions whoever has that username there): only a tag of the maker's own linked
 *   account is.
 * - **House copy rules** (tests/telegram-alerts.test.ts): curly apostrophes, no em dashes.
 */
import type { Tier } from "./economy";
import { tierCountsIn, tierWith, type CollabWords } from "./rarity";
import { offeredSoon } from "./raritySoon";
import { showcaseCardUrl, showcaseUrl, showcaseWordText } from "./showcase";
import { DEFAULT_SCENE, storedScene, type SceneId } from "./scenes";
import { mentionName, type TgMention } from "./telegram";
import { tagStates, within, type ShownName } from "./telegramTags";
import { readClaimsBetween, type Claim } from "./onchain/claims";
import { readChainTime } from "./onchain/reads";

/** The tiers whose words are announced when made. */
export const ALERT_TIERS: readonly Tier[] = ["Mythic"];

/**
 * How old a claim may be and still be announced, in seconds. Wider than the check's cadence (five
 * minutes) several times over, so a run or two that fail lose nothing; narrow enough that "just"
 * stays true.
 */
export const ALERT_WINDOW_S = 30 * 60;

/** The most alerts one run posts: the rest are still fresh at the next run, five minutes on. */
export const ALERTS_PER_RUN = 3;

/**
 * How long an alert waits for its card's picture before the words go alone. The picture is the
 * saved one, 1920 px wide since the 1080p exports (#536), and a claimed word's takes about 12.5 s
 * to draw on a warm server (measured 2026-12-02). The wait was 15 s: WHIZZ, WOJAK, and ZIPPY went
 * out without their cards that evening, WOJAK's post exactly 15 s after WHIZZ's in the same run.
 */
export const ALERT_CARD_WAIT_MS = 45_000;

/**
 * No new alert is started this long after a run began (counted from the route's first line, so the
 * chain's reads before the first alert count too): the route's `maxDuration` must hold the
 * last one started at its worst (its reads, `ALERT_CARD_WAIT_MS`, and every send's wait), or a run
 * could be stopped after claiming a mark and before its post. The rest are still fresh at the next
 * run. `tests/telegram-alerts.test.ts` holds the sum.
 */
export const ALERT_RUN_BUDGET_MS = 120_000;

/**
 * The heading, in the update posts' own shape (.github/scripts/tester-note.mjs): a bold label over
 * a line of hyphens about as wide as it (16 in SF Pro for "💎 Mythic word"; measure again if a
 * label changes). The label is the word's own tier.
 */
const HEADING: Partial<Record<Tier, { emoji: string; rule: number }>> = { Mythic: { emoji: "💎", rule: 16 } };
const PLAIN_HEADING = { emoji: "💎", rule: 16 };

/** True for a claim worth an alert: a word of an alerted tier, as the game treats it (`collab`: lib/rarity.ts). */
export function isAlertWord(word: string, collab: CollabWords): boolean {
  return ALERT_TIERS.includes(tierWith(word, collab));
}

/**
 * The alert for one claim: its words (the photo's caption, or the message when the card can't be
 * drawn), where its heading's label, its maker's tag, and its word's link sit (UTF-16 offsets,
 * counted as the words are put together, never searched for: a name can hold the word), and the
 * card's address, in the case the word was made in. Pure.
 * `maker`: their game name, or a tag of their Telegram account (`mention`: a `text_mention`).
 * `offered`: how many words of each tier the game offers (`tierCountsIn` over `offeredSoon`), or
 * null when that can't be read. `left`: how many words of the word's tier on offer nobody holds,
 * the made word not among them (`readOfferFacts`), or null when the chain couldn't say. `pick`: the
 * face the maker picked for the word (`readFace`), null for none (the link names the stock card, as
 * the game's Share does, and the picture names no face, as before), or undefined when the picks
 * couldn't be read (neither names a face).
 */
export function alertPost(
  claim: Pick<Claim, "word" | "upper">,
  maker: string | ShownName,
  collab: CollabWords & { get?(word: string): { mark: string } | undefined },
  offered: Readonly<Record<Tier, number>> | null,
  left: number | null = null,
  pick?: SceneId | null,
): { text: string; bold: { offset: number; length: number }[]; mentions: TgMention[]; links: { offset: number; length: number; url: string }[]; link: string; photoUrl: string } {
  const who = typeof maker === "string" ? { text: maker } : maker;
  const tier = tierWith(claim.word, collab);
  const { emoji, rule } = HEADING[tier] ?? PLAIN_HEADING;
  const head = `${emoji} `;
  const label = `${tier} word`;
  const which = offered ? `one of the game’s ${offered[tier].toLocaleString("en-US")} ${tier} words` : `${/^[AEIOU]/.test(tier) ? "an" : "a"} ${tier} word`;
  const top = `${head}${label}\n${"-".repeat(rule)}\n`;
  const made = `${top}${who.text} just made `;
  const shown = showcaseWordText(claim.word, claim.upper);
  const link = showcaseUrl(shown, pick === null ? DEFAULT_SCENE : pick);
  return {
    text: `${made}${claim.word}, ${which}.${offered && left !== null ? ` ${leftLine(left)}` : ""}`,
    bold: [{ offset: head.length, length: label.length }],
    mentions: who.mention !== undefined ? [{ type: "text_mention", offset: top.length, length: who.text.length, user: { id: who.mention } }] : [],
    links: [{ offset: made.length, length: claim.word.length, url: link }],
    link,
    photoUrl: showcaseCardUrl(shown, "x", pick ?? undefined, true, undefined, collab.get?.(claim.word.toUpperCase())?.mark),
  };
}

/**
 * The face the holder's profile picked for a word (lib/db/wordPicks, keyed by the word in capitals;
 * a retired face reads as the stock card, as in the game), null when it picked none, or undefined
 * when the picks can't be read in `ms` (a read that fails is never "no pick"). Never throws.
 */
export async function readFace(owner: string, word: string, ms = 3_000): Promise<SceneId | null | undefined> {
  const { scenePicksFor } = await import("./db/wordPicks");
  const picks = await within(scenePicksFor([owner]), ms);
  if (!picks) return undefined;
  const pick = picks.find((p) => p.word.toUpperCase() === word.toUpperCase());
  return pick ? (storedScene(pick.scene) ?? DEFAULT_SCENE) : null;
}

/** How many of the tier are left to claim, after this one. */
export function leftLine(left: number): string {
  if (left <= 0) return "That was the last one left to claim.";
  return `${left.toLocaleString("en-US")} ${left === 1 ? "is" : "are"} left to claim.`;
}

/**
 * What the alerts of one run say of the words on offer: how many of each tier the game offers, and
 * how many of each alerted tier nobody holds (Words `exists`, read now, so every claim the run tells
 * is already counted out), and which of those tiers' words somebody holds now (`held`). Null when the
 * words on offer can't be read; `left` leaves out a tier the chain couldn't answer for.
 */
export async function readOfferFacts(collab: CollabWords, ms = 5_000): Promise<{ counts: Record<Tier, number>; left: Partial<Record<Tier, number>>; held: ReadonlySet<string> } | null> {
  const words = await offeredSoon(ms);
  if (!words) return null;
  const left: Partial<Record<Tier, number>> = {};
  const held = new Set<string>();
  const { claimedAmong } = await import("./sets/server");
  for (const tier of ALERT_TIERS) {
    const ofTier = [...words].filter((w) => tierWith(w, collab) === tier);
    const claimed = await claimedAmong(ofTier).catch(() => null);
    if (!claimed) continue;
    left[tier] = ofTier.length - claimed.length;
    for (const w of claimed) held.add(w);
  }
  return { counts: tierCountsIn(words, collab), left, held };
}

/**
 * What was left of `claims[i]`'s tier at its own moment: what is left now, plus each LATER claim of
 * the run of that tier whose word somebody still holds (it was free when `claims[i]` was made). A
 * later word dissolved again is already counted as left now, so it is never added twice (Bugbot on
 * #542). A dissolve isn't read at all: a word held at that moment and dissolved since counts as left.
 */
export function leftAt(claims: readonly Pick<Claim, "word">[], i: number, collab: CollabWords, leftNow: number, held: ReadonlySet<string>): number {
  const tier = tierWith(claims[i].word, collab);
  const later = new Set(claims.slice(i + 1).map((c) => c.word).filter((w) => w !== claims[i].word && held.has(w) && tierWith(w, collab) === tier));
  return leftNow + later.size;
}

/** A claim's send-once mark: its own event, so a word made again after a dissolve is announced again. */
export function alertMark(claim: Pick<Claim, "transactionHash" | "logIndex">): string {
  return `${claim.transactionHash}:${claim.logIndex}`;
}

/** The fresh claims worth an alert, oldest first. Throws when the chain can't be read. */
export async function readAlertClaims(collab: CollabWords): Promise<Claim[]> {
  const now = await readChainTime();
  return (await readClaimsBetween(now - ALERT_WINDOW_S)).filter((c) => isAlertWord(c.word, collab));
}

/**
 * The maker's tag where lib/telegramTags allows one (the post goes to THE beta group), else null,
 * and in a few words why, for the log (never a name or an id). Never throws.
 */
export async function readMakerTag(owner: string): Promise<{ tag: ShownName | null; why: string }> {
  const read = await tagStates([owner]);
  if (!read.ok) return { tag: null, why: read.why === "links" ? "the links couldn’t be read" : "who turned tags off couldn’t be read" };
  const state = read.each[0];
  if (state === "unlinked") return { tag: null, why: "not linked" };
  if (state === "off") return { tag: null, why: "turned tags off" };
  if (state === "away") return { tag: null, why: "not in the group, or Telegram didn’t say" };
  const tag = mentionName(state.user);
  return tag ? { tag, why: "tagged" } : { tag: null, why: "no name to tag" };
}
