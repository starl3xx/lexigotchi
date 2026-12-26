/**
 * The landing page at `/` — the front door for players who arrive from the open web.
 *
 * A server component with NO wallet code: wagmi, RainbowKit and the Neynar provider mount only on
 * `/play`. The page links there; it never connects anything itself, so a visitor who only reads
 * pays nothing for the game's wallet stack.
 *
 * Every number is derived (dictionary, economy, params), never typed. The art is the game's own
 * TileCharacter, so the page and the game can't drift apart visually either. The words follow the
 * messaging guide (docs/messaging.md, decisions.md #24): a word-pet game; lead with a pet, a word, or
 * a rare letter, never with earning; the jackpot always says "staked and fed".
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { HOUSE_SLOTS, type ExampleSlots } from "@/lib/examples";
import { NO_COLLAB, tierWith } from "@/lib/rarity";
import { GLORY_CSS } from "@/lib/cardArt/glory";
import { DEFAULT_PARAMS } from "@/lib/params";
import {
  FREE_DAILIES,
  FREE_PACK,
  FREE_TO_START,
  HOW_IT_WORKS,
  LADDER,
  RAREST_LETTER,
  TOP_TIER,
  CLAIMABLE,
  WORDS,
  days,
  pct,
  type HowItWorksStep,
} from "@/lib/howItWorks";
import { isChainBacked, isRealEconomy } from "@/lib/onchain/gameMode";
import { BETA_REWARD_NAME, isPreLaunchCountdownOpen, MAINNET_LAUNCH_LABEL } from "@/lib/betaCampaign";
import { hasEnoughLandingStats, type LandingActivityStats } from "@/lib/onchain/landingStats";
import type { LandingOffer } from "@/lib/sets/landingOffer";
import type { WordAvailability } from "@/lib/wordAvailability";
import { NETWORK } from "@/lib/onchain/network";
import { VERIFY_URL } from "@/lib/onchain/verifications";
import { TileCharacter, TileWord } from "@/components/game/TileCharacter";
import { Lockup } from "@/components/brand/Lockup";
import { ParlorLampButton } from "@/components/game/ParlorLampButton";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import { TierMark } from "@/components/game/TierMark";
import { WordStripLive } from "@/components/WordStrip";
import {
  ArrowRight,
  SealCheck,
  Wallet,
  XLogo,
} from "@/components/game/ui/icons";
import { LhawMark } from "@/components/brand/LhawMark";
import { LandingHeroCard, type HeroPreset } from "./LandingHeroCard";
import { LandingCardPlayground } from "./LandingCardPlayground";
import { DemoEnvelope } from "./DemoEnvelope";
import { CollabAlertSignup } from "./CollabAlertSignup";
import { FannedDeck } from "./FannedDeck";
import { WakeDemo } from "./WakeDemo";
import { OnchainSpecs } from "./OnchainSpecs";
import { PauseOffscreen } from "./PauseOffscreen";
import { LandingXPopup } from "./LandingXPopup";
import { landingJsonLd, safeJsonLd } from "@/lib/seo";
import { PRELAUNCH } from "@/lib/site";
import { OpeningCountdown } from "../OpeningCountdown";

const WORD_TOKEN = "0x304e649e69979298bd1aee63e175adf07885fb4b"; // $WORD on Base (the LHAW token)
const LINKS = {
  word: `https://basescan.org/token/${WORD_TOKEN}`,
  lhaw: "https://letshaveaword.fun",
  clanker: "https://clanker.world",
  doodles: "https://doodles.app",
  docs: "/docs", // the player docs (Mintlify, proxied by vercel.json)
  source: "https://github.com/starl3xx/lexigotchi",
  x: "https://x.com/lexigotchi",
  starl3xx: "https://starl3xx.fun",
};

/** How much a peckish word earns, against a fed one. */
const fraction = (x: number) => (x === 0.5 ? "half as much" : `${pct(x)} as much`);
/** A small count in words, as a sentence reads it ("miss three"); bigger ones stay numerals. */
const spelled = (n: number) => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] ?? String(n);

// ---------------------------------------------------------------------------
// Pieces (the exported ones are shared with the collab pitch, ./CollabPage)
// ---------------------------------------------------------------------------

export const BTN =
  "inline-flex select-none items-center justify-center gap-2 rounded-xl border-[3px] border-ink font-display font-extrabold " +
  // The game's shared hover-lift and press (globals.css, .press), so the site and the game click alike.
  "press [--sh:3px] [box-shadow:3px_3px_0_#1b1714] " +
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-candy-deep";

/** The way into the game. While it is closed (lib/site `PRELAUNCH`) it says so, whatever its label. */
function PlayButton({
  size = "md",
  tone = "candy",
  label = "Play now",
}: {
  size?: "md" | "lg";
  tone?: "candy" | "gold";
  label?: string;
}) {
  const pad = size === "lg" ? "px-6 py-3.5 text-lg" : "px-4 py-2 text-sm";
  const color = tone === "gold" ? "bg-gold text-ink" : "bg-candy-deep text-paper";
  return (
    <Link href="/play" prefetch={false} className={`${BTN} ${pad} ${color}`}>
      {PRELAUNCH ? "Coming soon" : label}
      {!PRELAUNCH && <ArrowRight weight="bold" size={size === "lg" ? 20 : 16} aria-hidden />}
    </Link>
  );
}

