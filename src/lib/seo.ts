/**
 * Pure SEO + AEO (Answer Engine Optimization) builders for Lexigotchi.
 *
 * - Every numeric fact (dictionary counts, roll odds, USD targets, care days, free letters) is
 *   derived from `howItWorks.ts`, `params.ts`, and `site.ts` so search structured data and
 *   `/llms.txt` can never drift from the live game.
 * - Imports zero wallet or browser code, so Server Components (`LandingPage`) and route handlers
 *   stay lightweight and clean.
 */
import { DEFAULT_PARAMS, prestigeStageFeeUsd } from "@/lib/params";
import {
  CLAIMABLE,
  CLAIM_FROM,
  CLAIM_TOP,
  FREE_DAILIES,
  FREE_PACK,
  HELD,
  HOW_IT_WORKS,
  LADDER,
  WORDS,
  days,
  pct,
  usd,
} from "@/lib/howItWorks";
import { DOCS_URL, PRELAUNCH, PRIVACY_URL, SITE_CARD_URL, SITE_URL, TERMS_URL, X_URL } from "@/lib/site";
import { isChainBacked, isRealEconomy } from "@/lib/onchain/gameMode";
import { NETWORK } from "@/lib/onchain/network";

export const WORD_TOKEN_ADDRESS = "0x304e649e69979298bd1aee63e175adf07885fb4b";
export const GITHUB_URL = "https://github.com/starl3xx/lexigotchi";
export const LHAW_URL = "https://letshaveaword.fun";
export const STUDIO_URL = "https://starl3xx.fun";

const fraction = (x: number) => (x === 0.5 ? "half as much" : `${pct(x)} as much`);

export interface FaqEntry {
  q: string;
  a: string;
}

/**
 * The 5 landing-page FAQ entries, shared between the visible `#faq` section and `FAQPage` JSON-LD
 * so structured data always matches on-page copy.
 */
export function landingFaqItems(opts: { xOn: boolean }): FaqEntry[] {
  const care = DEFAULT_PARAMS.care;
  return [
    {
      q: "Do I need a Farcaster account?",
      a: opts.xOn
        ? `No. Your wallet is your account. Linking Farcaster is optional. The free letters (a pack of ${FREE_PACK} plus ${FREE_DAILIES} daily letters) need Farcaster, X, or a Coinbase-verified wallet.`
        : `No. Your wallet is your account. Linking Farcaster is optional, and it unlocks the free letters: a pack of ${FREE_PACK} plus ${FREE_DAILIES} daily letters.`,
    },
    {
      q: "What is $WORD?",
      a: "$WORD is the token on Base behind Lexigotchi and Let’s Have A Word! It pays for packs, rolls, words, and waking them, and it funds the daily jackpot. Your all-UPPERCASE words earn it every day, paid to you automatically.",
    },
    {
      q: "Can a roll cost me my letter?",
      a: "Never. A failed roll leaves your letter exactly as it was, and your odds on that letter go up for the next try.",
    },
    {
      q: "Is the jackpot fair?",
      a: "Rolls use a commit and reveal, and every daily word comes from a sequence committed onchain before launch. Nobody can change a future answer.",
    },
    {
      q: "What happens if I stop waking a word?",
      a: `After ${days(care.peckishAfterDays)} it gets sleepy and earns ${fraction(care.peckishYieldFactor)}. After ${days(care.hungryAfterDays)} it’s asleep: it earns nothing and sits out the jackpot until you wake it.`,
    },
  ];
}

/**
 * Combined Schema.org `@graph` JSON-LD for the landing page:
 * `Organization` + `WebSite` + `VideoGame` + `FAQPage`.
 */
export function landingJsonLd(opts: { xOn: boolean }) {
  const faq = landingFaqItems(opts);
  const orgId = `${SITE_URL}/#organization`;
  const siteId = `${SITE_URL}/#website`;
  const gameId = `${SITE_URL}/#game`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": orgId,
        name: "Starl3xx Labs",
        url: STUDIO_URL,
        logo: `${SITE_URL}/icon-512.png`,
        sameAs: [X_URL, GITHUB_URL, LHAW_URL, STUDIO_URL],
      },
      {
        "@type": "WebSite",
        "@id": siteId,
        name: "Lexigotchi",
        url: SITE_URL,
        description: "Collect letters, raise them, and spell words only you can own.",
        inLanguage: "en",
        publisher: { "@id": orgId },
      },
      {
        "@type": ["VideoGame", "WebApplication"],
        "@id": gameId,
        name: "Lexigotchi",
        alternateName: "Lexigotchi Word-Pet Game",
        url: `${SITE_URL}/play`,
        image: SITE_CARD_URL,
        description:
          "Lexigotchi is an onchain word-pet game on Base. Collect living letter characters, raise them to UPPERCASE, lock five letters into a one-of-one word card, and wake your staked words daily for $WORD earnings and the daily jackpot.",
        applicationCategory: "GameApplication",
        genre: ["Word Game", "Collectible Game", "Virtual Pet"],
        operatingSystem: "Any",
        gamePlatform: ["Web Browser", "Base", "Farcaster Mini App"],
        playMode: "MultiPlayer",
        inLanguage: "en",
        isAccessibleForFree: true,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
          availability: PRELAUNCH ? "https://schema.org/PreOrder" : "https://schema.org/InStock",
        },
        publisher: { "@id": orgId },
        sameAs: [X_URL, GITHUB_URL, DOCS_URL],
      },
      {
        "@type": "FAQPage",
        "@id": `${SITE_URL}/#faq`,
        mainEntity: faq.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      },
    ],
  };
}

