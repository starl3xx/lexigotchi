import type { Metadata } from "next";
import Link from "next/link";
import { Lockup } from "@/components/brand/Lockup";
import { ParlorLampButton } from "@/components/game/ParlorLampButton";
import { TierMark } from "@/components/game/TierMark";
import { ArrowRight } from "@/components/game/ui/icons";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import type { Tier } from "@/lib/economy";
import { wordPlayPath } from "@/lib/gameLinks";
import { FREE_TO_START } from "@/lib/howItWorks";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { readFeeBuckets } from "@/lib/onchain/reads";
import { tierFn } from "@/lib/rarity";
import { collabSoon } from "@/lib/raritySoon";
import { DEFAULT_SCENE } from "@/lib/scenes";
import { dailyArchiveJsonLd, safeJsonLd } from "@/lib/seo";
import { HELD_DAY, HELD_DAY_SHORT, dropNote } from "@/lib/sets/copy";
import { BASE_APP_ID, DOCS_URL, PRELAUNCH, SITE_CARD_URL, SITE_URL, embedsWithImage } from "@/lib/site";
import { THEMES } from "@/lib/themes";
import { fmtWord } from "@/lib/wordAmount";
import { worldSoon } from "@/lib/worldSnapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const TIER_PILL: Record<Tier, string> = {
  Common: "border-ink/25 bg-ink/[0.08] text-ink",
  Uncommon: "border-teal-ink/40 bg-teal/20 text-teal-ink",
  Rare: "border-[#2c5680]/40 bg-[#3b6ea5]/20 text-[#2c5680]",
  Legendary: "border-gold-ink/40 bg-gold/30 text-gold-ink",
  Mythic: "border-[#5d3a7e]/40 bg-[#7b4ea3]/20 text-[#5d3a7e]",
};

export const metadata: Metadata = {
  title: "Daily Secret Word & Jackpot Archive · Lexigotchi",
  description:
    "Every daily secret word revealed onchain on Base in Lexigotchi, with jackpot winners, rollover pots, and this week’s bounty theme.",
  alternates: {
    canonical: "/daily",
    types: { "application/rss+xml": `${SITE_URL}/daily/feed.xml` },
  },
  openGraph: {
    title: "Lexigotchi Daily Secret Word Archive",
    description: "Past daily secret words, jackpot winners, and rollovers revealed on Base.",
    url: `${SITE_URL}/daily`,
    siteName: "Lexigotchi",
    images: [{ url: SITE_CARD_URL, width: 1200, height: 630, alt: "Lexigotchi Daily Secret Word Archive" }],
  },
  twitter: {
    card: "summary_large_image",
    site: "@lexigotchi",
    title: "Lexigotchi Daily Secret Word Archive",
    description: "Past daily secret words, jackpot winners, and rollovers revealed on Base.",
    images: [SITE_CARD_URL],
  },
  other: {
    "fc:miniapp": JSON.stringify(embedsWithImage(SITE_CARD_URL).miniapp),
    "fc:frame": JSON.stringify(embedsWithImage(SITE_CARD_URL).frame),
    "base:app_id": BASE_APP_ID,
  },
};

