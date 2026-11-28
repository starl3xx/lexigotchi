/**
 * The collab pitch at `/collab` (decisions.md, "The collab pitch page"): what a collab set is, what
 * a partner's card looks like, how a set comes out, and the terms, for someone who has never opened
 * the game. The owner sends its link to a partner; nothing in the game or on the landing page links
 * here, and the page asks search engines to leave it out (app/collab/page.tsx).
 *
 * A server component with no wallet code, like the landing page, and in its pieces (./LandingPage).
 * Every number that the game decides is derived (the dictionary, the set rules, the claim fee). The
 * two that the owner decides are typed, in TERMS, as he gave them.
 *
 * THE ILLUSTRATION. The card on this page is drawn in a real company's colors, with its logo as the
 * stamp, because the owner asked for exactly that ("a mockup of the BANKR collab card", "make sure
 * the page is clear that the Bankr thing is for illustration purposes only"). It is the ONE
 * exception to "no real partner, name, logo, or color ships in this repository", and it stays this
 * narrow:
 * - It is not a set. It is the constants in MOCK and two files in public/collab/. Never make it in
 *   a database that players read.
 * - ILLUSTRATION stands beside the cards, and every picture's own description says it too.
 * - The page's title, description, and share picture never name the company.
 * - It follows that company's own brand guide for its Symbol and its colors (bankr-brand.vercel.app, September 2026), which the
 *   owner asked for ("it should maintain their brand's guidelines"): the Symbol is the supplied
 *   "Full Color, on light" file, only scaled, on a light ground, and the colors are the guide's
 *   own hex values. The set takes Purple and Orange, the owner's choice ("bankr is purple and
 *   orange... you can see it here https://bankr.bot"). One line of the guide stands against the
 *   card and is his to weigh: its gradients are "never orange to purple", and a set's tiles
 *   blend its two colors.
 *
 * The front is the game's own card (SceneFrame with a look built by hand, as the console's preview
 * does), so it follows the card wherever its design goes. The back is ONE picture from the game's
 * own back renderer, because the game's back needs a player's word. To make it again: put MOCK in
 * a throwaway LOCAL database as its only set (revealed and released), run the site against it,
 * take `/s/BANKR/back`, fill its four clear corners with the color of its own edge (the box it
 * stands in is the card's one corner: globals.css, .card-corner), and save it as
 * public/collab/bankr-back.webp. Its "One of N Legendary words" counts this set's five: check N
 * against TIER_COUNTS (tests/collab-page.test.tsx says what it must be).
 *
 * The page says "NFT", which the messaging guide keeps out of everything a PLAYER reads. This page
 * is for a partner, and the owner asked for the word here ("collab page should mention that the
 * cards are one-of-one NFTs on Base"): tests/copy-rules.test.ts allows it in this file only.
 */
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { HOW_IT_WORKS, WORDS, usd } from "@/lib/howItWorks";
import { claimFeeUsd } from "@/lib/params";
import { COLLAB_TIER, NO_COLLAB, tierWith } from "@/lib/rarity";
import { COLLAB_WORDS, GATE_HOURS_DEFAULT, PER_PLAYER_DEFAULT } from "@/lib/sets/rules";
import { collabCardLook, type CollabLook } from "@/lib/collabLook";
import { SEAL_AT, collabSealUri } from "@/lib/cardArt/collabSeal";
import { isChainBacked, isRealEconomy } from "@/lib/onchain/gameMode";
import { NETWORK } from "@/lib/onchain/network";
import { X_HANDLE, X_URL } from "@/lib/site";
import { TileWord } from "@/components/game/TileCharacter";
import { TierMark } from "@/components/game/TierMark";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import { ArrowRight, Bell, Lock, SealCheck, Trophy, XLogo } from "@/components/game/ui/icons";
import { A, BTN, SectionHead, Stat, Wordmark } from "./LandingPage";
import { WordSearch } from "./WordSearch";

