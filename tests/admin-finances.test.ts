import { beforeEach, describe, expect, it, vi } from "vitest";
import { issueSession } from "@/lib/profile/session";
import {
  FINANCES_LEDGER_KEY,
  STARTER_FINANCES_LEDGER,
  applyCostActiveToggle,
  billingCyclesElapsed,
  buildMonthlyBreakdown,
  checkFinancesLedger,
  financesLedgerOf,
  itemAccruedCostUsd,
  itemMonthlyBurnUsd,
  summarizeFinances,
  type ClankerWordFees,
  type CostItem,
  type FinancesLedger,
  type LiveFinancePrices,
  type MainnetShopRevenue,
} from "@/lib/admin/finances";
import { parseClankerFees } from "@/lib/admin/financesServer";

const SAMPLE_CLANKER_API = {
  token: {
    address: "0x304e649e69979298BD1AEE63e175ADf07885fb4b",
    name: "Word",
    symbol: "WORD",
    pair: "WETH",
    pairedTokenSymbol: "WETH",
    pairedTokenDecimals: 18,
    chainId: 8453,
    type: "clanker_v4",
    deployedAt: "2026-02-14T21:10:15.000Z",
    poolAddress: "0xc5db937916d2c6f96142a6886ba8b5b74e14949c9cc1080a676ab2a5eb1ea275",
  },
  feeConfig: {
    type: "dynamic",
    buyFeeRate: 5000,
    sellFeeRate: 5000,
    protocolFeeRate: 1000,
    totalBuyFeeRate: 6000,
    totalSellFeeRate: 6000,
    sniperTax: { startingFee: 600000, endingFee: 1, secondsToDecay: 120 },
    recipients: [
      { address: "0xaee1ee60F8534CbFBbe856fEb9655D0c4ed35d38", bps: 5000 },
      { address: "0xaee1ee60F8534CbFBbe856fEb9655D0c4ed35d38", bps: 2500 },
      { address: "0xaee1ee60F8534CbFBbe856fEb9655D0c4ed35d38", bps: 1500 },
      { address: "0xaee1ee60F8534CbFBbe856fEb9655D0c4ed35d38", bps: 1000 },
    ],
  },
  claimed: {
    total: "2000000000000000000", // 2 WETH
    byRecipient: {
      "0xaee1ee60f8534cbfbbe856feb9655d0c4ed35d38": "1250000000000000000", // 1.25 WETH
      "0xfd9716b26f3070bc60ac409aba13dca2798771fb": "750000000000000000", // 0.75 WETH
    },
    claimCount: 4,
  },
  uncollected: {
    perRecipient: {
      "0xaee1ee60f8534cbfbbe856feb9655d0c4ed35d38": {
        pairedFees: "10000000000000000", // 0.01 WETH
        clankerFees: "100000000000000000000000", // 100,000 $WORD
      },
    },
    totalPaired: "10000000000000000",
    totalClanker: "100000000000000000000000",
  },
  payments: {
    recent: [
      {
        txHash: "0x006da3da04569cb6f6bd90845b98ddd13449ae3b5afd0931084566dc46fdadac",
        time: "2026-12-02T21:00:02.000Z",
        creatorFee: "50000000000000",
        totalFee: "100000000000000",
      },
    ],
  },
};

const PRICES: LiveFinancePrices = {
  ethUsd: 2000,
  ethSource: "chainlink",
  wordUsd: 0.00005, // 100,000 $WORD = $5.00
  wordSource: "onchain",
  wordVolume24hUsd: 1000,
};

const SHOP_PRELAUNCH: MainnetShopRevenue = {
  status: "not_deployed",
  network: "Base",
  shopAddress: null,
  revenueWallet: null,
  revenueBps: null,
  sales: 0,
  grossUsdc: "0",
  studioUsdc: "0",
};

