"use client";
/**
 * Swap $WORD right on the $WORD page: buy with ETH or USDC, or sell for either, on Base mainnet
 * (whatever network the game runs on). Quotes and calldata from KyberSwap through /api/swap/*,
 * checked there (lib/swap/kyber: allowed pairs, the pinned router, recipient = you). The send goes
 * through the app's one write path with the builder suffix, no paymaster, and an exact-amount
 * approval for a token input. Inside Farcaster the page uses the host's own swap instead.
 *
 * Locked 1A redesign:
 * - Buy/Sell segmented toggle + collapsible Slippage popover in card header.
 * - Tactile Pay well with inline ETH/USDC switcher, live USD equivalent (`quote.amountInUsd`), and
 *   quick-fill preset chips ($5/$10/$25/$50 USDC; 0.002/0.005/0.01/0.05 ETH; 25/50/75%/Max Sell).
 * - Inset Receive well with live output USD (`quote.amountOutUsd`), quiet Lexigotchi pack / LHAW
 *   entry purchasing context, minimum received, and price impact + fees.
 */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { encodeFunctionData, erc20Abi, formatUnits, parseUnits, toHex } from "viem";
import { Button, Card, Segmented } from "./primitives";
import { FilterChip } from "./controls";
import { GameIcon } from "./GameIcon";
import { CaretDown } from "./ui/icons";
import { fmtWord, useGame } from "./state";
import { BUY_URL } from "./useBuyWord";
import { FundBaseButton } from "./FundBaseButton";
import { useOpenUrl } from "./useShare";
import { sendCallsAttributed, type Call, type Eip1193Provider } from "@/lib/onchain/sendCalls";
import { BASE, NETWORK } from "@/lib/onchain/network";
import { KYBER_ROUTER, MAX_IMPACT_PCT, SLIPPAGE_BPS, SWAP_TOKENS, minOut, type SwapSymbol } from "@/lib/swap/kyber";
import { fmtUsdShort } from "@/lib/wordAmount";

type Side = "buy" | "sell";
type Other = "ETH" | "USDC";
type Phase = "idle" | "preparing" | "wallet" | "waiting";

interface Quote {
  ok: boolean;
  amountIn: string;
  amountOut: string;
  amountInUsd: number | null;
  amountOutUsd: number | null;
  priceImpactPct: number | null;
  routeSummary: unknown;
  error?: string;
}
type Balances = { ok: boolean } & Record<SwapSymbol, string>;

/** Keep a little ETH back for gas when the player taps Max. */
const GAS_RESERVE = 300_000_000_000_000n; // 0.0003 ETH
const SLIPPAGES = [50, 100, 300] as const;
const USDC_PRESETS = ["5", "10", "25", "50"] as const;
const ETH_PRESETS = ["0.002", "0.005", "0.01", "0.05"] as const;
const SELL_PCT_PRESETS = [25, 50, 75, 100] as const;
const LHAW_ENTRY_USD = 3;

function fmtAmount(sym: SwapSymbol, base: bigint): string {
  const n = Number(formatUnits(base, SWAP_TOKENS[sym].decimals));
  if (sym === "WORD") return `${fmtWord(n)} $WORD`;
  if (sym === "USDC") return `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDC`;
  return `${n.toLocaleString("en-US", { maximumFractionDigits: n < 0.01 ? 6 : 4 })} ETH`;
}

function fmtUsdApprox(usd: number | null | undefined): string | null {
  if (usd == null || !Number.isFinite(usd) || usd <= 0) return null;
  return `≈ ${fmtUsdShort(usd)}`;
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return v;
}

