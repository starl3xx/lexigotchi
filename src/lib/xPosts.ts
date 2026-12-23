/**
 * What the game's X account (@lexigotchi) posts by itself, through Typefully (lib/typefully,
 * `/api/cron/x-posts`). The owner let these go out without a go-ahead for each one (starl3xx,
 * 2026-12-05, decisions.md #127: "this can be autonomous... we can iterate on formats and stuff
 * after the posts are live"; "we can start on testnet, as long as it's clear"; "no names on X is
 * fine"). Every other post on X still waits for his go-ahead.
 *
 *   Today’s word: CRANE.
 *   Nobody held it staked and awake, so the jackpot rolls over. It’s now 221.65M $WORD.
 *
 * - **The daily reveal**, once a day after the keeper's run, with its picture (lib/revealPicture:
 *   the word's card beside a tag, or the card face down on a day whose word is held back in a set).
 *   A win says "A player held it", never who: a name would make Typefully a new service that
 *   receives player data. A held-back day names no word (decisions.md #97).
 * - **A Mythic word**, as it is made: "OXBOW has an owner. It’s one of the game’s 44 Mythic words,
 *   and 37 are left to claim." Never who made it.
 * - **On a test network it says so,** twice: the amount is "test $WORD", and a last line says the
 *   beta runs on Base Sepolia.
 * - **The house rules** (docs/messaging.md, tests/x-posts.test.ts): no dollar figure and no price
 *   talk, the jackpot carries "staked and awake", curly apostrophes, no em dashes, the Oxford
 *   comma, and never "draw" as a noun. No closest word and no care line: those are the player's own.
 */
import { fmtWord } from "./wordAmount";
import type { LastDraw } from "./telegramCommands";
import type { Tier } from "./economy";

/**
 * A post: its words, and the word whose saved card goes with it (null: none). The reveal's own
 * picture is drawn by the X job (app/_og/revealPicture); its `card` is the fallback.
 */
export interface XPost {
  text: string;
  card: { word: string; alt: string } | null;
}

/** The last line of every post on a test network. */
export const TESTNET_LINE = "🧪 Beta, on the Base Sepolia test network.";

/** X's limit for a post, in its weighted count (`xLength`). */
export const X_MAX = 280;

/**
 * A post's length as X counts it (twitter-text's weights): 1 for Latin and most punctuation (the
 * curly apostrophe among them), 2 for anything else, an emoji included. "…" counts 2.
 */
export function xLength(text: string): number {
  let n = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    n += c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247) ? 1 : 2;
  }
  return n;
}

const unit = (testnet: boolean) => (testnet ? "test $WORD" : "$WORD");

function withNetwork(lines: string[], testnet: boolean): string {
  return (testnet ? [...lines, TESTNET_LINE] : lines).join("\n\n");
}

/** The card's description, for a screen reader on X. */
function cardAlt(word: string): string {
  return `The Lexigotchi card for ${word}: the word spelled in letter characters on an engraved card.`;
}

/**
 * The daily reveal. `pot` is the jackpot now, in whole $WORD, or null when unread (then the post
 * says nothing about it). `newTheme`: a new bounty week's theme on its first day, else null.
 */
export function revealXPost(draw: LastDraw, pot: number | null, newTheme: string | null, testnet: boolean): XPost {
  const u = unit(testnet);
  const now = pot === null ? "" : ` It’s now ${fmtWord(pot)} ${u}.`;
  let head: string;
  if (draw.held) head = `Today’s word is part of an upcoming themed set, so nobody could hold it and the jackpot rolls over.${now}`;
  // The reveal couldn't be matched to its word: the caller doesn't post (a later run may read it).
  else if (!draw.word) throw new Error("revealXPost: no word to name");
  else if (draw.winner) {
    const next = pot === null ? "" : ` The next one starts at ${fmtWord(pot)} ${u}.`;
    head = `Today’s word: ${draw.word}.\nA player held it, staked and awake, and won the jackpot: ${fmtWord(draw.winner.amount)} ${u}.${next}`;
  } else head = `Today’s word: ${draw.word}.\nNobody held it staked and awake, so the jackpot rolls over.${now}`;
  const card = draw.held || !draw.word ? null : { word: draw.word, alt: cardAlt(draw.word) };
  // The bounty's line is the first to go when the post is too long for X (the network's line never is).
  const full = withNetwork(newTheme ? [head, `A new bounty week starts today. The theme: ${newTheme}.`] : [head], testnet);
  return { text: xLength(full) <= X_MAX ? full : withNetwork([head], testnet), card };
}

/**
 * A word of the rarest tier has an owner. `offered`: how many words of the tier the game offers
 * (never the dictionary's count: a word held back for a set isn't out there yet, decisions.md
 * #111), or null when unread. `left`: how many of them nobody holds now, or null when unread.
 */
export function mythicXPost(word: string, tier: Tier, offered: number | null, left: number | null, testnet: boolean): XPost {
  const which = offered === null ? `It’s ${/^[AEIOU]/.test(tier) ? "an" : "a"} ${tier} word` : `It’s one of the game’s ${offered.toLocaleString("en-US")} ${tier} words`;
  const rest = offered === null || left === null ? "." : left <= 0 ? ", and it was the last one left to claim." : `, and ${left.toLocaleString("en-US")} ${left === 1 ? "is" : "are"} left to claim.`;
  return { text: withNetwork([`${word} has an owner. ${which}${rest}`], testnet), card: { word, alt: cardAlt(word) } };
}

/**
 * Self-reply that goes out with the main tweet, beneath it (scheduled together: lib/typefully), so the main post keeps its native image or
 * video (full X feed reach, no first-unfurl blank risk) while readers still get a clickable share
 * card straight to the word's page (or `/play` on a held-back reveal day, naming no word).
 */
export function shareCardReply(word: string | null, url: string): string {
  return word ? `See ${word.toUpperCase()} on Lexigotchi:\n${url}` : `Play Lexigotchi:\n${url}`;
}