/** The illustration: a made-up set in a real company's colors. See the note at the top of this file. */
export const MOCK = {
  partner: "Bankr",
  set: "The Bankr Set",
  /** Its two colors, as its site shows them and as its brand guide writes them: Purple and Orange. */
  a: "#7c3aed",
  b: "#ff5f39",
  /** Its supplied Symbol ("Full Color, on light"), only scaled, on no ground: what a partner supplies. */
  stamp: "/collab/bankr-symbol.png",
  back: "/collab/bankr-back.webp",
  /**
   * BANKR is a word of the dictionary: the card on this page is that word's. The last is the owner's
   * ("SMILE should be YIELD"): it is a WORD of the game here, drawn in tiles, never copy about what
   * a word earns (tests/copy-rules.test.ts allows it in this file for that reason).
   */
  words: ["BANKR", "AGENT", "SWAPS", "COINS", "YIELD"],
} as const;

/** Beside the cards, in these words. */
export const ILLUSTRATION = `Illustration only. ${MOCK.partner} is not a partner and has not endorsed this card. Its name and logo are its own.`;

/** What the owner decides (starl3xx, 2026-11-28), as he gave it. */
export const TERMS = {
  /** "2 founding partner Sets will be free" */
  foundingSets: 2,
  /** "After launch, Sponsor set will cost $2500 in USDC" */
  sponsorUsd: 2500,
  /**
   * "What goes in the agreement", his four points. The second said "a one-color stamp (logo)" until
   * he asked for the mark in color the same day ("the mark needs to be color"): it says "its logo".
   */
  agreement: [
    "starl3xx approves all five words.",
    "The partner supplies its colors and its logo, and gets one round of feedback on the card face.",
    "Partner posts are labeled as a partnership.",
    "Neither side markets the words’ earnings as an investment. Both present them as collectibles that also earn.",
  ],
} as const;

const LOOK: CollabLook = { setId: 0, partner: MOCK.partner, url: null, a: MOCK.a, b: MOCK.b, stamp: MOCK.stamp, mark: "0-0" };
/** The frame's ink and the second color, as the card works them out from the two (lib/collabLook). */
const INKS = collabCardLook(LOOK);
const HERO = MOCK.words[0];
const RAISED = [true, true, true, true, true];
const LOWER = [false, false, false, false, false];
const CONTACT = `Message @${X_HANDLE} on X`;
const spelled = (n: number) => ["no", "one", "two", "three", "four", "five"][n] ?? String(n);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function ContactButton({ size = "md", tone = "candy" }: { size?: "md" | "lg"; tone?: "candy" | "gold" }) {
  const pad = size === "lg" ? "px-6 py-3.5 text-lg" : "px-4 py-2 text-sm";
  const color = tone === "gold" ? "bg-gold text-ink" : "bg-candy text-paper";
  return (
    <a href={X_URL} target="_blank" rel="noopener noreferrer" className={`${BTN} ${pad} ${color}`}>
      {size === "lg" ? CONTACT : "Start a set"}
      {size === "lg" ? <XLogo weight="bold" size={20} aria-hidden /> : <ArrowRight weight="bold" size={16} aria-hidden />}
    </a>
  );
}

/** One side of the card, standing on the page as the landing page's card does, with what it shows under it. */
function Side({ children, says }: { children: ReactNode; says: string }) {
  return (
    <div>
      <div className="card-stand w-full" style={{ "--card-sx": "8px", "--card-sy": "8px" } as CSSProperties}>
        <div className="card-corner overflow-hidden border-[3px] border-ink">{children}</div>
      </div>
      <p className="mt-3 text-sm text-ink/70">{says}</p>
    </div>
  );
}

/**
 * The card, both sides, with the label that says it is an illustration. The front is alive (the
 * game's own drawing); the back is its picture (see the note at the top of this file).
 */
function MockCard() {
  return (
    <figure className="m-0 flex flex-col gap-6">
      {/* first, so nobody meets the card before the label */}
      <figcaption className="rounded-xl border-2 border-ink bg-gold px-4 py-2.5 text-sm font-medium text-ink shadow-[2px_2px_0_#1b1714]">{ILLUSTRATION}</figcaption>
      <Side says="The front: your colors on the frame and the tiles, and your mark in a seal.">
        <div role="img" aria-label={`Illustration only, not a real set. The front of a collab card: the word ${HERO} on a stage, in ${MOCK.partner}’s colors, with ${MOCK.partner}’s logo in its seal.`}>
          <SceneFrame scene="stage" word={HERO} upper={RAISED} tier={COLLAB_TIER} collab={LOOK} watch />
        </div>
      </Side>
      <Side says="The back: your name on every card of the set, in the same two colors.">
        {/* eslint-disable-next-line @next/next/no-img-element -- one still picture from the game's own renderer, already sized */}
        <img
          src={MOCK.back}
          width={1200}
          height={675}
          loading="lazy"
          className="block h-auto w-full"
          alt={`Illustration only, not a real set. The back of the same card. It reads: ${COLLAB_TIER}. One of one. ${MOCK.partner}, 1 of ${COLLAB_WORDS}. Set: ${MOCK.set}.`}
        />
      </Side>
    </figure>
  );
}