function fmtUtcDay(day: number): string {
  return new Date(day * 86_400 * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function shortAddr(addr: string): string {
  return addr.length >= 12 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

export default async function DailyArchivePage() {
  const deployed = isSuiteDeployed();
  const [world, collab, buckets] = await Promise.all([
    deployed ? worldSoon(6_000).catch(() => null) : Promise.resolve(null),
    collabSoon(),
    deployed ? readFeeBuckets().catch(() => null) : Promise.resolve(null),
  ]);

  const tierOf = tierFn(collab);
  const draws = world?.body.live ? (world.body.draws ?? null) : null;
  const profiles = world?.body.profiles ?? {};
  const bounty = world?.body.bounty ?? null;
  const unit = NETWORK.isTestnet ? "test $WORD" : "$WORD";
  const latest = draws && draws.length > 0 ? draws[0] : null;
  const earlier = draws && draws.length > 1 ? draws.slice(1) : [];

  const winnerName = (addr: string) => {
    const face = profiles[addr] ?? profiles[addr.toLowerCase()];
    return face?.username ? `@${face.username}` : shortAddr(addr);
  };
  const winnerSlug = (addr: string) => (world ? world.accountOf(addr) : addr).toLowerCase();

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(dailyArchiveJsonLd({ drawCount: draws ? draws.length : null })) }}
      />
      <header className="sticky top-0 z-30 border-b-2 border-ink/15 bg-paper">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Link href="/" className="min-w-0 shrink" aria-label="Lexigotchi home">
            <Lockup alive height={34} />
          </Link>
          <nav aria-label="Primary" className="flex shrink-0 items-center gap-4 text-sm font-medium sm:gap-6">
            <Link href="/dictionary" className="hidden hover:text-candy sm:inline">
              Dictionary
            </Link>
            <Link href="/daily" className="font-medium text-ink">
              Daily jackpot
            </Link>
            <a href={DOCS_URL} className="hidden hover:text-candy sm:inline">
              Docs
            </a>
            <ParlorLampButton size="sm" />
            <Link
              href="/play"
              prefetch={false}
              className="press inline-flex select-none items-center justify-center gap-1.5 rounded-xl border-[3px] border-ink bg-candy-deep px-4 py-2 font-display text-sm font-extrabold text-paper [--sh:3px] [box-shadow:3px_3px_0_#1b1714]"
            >
              {PRELAUNCH ? "Coming soon" : "Play now"}
              {!PRELAUNCH && <ArrowRight weight="bold" size={16} aria-hidden />}
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
              Daily secret word archive
            </h1>
            <p className="mt-3 text-base leading-relaxed text-ink/70 sm:text-lg">
              One secret word is revealed on Base just after midnight UTC every day. Hold that word, staked and awake, and the daily jackpot pot is yours. A revealed word is never drawn again.
            </p>
          </div>
          <a
            href="/daily/feed.xml"
            className="rounded-xl border-2 border-ink bg-card px-3.5 py-2 text-xs font-medium text-ink hover:border-candy-deep hover:text-candy-ink"
          >
            RSS
          </a>
        </div>

        {/* Live Jackpot & Weekly Bounty overview */}
        <section aria-label="Current pots" className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="cel rounded-2xl bg-wash-gold p-5">
            <div className="text-xs font-medium text-gold-ink">Current daily jackpot pot</div>
            <div className="fig mt-1 text-4xl text-gold-deep">
              {buckets ? `${fmtWord(buckets.jackpot)} ${unit}` : "–"}
            </div>
            <p className="mt-2 text-sm text-ink/70">
              Next word revealed just after midnight UTC. Rolls over if nobody holds it staked and awake.
            </p>
          </div>
          <div className="cel rounded-2xl bg-card p-5">
            <h2 className="font-display text-lg font-extrabold text-ink">This week’s bounty</h2>
            {bounty ? (
              <>
                <p className="mt-1 text-xl font-medium text-ink">
                  {THEMES[bounty.theme]?.name ?? "Weekly theme"}
                </p>
                <p className="mt-1.5 text-sm text-ink/70">
                  {bounty.pot !== null ? `${fmtWord(bounty.pot)} ${unit} pool · ` : ""}
                  {Object.keys(bounty.weights).length.toLocaleString("en-US")}{" "}
                  {Object.keys(bounty.weights).length === 1 ? "word" : "words"} in across{" "}
                  {bounty.players.toLocaleString("en-US")} {bounty.players === 1 ? "player" : "players"}.
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm text-ink/70">
                Every week carries a new word theme. Hold a matching word, staked and awake, to share the pool.
              </p>
            )}
          </div>
        </section>

        {/* Latest revealed word */}
        <section aria-label="Latest reveal" className="mt-8">
          <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Latest secret word</h2>
          {!deployed ? (
            <div className="cel mt-4 rounded-2xl bg-card p-6 text-sm text-ink/70">
              Daily draws start once the contracts are live on Base.
            </div>
          ) : draws === null ? (
            <div className="cel mt-4 rounded-2xl bg-card p-6 text-sm text-ink/70">
              The past draws couldn’t be read just now. Refresh in a moment or check inside the game.
            </div>
          ) : !latest ? (
            <div className="cel mt-4 rounded-2xl bg-card p-6 text-sm text-ink/70">
              No secret word has been revealed yet. The first is revealed just after midnight UTC.
            </div>
          ) : (
            <div className="cel mt-4 grid items-center gap-6 rounded-2xl bg-card p-5 sm:p-6 md:grid-cols-[260px_1fr]">
              {latest.word && !latest.held ? (
                <Link href={`/s/${latest.word}`} className="card-open mx-auto block w-full max-w-[260px]">
                  <div className="card-stand">
                    <div className="card-corner overflow-hidden border-[3px] border-ink">
                      <SceneFrame
                        scene={DEFAULT_SCENE}
                        word={latest.word}
                        upper={[false, false, false, false, false]}
                        tier={tierOf(latest.word)}
                        small
                        animated={false}
                      />
                    </div>
                  </div>
                </Link>
              ) : (
                <div className="cel-sm flex aspect-[16/9] items-center justify-center rounded-2xl bg-paper-dark/50 px-4 text-center text-sm font-medium text-ink/70">
                  {latest.held ? HELD_DAY_SHORT : "Word unavailable"}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-display text-3xl font-extrabold tracking-wide text-ink">
                    {latest.word && !latest.held ? latest.word : latest.held ? "Held for a themed set" : "Unavailable"}
                  </h3>
                  {latest.word && !latest.held && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border-[1.25px] px-2.5 py-0.5 text-xs font-medium ${TIER_PILL[tierOf(latest.word)]}`}
                    >
                      <TierMark tier={tierOf(latest.word)} size={12} />
                      {tierOf(latest.word)}
                    </span>
                  )}
                </div>
                <p className="fact mt-1 text-xs text-ink/70">{fmtUtcDay(latest.day)}</p>
                <p className="mt-2 text-base leading-relaxed text-ink/70">
                  {latest.held ? (
                    <>
                      {HELD_DAY} {fmtWord(latest.rolled ?? 0)} {unit} rolled over to the next day.
                    </>
                  ) : !latest.word ? (
                    <>That day’s word couldn’t be read.</>
                  ) : latest.winner ? (
                    <>
                      <Link
                        href={`/c/${encodeURIComponent(winnerSlug(latest.winner))}`}
                        className="font-medium text-ink underline decoration-ink/30 underline-offset-2 hover:text-candy-ink"
                      >
                        {winnerName(latest.winner)}
                      </Link>{" "}
                      held it, staked and awake, and won <strong className="text-ink">{fmtWord(latest.amount ?? 0)} {unit}</strong>.
                    </>
                  ) : (
                    <>
                      Nobody held it, staked and awake, so <strong className="text-ink">{fmtWord(latest.rolled ?? 0)} {unit}</strong> rolled over to the next day.
                    </>
                  )}
                </p>
                {latest.drop && latest.word && (
                  <p className="mt-1.5 text-xs text-ink/70">
                    {latest.word}, {dropNote(latest.drop)}.
                  </p>
                )}
                {latest.word && !latest.held && (
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Link
                      href={`/s/${latest.word}`}
                      className="press inline-flex items-center gap-1.5 rounded-xl border-2 border-ink bg-paper px-4 py-2 font-display text-sm font-extrabold text-ink [--sh:2px] [box-shadow:2px_2px_0_#1b1714]"
                    >
                      View {latest.word} card
                    </Link>
                    {!PRELAUNCH && (
                      <Link
                        href={wordPlayPath(latest.word)}
                        prefetch={false}
                        className="press inline-flex items-center gap-1.5 rounded-xl border-2 border-ink bg-candy-deep px-4 py-2 font-display text-sm font-extrabold text-paper [--sh:2px] [box-shadow:2px_2px_0_#1b1714]"
                      >
                        Open in game
                        <ArrowRight weight="bold" size={15} aria-hidden />
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Earlier draws */}
        {earlier.length > 0 && (
          <section aria-label="Earlier daily draws" className="mt-10">
            <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Earlier draws</h2>
            <div className="cel mt-4 overflow-hidden rounded-2xl bg-card">
              <ul className="divide-y-2 divide-ink/10">
                {earlier.map((d) => {
                  const tier = d.word && !d.held ? tierOf(d.word) : null;
                  return (
                    <li key={d.day} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 text-sm sm:px-5">
                      <span className="fact w-28 shrink-0 text-xs text-ink/70">{fmtUtcDay(d.day)}</span>
                      {d.word && !d.held && tier ? (
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/s/${d.word}`}
                            className="font-display text-base font-extrabold tracking-wide text-ink hover:text-candy-ink"
                          >
                            {d.word}
                          </Link>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border-[1.25px] px-2 py-0.5 text-xs font-medium ${TIER_PILL[tier]}`}
                          >
                            <TierMark tier={tier} size={11} />
                            {tier}
                          </span>
                          {d.drop && <span className="text-xs text-ink/70">{dropNote(d.drop)}</span>}
                        </div>
                      ) : (
                        <span className="text-ink/70">{d.held ? HELD_DAY_SHORT : "–"}</span>
                      )}
                      <span className="ml-auto text-xs text-ink/70">
                        {d.winner ? (
                          <>
                            Won by{" "}
                            <Link
                              href={`/c/${encodeURIComponent(winnerSlug(d.winner))}`}
                              className="font-medium text-ink underline decoration-ink/30 underline-offset-2 hover:text-candy-ink"
                            >
                              {winnerName(d.winner)}
                            </Link>{" "}
                            · <span className="fact text-ink">{fmtWord(d.amount ?? 0)} {unit}</span>
                          </>
                        ) : (
                          <>
                            Rolled over · <span className="fact text-ink">{fmtWord(d.rolled ?? 0)} {unit}</span>
                          </>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        )}

        {/* Conversion CTA */}
        <section className="cel mt-10 rounded-2xl bg-tileFace p-6 text-center sm:p-8">
          <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Want your words in tomorrow’s draw?
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-ink/70 sm:text-base">
            Start with {FREE_TO_START} free letters (with gas covered on smart wallets), spell a five-letter word nobody else holds, and keep it staked and awake.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              href="/play"
              prefetch={false}
              className="press inline-flex items-center gap-2 rounded-xl border-[3px] border-ink bg-candy-deep px-5 py-2.5 font-display text-base font-extrabold text-paper [--sh:3px] [box-shadow:3px_3px_0_#1b1714]"
            >
              {PRELAUNCH ? "Coming soon" : "Get your free letters"}
              {!PRELAUNCH && <ArrowRight weight="bold" size={18} aria-hidden />}
            </Link>
            <Link
              href="/dictionary"
              className="press inline-flex items-center gap-2 rounded-xl border-[3px] border-ink bg-paper px-5 py-2.5 font-display text-base font-extrabold text-ink [--sh:3px] [box-shadow:3px_3px_0_#1b1714]"
            >
              Browse the dictionary
            </Link>
          </div>
        </section>
      </main>

      <footer className="mt-12 border-t-[3px] border-ink bg-paper-dark/40">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-ink/70 sm:px-8">
          <Link href="/" className="font-display font-extrabold text-ink hover:text-candy">
            Lexigotchi
          </Link>
          <nav className="flex flex-wrap gap-x-5 gap-y-2 font-medium">
            <Link href="/play" prefetch={false} className="hover:text-candy">
              {PRELAUNCH ? "Coming soon" : "Play"}
            </Link>
            <Link href="/dictionary" className="hover:text-candy">
              Dictionary
            </Link>
            <a href="/daily/feed.xml" className="hover:text-candy">
              RSS
            </a>
            <a href={DOCS_URL} className="hover:text-candy">
              Docs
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
    </div>
  );
}
