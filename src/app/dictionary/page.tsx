import type { Metadata } from "next";
import Link from "next/link";
import { Lockup } from "@/components/brand/Lockup";
import { ParlorLampButton } from "@/components/game/ParlorLampButton";
import { TierMark } from "@/components/game/TierMark";
import { ArrowRight } from "@/components/game/ui/icons";
import { ALPHABET, TIERS, type Tier } from "@/lib/economy";
import { wordPlayPath } from "@/lib/gameLinks";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { rarestByScore, tierCountsIn, tierFn } from "@/lib/rarity";
import { collabSoon, offeredSoon } from "@/lib/raritySoon";
import { dictionaryJsonLd, safeJsonLd } from "@/lib/seo";
import { BASE_APP_ID, DOCS_URL, PRELAUNCH, SITE_CARD_URL, SITE_URL, embedsWithImage } from "@/lib/site";
import { worldSoon } from "@/lib/worldSnapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const PAGE_SIZE = 72;
const TIER_ORDER: readonly Tier[] = ["Mythic", "Legendary", "Rare", "Uncommon", "Common"];
const VALID_TIERS = new Set<string>(TIERS.map((t) => t.name));

const TIER_PILL: Record<Tier, string> = {
  Common: "border-ink/25 bg-ink/[0.08] text-ink",
  Uncommon: "border-teal-ink/40 bg-teal/20 text-teal-ink",
  Rare: "border-[#2c5680]/40 bg-[#3b6ea5]/20 text-[#2c5680]",
  Legendary: "border-gold-ink/40 bg-gold/30 text-gold-ink",
  Mythic: "border-[#5d3a7e]/40 bg-[#7b4ea3]/20 text-[#5d3a7e]",
};

export const metadata: Metadata = {
  title: "Dictionary · Lexigotchi",
  description:
    "Browse the five-letter words on offer in Lexigotchi on Base. Check rarity tiers, see which one-of-one word cards are owned or unclaimed, and preview any card.",
  alternates: { canonical: "/dictionary" },
  openGraph: {
    title: "Lexigotchi Dictionary",
    description: "Browse offered five-letter words on Base, rarity tiers, and live ownership.",
    url: `${SITE_URL}/dictionary`,
    siteName: "Lexigotchi",
    images: [{ url: SITE_CARD_URL, width: 1200, height: 630, alt: "Lexigotchi Dictionary" }],
  },
  twitter: {
    card: "summary_large_image",
    site: "@lexigotchi",
    title: "Lexigotchi Dictionary",
    description: "Browse offered five-letter words on Base, rarity tiers, and live ownership.",
    images: [SITE_CARD_URL],
  },
  other: {
    "fc:miniapp": JSON.stringify(embedsWithImage(SITE_CARD_URL).miniapp),
    "fc:frame": JSON.stringify(embedsWithImage(SITE_CARD_URL).frame),
    "base:app_id": BASE_APP_ID,
  },
};

type SearchParams = {
  q?: string | string[];
  tier?: string | string[];
  status?: string | string[];
  letter?: string | string[];
  page?: string | string[];
};

function firstParam(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v ?? "").trim();
}

function buildQuery(params: { q?: string; tier?: string; status?: string; letter?: string; page?: number }): string {
  const sp = new URLSearchParams();
  if (params.q) sp.set("q", params.q);
  if (params.tier) sp.set("tier", params.tier);
  if (params.status && params.status !== "all") sp.set("status", params.status);
  if (params.letter) sp.set("letter", params.letter);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  const qs = sp.toString();
  return qs ? `/dictionary?${qs}` : "/dictionary";
}