export function Wordmark({ small = false }: { small?: boolean }) {
  // The lockup (components/brand/Lockup): the tile IS the name's first letter, because a separate
  // tile beside the full name read as two things. The header's is alive; the footer's is still
  // (one living mark a screen). The header's gives way on a narrow phone (its link may shrink): at
  // its full 179 px it touched the Play button on a 320 px screen.
  return <Lockup alive={!small} height={small ? 30 : 38} className={small ? "" : "h-auto w-full"} />;
}

/**
 * A section's heading, and a line under it. No eyebrow above it (the owner, 2026-12-02: "we should be
 * able to say what needs to be said in the heading and whatever text/design follows"): the hero's
 * "A word-pet game on Base" is the one label above a heading anywhere (tests/no-eyebrows.test.ts).
 */
export function SectionHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="max-w-2xl">
      <h2 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">{title}</h2>
      {children && <p className="mt-4 text-lg leading-relaxed text-ink/70">{children}</p>}
    </div>
  );
}

/**
 * The hero: the rarest word's own card, as its holder would see it (decisions.md #50, part 2;
 * starl3xx: "Yes to 1A"). The engraved Stage scene, the Mythic frame, and the ribbon that says one
 * of one, with the word mid-raise: two letters already UPPERCASE, in its Mythic amethyst.
 *
 * It was a flat stage built here: a valance of half circles, a soft spotlight, and a tan floor,
 * with the word at three fixed sizes, one for each width (TileWord lays out in pixels). A card
 * sizes its letters to itself, so this is one render at every width.
 *
 * The label is under the card, as the placard is under Today's: nothing is drawn over a card's art
 * but its letters. The card stands on the page with its block shadow on a box of its own
 * (globals.css, .card-stand, says why), a little deeper here than in the game, as this page's
 * other boxes are.
 *
 * Its letters look at a mouse that is over them (`watch`), as on every large card outside the
 * game (tests/watching-cards.test.ts).
 */
const HERO_UPPER = [true, true, false, false, false];

/** The hero's faces; the words are the page's (`ExampleSlots`: the rarest word on offer, then four more). */
const HERO_LOOKS: readonly Omit<HeroPreset, "word">[] = [
  { scene: "stage", faceName: "Stage", upper: HERO_UPPER, gild: 0 },
  { scene: "bookshelf", faceName: "Bookshelf", upper: [true, true, true, false, false], gild: 0 },
  { scene: "marquee", faceName: "Marquee", upper: [true, true, false, false, false], gild: 0 },
  { scene: "space", faceName: "Outer Space", upper: [true, true, true, true, true], gild: 2 },
  { scene: "trophy", faceName: "Trophy Case", upper: [true, true, true, true, true], gild: 5 },
];

const QUOTES: readonly { quote: string; handle: string; role: string; href: string }[] = [
  {
    quote:
      "Excited to support @starl3xx and his OG @clanker_world token $word, which he has now integrated into a brand new addictive game for word nerds called @lexigotchi.",
    handle: "@toady_hawk",
    role: "CEO, Clanker",
    href: "https://x.com/toady_hawk/status/2135581725757460862",
  },
  {
    quote: "Just got into the Lexigotchi beta and I’m hooked... Scrabble meets Wordle, but every word has exactly one owner.",
    handle: "@Based_Buddy",
    role: "Beta player on X",
    href: "https://x.com/Based_Buddy/status/2126122151929655660",
  },
  {
    quote: "Can’t see how this game is not going to be a hit. Preparing accordingly.",
    handle: "@Council_of_LP",
    role: "On X",
    href: "https://x.com/Council_of_LP/status/2127084782257426499",
  },
];

/**
 * The hero card: starts on the rarest word the game offers (`ExampleSlots.rarest`, on The Stage;
 * decisions.md #111: never a word held back for a set), rendered once
 * with `watch` so its letters follow the pointer, and upgrades to a live turning card (`CardTurn`)
 * with its engraved server back and a switcher across five live faces and all five rarity tiers.
 *
 * `min-w-0` is load-bearing: this box is an item of the hero's grid, and a grid item is never
 * narrower than its contents unless it says so. Under 640 px the switcher is one row that does
 * not wrap (it scrolls in its own box), 687 px of chips, so without `min-w-0` the hero's one
 * column was 687 px wide on every phone: the card, the paragraph under the headline, and the row
 * itself ran off the right edge, and the row had nothing to scroll.
 * `tests/landing-interactive.test.tsx` holds it.
 */
