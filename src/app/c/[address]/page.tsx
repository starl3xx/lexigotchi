import { createHash } from "crypto";
import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lockup } from "@/components/brand/Lockup";
import { ParlorLampButton } from "@/components/game/ParlorLampButton";
import { GameIcon } from "@/components/game/GameIcon";
import { WordmarkMedallion } from "@/components/game/WordmarkMedallion";
import { FarcasterArch, TelegramLogo, XLogo } from "@/components/game/ui/icons";
import { PublicCollectorClient } from "@/components/collector/PublicCollectorClient";
import { BASE_APP_ID, PRELAUNCH, SITE_URL, embedsWithImage } from "@/lib/site";
import { loadPlayerCollector, resolveCollectorSlug } from "@/lib/wordmarksServer";
import { DEFAULT_SHARE_CARD_CONFIG, wordmarkLabel, type PlayerCollectorResponse } from "@/lib/wordmarks";

// Edge-cache public Collector pages for 60s with SWR; profile edits (pins, Showcase, Share Card,
// social opt-outs) purge `/c/[address]` on-demand via `revalidatePath` in `/api/profile/wordmarks`.
export const revalidate = 60;

/** Per-request React `cache()` deduping so `generateMetadata` and the page component share ONE lookup. */
const getResolvedCollectorSlug = cache((rawSlug: string) => resolveCollectorSlug(rawSlug));
const getPublicCollector = cache((canonical: string) => loadPlayerCollector(canonical));

type Props = {
  params: Promise<{ address: string }>;
};

