"use client";
/**
 * Finances — operator administrative upkeep & costs vs. real Base mainnet revenue:
 * - `$WORD` Clanker v4 swap fees (live from Base mainnet: claimed + uncollected WETH and $WORD)
 * - Eventual Base mainnet USDC Shop studio share (`Purchased.toStudio`; never testnet MockUSDC)
 * - Manually logged revenue (realized Clanker claims at exact USD, sponsors, collabs, other)
 *
 * Persisted privately in Postgres `app_values` (`admin.finances.ledger`) behind the server admin
 * gate (`/api/admin/finances`, `no-store`). Never imports server module values or the word list.
 * Every timestamp is formatted on the device's own clock (`../time`).
 */
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AdminFinancesPayload } from "@/app/api/admin/finances/route";
import { useAppTheme } from "@/lib/theme";
import { fmtWordCompact, shortAddr } from "@/lib/admin/format";
import { fmtUsdc } from "@/lib/shop/rules";
import {
  CLANKER_PNL_MODES,
  CLANKER_PNL_MODE_LABEL,
  COST_CADENCES,
  COST_CADENCE_LABEL,
  COST_CATEGORIES,
  COST_CATEGORY_LABEL,
  COST_PRESETS,
  REVENUE_SOURCES,
  REVENUE_SOURCE_LABEL,
  WORD_CLANKER_FALLBACK_CONFIG,
  buildMonthlyBreakdown,
  checkFinancesLedger,
  costItemStatus,
  fmtMoney,
  fmtWeth,
  itemAccruedCostUsd,
  itemMonthlyBurnUsd,
  nextRestartDateYmd,
  summarizeFinances,
  type ClankerBaseline,
  type ClankerPnlMode,
  type CostCadence,
  type CostCategory,
  type CostItem,
  type FinancesLedger,
  type RevenueEntry,
  type RevenueSource,
} from "@/lib/admin/finances";
import { useAdminApi } from "../useAdminApi";
import { GatedState } from "../GatedState";
import {
  AdminCard,
  Banner,
  CopyButton,
  ErrorState,
  Field,
  KeyVal,
  MetricCard,
  RefreshButton,
  SectionLabel,
  Select,
  Spinner,
  StatusBadge,
  TextField,
} from "../ui";
import {
  CaretDown,
  CaretRight,
  Coins,
  CurrencyDollar,
  Info,
  PencilSimple,
  Plus,
  Storefront,
  Trash,
  TrendUp,
  Warning,
} from "../icons";
import { dateValueOf, when, zoneName } from "../time";

const ROUTE = "/api/admin/finances";
const CLANKER_TOKEN_PAGE = "https://www.clanker.world/clanker/0x304e649e69979298BD1AEE63e175ADf07885fb4b";
const BASE_TX_EXPLORER = "https://basescan.org/tx/";

const BTN =
  "inline-flex items-center gap-1.5 rounded-xl border-[3px] border-ink bg-paper px-3 py-1.5 text-xs font-extrabold shadow-[2px_2px_0_#1b1714] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-40";
const BTN_PRIMARY =
  "inline-flex items-center gap-1.5 rounded-xl border-[3px] border-ink bg-candy px-3 py-1.5 text-xs font-extrabold text-paper shadow-[2px_2px_0_#1b1714] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-40";
const PILL =
  "rounded-lg border-2 border-ink px-2.5 py-1 text-[11px] font-bold transition-colors";

/** Clanker's figures are kept for a minute; past this, its API didn't answer and they are old ones. */
const CLANKER_OLD_MS = 2 * 60_000;

type CostFilter = "all" | "active" | "scheduled" | "ended" | "one-time";

function makeEntryId(prefix: string, name: string, taken: ReadonlySet<string>): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 28) || prefix;
  if (!taken.has(slug)) return slug;
  let n = 2;
  while (taken.has(`${slug}-${n}`)) n++;
  return `${slug}-${n}`;
}

interface CostDraft {
  editingId: string | null;
  name: string;
  category: CostCategory;
  cadence: CostCadence;
  amountUsd: string;
  startDate: string;
  endDate: string;
  notes: string;
}

interface RevenueDraft {
  label: string;
  source: RevenueSource;
  amountUsd: string;
  date: string;
  notes: string;
}

function emptyCostDraft(today: string): CostDraft {
  return {
    editingId: null,
    name: "",
    category: "infra",
    cadence: "monthly",
    amountUsd: "",
    startDate: today,
    endDate: "",
    notes: "",
  };
}

function emptyRevenueDraft(today: string): RevenueDraft {
  return {
    label: "",
    source: "clanker",
    amountUsd: "",
    date: today,
    notes: "",
  };
}

