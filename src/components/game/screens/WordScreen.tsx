"use client";
/**
 * The $WORD page (rail: "$WORD universe", above Let's Have A Word!): the real token, whatever network
 * the game runs on. Locked 2A redesign:
 * - Full-width open tabletop market ticker across the top (Price + 24h %, Market cap, Pool liquidity,
 *   24h volume + inline contract copy / Chart / Basescan + wallet holdings ribbon) with no card chrome.
 * - Asymmetric 7/5 split below: Swap Desk (`SwapCard` on web, native Farcaster swap card in mini app)
 *   as the single primary cel-bordered focal card on the left; open tabletop Supply & Burns,
 *   Lexigotchi fee burns, and Let's Have A Word! ledger on the right separated by clean hairlines.
 */
import { useQuery } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { Button, Card, Pill, SectionTitle } from "../primitives";
import { ArrowRight, Copy, Fire } from "../ui/icons";
import { CopyMorphIcon, useCopied } from "../CopyMorph";
import { GameIcon } from "../GameIcon";
import { LhawMark } from "../../brand/LhawMark";
import { fmtWord, useGame } from "../state";
import { BUY_URL, useBuyWord } from "../useBuyWord";
import { SwapCard } from "../SwapCard";
import { TestFaucets } from "../TestFaucets";
import { shopEnabled } from "@/lib/shop/config";
import { NETWORK } from "@/lib/onchain/network";
import { useOpenUrl } from "../useShare";
import { fmtMarketCap } from "@/components/WordStrip";
import { DOCS_URL } from "@/lib/site";
import { DEFAULT_PARAMS } from "@/lib/params";
import { fmtUsdShort } from "@/lib/wordAmount";
import { WORD_TOKEN } from "@/lib/wordStats";
import type { WordSummary } from "@/app/api/word/route";
import { usePlayerWallets } from "../usePlayerWallets";

const BASESCAN = `https://basescan.org/token/${WORD_TOKEN}`;
const SHORT_TOKEN = `${WORD_TOKEN.slice(0, 6)}…${WORD_TOKEN.slice(-4)}`;

/** A sub-cent price with three significant figures and no exponent: $0.000000230. */
function fmtPrice(usd: number): string {
  if (!(usd > 0)) return "–";
  const decimals = Math.min(14, Math.max(2, -Math.floor(Math.log10(usd)) + 2));
  return `$${usd.toFixed(decimals)}`;
}
const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