describe("operator finances ledger validation", () => {
  it("starts with X Premium ($30/mo) and passes validation", () => {
    const res = checkFinancesLedger(STARTER_FINANCES_LEDGER);
    expect(res.ok).toBe(true);
    expect(STARTER_FINANCES_LEDGER.costs[0]).toMatchObject({
      name: "X Premium (@lexigotchi)",
      cadence: "monthly",
      amountUsd: 30,
      active: true,
    });
  });

  it("rejects malformed amounts, dates, duplicates, and invalid modes", () => {
    const bad = checkFinancesLedger({
      version: 1,
      clankerMode: "bogus",
      costs: [
        { id: "a", name: "", category: "social", cadence: "monthly", amountUsd: -5, startDate: "2026-13-01", endDate: null, active: true, notes: "" },
        { id: "a", name: "Dup", category: "social", cadence: "monthly", amountUsd: 10, startDate: "2026-12-10", endDate: "2026-12-01", active: true, notes: "" },
      ],
      manualRevenue: [
        { id: "r", label: "", source: "bad", amountUsd: Number.NaN, date: "nope", notes: "" },
      ],
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.length).toBeGreaterThanOrEqual(5);
    }
  });

  it("financesLedgerOf salvages valid rows and drops broken ones", () => {
    const clean = financesLedgerOf({
      clankerMode: "manual-only",
      costs: [
        { id: "ok", name: "Vercel", category: "infra", cadence: "monthly", amountUsd: 20, startDate: "2026-12-01", endDate: null, active: true, notes: "" },
        { id: "bad", name: "", category: "infra", cadence: "monthly", amountUsd: -1, startDate: "nope", endDate: null, active: true, notes: "" },
      ],
      manualRevenue: [],
    });
    expect(clean.clankerMode).toBe("manual-only");
    expect(clean.costs.map((c) => c.id)).toEqual(["ok"]);
  });
});

