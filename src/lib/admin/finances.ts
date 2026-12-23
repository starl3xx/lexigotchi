/**
 * Operator Finances — pure domain model, validation, and P&L math for `/admin/finances`.
 *
 * Tracks the operator's real-world administrative upkeep and operating costs (recurring subscriptions
 * and one-time expenses, persisted privately in Postgres `app_values`) against real mainnet USD
 * revenue: `$WORD`'s live Clanker v4 swap fees on Base mainnet, eventual Base mainnet USDC Shop
 * studio revenue (`Purchased.toStudio`), and any manually logged revenue or realized claim entries.
 *
 * Pure (zero React, DB, or network imports), so the tab, API route, and vitest suite share one
 * source of truth. Never mixes testnet MockUSDC into real USD totals, and obeys "unknown is not no":
 * when a required live read failed, derived totals stay `null` rather than silently reading `$0`.
 */

export const FINANCES_LEDGER_KEY = "admin.finances.ledger";

export const COST_CATEGORIES = [
  "social",
  "infra",
  "data",
  "domain",
  "gas",
  "marketing",
  "legal",
  "other",
] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];

export const COST_CATEGORY_LABEL: Record<CostCategory, string> = {
  social: "Social",
  infra: "Infra",
  data: "Data & APIs",
  domain: "Domains",
  gas: "Gas & Relayer",
  marketing: "Marketing",
  legal: "Legal & Admin",
  other: "Other",
};

export const COST_CADENCES = ["monthly", "yearly", "one-time"] as const;
export type CostCadence = (typeof COST_CADENCES)[number];

export const COST_CADENCE_LABEL: Record<CostCadence, string> = {
  monthly: "Monthly",
  yearly: "Yearly",
  "one-time": "One-time",
};

export const REVENUE_SOURCES = ["clanker", "shop", "sponsor", "other"] as const;
export type RevenueSource = (typeof REVENUE_SOURCES)[number];

export const REVENUE_SOURCE_LABEL: Record<RevenueSource, string> = {
  clanker: "Clanker claim (realized)",
  shop: "Shop (manual)",
  sponsor: "Sponsor / Collab",
  other: "Other",
};

/**
 * How `$WORD`'s Clanker swap fees enter the P&L headline:
 * - `since-baseline` (default): only NEW fees earned after `clankerBaseline` (excludes pre-Lexigotchi history)
 * - `manual-only`: only manual `clanker` entries (exact realized USD at claim/sell time)
 * - `uncollected-plus-manual`: live uncollected WETH + $WORD + manual `clanker` entries
 * - `active-live`: active recipient(s) lifetime WETH (claimed and uncollected) + uncollected $WORD (includes prior)
 * - `all-live`: lifetime WETH across every recipient + uncollected $WORD (includes prior)
 */
export const CLANKER_PNL_MODES = [
  "since-baseline",
  "manual-only",
  "uncollected-plus-manual",
  "active-live",
  "all-live",
] as const;
export type ClankerPnlMode = (typeof CLANKER_PNL_MODES)[number];

export const CLANKER_PNL_MODE_LABEL: Record<ClankerPnlMode, string> = {
  "since-baseline": "New fees since baseline (excludes prior)",
  "manual-only": "Logged claims only (exact realized USD)",
  "uncollected-plus-manual": "Uncollected (live) + logged claims",
  "active-live": "Active recipient lifetime (includes prior)",
  "all-live": "All recipients lifetime (includes prior)",
};

/** Snapshot of pre-Lexigotchi `$WORD` Clanker WETH fees so prior history is excluded from P&L. */
export interface ClankerBaseline {
  /** Calendar date `YYYY-MM-DD` when the baseline was captured. */
  asOf: string;
  /** Active-recipient lifetime WETH (`earned.activeRecipientsWeth`) already accrued at baseline. */
  weth: number;
}

export interface CostItem {
  id: string;
  name: string;
  category: CostCategory;
  cadence: CostCadence;
  /** USD per billing cycle (monthly or yearly) or total for one-time expenses. */
  amountUsd: number;
  /** Calendar date `YYYY-MM-DD` when the cost starts (or occurred for one-time). */
  startDate: string;
  /** Optional `YYYY-MM-DD` when a recurring cost ends (inclusive of final cycle). Null while ongoing. */
  endDate: string | null;
  notes: string;
}

export type CostStatus = "active" | "scheduled" | "ended" | "one-time";

export interface RevenueEntry {
  id: string;
  label: string;
  source: RevenueSource;
  amountUsd: number;
  /** Calendar date `YYYY-MM-DD` when received or realized. */
  date: string;
  notes: string;
}

export interface FinancesLedger {
  version: 1;
  clankerMode: ClankerPnlMode;
  /** Baseline snapshot subtracted in `since-baseline` mode so prior Clanker fees stay out of P&L. */
  clankerBaseline: ClankerBaseline | null;
  costs: CostItem[];
  manualRevenue: RevenueEntry[];
}