export function WordScreen() {
  const g = useGame();
  const { address } = useAccount();
  const { buy, env } = useBuyWord();
  const openUrl = useOpenUrl();
  // The public numbers and the wallet's balance are separate queries: keying the public summary on
  // the address made every connect or reconnect a new query, and every card flashed empty while the
  // same public numbers came back (Bugbot on #131).
  const q = useQuery({
    queryKey: ["word"],
    queryFn: async (): Promise<WordSummary> => (await fetch("/api/word")).json(),
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
  // Every wallet of the player (usePlayerWallets), summed: linked wallets hold one player's $WORD.
  const wallets = usePlayerWallets();
  const holderQ = useQuery({
    queryKey: ["wordHolder", wallets.join(",")],
    queryFn: async () => ((await (await fetch(`/api/word?addresses=${wallets.join(",")}`)).json()) as WordSummary).holder ?? null,
    enabled: !!address && wallets.length > 0,
    staleTime: 30_000,
  });
  const d = q.data;
  const holder = address ? holderQ.data : null;
  const s = d?.supply;
  const change = d?.pool?.priceChange24hPct ?? null;

  const { copied, markCopied } = useCopied();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(WORD_TOKEN);
      markCopied();
      g.toast("Contract address copied", "good");
    } catch {
      g.toast("Couldn’t copy. Select the address instead.", "info");
    }
  };

  const splits = DEFAULT_PARAMS.splits;
  const burnShares: [string, number][] = [
    ["Pack", splits.packMint.burn],
    ["Roll", splits.roll.burn],
    ["Claim", splits.claim.burn],
    ["Waking", splits.snack.burn],
  ];

  const destroyedPct = s && s.minted > 0 ? Math.max(s.destroyed > 0 ? 1 : 0, (s.destroyed / s.minted) * 100) : 0;
  const deadPct = s && s.minted > 0 ? Math.max(s.dead > 0 ? 1 : 0, (s.dead / s.minted) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Open Tabletop Market Ticker (2A — no card box) */}
      <section aria-label="$WORD market summary" className="border-b-2 border-ink/15 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <GameIcon name="wordCoin" size={30} className="shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-extrabold leading-tight md:hidden">$WORD</h1>
                <Pill tone="neutral">Base mainnet</Pill>
              </div>
              <p className="mt-0.5 text-xs text-ink/70 sm:text-sm">The token behind Lexigotchi and Let’s Have A Word!.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void copy()}
              title={`Copy contract ${WORD_TOKEN}`}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs transition-colors ${
                copied
                  ? "border-teal-ink bg-wash-teal text-teal-ink"
                  : "border-ink/20 text-ink/70 hover:border-ink hover:text-ink"
              }`}
            >
              <span>{copied ? "Copied!" : SHORT_TOKEN}</span>
              <CopyMorphIcon copied={copied} Icon={Copy} size={12} />
            </button>
            {d?.pool && (
              <button
                type="button"
                onClick={() => void openUrl(d.pool!.url)}
                className="inline-flex items-center gap-1 rounded-lg border border-ink/20 px-2.5 py-1 text-xs font-medium text-ink/70 transition-colors hover:border-ink hover:text-ink"
              >
                Chart ↗
              </button>
            )}
            <button
              type="button"
              onClick={() => void openUrl(BASESCAN)}
              className="inline-flex items-center gap-1 rounded-lg border border-ink/20 px-2.5 py-1 text-xs font-medium text-ink/70 transition-colors hover:border-ink hover:text-ink"
            >
              Basescan ↗
            </button>
          </div>
        </div>

        {/* Open 4-metric tabletop strip */}
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4 md:gap-0">
          <div className="col-span-2 min-w-0 border-b border-ink/15 pb-2.5 md:col-span-1 md:border-b-0 md:pb-0 md:pr-4">
            <div className="text-xs font-medium text-ink/70">Price</div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
              <span className="fig truncate text-2xl">{d ? fmtPrice(d.price.usd) : "–"}</span>
              {change != null && (
                <Pill tone={change >= 0 ? "teal" : "candy"}>
                  <span className="fig text-xs">
                    {change >= 0 ? "+" : ""}
                    {change.toFixed(1)}% 24h
                  </span>
                </Pill>
              )}
            </div>
          </div>

          <div className="min-w-0 md:border-l md:border-ink/15 md:px-4">
            <div className="text-xs font-medium text-ink/70">Market cap</div>
            <div className="fig mt-0.5 truncate text-2xl">{fmtMarketCap(d?.price.marketCapUsd)}</div>
          </div>

          <div className="min-w-0 md:border-l md:border-ink/15 md:px-4">
            <div className="text-xs font-medium text-ink/70">Pool liquidity</div>
            <div className="fig mt-0.5 truncate text-2xl">{d?.pool ? fmtUsdShort(d.pool.liquidityUsd) : "–"}</div>
          </div>

          <div className="min-w-0 md:border-l md:border-ink/15 md:pl-4">
            <div className="text-xs font-medium text-ink/70">24h volume</div>
            <div className="fig mt-0.5 truncate text-2xl">
              {d?.pool?.volume24hUsd != null ? fmtUsdShort(d.pool.volume24hUsd) : "–"}
            </div>
          </div>
        </div>

        {/* Holdings + pool footnote ribbon */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-ink/15 pt-2.5 text-xs">
          {holder ? (
            <div>
              Your wallet: <span className="fig text-sm">{fmtWord(holder.balance)} $WORD</span>
              {(holder.wallets ?? 0) > 1 && <span className="text-ink/70"> across {holder.wallets} wallets</span>}
              {d && d.price.usd > 0 && (
                <span className="text-ink/70">
                  {" "}
                  (about <span className="fact">{fmtUsdShort(holder.balance * d.price.usd)}</span>)
                </span>
              )}
            </div>
          ) : (
            <div className="text-ink/70">Live on Base mainnet</div>
          )}
          <span className="text-ink/70">The pool is small, so check price impact on large trades.</span>
        </div>
      </section>

      {/* Primary Asymmetric Split: Swap Desk (7 cols) + Open Supply/Burn Ledger (5 cols) */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-3 lg:col-span-7">
          {env === "web" && <SwapCard />}

          {env === "farcaster" && (
            <Card tint="gold">
              <SectionTitle>Get $WORD</SectionTitle>
              <div className="font-display text-lg font-extrabold">Swap directly in Farcaster</div>
              <p className="mt-1 text-sm text-ink/70">
                Opens your Farcaster wallet’s native swap pre-filled with USDC to $WORD on Base mainnet.
              </p>
              <Button full size="lg" variant="primary" className="mt-4" onClick={buy}>
                Buy $WORD
              </Button>
              <div className="mt-2.5 text-center text-xs text-ink/70">
                <button type="button" onClick={() => void openUrl(BUY_URL)} className="font-medium underline underline-offset-2">
                  Other ways to buy ↗
                </button>
              </div>
            </Card>
          )}

          {env === "loading" && (
            <Card>
              <SectionTitle>Swap</SectionTitle>
              <p className="text-sm text-ink/70">Loading swap…</p>
            </Card>
          )}

          {/* Testnet play tokens notice, clearly separated from the real Base mainnet swap above */}
          {NETWORK.isTestnet && g.state.chainBacked && shopEnabled() && (
            <div className="rounded-2xl border border-dashed border-teal-ink/40 bg-wash-teal p-3.5">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <strong className="text-xs font-medium">Playing on {NETWORK.name}?</strong>
                <Pill tone="teal">Free test tokens</Pill>
              </div>
              <p className="mb-3 text-xs text-ink/70">
                The swap above trades real $WORD on Base. The test game on {NETWORK.name} plays with test tokens instead.
              </p>
              <TestFaucets size="md" />
            </div>
          )}
        </div>

        {/* Right column: Open Tabletop Supply, Burns & Sibling Ledger (no outer Card!) */}
        <div className="space-y-5 lg:col-span-5">
          {/* Supply & Burns */}
          <section className="border-b border-ink/15 pb-5">
            <SectionTitle>Supply &amp; burns</SectionTitle>
            {s ? (
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-ink/70">Total supply now</div>
                    <div className="fig text-2xl">{fmtWord(s.total)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-medium text-ink/70">Out of circulation</div>
                    <div className="fig text-lg text-candy-ink">{pct(s.outOfCirculation / s.minted)}</div>
                  </div>
                </div>

                <div className="flex h-3 overflow-hidden rounded-full border-2 border-ink bg-card" aria-hidden>
                  {destroyedPct > 0 && <div className="h-full bg-candy" style={{ width: `${destroyedPct}%` }} />}
                  {deadPct > 0 && <div className="h-full bg-gold" style={{ width: `${deadPct}%` }} />}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-ink/70">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-candy" aria-hidden />
                    Burned (destroyed)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-gold" aria-hidden />
                    At 0x…dEaD
                  </span>
                </div>

                <Rows
                  rows={[
                    ["Minted", fmtWord(s.minted)],
                    ["Burned (destroyed)", fmtWord(s.destroyed)],
                    ["At the dead address", fmtWord(s.dead)],
                    ["Out of circulation", `${fmtWord(s.outOfCirculation)} (${pct(s.outOfCirculation / s.minted)})`],
                    ["Where it trades", "Uniswap v4 on Base", "name"],
                  ]}
                />
                <p className="text-xs text-ink/70">
                  A burn destroys $WORD for good and lowers the supply. Tokens sent to the dead address can never move again,
                  but the supply still counts them.
                </p>
              </div>
            ) : (
              <Empty loading={q.isLoading} />
            )}
          </section>

          {/* How Lexigotchi burns $WORD — open 4-column typographic strip, zero nested cards */}
          <section className="border-b border-ink/15 pb-5">
            <SectionTitle
              action={
                <button
                  type="button"
                  onClick={() => void openUrl(`${DOCS_URL}/fees`)}
                  className="text-xs font-medium text-ink/70 underline underline-offset-2"
                >
                  Where fees go ↗
                </button>
              }
            >
              Burned in Lexigotchi
            </SectionTitle>
            <div className="my-3 grid grid-cols-4 divide-x divide-ink/15 border-y border-ink/15 py-2.5">
              {burnShares.map(([label, share]) => (
                <div key={label} className="px-1.5 text-center">
                  <div className="fig flex items-center justify-center gap-0.5 text-base text-candy-ink">
                    <Fire weight="fill" size={12} aria-hidden />
                    {pct(share)}
                  </div>
                  <div className="mt-0.5 text-xs text-ink/70">{label}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-ink/70">
              Packs, rolls, claims, and waking a word are paid in $WORD. The rest funds the Rewards Pool, the daily jackpot,
              and the treasury, all in $WORD.
            </p>
          </section>

          {/* Let's Have A Word! sibling tie-in */}
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <LhawMark size={20} />
                <span className="font-display text-sm font-extrabold">Let’s Have A Word!</span>
              </div>
              <button
                type="button"
                onClick={() => g.nav("lhaw")}
                className="inline-flex items-center gap-1 rounded-lg border border-ink/20 px-2.5 py-1 text-xs font-medium text-ink/70 transition-colors hover:border-ink hover:text-ink"
              >
                Live round <ArrowRight weight="bold" size={12} aria-hidden />
              </button>
            </div>
            {d?.lhaw ? (
              <Rows
                rows={[
                  ["Staked in Let’s Have A Word!", d.lhaw.staked == null ? "–" : fmtWord(d.lhaw.staked)],
                  ["Its burn count", d.lhaw.burned == null ? "–" : fmtWord(d.lhaw.burned)],
                ]}
              />
            ) : (
              <Empty loading={q.isLoading} />
            )}
            <p className="mt-1.5 text-xs text-ink/70">
              Its burn count includes what its older contract sent to the dead address.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

/** A ledger. A value is a figure (the card's serif) unless its row says it is a `name`: a name is Söhne. */
function Rows({ rows }: { rows: [label: string, value: string, kind?: "name"][] }) {
  return (
    <dl className="divide-y divide-ink/10 text-sm">
      {rows.map(([k, v, kind]) => (
        <div key={k} className="flex items-baseline justify-between gap-3 py-1.5">
          <dt className="text-ink/70">{k}</dt>
          <dd className={kind === "name" ? "font-medium" : "fact"}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Empty({ loading }: { loading: boolean }) {
  return <p className="text-sm text-ink/70">{loading ? "Loading…" : "Couldn’t load this just now. It retries every minute."}</p>;
}