export function SwapCard() {
  const g = useGame();
  const openUrl = useOpenUrl();
  const qc = useQueryClient();
  const { address, connector } = useAccount();
  const { openConnectModal } = useConnectModal();
  const [side, setSide] = useState<Side>("buy");
  const [other, setOther] = useState<Other>("ETH");
  const [amount, setAmount] = useState("");
  const [slippage, setSlippage] = useState<number>(SLIPPAGE_BPS.default);
  const [slipOpen, setSlipOpen] = useState(false);
  const [slipAlign, setSlipAlign] = useState<"right" | "left">("right");
  const [phase, setPhase] = useState<Phase>("idle");
  const slipWrapRef = useRef<HTMLDivElement | null>(null);
  // Two of these can be on screen: the $WORD page's, and the one in Your $WORD over it.
  const payId = useId();

  // Flip slippage popover to left-aligned when the header wraps onto a narrow row so it never clips off the left edge.
  useLayoutEffect(() => {
    if (!slipOpen) return;
    const syncAlign = () => {
      const el = slipWrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const popW = 196;
      const fitsLeftFromRightEdge = rect.right - popW >= 12;
      const fitsRightFromLeftEdge = window.innerWidth - rect.left >= popW + 12;
      setSlipAlign(!fitsLeftFromRightEdge && fitsRightFromLeftEdge ? "left" : "right");
    };
    syncAlign();
    window.addEventListener("resize", syncAlign);
    return () => window.removeEventListener("resize", syncAlign);
  }, [slipOpen]);

  useEffect(() => {
    if (!slipOpen) return;
    // A press or the focus landing anywhere else closes it. The focus matters when a sheet or Quick
    // Jump opens from the keyboard: a menu left open behind it would take its Escape.
    const onElsewhere = (e: Event) => {
      if (slipWrapRef.current && !slipWrapRef.current.contains(e.target as Node)) setSlipOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Handled here, so a sheet around this card doesn't take the same key as "close me".
      e.preventDefault();
      setSlipOpen(false);
    };
    window.addEventListener("pointerdown", onElsewhere);
    window.addEventListener("focusin", onElsewhere);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onElsewhere);
      window.removeEventListener("focusin", onElsewhere);
      window.removeEventListener("keydown", onKey);
    };
  }, [slipOpen]);

  const from: SwapSymbol = side === "buy" ? other : "WORD";
  const to: SwapSymbol = side === "buy" ? "WORD" : other;
  const amountIn = useMemo(() => {
    try {
      const v = parseUnits(amount.trim() || "0", SWAP_TOKENS[from].decimals);
      return v > 0n ? v : null;
    } catch {
      return null;
    }
  }, [amount, from]);
  const debounced = useDebounced(amountIn?.toString() ?? "", 400);

  const quoteQ = useQuery({
    queryKey: ["swapQuote", from, to, debounced],
    queryFn: async (): Promise<Quote> => (await fetch(`/api/swap/quote?from=${from}&to=${to}&amount=${debounced}`)).json(),
    enabled: !!debounced && phase === "idle",
    refetchInterval: 20_000,
  });
  const balQ = useQuery({
    queryKey: ["swapBalances", address ?? null],
    queryFn: async (): Promise<Balances> => (await fetch(`/api/swap/balances?address=${address}`)).json(),
    enabled: !!address,
    refetchInterval: 30_000,
  });

  // A quote counts only for the amount in the box right now, not the debounced one: for the 400ms
  // after an edit, the old figures would otherwise still show and the button would still send
  // (Bugbot on #133).
  const live = amountIn?.toString() ?? "";
  const quote = quoteQ.data?.ok && quoteQ.data.amountIn === live ? quoteQ.data : null;
  const requoting = !!live && !quote && (live !== debounced || quoteQ.isFetching);
  const out = quote ? BigInt(quote.amountOut) : null;
  const impact = quote?.priceImpactPct ?? null;
  const balance = balQ.data?.ok ? BigInt(balQ.data[from]) : null;
  // ETH pays for the trade AND its gas, so an ETH amount must leave the reserve Max leaves
  // (Bugbot on #133: the full balance passed, then the wallet couldn't pay gas).
  const spendable = balance == null ? null : from === "ETH" ? (balance > GAS_RESERVE ? balance - GAS_RESERVE : 0n) : balance;
  const short = amountIn != null && spendable != null && amountIn > spendable;
  const needsGas = short && from === "ETH" && balance != null && amountIn != null && amountIn <= balance;
  const tooBig = impact != null && impact > MAX_IMPACT_PCT;
  // No USD figures from the router means no impact check, and the pool is small: refuse rather than
  // send blind (Bugbot on #133).
  const impactUnknown = quote != null && impact == null;

  const setMax = () => {
    if (balance == null || spendable == null) return;
    setAmount(formatUnits(spendable, SWAP_TOKENS[from].decimals));
  };

  const applySellPct = (pct: number) => {
    if (spendable == null || spendable <= 0n) return;
    const target = pct === 100 ? spendable : (spendable * BigInt(pct)) / 100n;
    if (target <= 0n) return;
    setAmount(formatUnits(target, SWAP_TOKENS.WORD.decimals));
  };

  const buyContext = useMemo(() => {
    if (side !== "buy" || !quote || out == null) return null;
    const outUsd = quote.amountOutUsd;
    const outWord = Number(formatUnits(out, SWAP_TOKENS.WORD.decimals));
    // SwapCard always buys real Base mainnet $WORD. Only compare against Lexigotchi's pack price
    // when the game itself runs on real Base mainnet (never test $WORD or practice mock balance).
    const onRealMainnet = g.state.chainBacked && !NETWORK.isTestnet;
    const packPrice = onRealMainnet ? g.price("pack") : 0;
    const packs = packPrice > 0 && Number.isFinite(outWord) ? Math.floor(outWord / packPrice) : 0;
    const coversLhaw = outUsd != null && outUsd >= LHAW_ENTRY_USD;
    if (packs >= 1 && coversLhaw) {
      return `Enough for ~${packs.toLocaleString("en-US")} ${packs === 1 ? "pack" : "packs"} in Lexigotchi, and covers LHAW’s ~$3 entry`;
    }
    if (packs >= 1) {
      return `Enough for ~${packs.toLocaleString("en-US")} ${packs === 1 ? "pack" : "packs"} in Lexigotchi`;
    }
    if (coversLhaw) {
      return "Covers Let’s Have A Word!’s ~$3 entry";
    }
    if (outUsd != null && outUsd > 0) {
      const share = Math.min(99, Math.max(1, Math.round((outUsd / LHAW_ENTRY_USD) * 100)));
      return `About ${share}% of Let’s Have A Word!’s ~$3 entry`;
    }
    return null;
  }, [side, quote, out, g]);

  const swap = async () => {
    // What the player agreed to: the figures on screen when they tapped.
    const shown = quote;
    if (!address || !connector || !amountIn || !shown) return;
    setPhase("preparing");
    setSlipOpen(false);
    const before = balQ.data?.ok ? balQ.data.WORD : null;
    try {
      // A fresh quote and build at the moment of sending: the pool is small and moves.
      const fresh: Quote = await (await fetch(`/api/swap/quote?from=${from}&to=${to}&amount=${amountIn}`)).json();
      if (!fresh.ok || fresh.amountIn !== amountIn.toString()) throw new Error("No route right now. Try again in a moment.");
      if (fresh.priceImpactPct == null) throw new Error("Can’t check the price impact right now. Try again in a moment.");
      if (fresh.priceImpactPct > MAX_IMPACT_PCT) throw new Error("That trade is too large for this pool.");
      // Never send a worse trade than the one on screen (Bugbot on #133): if the fresh route's
      // "at least" is below the shown one, show the new figures and let the player decide again.
      if (minOut(BigInt(fresh.amountOut), slippage) < minOut(BigInt(shown.amountOut), slippage)) {
        qc.setQueryData(["swapQuote", from, to, amountIn.toString()], fresh);
        throw new Error("The price moved. Check the new figures and try again.");
      }
      const built = await (
        await fetch("/api/swap/build", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ routeSummary: fresh.routeSummary, sender: address, slippageBps: slippage }),
        })
      ).json();
      // The server checks the build too; these bind it to what's in the box, so a changed amount or
      // an ETH value on a token sale never reaches the wallet.
      const value = BigInt(built.ok ? built.value : "0");
      if (
        !built.ok ||
        built.router !== KYBER_ROUTER ||
        built.amountIn !== amountIn.toString() ||
        value !== (from === "ETH" ? amountIn : 0n)
      )
        throw new Error("Couldn’t build that trade. Try again.");
      const calls: Call[] = [];
      if (from !== "ETH") {
        // Exact amount, never unlimited: this is a third-party router, not the game's contracts.
        calls.push({
          to: SWAP_TOKENS[from].address,
          data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [KYBER_ROUTER, BigInt(built.amountIn)] }),
        });
      }
      calls.push({ to: KYBER_ROUTER, data: built.data, value: value > 0n ? toHex(value) : undefined });
      const provider = (await connector.getProvider()) as Eip1193Provider;
      setPhase("wallet");
      await sendCallsAttributed(provider, address, calls, { network: BASE, sponsored: false });
      setPhase("waiting");
      // Read the balances until $WORD moves (a send returns when the wallet accepts, not when it lands).
      let landed = false;
      for (const wait of [2_000, 3_000, 5_000, 10_000]) {
        await new Promise((r) => setTimeout(r, wait));
        const b = (await balQ.refetch()).data;
        if (b?.ok && before != null && b.WORD !== before) {
          landed = true;
          break;
        }
      }
      // Everything that shows a $WORD balance: the page's numbers, the "You hold" line, and the
      // game's own balance in the header, which decides what you can afford (Bugbot on #133).
      for (const queryKey of [["word"], ["wordHolder"], ["playerState"]]) void qc.invalidateQueries({ queryKey });
      setAmount("");
      g.toast(
        landed
          ? side === "buy"
            ? `Swapped. About ${fmtAmount("WORD", BigInt(built.amountOut))} is in your wallet.`
            : `Sold ${fmtAmount("WORD", BigInt(built.amountIn))}.`
          : "Sent. Your balance updates once Base confirms it.",
        landed ? "good" : "info",
      );
    } catch (err) {
      const msg = String((err as Error)?.message ?? "");
      const code = (err as { code?: number })?.code;
      g.toast(code === 4001 || /reject|denied/i.test(msg) ? "Cancelled" : msg.slice(0, 90) || "The swap didn’t go through", code === 4001 ? "info" : "bad");
    } finally {
      setPhase("idle");
    }
  };

  const label =
    phase === "preparing"
      ? "Getting the best price…"
      : phase === "wallet"
        ? "Confirm in your wallet"
        : phase === "waiting"
          ? "Waiting for Base…"
          : !address
            ? "Connect a wallet to swap"
            : needsGas
              ? "Leave some ETH for gas"
              : short
                ? `Not enough ${from === "WORD" ? "$WORD" : from}`
                : tooBig
                  ? "Too large for this pool"
                  : impactUnknown
                    ? "Can’t check the price impact"
                    : side === "buy"
                      ? "Buy $WORD"
                      : "Sell $WORD";

  const inUsdText = fmtUsdApprox(quote?.amountInUsd);
  const outUsdText = fmtUsdApprox(quote?.amountOutUsd);

  const otherToggle = (
    <Segmented
      className="w-[126px] shrink-0"
      value={other}
      onChange={(v) => {
        setOther(v);
        if (side === "buy") setAmount("");
      }}
      options={[
        { value: "ETH", label: "ETH" },
        { value: "USDC", label: "USDC" },
      ]}
    />
  );

  return (
    <Card>
      <div className="space-y-3">
        {/* Locked while a swap is in flight: the card must keep showing the pair, amount, and minimum
            that went to the wallet, not a new edit (Bugbot on #133). A disabled fieldset disables
            every control inside it. */}
        <fieldset disabled={phase !== "idle"} className="m-0 min-w-0 space-y-3 border-0 p-0">
          {/* Card header: Buy/Sell toggle + compact collapsible Slippage popover */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented
              className="min-w-[180px] flex-1 sm:flex-none"
              value={side}
              onChange={(v) => {
                setSide(v);
                setAmount("");
              }}
              options={[
                { value: "buy", label: "Buy $WORD" },
                { value: "sell", label: "Sell $WORD" },
              ]}
            />
            <div ref={slipWrapRef} className="relative">
              <button
                type="button"
                aria-expanded={slipOpen}
                aria-haspopup="true"
                onClick={() => setSlipOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-lg border border-ink/20 bg-paper px-2.5 py-1.5 text-xs font-medium text-ink/70 transition-colors hover:border-ink hover:text-ink"
              >
                <span>Slippage {slippage / 100}%</span>
                <CaretDown weight="bold" size={12} aria-hidden />
              </button>
              {slipOpen && (
                <div
                  className={`cel-sm absolute top-[calc(100%+6px)] z-20 min-w-[184px] max-w-[calc(100vw-2rem)] rounded-xl bg-card p-2.5 ${
                    slipAlign === "left" ? "left-0" : "right-0"
                  }`}
                >
                  <div className="mb-1.5 text-xs font-medium text-ink/70">Max slippage</div>
                  <div className="flex items-center gap-1.5">
                    {SLIPPAGES.map((bps) => (
                      <FilterChip
                        key={bps}
                        size="sm"
                        active={slippage === bps}
                        onClick={() => {
                          setSlippage(bps);
                          setSlipOpen(false);
                        }}
                      >
                        {bps / 100}%
                      </FilterChip>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* You pay well */}
          <div className="rounded-xl border-2 border-ink bg-paper px-3.5 py-3">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink/70">
              <label htmlFor={payId}>You pay</label>
              {balance != null && (
                <button type="button" onClick={setMax} className="underline underline-offset-2">
                  Balance {fmtAmount(from, balance)} · Max
                </button>
              )}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2.5">
              <input
                id={payId}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.0"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                className="fig min-w-0 flex-1 bg-transparent text-2xl text-ink outline-none placeholder:text-ink/40"
              />
              {side === "buy" ? (
                otherToggle
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-ink/20 bg-card px-2.5 py-1.5 text-xs font-extrabold">
                  <GameIcon name="wordCoin" size={16} />
                  $WORD
                </span>
              )}
            </div>

            {/* Live USD value + quick-fill preset chips */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="fact text-xs text-ink/70">{inUsdText ?? (requoting ? "Quoting…" : "")}</span>
              <div className="flex flex-wrap items-center gap-1">
                {side === "buy"
                  ? (other === "USDC" ? USDC_PRESETS : ETH_PRESETS).map((v) => (
                      <FilterChip key={v} size="sm" active={amount === v} onClick={() => setAmount(v)}>
                        {other === "USDC" ? `$${v}` : v}
                      </FilterChip>
                    ))
                  : spendable != null &&
                    spendable > 0n &&
                    SELL_PCT_PRESETS.map((pct) => (
                      <FilterChip key={pct} size="sm" active={false} onClick={() => applySellPct(pct)}>
                        {pct === 100 ? "Max" : `${pct}%`}
                      </FilterChip>
                    ))}
              </div>
            </div>
          </div>

          {/* You receive well */}
          <div className="rounded-xl border border-ink/15 bg-paper-dark/50 px-3.5 py-3">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink/70">
              <span>You get about</span>
              {side === "sell" ? otherToggle : outUsdText ? <span className="fact">{outUsdText}</span> : null}
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="fig text-2xl">{out != null ? fmtAmount(to, out) : requoting ? "…" : "–"}</span>
              {side === "sell" && outUsdText && <span className="fact text-xs text-ink/70">{outUsdText}</span>}
            </div>

            {buyContext && <p className="mt-1.5 text-xs font-medium text-teal-ink">{buyContext}</p>}

            {quote && out != null && (
              <div className="mt-2.5 space-y-1 border-t border-ink/15 pt-2 text-xs text-ink/70">
                <div className="flex justify-between gap-2">
                  <span>At least (with {slippage / 100}% slippage)</span>
                  <span className="fact">{fmtAmount(to, minOut(out, slippage))}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Price impact and fees</span>
                  <span className={impact != null && impact > 3 ? "fig text-candy-ink" : "fact"}>
                    {impact == null ? "–" : `${impact.toFixed(2)}%`}
                  </span>
                </div>
              </div>
            )}
          </div>
        </fieldset>

        <Button
          full
          size="lg"
          variant="primary"
          disabled={phase !== "idle" || (!!address && (!amountIn || !quote || short || tooBig || impactUnknown))}
          onClick={() => (address ? void swap() : openConnectModal?.())}
        >
          {label}
        </Button>

        {side === "buy" && address && (balance === 0n || short) && (
          <FundBaseButton address={address} asset={other} emphasis />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink/70">
          <span>Routed via KyberSwap on Base mainnet.</span>
          <div className="flex flex-wrap items-center gap-3">
            {side === "buy" && address && balance !== 0n && !short && (
              <FundBaseButton address={address} asset={other} compact />
            )}
            <button type="button" onClick={() => void openUrl(BUY_URL)} className="font-medium underline underline-offset-2">
              Other ways to buy ↗
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
}
