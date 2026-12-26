import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { CountPage } from "@/components/CountPage";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import { ShowcaseCase } from "@/components/cards/ShowcaseCase";
import { Lockup } from "@/components/brand/Lockup";
import { ParlorLampButton } from "@/components/game/ParlorLampButton";
import { TierMark } from "@/components/game/TierMark";
import { ArrowRight } from "@/components/game/ui/icons";
import { WordAvailabilityChecker } from "@/components/landing/WordAvailabilityChecker";
import { WordStripLive } from "@/components/WordStrip";
import { stageName } from "@/lib/ascension";
import { wordPlayPath } from "@/lib/gameLinks";
import { NETWORK } from "@/lib/onchain/network";
import { tierWith } from "@/lib/rarity";
import { collabSoon } from "@/lib/raritySoon";
import { isWord } from "@/lib/dictionary";
import { parseLinkStage, showcaseBackPath, showcaseCardUrl, showcaseText, showcaseTitle, showcaseUrl } from "@/lib/showcase";
import { parseShowcase } from "@/lib/showcaseServer";
import { cardLevelSoon } from "@/lib/onchain/cardLevel";
import { addressOf, isSuiteDeployed } from "@/lib/onchain/addresses";
import { wordsAbi } from "@/lib/onchain/abis";
import { getPublicClient } from "@/lib/onchain/reads";
import { tokenIdOf } from "@/lib/onchain/tokenId";
import type { Gild } from "@/components/game/TileCharacter";
import { parseLinkScene, sceneMeta } from "@/lib/scenes";
import { cardNumberSoon } from "@/lib/onchain/cardNumbers";
import { BASE_APP_ID, PRELAUNCH, SITE_URL, embedsWithImage } from "@/lib/site";
import { safeJsonLd, wordShareDescription, wordShareJsonLd } from "@/lib/seo";
import { caseSoon } from "@/lib/shop/caseSoon";
import { hiddenFromPages } from "@/lib/sets/pageHidden";
import { heldLine } from "@/lib/sets/copy";
import { fmtWord } from "@/lib/wordAmount";
import { rareLettersIn } from "@/lib/wordAvailability";
import { readWordAvailability } from "@/lib/wordAvailabilityServer";

/**
 * A shared Showcase (lib/showcase): the page an X or Farcaster link opens. Its metadata is the
 * point: X reads `og:image` (the word's card, 1.91:1) and Farcaster reads `fc:miniapp` (the same,
 * 3:2, with the launch button). A person who taps through sees the word's card and a way in. Only dictionary words (and the game's own house cards) draw; anything else is a 404.
 */