export function FinancesTab() {
  const api = useAdminApi<AdminFinancesPayload>(ROUTE);
  const { isNight } = useAppTheme();
  const [savedPayload, setSavedPayload] = useState<AdminFinancesPayload | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [saveOk, setSaveOk] = useState<string | null>(null);

  const today = dateValueOf(Date.now());
  const [costFilter, setCostFilter] = useState<CostFilter>("all");
  const [costDraft, setCostDraft] = useState<CostDraft | null>(null);
  const [revDraft, setRevDraft] = useState<RevenueDraft | null>(null);
  const [showPayments, setShowPayments] = useState(false);
  const [showRecipients, setShowRecipients] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");

  const data =
    savedPayload && (!api.data || savedPayload.fetchedAt >= api.data.fetchedAt)
      ? savedPayload
      : api.data;

  const summary = useMemo(() => {
    if (!data) return null;
    return summarizeFinances(data.ledger, data.clanker, data.shop, data.prices, today);
  }, [data, today]);

  const monthly = useMemo(() => {
    if (!data) return [];
    return buildMonthlyBreakdown(data.ledger, today, 6);
  }, [data, today]);

  if (api.refusal) {
    return (
      <GatedState
        refusal={api.refusal}
        canSignIn={api.canSignIn}
        signIn={api.signIn}
        signingIn={api.signingIn}
        signInError={api.signInError}
        address={api.address}
      />
    );
  }
  if (api.loading && !data) return <Spinner />;
  if (api.error && !data) return <ErrorState msg={api.error} onRetry={() => api.reload()} />;
  if (!data || !summary) return null;

  const saveLedger = async (next: FinancesLedger, note: string): Promise<boolean> => {
    setSaving(true);
    setSaveErr(null);
    setSaveOk(null);
    const res = await api.send<AdminFinancesPayload>(ROUTE, { ledger: next, rev: data.rev });
    setSaving(false);
    if ("ok" in res && res.ok) {
      setSavedPayload(res);
      api.clearError(); // the save's answer carries fresh figures: an earlier failed refresh is over
      setSaveOk(note);
      return true;
    }
    const err = res as { detail?: string; errors?: string[]; error?: string };
    setSaveErr(err.detail ?? err.errors?.join(" · ") ?? err.error ?? "Couldn’t save finances ledger.");
    return false;
  };

  const snapshotCurrentBaseline = (): ClankerBaseline | null => {
    if (!data.clanker) return null;
    return {
      asOf: today,
      weth: data.clanker.claimed.activeRecipientsWeth + data.clanker.uncollected.totalWeth,
    };
  };

  const onModeChange = (mode: string) => {
    const nextMode = mode as ClankerPnlMode;
    if (nextMode === data.ledger.clankerMode) return;
    const nextBaseline =
      nextMode === "since-baseline" && !data.ledger.clankerBaseline
        ? snapshotCurrentBaseline()
        : data.ledger.clankerBaseline;
    void saveLedger(
      { ...data.ledger, clankerMode: nextMode, clankerBaseline: nextBaseline },
      "Updated Clanker P&L mode.",
    );
  };

  const resetBaselineToNow = () => {
    const snap = snapshotCurrentBaseline();
    if (!snap) return void setSaveErr("Can’t snapshot baseline while Clanker’s API is unread.");
    void saveLedger(
      { ...data.ledger, clankerMode: "since-baseline", clankerBaseline: snap },
      `Reset Clanker baseline to current totals (${today}). Prior fees are excluded from P&L.`,
    );
  };

  const submitImportJson = async () => {
    setSaveErr(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(importText);
    } catch {
      return void setSaveErr("Invalid JSON: paste a complete exported finances ledger object.");
    }
    const checked = checkFinancesLedger(parsed);
    if (!checked.ok) return void setSaveErr(checked.errors.join(" · "));
    const ok = await saveLedger(checked.ledger, `Imported ledger (${checked.ledger.costs.length} costs, ${checked.ledger.manualRevenue.length} manual revenue).`);
    if (ok) {
      setShowImport(false);
      setImportText("");
      setCostDraft(null);
      setRevDraft(null);
    }
  };

  const openPreset = (preset: (typeof COST_PRESETS)[number]) => {
    setSaveErr(null);
    setCostDraft({
      editingId: null,
      name: preset.name,
      category: preset.category,
      cadence: preset.cadence,
      amountUsd: preset.suggestedUsd !== undefined ? String(preset.suggestedUsd) : "",
      startDate: today,
      endDate: "",
      notes: preset.notes,
    });
  };

  const startEditCost = (item: CostItem) => {
    setSaveErr(null);
    setCostDraft({
      editingId: item.id,
      name: item.name,
      category: item.category,
      cadence: item.cadence,
      amountUsd: String(item.amountUsd),
      startDate: item.startDate,
      endDate: item.endDate ?? "",
      notes: item.notes,
    });
  };

  const submitCost = async () => {
    if (!costDraft) return;
    const name = costDraft.name.trim();
    const amount = Number(costDraft.amountUsd);
    if (!name) return void setSaveErr("Cost item needs a name.");
    if (!Number.isFinite(amount) || amount < 0) return void setSaveErr("Enter a valid non-negative USD amount.");
    if (!costDraft.startDate) return void setSaveErr("Pick a start date.");
    if (costDraft.cadence !== "one-time" && costDraft.endDate && costDraft.endDate < costDraft.startDate) {
      return void setSaveErr("End date cannot be earlier than start date.");
    }

    const taken = new Set(data.ledger.costs.map((c) => c.id));
    const existing = costDraft.editingId ? data.ledger.costs.find((c) => c.id === costDraft.editingId) : null;
    const nextEndDate = costDraft.cadence === "one-time" || !costDraft.endDate ? null : costDraft.endDate;
    const nextItem: CostItem = {
      id: existing ? existing.id : makeEntryId("cost", name, taken),
      name,
      category: costDraft.category,
      cadence: costDraft.cadence,
      amountUsd: Math.round(amount * 100) / 100,
      startDate: costDraft.startDate,
      endDate: nextEndDate,
      notes: costDraft.notes.trim(),
    };

    const nextCosts = existing
      ? data.ledger.costs.map((c) => (c.id === existing.id ? nextItem : c))
      : [...data.ledger.costs, nextItem];

    const ok = await saveLedger(
      { ...data.ledger, costs: nextCosts },
      existing ? `Updated “${name}”.` : `Added “${name}”.`,
    );
    if (ok) setCostDraft(null);
  };

  const endCostToday = (item: CostItem) => {
    if (costDraft?.editingId === item.id) setCostDraft(null);
    const nextCosts = data.ledger.costs.map((c) => (c.id === item.id ? { ...c, endDate: today } : c));
    void saveLedger({ ...data.ledger, costs: nextCosts }, `Ended “${item.name}” on ${today}.`);
  };

  const undoEndToday = (item: CostItem) => {
    if (costDraft?.editingId === item.id) setCostDraft(null);
    const nextCosts = data.ledger.costs.map((c) => (c.id === item.id ? { ...c, endDate: null } : c));
    void saveLedger({ ...data.ledger, costs: nextCosts }, `Restored “${item.name}” to ongoing.`);
  };

  const restartCostDraft = (item: CostItem) => {
    setSaveErr(null);
    setCostDraft({
      editingId: null,
      name: item.name,
      category: item.category,
      cadence: item.cadence,
      amountUsd: String(item.amountUsd),
      startDate: nextRestartDateYmd(item, today),
      endDate: "",
      notes: item.notes,
    });
  };

  const deleteCost = (item: CostItem) => {
    const nextCosts = data.ledger.costs.filter((c) => c.id !== item.id);
    void saveLedger({ ...data.ledger, costs: nextCosts }, `Removed “${item.name}”.`);
  };

  const submitRevenue = async () => {
    if (!revDraft) return;
    const label = revDraft.label.trim();
    const amount = Number(revDraft.amountUsd);
    if (!label) return void setSaveErr("Revenue entry needs a label.");
    if (!Number.isFinite(amount) || amount < 0) return void setSaveErr("Enter a valid non-negative USD amount.");
    if (!revDraft.date) return void setSaveErr("Pick a date.");

    const taken = new Set(data.ledger.manualRevenue.map((r) => r.id));
    const entry: RevenueEntry = {
      id: makeEntryId("rev", label, taken),
      label,
      source: revDraft.source,
      amountUsd: Math.round(amount * 100) / 100,
      date: revDraft.date,
      notes: revDraft.notes.trim(),
    };
    const nextRev = [entry, ...data.ledger.manualRevenue].sort((a, b) => b.date.localeCompare(a.date));
    const ok = await saveLedger({ ...data.ledger, manualRevenue: nextRev }, `Logged “${label}”.`);
    if (ok) setRevDraft(null);
  };

  const deleteRevenue = (entry: RevenueEntry) => {
    const nextRev = data.ledger.manualRevenue.filter((r) => r.id !== entry.id);
    void saveLedger({ ...data.ledger, manualRevenue: nextRev }, `Removed “${entry.label}”.`);
  };

  const filteredCosts = data.ledger.costs.filter((c) => {
    if (costFilter === "all") return true;
    return costItemStatus(c, today) === costFilter;
  });

  const clanker = data.clanker;
  const clankerOld = clanker?.readAt !== undefined && data.fetchedAt - clanker.readAt > CLANKER_OLD_MS;
  const cfg = clanker?.feeConfig;
  const shop = data.shop;
  const ink = isNight ? "#f6efe0" : "#1b1714";
  const tipStyle = {
    backgroundColor: isNight ? "#1d2f3d" : "#fbf4e3",
    border: `2px solid ${isNight ? "#3d5669" : "#1b1714"}`,
    borderRadius: 6,
    fontSize: 12,
    color: ink,
  };

  const pnlTone = summary.netPnlUsd === null ? "warning" : summary.netPnlUsd >= 0 ? "accent" : "error";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CurrencyDollar weight="bold" size={18} />
          <h2 className="font-display text-lg font-extrabold">Finances</h2>
          <span className="text-xs text-ink/50">Operating upkeep vs. Base mainnet revenue</span>
        </div>
        <div className="flex items-center gap-2">
          {/* Two times, each named: the refresh moves the first; only saving a cost or an entry moves the second. */}
          <div className="text-right text-[11px] text-ink/45">
            <div aria-live="polite">{api.loading ? "Refreshing…" : `Live figures as of ${when(data.fetchedAt)}`}</div>
            {data.saved && <div>Costs last edited {when(data.saved.at)}</div>}
          </div>
          {/* `data` is whichever answer is newer, so a save just made stays on screen if this fails. It waits
              for a save in flight, whose answer would clear this refresh's failure. */}
          <RefreshButton onClick={() => api.reload(true)} loading={api.loading} disabled={saving} />
        </div>
      </div>

      {api.error && !api.loading && (
        <Banner tone="error" icon={<Warning weight="bold" size={14} />}>
          <span className="text-xs">
            The refresh didn’t work ({api.error}). These are still the figures from {when(data.fetchedAt)}.
          </span>
        </Banner>
      )}
      {clankerOld && (
        <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
          <span className="text-xs">Clanker didn’t answer, so its fees are from {when(clanker?.readAt)}. Refresh to try again.</span>
        </Banner>
      )}

      {data.ready !== true && (
        <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
          {data.ready === "no_table"
            ? "The settings table isn’t on this database yet (migration 0026). Viewing the starter ledger read-only."
            : "Couldn’t read the saved ledger from Postgres. Refresh before making edits."}
        </Banner>
      )}

      {data.isStarter && data.ready === true && (
        <Banner tone="accent" icon={<Info weight="bold" size={14} />}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs">
              Starter ledger loaded with <strong>X Premium (@lexigotchi) at $32.10/mo</strong> ($30 + $2.10 tax). Save it once or add your other recurring costs to persist in Postgres.
            </span>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveLedger(data.ledger, "Saved starter finances ledger.")}
              className={BTN_PRIMARY}
            >
              {saving ? "Saving…" : "Save starter ledger"}
            </button>
          </div>
        </Banner>
      )}

      {saveErr && (
        <Banner tone="error" icon={<Warning weight="bold" size={14} />}>
          <span className="text-xs">{saveErr}</span>
        </Banner>
      )}
      {saveOk && (
        <Banner tone="accent" icon={<Info weight="bold" size={14} />}>
          <span className="text-xs">{saveOk}</span>
        </Banner>
      )}

      {/* Headline P&L strip */}
      <section>
        <SectionLabel>Overview · real USD only (Base mainnet)</SectionLabel>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricCard
            icon={<CurrencyDollar weight="bold" size={14} />}
            label="Monthly upkeep"
            tone={summary.monthlyBurnUsd > 0 ? "warning" : "ok"}
            value={`${fmtMoney(summary.monthlyBurnUsd)}/mo`}
            sub={`${fmtMoney(summary.annualizedBurnUsd)}/yr · ${data.ledger.costs.filter((c) => itemMonthlyBurnUsd(c, today) > 0).length} active recurring`}
          />
          <MetricCard
            icon={<Coins weight="bold" size={14} />}
            label="Costs to date"
            value={fmtMoney(summary.totalCostsToDateUsd)}
            sub={`${fmtMoney(summary.recurringCostsToDateUsd)} recurring · ${fmtMoney(summary.oneTimeCostsToDateUsd)} one-time`}
          />
          <MetricCard
            icon={<TrendUp weight="bold" size={14} />}
            label="Revenue to date"
            tone={summary.totalRevenueUsd === null ? "warning" : "accent"}
            value={fmtMoney(summary.totalRevenueUsd)}
            sub={
              summary.totalRevenueUsd === null
                ? "waiting on an unreadable live data source"
                : `Clanker ${fmtMoney(summary.clanker.countedUsd)} · Shop ${fmtMoney(summary.shopRevenueUsd)}${summary.otherRevenueUsd > 0 ? ` · Other ${fmtMoney(summary.otherRevenueUsd)}` : ""}`
            }
          />
          <MetricCard
            icon={<CurrencyDollar weight="bold" size={14} />}
            label="Net P&L"
            tone={pnlTone}
            value={fmtMoney(summary.netPnlUsd, true)}
            sub={
              summary.netPnlUsd === null
                ? "unavailable while a live data source is unread"
                : summary.netPnlUsd >= 0
                  ? "revenue covers accrued upkeep"
                  : `${fmtMoney(Math.abs(summary.netPnlUsd))} to break even`
            }
          />
        </div>
      </section>

      {/* Break-even & runway */}
      <AdminCard title="Break-even & coverage">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border-2 border-ink/15 bg-paper p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-ink/45">$WORD volume to cover upkeep</div>
            <div className="mt-1 font-display text-lg font-extrabold tabular-nums">
              {summary.breakEvenDailyWordVolumeUsd !== null ? `${fmtMoney(summary.breakEvenDailyWordVolumeUsd)}/day` : "–"}
            </div>
            <div className="mt-0.5 text-[11px] text-ink/55">
              at {(summary.clanker.baseCreatorFeeRate * 100).toFixed(2)}% base creator cut ({cfg?.creatorSharePct ?? WORD_CLANKER_FALLBACK_CONFIG.creatorSharePct}% of {cfg?.baseFeePct ?? WORD_CLANKER_FALLBACK_CONFIG.baseFeePct}% LP fee)
            </div>
            <div className="mt-1 text-[11px] text-ink/60">
              Live 24h vol: <strong>{fmtMoney(data.prices.wordVolume24hUsd)}</strong>
              {summary.estMonthlyClankerAt24hVolUsd !== null && (
                <> · est. <strong>{fmtMoney(summary.estMonthlyClankerAt24hVolUsd)}/mo</strong></>
              )}
            </div>
          </div>

          <div className="rounded-xl border-2 border-ink/15 bg-paper p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-ink/45">
              {data.ledger.clankerMode === "since-baseline"
                ? "New Clanker fees runway"
                : data.ledger.clankerMode === "manual-only"
                  ? "Logged Clanker runway"
                  : "Uncollected Clanker runway"}
            </div>
            <div className="mt-1 font-display text-lg font-extrabold tabular-nums">
              {summary.uncollectedRunwayMonths !== null
                ? `${summary.uncollectedRunwayMonths} mo`
                : summary.monthlyBurnUsd === 0
                  ? "No active burn"
                  : "–"}
            </div>
            <div className="mt-0.5 text-[11px] text-ink/55">
              {data.ledger.clankerMode === "since-baseline"
                ? `${fmtMoney(summary.clanker.sinceBaselineUsd)} earned since baseline (${data.ledger.clankerBaseline?.asOf ?? "unset"})`
                : data.ledger.clankerMode === "manual-only"
                  ? `${fmtMoney(summary.clanker.manualClankerUsd)} logged claims`
                  : `${fmtMoney(summary.clanker.uncollectedUsd)} claimable right now at live prices`}
            </div>
          </div>

          <div className="rounded-xl border-2 border-ink/15 bg-paper p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-ink/45">Shop sales to cover upkeep</div>
            <div className="mt-1 font-display text-lg font-extrabold tabular-nums">
              {summary.breakEvenShopSalesAt5Usd !== null ? `${summary.breakEvenShopSalesAt5Usd} sales/mo` : "–"}
            </div>
            <div className="mt-0.5 text-[11px] text-ink/55">
              assuming $5 item at {(shop.revenueBps ?? 8000) / 100}% studio share ({fmtMoney(5 * ((shop.revenueBps ?? 8000) / 10_000))} net each)
            </div>
          </div>
        </div>
      </AdminCard>

      {/* Revenue streams */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Clanker $WORD swap fees */}
        <AdminCard
          title="$WORD Clanker swap fees · Base mainnet"
          action={
            <a
              href={CLANKER_TOKEN_PAGE}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border-2 border-ink bg-paper px-2.5 py-1 text-[11px] font-bold active:translate-y-[1px]"
            >
              Clanker ↗
            </a>
          }
        >
          <div className="mb-3 flex flex-wrap gap-1.5 text-[11px]">
            <StatusBadge tone="accent">
              {cfg ? `${cfg.type} · ${cfg.baseFeePct.toFixed(2)}%${cfg.maxFeePct ? `–${cfg.maxFeePct.toFixed(2)}%` : ""}` : "Dynamic · 0.50%–5.00%"}
            </StatusBadge>
            <StatusBadge tone="ok">
              Creator {cfg?.creatorSharePct ?? WORD_CLANKER_FALLBACK_CONFIG.creatorSharePct}% · Clanker {cfg?.protocolFeeSharePct ?? WORD_CLANKER_FALLBACK_CONFIG.protocolFeeSharePct}%
            </StatusBadge>
            <StatusBadge tone="ok">
              Sniper {cfg?.sniperStartPct ?? WORD_CLANKER_FALLBACK_CONFIG.sniperStartPct}% → {cfg?.sniperEndPct ?? WORD_CLANKER_FALLBACK_CONFIG.sniperEndPct}% ({cfg?.sniperDecaySeconds ?? WORD_CLANKER_FALLBACK_CONFIG.sniperDecaySeconds}s)
            </StatusBadge>
          </div>

          <div className="mb-3">
            <Field label="Count toward P&L" hint="saved to ledger">
              <Select
                value={data.ledger.clankerMode}
                onChange={onModeChange}
                options={CLANKER_PNL_MODES.map((m) => ({ value: m, label: CLANKER_PNL_MODE_LABEL[m] }))}
              />
            </Field>
          </div>

          {!clanker ? (
            <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
              Couldn’t reach Clanker’s fee API right now. Showing unknown (–) rather than $0; hit Refresh to retry.
            </Banner>
          ) : (
            <div className="space-y-1">
              {data.ledger.clankerMode === "since-baseline" && (
                <div className="mb-2 rounded-xl border-2 border-teal/40 bg-teal/10 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-ink/60">
                        New WETH fees since baseline ({data.ledger.clankerBaseline?.asOf ?? "unset"}) · counted in P&amp;L
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-extrabold text-teal">
                        {data.ledger.clankerBaseline
                          ? `${fmtWeth(summary.clanker.newWethSinceBaseline)} (${fmtMoney(summary.clanker.sinceBaselineUsd)})`
                          : "No baseline set yet"}
                      </div>
                      <div className="mt-0.5 text-[10px] text-ink/50">
                        Claim-invariant WETH delta; uncollected $WORD fees shown below for reference only.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={saving || data.ready !== true}
                      onClick={resetBaselineToNow}
                      className={BTN}
                    >
                      {data.ledger.clankerBaseline ? "Reset baseline to now" : "Set baseline to now"}
                    </button>
                  </div>
                </div>
              )}
              {data.ledger.clankerMode === "since-baseline" && (
                <div className="pt-1 text-[10px] font-bold uppercase tracking-wider text-ink/45">
                  Lifetime / prior totals (excluded from P&amp;L)
                </div>
              )}
              <KeyVal
                k="Uncollected (ready to claim)"
                v={
                  <span className="text-right">
                    {fmtWeth(clanker.uncollected.totalWeth)} + {fmtWordCompact(clanker.uncollected.totalWord)} $WORD
                    <span className="ml-1.5 text-xs font-medium text-teal">({fmtMoney(summary.clanker.uncollectedUsd)})</span>
                  </span>
                }
              />
              <KeyVal
                k="Claimed · active recipient"
                v={
                  <span>
                    {fmtWeth(clanker.claimed.activeRecipientsWeth)}
                    <span className="ml-1.5 text-xs font-medium text-ink/55">(≈ {fmtMoney(summary.clanker.activeClaimedUsd)})</span>
                  </span>
                }
              />
              <KeyVal
                k={`Claimed · all recipients (${clanker.claimed.claimCount} claims)`}
                v={
                  <span>
                    {fmtWeth(clanker.claimed.totalWeth)}
                    <span className="ml-1.5 text-xs font-medium text-ink/55">(≈ {fmtMoney(summary.clanker.allClaimedUsd)})</span>
                  </span>
                }
              />
              <KeyVal
                k="Live prices used"
                v={
                  <span className="font-mono text-xs">
                    ETH {fmtMoney(data.prices.ethUsd)} ({data.prices.ethSource ?? "–"}) · $WORD{" "}
                    {data.prices.wordUsd !== null ? `$${data.prices.wordUsd.toExponential(2)}` : "–"}
                  </span>
                }
              />

              {/* Expandable recipients */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowRecipients((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-ink/65 hover:text-ink"
                >
                  {showRecipients ? <CaretDown weight="bold" size={12} /> : <CaretRight weight="bold" size={12} />}
                  Fee recipients ({clanker.claimed.byRecipient.length})
                </button>
                {showRecipients && (
                  <div className="mt-2 space-y-1 rounded-xl border-2 border-ink/10 bg-paper p-2.5 text-xs">
                    {clanker.feeConfig.recipients.map((r) => (
                      <div key={`active-${r.address}`} className="flex items-center justify-between gap-2">
                        <span className="font-mono">{shortAddr(r.address)}</span>
                        <span className="font-bold text-teal">
                          Active · {r.bps / 100}% ({r.slots} slot{r.slots === 1 ? "" : "s"})
                        </span>
                      </div>
                    ))}
                    <div className="my-1.5 border-t border-ink/10" />
                    {clanker.claimed.byRecipient.map((r) => (
                      <div key={`claimed-${r.address}`} className="flex items-center justify-between gap-2 text-ink/70">
                        <span className="font-mono">
                          {shortAddr(r.address)} {r.isActive ? "(active)" : "(historical)"}
                        </span>
                        <span className="font-mono font-bold">{fmtWeth(r.weth)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Expandable recent swap fee payments */}
              {clanker.recentPayments.length > 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPayments((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-ink/65 hover:text-ink"
                  >
                    {showPayments ? <CaretDown weight="bold" size={12} /> : <CaretRight weight="bold" size={12} />}
                    Recent swap fee events ({clanker.recentPayments.length})
                  </button>
                  {showPayments && (
                    <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border-2 border-ink/10 bg-paper p-2">
                      <table className="w-full text-left text-[11px]">
                        <thead>
                          <tr className="text-ink/50">
                            <th className="py-1 pr-2">Time ({zoneName()})</th>
                            <th className="py-1 pr-2 text-right">Fee</th>
                            <th className="py-1 text-right">Tx</th>
                          </tr>
                        </thead>
                        <tbody>
                          {clanker.recentPayments.map((p) => (
                            <tr key={`${p.txHash}-${p.time}`} className="border-t border-ink/10">
                              <td className="py-1 pr-2 text-ink/75">{when(p.time)}</td>
                              <td className="py-1 pr-2 text-right font-mono font-bold">
                                {fmtWeth(p.totalFeeWeth)}
                                {data.prices.ethUsd !== null && (
                                  <span className="ml-1 font-normal text-ink/50">
                                    ({fmtMoney(p.totalFeeWeth * data.prices.ethUsd)})
                                  </span>
                                )}
                              </td>
                              <td className="py-1 text-right">
                                <a
                                  href={`${BASE_TX_EXPLORER}${p.txHash}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-mono text-teal underline"
                                >
                                  {shortAddr(p.txHash)}
                                </a>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </AdminCard>

        {/* Mainnet USDC Shop revenue */}
        <AdminCard
          title="USDC Shop sales · Base mainnet"
          action={
            <StatusBadge tone={shop.status === "live" ? "ok" : shop.status === "not_deployed" ? "accent" : "warning"}>
              <Storefront weight="bold" size={12} />
              {shop.status === "live" ? "Live on Base" : shop.status === "not_deployed" ? "Pre-launch" : "Unread"}
            </StatusBadge>
          }
        >
          {shop.status === "not_deployed" ? (
            <div className="space-y-3">
              <KeyVal k="Studio USDC revenue" v="$0.00" />
              <KeyVal k="Shop contract (Base mainnet)" v="Not deployed yet" />
              <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
                <span className="text-xs">
                  Once <code>Shop</code> is deployed on Base mainnet and added to <code>config/deployments.json</code>, every{" "}
                  <code>Purchased</code> event’s studio USDC share flows in here automatically. Base Sepolia test USDC is intentionally excluded from real USD totals.
                </span>
              </Banner>
            </div>
          ) : shop.status === "unread" ? (
            <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
              <span className="text-xs">
                Base mainnet Shop ({shortAddr(shop.shopAddress ?? "")}) couldn’t be read. Showing unknown (–) rather than $0; hit Refresh to retry.
              </span>
            </Banner>
          ) : (
            <div className="space-y-1">
              <KeyVal
                k="Studio USDC revenue"
                v={shop.studioUsdc !== null ? `$${fmtUsdc(BigInt(shop.studioUsdc))}` : "–"}
              />
              <KeyVal
                k="Gross USDC paid"
                v={shop.grossUsdc !== null ? `$${fmtUsdc(BigInt(shop.grossUsdc))}` : "–"}
              />
              <KeyVal k="Completed sales" v={shop.sales !== null ? shop.sales.toLocaleString("en-US") : "–"} />
              <KeyVal
                k="Split"
                v={shop.revenueBps !== null ? `${shop.revenueBps / 100}% studio · ${100 - shop.revenueBps / 100}% Rewards Pool` : "–"}
              />
              <KeyVal k="Revenue wallet" v={shop.revenueWallet ? shortAddr(shop.revenueWallet) : "–"} mono />
              <KeyVal k="Shop contract" v={shop.shopAddress ? shortAddr(shop.shopAddress) : "–"} mono />
            </div>
          )}
        </AdminCard>
      </div>

      {/* Operating Upkeep & Costs Ledger */}
      <AdminCard
        title="Administrative upkeep & costs"
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <CopyButton small label="Export JSON" text={JSON.stringify(data.ledger, null, 2)} />
            <button
              type="button"
              disabled={saving || data.ready !== true}
              onClick={() => {
                setSaveErr(null);
                setShowImport((v) => !v);
              }}
              className={BTN}
            >
              {showImport ? "Close import" : "Import JSON"}
            </button>
            <button
              type="button"
              disabled={saving || data.ready !== true}
              onClick={() => {
                setSaveErr(null);
                setCostDraft(costDraft ? null : emptyCostDraft(today));
              }}
              className={BTN_PRIMARY}
            >
              <Plus weight="bold" size={13} />
              {costDraft ? "Close form" : "Add cost"}
            </button>
          </div>
        }
      >
        {showImport && (
          <div className="mb-4 rounded-2xl border-[3px] border-ink bg-paper p-3.5">
            <div className="mb-1.5 text-xs font-bold text-ink/75">
              Paste a complete finances ledger JSON to replace the saved ledger privately in Postgres:
            </div>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={6}
              placeholder='{"version":1,"clankerMode":"since-baseline","clankerBaseline":...,"costs":[...],"manualRevenue":[]}'
              className="w-full rounded-xl border-[3px] border-ink bg-card p-2.5 font-mono text-xs outline-none"
            />
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                disabled={saving || !importText.trim()}
                onClick={() => void submitImportJson()}
                className={BTN_PRIMARY}
              >
                {saving ? "Saving…" : "Import & save"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowImport(false);
                  setImportText("");
                }}
                className={BTN}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {/* Quick-add presets */}
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink/45">Quick add:</span>
          {COST_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              disabled={saving || data.ready !== true}
              onClick={() => openPreset(p)}
              className="rounded-lg border-2 border-ink/25 bg-paper px-2 py-0.5 text-[11px] font-bold text-ink/75 hover:border-ink hover:text-ink disabled:opacity-40"
            >
              + {p.label}
            </button>
          ))}
        </div>

        {/* Inline add/edit cost form */}
        {costDraft && (
          <div className="mb-4 rounded-2xl border-[3px] border-ink bg-paper p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="font-display text-sm font-extrabold">
                {costDraft.editingId ? "Edit cost item" : "New cost item"}
              </span>
              <button type="button" onClick={() => setCostDraft(null)} className="text-xs font-bold text-ink/50 hover:text-ink">
                Cancel
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Name">
                <TextField
                  value={costDraft.name}
                  onChange={(e) => setCostDraft({ ...costDraft, name: e.target.value })}
                  placeholder="e.g. X Premium (@lexigotchi)"
                />
              </Field>
              <Field label="Category">
                <Select
                  value={costDraft.category}
                  onChange={(v) => setCostDraft({ ...costDraft, category: v as CostCategory })}
                  options={COST_CATEGORIES.map((c) => ({ value: c, label: COST_CATEGORY_LABEL[c] }))}
                />
              </Field>
              <Field label="Cadence">
                <Select
                  value={costDraft.cadence}
                  onChange={(v) => setCostDraft({ ...costDraft, cadence: v as CostCadence })}
                  options={COST_CADENCES.map((c) => ({ value: c, label: COST_CADENCE_LABEL[c] }))}
                />
              </Field>
              <Field label="Amount (USD)" hint={costDraft.cadence === "one-time" ? "total" : `per ${costDraft.cadence === "monthly" ? "month" : "year"}`}>
                <TextField
                  type="number"
                  step="0.01"
                  min="0"
                  value={costDraft.amountUsd}
                  onChange={(e) => setCostDraft({ ...costDraft, amountUsd: e.target.value })}
                  placeholder="30.00"
                />
              </Field>
              <Field label={costDraft.cadence === "one-time" ? "Date" : "Start date"} hint={`your clock (${zoneName()})`}>
                <TextField
                  type="date"
                  value={costDraft.startDate}
                  onChange={(e) => setCostDraft({ ...costDraft, startDate: e.target.value })}
                />
              </Field>
              {costDraft.cadence !== "one-time" && (
                <Field label="End date" hint="optional · blank = ongoing">
                  <TextField
                    type="date"
                    value={costDraft.endDate}
                    onChange={(e) => setCostDraft({ ...costDraft, endDate: e.target.value })}
                  />
                </Field>
              )}
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label="Notes" hint="optional · private to operators">
                  <TextField
                    value={costDraft.notes}
                    onChange={(e) => setCostDraft({ ...costDraft, notes: e.target.value })}
                    placeholder="Plan tier, billing account, or renewal reminder"
                  />
                </Field>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <button type="button" disabled={saving} onClick={() => void submitCost()} className={BTN_PRIMARY}>
                {saving ? "Saving…" : costDraft.editingId ? "Save changes" : "Add cost"}
              </button>
              <button type="button" onClick={() => setCostDraft(null)} className={BTN}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Filter pills */}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {(
            [
              ["all", `All (${data.ledger.costs.length})`],
              ["active", `Active (${data.ledger.costs.filter((c) => costItemStatus(c, today) === "active").length})`],
              ["scheduled", `Scheduled (${data.ledger.costs.filter((c) => costItemStatus(c, today) === "scheduled").length})`],
              ["ended", `Ended (${data.ledger.costs.filter((c) => costItemStatus(c, today) === "ended").length})`],
              ["one-time", `One-time (${data.ledger.costs.filter((c) => costItemStatus(c, today) === "one-time").length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCostFilter(id)}
              className={`${PILL} ${costFilter === id ? "bg-ink text-paper" : "bg-paper text-ink/75"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {filteredCosts.length === 0 ? (
          <p className="py-4 text-center text-sm text-ink/50">No costs match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b-2 border-ink/15 text-[10px] uppercase tracking-wider text-ink/50">
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Rate</th>
                  <th className="py-2 pr-3">Dates</th>
                  <th className="py-2 pr-3 text-right">Monthly eq.</th>
                  <th className="py-2 pr-3 text-right">Accrued</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCosts.map((c) => {
                  const status = costItemStatus(c, today);
                  const monthlyEq = itemMonthlyBurnUsd(c, today);
                  const accrued = itemAccruedCostUsd(c, today);
                  return (
                    <tr key={c.id} className="border-b border-ink/10 last:border-0">
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-ink">{c.name}</div>
                        {c.notes && <div className="text-[11px] text-ink/50">{c.notes}</div>}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="rounded-md border border-ink/25 bg-paper px-1.5 py-0.5 text-[10px] font-bold">
                          {COST_CATEGORY_LABEL[c.category]}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-bold">
                        {fmtMoney(c.amountUsd)}
                        <span className="font-normal text-ink/50">
                          {c.cadence === "monthly" ? "/mo" : c.cadence === "yearly" ? "/yr" : " once"}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-ink/65">
                        {c.startDate}
                        {c.endDate ? ` → ${c.endDate}` : c.cadence !== "one-time" ? " → ongoing" : ""}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono">
                        {c.cadence === "one-time" ? "–" : fmtMoney(monthlyEq)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold">{fmtMoney(accrued)}</td>
                      <td className="py-2.5 pr-3">
                        <StatusBadge
                          tone={
                            status === "active"
                              ? "ok"
                              : status === "scheduled"
                                ? "warning"
                                : status === "ended"
                                  ? "error"
                                  : "accent"
                          }
                        >
                          {status === "active"
                            ? "Active"
                            : status === "scheduled"
                              ? "Scheduled"
                              : status === "ended"
                                ? "Ended"
                                : "One-time"}
                        </StatusBadge>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {status === "active" && (
                            <button
                              type="button"
                              disabled={saving || data.ready !== true}
                              onClick={() => endCostToday(c)}
                              className="rounded-lg border-2 border-ink/25 bg-paper px-2 py-0.5 text-[11px] font-bold text-ink/75 hover:border-ink hover:text-ink disabled:opacity-40"
                            >
                              End
                            </button>
                          )}
                          {status === "ended" && c.endDate === today && (
                            <button
                              type="button"
                              disabled={saving || data.ready !== true}
                              onClick={() => undoEndToday(c)}
                              className="rounded-lg border-2 border-ink/25 bg-paper px-2 py-0.5 text-[11px] font-bold text-teal hover:border-ink disabled:opacity-40"
                            >
                              Undo end
                            </button>
                          )}
                          {status === "ended" && c.endDate !== today && (
                            <button
                              type="button"
                              disabled={saving || data.ready !== true}
                              onClick={() => restartCostDraft(c)}
                              className="rounded-lg border-2 border-ink/25 bg-paper px-2 py-0.5 text-[11px] font-bold text-teal hover:border-ink disabled:opacity-40"
                            >
                              Restart
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={saving || data.ready !== true}
                            onClick={() => startEditCost(c)}
                            aria-label={`Edit ${c.name}`}
                            className="rounded-lg border-2 border-ink/25 bg-paper p-1 text-ink/70 hover:border-ink hover:text-ink disabled:opacity-40"
                          >
                            <PencilSimple weight="bold" size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={saving || data.ready !== true}
                            onClick={() => deleteCost(c)}
                            aria-label={`Delete ${c.name}`}
                            className="rounded-lg border-2 border-ink/25 bg-paper p-1 text-candy/80 hover:border-candy hover:text-candy disabled:opacity-40"
                          >
                            <Trash weight="bold" size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      {/* Manual revenue / realized claims log */}
      <AdminCard
        title="Manual revenue & realized claims log"
        action={
          <button
            type="button"
            disabled={saving || data.ready !== true}
            onClick={() => {
              setSaveErr(null);
              setRevDraft(revDraft ? null : emptyRevenueDraft(today));
            }}
            className={BTN}
          >
            <Plus weight="bold" size={13} />
            {revDraft ? "Close form" : "Log revenue"}
          </button>
        }
      >
        <p className="mb-3 text-xs text-ink/60">
          Optional ledger for realized Clanker claims at exact sale-time USD (used when Clanker P&amp;L mode is{" "}
          <em>Uncollected + logged claims</em> or <em>Logged claims only</em>), sponsor/collab fees, or other offchain revenue.
        </p>

        {revDraft && (
          <div className="mb-4 rounded-2xl border-[3px] border-ink bg-paper p-3.5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Label">
                <TextField
                  value={revDraft.label}
                  onChange={(e) => setRevDraft({ ...revDraft, label: e.target.value })}
                  placeholder="e.g. Dec Clanker fee claim"
                />
              </Field>
              <Field label="Source">
                <Select
                  value={revDraft.source}
                  onChange={(v) => setRevDraft({ ...revDraft, source: v as RevenueSource })}
                  options={REVENUE_SOURCES.map((s) => ({ value: s, label: REVENUE_SOURCE_LABEL[s] }))}
                />
              </Field>
              <Field label="Amount (USD)">
                <TextField
                  type="number"
                  step="0.01"
                  min="0"
                  value={revDraft.amountUsd}
                  onChange={(e) => setRevDraft({ ...revDraft, amountUsd: e.target.value })}
                  placeholder="125.00"
                />
              </Field>
              <Field label="Date" hint={`your clock (${zoneName()})`}>
                <TextField
                  type="date"
                  value={revDraft.date}
                  onChange={(e) => setRevDraft({ ...revDraft, date: e.target.value })}
                />
              </Field>
              <div className="sm:col-span-2 lg:col-span-4">
                <Field label="Notes" hint="optional">
                  <TextField
                    value={revDraft.notes}
                    onChange={(e) => setRevDraft({ ...revDraft, notes: e.target.value })}
                    placeholder="Tx hash, WETH amount sold, or partner note"
                  />
                </Field>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <button type="button" disabled={saving} onClick={() => void submitRevenue()} className={BTN_PRIMARY}>
                {saving ? "Saving…" : "Save entry"}
              </button>
              <button type="button" onClick={() => setRevDraft(null)} className={BTN}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {data.ledger.manualRevenue.length === 0 ? (
          <p className="py-2 text-xs text-ink/45">No manual revenue entries logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b-2 border-ink/15 text-[10px] uppercase tracking-wider text-ink/50">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Label</th>
                  <th className="py-2 pr-3">Source</th>
                  <th className="py-2 pr-3 text-right">Amount</th>
                  <th className="py-2 text-right" />
                </tr>
              </thead>
              <tbody>
                {data.ledger.manualRevenue.map((r) => (
                  <tr key={r.id} className="border-b border-ink/10 last:border-0">
                    <td className="py-2 pr-3 font-mono text-[11px] text-ink/65">{r.date}</td>
                    <td className="py-2 pr-3">
                      <div className="font-bold">{r.label}</div>
                      {r.notes && <div className="text-[11px] text-ink/50">{r.notes}</div>}
                    </td>
                    <td className="py-2 pr-3">
                      <span className="rounded-md border border-ink/25 bg-paper px-1.5 py-0.5 text-[10px] font-bold">
                        {REVENUE_SOURCE_LABEL[r.source]}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-right font-mono font-bold text-teal">{fmtMoney(r.amountUsd)}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        disabled={saving || data.ready !== true}
                        onClick={() => deleteRevenue(r)}
                        aria-label={`Delete ${r.label}`}
                        className="rounded-lg border-2 border-ink/25 bg-paper p-1 text-candy/80 hover:border-candy hover:text-candy disabled:opacity-40"
                      >
                        <Trash weight="bold" size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      {/* Monthly breakdown chart */}
      {monthly.length > 0 && (
        <AdminCard title="Monthly upkeep & logged revenue (last 6 months)">
          <p className="mb-2 text-[11px] text-ink/50">
            Shows scheduled recurring charges and one-time costs by calendar month alongside manually logged revenue entries. Live Clanker and Shop totals appear in the cards above.
          </p>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={monthly} margin={{ top: 6, right: 8, bottom: 4, left: 4 }}>
              <CartesianGrid stroke={ink} strokeOpacity={isNight ? 0.14 : 0.08} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: ink }} stroke={ink} />
              <YAxis tick={{ fontSize: 11, fill: ink }} stroke={ink} tickFormatter={(v) => `$${v}`} width={48} />
              <Tooltip
                formatter={(v: number) => fmtMoney(v)}
                contentStyle={tipStyle}
                labelStyle={{ color: ink, fontWeight: 700 }}
              />
              <Legend wrapperStyle={{ fontSize: 12, color: ink }} />
              <Bar dataKey="costsUsd" name="Upkeep & costs" fill="#d8463f" radius={[3, 3, 0, 0]} />
              <Bar dataKey="manualRevenueUsd" name="Logged revenue" fill="#2a9d8f" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </AdminCard>
      )}
    </div>
  );
}
