"use client";
/**
 * Treasury & Pools — bucket levels and the reward-pool funding builder. Seeding uses the owner-only
 * FeeRouter.seed(bucket, amount) (added to enable this feature): approve $WORD to the FeeRouter,
 * then credit the Pool or Bounty bucket. The jackpot is deliberately not seedable — an
 * operator-funded chance pot is the core lottery risk (see params.ts), so it self-funds from fees.
 */
import { useEffect, useMemo, useState } from "react";
import { liveWordPrice } from "@/lib/params";
import type { PulsePayload } from "@/lib/admin/metrics";
import type { LivePayload } from "@/app/api/admin/live/route";
import { SEED_BUCKETS } from "@/lib/admin/contracts";
import type { Deployments } from "@/lib/admin/deployments";
import { useDeployments } from "../useDeployments";
import { castCommand, safeBatchJson, validateIntent, type TxIntent } from "@/lib/admin/tx";
import { currentWordUsd, fmtUsd, fmtWordCompact, isAddress, shortAddr, usdToWordWei, WEI } from "@/lib/admin/format";
import { AdminCard, Banner, CopyButton, ErrorState, Field, KeyVal, MetricCard, SectionLabel, Select, Spinner, TextField, useFetch } from "../ui";
import { Coins, Info, Trophy, Wallet, Warning } from "../icons";
import { ExecuteButton } from "../ExecuteButton";
import { NETWORK } from "@/lib/onchain/network";
import { TIERS } from "@/lib/economy";

export function TreasuryTab() {
  const { data, loading, error, reload } = useFetch<PulsePayload>("/api/admin/pulse");
  const live = useFetch<LivePayload>("/api/admin/live").data;
  const d = useDeployments();

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState msg={error} onRetry={reload} />;
  const h = data?.headline;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Wallet weight="bold" size={18} />
        <h2 className="font-display text-lg font-extrabold">Treasury &amp; Pools</h2>
      </div>

      {live?.live && live.buckets && (
        <section>
          <SectionLabel>Bucket levels · live on {live.network?.name}</SectionLabel>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {(
              [
                ["Rewards Pool", live.buckets.pool, "funds UPPERCASE yield"],
                ["Jackpot", live.buckets.jackpot, "self-funded from fees"],
                ["Bounty Pool", live.buckets.bounty, "the weekly bounty"],
                ["Treasury", live.treasury?.word ?? null, "the treasury wallet’s $WORD"],
              ] as const
            ).map(([label, word, sub]) => (
              <MetricCard
                key={label}
                icon={<Coins weight="bold" size={14} />}
                label={label}
                value={word == null ? "–" : `${fmtWordCompact(word)} $WORD`}
                sub={word == null ? sub : `${sub} · ≈ ${fmtUsd(word * currentWordUsd())}`}
              />
            ))}
          </div>
        </section>
      )}

      {/* Claim fees by tier (decisions.md #60), from Words' ClaimFeePaid events. Null on a Words
          without the ladder: then nothing is shown, never a row of zeros. */}
      {live?.live && live.claimRevenue && (
        <section>
          <SectionLabel>Claim fees by rarity · live on {live.network?.name}</SectionLabel>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
            {[...TIERS.map((t) => [t.name, live.claimRevenue!.byTier[t.name]] as const), ["All tiers", { claims: live.claimRevenue.claims, word: live.claimRevenue.word }] as const].map(
              ([label, r]) => (
                <MetricCard
                  key={label}
                  icon={<Coins weight="bold" size={14} />}
                  label={label}
                  value={`${fmtWordCompact(r.word)} $WORD`}
                  sub={`${r.claims.toLocaleString("en-US")} claim${r.claims === 1 ? "" : "s"} · ≈ ${fmtUsd(r.word * currentWordUsd())}`}
                />
              ),
            )}
          </div>
        </section>
      )}

      <section>
        <SectionLabel>Bucket levels · projection (economy sim)</SectionLabel>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <MetricCard icon={<Coins weight="bold" size={14} />} label="Rewards Pool" tone="accent" value={h ? fmtUsd(h.pool) : "—"} sub="funds UPPERCASE yield" series={data?.series.pool} />
          <MetricCard icon={<Trophy weight="bold" size={14} />} label="Jackpot" tone="warning" value={h ? fmtUsd(h.jackpot) : "—"} sub="self-funded from fees" series={data?.series.jackpot} />
          <MetricCard icon={<Coins weight="bold" size={14} />} label="Bounty Pool" value={h ? fmtUsd(h.bountyPool) : "—"} sub="the weekly bounty, at the end of the run" series={data?.series.bounty} />
          <MetricCard icon={<Wallet weight="bold" size={14} />} label="Treasury (cum.)" value={h ? fmtUsd(h.treasury) : "—"} sub="leaves to the owner wallet per fee" series={data?.series.treasury} />
        </div>
      </section>

      <FundingCard deployments={d} />

      <AdminCard title="Where the treasury balance lives">
        <p className="text-sm text-ink/70">
          There&apos;s no treasury &quot;withdraw&quot; — the treasury share of every fee is forwarded straight to the
          treasury address — the owner wallet (<span className="font-mono text-xs">{shortAddr(d?.roles.treasury)}</span>) the moment
          it&apos;s routed. So the treasury balance is simply that wallet&apos;s $WORD. Snacks are 100% burned. A
          marketplace&apos;s royalty (the EIP-2981 signal on Letters and Words) is paid to the treasury wallet by the
          marketplace; the word-sale fee and the Shop&apos;s swapped share route as ROYALTY, 100% to the Rewards Pool.
        </p>
      </AdminCard>
    </div>
  );
}