function Feature({ visual, title, children }: { visual: ReactNode; title: string; children: ReactNode }) {
  return (
    <article className="cel flex flex-col rounded-2xl bg-paper p-6">
      <div className="flex h-[132px] items-center justify-center">{visual}</div>
      <h3 className="mt-5 font-display text-2xl font-extrabold leading-tight">{title}</h3>
      <p className="mt-3 leading-relaxed text-ink/70">{children}</p>
    </article>
  );
}

/** A set's moments, in the order players meet them (decisions.md, "Reserved word sets" and "Collab sets"). */
const MOMENTS: readonly { title: string; icon: ReactNode; body: string }[] = [
  {
    title: "Locked",
    icon: <Lock weight="fill" size={22} aria-hidden />,
    body: "A locked slot shows in the game’s Dictionary. Nothing about the set is public yet: not its name, not its words, and not who it is with.",
  },
  {
    title: "Revealed",
    icon: <Bell weight="fill" size={22} aria-hidden />,
    body: "The set’s name, your name, and the five words show, with a countdown to the day they unlock. Players who keep set reminders on are told.",
  },
  {
    title: "The first day",
    icon: <SealCheck weight="fill" size={22} aria-hidden />,
    body: `For the first ${GATE_HOURS_DEFAULT} hours, a player can claim ${spelled(PER_PLAYER_DEFAULT)} word of the set. You choose who that day is open to: every verified player, the wallets on your list, or the holders of your token on Base.`,
  },
  {
    title: "Open to all",
    icon: <Trophy weight="fill" size={22} aria-hidden />,
    body: `After that, every word that’s left is open to every player. Whoever spells a word first pays its claim fee (${usd(claimFeeUsd(COLLAB_TIER))} for a ${COLLAB_TIER} word) and owns it: the one card of that word, a one-of-one NFT on Base.`,
  },
];

