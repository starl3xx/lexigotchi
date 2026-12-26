/**
 * Telegram Inline Mode (`@lexigotchi_bot <query>`) so anyone in any Telegram chat can drop a live
 * engraved word card and availability link without adding the bot to the group.
 *
 * Guardrails:
 * - Held-back set words (decisions.md #111) NEVER return a card picture, rarity, or live status —
 *   only the single `heldLine(word)` article. While offered words can't be read, never guess.
 * - Never write "@" before a player name (in Telegram that mentions someone else).
 * - House copy rules: curly apostrophes, zero em dashes, zero USD figures for $WORD.
 */
import { isWord } from "./dictionary";
import { wordPlayPath } from "./gameLinks";
import { NETWORK } from "./onchain/network";
import { tierWith } from "./rarity";
import { collabSoon, offeredSoon } from "./raritySoon";
import { heldLine } from "./sets/copy";
import { showcaseUrl } from "./showcase";
import { SITE_URL } from "./site";
import type { InlineQueryResult } from "./telegram";
import { OFFER_UNREAD } from "./telegramCommands";
import { fmtWord } from "./wordAmount";
import type { WordAvailability } from "./wordAvailability";
import { readWordAvailability } from "./wordAvailabilityServer";

const INLINE_OFFER_WAIT_MS = 3_000;
const INLINE_LIVE_WAIT_MS = 2_000;
const PREFIX_LIMIT = 6;

function stripAt(label: string): string {
  return label.replace(/^@+/, "");
}

/**
 * Pure helper building the inline article result & buttons for an offered 5-letter word.
 *
 * Uses `InlineQueryResultArticle` with Telegram's `link_preview_options` pointing at `/s/[WORD]`
 * (`prefer_large_media` + `show_above_text`) rather than `InlineQueryResultPhoto`: Telegram's
 * inline photo type accepts JPEG only, whereas our `/s/[text]/card` renderer outputs PNG and
 * Telegram's webpage preview renders that PNG card cleanly above the text without a cold-fetch
 * timeout on `answerInlineQuery`.
 */
export function buildInlineWordResult(opts: {
  word: string;
  tier: string;
  availability: WordAvailability | null;
  testnet?: boolean;
}): InlineQueryResult {
  const W = opts.word.toUpperCase();
  const unit = opts.testnet ? "test $WORD" : "$WORD";
  const a = opts.availability;
  const shareUrl = showcaseUrl(W);

  let statusLine: string;
  let primaryText: string;
  let primaryUrl: string;
  let secondaryText: string;
  let secondaryUrl: string;

  if (a?.state === "unclaimed") {
    statusLine = `Unclaimed: nobody owns ${W} yet. Collect five letters and make it yours.`;
    primaryText = `Claim ${W}`;
    primaryUrl = `${SITE_URL}${wordPlayPath(W)}`;
    secondaryText = "View card";
    secondaryUrl = shareUrl;
  } else if (a?.state === "owned" && a.salePriceWord !== null) {
    statusLine = `For sale on the Market for ${fmtWord(a.salePriceWord)} ${unit}.`;
    primaryText = `See ${W} on the Market`;
    primaryUrl = `${SITE_URL}${wordPlayPath(W)}`;
    secondaryText = "View card";
    secondaryUrl = shareUrl;
  } else if (a?.state === "owned") {
    const holder = stripAt(a.ownerLabel);
    statusLine = `Owned by ${holder}. One of one on Base.`;
    primaryText = `View ${W} card`;
    primaryUrl = shareUrl;
    secondaryText = "Play Lexigotchi";
    secondaryUrl = `${SITE_URL}/play`;
  } else {
    statusLine = "One of one on Base.";
    primaryText = `View ${W} card`;
    primaryUrl = shareUrl;
    secondaryText = "Play Lexigotchi";
    secondaryUrl = `${SITE_URL}/play`;
  }

  const messageText = `${W} · ${opts.tier} word on Lexigotchi\n${statusLine}`;

  return {
    type: "article",
    id: `word-${W}`,
    title: `${W} · ${opts.tier}`,
    description: statusLine,
    input_message_content: {
      message_text: messageText,
      link_preview_options: {
        is_disabled: false,
        url: shareUrl,
        prefer_large_media: true,
        show_above_text: true,
      },
    },
    reply_markup: {
      inline_keyboard: [
        [
          { text: primaryText, url: primaryUrl },
          { text: secondaryText, url: secondaryUrl },
        ],
      ],
    },
  };
}