function Stage({ examples }: { examples: ExampleSlots }) {
  const words = [examples.rarest, ...examples.hero];
  const presets = HERO_LOOKS.map((look, i) => ({ ...look, word: words[i] }));
  return (
    <div className="order-first min-w-0 lg:order-none">
      <LandingHeroCard
        presets={presets}
        initialFront={<SceneFrame scene="stage" word={examples.rarest} upper={HERO_UPPER} tier={tierWith(examples.rarest, NO_COLLAB)} watch />}
      />
    </div>
  );
}

/** Each step's picture; the spelled word is the page's `lead` example (a word the game offers). */
const stepVisuals = (lead: string): Record<HowItWorksStep["id"], ReactNode> => ({
  collect: (
    <div className="flex items-end justify-center gap-1">
      {[..."word"].map((c, i) => (
        <TileCharacter key={i} char={c} detail="full" state="idle" size={50} />
      ))}
    </div>
  ),
  // The letters act the step out, with no icon between them (decisions.md #50, part 5): a
  // lowercase r, the r mid-roll (it can't look), and the R it becomes. The intro draws the same.
  raise: (
    <div className="flex items-end justify-center gap-1">
      <TileCharacter char="r" detail="full" state="idle" size={46} />
      <TileCharacter char="r" detail="full" state="rolling" size={46} index={1} />
      <TileCharacter char="r" upper detail="full" state="upgrade" size={64} />
    </div>
  ),
  spell: <TileWord word={lead} upper={[false, false, false, false, false]} detail="full" size={42} />,
  feed: (
    <div className="flex items-end justify-center gap-2">
      <TileCharacter char="w" detail="full" state="hungry" size={50} />
      <TileCharacter char="w" upper gild={4} detail="full" state="celebrate" size={64} />
    </div>
  ),
});