function FundingCard({ deployments }: { deployments: Deployments | null }) {
  const [bucket, setBucket] = useState(String(SEED_BUCKETS[0].id));
  const [usd, setUsd] = useState("100");
  const [wei, setWei] = useState(usdToWordWei(100));
  // The amount follows the dollar target at the LIVE peg: the form can open before the price feed
  // answers (the fixed fallback), so fill it again ONCE when the live price first lands, unless wei
  // was typed. Never on the feed's later refreshes: the seed must not move while it is checked.
  const [weiTyped, setWeiTyped] = useState(false);
  const hasLive = liveWordPrice() !== null;
  useEffect(() => {
    const n = Number(usd);
    if (hasLive && !weiTyped && Number.isFinite(n) && n > 0 && n <= 1e9) setWei(usdToWordWei(n));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLive]);

  const feeRouter = deployments?.contracts.feeRouter ?? null;
  const wordToken = deployments?.wordToken ?? null;
  const bucketDef = SEED_BUCKETS.find((b) => String(b.id) === bucket)!;
  const wordAmount = useMemo(() => (wei && /^\d+$/.test(wei) ? Number(BigInt(wei) / WEI) : 0), [wei]);

  const intents: TxIntent[] = [
    {
      contractKey: "word",
      contractName: "$WORD",
      address: wordToken,
      signature: "approve(address,uint256)",
      fn: "approve",
      args: [
        { name: "spender", type: "address", value: feeRouter ?? "" },
        { name: "amount", type: "uint256", value: wei },
      ],
    },
    {
      contractKey: "feeRouter",
      contractName: "FeeRouter",
      address: feeRouter,
      signature: "seed(uint8,uint256)",
      fn: "seed",
      args: [
        { name: "bucket", type: "uint8", value: bucket },
        { name: "amount", type: "uint256", value: wei },
      ],
    },
  ];

  const usdNum = Number(usd);
  const usdInvalid = usd.trim() !== "" && (!Number.isFinite(usdNum) || usdNum <= 0 || usdNum > 1e9);
  const onUsd = (v: string) => {
    setUsd(v);
    const n = Number(v);
    if (Number.isFinite(n) && n > 0 && n <= 1e9) {
      setWei(usdToWordWei(n));
      setWeiTyped(false);
    }
  };

  // Gate the rendered transactions exactly like TxOutput: a missing/empty FeeRouter or $WORD
  // address, or a bad amount, must not produce a copy-paste cast / Safe batch that looks ready.
  const fundErrs = [...new Set([...validateIntent(intents[0]), ...validateIntent(intents[1])])];
  const addrsOk = isAddress(feeRouter ?? "") && isAddress(wordToken ?? "");
  const ready = fundErrs.length === 0 && addrsOk;

  return (
    <AdminCard title="Add $WORD to a reward pool">
      <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
        <span className="text-xs">
          Owner action. Two transactions: <strong>approve</strong> the FeeRouter to pull your $WORD, then{" "}
          <strong>seed</strong> the bucket. Send them from the owner wallet: one batch where the wallet can, else one after the other.
        </span>
      </Banner>

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field label="Bucket">
          <Select value={bucket} onChange={setBucket} options={SEED_BUCKETS.map((b) => ({ value: String(b.id), label: b.label }))} />
        </Field>
        <Field label="Amount (USD target)" hint="re-pegs to $WORD">
          <TextField type="number" value={usd} onChange={(e) => onUsd(e.target.value)} invalid={usdInvalid} />
        </Field>
        <Field label="$WORD (wei)" hint={`≈ ${fmtWordCompact(wordAmount)} $WORD`}>
          <TextField
            value={wei}
            onChange={(e) => {
              setWei(e.target.value);
              setWeiTyped(true);
            }}
          />
        </Field>
      </div>
      <p className="mt-1 text-[11px] text-ink/45">
        Seeding <strong>{bucketDef.label}</strong> — {bucketDef.desc}. ≈ {fmtWordCompact(wordAmount)} $WORD (from the amount above).
      </p>

      {ready ? (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink/45">cast (2 steps)</span>
            <CopyButton small label="Copy Safe batch (optional)" text={safeBatchJson(intents, { name: `Seed ${bucketDef.label} with $WORD` }, deployments?.chainId ?? NETWORK.id)} />
          </div>
          <pre className="overflow-x-auto rounded-xl border-2 border-ink bg-ink/[0.04] p-2.5 font-mono text-[11px] leading-relaxed text-ink/85">
            {`# 1 · approve\n${castCommand(intents[0])}\n\n# 2 · seed ${bucketDef.label}\n${castCommand(intents[1])}`}
          </pre>
        </div>
      ) : (
        <div className="mt-3">
          <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
            {!addrsOk
              ? "Set valid FeeRouter and $WORD token addresses in Deployments to build the funding transactions."
              : fundErrs.join(" · ")}
          </Banner>
        </div>
      )}

      <div className="mt-3">
        <ExecuteButton intents={intents} ready={ready} confirmPhrase="seed" label="Approve and seed in wallet" />
      </div>
    </AdminCard>
  );
}