type Props = {
  params: Promise<{ text: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const tiles = parseShowcase((await params).text);
  if (!tiles) return {};
  // A word held back for a set (decisions.md #111): no card, no title of its own, and not indexed.
  if (await hiddenFromPages(tiles.map((t) => t.char).join(""))) return { robots: { index: false, follow: true } };
  const scene = parseLinkScene((await searchParams).scene);
  const text = showcaseText(tiles);
  const plain = tiles.map((t) => t.char).join("");
  const dictWord = isWord(plain);
  const title = showcaseTitle(text, isWord(tiles.map((t) => t.char).join("")));
  // The pictures' addresses name the word's stage (read from the chain, never from this link), so a
  // word shared again after an ascension gets pictures at new addresses (lib/showcase, stageQuery).
  // And its collab look, read from the sets (lib/showcase, markQuery): a word shared again after
  // its set's reveal gets pictures at new addresses too. And its case, the server's answer
  // (decisions.md #110; never this link's `k`): a word in its case is pictured in it, at an
  // address that names the day it went in. A read that fails names none: the picture then reads
  // the case itself, and is kept for minutes.
  const [stage, collab, cased, cardNumber, claimedNow] = await Promise.all([
    stageOf(plain, parseLinkStage((await searchParams).g)),
    collabSoon(),
    dictWord ? caseSoon(plain) : null,
    dictWord ? cardNumberSoon(plain) : null,
    dictWord ? isWordClaimedSoon(plain) : false,
  ]);
  const mark = collab.get(plain.toUpperCase())?.mark;
  const caseDay = cased?.day ?? null;
  const card = { url: showcaseCardUrl(text, "x", scene, false, stage, mark, caseDay), width: 1200, height: 630, alt: `${text} in Lexigotchi tiles, ${sceneMeta(scene).name}${caseDay ? ", in its Collector’s case" : ""}` };
  const embeds = embedsWithImage(showcaseCardUrl(text, "fc", scene, false, stage, mark, caseDay));
  // Search engines index a currently owned word's page only (decisions.md #97). A dissolved word
  // still keeps its historical card number, so check live `Words.ownerOf` instead of `cardNumber`
  // alone; a read that can't finish in time treats the word as unclaimed (noindex), never the reverse.
  const unclaimed = dictWord && !claimedNow;
  const description = wordShareDescription({
    word: plain.toUpperCase(),
    isDictWord: dictWord,
    claimed: claimedNow,
    cardNumber,
    tier: claimedNow ? tierWith(plain, collab) : null,
  });
  return {
    ...(unclaimed ? { robots: { index: false, follow: true } } : {}),
    title,
    description,
    alternates: { canonical: showcaseUrl(text, scene) },
    openGraph: { title, description, url: showcaseUrl(text, scene), siteName: "Lexigotchi", images: [card] },
    twitter: { card: "summary_large_image", site: "@lexigotchi", title, description, images: [card] },
    other: {
      "fc:miniapp": JSON.stringify(embeds.miniapp),
      "fc:frame": JSON.stringify(embeds.frame),
      "base:app_id": BASE_APP_ID,
    },
  };
}

/**
 * A dictionary word's ascension stage, from the chain, waited for only a moment; none for a house
 * card or before the game is deployed. `hint` is the stage this page's own link names: never shown,
 * only a reason to read the chain again when it differs from the stage kept a moment ago.
 */
async function stageOf(word: string, hint: number | null): Promise<number | null> {
  return isWord(word) && isSuiteDeployed() ? cardLevelSoon(word, hint) : null;
}

const ZERO_ADDR = "0x0000000000000000000000000000000000000000";

/** Live ownership check via `Words.ownerOf`, bounded to 1.5s so dissolved words stay `noindex`. */
async function isWordClaimedSoon(word: string, ms = 1500): Promise<boolean> {
  if (!isSuiteDeployed()) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  const read = getPublicClient()
    .readContract({
      address: addressOf("words"),
      abi: wordsAbi,
      functionName: "ownerOf",
      args: [tokenIdOf(word.toUpperCase())],
    })
    .then((owner) => typeof owner === "string" && owner.toLowerCase() !== ZERO_ADDR)
    .catch(() => false);
  return Promise.race([read, late]).finally(() => clearTimeout(timer));
}

export default async function ShowcasePage({ params, searchParams }: Props) {
  const tiles = parseShowcase((await params).text);
  if (!tiles) notFound();
  const scene = parseLinkScene((await searchParams).scene);
  const text = showcaseText(tiles);
  const word = tiles.map((t) => t.char).join("");
  // A word held back for a set (decisions.md #111, the owner's choice, 2026-12-02): one line, no card.
  if (await hiddenFromPages(word)) return <HeldWordPage word={word} />;
  const upper = tiles.map((t) => t.upper);
  // A house card (HEYOO) is no dictionary word: it has no rarity and no number, and its card says so
  // by carrying no ribbon. A word's number is the chain's, never the link's, and the page waits
  // for it only a moment (cardNumberSoon).
  const dictWord = isWord(word);
  const plainUpper = word.toUpperCase();
  const collab = await collabSoon();
  const tier = dictWord ? tierWith(word, collab) : undefined;
  // The word's collab look, handed to the card: this page is outside the game, where a card looks
  // its own up. `null` for any other word (and a house card).
  const look = collab.get(plainUpper) ?? null;
  const [number, stage, cased, availability] = await Promise.all([
    tier ? cardNumberSoon(word) : null,
    stageOf(word, parseLinkStage((await searchParams).g)),
    dictWord ? caseSoon(word) : null,
    dictWord ? readWordAvailability(plainUpper) : null,
  ]);
  const liveNumber = availability?.state === "owned" ? (availability.number ?? number) : null;
  const ascensionLabel = stage && stage > 0 ? stageName(stage) : null;
  const grails = dictWord ? rareLettersIn(plainUpper) : [];
  const unit = NETWORK.isTestnet ? "test $WORD" : "$WORD";
  const pageUrl = showcaseUrl(text, scene);
  const cardImgUrl = showcaseCardUrl(text, "x", scene, false, stage, look?.mark, cased?.day ?? null);
  const claimedLd =
    dictWord && tier && availability?.state === "owned"
      ? wordShareJsonLd({
          word: plainUpper,
          url: pageUrl,
          imageUrl: cardImgUrl,
          tier,
          cardNumber: liveNumber,
          ownerLabel: availability.ownerLabel,
          ownerUrl: `${SITE_URL}/c/${encodeURIComponent(availability.collectorSlug)}`,
          stage: ascensionLabel,
        })
      : null;

  const primaryHref =
    PRELAUNCH || !dictWord
      ? "/play"
      : availability?.state === "unclaimed" || (availability?.state === "owned" && availability.salePriceWord !== null)
        ? wordPlayPath(plainUpper)
        : "/play";
  const primaryLabel = PRELAUNCH
    ? "Coming soon"
    : !dictWord
      ? "Play Lexigotchi"
      : availability?.state === "unclaimed"
        ? `Claim ${plainUpper}`
        : availability?.state === "owned" && availability.salePriceWord !== null
          ? `See ${plainUpper} on the Market`
          : "Get your free letters";

  return (
    <main className="tabletop-surface relative flex min-h-[100dvh] flex-col items-center justify-center gap-6 px-4 py-12 text-ink">
      {claimedLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(claimedLd) }} />}
      <CountPage page="/s" />
      <div className="absolute right-4 top-4">
        <ParlorLampButton size="sm" />
      </div>
      {/* the game's lockup, alive, where a gold label said "A Lexigotchi showcase" (decisions.md #56, part 3) */}
      <Link href="/" aria-label="Lexigotchi: how it works">
        <Lockup alive height={40} />
      </Link>
      {cased?.since ? (
        <ShowcaseCase
          word={word}
          upper={upper}
          scene={scene}
          tier={tier}
          number={number}
          gild={(stage ?? 0) as Gild}
          collab={look}
          sinceMs={cased.since.getTime()}
          backSrc={showcaseBackPath(text, stage)}
        />
      ) : (
        /* the card stands on the page (globals.css, .card-stand): its block shadow is on a box of its own, under its ink edge.
            Its letters look at a mouse that is over them (`watch`), as on every large card outside the game. */
        <div className="card-stand w-full max-w-3xl" style={{ "--card-sy": "4px" } as CSSProperties}>
          <div className="card-corner overflow-hidden border-[3px] border-ink">
            <SceneFrame scene={scene} word={word} upper={upper} tier={tier} number={number} gild={(stage ?? 0) as Gild} collab={look} watch />
          </div>
        </div>
      )}

      {dictWord && tier ? (
        <div className="flex w-full max-w-xl flex-col items-center gap-2 text-center">
          <h1 className="flex flex-wrap items-center justify-center gap-2 font-display text-2xl font-extrabold text-ink sm:text-3xl">
            <span>{plainUpper}</span>
            <span className="inline-flex items-center gap-1 rounded-full border-[1.25px] border-ink/25 bg-card px-2.5 py-0.5 font-body text-xs font-medium text-ink">
              <TierMark tier={tier} size={14} />
              {tier}
            </span>
            {liveNumber !== null && (
              <span className="fact text-base text-ink/70">#{liveNumber.toLocaleString("en-US")}</span>
            )}
            {ascensionLabel && (
              <span className="rounded-full border-[1.25px] border-gold-deep/40 bg-wash-gold px-2.5 py-0.5 font-body text-xs font-medium text-gold-ink">
                {ascensionLabel}
              </span>
            )}
          </h1>

          <div className="text-sm text-ink/70">
            {availability?.state === "unclaimed" ? (
              <p className="inline-flex flex-wrap items-center justify-center gap-2">
                <span className="rounded-full border-[1.25px] border-teal-ink/40 bg-wash-teal px-2.5 py-0.5 text-xs font-medium text-teal-ink">
                  Unclaimed
                </span>
                <span>Nobody owns {plainUpper} yet. Collect five letters and make it yours.</span>
              </p>
            ) : availability?.state === "owned" && availability.salePriceWord !== null ? (
              <p className="inline-flex flex-wrap items-center justify-center gap-2">
                <span className="rounded-full border-[1.25px] border-gold-deep/40 bg-wash-gold px-2.5 py-0.5 text-xs font-medium text-gold-ink">
                  For sale
                </span>
                <span>
                  Listed by{" "}
                  <Link href={`/c/${encodeURIComponent(availability.collectorSlug)}`} className="font-medium text-ink underline hover:text-candy">
                    {availability.ownerLabel}
                  </Link>{" "}
                  for <span className="fact text-ink">{fmtWord(availability.salePriceWord)}</span> {unit}.
                </span>
              </p>
            ) : availability?.state === "owned" ? (
              <p>
                Owned by{" "}
                <Link href={`/c/${encodeURIComponent(availability.collectorSlug)}`} className="font-medium text-ink underline hover:text-candy">
                  {availability.ownerLabel}
                </Link>
                . One of one on Base.
              </p>
            ) : (
              <p>Lexigotchi is a word-pet game on Base. Collect little letter characters, raise them to UPPERCASE, and spell words nobody else can own.</p>
            )}
          </div>

          {grails.length > 0 && (
            <p className="text-xs text-ink/70">
              Includes{" "}
              {grails.map((g, i) => (
                <span key={g.char}>
                  {i > 0 && " · "}
                  <span className="font-medium text-ink">{g.char}</span> (only{" "}
                  <span className="fact">{g.supply.toLocaleString("en-US")}</span> in packs, ever)
                </span>
              ))}
            </p>
          )}
        </div>
      ) : (
        <>
          <h1 className="sr-only">{text}</h1>
          <p className="max-w-md text-center text-lg font-medium text-ink/70">
            Lexigotchi is a word-pet game on Base. Collect little letter characters, raise them to UPPERCASE, and spell words nobody else can own.
          </p>
        </>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href={primaryHref}
          prefetch={false}
          className="press inline-flex select-none items-center justify-center gap-2 rounded-xl border-[3px] border-ink bg-candy-deep px-6 py-3.5 font-display text-lg font-extrabold text-paper [--sh:3px] [box-shadow:3px_3px_0_#1b1714] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-candy-deep"
        >
          {primaryLabel}
          {!PRELAUNCH && <ArrowRight weight="bold" size={18} aria-hidden />}
        </Link>
        {dictWord && !PRELAUNCH && availability?.state === "owned" && availability.salePriceWord === null && (
          <Link href={wordPlayPath(plainUpper)} prefetch={false} className="font-medium text-ink/70 underline hover:text-candy">
            Open in Dictionary
          </Link>
        )}
        <Link href="/" className="font-medium text-ink/70 underline hover:text-candy">
          How it works
        </Link>
      </div>

      {dictWord && <WordAvailabilityChecker live={isSuiteDeployed()} exclude={plainUpper} />}
      <WordStripLive className="mt-4" />
    </main>
  );
}

/** The page of a word held back for a set: the game's one sentence about it, and a way in. No card. */
function HeldWordPage({ word }: { word: string }) {
  return (
    <main className="tabletop-surface relative flex min-h-[100dvh] flex-col items-center justify-center gap-8 px-4 py-12 text-ink">
      <CountPage page="/s" />
      <Link href="/" aria-label="Lexigotchi: how it works">
        <Lockup alive height={40} />
      </Link>
      <h1 className="max-w-md text-center font-display text-2xl font-extrabold">{heldLine(word)}</h1>
      <Link
        href="/play"
        prefetch={false}
        className="press inline-flex select-none items-center justify-center gap-2 rounded-xl border-[3px] border-ink bg-candy-deep px-6 py-3.5 font-display text-lg font-extrabold text-paper [--sh:3px] [box-shadow:3px_3px_0_#1b1714] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-candy-deep"
      >
        {PRELAUNCH ? "Coming soon" : "Play Lexigotchi"}
      </Link>
    </main>
  );
}