export default async function DictionaryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const query = firstParam(raw.q).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5);
  const rawTier = firstParam(raw.tier);
  const activeTier: Tier | "" = VALID_TIERS.has(rawTier) ? (rawTier as Tier) : "";
  const rawLetter = firstParam(raw.letter).toUpperCase();
  const activeLetter = /^[A-Z]$/.test(rawLetter) ? rawLetter : "";
  const rawStatus = firstParam(raw.status).toLowerCase();
  const requestedStatus: "all" | "unclaimed" | "owned" =
    rawStatus === "unclaimed" || rawStatus === "owned" ? rawStatus : "all";
  const requestedPage = Math.max(1, Number.parseInt(firstParam(raw.page) || "1", 10) || 1);

  const [offered, collab, world] = await Promise.all([
    offeredSoon(6_000),
    collabSoon(),
    isSuiteDeployed() ? worldSoon(6_000).catch(() => null) : Promise.resolve(null),
  ]);

  const owners = world?.body.live && world.body.owners ? world.body.owners : null;
  const numbers = world?.body.live && world.body.numbers ? world.body.numbers : null;
  const activeStatus = owners ? requestedStatus : "all";

  if (!offered) {
    return (
      <div className="min-h-[100dvh] bg-paper text-ink">
        <Header />
        <main className="mx-auto max-w-5xl px-5 py-12 sm:px-8">
          <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">The Lexigotchi dictionary</h1>
          <div className="cel mt-6 rounded-2xl bg-card p-6">
            <p className="text-base leading-relaxed text-ink/70">
              The offered word list couldn’t be loaded just now. Refresh in a moment, or open the game to check words directly.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/dictionary"
                className="press inline-flex items-center gap-1.5 rounded-xl border-[3px] border-ink bg-paper px-4 py-2 font-display text-sm font-extrabold text-ink [--sh:2px] [box-shadow:2px_2px_0_#1b1714]"
              >
                Try again
              </Link>
              <Link
                href="/play"
                prefetch={false}
                className="press inline-flex items-center gap-1.5 rounded-xl border-[3px] border-ink bg-candy-deep px-4 py-2 font-display text-sm font-extrabold text-paper [--sh:2px] [box-shadow:2px_2px_0_#1b1714]"
              >
                {PRELAUNCH ? "Coming soon" : "Open Lexigotchi"}
                {!PRELAUNCH && <ArrowRight weight="bold" size={16} aria-hidden />}
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const tierOf = tierFn(collab);
  const allOffered = [...offered];
  const tierCounts = tierCountsIn(allOffered, collab);
  const totalOffered = allOffered.length;
  const totalOwned = owners ? allOffered.filter((w) => Boolean(owners[w])).length : 0;
  const totalUnclaimed = owners ? totalOffered - totalOwned : 0;

  let filtered = allOffered;
  if (query) filtered = filtered.filter((w) => w.includes(query));
  if (activeTier) filtered = filtered.filter((w) => tierOf(w) === activeTier);
  if (activeLetter) filtered = filtered.filter((w) => w.startsWith(activeLetter));
  if (owners && activeStatus === "owned") filtered = filtered.filter((w) => Boolean(owners[w]));
  if (owners && activeStatus === "unclaimed") filtered = filtered.filter((w) => !owners[w]);

  if (activeLetter || query) {
    filtered.sort((a, b) => a.localeCompare(b));
  } else {
    filtered.sort(rarestByScore(tierOf));
  }

  const totalMatches = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalMatches / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * PAGE_SIZE;
  const pageWords = filtered.slice(start, start + PAGE_SIZE);
  const hasFilters = Boolean(query || activeTier || activeLetter || activeStatus !== "all");

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(dictionaryJsonLd({ totalOffered, totalOwned: owners ? totalOwned : null })) }}
      />
      <Header />
      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="max-w-3xl">
          <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
            The Lexigotchi dictionary
          </h1>
          <p className="mt-3 text-base leading-relaxed text-ink/70 sm:text-lg">
            Every five-letter word on offer in Lexigotchi has one owner on Base. Browse by rarity tier, starting letter, or availability, then open any card or claim it in the game.
          </p>
        </div>

        {/* Summary strip */}
        <section aria-label="Dictionary overview" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-4">
          <div className="cel-sm rounded-2xl bg-tileFace px-4 py-3.5">
            <div className="text-xs font-medium text-ink/70">Words on offer</div>
            <div className="fig mt-0.5 text-3xl text-ink">{totalOffered.toLocaleString("en-US")}</div>
          </div>
          {owners ? (
            <>
              <div className="cel-sm rounded-2xl bg-wash-teal px-4 py-3.5">
                <div className="text-xs font-medium text-teal-ink">Unclaimed right now</div>
                <div className="fig mt-0.5 text-3xl text-teal-ink">{totalUnclaimed.toLocaleString("en-US")}</div>
              </div>
              <div className="cel-sm col-span-2 rounded-2xl bg-card px-4 py-3.5 sm:col-span-1">
                <div className="text-xs font-medium text-ink/70">Owned on Base</div>
                <div className="fig mt-0.5 text-3xl text-ink">{totalOwned.toLocaleString("en-US")}</div>
              </div>
            </>
          ) : (
            <div className="cel-sm col-span-1 rounded-2xl bg-card px-4 py-3.5 sm:col-span-2">
              <div className="text-xs font-medium text-ink/70">Live ownership</div>
              <p className="mt-1 text-sm text-ink/70">Open any card to check its current onchain holder on Base.</p>
            </div>
          )}
        </section>

        {/* Search + filters */}
        <section aria-label="Filter dictionary" className="cel mt-6 rounded-2xl bg-card p-4 sm:p-5">
          <form action="/dictionary" method="GET" className="flex flex-wrap items-center gap-2.5">
            {activeTier && <input type="hidden" name="tier" value={activeTier} />}
            {activeLetter && <input type="hidden" name="letter" value={activeLetter} />}
            {activeStatus !== "all" && <input type="hidden" name="status" value={activeStatus} />}
            <label htmlFor="dict-q" className="sr-only">
              Search offered five-letter words
            </label>
            <input
              id="dict-q"
              name="q"
              type="search"
              defaultValue={query}
              maxLength={5}
              placeholder="Search letters (e.g. CRANE, Q, Z)…"
              className="min-w-[200px] flex-1 rounded-xl border-2 border-ink bg-paper px-3.5 py-2 text-sm font-medium text-ink placeholder:text-ink/40 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-candy-deep"
            />
            <button
              type="submit"
              className="press rounded-xl border-2 border-ink bg-ink px-4 py-2 font-display text-sm font-extrabold text-paper [--sh:2px] [box-shadow:2px_2px_0_#1b1714]"
            >
              Search
            </button>
            {hasFilters && (
              <Link
                href="/dictionary"
                className="rounded-xl border border-ink/25 bg-paper px-3.5 py-2 text-xs font-medium text-ink/70 hover:border-ink hover:text-ink"
              >
                Reset
              </Link>
            )}
          </form>

          {/* Tier chips */}
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5" role="navigation" aria-label="Filter by rarity tier">
            <Link
              href={buildQuery({ q: query, status: activeStatus, letter: activeLetter })}
              className={`inline-flex items-center gap-1 rounded-full border-[1.25px] px-2.5 py-1 text-xs font-medium transition-colors ${
                !activeTier ? "border-ink bg-ink text-paper" : "border-ink/25 bg-paper text-ink/70 hover:border-ink"
              }`}
            >
              All tiers ({totalOffered.toLocaleString("en-US")})
            </Link>
            {TIER_ORDER.map((t) => {
              const selected = activeTier === t;
              return (
                <Link
                  key={t}
                  href={buildQuery({ q: query, tier: selected ? "" : t, status: activeStatus, letter: activeLetter })}
                  className={`inline-flex items-center gap-1 rounded-full border-[1.25px] px-2.5 py-1 text-xs font-medium transition-colors ${
                    selected ? "border-ink bg-ink text-paper" : `${TIER_PILL[t]} hover:border-ink`
                  }`}
                >
                  <TierMark tier={t} size={12} />
                  {t} ({(tierCounts[t] ?? 0).toLocaleString("en-US")})
                </Link>
              );
            })}
          </div>

          {/* Availability filter (only when live ownership was read) */}
          {owners && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5" role="navigation" aria-label="Filter by availability">
              {(
                [
                  { id: "all", label: "All words" },
                  { id: "unclaimed", label: "Unclaimed only" },
                  { id: "owned", label: "Owned only" },
                ] as const
              ).map((opt) => (
                <Link
                  key={opt.id}
                  href={buildQuery({ q: query, tier: activeTier, status: opt.id, letter: activeLetter })}
                  className={`rounded-full border-[1.25px] px-2.5 py-1 text-xs font-medium transition-colors ${
                    activeStatus === opt.id
                      ? "border-ink bg-ink text-paper"
                      : "border-ink/25 bg-paper text-ink/70 hover:border-ink"
                  }`}
                >
                  {opt.label}
                </Link>
              ))}
            </div>
          )}

          {/* A-Z starting letter bar */}
          <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-ink/10 pt-3" role="navigation" aria-label="Browse by starting letter">
            <Link
              href={buildQuery({ q: query, tier: activeTier, status: activeStatus })}
              className={`rounded-lg border px-2 py-1 text-xs font-medium ${
                !activeLetter ? "border-ink bg-ink text-paper" : "border-ink/20 bg-paper text-ink/70 hover:border-ink"
              }`}
            >
              A–Z
            </Link>
            {ALPHABET.map((ch) => (
              <Link
                key={ch}
                href={buildQuery({ q: query, tier: activeTier, status: activeStatus, letter: activeLetter === ch ? "" : ch })}
                className={`rounded-lg border px-2 py-1 text-xs font-medium ${
                  activeLetter === ch
                    ? "border-ink bg-ink text-paper"
                    : "border-ink/20 bg-paper text-ink/70 hover:border-ink"
                }`}
              >
                {ch}
              </Link>
            ))}
          </div>
        </section>

        {/* Results header */}
        <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2 text-sm text-ink/70">
          <p>
            Showing <strong className="text-ink">{pageWords.length}</strong> of{" "}
            <strong className="text-ink">{totalMatches.toLocaleString("en-US")}</strong>{" "}
            {totalMatches === 1 ? "word" : "words"}
            {activeTier ? ` · ${activeTier}` : ""}
            {activeLetter ? ` · starting with ${activeLetter}` : ""}
            {query ? ` · matching “${query}”` : ""}
          </p>
          {totalPages > 1 && (
            <span className="fact text-xs text-ink/70">
              Page {page} of {totalPages}
            </span>
          )}
        </div>

        {/* Word grid */}
        {pageWords.length === 0 ? (
          <div className="cel mt-4 rounded-2xl bg-card p-6 text-center">
            <p className="text-base font-medium text-ink">No offered words match those filters.</p>
            <p className="mt-1 text-sm text-ink/70">
              Try clearing a filter or searching for a different five-letter word.
            </p>
            <div className="mt-4">
              <Link
                href="/dictionary"
                className="press inline-flex items-center rounded-xl border-2 border-ink bg-paper px-4 py-2 font-display text-sm font-extrabold text-ink [--sh:2px] [box-shadow:2px_2px_0_#1b1714]"
              >
                Show all offered words
              </Link>
            </div>
          </div>
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {pageWords.map((w) => {
              const tier = tierOf(w);
              const isOwned = owners ? Boolean(owners[w]) : null;
              const cardNo = isOwned && numbers?.[w] ? numbers[w] : null;
              return (
                <li key={w} className="cel-sm flex flex-col justify-between rounded-2xl bg-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/s/${w}`}
                      className="font-display text-2xl font-extrabold tracking-wide text-ink hover:text-candy-ink"
                    >
                      {w}
                    </Link>
                    <span className={`inline-flex items-center gap-1 rounded-full border-[1.25px] px-2 py-0.5 text-xs font-medium ${TIER_PILL[tier]}`}>
                      <TierMark tier={tier} size={11} />
                      {tier}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-ink/10 pt-2.5 text-xs">
                    {isOwned === true ? (
                      <span className="font-medium text-ink/70">
                        Owned{cardNo ? ` · #${cardNo.toLocaleString("en-US")}` : ""}
                      </span>
                    ) : isOwned === false ? (
                      <span className="font-medium text-teal-ink">Unclaimed</span>
                    ) : (
                      <span className="text-ink/70">One of one</span>
                    )}
                    <div className="flex items-center gap-2.5">
                      <Link href={`/s/${w}`} className="font-medium text-ink/70 underline decoration-ink/30 underline-offset-2 hover:text-ink">
                        Card
                      </Link>
                      {!PRELAUNCH && (
                        <Link
                          href={wordPlayPath(w)}
                          prefetch={false}
                          className="font-medium text-candy-ink hover:underline"
                        >
                          {isOwned === false ? "Claim" : "Open"}
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <nav aria-label="Dictionary pages" className="mt-8 flex items-center justify-between gap-3">
            {page > 1 ? (
              <Link
                href={buildQuery({ q: query, tier: activeTier, status: activeStatus, letter: activeLetter, page: page - 1 })}
                className="press rounded-xl border-2 border-ink bg-card px-4 py-2 font-display text-sm font-extrabold text-ink [--sh:2px] [box-shadow:2px_2px_0_#1b1714]"
              >
                ← Previous
              </Link>
            ) : (
              <span />
            )}
            <span className="fact text-xs text-ink/70">
              Page {page} of {totalPages}
            </span>
            {page < totalPages ? (
              <Link
                href={buildQuery({ q: query, tier: activeTier, status: activeStatus, letter: activeLetter, page: page + 1 })}
                className="press rounded-xl border-2 border-ink bg-card px-4 py-2 font-display text-sm font-extrabold text-ink [--sh:2px] [box-shadow:2px_2px_0_#1b1714]"
              >
                Next →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </main>
      <Footer />
    </div>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-30 border-b-2 border-ink/15 bg-paper">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        <Link href="/" className="min-w-0 shrink" aria-label="Lexigotchi home">
          <Lockup alive height={34} />
        </Link>
        <nav aria-label="Primary" className="flex shrink-0 items-center gap-4 text-sm font-medium sm:gap-6">
          <Link href="/dictionary" className="font-medium text-ink">
            Dictionary
          </Link>
          <Link href="/daily" className="hidden hover:text-candy sm:inline">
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
  );
}

function Footer() {
  return (
    <footer className="mt-12 border-t-[3px] border-ink bg-paper-dark/40">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-ink/70 sm:px-8">
        <Link href="/" className="font-display font-extrabold text-ink hover:text-candy">
          Lexigotchi
        </Link>
        <nav className="flex flex-wrap gap-x-5 gap-y-2 font-medium">
          <Link href="/play" prefetch={false} className="hover:text-candy">
            {PRELAUNCH ? "Coming soon" : "Play"}
          </Link>
          <Link href="/daily" className="hover:text-candy">
            Daily jackpot
          </Link>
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
  );
}