describe("billing cycles and cost accrual", () => {
  it("counts monthly cycles inclusively and clamps month-end billing days", () => {
    expect(billingCyclesElapsed("2026-12-02", "2026-12-01", "monthly")).toBe(0);
    expect(billingCyclesElapsed("2026-12-02", "2026-12-02", "monthly")).toBe(1);
    expect(billingCyclesElapsed("2026-12-02", "2027-01-01", "monthly")).toBe(1);
    expect(billingCyclesElapsed("2026-12-02", "2027-01-02", "monthly")).toBe(2);
    expect(billingCyclesElapsed("2026-01-31", "2026-02-28", "monthly")).toBe(2);
  });

  it("counts yearly cycles accurately", () => {
    expect(billingCyclesElapsed("2026-06-15", "2026-06-15", "yearly")).toBe(1);
    expect(billingCyclesElapsed("2026-06-15", "2027-06-14", "yearly")).toBe(1);
    expect(billingCyclesElapsed("2026-06-15", "2027-06-15", "yearly")).toBe(2);
  });

  it("handles monthly, yearly, one-time, and paused costs cleanly", () => {
    const monthly: CostItem = { id: "x", name: "X Premium", category: "social", cadence: "monthly", amountUsd: 30, startDate: "2026-10-02", endDate: null, active: true, notes: "" };
    const future: CostItem = { id: "f", name: "Future plan", category: "infra", cadence: "monthly", amountUsd: 50, startDate: "2027-01-01", endDate: null, active: true, notes: "" };
    const pausedNoEnd: CostItem = { id: "p", name: "Paused pre-start", category: "infra", cadence: "monthly", amountUsd: 40, startDate: "2026-11-01", endDate: null, active: false, notes: "" };
    const ended: CostItem = { id: "e", name: "Old tool", category: "infra", cadence: "monthly", amountUsd: 20, startDate: "2026-09-01", endDate: "2026-10-15", active: false, notes: "" };
    const yearly: CostItem = { id: "d", name: "Domain", category: "domain", cadence: "yearly", amountUsd: 60, startDate: "2026-01-01", endDate: null, active: true, notes: "" };
    const once: CostItem = { id: "g", name: "Gas", category: "gas", cadence: "one-time", amountUsd: 100, startDate: "2026-11-10", endDate: null, active: true, notes: "" };

    expect(itemMonthlyBurnUsd(monthly, "2026-12-02")).toBe(30);
    expect(itemMonthlyBurnUsd(future, "2026-12-02")).toBe(0);
    expect(itemMonthlyBurnUsd(pausedNoEnd, "2026-12-02")).toBe(0);
    expect(itemMonthlyBurnUsd(ended, "2026-12-02")).toBe(0);
    expect(itemMonthlyBurnUsd(yearly, "2026-12-02")).toBe(5);
    expect(itemMonthlyBurnUsd(once, "2026-12-02")).toBe(0);

    expect(itemAccruedCostUsd(monthly, "2026-12-02")).toBe(90); // Oct, Nov, Dec
    expect(itemAccruedCostUsd(future, "2026-12-02")).toBe(0);
    expect(itemAccruedCostUsd(pausedNoEnd, "2026-12-02")).toBe(0);
    expect(itemAccruedCostUsd(ended, "2026-12-02")).toBe(40); // Sep, Oct
    expect(itemAccruedCostUsd(yearly, "2026-12-02")).toBe(60);
    expect(itemAccruedCostUsd(once, "2026-12-02")).toBe(100);
    expect(itemAccruedCostUsd(once, "2026-11-09")).toBe(0);
  });

  it("pausing clamps future endDate to today (or null before startDate) and resuming never backfills paused months", () => {
    const planned: CostItem = { id: "pl", name: "Promo", category: "marketing", cadence: "monthly", amountUsd: 50, startDate: "2026-10-01", endDate: "2027-06-01", active: true, notes: "" };
    const [pausedPlanned] = applyCostActiveToggle([planned], "pl", false, "2026-12-02");
    expect(pausedPlanned.active).toBe(false);
    expect(pausedPlanned.endDate).toBe("2026-12-02");
    // Stops accruing after pause even when later dates arrive.
    expect(itemAccruedCostUsd(pausedPlanned, "2027-04-01")).toBe(150); // Oct, Nov, Dec only

    // Same-day resume reactivates the row in place.
    const [resumedSameDay] = applyCostActiveToggle([pausedPlanned], "pl", true, "2026-12-02");
    expect(resumedSameDay.active).toBe(true);
    expect(resumedSameDay.endDate).toBeNull();

    // Resuming on a later date preserves the closed period and starts a fresh active span (no gap backfill).
    const resumedLater = applyCostActiveToggle([pausedPlanned], "pl", true, "2027-03-02");
    expect(resumedLater).toHaveLength(2);
    expect(resumedLater[0]).toMatchObject({ id: "pl", active: false, endDate: "2026-12-02" });
    expect(resumedLater[1]).toMatchObject({ id: "pl-2", active: true, startDate: "2027-03-02", endDate: null });
    expect(resumedLater.reduce((a, c) => a + itemAccruedCostUsd(c, "2027-03-02"), 0)).toBe(200); // 150 (Oct-Dec) + 50 (Mar), never Jan/Feb

    // Pausing before startDate keeps endDate null, and resuming after original startDate advances startDate to today (no backfill).
    const futureStart: CostItem = { id: "fs", name: "Upcoming", category: "infra", cadence: "monthly", amountUsd: 25, startDate: "2027-01-01", endDate: "2027-06-01", active: true, notes: "" };
    const [pausedFuture] = applyCostActiveToggle([futureStart], "fs", false, "2026-12-02");
    expect(pausedFuture.active).toBe(false);
    expect(pausedFuture.endDate).toBeNull();
    expect(checkFinancesLedger({ version: 1, clankerMode: "active-live", costs: [pausedFuture], manualRevenue: [] }).ok).toBe(true);
    expect(itemAccruedCostUsd(pausedFuture, "2027-03-01")).toBe(0);

    const [resumedAfterStart] = applyCostActiveToggle([pausedFuture], "fs", true, "2027-03-15");
    expect(resumedAfterStart).toMatchObject({ active: true, startDate: "2027-03-15", endDate: null });
    expect(itemAccruedCostUsd(resumedAfterStart, "2027-03-15")).toBe(25); // 1 cycle, never backfilling Jan/Feb

    // Resuming a paused item that still has a future planned endDate preserves it.
    const pausedWithFuture: CostItem = { ...planned, active: false, endDate: "2027-06-01" };
    expect(applyCostActiveToggle([pausedWithFuture], "pl", true, "2026-12-02")[0].endDate).toBe("2027-06-01");
  });
});