export function CollabPage() {
  const practice = !isRealEconomy();
  const testnet = isChainBacked() && NETWORK.isTestnet;
  const own = tierWith(HERO, NO_COLLAB);

  return (
    <div className="overflow-x-clip">
      {/* Header */}
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Link href="/" className="min-w-0 shrink">
          <Wordmark />
        </Link>
        <nav className="flex shrink-0 items-center gap-6 text-sm font-medium">
          <a href="#moments" className="hidden hover:text-candy md:inline">
            How a set comes out
          </a>
          <a href="#words" className="hidden hover:text-candy md:inline">
            The words
          </a>
          <a href="#terms" className="hidden hover:text-candy md:inline">
            Terms
          </a>
          <ContactButton />
        </nav>
      </header>

      {/* Hero: the pitch, and the card it is about */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-8 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:pt-14">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-tileFace px-3 py-1 text-sm font-medium">
            <span className="h-2 w-2 rounded-full bg-teal" aria-hidden />
            Collab sets on Lexigotchi
          </p>
          <h1 className="mt-6 font-display text-[40px] font-extrabold leading-[0.98] tracking-tight sm:text-6xl lg:text-5xl xl:text-[60px]">
            Five words.
            <br />
            Your colors.
            <br />
            <span className="text-candy">One owner each.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/70 sm:text-xl">
            A collab set puts {spelled(COLLAB_WORDS)} words from the dictionary on cards in your colors, with your mark on every one.
            Each card is a one-of-one NFT on Base. Players spell them, own them, and wake them every day.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <ContactButton size="lg" />
            <a href="#terms" className={`${BTN} bg-paper px-6 py-3.5 text-lg text-ink`}>
              See the terms
            </a>
          </div>
          {practice && (
            <p className="mt-6 text-sm text-ink/70">
              <span className="mr-1.5 rounded border-2 border-ink/70 px-1.5 py-px text-xs font-medium text-ink/70">{testnet ? "Testnet" : "Preview"}</span>
              {testnet
                ? "The game runs on Base Sepolia with test $WORD until the contracts launch on Base."
                : "Balances are for practice until the contracts launch on Base."}
            </p>
          )}
        </div>
        <MockCard />
      </section>

      {/* The facts, derived: the dictionary, a set's size, one owner, the first day */}
      <section aria-label="A collab set in numbers" className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          <Stat figure={WORDS}>words to choose from</Stat>
          <Stat figure={COLLAB_WORDS}>words in a set</Stat>
          <Stat
            figure={
              <>
                1
                <TierMark tier={COLLAB_TIER} size={30} />
              </>
            }
          >
            owner for each word
          </Stat>
          <Stat figure={`${GATE_HOURS_DEFAULT} h`}>first day, open to who you choose</Stat>
        </div>
      </section>

      {/* What the partner gets: the colors, the mark, the rarity */}
      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <SectionHead kicker="What you get" title="Your look, on five cards." />
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <Feature title="Your colors on every card." visual={<TileWord word={MOCK.words[1]} upper={[true, false, true, false, false]} detail="full" size={42} tier={COLLAB_TIER} look={LOOK} />}>
            The frame and the tiles of all {spelled(COLLAB_WORDS)} cards take your two colors, on the front and on the back. The game tunes each
            color until the letters read on it.
          </Feature>
          <Feature
            title="Your mark, in a seal."
            visual={
              // the card's own seal (lib/cardArt/collabSeal), at the size a reader can study it
              <span className="grid h-[124px] w-[124px] place-items-center bg-contain" style={{ backgroundImage: `url("${collabSealUri(INKS.ink, INKS.accent)}")` }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- the partner's picture, only ever scaled */}
                <img src={MOCK.stamp} alt={`Illustration only: ${MOCK.partner}’s logo in a set’s seal.`} className="object-contain" style={{ width: `${SEAL_AT.mark * 100}%`, height: `${SEAL_AT.mark * 100}%` }} />
              </span>
            }
          >
            Your logo stands in a seal on each card’s front, in its own colors and exactly as you supply it. Your name is on every back, and
            the Dictionary names the set as a collaboration with you, with your link.
          </Feature>
          <Feature
            title={`${COLLAB_TIER} from the reveal.`}
            visual={
              <div className="flex flex-col items-center gap-3">
                <TierMark tier={COLLAB_TIER} size={64} />
                <span className="rounded-full border-2 border-ink bg-gold px-3 py-0.5 text-xs font-medium text-ink">1 of 1</span>
              </div>
            }
          >
            A collab word is {COLLAB_TIER} from the day its set is revealed, and a word that is rarer on its own keeps its rarity. {HERO} is
            a {own} word on its own.
          </Feature>
        </div>
      </section>

      {/* How a set comes out */}
      <section id="moments" className="scroll-mt-6 border-y-[3px] border-ink bg-paper-dark/60">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <SectionHead kicker="How a set comes out" title="A locked slot, a reveal, and a first day." />
          <ol className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {MOMENTS.map((m, i) => (
              <li key={m.title} className="cel flex flex-col rounded-2xl bg-paper p-6">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border-[3px] border-ink bg-tileFace">{m.icon}</span>
                <div className="mt-5 flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-candy text-sm font-medium text-paper">
                    {i + 1}
                  </span>
                  <h3 className="font-display text-xl font-extrabold">{m.title}</h3>
                </div>
                <p className="mt-3 leading-relaxed text-ink/70">{m.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* The words: any five, and a search of the dictionary */}
      <section id="words" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:px-8">
        <SectionHead kicker="The words" title={`Any ${spelled(COLLAB_WORDS)} words in the dictionary.`}>
          The dictionary has {WORDS} five-letter words. You choose the {spelled(COLLAB_WORDS)} that say who you are.
        </SectionHead>
        <div className="mt-12 grid items-start gap-6 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="cel flex flex-col rounded-2xl bg-paper p-6">
            <h3 className="font-display text-xl font-extrabold">The illustration’s {spelled(COLLAB_WORDS)}</h3>
            <ul className="mt-5 flex flex-col gap-3" aria-label={`Illustration only: ${MOCK.words.join(", ")}`}>
              {MOCK.words.map((w) => (
                <li key={w} className="flex">
                  <TileWord word={w} upper={LOWER} detail="tile" size={44} tier={COLLAB_TIER} look={LOOK} still />
                </li>
              ))}
            </ul>
            <ul className="mt-6 list-disc space-y-2 pl-5 leading-relaxed text-ink/70">
              <li>A word is five letters, and it is in the game’s dictionary.</li>
              <li>A word is in one set only, and a word a player already owns stays out.</li>
              <li>{TERMS.agreement[0]}</li>
            </ul>
          </div>
          <WordSearch />
        </div>
      </section>

      {/* The game, for someone who has never opened it */}
      <section id="game" className="scroll-mt-6 border-y-[3px] border-ink bg-paper-dark/60">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <SectionHead kicker="The game" title="A word-pet game on Base.">
            Collect living letters, raise them, and spell words nobody else can own.
          </SectionHead>
          <ol className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((s) => (
              <li key={s.n} className="cel flex flex-col rounded-2xl bg-paper p-6">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-candy text-sm font-medium text-paper">
                    {s.n}
                  </span>
                  <h3 className="font-display text-xl font-extrabold">{s.title}</h3>
                </div>
                <p className="mt-3 leading-relaxed text-ink/70">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Link href="/" className={`${BTN} bg-paper px-4 py-2 text-sm text-ink`}>
              See the game
            </Link>
            <Link href="/play" className={`${BTN} bg-paper px-4 py-2 text-sm text-ink`}>
              Play it
            </Link>
            <a href="/docs" className={`${BTN} bg-paper px-4 py-2 text-sm text-ink`}>
              Read the docs
            </a>
          </div>
        </div>
      </section>

      {/* The terms: what the owner decides, as he gave it */}
      <section id="terms" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:px-8">
        <SectionHead kicker="Terms" title={`The first ${spelled(TERMS.foundingSets)} sets are free.`} />
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="cel rounded-2xl bg-paper p-6">
            <h3 className="font-display text-2xl font-extrabold leading-tight">Founding partner set</h3>
            <p className="fig mt-4 text-5xl">$0</p>
            <p className="mt-3 leading-relaxed text-ink/70">{capital(spelled(TERMS.foundingSets))} sets only.</p>
          </div>
          <div className="cel rounded-2xl bg-paper p-6">
            <h3 className="font-display text-2xl font-extrabold leading-tight">Sponsor set</h3>
            <p className="fig mt-4 text-5xl">${TERMS.sponsorUsd.toLocaleString("en-US")}</p>
            <p className="mt-3 leading-relaxed text-ink/70">For each set after launch, paid in USDC.</p>
          </div>
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="cel rounded-2xl bg-paper p-6">
            <h3 className="font-display text-xl font-extrabold">What goes in the agreement</h3>
            <ul className="mt-4 list-disc space-y-2 pl-5 leading-relaxed text-ink/70">
              {TERMS.agreement.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
          <div className="cel rounded-2xl bg-paper p-6">
            <h3 className="font-display text-xl font-extrabold">Who gets the words</h3>
            <p className="mt-4 leading-relaxed text-ink/70">
              Players do. Each word is a one-of-one NFT on Base: it belongs to the player who claims it, and it lives in that player’s
              wallet. A set does not come with its words: a partner who wants one spells it, like any player.
            </p>
          </div>
        </div>
      </section>

      {/* Closing call */}
      <section className="border-t-[3px] border-ink bg-candy text-paper">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-8 px-5 py-20 text-center sm:px-8">
          <TileWord word="HEYOO" upper={RAISED} state="celebrate" detail="full" size={64} className="sm:hidden" />
          <TileWord word="HEYOO" upper={RAISED} state="celebrate" detail="full" size={96} className="hidden sm:flex" />
          <h2 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Got {spelled(COLLAB_WORDS)} words in mind?</h2>
          <ContactButton size="lg" tone="gold" />
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t-[3px] border-ink">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-3">
            <Wordmark small />
            <span className="text-ink/70">
              Made by <A href="https://starl3xx.fun">starl3xx</A>
            </span>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2 font-medium text-ink/70">
            <Link href="/" className="hover:text-candy">
              The game
            </Link>
            <Link href="/play" className="hover:text-candy">
              Play
            </Link>
            <a href="/docs" className="hover:text-candy">
              Docs
            </a>
            <a href={X_URL} target="_blank" rel="noopener noreferrer" className="hover:text-candy">
              @{X_HANDLE} on X
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