function shortAddr(addr: string): string {
  if (addr.length < 12) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

/** Stable short cache-buster so X and Farcaster pick up fresh OG cards after a player edits their Share Card. */
function cardVersion(data: PlayerCollectorResponse): string {
  const cfg = data.shareCard ?? DEFAULT_SHARE_CARD_CONFIG;
  const sig = JSON.stringify({
    cfg,
    words: data.stats.words,
    rank: data.stats.rank,
    pin: data.pinnedWordmark,
    showcase: data.showcaseSlots.map((s) => s?.word ?? null),
    wms: data.wordmarks.filter((w) => w.unlocked).map((w) => `${w.id}:${w.tier}`),
  });
  return createHash("sha256").update(sig).digest("hex").slice(0, 10);
}

function collectorSlug(data: PlayerCollectorResponse): string {
  return data.socials.x ?? data.socials.farcaster ?? data.account;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const rawSlug = (await params).address;
  let canonical: string | null;
  try {
    canonical = await getResolvedCollectorSlug(rawSlug);
  } catch {
    return {};
  }
  if (!canonical) return {};

  let data: PlayerCollectorResponse;
  try {
    data = await getPublicCollector(canonical);
  } catch {
    return {};
  }

  const displayName = data.face?.username ? `@${data.face.username}` : shortAddr(data.account);
  const slug = collectorSlug(data);
  const v = cardVersion(data);
  const unlockedCount = data.wordmarks.filter((w) => w.unlocked).length;
  const title = `${displayName} · Lexigotchi Collector`;
  const parts = [
    `${data.stats.words} ${data.stats.words === 1 ? "word" : "words"} collected`,
    ...(data.stats.rank ? [`Rank #${data.stats.rank}`] : []),
    `${unlockedCount} / ${data.wordmarks.length} Wordmarks`,
  ];
  const description = `${parts.join(" · ")} on Lexigotchi.`;

  const pageUrl = `${SITE_URL}/c/${encodeURIComponent(slug)}`;
  // Pin explicit ratios so declared OG (1200×630) and Farcaster (1200×800) dimensions always match
  // the rendered image even when a collector saves 3:2 or 1:1 as their studio download default.
  const ogUrl = `${SITE_URL}/c/${encodeURIComponent(slug)}/card?ratio=1.91x1&v=${v}`;
  const fcUrl = `${SITE_URL}/c/${encodeURIComponent(slug)}/card?ratio=3x2&v=${v}`;
  const card = {
    url: ogUrl,
    width: 1200,
    height: 630,
    alt: `${displayName}’s Lexigotchi Collector card`,
  };
  const embeds = embedsWithImage(fcUrl);

  return {
    title,
    description,
    alternates: { canonical: pageUrl },
    openGraph: {
      title,
      description,
      url: pageUrl,
      siteName: "Lexigotchi",
      images: [card],
    },
    twitter: {
      card: "summary_large_image",
      site: "@lexigotchi",
      title,
      description,
      images: [card],
    },
    other: {
      "fc:miniapp": JSON.stringify(embeds.miniapp),
      "fc:frame": JSON.stringify(embeds.frame),
      "base:app_id": BASE_APP_ID,
    },
  };
}

export default async function PublicCollectorPage({ params }: Props) {
  const rawSlug = (await params).address;
  const canonical = await getResolvedCollectorSlug(rawSlug);
  if (!canonical) notFound();

  // Let transient DB/RPC outages bubble up as a 500 error boundary instead of turning a valid
  // public Collector link into a permanent 404 Not Found.
  const data = await getPublicCollector(canonical);
  // Strip owner-only `ownedCatalog` before passing across the RSC → client boundary.
  const { ownedCatalog: _unusedCatalog, ...publicData } = data;
  void _unusedCatalog;

  const displayName = data.face?.username ? `@${data.face.username}` : shortAddr(data.account);
  const pfpUrl = data.face?.pfpUrl ?? null;
  const pinned = data.pinnedWordmark;
  const socials = data.socials;
  const hasSocials = Boolean(socials.x || socials.farcaster || socials.telegram);

  return (
    <main className="tabletop-surface relative flex min-h-[100dvh] flex-col items-center px-4 py-8 text-ink sm:py-12">
      <div className="mb-6 flex w-full max-w-3xl items-center justify-between gap-3">
        <Link href="/" aria-label="Lexigotchi: how it works">
          <Lockup alive height={34} />
        </Link>
        <div className="flex items-center gap-2.5">
          <Link
            href="/play"
            prefetch={false}
            className="press inline-flex select-none items-center justify-center rounded-xl border-2 border-ink bg-candy-deep px-4 py-2 font-display text-sm font-extrabold text-paper [--sh:2px] [box-shadow:2px_2px_0_#1b1714]"
          >
            {PRELAUNCH ? "Coming soon" : "Play Lexigotchi"}
          </Link>
          <ParlorLampButton size="sm" />
        </div>
      </div>

      <article className="cel w-full max-w-3xl rounded-3xl bg-paper p-5 sm:p-7">
        {/* Collector Identity Header */}
        <header className="mb-5 border-b-2 border-ink/15 pb-5">
          <div className="flex items-start gap-3.5">
            {pfpUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pfpUrl}
                alt=""
                width={64}
                height={64}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-16 w-16 shrink-0 rounded-full border-[3px] border-ink object-cover"
              />
            ) : (
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-[3px] border-ink bg-paper-dark text-ink/70">
                <GameIcon name="awake" size={30} place="badge" />
              </span>
            )}

            <div className="min-w-0 flex-1 leading-tight">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-display text-2xl font-extrabold">{displayName}</h1>
                {pinned && (
                  <span className="wm-host inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-ink/20 bg-card py-0.5 pl-1 pr-2.5 text-xs font-medium text-ink">
                    <WordmarkMedallion id={pinned.id} tier={pinned.tier} size="xs" />
                    <span>{wordmarkLabel(pinned.id, pinned.tier)}</span>
                  </span>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink/70">
                <span className="font-mono">{shortAddr(data.account)}</span>
                {data.memberSince ? <span>· {data.memberSince}</span> : null}
              </div>

              {hasSocials && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {socials.x && (
                    <a
                      href={`https://x.com/${encodeURIComponent(socials.x)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="press inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-2.5 py-1 text-xs font-medium text-ink hover:bg-ink/5"
                    >
                      <XLogo weight="bold" size={13} aria-hidden />
                      <span>@{socials.x}</span>
                    </a>
                  )}
                  {socials.farcaster && (
                    <a
                      href={`https://farcaster.xyz/${encodeURIComponent(socials.farcaster)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="press inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-2.5 py-1 text-xs font-medium text-ink hover:bg-ink/5"
                    >
                      <FarcasterArch
                        size={15}
                        className="text-[#855DCD] [[data-theme=night]_&]:text-[#A688EB]"
                      />
                      <span>@{socials.farcaster}</span>
                    </a>
                  )}
                  {socials.telegram && (
                    <a
                      href={`https://t.me/${encodeURIComponent(socials.telegram)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="press inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-2.5 py-1 text-xs font-medium text-ink hover:bg-ink/5"
                    >
                      <TelegramLogo weight="bold" size={13} aria-hidden />
                      <span>@{socials.telegram}</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <PublicCollectorClient data={publicData} />
      </article>

      <footer className="mt-8 flex flex-wrap items-center justify-center gap-4 text-sm text-ink/70">
        <Link href="/play" prefetch={false} className="font-medium underline hover:text-ink">
          Open Lexigotchi
        </Link>
        <Link href="/" className="font-medium underline hover:text-ink">
          How it works
        </Link>
      </footer>
    </main>
  );
}