describe("Clanker fees parser", () => {
  it("parses Clanker v4 fee configuration, deduplicates recipient slots, and separates active vs all claimed WETH", () => {
    const parsed = parseClankerFees(SAMPLE_CLANKER_API)!;
    expect(parsed).not.toBeNull();
    expect(parsed.feeConfig.type).toBe("dynamic");
    expect(parsed.feeConfig.baseFeePct).toBe(0.5);
    expect(parsed.feeConfig.maxFeePct).toBe(5);
    expect(parsed.feeConfig.protocolFeeSharePct).toBe(20);
    expect(parsed.feeConfig.creatorSharePct).toBe(80);
    expect(parsed.feeConfig.sniperStartPct).toBe(60);
    expect(parsed.feeConfig.sniperEndPct).toBe(0);
    expect(parsed.feeConfig.sniperDecaySeconds).toBe(120);

    expect(parsed.feeConfig.recipients).toHaveLength(1);
    expect(parsed.feeConfig.recipients[0]).toMatchObject({ bps: 10_000, slots: 4 });

    expect(parsed.claimed.totalWeth).toBeCloseTo(2.0, 6);
    expect(parsed.claimed.activeRecipientsWeth).toBeCloseTo(1.25, 6);
    expect(parsed.uncollected.totalWeth).toBeCloseTo(0.01, 6);
    expect(parsed.uncollected.totalWord).toBeCloseTo(100_000, 2);
    expect(parsed.recentPayments).toHaveLength(1);
    expect(parsed.recentPayments[0].totalFeeWeth).toBeCloseTo(0.0001, 8);
  });

  it("returns null on malformed upstream payloads rather than fabricating zero", () => {
    expect(parseClankerFees(null)).toBeNull();
    expect(parseClankerFees({})).toBeNull();
    expect(parseClankerFees({ claimed: { total: "abc" }, uncollected: {} })).toBeNull();
  });
});