/** Serialize JSON-LD safely for inline `<script type="application/ld+json">` tags. */
export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Word-specific meta description for `/s/[text]` share pages.
 * Only adds rarity and card number when the dictionary word is CURRENTLY owned onchain
 * (never leaks info about unclaimed, dissolved, or held-back words).
 */
export function wordShareDescription(opts: {
  word: string;
  isDictWord: boolean;
  claimed: boolean;
  cardNumber: number | null;
  tier: string | null;
}): string {
  if (opts.isDictWord && opts.claimed && opts.cardNumber !== null && opts.tier) {
    return `${opts.word} is one-of-one ${opts.tier} word card #${opts.cardNumber.toLocaleString("en-US")} in Lexigotchi, a word-pet game on Base.`;
  }
  return "Lexigotchi is a word-pet game on Base. Collect letters, raise them, and spell words only you can own.";
}

/**
 * Schema.org `@graph` JSON-LD (`CreativeWork` + `BreadcrumbList`) for currently claimed dictionary
 * word pages (`/s/<WORD>`). Only emit when live onchain ownership is confirmed.
 */
export function wordShareJsonLd(opts: {
  word: string;
  url: string;
  imageUrl: string;
  tier: string;
  cardNumber: number | null;
  ownerLabel?: string | null;
  ownerUrl?: string | null;
  stage?: string | null;
}) {
  const description = wordShareDescription({
    word: opts.word,
    isDictWord: true,
    claimed: true,
    cardNumber: opts.cardNumber,
    tier: opts.tier,
  });
  const work: Record<string, unknown> = {
    "@type": "CreativeWork",
    "@id": `${opts.url}#card`,
    name: `${opts.word} · a word on Lexigotchi`,
    description,
    url: opts.url,
    image: opts.imageUrl,
    inLanguage: "en",
    isPartOf: { "@id": `${SITE_URL}/#game` },
    additionalProperty: [
      { "@type": "PropertyValue", name: "Rarity", value: opts.tier },
      ...(opts.cardNumber !== null ? [{ "@type": "PropertyValue", name: "Card number", value: opts.cardNumber }] : []),
      ...(opts.stage ? [{ "@type": "PropertyValue", name: "Ascension", value: opts.stage }] : []),
    ],
  };
  if (opts.ownerLabel && opts.ownerUrl) {
    work.maintainer = { "@type": "Person", name: opts.ownerLabel, url: opts.ownerUrl };
  }
  return {
    "@context": "https://schema.org",
    "@graph": [
      work,
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Lexigotchi", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: opts.word, item: opts.url },
        ],
      },
    ],
  };
}

/**
 * Root `/llms.txt` manifest (https://llmstxt.org) for AI answer engines and coding/research agents.
 * Every number and network/economy state is derived from live game parameters so it reflects the
 * active deployment (Base Sepolia beta vs Base mainnet) automatically.
 */