/** Quiet live activity ledger for the beta/social-proof section (quieter than the top 4-stat bar). */
function LiveActivityStrip({ stats }: { stats: LandingActivityStats }) {
  const rows: readonly { id: string; count: number; caption: string }[] = [
    { id: "letters", count: stats.lettersMinted, caption: "Letters collected" },
    { id: "packs", count: stats.packsOpened, caption: "Packs opened" },
    { id: "words", count: stats.wordsClaimed, caption: "Words spelled" },
  ];
  const source = stats.isTestnet ? `Live from the ${stats.networkName} testnet` : `Live on ${stats.networkName}`;

  return (
    <div
      aria-label="Live game activity"
      className="mt-6 rounded-2xl border-2 border-ink/20 bg-paper px-5 py-4 sm:px-6 sm:py-5"
    >
      <p className="flex items-center gap-2 text-xs font-medium text-ink/70">
        <span className="h-2 w-2 shrink-0 rounded-full bg-teal" aria-hidden />
        {source}
      </p>
      <dl className="mt-3 divide-y-2 divide-ink/10 border-t-2 border-ink/10 sm:grid sm:grid-cols-3 sm:divide-x-2 sm:divide-y-0 sm:pt-3.5">
        {rows.map((item, i) => (
          <div
            key={item.id}
            className={`flex items-baseline justify-between gap-4 py-2.5 first:pt-3 last:pb-0 sm:flex-col-reverse sm:items-start sm:gap-1 sm:py-0 sm:first:pt-0 ${
              i === 0 ? "sm:pr-6" : i === rows.length - 1 ? "sm:pl-6" : "sm:px-6"
            }`}
          >
            <dt className="text-sm font-medium text-ink/70">{item.caption}</dt>
            <dd className="fig text-2xl sm:text-3xl">{item.count.toLocaleString("en-US")}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** One fact in the strip under the hero: a big figure and a few words. */
export function Stat({ figure, children }: { figure: ReactNode; children: ReactNode }) {
  return (
    <div className="cel rounded-2xl bg-tileFace px-5 py-4">
      <div className="fig flex min-h-[44px] items-center gap-2 text-4xl">{figure}</div>
      <p className="mt-1 text-sm font-medium leading-snug text-ink/70">{children}</p>
    </div>
  );
}

/** One of the three short "why it's different" pieces: a picture, a line, a few sentences. */
function Feature({ id, visual, title, children }: { id: string; visual: ReactNode; title: string; children: ReactNode }) {
  return (
    <article id={id} className="cel flex scroll-mt-6 flex-col rounded-2xl bg-card p-6">
      <div className="flex h-[132px] items-center justify-center">{visual}</div>
      <h3 className="mt-5 font-display text-2xl font-extrabold leading-tight">{title}</h3>
      <p className="mt-3 leading-relaxed text-ink/70">{children}</p>
    </article>
  );
}

/**
 * What a door's tag wears, by what it says: "Needed" the candy tint, "Optional" the card's own
 * colour. A table, and not a choice written inside the tag's class string, because
 * tests/flat-tints.test.ts reads a class string whole: a tint and the card's colour must never
 * stand in one string, and it cannot tell that two lists in one string are either-or.
 */
const DOOR_TAG: Record<"Needed" | "Optional", string> = {
  Needed: "border-candy-deep/35 bg-wash-candy text-candy-ink",
  Optional: "border-ink/25 bg-card text-ink/70",
};

function Door({
  icon,
  name,
  tag,
  iconBg = "bg-tileFace",
  children,
}: {
  icon: ReactNode;
  iconBg?: string;
  name: string;
  tag: keyof typeof DOOR_TAG;
  children: ReactNode;
}) {
  return (
    <div className="cel flex flex-col rounded-2xl bg-card p-6">
      <div className="flex items-center justify-between">
        <span className={`flex h-12 w-12 items-center justify-center rounded-xl border-[3px] border-ink ${iconBg}`}>{icon}</span>
        <span className={`rounded-full border-[1.25px] px-2.5 py-0.5 text-xs font-medium ${DOOR_TAG[tag]}`}>{tag}</span>
      </div>
      <h3 className="mt-5 font-display text-xl font-extrabold">{name}</h3>
      <p className="mt-2 leading-relaxed text-ink/70">{children}</p>
    </div>
  );
}

export function Qa({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="group cel rounded-2xl bg-card px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-extrabold transition-colors hover:text-candy-ink">
        {q}
        <span
          aria-hidden
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink text-xl leading-none transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-open:rotate-45"
        >
          +
        </span>
      </summary>
      <div className="mt-3 leading-relaxed text-ink/70">{children}</div>
    </details>
  );
}

export const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium underline decoration-2 underline-offset-2 hover:text-candy">
    {children}
  </a>
);

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/**
 * `xOn`: X linking is switched on (`xEnabled()`, read by the server page). It adds X as a door to the
 * free letters, so the page never offers an account the game can't link yet. `emailOn`: email
 * reminders are switched on (`emailEnabled()`), so "no email" becomes "email optional".
 */
/**
 * `examples`: the words the page shows (`lib/sets/landingExamples`, read by the page on the server:
 * words the game offers, decisions.md #111). Null or left out: they can't be read, and the page
 * shows the house card and no dictionary word.
 * `stats`: live onchain activity counts (`lib/onchain/landingStats`), shown inside the beta
 * social-proof section once every counter clears its display floor; omitted cleanly when null or
 * below floor.
 * `offer`: the words on offer and how many of the rarest are left (`lib/sets/landingOffer`); null
 * when they can't be read, and the facts are then the launch's own counts.
 */
export function LandingPage({
  xOn = false,
  emailOn = false,
  examples = null,
  stats = null,
  offer = null,
  liveAvailability = false,
  availability = null,
}: {
  xOn?: boolean;
  emailOn?: boolean;
  examples?: ExampleSlots | null;
  stats?: LandingActivityStats | null;
  offer?: LandingOffer | null;
  liveAvailability?: boolean;
  availability?: Readonly<Record<string, WordAvailability>> | null;
}) {
  const slots = examples ?? HOUSE_SLOTS;
  const steps = stepVisuals(slots.lead);
  const practice = !isRealEconomy();
  // The chain game on a test network (Base Sepolia), as opposed to the in-browser practice game.
  const testnet = isChainBacked() && NETWORK.isTestnet;
  const care = DEFAULT_PARAMS.care;

  return (
    <div className="overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(landingJsonLd({ xOn })) }}
      />
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b-2 border-ink/15 bg-paper">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Link href="/" className="min-w-0 shrink">
            <Wordmark />
          </Link>
          <nav aria-label="Primary" className="flex shrink-0 items-center gap-4 text-sm font-medium sm:gap-6">
            <a href="#preview-cards" className="hidden hover:text-candy md:inline">
              Cards
            </a>
            <Link href="/dictionary" className="hidden hover:text-candy lg:inline">
              Dictionary
            </Link>
            <a href="#how-it-works" className="hidden hover:text-candy md:inline">
              How it works
            </a>
            <Link href="/daily" className="hidden hover:text-candy md:inline">
              Daily jackpot
            </Link>
            <a href="#faq" className="hidden hover:text-candy xl:inline">
              FAQ
            </a>
            <a href={LINKS.docs} className="hover:text-candy">
              Docs
            </a>
            <ParlorLampButton size="sm" />
            <PlayButton />
          </nav>
        </div>
      </header>

      <main>
      {/* Hero */}
      <section data-landing-hero className="mx-auto grid max-w-6xl items-center gap-6 px-5 pb-14 pt-4 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pb-20 lg:pt-12">
        <div>
          {/* While the game is closed: the hour it opens (lib/opening), above the headline so a phone shows it first. */}
          {PRELAUNCH && (
            <div className="mb-4">
              <OpeningCountdown />
            </div>
          )}
          <p className="inline-flex items-center gap-2 rounded-full border-[1.25px] border-ink/25 bg-tileFace px-3 py-1 text-xs font-medium sm:text-sm">
            <span className="h-2 w-2 rounded-full bg-teal" aria-hidden />A word-pet game on Base
          </p>
          <h1 className="mt-4 font-display text-[36px] font-extrabold leading-[0.98] tracking-tight sm:mt-6 sm:text-6xl lg:text-5xl xl:text-[60px]">
            Raise your letters.
            <br />
            Spell your words.
            <br />
            <span className="text-candy">Own the dictionary.</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-ink/70 sm:mt-6 sm:text-xl">
            Collect little letter characters, raise them to UPPERCASE, and lock five letters into a one-of-one word
            card nobody else can own. Wake them every day, and every word you hold is in the running when the day’s
            word is drawn.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8 sm:gap-4">
            <PlayButton size="lg" label="Get your free letters" />
            <a href="#preview-cards" className={`${BTN} bg-paper px-5 py-3 text-base text-ink sm:px-6 sm:py-3.5 sm:text-lg`}>
              Try a word
            </a>
          </div>
          <p className="mt-5 text-sm leading-6 text-ink/70">Any wallet works. It also plays inside Farcaster and the Base App.</p>
          {PRELAUNCH && (
            <p className="mt-2 text-sm leading-6 text-ink/70">
              The beta is closed. Follow <A href={LINKS.x}>@lexigotchi on X</A> to hear when the game opens.
            </p>
          )}
          {practice && !PRELAUNCH && (
            <div className="mt-2 space-y-2 text-sm leading-6 text-ink/70">
              {testnet && isPreLaunchCountdownOpen() && (
                <p>
                  <span className="mr-1.5 inline-block rounded-full border-[1.25px] border-gold-deep/40 bg-wash-gold px-2 py-px text-xs font-medium text-gold-ink">
                    Mainnet {MAINNET_LAUNCH_LABEL}
                  </span>
                  Play the Base Sepolia beta before Dec 21 to earn the limited{" "}
                  <strong className="font-medium text-ink">{BETA_REWARD_NAME}</strong> card face free on Base mainnet.
                </p>
              )}
              <p>
                <span className="mr-1.5 inline-block rounded-full border-[1.25px] border-ink/25 bg-card px-2 py-px text-xs font-medium text-ink/70">
                  {testnet ? "Testnet beta" : "Preview"}
                </span>
                {testnet
                  ? "Game runs on Base Sepolia with free test $WORD while live $WORD trades on Base mainnet."
                  : "Balances are for practice until the contracts launch on Base."}
              </p>
            </div>
          )}
        </div>
        <Stage examples={slots} />
      </section>

      {/* The facts, derived: the dictionary, the top tier, the rarest letter's supply, the free start */}
      <section aria-label="The game in numbers" className="mx-auto max-w-6xl px-5 pb-6 sm:px-8 sm:pb-8">
        <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          {/* live once the counts could be read (lib/sets/landingOffer); otherwise the launch's own */}
          {offer ? (
            <Stat figure={offer.words.toLocaleString("en-US")}>words, one owner each</Stat>
          ) : (
            <Stat figure={CLAIMABLE}>words at launch, one owner each</Stat>
          )}
          {/* the top tier wears its mark (TierMark: six corners), as it does everywhere in the game */}
          <Stat
            figure={
              <>
                {offer ? offer.topLeft || offer.top : TOP_TIER.atLaunch}
                <TierMark tier={TOP_TIER.name} size={30} />
              </>
            }
          >
            {offer ? (offer.topLeft > 0 ? `of ${offer.top} ${TOP_TIER.name} words left to claim` : `${TOP_TIER.name} words, every one owned`) : `${TOP_TIER.name} words at launch`}
          </Stat>
          <Stat
            figure={
              <>
                {RAREST_LETTER.supply}
                <TileCharacter char={RAREST_LETTER.char} detail="tile" size={40} />
              </>
            }
          >
            {RAREST_LETTER.char}’s in packs
          </Stat>
          <Stat figure={FREE_TO_START}>free letters to start</Stat>
        </div>
      </section>

      {/* Founding Partners: Clanker & Doodles (five-word sets stay unrevealed until their reveals) */}
      <section aria-label="Founding Partners" className="mx-auto max-w-6xl px-5 pb-16 sm:px-8 lg:pb-20">
        <div className="grid gap-4 md:grid-cols-2">
          <a
            href={LINKS.clanker}
            target="_blank"
            rel="noopener noreferrer"
            className="group cel press flex h-full flex-col justify-between gap-3 rounded-2xl bg-card px-5 py-4 text-left sm:px-6"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-[3px] border-ink bg-[#faf7ef] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- official Clanker Brand Logo Mark (#8A63D2), only scaled */}
                <img
                  src="/partners/clanker-mark.png"
                  alt="Clanker"
                  width={32}
                  height={32}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-contain"
                  draggable={false}
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border-[1.25px] border-gold-deep/40 bg-wash-gold px-2.5 py-0.5 text-xs font-medium text-gold-ink">
                      Founding Partner
                    </span>
                    <span className="font-display text-xl font-extrabold leading-tight text-ink">Clanker</span>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-ink/70 transition-colors group-hover:text-candy">
                    clanker.world
                    <ArrowRight weight="bold" size={16} aria-hidden />
                  </span>
                </div>
                <p className="mt-1.5 text-sm leading-snug text-ink/70">
                  A five-word collab set in Clanker’s colors is on its way.
                </p>
              </div>
            </div>
          </a>

          <a
            href={LINKS.doodles}
            target="_blank"
            rel="noopener noreferrer"
            className="group cel press flex h-full flex-col justify-between gap-3 rounded-2xl bg-card px-5 py-4 text-left sm:px-6"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-[3px] border-ink bg-[#faf7ef] p-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- official Doodles circular mark, only scaled */}
                <img
                  src="/partners/doodles-mark.png"
                  alt="Doodles"
                  width={36}
                  height={36}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full rounded-full object-contain"
                  draggable={false}
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border-[1.25px] border-gold-deep/40 bg-wash-gold px-2.5 py-0.5 text-xs font-medium text-gold-ink">
                      Founding Partner
                    </span>
                    <span className="font-display text-xl font-extrabold leading-tight text-ink">Doodles</span>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-ink/70 transition-colors group-hover:text-candy">
                    doodles.app
                    <ArrowRight weight="bold" size={16} aria-hidden />
                  </span>
                </div>
                <p className="mt-1.5 text-sm leading-snug text-ink/70">
                  A five-word collab set in Doodles’ colors is on its way.
                </p>
              </div>
            </div>
          </a>
        </div>
        {emailOn && !PRELAUNCH && <CollabAlertSignup />}
      </section>

      {/* Social proof: what players are saying on X */}
      <section aria-label="What players are saying" className="border-y-[3px] border-ink bg-paper-dark/60">
        <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 lg:py-16">
          <SectionHead title="What players are saying." />
          <div className="mt-8 grid gap-6 lg:grid-cols-3">
            {QUOTES.map((q) => (
              <a
                key={q.href}
                href={q.href}
                target="_blank"
                rel="noopener noreferrer"
                className="cel press flex flex-col justify-between rounded-2xl bg-card p-6 text-left"
              >
                <div>
                  <span aria-hidden className="font-display text-4xl leading-none text-candy">
                    “
                  </span>
                  <p className="-mt-2 text-lg font-medium leading-relaxed text-ink">{q.quote}</p>
                </div>
                <div className="mt-5 flex items-center justify-between border-t-2 border-ink/10 pt-3.5 text-sm">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium text-ink">{q.handle}</span>
                    <span className="fact text-xs text-ink/70">{q.role}</span>
                  </div>
                  <span
                    aria-hidden
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-ink text-paper"
                  >
                    <XLogo weight="bold" size={14} />
                  </span>
                </div>
              </a>
            ))}
          </div>
          {stats && hasEnoughLandingStats(stats) && <LiveActivityStrip stats={stats} />}
        </div>
      </section>

      {/* Interactive card & dictionary playground */}
      <section id="preview-cards" className="scroll-mt-20 mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
        <SectionHead title="Every word gets its own card. Try one.">
          Type any five-letter word to see its rarity frame, try different hand-drawn card faces, raise its letters,
          and flip it over.
        </SectionHead>
        <LandingCardPlayground
          initial={slots.lead}
          quick={examples ? slots.quick : null}
          live={liveAvailability}
          availability={availability}
        />
        <p className="mt-5 text-sm text-ink/70">
          Want to browse every offered word by rarity or availability?{" "}
          <Link href="/dictionary" className="font-medium text-ink underline decoration-2 underline-offset-2 hover:text-candy">
            Open the full dictionary →
          </Link>
        </p>
      </section>

      {/* Interactive zero-wallet sample envelope tear */}
      <section id="try-a-pack" className="scroll-mt-20 mx-auto max-w-6xl px-5 pb-16 sm:px-8 lg:pb-20">
        <SectionHead title="Tear open a sample pack.">
          No wallet required. Pull the strip to see five living letters drawn with the game’s real pack odds.
        </SectionHead>
        <DemoEnvelope />
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 border-y-[3px] border-ink bg-paper-dark/60">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
          <SectionHead title="From one letter to a word that’s yours." />
          <PauseOffscreen>
            <ol className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS.map((s) => (
                <li key={s.n} className="cel flex flex-col rounded-2xl bg-card p-6">
                  <div className="char-stage flex h-[132px] items-center justify-center px-2">{steps[s.id]}</div>
                  <div className="mt-5 flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-candy text-sm font-medium text-paper">
                      {s.n}
                    </span>
                    <h3 className="font-display text-xl font-extrabold">{s.title}</h3>
                  </div>
                  <p className="mt-3 leading-relaxed text-ink/70">{s.body}</p>
                </li>
              ))}
            </ol>
          </PauseOffscreen>
        </div>
      </section>

      {/* Three short pieces: one owner, the pet, the ladder + Built on Base specs */}
      <section id="onchain" className="scroll-mt-20 mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
        <PauseOffscreen>
          <div className="grid gap-6 md:grid-cols-3">
            <Feature id="ownership" title="Every word has one owner." visual={<FannedDeck words={slots.deck} />}>
              Your letters and words live in your wallet, not on our server. Sell a word on the Market, buy the one
              letter you’re missing, or keep the whole set.
            </Feature>
            <Feature id="care" title="They nod off." visual={<WakeDemo />}>
              An awake word bounces. Miss {days(care.peckishAfterDays)} and it’s sleepy; miss {spelled(care.hungryAfterDays)} and it’s
              asleep, and it sits out the jackpot until you wake it.{care.freeDailySnack && " With a linked account, the first word you wake each day is free."}
            </Feature>
            <Feature
              id="ladder"
              title="Every letter starts lowercase."
              visual={
                <div className="char-stage flex h-full w-full items-end justify-center gap-1.5 px-2 pb-4">
                  <TileCharacter char="a" detail="full" state="idle" size={44} />
                  <TileCharacter char="a" upper detail="full" state="idle" size={50} />
                  <TileCharacter char="a" upper gild={2} detail="full" state="idle" size={56} />
                  <TileCharacter char="a" upper gild={5} detail="full" state="celebrate" size={62} />
                </div>
              }
            >
              Raise it to UPPERCASE, then take a finished word up the ladder: {LADDER}. A miss never hurts it.
            </Feature>
          </div>
        </PauseOffscreen>

        <OnchainSpecs example={examples ? slots.lead : null} />
      </section>

      {/* Jackpot */}
      <section id="jackpot" className="scroll-mt-20 border-y-[3px] border-ink bg-night text-paper">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1.2fr_1fr] lg:py-20">
          <div>
            <h2 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
              One word wins the jackpot every day.
              <br />
              <span className="text-gold">Is yours staked and awake?</span>
            </h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-paper/70">
              Each day one word is drawn. If you hold it, staked and awake, the pot is yours. If nobody does, the pot
              rolls over and grows. The words were locked in onchain before launch, so nobody can steer them, not even
              the team.
            </p>
            <div className="mt-8 max-w-xl rounded-2xl border-[3px] border-paper/80 p-6">
              <h3 className="font-display text-xl font-extrabold">The weekly bounty</h3>
              <p className="mt-2 leading-relaxed text-paper/70">
                Each week has a theme, like words with a double letter or words that end in -ING. Hold a match, staked
                and awake, and you share the pool. Rarer words take a bigger share.
              </p>
            </div>
            {!PRELAUNCH && (
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <PlayButton size="md" tone="gold" label="Get your free letters" />
                <Link
                  href="/daily"
                  className="text-sm font-medium text-paper underline decoration-2 underline-offset-4 hover:text-gold"
                >
                  See past daily words →
                </Link>
              </div>
            )}
          </div>
          <PauseOffscreen className="relative flex min-h-[300px] items-center justify-center">
            {/* the light behind the letter, engraved (lib/cardArt/glory): it is around the letter, so it
                is drawn like the cards. It was a soft gold glow. Still, and its far ends fade. */}
            <div
              aria-hidden
              className="absolute h-[340px] w-[340px]"
              style={{
                background: `${GLORY_CSS} center / contain no-repeat`,
                opacity: 0.75,
                WebkitMaskImage: "radial-gradient(circle closest-side, #000 50%, transparent 100%)",
                maskImage: "radial-gradient(circle closest-side, #000 50%, transparent 100%)",
              }}
            />
            <TileCharacter char="w" upper gild={4} state="celebrate" detail="full" size={190} />
          </PauseOffscreen>
        </div>
      </section>

      {/* The $WORD universe: the same dictionary as Let's Have A Word! */}
      <section className="border-b-[3px] border-ink bg-paper-dark/60">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-5 py-12 sm:flex-row sm:items-center sm:px-8">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border-[3px] border-ink bg-tileFace">
            <LhawMark variant="logo" size={48} rounded={false} className="h-full w-full" />
          </span>
          <p className="text-lg leading-relaxed">
            <strong className="font-display font-medium">Same dictionary as <A href={LINKS.lhaw}>Let’s Have A Word!</A></strong>{" "}
            <span className="text-ink/70">The words you guess there, you can own here.</span>
          </p>
        </div>
      </section>

      {/* Wallets */}
      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHead title="Bring any wallet.">
            {emailOn
              ? "No sign-up. Your wallet is your Lexigotchi account, and your letters and words live in it. An email is optional, for reminders."
              : "No sign-up and no email. Your wallet is your Lexigotchi account, and your letters and words live in it."}
          </SectionHead>
          {!PRELAUNCH && <PlayButton size="md" label="Open Lexigotchi" />}
        </div>
        <div className={`mt-12 grid gap-6 ${xOn ? "md:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3"}`}>
          <Door icon={<Wallet weight="fill" size={24} aria-hidden />} name="Your wallet" tag="Needed">
            MetaMask, Rabby, Phantom, Coinbase Wallet, or any browser wallet.
          </Door>
          <Door
            icon={
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/fc-arch-icon.png" alt="" width={24} height={21} loading="lazy" decoding="async" />
            }
            name="Farcaster"
            tag="Optional"
            iconBg="bg-[#855DCD]"
          >
            Link it to unlock a free pack of {FREE_PACK} plus {FREE_DAILIES} free daily letters. Inside Farcaster, the game
            connects on its own.
          </Door>
          {xOn && (
            <Door icon={<XLogo weight="bold" size={22} className="text-paper" aria-hidden />} name="X" tag="Optional" iconBg="bg-ink">
              Link an X account older than 90 days for the same free letters. It shows publicly next to your wallet.
            </Door>
          )}
          <Door icon={<SealCheck weight="fill" size={24} className="text-[#0052ff]" aria-hidden />} name="Coinbase verification" tag="Optional">
            {xOn ? "No Farcaster or X? " : "No Farcaster? "}A <A href={VERIFY_URL}>Coinbase-verified</A> wallet unlocks the same
            free letters.
          </Door>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 border-t-[3px] border-ink bg-paper-dark/60">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <SectionHead title="Good questions." />
            <p className="mt-4 text-ink/70">
              <A href={`${LINKS.docs}/faq`}>Read every answer in the docs</A>
            </p>
          </div>
          <div className="space-y-4">
            <Qa q="Do I need a Farcaster account?">
              {xOn
                ? `No. Your wallet is your account. Linking Farcaster is optional. The free letters (a pack of ${FREE_PACK} plus ${FREE_DAILIES} daily letters) need Farcaster, X, or a Coinbase-verified wallet.`
                : `No. Your wallet is your account. Linking Farcaster is optional, and it unlocks the free letters: a pack of ${FREE_PACK} plus ${FREE_DAILIES} daily letters.`}
            </Qa>
            <Qa q="What is $WORD?">
              <A href={LINKS.word}>$WORD</A> is the token on Base behind Lexigotchi and{" "}
              <A href={LINKS.lhaw}>Let’s Have A Word!</A> It pays for packs, rolls, words, and waking them, and it funds the
              daily jackpot. Your all-UPPERCASE words earn it every day, paid to you automatically.
            </Qa>
            <Qa q="Can a roll cost me my letter?">
              Never. A failed roll leaves your letter exactly as it was, and your odds on that letter go up for the next
              try.
            </Qa>
            <Qa q="Is the jackpot fair?">
              Rolls use a commit and reveal, and every daily word comes from a sequence committed onchain before launch.
              Nobody can change a future answer.
            </Qa>
            <Qa q="What happens if I stop waking a word?">
              After {days(care.peckishAfterDays)} it gets sleepy and earns {fraction(care.peckishYieldFactor)}.
              After {days(care.hungryAfterDays)} it’s asleep: it earns nothing and sits out the jackpot until you wake
              it.
            </Qa>
          </div>
        </div>
      </section>

      {/* Closing call */}
      <section className="border-t-[3px] border-ink bg-candy text-paper">
        <PauseOffscreen className="mx-auto flex max-w-6xl flex-col items-center gap-8 px-5 py-20 text-center sm:px-8">
          {/* `watch`: its letters look at a mouse over them, as the cards' do (decisions.md #79) */}
          <TileWord word="HEYOO" upper={[true, true, true, true, true]} state="celebrate" detail="full" size={64} className="sm:hidden" watch />
          <TileWord word="HEYOO" upper={[true, true, true, true, true]} state="celebrate" detail="full" size={96} className="hidden sm:flex" watch />
          <h2 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Your letters are waiting.</h2>
          <PlayButton size="lg" tone="gold" />
        </PauseOffscreen>
      </section>
      </main>

      {/* Footer */}
      <footer className="border-t-[3px] border-ink">
        <div className="border-b-2 border-ink/10 px-5 py-3">
          <WordStripLive />
        </div>
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-3">
            <Wordmark small />
            <span className="text-ink/70">
              Made by <A href={LINKS.starl3xx}>starl3xx</A>
            </span>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2 font-medium text-ink/70">
            <Link href="/play" prefetch={false} className="hover:text-candy">
              {PRELAUNCH ? "Coming soon" : "Play"}
            </Link>
            <Link href="/dictionary" className="hover:text-candy">
              Dictionary
            </Link>
            <Link href="/daily" className="hover:text-candy">
              Daily jackpot
            </Link>
            <a href={LINKS.word} target="_blank" rel="noopener noreferrer" className="hover:text-candy">
              $WORD on Base
            </a>
            <a href={LINKS.lhaw} target="_blank" rel="noopener noreferrer" className="hover:text-candy">
              Let’s Have A Word!
            </a>
            <a href={LINKS.x} target="_blank" rel="noopener noreferrer" className="hover:text-candy">
              @lexigotchi on X
            </a>
            <a href={LINKS.source} target="_blank" rel="noopener noreferrer" className="hover:text-candy">
              Source
            </a>
            <Link href="/terms" className="hover:text-candy">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-candy">
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
      {/* Closed, the corner stays empty: our newest posts name the beta and a launch date (2026-12-22). */}
      {!PRELAUNCH && <LandingXPopup />}
    </div>
  );
}
