/**
 * The collab pitch, one page a company, at `/collab/{slug}` (decisions.md, "The collab pitch
 * page"): what a collab set is, what THAT company's card would look like, how a set comes out, and
 * the terms, for someone who has never opened the game. The owner sends a company its own link;
 * nothing in the game or on the landing page links here, and every page asks search engines to
 * leave it out (app/collab/[partner]/page.tsx).
 *
 * A server component with no wallet code, like the landing page, and in its pieces (./LandingPage).
 * Every number that the game decides is derived (the dictionary, the set rules, the claim fee). The
 * two that the owner decides are typed, in TERMS, as he gave them.
 *
 * THE ILLUSTRATION. A page's card is drawn in a real company's colors, with its logo in the seal,
 * because the owner asked for exactly that. It is the ONE exception to "no real partner, name,
 * logo, or color ships in this repository", and it stays this narrow:
 * - It is not a set. It is one entry in ./collabPitches (the ONE file that names a company, and
 *   where each entry's own notes are) and two files in public/collab/. Never make it in a database
 *   that players read.
 * - A company is shown its own card, and no other company's: a page a company.
 * - The label (./collabPitches illustrationOf) stands beside the cards, and every picture's own
 *   description says it too.
 * - A page's title, description, and share picture never name the company.
 * - It follows the company's own brand guide where there is one (the entry says how).
 *
 * The front is the game's own card (SceneFrame with a look built by hand, as the console's preview
 * does), so it follows the card wherever its design goes. It stands on Stock (light), the face
 * every word starts on, which for a collab word is the collab stock (lib/cardArt/collabStock: a
 * pinstriped wall in the set's two colors; the owner, 2026-11-29: "make sure the collab pages are
 * updates as well"). The back is ONE picture from the game's
 * own back renderer, because the game's back needs a player's word (./collabPitches says how to
 * make one).
 *
 * The page says "NFT", which the messaging guide keeps out of everything a PLAYER reads. This page
 * is for a partner, and the owner asked for the word here ("collab page should mention that the
 * cards are one-of-one NFTs on Base"): tests/copy-rules.test.ts allows it in this file only.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { CLAIMABLE, CLAIM_FROM, HELD, HOW_IT_WORKS, WORDS, usd } from "@/lib/howItWorks";
import { claimFeeUsd } from "@/lib/params";
import { aTierWord } from "@/lib/claimFee";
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
import { ArrowRight, Bell, Lock, SealCheck, XLogo } from "@/components/game/ui/icons";
import { GameIcon } from "@/components/game/GameIcon";
import { LhawMark } from "@/components/brand/LhawMark";
import { ParlorLampButton } from "@/components/game/ParlorLampButton";
import { A, BTN, SectionHead, Stat, Wordmark } from "./LandingPage";
import { EMPTY_PITCH_AVAILABILITY, FOUNDING_SETS, type PitchAvailability } from "@/lib/admin/dictionaryPlan";
import { illustrationOf, type Pitch } from "./collabPitches";
import { CollabHeroCard } from "./CollabHeroCard";
import { CollabWordsExplorer } from "./CollabWordsExplorer";

/** What the owner decides (starl3xx, 2026-11-28), as he gave it. */
export const TERMS = {
  /** "2 founding partner Sets will be free" */
  foundingSets: FOUNDING_SETS,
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

/** A pitch's look, as the game's card takes one (the console's preview builds the same by hand). */
const lookOf = (pitch: Pitch): CollabLook => ({ setId: 0, partner: pitch.partner, url: null, a: pitch.a, b: pitch.b, stamp: pitch.stamp, mark: "0-0" });
const RAISED = [true, true, true, true, true];
const LOWER = [false, false, false, false, false];
const CONTACT = `Message @${X_HANDLE} on X`;
const LHAW_URL = "https://letshaveaword.fun";
const spelled = (n: number) => ["no", "one", "two", "three", "four", "five"][n] ?? String(n);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function ContactButton({ size = "md", tone = "candy", className = "" }: { size?: "md" | "lg"; tone?: "candy" | "gold"; className?: string }) {
  const pad = size === "lg" ? "px-6 py-3.5 text-lg" : "px-4 py-2 text-sm";
  const color = tone === "gold" ? "bg-gold text-ink" : "bg-candy-deep text-paper";
  return (
    <a href={X_URL} target="_blank" rel="noopener noreferrer" className={`${BTN} ${pad} ${color} ${className}`}>
      {size === "lg" ? CONTACT : "Start a set"}
      {size === "lg" ? <XLogo weight="bold" size={20} aria-hidden /> : <ArrowRight weight="bold" size={16} aria-hidden />}
    </a>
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
    icon: <GameIcon name="pot" size={22} />,
    body: `After that, every word that’s left is open to every player. Whoever spells a word first pays its claim fee (${usd(claimFeeUsd(COLLAB_TIER))} for ${aTierWord(COLLAB_TIER)}) and owns it: the one card of that word, a one-of-one NFT on Base.`,
  },
];

const PARTNER_LIFT = [
  { n: 1, title: "Pick five words", note: "Any five from the dictionary." },
  { n: 2, title: "Send logo + colors", note: "One supplied mark and two hex colors." },
  { n: 3, title: "Pick Day-1 access", note: "Token holders, allowlist, or all verified players." },
  { n: 4, title: "Approve the card", note: "One round of feedback before reveal." },
] as const;

export function CollabPage({
  pitch,
  availability = EMPTY_PITCH_AVAILABILITY,
}: {
  pitch: Pitch;
  availability?: PitchAvailability;
}) {
  const practice = !isRealEconomy();
  const testnet = isChainBacked() && NETWORK.isTestnet;
  const look = lookOf(pitch);
  // the frame's ink and the second color, as the card works them out from the two (lib/collabLook)
  const inks = collabCardLook(look);
  const hero = pitch.words[0];
  // the first word's own rarity. A sentence writes it with aTierWord ("an Uncommon word"): a typed "a" before it read "a Uncommon word"
  const own = tierWith(hero, NO_COLLAB);
  const collabFee = usd(claimFeeUsd(COLLAB_TIER));
  const sponsorPrice = `$${TERMS.sponsorUsd.toLocaleString("en-US")}`;
  const foundingTaken = Math.max(0, Math.min(TERMS.foundingSets, availability.foundingTaken));
  const foundingRemaining = Math.max(0, TERMS.foundingSets - foundingTaken);
  const foundingNamed = availability.foundingPartners.length > 0 ? availability.foundingPartners.join(", ") : null;

  const heroPill =
    foundingTaken === 0
      ? `Launch collab · ${TERMS.foundingSets} free founding sets`
      : foundingRemaining > 0
        ? `Launch collab · ${foundingRemaining} of ${TERMS.foundingSets} founding slots left${foundingNamed ? ` (alongside ${foundingNamed})` : ""}`
        : `Launch collab · Founding slots filled${foundingNamed ? ` (${foundingNamed})` : ""}`;

  const termsHeading =
    foundingTaken === 0
      ? `The first ${spelled(TERMS.foundingSets)} sets are free.`
      : foundingRemaining > 0
        ? `${capital(spelled(foundingRemaining))} free founding ${foundingRemaining === 1 ? "set" : "sets"} left.`
        : `Sponsor sets are ${sponsorPrice} in USDC.`;

  const termsBadge =
    foundingTaken === 0
      ? `Launch offer · ${TERMS.foundingSets} slots`
      : foundingRemaining > 0
        ? `${foundingRemaining} of ${TERMS.foundingSets} slots left`
        : `All ${TERMS.foundingSets} slots filled`;

  const termsBody =
    foundingTaken === 0
      ? `${capital(spelled(TERMS.foundingSets))} sets only. Full set, reveal, and first-day gate, free for launch partners who co-announce on reveal day.`
      : foundingRemaining > 0
        ? `${capital(spelled(TERMS.foundingSets))} launch sets total: ${spelled(foundingTaken)} ${foundingTaken === 1 ? "is" : "are"} locked${foundingNamed ? ` with ${foundingNamed}` : ""}, and ${spelled(foundingRemaining)} remains. Full set, reveal, and first-day gate, free for launch partners who co-announce on reveal day.`
        : `All ${spelled(TERMS.foundingSets)} free launch slots are filled${foundingNamed ? ` (${foundingNamed})` : ""}. Future collab sets use the sponsor rate.`;

  const closingLine =
    foundingTaken === 0
      ? `Send a note on X to lock in one of the ${spelled(TERMS.foundingSets)} free founding partner slots before launch.`
      : foundingRemaining > 0
        ? `Send a note on X to lock in the ${foundingRemaining === 1 ? "final" : "next"} free founding partner slot${foundingNamed ? ` alongside ${foundingNamed}` : ""} before launch.`
        : "Send a note on X to plan a sponsor set.";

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
          <ParlorLampButton size="sm" />
          <ContactButton />
        </nav>
      </header>

      {/* Hero: the pitch, and the interactive flip card it is about */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pb-20 lg:pt-12">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border-[1.25px] border-ink/25 bg-tileFace px-3 py-1 text-sm font-medium">
            <span className="h-2 w-2 rounded-full bg-teal" aria-hidden />
            {heroPill}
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
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            <ContactButton size="lg" className="w-full sm:w-auto" />
            <a href="#terms" className={`${BTN} w-full bg-paper px-6 py-3.5 text-lg text-ink sm:w-auto`}>
              See the terms
            </a>
          </div>
          <p className="mt-5 text-sm font-medium text-ink">
            {foundingTaken === 0 ? (
              <>
                First {spelled(TERMS.foundingSets)} launch sets are $0{" "}
                <span className="font-normal text-ink/70">(normally {sponsorPrice} in USDC after launch).</span>
              </>
            ) : foundingRemaining > 0 ? (
              <>
                {foundingRemaining} of {TERMS.foundingSets} free launch sets {foundingRemaining === 1 ? "remains" : "remain"}
                {foundingNamed ? `, alongside ${foundingNamed}` : ""}{" "}
                <span className="font-normal text-ink/70">($0, normally {sponsorPrice} in USDC after launch).</span>
              </>
            ) : (
              <>
                All {spelled(TERMS.foundingSets)} free launch sets are filled{foundingNamed ? ` (${foundingNamed})` : ""}.{" "}
                <span className="font-normal text-ink/70">Sponsor sets are {sponsorPrice} in USDC.</span>
              </>
            )}
          </p>
          {practice && (
            <p className="mt-3 text-sm text-ink/70">
              <span className="mr-1.5 rounded-full border-[1.25px] border-ink/25 bg-card px-2 py-px text-xs font-medium text-ink/70">{testnet ? "Testnet" : "Preview"}</span>
              {testnet
                ? "Live on Base Sepolia with test $WORD ahead of launch on Base."
                : "Balances are for practice until the contracts launch on Base."}
            </p>
          )}
        </div>
        <CollabHeroCard
          hero={hero}
          disclaimer={illustrationOf(pitch)}
          backSrc={pitch.back}
          front={
            <div role="img" aria-label={`Illustration only, not a real set. The front of a collab card: the word ${hero} in front of a pinstriped wall, in ${pitch.partner}’s colors, with ${pitch.partner}’s logo in its seal.`}>
              {/* Stock (light), the face every word starts on: a collab word's is the collab stock (lib/cardArt/collabStock) */}
              <SceneFrame scene="stock" word={hero} upper={RAISED} tier={COLLAB_TIER} collab={look} watch />
            </div>
          }
          back={
            // eslint-disable-next-line @next/next/no-img-element -- one still picture from the game's own renderer, already sized
            <img
              src={pitch.back}
              width={1200}
              height={675}
              loading="lazy"
              className="block h-full w-full"
              draggable={false}
              alt={`Illustration only, not a real set. The back of the same card. It reads: ${COLLAB_TIER}. One of one. ${pitch.partner}, 1 of ${COLLAB_WORDS}. Set: ${pitch.set}.`}
            />
          }
        />
      </section>

      {/* The facts, derived: the dictionary, a set's size, one owner, the first day */}
      <section aria-label="A collab set in numbers" className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          <Stat figure={CLAIMABLE}>words to choose from at launch</Stat>
          <Stat figure={COLLAB_WORDS}>one-of-one cards in a set</Stat>
          <Stat
            figure={
              <>
                1
                <TierMark tier={COLLAB_TIER} size={30} />
              </>
            }
          >
            owner per word, woken daily
          </Stat>
          <Stat figure={`${GATE_HOURS_DEFAULT} h`}>first day gated to your holders or list</Stat>
        </div>
      </section>

      {/* What the partner gets: daily presence, seal, token-gated perk, and rarity */}
      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <SectionHead kicker="What you get" title="Your look, built to stay in front of players." />
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <Feature
            title="Daily presence, not a one-day drop."
            visual={
              <div className="char-stage flex h-full w-full items-center justify-center px-2">
                <TileWord word={pitch.words[1]} upper={[true, false, true, false, false]} detail="full" size={44} tier={COLLAB_TIER} look={look} />
              </div>
            }
          >
            The frame and tiles of all {spelled(COLLAB_WORDS)} cards wear your two colors, tuned so every letter reads cleanly, and each card
            starts on a wall pinstriped in them. Because
            players wake staked words every day to earn $WORD and stay in the daily jackpot, your set stays in their daily routine, on X
            and Farcaster share cards, and on the Market.
          </Feature>
          <Feature
            title="Your mark, in a seal."
            visual={
              // the card's own seal (lib/cardArt/collabSeal), at the size a reader can study it
              <span className="grid h-[124px] w-[124px] place-items-center bg-contain" style={{ backgroundImage: `url("${collabSealUri(inks.ink, inks.accent)}")` }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- the partner's picture, only ever scaled */}
                <img src={pitch.stamp} alt={`Illustration only: ${pitch.partner}’s logo in a set’s seal.`} className="object-contain" style={{ width: `${SEAL_AT.mark * 100}%`, height: `${SEAL_AT.mark * 100}%` }} />
              </span>
            }
          >
            Your logo stands in a seal on each card’s front, in its own colors and exactly as you supply it. Your name is on every back, and
            the Dictionary names the set as a collaboration with you, with your link.
          </Feature>
          <Feature
            title="A Day-1 perk for your community."
            visual={
              <div className="flex flex-col items-center gap-3">
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-ink bg-tileFace shadow-[3px_3px_0_#1b1714]">
                  <SealCheck weight="fill" size={34} className="text-teal-ink" aria-hidden />
                </span>
                <span className="rounded-full border-[1.25px] border-teal-ink/35 bg-wash-teal px-3 py-0.5 text-xs font-medium text-teal-ink">
                  {GATE_HOURS_DEFAULT}h holder gate
                </span>
              </div>
            }
          >
            Gate the first {GATE_HOURS_DEFAULT} hours exclusively to holders of your token on Base, wallets on your allowlist, or every
            verified player. It is a ready-made perk for your community with zero engineering work on your side.
          </Feature>
          <Feature
            title={`${COLLAB_TIER} from the reveal.`}
            visual={
              <div className="flex flex-col items-center gap-3">
                <TierMark tier={COLLAB_TIER} size={64} />
                <span className="rounded-full border-[1.25px] border-gold-deep/40 bg-wash-gold px-3 py-0.5 text-xs font-medium text-gold-ink">1 of 1</span>
              </div>
            }
          >
            A collab word is {COLLAB_TIER} from the day its set is revealed, and a word that is rarer on its own keeps its
            rarity. {hero} is {aTierWord(own)} on its own.
          </Feature>
        </div>
      </section>

      {/* How a set comes out + visual Dictionary placement preview */}
      <section id="moments" className="scroll-mt-6 border-y-[3px] border-ink bg-paper-dark/60">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <SectionHead kicker="How a set comes out" title="A locked slot, a reveal, and a first day." />
          <ol className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {MOMENTS.map((m, i) => (
              <li key={m.title} className="cel flex flex-col rounded-2xl bg-paper p-6">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border-[3px] border-ink bg-tileFace">{m.icon}</span>
                <div className="mt-5 flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-candy text-sm font-medium text-paper">
                    {i + 1}
                  </span>
                  <h3 className="font-display text-xl font-extrabold leading-tight">{m.title}</h3>
                </div>
                <p className="mt-3 leading-relaxed text-ink/70">{m.body}</p>
              </li>
            ))}
          </ol>

          {/* Compact preview of how a revealed set card looks inside the game's Dictionary */}
          <div className="mt-8 rounded-2xl border-[3px] border-ink bg-card p-5 shadow-[4px_4px_0_#1b1714] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-ink/70">How a revealed set appears inside the game’s Dictionary</p>
              <span className="rounded-full border-[1.25px] border-ink/25 bg-tileFace px-2.5 py-0.5 text-xs font-medium text-ink/70">
                Illustration only
              </span>
            </div>
            <div className="mt-4 rounded-xl border-2 border-ink bg-paper p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 className="font-display text-lg font-extrabold leading-tight">{pitch.set}</h3>
                <span className="text-xs font-medium text-ink/70">Unlocks in 2d 14h</span>
              </div>
              <p className="mt-1 text-sm text-ink/70">
                A collaboration with <span className="font-medium text-ink underline underline-offset-2">{pitch.partner}</span>
              </p>
              <p className="mt-1 text-sm text-ink/70">
                <span className="font-medium text-gold-ink">First day: one word per player.</span> Open to holders of your token on Base.
              </p>
              {/* One dashed box a row on a narrow phone, and two only from 416 px. A grid's columns
                  share its width and DO get narrower than what is in them, so two a row left a
                  box's content narrower than its word (five 22 px tiles, 118 px) on every page
                  under 416 px: under 376 px the tiles stood on the dashed border, and at 344 px and
                  under one word's last tile covered the next word's first. 416 px is the first
                  width at which a row of two holds a whole word inside each box's padding (the line
                  under the word is the shorter of the two). The tiles are the game's own and stay
                  22 px: the boxes move, and nothing is scaled. Measured in Chromium and WebKit;
                  tests/collab-page.test.tsx holds the classes and the sum. */}
              <div className="mt-4 grid gap-2.5 min-[416px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
                {pitch.words.map((w) => (
                  <div key={w} className="flex flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-ink/30 bg-card/70 px-2.5 py-2.5">
                    <TileWord word={w} upper={LOWER} detail="tile" size={22} tier={COLLAB_TIER} look={look} still />
                    <span className="text-xs font-medium text-ink/70">{COLLAB_TIER} · {collabFee}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* The words: interactive 5-word picker, live branded preview, and dictionary search */}
      <section id="words" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:px-8">
        <SectionHead kicker="The words" title={`Any ${spelled(COLLAB_WORDS)} words in the dictionary.`}>
          The dictionary has {WORDS} words, with {HELD} held back for themed sets and partner collabs. You choose the {spelled(COLLAB_WORDS)} that say who you are. Try any word on the
          card below.
        </SectionHead>
        <CollabWordsExplorer
          pitch={pitch}
          look={look}
          spelledCount={spelled(COLLAB_WORDS)}
          approvalRule={TERMS.agreement[0]}
        />
      </section>

      {/* The game, for someone who has never opened it + $WORD universe credibility */}
      <section id="game" className="scroll-mt-6 border-y-[3px] border-ink bg-paper-dark/60">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <SectionHead kicker="The game" title="A word-pet game on Base.">
            Collect living letters, raise them, and spell words nobody else can own.
          </SectionHead>
          <ol className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((s) => {
              const body =
                s.id === "spell"
                  ? `Five letters make a word from the ${WORDS}-word dictionary, and that word is yours alone: every word has one owner. Claiming a word starts at ${CLAIM_FROM} in $WORD and scales by rarity (${collabFee} for ${COLLAB_TIER}).`
                  : s.body;
              return (
                <li key={s.n} className="cel flex flex-col rounded-2xl bg-paper p-6">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-candy text-sm font-medium text-paper">
                      {s.n}
                    </span>
                    <h3 className="font-display text-xl font-extrabold leading-tight">{s.title}</h3>
                  </div>
                  <p className="mt-3 leading-relaxed text-ink/70">{body}</p>
                </li>
              );
            })}
          </ol>

          {/* $WORD universe credibility strip */}
          <div className="cel mt-8 flex flex-col items-start justify-between gap-5 rounded-2xl bg-paper p-6 lg:flex-row lg:items-center">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border-[3px] border-ink bg-tileFace">
                <LhawMark variant="logo" size={48} rounded={false} className="h-full w-full" />
              </span>
              <div>
                <h3 className="font-display text-lg font-extrabold leading-tight">
                  Built in the $WORD universe, alongside <A href={LHAW_URL}>Let’s Have A Word!</A>
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-ink/70">
                  Same dictionary and same $WORD token on Base and Farcaster, with a live community of daily word-game players and an active
                  beta running ahead of launch.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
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
        </div>
      </section>

      {/* The terms: what the owner decides, as he gave it */}
      <section id="terms" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:px-8">
        <SectionHead kicker="Terms" title={termsHeading} />
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="cel rounded-2xl bg-tileFace p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-2xl font-extrabold leading-tight">Founding partner set</h3>
              <span className="rounded-full border-[1.25px] border-gold-deep/40 bg-wash-gold px-3 py-0.5 text-xs font-medium text-gold-ink">
                {termsBadge}
              </span>
            </div>
            <p className="fig mt-4 text-5xl">$0</p>
            <p className="mt-3 leading-relaxed text-ink/70">
              {termsBody}
            </p>
          </div>
          <div className="cel rounded-2xl bg-paper p-6">
            <h3 className="font-display text-2xl font-extrabold leading-tight">Sponsor set</h3>
            <p className="fig mt-4 text-5xl">{sponsorPrice}</p>
            <p className="mt-3 leading-relaxed text-ink/70">For each set after launch, paid in USDC.</p>
          </div>
        </div>

        {/* Low-lift partner checklist */}
        <div className="cel mt-6 rounded-2xl bg-paper p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-xl font-extrabold">What we need from you</h3>
            <span className="text-sm font-medium text-ink/70">About 15 minutes · zero engineering work</span>
          </div>
          <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PARTNER_LIFT.map((step) => (
              <li key={step.n} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-tileFace text-xs font-medium text-ink">
                  {step.n}
                </span>
                <div>
                  <p className="font-display text-base font-extrabold leading-tight">{step.title}</p>
                  <p className="mt-0.5 text-sm leading-snug text-ink/70">{step.note}</p>
                </div>
              </li>
            ))}
          </ol>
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
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-5 py-20 text-center sm:px-8">
          {/* `watch`: its letters look at a mouse over them, as the landing page's HEYOO does (decisions.md #79) */}
          <TileWord word="HEYOO" upper={RAISED} state="celebrate" detail="full" size={64} className="sm:hidden" watch />
          <TileWord word="HEYOO" upper={RAISED} state="celebrate" detail="full" size={96} className="hidden sm:flex" watch />
          <h2 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Got {spelled(COLLAB_WORDS)} words in mind?</h2>
          <p className="max-w-lg text-base text-paper sm:text-lg">
            {closingLine}
          </p>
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
