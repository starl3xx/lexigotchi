"use client";
/**
 * Let's Have A Word!: Lexigotchi's sibling in the $WORD universe, inside the game. Live numbers
 * from LHAW's public API (via /api/lhaw, cached a minute), live Base $WORD eligibility check
 * (shared query with WordScreen), last round's secret word as five tactile engraved tiles, open
 * 3-step How it works, and One universe footer with Lexigotchi's original GameIcons.
 *
 * Locked redesign decisions:
 * - Official LHAW logo (`LhawMark variant="logo"`) used ONLY here in the page title; sidebar,
 *   headers, More grid, and WordScreen use the crisp blue W tile icon (`variant="tile"`).
 * - Crystal clear that LHAW is playable ONLY in Farcaster or Coinbase Wallet.
 * - Live Base $WORD eligibility bridge (3A) + 5-tile last-round showcase (4A).
 * - The how-to-play facts come from LHAW's FAQ (its repo's FAQ.md, 2026-11); if LHAW changes
 *   a rule, change it here too.
 */
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { Button, Card, Pill, SectionTitle } from "../primitives";
import { GameIcon } from "../GameIcon";
import { LhawMark } from "../../brand/LhawMark";
import { ArrowRight, CheckCircle } from "../ui/icons";
import { fmtWord, useGame } from "../state";
import { useOpenUrl } from "../useShare";
import { usePlayerWallets } from "../usePlayerWallets";
import { DICTIONARY_SIZE } from "@/lib/dictionaryStats";
import { fmtUsdShort } from "@/lib/wordAmount";
import type { LhawSummary } from "@/app/api/lhaw/route";
import type { WordSummary } from "@/app/api/word/route";
import type { WordLookupPayload } from "@/app/api/dictionary/word/route";

const LHAW_URL = "https://letshaveaword.fun";
const LHAW_MIN_USD = 3;
const usd = (n: number | null | undefined) => (n == null ? "–" : `$${n.toFixed(2)}`);