describe("P&L summary and unknown-is-not-no invariants", () => {
  const clanker: ClankerWordFees = parseClankerFees(SAMPLE_CLANKER_API)!;

  it("computes P&L across all 4 Clanker modes and break-even math", () => {
    const ledger: FinancesLedger = {
      version: 1,
      clankerMode: "active-live",
      costs: STARTER_FINANCES_LEDGER.costs, // $30/mo starting 2026-12-02
      manualRevenue: [{ id: "m1", label: "Claim #1", source: "clanker", amountUsd: 50, date: "2026-12-01", notes: "" }],
    };

    // uncollected = 0.01 * 2000 ($20) + 100k * 0.00005 ($5) = $25
    // active claimed = 1.25 * 2000 = $2500
    // all claimed = 2.0 * 2000 = $4000
    const sActive = summarizeFinances(ledger, clanker, SHOP_PRELAUNCH, PRICES, "2026-12-02");
    expect(sActive.monthlyBurnUsd).toBe(30);
    expect(sActive.totalCostsToDateUsd).toBe(30);
    expect(sActive.clanker.uncollectedUsd).toBe(25);
    expect(sActive.clanker.countedUsd).toBe(2525);
    expect(sActive.totalRevenueUsd).toBe(2525);
    expect(sActive.netPnlUsd).toBe(2495);
    // $30/mo / 30 days / 0.004 base creator rate = $250/day
    expect(sActive.breakEvenDailyWordVolumeUsd).toBe(250);
    // $30/mo / ($5 * 50% studio split = $2.50) = 12 sales/mo
    expect(sActive.breakEvenShopSalesAt5Usd).toBe(12);
    // 24h vol $1,000 * 0.004 * 30 = $120/mo
    expect(sActive.estMonthlyClankerAt24hVolUsd).toBe(120);

    const sUncol = summarizeFinances({ ...ledger, clankerMode: "uncollected-plus-manual" }, clanker, SHOP_PRELAUNCH, PRICES, "2026-12-02");
    expect(sUncol.clanker.countedUsd).toBe(75); // $25 uncollected + $50 manual

    const sAll = summarizeFinances({ ...ledger, clankerMode: "all-live" }, clanker, SHOP_PRELAUNCH, PRICES, "2026-12-02");
    expect(sAll.clanker.countedUsd).toBe(4025);

    const sManual = summarizeFinances({ ...ledger, clankerMode: "manual-only" }, null, SHOP_PRELAUNCH, PRICES, "2026-12-02");
    expect(sManual.clanker.countedUsd).toBe(50);
    expect(sManual.netPnlUsd).toBe(20);
  });

  it("never fakes $0 when a required live feed is unreadable", () => {
    const sNoClanker = summarizeFinances(STARTER_FINANCES_LEDGER, null, SHOP_PRELAUNCH, PRICES, "2026-12-02");
    expect(sNoClanker.clanker.known).toBe(false);
    expect(sNoClanker.totalRevenueUsd).toBeNull();
    expect(sNoClanker.netPnlUsd).toBeNull();

    const unreadShop: MainnetShopRevenue = { ...SHOP_PRELAUNCH, status: "unread", shopAddress: "0x0000000000000000000000000000000000000001", sales: null, grossUsdc: null, studioUsdc: null };
    const sUnreadShop = summarizeFinances(STARTER_FINANCES_LEDGER, clanker, unreadShop, PRICES, "2026-12-02");
    expect(sUnreadShop.shopRevenueUsd).toBeNull();
    expect(sUnreadShop.totalRevenueUsd).toBeNull();
    expect(sUnreadShop.netPnlUsd).toBeNull();
  });

  it("includes live mainnet Shop studio USDC revenue (6 decimals)", () => {
    const liveShop: MainnetShopRevenue = {
      status: "live",
      network: "Base",
      shopAddress: "0x0000000000000000000000000000000000000001",
      revenueWallet: "0x0000000000000000000000000000000000000002",
      revenueBps: 5000,
      sales: 10,
      grossUsdc: "50000000", // $50 gross
      studioUsdc: "25000000", // $25 studio share
    };
    const s = summarizeFinances({ ...STARTER_FINANCES_LEDGER, clankerMode: "manual-only" }, null, liveShop, PRICES, "2026-12-02");
    expect(s.shopRevenueUsd).toBe(25);
    expect(s.totalRevenueUsd).toBe(25);
    expect(s.netPnlUsd).toBe(-5);
  });

  it("builds monthly cashflow buckets accurately", () => {
    const ledger: FinancesLedger = {
      version: 1,
      clankerMode: "active-live",
      costs: [
        { id: "x", name: "X Premium", category: "social", cadence: "monthly", amountUsd: 30, startDate: "2026-10-02", endDate: null, active: true, notes: "" },
        { id: "g", name: "Gas", category: "gas", cadence: "one-time", amountUsd: 50, startDate: "2026-11-15", endDate: null, active: true, notes: "" },
      ],
      manualRevenue: [{ id: "r", label: "Sponsor", source: "sponsor", amountUsd: 200, date: "2026-11-20", notes: "" }],
    };
    const rows = buildMonthlyBreakdown(ledger, "2026-12-02", 4);
    expect(rows.map((r) => r.month)).toEqual(["2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(rows.map((r) => r.costsUsd)).toEqual([0, 30, 80, 30]);
    expect(rows.map((r) => r.manualRevenueUsd)).toEqual([0, 0, 200, 0]);
  });
});

// ── gated /api/admin/finances route ───────────────────────────────────────────
const OP = "0x1111111111111111111111111111111111111111";
const STRANGER = "0x2222222222222222222222222222222222222222";
const SECRET = "test-secret-that-is-at-least-32-characters-long";

const readValueMock = vi.fn();
const swapValueMock = vi.fn();
const fetchClankerMock = vi.fn();
const fetchPricesMock = vi.fn();
const readShopMock = vi.fn();

vi.mock("@/lib/auth/quickAuth", () => ({ getAuthedFid: async () => null }));
vi.mock("@/lib/db/appValues", () => ({
  readValue: (...args: unknown[]) => readValueMock(...args),
  swapValue: (...args: unknown[]) => swapValueMock(...args),
}));
vi.mock("@/lib/admin/financesServer", async (orig) => {
  const actual = await orig<typeof import("@/lib/admin/financesServer")>();
  return {
    ...actual,
    fetchClankerWordFees: (...args: unknown[]) => fetchClankerMock(...args),
    fetchFinancePrices: (...args: unknown[]) => fetchPricesMock(...args),
    readMainnetShopRevenue: (...args: unknown[]) => readShopMock(...args),
  };
});

describe("/api/admin/finances route", () => {
  beforeEach(() => {
    vi.stubEnv("PROFILE_SESSION_SECRET", SECRET);
    vi.stubEnv("NEXT_PUBLIC_ADMIN_WALLETS", OP);
    vi.stubEnv("NEXT_PUBLIC_ADMIN_FIDS", "");
    vi.stubEnv("NEXT_PUBLIC_ADMIN_OPEN", "1");
    readValueMock.mockReset().mockResolvedValue({ ok: true, value: null, rev: 0, updatedAt: null, updatedBy: null });
    swapValueMock.mockReset().mockResolvedValue("swapped");
    fetchClankerMock.mockReset().mockResolvedValue(parseClankerFees(SAMPLE_CLANKER_API));
    fetchPricesMock.mockReset().mockResolvedValue(PRICES);
    readShopMock.mockReset().mockResolvedValue(SHOP_PRELAUNCH);
  });

  it("refuses unauthenticated GET and POST without touching DB or external feeds", async () => {
    const route = await import("@/app/api/admin/finances/route");
    const rGet = await route.GET(new Request("http://localhost/api/admin/finances"));
    const rPost = await route.POST(
      new Request("http://localhost/api/admin/finances", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ledger: STARTER_FINANCES_LEDGER, rev: 0 }),
      }),
    );
    expect(rGet.status).toBe(401);
    expect(rPost.status).toBe(401);
    expect(rGet.headers.get("cache-control")).toBe("no-store");
    expect(readValueMock).not.toHaveBeenCalled();
    expect(fetchClankerMock).not.toHaveBeenCalled();
  });

  it("refuses non-operator wallet session with 403", async () => {
    const route = await import("@/app/api/admin/finances/route");
    const token = issueSession(SECRET, STRANGER).token;
    const res = await route.GET(
      new Request("http://localhost/api/admin/finances", { headers: { "x-lexigotchi-session": token } }),
    );
    expect(res.status).toBe(403);
    expect(readValueMock).not.toHaveBeenCalled();
  });

  it("serves starter ledger on GET and persists validated updates via swapValue on POST", async () => {
    const route = await import("@/app/api/admin/finances/route");
    const token = issueSession(SECRET, OP).token;

    const rGet = await route.GET(
      new Request("http://localhost/api/admin/finances", { headers: { "x-lexigotchi-session": token } }),
    );
    expect(rGet.status).toBe(200);
    expect(rGet.headers.get("cache-control")).toBe("no-store");
    const getBody = await rGet.json();
    expect(getBody.isStarter).toBe(true);
    expect(getBody.ledger.costs[0].amountUsd).toBe(30);

    // Invalid POST rejected with 400
    const rBad = await route.POST(
      new Request("http://localhost/api/admin/finances", {
        method: "POST",
        headers: { "content-type": "application/json", "x-lexigotchi-session": token },
        body: JSON.stringify({ ledger: { clankerMode: "nope" }, rev: 0 }),
      }),
    );
    expect(rBad.status).toBe(400);
    expect(swapValueMock).not.toHaveBeenCalled();

    // Valid POST calls swapValue on admin.finances.ledger
    const rOk = await route.POST(
      new Request("http://localhost/api/admin/finances", {
        method: "POST",
        headers: { "content-type": "application/json", "x-lexigotchi-session": token },
        body: JSON.stringify({ ledger: STARTER_FINANCES_LEDGER, rev: 0 }),
      }),
    );
    expect(rOk.status).toBe(200);
    expect(swapValueMock).toHaveBeenCalledWith(FINANCES_LEDGER_KEY, 0, STARTER_FINANCES_LEDGER, OP);

    // Conflict returns 409
    swapValueMock.mockResolvedValueOnce("lost");
    const rConflict = await route.POST(
      new Request("http://localhost/api/admin/finances", {
        method: "POST",
        headers: { "content-type": "application/json", "x-lexigotchi-session": token },
        body: JSON.stringify({ ledger: STARTER_FINANCES_LEDGER, rev: 0 }),
      }),
    );
    expect(rConflict.status).toBe(409);
  });
});