/** Build inline results for any user query typed after `@lexigotchi_bot`. */
export async function inlineResultsFor(rawQuery: string): Promise<InlineQueryResult[]> {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return [
      {
        type: "article",
        id: "play",
        title: "Play Lexigotchi",
        description: "Collect letter characters, raise them to UPPERCASE, and own 1-of-1 words on Base.",
        input_message_content: {
          message_text: `Lexigotchi is a word-pet game on Base. Collect little letter characters, raise them to UPPERCASE, and spell words nobody else can own.\n${SITE_URL}/play`,
        },
        reply_markup: {
          inline_keyboard: [[{ text: "Play Lexigotchi", url: `${SITE_URL}/play` }]],
        },
      },
      {
        type: "article",
        id: "check",
        title: "Check any 5-letter word",
        description: "Type a 5-letter word after the bot name to drop its live engraved card.",
        input_message_content: {
          message_text: `Every 5-letter word in Lexigotchi has one owner on Base. Check if yours is still unclaimed:\n${SITE_URL}/#preview-cards`,
        },
        reply_markup: {
          inline_keyboard: [[{ text: "Try a word", url: `${SITE_URL}/#preview-cards` }]],
        },
      },
    ];
  }

  if (!/^[A-Za-z]{1,5}$/.test(trimmed)) {
    return [
      {
        type: "article",
        id: "bad-query",
        title: "Type a 5-letter word",
        description: "Enter 1 to 5 plain letters to search the Lexigotchi dictionary.",
        input_message_content: {
          message_text: `Check any 5-letter word on Lexigotchi:\n${SITE_URL}/#preview-cards`,
        },
        reply_markup: {
          inline_keyboard: [[{ text: "Try a word", url: `${SITE_URL}/#preview-cards` }]],
        },
      },
    ];
  }

  const upper = trimmed.toUpperCase();

  // Exact 5-letter lookup: check dictionary, held-back guard, then live availability + photo card.
  if (upper.length === 5) {
    if (!isWord(upper)) {
      return [
        {
          type: "article",
          id: `none-${upper}`,
          title: `${upper} isn’t in the dictionary`,
          description: "Try another 5-letter word to drop its Lexigotchi card.",
          input_message_content: {
            message_text: `${upper} isn’t in the Lexigotchi dictionary. Browse all words in the game:\n${SITE_URL}/play`,
          },
          reply_markup: {
            inline_keyboard: [[{ text: "Play Lexigotchi", url: `${SITE_URL}/play` }]],
          },
        },
      ];
    }

    const [offered, collab] = await Promise.all([offeredSoon(INLINE_OFFER_WAIT_MS), collabSoon()]);
    if (!offered) {
      return [
        {
          type: "article",
          id: "offer-unread",
          title: `${upper} · Lexigotchi`,
          description: OFFER_UNREAD,
          input_message_content: { message_text: OFFER_UNREAD, link_preview_options: { is_disabled: true } },
        },
      ];
    }
    if (!offered.has(upper)) {
      const line = heldLine(upper);
      return [
        {
          type: "article",
          id: `held-${upper}`,
          title: upper,
          description: line,
          input_message_content: { message_text: line, link_preview_options: { is_disabled: true } },
        },
      ];
    }

    const availability = await readWordAvailability(upper, INLINE_LIVE_WAIT_MS).catch(() => null);
    const tier = tierWith(upper, collab);
    return [buildInlineWordResult({ word: upper, tier, availability, testnet: NETWORK.isTestnet })];
  }

  // 1-4 letter prefix suggestions: offered words only, zero chain RPC fan-out.
  const [offered, collab] = await Promise.all([offeredSoon(INLINE_OFFER_WAIT_MS), collabSoon()]);
  if (!offered) return [];

  const matches: string[] = [];
  for (const w of offered) {
    if (w.startsWith(upper)) {
      matches.push(w);
      if (matches.length >= PREFIX_LIMIT) break;
    }
  }
  matches.sort();

  if (matches.length === 0) {
    return [
      {
        type: "article",
        id: `empty-${upper}`,
        title: `No offered words starting with ${upper}`,
        description: "Try different letters.",
        input_message_content: {
          message_text: `Check any 5-letter word on Lexigotchi:\n${SITE_URL}/#preview-cards`,
        },
      },
    ];
  }

  return matches.map((w) => {
    const tier = tierWith(w, collab);
    const url = showcaseUrl(w);
    return {
      type: "article",
      id: `prefix-${w}`,
      title: `${w} · ${tier}`,
      description: `Share ${w} on Lexigotchi (type all 5 letters for live availability)`,
      input_message_content: {
        message_text: `${w} · ${tier} word on Lexigotchi`,
        link_preview_options: {
          is_disabled: false,
          url,
          prefer_large_media: true,
          show_above_text: true,
        },
      },
      reply_markup: {
        inline_keyboard: [
          [
            { text: `View ${w}`, url },
            { text: "Open in game", url: `${SITE_URL}${wordPlayPath(w)}` },
          ],
        ],
      },
    };
  });
}