export function LhawScreen() {
  const g = useGame();
  const openUrl = useOpenUrl();
  const { address } = useAccount();
  const wallets = usePlayerWallets();

  const q = useQuery({
    queryKey: ["lhaw"],
    queryFn: async (): Promise<LhawSummary> => (await fetch("/api/lhaw")).json(),
    staleTime: 60_000,
    refetchInterval: 120_000,
  });

  // Shared cache keys with WordScreen so checking live $WORD eligibility costs zero extra requests
  // when moving between $WORD and LHAW.
  const wordQ = useQuery({
    queryKey: ["word"],
    queryFn: async (): Promise<WordSummary> => (await fetch("/api/word")).json(),
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
  const holderQ = useQuery({
    queryKey: ["wordHolder", wallets.join(",")],
    queryFn: async () => ((await (await fetch(`/api/word?addresses=${wallets.join(",")}`)).json()) as WordSummary).holder ?? null,
    enabled: !!address && wallets.length > 0,
    staleTime: 30_000,
  });

  const d = q.data;
  const lastWord = d?.last?.word?.toUpperCase() ?? null;
  const lastOwnedByMe = Boolean(lastWord && g.state.words.some((w) => w.word === lastWord));
  const lastLookupQ = useQuery({
    queryKey: ["lhawLastWord", lastWord],
    queryFn: async (): Promise<WordLookupPayload | null> => {
      if (!lastWord) return null;
      const r = await fetch(`/api/dictionary/word?w=${encodeURIComponent(lastWord)}&live=1`);
      return r.ok ? ((await r.json()) as WordLookupPayload) : null;
    },
    enabled: Boolean(lastWord),
    staleTime: 60_000,
  });
  const lastLookup = lastLookupQ.data?.ok ? lastLookupQ.data : null;
  const lastOffered = lastLookup?.status === "offered" ? lastLookup : null;
  const lastAvail = lastOffered?.availability ?? null;
  const wordPrice = wordQ.data?.price.usd ?? 0;
  const holder = address ? holderQ.data : null;
  const holderUsd = holder && wordPrice > 0 ? holder.balance * wordPrice : null;
  const eligible = holderUsd != null && holderUsd >= LHAW_MIN_USD;

  return (
    <div className="space-y-5">
      {/* Open Tabletop Title / Intro — official LHAW logo used ONLY here in the title */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-ink bg-card">
            <LhawMark variant="logo" size={44} rounded={false} className="h-full w-full" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-extrabold leading-tight md:hidden">Let’s Have A Word!</h1>
              <Pill tone="neutral">Farcaster &amp; Coinbase Wallet only</Pill>
            </div>
            <p className="mt-0.5 text-xs text-ink/70 sm:text-sm">
              Lexigotchi’s sibling in the $WORD universe: everyone worldwide hunts the same secret 5-letter word.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void openUrl(LHAW_URL)}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-ink/20 px-2.5 py-1 text-xs font-medium text-ink/70 transition-colors hover:border-ink hover:text-ink"
        >
          letshaveaword.fun ↗
        </button>
      </section>

      {/* Hero Stage: Live Round Card (The ONE focal Card on LHAW) */}
      <Card tint="gold">
        {d?.live ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Pill tone="teal">
                <span className="h-2 w-2 rounded-full bg-teal" aria-hidden />
                Round {d.live.round} · Live now
              </Pill>
              {d.live.top10Left != null && (
                <Pill tone={d.live.top10Left > 0 ? "gold" : "neutral"}>
                  {d.live.top10Left > 0 ? (
                    <>
                      Top 10 Early Guessers:{" "}
                      <span className="fig">{d.live.top10Left.toLocaleString("en-US")}</span> left (10% of pot)
                    </>
                  ) : (
                    "Top 10 Early Guessers: locked for this round"
                  )}
                </Pill>
              )}
            </div>

            <div className="grid gap-5 md:grid-cols-12 md:items-center">
              {/* Left: Pot + live round counters */}
              <div className="md:col-span-7">
                <div className="text-xs font-medium text-ink/70">Current Round {d.live.round} pot</div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                  <span className="fig text-3xl leading-tight text-gold-deep sm:text-4xl">
                    {d.live.potWord != null ? `${fmtWord(d.live.potWord)} $WORD` : usd(d.live.potUsd)}
                  </span>
                  {d.live.potWord != null && d.live.potUsd != null && (
                    <span className="fact text-base text-ink/70">({usd(d.live.potUsd)})</span>
                  )}
                </div>

                <div className="mt-3.5 flex flex-wrap gap-x-6 gap-y-2 border-t border-ink/15 pt-3">
                  <div>
                    <div className="text-xs text-ink/70">Guesses so far</div>
                    <div className="fig text-lg">{d.live.guesses.toLocaleString("en-US")}</div>
                  </div>
                  <div>
                    <div className="text-xs text-ink/70">Winner takes</div>
                    <div className="fig text-lg">80%</div>
                  </div>
                  {d.roundsPlayed != null && (
                    <div>
                      <div className="text-xs text-ink/70">Rounds played</div>
                      <div className="fig text-lg">{d.roundsPlayed.toLocaleString("en-US")}</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Play CTA + Farcaster/Coinbase Wallet requirement + Live $WORD Eligibility (3A) */}
              <div className="space-y-2.5 md:col-span-5">
                <div>
                  <a
                    href={LHAW_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      e.preventDefault();
                      void openUrl(LHAW_URL);
                    }}
                    className="cel press inline-flex w-full items-center justify-center gap-2 rounded-xl bg-candy-deep px-5 py-3 font-display text-base font-extrabold text-paper"
                  >
                    Play Let’s Have A Word! ↗
                  </a>
                  <p className="mt-1.5 text-center text-xs text-ink/70">
                    Only playable in <strong className="font-medium text-ink">Farcaster</strong> or{" "}
                    <strong className="font-medium text-ink">Coinbase Wallet</strong>.
                  </p>
                </div>

                {/* Live Base $WORD readiness bridge (3A) */}
                {holder && holderUsd != null ? (
                  eligible ? (
                    <div className="rounded-xl border border-teal-ink/40 bg-wash-teal px-3 py-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-teal-ink">
                        <CheckCircle weight="fill" size={14} aria-hidden />
                        You’re eligible to play
                      </div>
                      <p className="mt-0.5 text-xs text-ink/70">
                        You hold <span className="fact text-ink">{fmtWord(holder.balance)} $WORD</span> (about{" "}
                        <span className="fact">{fmtUsdShort(holderUsd)}</span>). Playing spends nothing; you keep your $WORD.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-gold-deep/50 bg-wash-gold px-3 py-2.5">
                      <div className="text-xs font-medium text-gold-ink">Needs ~$3 of $WORD held or staked</div>
                      <p className="mt-0.5 text-xs text-ink/70">
                        You hold <span className="fact text-ink">{fmtWord(holder.balance)} $WORD</span> (about{" "}
                        <span className="fact">{fmtUsdShort(holderUsd)}</span>) in your wallet; staked $WORD in LHAW also
                        counts. You keep it; playing spends nothing.
                      </p>
                      <Button variant="ghost" size="sm" className="mt-2" onClick={() => g.nav("word")}>
                        Swap for $WORD <ArrowRight weight="bold" size={13} aria-hidden />
                      </Button>
                    </div>
                  )
                ) : (
                  <div className="rounded-xl border border-ink/15 bg-card px-3 py-2.5">
                    <div className="text-xs font-medium text-ink">Hold about $3 of $WORD on Base</div>
                    <p className="mt-0.5 text-xs text-ink/70">
                      Needed in your wallet (held or staked) to guess. You keep it; playing spends nothing.
                    </p>
                    <Button variant="ghost" size="sm" className="mt-2" onClick={() => g.nav("word")}>
                      Get $WORD <ArrowRight weight="bold" size={13} aria-hidden />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <SectionTitle>Live round</SectionTitle>
            <Empty loading={q.isLoading} />
            <div>
              <a
                href={LHAW_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.preventDefault();
                  void openUrl(LHAW_URL);
                }}
                className="cel press inline-flex items-center justify-center gap-2 rounded-xl bg-candy-deep px-5 py-2.5 font-display text-base font-extrabold text-paper"
              >
                Play Let’s Have A Word! ↗
              </a>
              <p className="mt-1.5 text-xs text-ink/70">
                Only playable in <strong className="font-medium text-ink">Farcaster</strong> or{" "}
                <strong className="font-medium text-ink">Coinbase Wallet</strong>.
              </p>
            </div>
          </div>
        )}
      </Card>

      {/* Last Round Open Tabletop Showcase (4A — five tactile engraved tiles, NO card box) */}
      <section aria-label="Last finished round" className="border-y-2 border-ink/15 py-4">
        {d?.last ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-ink/70">Last round · Round {d.last.round}’s secret word</div>
              {/* A word is always Söhne (decisions.md #66, part 3), never card serif. */}
              <div
                aria-label={d.last.word}
                data-last-round-word
                className="mt-2 inline-flex items-center gap-1.5"
              >
                {d.last.word.split("").map((ch, idx) => (
                  <span
                    key={`${idx}-${ch}`}
                    aria-hidden="true"
                    className="inline-flex h-11 w-10 select-none items-center justify-center rounded-[9px] border-2 border-[#1b1714] bg-[#fbf3de] font-display text-xl font-extrabold text-[#1b1714] shadow-[0_3px_0_#1b1714,inset_0_-3px_0_#cbb484]"
                  >
                    {ch}
                  </span>
                ))}
              </div>
              {lastWord && (lastOwnedByMe || lastAvail) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {lastOwnedByMe ? (
                    <>
                      <Pill tone="teal">You own {lastWord} in Lexigotchi</Pill>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => g.openSheet({ kind: "word", word: lastWord })}
                      >
                        Open card <ArrowRight weight="bold" size={12} aria-hidden />
                      </Button>
                    </>
                  ) : lastAvail?.state === "unclaimed" ? (
                    <>
                      <Pill tone="teal">Unclaimed in Lexigotchi</Pill>
                      <Button
                        size="sm"
                        variant="teal"
                        onClick={() => g.openSheet({ kind: "lookup", word: lastWord })}
                      >
                        Inspect &amp; spell <ArrowRight weight="bold" size={12} aria-hidden />
                      </Button>
                    </>
                  ) : lastAvail?.state === "owned" ? (
                    <>
                      <Pill tone={lastAvail.salePriceWord != null ? "gold" : "neutral"}>
                        {lastAvail.salePriceWord != null
                          ? `For sale · ${fmtWord(lastAvail.salePriceWord)} $WORD`
                          : `Owned by ${lastAvail.ownerLabel}`}
                      </Pill>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => g.openSheet({ kind: "lookup", word: lastWord })}
                      >
                        {lastAvail.salePriceWord != null ? "View on Market" : "View in Dictionary"}{" "}
                        <ArrowRight weight="bold" size={12} aria-hidden />
                      </Button>
                    </>
                  ) : null}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-x-7 gap-y-2">
              <div>
                <div className="text-xs text-ink/70">Winning jackpot</div>
                <div className="fig text-xl">{usd(d.last.jackpotUsd)}</div>
              </div>
              <div>
                <div className="text-xs text-ink/70">Players</div>
                <div className="fig text-xl">{d.last.players.toLocaleString("en-US")}</div>
              </div>
              <div>
                <div className="text-xs text-ink/70">Total guesses</div>
                <div className="fig text-xl">{d.last.guesses.toLocaleString("en-US")}</div>
              </div>
            </div>
          </div>
        ) : (
          <Empty loading={q.isLoading} />
        )}
      </section>

      {/* How It Works — open 3-column tabletop strip (no card box, no bullet wall) */}
      <section className="border-b border-ink/15 pb-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold">How it works</h2>
          <span className="text-xs text-ink/70">Farcaster or Coinbase Wallet only · Provably fair · Resets 11:00 UTC</span>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <h3 className="font-display text-sm font-extrabold">Everyone hunts one secret word</h3>
            <p className="mt-1 text-sm leading-snug text-ink/70">
              Every wrong guess removes that word for everybody, so the whole world narrows the field together.
            </p>
          </div>
          <div>
            <h3 className="font-display text-sm font-extrabold">Play in Farcaster or Coinbase Wallet</h3>
            <p className="mt-1 text-sm leading-snug text-ink/70">
              Get one free guess a day (resets at 11:00 UTC). Hold or stake about $3 of $WORD to play (you keep it; playing
              spends nothing). Earn more by sharing or holding $WORD, or buy packs of 3.
            </p>
          </div>
          <div>
            <h3 className="font-display text-sm font-extrabold">Find it, win the pot</h3>
            <p className="mt-1 text-sm leading-snug text-ink/70">
              The finder takes 80%, and the Top 10 Early Guessers share 10%. Each round’s words are committed onchain
              before anyone guesses, and anyone can check them afterward.
            </p>
          </div>
        </div>
      </section>

      {/* One Universe — open 3-column footer strip using Lexigotchi's original GameIcons */}
      <section aria-label="One universe" className="grid gap-4 text-sm text-ink/70 md:grid-cols-3">
        <UniverseLine icon={<GameIcon name="dictionary" size={20} />}>
          <div>
            <strong className="font-medium text-ink">Same dictionary &amp; Wordmark.</strong> Lexigotchi’s{" "}
            <span className="fact">{DICTIONARY_SIZE.toLocaleString("en-US")}</span> words are Let’s Have A Word!’s, and holding an
            LHAW Wordmark unlocks the <strong className="font-medium text-ink">$WORD Nerd</strong> Wordmark here.
          </div>
          <button
            type="button"
            onClick={() => g.openSheet({ kind: "profile", tab: "collector" })}
            className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-ink/20 px-2.5 py-1 text-xs font-medium text-ink/70 transition-colors hover:border-ink hover:text-ink"
          >
            View Wordmarks <ArrowRight weight="bold" size={12} aria-hidden />
          </button>
        </UniverseLine>

        <UniverseLine icon={<GameIcon name="wordCoin" size={20} />}>
          {/* No market cap here: the footer shows it, from our own oracle, and two sources a few
              dollars apart on one page read as a bug. */}
          <div>
            <strong className="font-medium text-ink">Same $WORD token.</strong> Both games run on $WORD.
            {d?.token?.staked ? (
              <>
                {" "}
                <span className="fact">{fmtWord(d.token.staked)}</span> $WORD is staked
              </>
            ) : null}
            {d?.token?.burned ? (
              <>
                , and <span className="fact">{fmtWord(d.token.burned)}</span> burned
              </>
            ) : null}
            {d?.token?.staked || d?.token?.burned ? "." : null}
          </div>
          <button
            type="button"
            onClick={() => g.nav("word")}
            className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-ink/20 px-2.5 py-1 text-xs font-medium text-ink/70 transition-colors hover:border-ink hover:text-ink"
          >
            View $WORD &amp; swap <ArrowRight weight="bold" size={12} aria-hidden />
          </button>
        </UniverseLine>

        <UniverseLine icon={<GameIcon name="pot" size={20} />}>
          <strong className="font-medium text-ink">Two separate jackpots.</strong> Each game draws its own secret word
          and pays its own pot.
        </UniverseLine>
      </section>
    </div>
  );
}

function UniverseLine({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-ink/15 bg-paper-dark/50" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0 leading-snug">{children}</div>
    </div>
  );
}

function Empty({ loading }: { loading: boolean }) {
  return <p className="text-sm text-ink/70">{loading ? "Loading…" : "Let’s Have A Word! didn’t answer. Try again in a minute."}</p>;
}