export const MAX_COSTS = 500;
export const MAX_MANUAL_REVENUE = 1000;
const MAX_AMOUNT_USD = 10_000_000;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Pre-Lexigotchi `$WORD` Clanker WETH fees as of 2026-12-02 (the active recipient's lifetime WETH). */
export const DEFAULT_CLANKER_BASELINE: ClankerBaseline = {
  asOf: "2026-12-02",
  weth: 1.3069346730227224,
};

/**
 * The same snapshot as first saved: it counted the 0.004843921689554199 WETH then waiting in Clanker's
 * fee locker twice (see `ClankerWordFees.earned`). A saved or imported ledger may still hold it, and
 * reads as the corrected one.
 */
const DOUBLE_COUNTED_BASELINE_WETH = 1.3117785947122766;
function baselineOf(asOf: string, weth: number): ClankerBaseline {
  return asOf === DEFAULT_CLANKER_BASELINE.asOf && weth === DOUBLE_COUNTED_BASELINE_WETH
    ? DEFAULT_CLANKER_BASELINE
    : { asOf, weth };
}

/** Default Clanker v4 dynamic fee schedule for `$WORD` (used as reference when live API is unread). */
export const WORD_CLANKER_FALLBACK_CONFIG = {
  type: "dynamic",
  baseFeePct: 0.5,
  maxFeePct: 5.0,
  protocolFeePct: 0.1,
  sniperStartPct: 60,
  sniperEndPct: 0,
  sniperDecaySeconds: 120,
} as const;

/** Pre-populated starter ledger before the operator's first save to Postgres. */
export const STARTER_FINANCES_LEDGER: FinancesLedger = {
  version: 1,
  clankerMode: "since-baseline",
  clankerBaseline: DEFAULT_CLANKER_BASELINE,
  costs: [
    {
      id: "x-premium-lexigotchi",
      name: "X Premium (@lexigotchi)",
      category: "social",
      cadence: "monthly",
      amountUsd: 32.1,
      startDate: "2026-12-02",
      endDate: null,
      notes: "X Premium tier ($30.00 + $2.10 tax) for @lexigotchi",
    },
  ],
  manualRevenue: [],
};

/** Quick-add cost presets matching Lexigotchi's actual operating stack. */
export const COST_PRESETS: readonly {
  label: string;
  name: string;
  category: CostCategory;
  cadence: CostCadence;
  suggestedUsd?: number;
  notes: string;
}[] = [
  { label: "X Premium", name: "X Premium (@lexigotchi)", category: "social", cadence: "monthly", suggestedUsd: 32.1, notes: "X Premium subscription ($30.00 + $2.10 tax) for @lexigotchi" },
  { label: "Vercel", name: "Vercel Pro", category: "infra", cadence: "monthly", suggestedUsd: 20, notes: "App hosting and scheduled crons" },
  { label: "Neon", name: "Neon Postgres", category: "infra", cadence: "monthly", notes: "Production database" },
  { label: "Upstash", name: "Upstash Redis", category: "infra", cadence: "monthly", notes: "API rate limits" },
  { label: "Neynar", name: "Neynar", category: "data", cadence: "monthly", notes: "Farcaster profiles, cast checks, notifications" },
  { label: "Resend", name: "Resend", category: "infra", cadence: "monthly", notes: "Email reminders and weekly digest" },
  { label: "Mintlify", name: "Mintlify", category: "infra", cadence: "monthly", notes: "Player docs at /docs" },
  { label: "Base RPC / Paymaster", name: "Alchemy / Base RPC", category: "data", cadence: "monthly", notes: "Mainnet RPC and gas sponsorship" },
  { label: "Domain", name: "lexigotchi.fun renewal", category: "domain", cadence: "yearly", notes: "Annual domain registration" },
  { label: "Gas refill", name: "Keeper / Relayer ETH refill", category: "gas", cadence: "one-time", notes: "Gas funding for keeper, repeg, and relayer wallets" },
];

// ---------------------------------------------------------------------------
// Live external payload shapes (shared by server loader and client tab)
// ---------------------------------------------------------------------------

export interface ClankerRecipientShare {
  address: string;
  bps: number;
  slots: number;
}

export interface ClankerEarnedRecipient {
  address: string;
  weth: number;
  isActive: boolean;
}

export interface ClankerUncollectedRecipient {
  address: string;
  weth: number;
  word: number;
}

export interface ClankerRecentPayment {
  txHash: string;
  time: string;
  /** Total creator-side WETH fee across all recipient slots for this swap event. */
  totalFeeWeth: number;
  /** First-slot creator fee reported by Clanker's feed. */
  slotFeeWeth: number;
}

export interface ClankerWordFees {
  /** When Clanker gave these figures (ms). Older than the page's own time when its API stopped answering. */
  readAt?: number;
  tokenAddress: string;
  poolAddress: string | null;
  deployedAt: string | null;
  pairedSymbol: string;
  feeConfig: {
    type: string;
    baseFeePct: number;
    maxFeePct: number | null;
    /** Clanker's own fee at the base rate (20% of the LP fee), charged ON TOP of it: the creator keeps all of `baseFeePct`. */
    protocolFeePct: number;
    sniperStartPct: number | null;
    sniperEndPct: number | null;
    sniperDecaySeconds: number | null;
    recipients: ClankerRecipientShare[];
  };
  /**
   * Lifetime WETH. Clanker's API calls this `claimed`, but it is every fee credited in its fee locker,
   * INCLUDING what still waits there, which the API gives again as `uncollected`. Never add the two
   * (checked against the locker and the wallet's transfers, 2026-12-22); claimed = earned - uncollected.
   */
  earned: {
    totalWeth: number;
    activeRecipientsWeth: number;
    byRecipient: ClankerEarnedRecipient[];
  };
  uncollected: {
    totalWeth: number;
    totalWord: number;
    perRecipient: ClankerUncollectedRecipient[];
  };
  recentPayments: ClankerRecentPayment[];
}

export interface MainnetShopRevenue {
  status: "live" | "not_deployed" | "unread";
  network: string;
  shopAddress: string | null;
  revenueWallet: string | null;
  revenueBps: number | null;
  sales: number | null;
  /** Raw USDC units (6 decimals) as decimal string, null when unread. */
  grossUsdc: string | null;
  /** Raw studio share USDC units (6 decimals) as decimal string, null when unread. */
  studioUsdc: string | null;
}

export interface LiveFinancePrices {
  ethUsd: number | null;
  ethSource: "chainlink" | "geckoterminal" | null;
  wordUsd: number | null;
  wordSource: "onchain" | "geckoterminal" | "fallback" | null;
  wordVolume24hUsd: number | null;
}

// ---------------------------------------------------------------------------
// Validation & parsing
// ---------------------------------------------------------------------------

export function isValidYmd(s: unknown): s is string {
  if (typeof s !== "string" || !YMD_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function roundCents(n: number): number {
  return Math.round(n * 100) / 100;
}

const isCategory = (v: unknown): v is CostCategory =>
  typeof v === "string" && (COST_CATEGORIES as readonly string[]).includes(v);
const isCadence = (v: unknown): v is CostCadence =>
  typeof v === "string" && (COST_CADENCES as readonly string[]).includes(v);
const isRevenueSource = (v: unknown): v is RevenueSource =>
  typeof v === "string" && (REVENUE_SOURCES as readonly string[]).includes(v);
const isClankerMode = (v: unknown): v is ClankerPnlMode =>
  typeof v === "string" && (CLANKER_PNL_MODES as readonly string[]).includes(v);

export function checkFinancesLedger(
  raw: unknown,
): { ok: true; ledger: FinancesLedger } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") return { ok: false, errors: ["Ledger must be an object."] };
  const obj = raw as Record<string, unknown>;

  const clankerMode = isClankerMode(obj.clankerMode) ? obj.clankerMode : null;
  if (!clankerMode) errors.push("Invalid Clanker P&L mode.");

  let clankerBaseline: ClankerBaseline | null = null;
  if (obj.clankerBaseline !== undefined && obj.clankerBaseline !== null) {
    if (typeof obj.clankerBaseline !== "object") {
      errors.push("Clanker baseline must be an object or null.");
    } else {
      const b = obj.clankerBaseline as Record<string, unknown>;
      const asOf = typeof b.asOf === "string" ? b.asOf.trim() : "";
      const weth = typeof b.weth === "number" ? b.weth : Number(b.weth);
      if (!isValidYmd(asOf)) errors.push("Clanker baseline needs a valid date (YYYY-MM-DD).");
      if (!Number.isFinite(weth) || weth < 0) errors.push("Clanker baseline WETH must be non-negative.");
      if (isValidYmd(asOf) && Number.isFinite(weth) && weth >= 0) {
        clankerBaseline = baselineOf(asOf, weth);
      }
    }
  }

  if (!Array.isArray(obj.costs)) errors.push("Costs must be a list.");
  if (!Array.isArray(obj.manualRevenue)) errors.push("Manual revenue must be a list.");
  if (!Array.isArray(obj.costs) || !Array.isArray(obj.manualRevenue)) return { ok: false, errors };

  const rawCosts = obj.costs as unknown[];
  const rawRev = obj.manualRevenue as unknown[];
  if (rawCosts.length > MAX_COSTS) errors.push(`At most ${MAX_COSTS} cost items are allowed.`);
  if (rawRev.length > MAX_MANUAL_REVENUE) errors.push(`At most ${MAX_MANUAL_REVENUE} manual revenue entries are allowed.`);

  const costs: CostItem[] = [];
  const costIds = new Set<string>();
  rawCosts.forEach((item, idx) => {
    const label = `Cost #${idx + 1}`;
    if (!item || typeof item !== "object") return void errors.push(`${label} must be an object.`);
    const c = item as Record<string, unknown>;
    const id = typeof c.id === "string" ? c.id.trim().slice(0, 64) : "";
    const name = typeof c.name === "string" ? c.name.trim().slice(0, 120) : "";
    const amountUsd = typeof c.amountUsd === "number" ? c.amountUsd : Number(c.amountUsd);
    const startDate = typeof c.startDate === "string" ? c.startDate.trim() : "";
    const endDate = c.endDate === null || c.endDate === undefined || c.endDate === "" ? null : String(c.endDate).trim();
    const notes = typeof c.notes === "string" ? c.notes.trim().slice(0, 300) : "";

    if (!id) errors.push(`${label} needs an id.`);
    else if (costIds.has(id)) errors.push(`Duplicate cost id “${id}”.`);
    else costIds.add(id);

    if (!name) errors.push(`${label} needs a name.`);
    if (!isCategory(c.category)) errors.push(`${label} has an invalid category.`);
    if (!isCadence(c.cadence)) errors.push(`${label} has an invalid cadence.`);
    if (!Number.isFinite(amountUsd) || amountUsd < 0 || amountUsd > MAX_AMOUNT_USD) {
      errors.push(`${label} needs a non-negative USD amount.`);
    }
    if (!isValidYmd(startDate)) errors.push(`${label} needs a valid start date (YYYY-MM-DD).`);
    if (endDate !== null) {
      if (!isValidYmd(endDate)) errors.push(`${label} has an invalid end date (YYYY-MM-DD).`);
      else if (isValidYmd(startDate) && endDate < startDate) errors.push(`${label} end date cannot precede start date.`);
    }

    if (isCategory(c.category) && isCadence(c.cadence) && id && name && Number.isFinite(amountUsd) && amountUsd >= 0 && isValidYmd(startDate)) {
      costs.push({
        id,
        name,
        category: c.category,
        cadence: c.cadence,
        amountUsd: roundCents(amountUsd),
        startDate,
        endDate: c.cadence === "one-time" ? null : endDate,
        notes,
      });
    }
  });

  const manualRevenue: RevenueEntry[] = [];
  const revIds = new Set<string>();
  rawRev.forEach((item, idx) => {
    const label = `Revenue #${idx + 1}`;
    if (!item || typeof item !== "object") return void errors.push(`${label} must be an object.`);
    const r = item as Record<string, unknown>;
    const id = typeof r.id === "string" ? r.id.trim().slice(0, 64) : "";
    const text = typeof r.label === "string" ? r.label.trim().slice(0, 120) : "";
    const amountUsd = typeof r.amountUsd === "number" ? r.amountUsd : Number(r.amountUsd);
    const date = typeof r.date === "string" ? r.date.trim() : "";
    const notes = typeof r.notes === "string" ? r.notes.trim().slice(0, 300) : "";

    if (!id) errors.push(`${label} needs an id.`);
    else if (revIds.has(id)) errors.push(`Duplicate revenue id “${id}”.`);
    else revIds.add(id);

    if (!text) errors.push(`${label} needs a label.`);
    if (!isRevenueSource(r.source)) errors.push(`${label} has an invalid source.`);
    if (!Number.isFinite(amountUsd) || amountUsd < 0 || amountUsd > MAX_AMOUNT_USD) {
      errors.push(`${label} needs a non-negative USD amount.`);
    }
    if (!isValidYmd(date)) errors.push(`${label} needs a valid date (YYYY-MM-DD).`);

    if (isRevenueSource(r.source) && id && text && Number.isFinite(amountUsd) && amountUsd >= 0 && isValidYmd(date)) {
      manualRevenue.push({
        id,
        label: text,
        source: r.source,
        amountUsd: roundCents(amountUsd),
        date,
        notes,
      });
    }
  });

  if (errors.length > 0 || !clankerMode) return { ok: false, errors };
  return {
    ok: true,
    ledger: {
      version: 1,
      clankerMode,
      clankerBaseline,
      costs,
      manualRevenue,
    },
  };
}

/** Lenient reader for persisted `app_values` JSON: drops malformed rows rather than crashing the tab. */
export function financesLedgerOf(raw: unknown): FinancesLedger {
  const checked = checkFinancesLedger(raw);
  if (checked.ok) return checked.ledger;
  if (!raw || typeof raw !== "object") return STARTER_FINANCES_LEDGER;
  const obj = raw as Record<string, unknown>;
  const clankerMode = isClankerMode(obj.clankerMode) ? obj.clankerMode : "since-baseline";
  let clankerBaseline: ClankerBaseline | null = null;
  if (obj.clankerBaseline && typeof obj.clankerBaseline === "object") {
    const b = obj.clankerBaseline as Record<string, unknown>;
    const weth = Number(b.weth);
    if (isValidYmd(b.asOf) && Number.isFinite(weth) && weth >= 0) {
      clankerBaseline = baselineOf(b.asOf, weth);
    }
  }
  const costs: CostItem[] = [];
  const seenC = new Set<string>();
  if (Array.isArray(obj.costs)) {
    for (const item of obj.costs) {
      if (!item || typeof item !== "object") continue;
      const c = item as Record<string, unknown>;
      const id = typeof c.id === "string" ? c.id.trim().slice(0, 64) : "";
      const name = typeof c.name === "string" ? c.name.trim().slice(0, 120) : "";
      const amountUsd = Number(c.amountUsd);
      if (!id || seenC.has(id) || !name || !isCategory(c.category) || !isCadence(c.cadence)) continue;
      if (!Number.isFinite(amountUsd) || amountUsd < 0 || !isValidYmd(c.startDate)) continue;
      const endDate = isValidYmd(c.endDate) && c.endDate >= c.startDate ? c.endDate : null;
      seenC.add(id);
      costs.push({
        id,
        name,
        category: c.category,
        cadence: c.cadence,
        amountUsd: roundCents(amountUsd),
        startDate: c.startDate,
        endDate: c.cadence === "one-time" ? null : endDate,
        notes: typeof c.notes === "string" ? c.notes.trim().slice(0, 300) : "",
      });
    }
  }
  const manualRevenue: RevenueEntry[] = [];
  const seenR = new Set<string>();
  if (Array.isArray(obj.manualRevenue)) {
    for (const item of obj.manualRevenue) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const id = typeof r.id === "string" ? r.id.trim().slice(0, 64) : "";
      const label = typeof r.label === "string" ? r.label.trim().slice(0, 120) : "";
      const amountUsd = Number(r.amountUsd);
      if (!id || seenR.has(id) || !label || !isRevenueSource(r.source)) continue;
      if (!Number.isFinite(amountUsd) || amountUsd < 0 || !isValidYmd(r.date)) continue;
      seenR.add(id);
      manualRevenue.push({
        id,
        label,
        source: r.source,
        amountUsd: roundCents(amountUsd),
        date: r.date,
        notes: typeof r.notes === "string" ? r.notes.trim().slice(0, 300) : "",
      });
    }
  }
  return { version: 1, clankerMode, clankerBaseline, costs, manualRevenue };
}

// ---------------------------------------------------------------------------
// Calendar-pure cost accrual & P&L math
// ---------------------------------------------------------------------------

function ymdParts(ymd: string): [number, number, number] {
  const [y, m, d] = ymd.split("-").map(Number);
  return [y, m, d];
}

/**
 * Number of billing cycles charged from `startYmd` through `throughYmd` inclusive.
 * - `2026-12-02` through `2026-12-02` = 1 cycle (the first charge lands on startDate).
 * - `2026-12-02` through `2027-01-01` = 1 cycle.
 * - `2026-12-02` through `2027-01-02` = 2 cycles.
 * - `2026-12-02` through `2026-12-01` = 0 cycles (not started yet).
 */
export function billingCyclesElapsed(startYmd: string, throughYmd: string, cadence: "monthly" | "yearly"): number {
  if (!isValidYmd(startYmd) || !isValidYmd(throughYmd) || throughYmd < startYmd) return 0;
  const [sy, sm, sd] = ymdParts(startYmd);
  const [ey, em, ed] = ymdParts(throughYmd);
  const lastDayOfEndMonth = new Date(Date.UTC(ey, em, 0)).getUTCDate();
  const effectiveEndBillDay = Math.min(sd, lastDayOfEndMonth);
  if (cadence === "monthly") {
    let months = (ey - sy) * 12 + (em - sm);
    if (ed < effectiveEndBillDay) months -= 1;
    return Math.max(0, months + 1);
  }
  let years = ey - sy;
  if (em < sm || (em === sm && ed < effectiveEndBillDay)) years -= 1;
  return Math.max(0, years + 1);
}

/**
 * Derived status of a cost item on `todayYmd`:
 * - `"one-time"` for one-time expenses
 * - `"scheduled"` for recurring costs whose `startDate > todayYmd`
 * - `"ended"` for recurring costs with `endDate <= todayYmd` (no longer renewing)
 * - `"active"` for recurring costs currently running (`startDate <= todayYmd` and `endDate` null or `> todayYmd`)
 */
export function costItemStatus(item: CostItem, todayYmd: string): CostStatus {
  if (item.cadence === "one-time") return "one-time";
  if (item.startDate > todayYmd) return "scheduled";
  if (item.endDate !== null && item.endDate <= todayYmd) return "ended";
  return "active";
}

/**
 * Earliest safe `startDate` for restarting an ended recurring cost on `todayYmd` without
 * double-counting its final already-paid billing cycle: `max(todayYmd, startDate + cyclesPaid)`.
 */
export function nextRestartDateYmd(item: CostItem, todayYmd: string): string {
  if (item.cadence === "one-time" || !item.endDate || !isValidYmd(item.startDate) || !isValidYmd(item.endDate)) {
    return todayYmd;
  }
  const cycles = billingCyclesElapsed(item.startDate, item.endDate, item.cadence);
  const [sy, sm, sd] = ymdParts(item.startDate);
  let ny = sy;
  let nm = sm;
  if (item.cadence === "monthly") {
    const abs = sy * 12 + (sm - 1) + cycles;
    ny = Math.floor(abs / 12);
    nm = (abs % 12) + 1;
  } else {
    ny = sy + cycles;
  }
  const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  const nd = Math.min(sd, lastDay);
  const nextCycle = `${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}-${String(nd).padStart(2, "0")}`;
  return nextCycle > todayYmd ? nextCycle : todayYmd;
}

/** Monthly normalized burn for a single item (only currently active recurring costs count). */
export function itemMonthlyBurnUsd(item: CostItem, todayYmd: string): number {
  if (costItemStatus(item, todayYmd) !== "active") return 0;
  return item.cadence === "monthly" ? item.amountUsd : item.amountUsd / 12;
}

/** Cumulative USD cost accrued for one item from `startDate` through `todayYmd` (capped at `endDate`). */
export function itemAccruedCostUsd(item: CostItem, todayYmd: string): number {
  if (todayYmd < item.startDate) return 0;
  if (item.cadence === "one-time") return item.amountUsd;
  const through = item.endDate && item.endDate < todayYmd ? item.endDate : todayYmd;
  const cycles = billingCyclesElapsed(item.startDate, through, item.cadence);
  return roundCents(cycles * item.amountUsd);
}

export interface ClankerValuation {
  known: boolean;
  /** USD counted toward headline revenue under the ledger's `clankerMode`, or null if unreadable. */
  countedUsd: number | null;
  /** New WETH earned by the active recipient since `clankerBaseline`. A claim doesn't change it. */
  newWethSinceBaseline: number | null;
  /** Live USD value of new WETH fees earned since `clankerBaseline`. */
  sinceBaselineUsd: number | null;
  uncollectedUsd: number | null;
  /** WETH the active recipient has already claimed: earned less uncollected. */
  activeClaimedWeth: number | null;
  activeClaimedUsd: number | null;
  allEarnedUsd: number | null;
  manualClankerUsd: number;
  /** Creator fee fraction at the base fee (0.005 = 0.50%). Clanker's own fee is on top, never out of it. */
  baseCreatorFeeRate: number;
}

const ZERO_EPS = 1e-12;

export function valueClankerFees(
  clanker: ClankerWordFees | null,
  prices: LiveFinancePrices,
  ledger: FinancesLedger,
): ClankerValuation {
  const manualClankerUsd = roundCents(
    ledger.manualRevenue.filter((r) => r.source === "clanker").reduce((a, r) => a + r.amountUsd, 0),
  );
  const baseFeePct = clanker?.feeConfig.baseFeePct ?? WORD_CLANKER_FALLBACK_CONFIG.baseFeePct;
  const baseCreatorFeeRate = baseFeePct / 100;

  let uncollectedUsd: number | null = null;
  let activeClaimedUsd: number | null = null;
  let allEarnedUsd: number | null = null;
  let uncollectedWordUsd: number | null = null;
  const activeClaimedWeth = clanker
    ? Math.max(0, clanker.earned.activeRecipientsWeth - clanker.uncollected.totalWeth)
    : null;

  if (clanker && activeClaimedWeth !== null && prices.ethUsd !== null) {
    const wethPart = clanker.uncollected.totalWeth * prices.ethUsd;
    uncollectedWordUsd =
      clanker.uncollected.totalWord === 0
        ? 0
        : prices.wordUsd !== null
          ? clanker.uncollected.totalWord * prices.wordUsd
          : null;
    if (uncollectedWordUsd !== null) uncollectedUsd = roundCents(wethPart + uncollectedWordUsd);
    activeClaimedUsd = roundCents(activeClaimedWeth * prices.ethUsd);
    allEarnedUsd = roundCents(clanker.earned.totalWeth * prices.ethUsd);
  }

  // Clanker's API tracks lifetime fees for WETH (paired token) only, not $WORD.
  // `earned` already holds the uncollected WETH, so it isn't added here, and a claim changes nothing.
  let newWethSinceBaseline: number | null = null;
  let sinceBaselineUsd: number | null = null;
  if (clanker && ledger.clankerBaseline) {
    const rawWeth = clanker.earned.activeRecipientsWeth - ledger.clankerBaseline.weth;
    newWethSinceBaseline = rawWeth > ZERO_EPS ? rawWeth : 0;
    sinceBaselineUsd =
      newWethSinceBaseline === 0
        ? 0
        : prices.ethUsd !== null
          ? roundCents(newWethSinceBaseline * prices.ethUsd)
          : null;
  }

  const base = {
    newWethSinceBaseline,
    sinceBaselineUsd,
    uncollectedUsd,
    activeClaimedWeth,
    activeClaimedUsd,
    allEarnedUsd,
    manualClankerUsd,
    baseCreatorFeeRate,
  };

  if (ledger.clankerMode === "since-baseline") {
    return {
      ...base,
      known: sinceBaselineUsd !== null,
      countedUsd: sinceBaselineUsd,
    };
  }

  if (ledger.clankerMode === "manual-only") {
    return {
      ...base,
      known: true,
      countedUsd: manualClankerUsd,
    };
  }

  if (ledger.clankerMode === "uncollected-plus-manual") {
    return {
      ...base,
      known: uncollectedUsd !== null,
      countedUsd: uncollectedUsd !== null ? roundCents(uncollectedUsd + manualClankerUsd) : null,
    };
  }

  if (ledger.clankerMode === "all-live") {
    const known = uncollectedWordUsd !== null && allEarnedUsd !== null;
    return {
      ...base,
      known,
      countedUsd: known ? roundCents(allEarnedUsd! + uncollectedWordUsd!) : null,
    };
  }

  // active-live
  const known = uncollectedUsd !== null && activeClaimedUsd !== null;
  return {
    ...base,
    known,
    countedUsd: known ? roundCents(activeClaimedUsd! + uncollectedUsd!) : null,
  };
}

export interface FinancesSummary {
  monthlyBurnUsd: number;
  annualizedBurnUsd: number;
  recurringCostsToDateUsd: number;
  oneTimeCostsToDateUsd: number;
  totalCostsToDateUsd: number;
  clanker: ClankerValuation;
  /** Mainnet USDC Shop studio share + manual `shop` entries; null if deployed mainnet shop was unread. */
  shopRevenueUsd: number | null;
  /** Non-Clanker, non-Shop manual revenue (sponsors, collabs, other). */
  otherRevenueUsd: number;
  /** Total revenue across all streams; null if a live stream required by current mode is unreadable. */
  totalRevenueUsd: number | null;
  netPnlUsd: number | null;
  /** Daily `$WORD` swap volume needed to cover `monthlyBurnUsd` at base creator fee rate. */
  breakEvenDailyWordVolumeUsd: number | null;
  /** Estimated monthly creator fees at current 24h `$WORD` swap volume (at base creator fee rate). */
  estMonthlyClankerAt24hVolUsd: number | null;
  /** How many months of current burn uncollected Clanker fees cover. */
  uncollectedRunwayMonths: number | null;
  /** How many $5 Shop items (at 80% studio split = $4.00 net) cover monthly burn. */
  breakEvenShopSalesAt5Usd: number | null;
}

export function summarizeFinances(
  ledger: FinancesLedger,
  clanker: ClankerWordFees | null,
  shop: MainnetShopRevenue,
  prices: LiveFinancePrices,
  todayYmd: string,
): FinancesSummary {
  const monthlyBurnUsd = roundCents(ledger.costs.reduce((a, c) => a + itemMonthlyBurnUsd(c, todayYmd), 0));
  const annualizedBurnUsd = roundCents(monthlyBurnUsd * 12);

  let recurringCostsToDateUsd = 0;
  let oneTimeCostsToDateUsd = 0;
  for (const c of ledger.costs) {
    const accrued = itemAccruedCostUsd(c, todayYmd);
    if (c.cadence === "one-time") oneTimeCostsToDateUsd += accrued;
    else recurringCostsToDateUsd += accrued;
  }
  recurringCostsToDateUsd = roundCents(recurringCostsToDateUsd);
  oneTimeCostsToDateUsd = roundCents(oneTimeCostsToDateUsd);
  const totalCostsToDateUsd = roundCents(recurringCostsToDateUsd + oneTimeCostsToDateUsd);

  const clankerVal = valueClankerFees(clanker, prices, ledger);

  const manualShopUsd = roundCents(
    ledger.manualRevenue.filter((r) => r.source === "shop").reduce((a, r) => a + r.amountUsd, 0),
  );
  const shopOnchainUsd =
    shop.status === "not_deployed"
      ? 0
      : shop.status === "live" && shop.studioUsdc !== null
        ? Number(BigInt(shop.studioUsdc)) / 1_000_000
        : null;
  const shopRevenueUsd = shopOnchainUsd !== null ? roundCents(shopOnchainUsd + manualShopUsd) : null;

  const otherRevenueUsd = roundCents(
    ledger.manualRevenue
      .filter((r) => r.source === "sponsor" || r.source === "other")
      .reduce((a, r) => a + r.amountUsd, 0),
  );

  const totalRevenueUsd =
    clankerVal.countedUsd !== null && shopRevenueUsd !== null
      ? roundCents(clankerVal.countedUsd + shopRevenueUsd + otherRevenueUsd)
      : null;

  const netPnlUsd = totalRevenueUsd !== null ? roundCents(totalRevenueUsd - totalCostsToDateUsd) : null;

  const breakEvenDailyWordVolumeUsd =
    monthlyBurnUsd > 0 && clankerVal.baseCreatorFeeRate > 0
      ? roundCents(monthlyBurnUsd / 30 / clankerVal.baseCreatorFeeRate)
      : monthlyBurnUsd === 0
        ? 0
        : null;

  const estMonthlyClankerAt24hVolUsd =
    prices.wordVolume24hUsd !== null
      ? roundCents(prices.wordVolume24hUsd * clankerVal.baseCreatorFeeRate * 30)
      : null;

  const runwaySourceUsd =
    ledger.clankerMode === "since-baseline"
      ? clankerVal.sinceBaselineUsd
      : ledger.clankerMode === "manual-only"
        ? clankerVal.manualClankerUsd
        : clankerVal.uncollectedUsd;

  const uncollectedRunwayMonths =
    monthlyBurnUsd > 0 && runwaySourceUsd !== null
      ? Math.round((runwaySourceUsd / monthlyBurnUsd) * 10) / 10
      : null;

  const studioBps = shop.revenueBps ?? 8000;
  const netPerFiveDollarSale = 5 * (studioBps / 10_000);
  const breakEvenShopSalesAt5Usd =
    netPerFiveDollarSale > 0 ? Math.ceil(monthlyBurnUsd / netPerFiveDollarSale) : null;

  return {
    monthlyBurnUsd,
    annualizedBurnUsd,
    recurringCostsToDateUsd,
    oneTimeCostsToDateUsd,
    totalCostsToDateUsd,
    clanker: clankerVal,
    shopRevenueUsd,
    otherRevenueUsd,
    totalRevenueUsd,
    netPnlUsd,
    breakEvenDailyWordVolumeUsd,
    estMonthlyClankerAt24hVolUsd,
    uncollectedRunwayMonths,
    breakEvenShopSalesAt5Usd,
  };
}

export interface MonthlyBucket {
  /** `YYYY-MM` */
  month: string;
  /** Short display label like `Dec 26`. */
  label: string;
  costsUsd: number;
  manualRevenueUsd: number;
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Last `count` calendar months (ending at `todayYmd`'s month) of costs charged in each month and
 * manually logged revenue in each month. Pure calendar arithmetic (no local/UTC Date drift).
 */
export function buildMonthlyBreakdown(ledger: FinancesLedger, todayYmd: string, count = 6): MonthlyBucket[] {
  if (!isValidYmd(todayYmd) || count <= 0) return [];
  const [ty, tm] = ymdParts(todayYmd);
  const buckets: MonthlyBucket[] = [];

  for (let i = count - 1; i >= 0; i--) {
    const abs = ty * 12 + (tm - 1) - i;
    const y = Math.floor(abs / 12);
    const m = (abs % 12) + 1;
    const ym = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const monthEnd = `${ym}-${String(lastDay).padStart(2, "0")}`;
    const effectiveEnd = monthEnd > todayYmd ? todayYmd : monthEnd;

    let costsUsd = 0;
    for (const c of ledger.costs) {
      if (c.cadence === "one-time") {
        if (c.startDate.startsWith(ym) && c.startDate <= todayYmd) costsUsd += c.amountUsd;
        continue;
      }
      if (c.startDate > effectiveEnd) continue;
      if (c.endDate && c.endDate < `${ym}-01`) continue;
      const [sy, sm, sd] = ymdParts(c.startDate);
      if (c.cadence === "monthly") {
        // Charged on the billing day (clamped to the month's last day) if within [startDate, endDate] and <= todayYmd.
        const billDay = Math.min(sd, lastDay);
        const billYmd = `${ym}-${String(billDay).padStart(2, "0")}`;
        if (billYmd >= c.startDate && billYmd <= effectiveEnd && (!c.endDate || billYmd <= c.endDate)) {
          costsUsd += c.amountUsd;
        }
      } else if (c.cadence === "yearly" && m === sm && y >= sy) {
        const billDay = Math.min(sd, lastDay);
        const billYmd = `${ym}-${String(billDay).padStart(2, "0")}`;
        if (billYmd >= c.startDate && billYmd <= effectiveEnd && (!c.endDate || billYmd <= c.endDate)) {
          costsUsd += c.amountUsd;
        }
      }
    }

    const manualRevenueUsd = ledger.manualRevenue
      .filter((r) => r.date.startsWith(ym) && r.date <= todayYmd)
      .reduce((a, r) => a + r.amountUsd, 0);

    buckets.push({
      month: ym,
      label: `${MONTH_SHORT[m - 1]} ${String(y).slice(-2)}`,
      costsUsd: roundCents(costsUsd),
      manualRevenueUsd: roundCents(manualRevenueUsd),
    });
  }

  return buckets;
}

/** Format a USD figure with two decimals (e.g. `$30.00`, `-$12.50`, or `–` for null). */
export function fmtMoney(n: number | null | undefined, signed = false): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  const sign = n < 0 ? "-" : signed && n > 0 ? "+" : "";
  const abs = Math.abs(n);
  return `${sign}$${abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Format a WETH figure cleanly (e.g. `1.3069 WETH`, `0.0048 WETH`, `<0.0001 WETH`). */
export function fmtWeth(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  if (n === 0) return "0 WETH";
  if (n < 0.0001) return "<0.0001 WETH";
  return `${n.toLocaleString("en-US", { minimumFractionDigits: n < 0.1 ? 4 : 3, maximumFractionDigits: 4 })} WETH`;
}
