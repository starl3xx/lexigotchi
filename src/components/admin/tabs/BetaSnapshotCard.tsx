"use client";
/**
 * Admin Players-tab panel for the Road to Opening Night (Dec 22) Holidays 2026 beta campaign.
 * Shows live per-step funnel counts, triggers a full Sepolia backfill for retroactive credit,
 * and exports deduplicated `Cosmetics.mintGift(address[], 1001)` batches (1 per verified profile).
 */
import { useState } from "react";
import { BETA_REWARD_NAME, BETA_REWARD_TOKEN_ID, BETA_SNAPSHOT_LABEL, MAINNET_LAUNCH_LABEL } from "@/lib/betaCampaign";
import type { BetaSnapshotPayload } from "@/lib/db/betaCampaign";
import { fmtNum, shortAddr } from "@/lib/admin/format";
import { useAdminApi } from "../useAdminApi";
import { AdminCard, Banner, RefreshButton, SectionLabel } from "../ui";
import { Check, Copy, Warning } from "../icons";

const STEP_LABELS: { key: keyof BetaSnapshotPayload["totals"]["byStep"]; label: string }[] = [
  { key: "verify", label: "1. Verified profile" },
  { key: "pack", label: "2. Opened a pack" },
  { key: "roll", label: "3. Rolled a letter" },
  { key: "word", label: "4. Spelled & woke word" },
  { key: "room", label: "5. Market / Shop / Press" },
  { key: "share", label: "6. Shared a card" },
  { key: "reach", label: "7. Reminders / Telegram" },
];

export function BetaSnapshotCard({ showTeam }: { showTeam: boolean }) {
  const api = useAdminApi<BetaSnapshotPayload>("/api/admin/beta-snapshot");
  const [backfilling, setBackfilling] = useState(false);
  const [backfillMsg, setBackfillMsg] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const data = api.data;
  if (api.refusal || (!data && !api.loading)) return null;

  const visibleRows = (data?.rows ?? []).filter((r) => showTeam || !r.operator);

  const runBackfill = async () => {
    setBackfilling(true);
    setBackfillMsg(null);
    const res = await api.send<BetaSnapshotPayload & { backfilled?: number }>("/api/admin/beta-snapshot", { backfill: true });
    setBackfilling(false);
    if (!res.ok) {
      setBackfillMsg(`Backfill failed: ${res.error}`);
      return;
    }
    setBackfillMsg(`Scanned ${res.backfilled ?? 0} profiles. ${res.totals.completed} qualified so far.`);
    api.reload(true);
  };

  const copyBatch = async (addrs: string[], idx: number) => {
    const formatted = `[${addrs.join(",")}]`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((cur) => (cur === idx ? null : cur)), 2000);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionLabel>
          Opening Night ({MAINNET_LAUNCH_LABEL}) · {BETA_REWARD_NAME} Snapshot (Token #{BETA_REWARD_TOKEN_ID})
        </SectionLabel>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={backfilling || !data?.tableReady}
            onClick={() => void runBackfill()}
            className="rounded-lg border-2 border-ink bg-gold px-2.5 py-1 text-xs font-extrabold text-ink disabled:opacity-50"
          >
            {backfilling ? "Backfilling…" : "Backfill Sepolia players"}
          </button>
          <RefreshButton onClick={() => api.reload(true)} loading={api.loading} />
        </div>
      </div>

      {data && !data.tableReady ? (
        <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
          Apply migration 0028 (<code>npm run db:migrate</code>) to persist beta checklist progress and generate the Dec 21 snapshot.
        </Banner>
      ) : data ? (
        <AdminCard className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-sm">
              <strong className="font-display text-lg font-extrabold">{fmtNum(data.totals.completed)}</strong>{" "}
              <span className="text-ink/70">
                qualified profiles (out of {fmtNum(data.totals.started)} tracked, team excluded) · Cutoff {BETA_SNAPSHOT_LABEL}
              </span>
            </div>
            {backfillMsg && <span className="text-xs font-medium text-teal-ink">{backfillMsg}</span>}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {STEP_LABELS.map((s) => (
              <div key={s.key} className="rounded-xl border border-ink/15 bg-paper px-2.5 py-2">
                <div className="fig text-lg font-extrabold">{fmtNum(data.totals.byStep[s.key])}</div>
                <div className="text-[11px] leading-tight text-ink/70">{s.label}</div>
              </div>
            ))}
          </div>

          {data.batches.length > 0 && (
            <div className="space-y-2 border-t border-ink/10 pt-3">
              <p className="text-xs font-medium text-ink/70">
                Ready for <code>Cosmetics.mintGift(address[], {data.tokenId})</code> ({fmtNum(data.recipients.length)} deduplicated mainnet wallets):
              </p>
              <div className="flex flex-wrap gap-2">
                {data.batches.map((batch, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => void copyBatch(batch, i)}
                    className="inline-flex items-center gap-1.5 rounded-lg border-2 border-ink bg-paper px-2.5 py-1 text-xs font-medium text-ink hover:bg-wash-gold"
                  >
                    {copiedIdx === i ? <Check size={13} weight="bold" /> : <Copy size={13} weight="bold" />}
                    {copiedIdx === i
                      ? `Copied batch ${i + 1}`
                      : `Copy batch ${i + 1} (${batch.length} wallet${batch.length === 1 ? "" : "s"})`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {visibleRows.length > 0 && (
            <div className="max-h-60 overflow-y-auto border-t border-ink/10 pt-2">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-ink/10 text-ink/60">
                    <th className="py-1.5 pr-3">Profile / Mainnet Wallet</th>
                    <th className="py-1.5 pr-3">Steps</th>
                    <th className="py-1.5 pr-3">Identity</th>
                    <th className="py-1.5 pr-3">Room</th>
                    <th className="py-1.5 pr-3">Share</th>
                    <th className="py-1.5">Reach</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/5">
                  {visibleRows.slice(0, 50).map((r) => (
                    <tr key={r.account}>
                      <td className="py-1.5 pr-3 font-mono">
                        {shortAddr(r.payoutWallet)}
                        {r.operator && <span className="ml-1.5 rounded bg-ink/10 px-1 py-0.5 font-sans text-[10px]">team</span>}
                      </td>
                      <td className={`py-1.5 pr-3 font-medium ${r.complete ? "text-teal-ink" : "text-ink/70"}`}>
                        {r.doneCount}/7{r.complete ? " ✓" : ""}
                      </td>
                      <td className="py-1.5 pr-3 text-ink/70">{r.verifiedVia ?? "–"}</td>
                      <td className="py-1.5 pr-3 text-ink/70">{r.triedRoomVia ?? "–"}</td>
                      <td className="py-1.5 pr-3 text-ink/70">{r.sharedVia ?? "–"}</td>
                      <td className="py-1.5 text-ink/70">{r.reachVia ?? "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      ) : null}
    </section>
  );
}