export function buildLlmsTxt(): string {
  const p = DEFAULT_PARAMS;
  const packUsd = usd(p.prices.pack);
  const rollUsd = usd(p.prices.roll);
  const wakeUsd = usd(p.prices.snack);
  const ascendFromUsd = usd(prestigeStageFeeUsd(0));
  const dailySharePct = pct(p.staking.dailyDistributionRate);
  const marketSellerPct = pct(1 - p.market.wordSaleFee);
  const marketPoolPct = pct(p.market.wordSaleFee);
  const realEconomy = isRealEconomy();
  const chainBacked = isChainBacked();

  const networkLine = PRELAUNCH
    ? `- **Network:** Coming soon to Base (ERC-1155 Letters, ERC-721 one-of-one Words, Seaport 1.6 Market). The beta is closed and the game is not open to play right now.`
    : realEconomy
    ? `- **Network:** Base (ERC-1155 Letters, ERC-721 one-of-one Words, Seaport 1.6 Market)`
    : chainBacked
      ? `- **Network:** Currently in open beta on ${NETWORK.name} (testnet) ahead of Base mainnet launch (ERC-1155 Letters, ERC-721 one-of-one Words, Seaport 1.6 Market).`
      : `- **Network:** Practice mode (Base contracts not deployed on this environment).`;

  const tokenLine = realEconomy
    ? `- **Token:** $WORD on Base (\`${WORD_TOKEN_ADDRESS}\`), shared with sister game Let’s Have A Word! (${LHAW_URL})`
    : `- **Token:** During the ${NETWORK.name} beta, gameplay uses free test $WORD from the in-game faucet (no real value), priced against live $WORD on Base (\`${WORD_TOKEN_ADDRESS}\`, shared with Let’s Have A Word! at ${LHAW_URL}). Mainnet gameplay uses real $WORD on Base.`;

  const lines = [
    "# Lexigotchi",
    "",
    "> Lexigotchi is an onchain word-pet game on Base (also playable as a Farcaster Mini App and in Base App). Collect living letter characters, raise them to UPPERCASE, lock five letters into a one-of-one word card nobody else can own, and wake your staked words each day for $WORD earnings, weekly bounties, and the daily jackpot.",
    "",
    "## Core facts",
    "",
    `- **Canonical URL:** ${SITE_URL}`,
    `- **Play app:** ${SITE_URL}/play`,
    `- **Documentation:** ${DOCS_URL} (full docs index: ${DOCS_URL}/llms.txt)`,
    networkLine,
    tokenLine,
    `- **Dictionary:** ${WORDS} five-letter words total (${CLAIMABLE} claimable at launch; ${HELD} held back for themed sets and partner collabs). Every claimed word has exactly one owner onchain.`,
    `- **Free starter letters:** Verified players (linked Farcaster, X account older than 90 days, or Coinbase Verified wallet) receive a free pack of ${FREE_PACK} letters plus ${FREE_DAILIES} free daily letters, plus 1 free daily wake.`,
    `- **Pricing (USD targets paid in ${realEconomy ? "$WORD" : "test $WORD during beta, real $WORD on mainnet"}):** Pack of 5 letters ${packUsd}; letter roll ${rollUsd} (odds start at ${pct(p.roll.baseSuccess)} and climb on every miss, never burning or downgrading a letter); word claim from ${CLAIM_FROM} (Common) up to ${CLAIM_TOP} (Mythic); waking a word ${wakeUsd} (first one free daily with a verified profile); ascension (${LADDER}) from ${ascendFromUsd}.`,
    `- **Staking, care & rewards:** Wake staked words daily. After ${days(p.care.peckishAfterDays)} without waking, a word gets sleepy and earns ${fraction(p.care.peckishYieldFactor)}. After ${days(p.care.hungryAfterDays)}, it falls asleep and sits out the jackpot and daily earnings until woken. All-UPPERCASE awake words share ${dailySharePct} of the Rewards Pool every day (paid automatically at 00:05 UTC). Every awake staked word (any case) is eligible for the daily jackpot and weekly bounty theme.`,
    `- **Fairness:** Rolls use commit-reveal, and the daily jackpot word schedule is committed onchain before launch.`,
    `- **Market:** Built-in Seaport 1.6 marketplace for words and loose letters (${marketSellerPct} to seller, ${marketPoolPct} to the Rewards Pool).`,
    `- **Source code:** ${GITHUB_URL}`,
    `- **Official X:** ${X_URL}`,
    "",
    "## How it works",
    "",
    ...HOW_IT_WORKS.map((step) => `${step.n}. **${step.title}:** ${step.body}`),
    "",
    "## Key pages",
    "",
    `- [Home](${SITE_URL}/): Overview, interactive card preview, live stats, and FAQ`,
    PRELAUNCH ? `- [Lexigotchi](${SITE_URL}/play): Coming soon` : `- [Play Lexigotchi](${SITE_URL}/play): Launch the game on the web`,
    `- [Player Documentation](${DOCS_URL}): Complete guide to letters, rolls, words, care, jackpot, bounty, $WORD, and fairness`,
    `- [Docs LLMs Index](${DOCS_URL}/llms.txt): Full machine-readable documentation index`,
    `- [Quickstart](${DOCS_URL}/quickstart): Connect a wallet and collect your first letters`,
    `- [Your first week](${DOCS_URL}/first-week): What to do each day, and what it costs`,
    `- [FAQ](${DOCS_URL}/faq): Detailed answers to common player questions`,
    `- [Terms of Service](${TERMS_URL}): Rules, fees, jackpot disclosure, and owner-key scope`,
    `- [Privacy Policy](${PRIVACY_URL}): Data retention, processors, and player privacy`,
    "",
  ];
  return lines.join("\n");
}
