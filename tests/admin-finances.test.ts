import { beforeEach, describe, expect, it, vi } from "vitest";
import { issueSession } from "@/lib/profile/session";
import {
  FINANCES_LEDGER_KEY,
  STARTER_FINANCES_LEDGER,
  billingCyclesElapsed,
  buildMonthlyBreakdown,
  checkFinancesLedger,
  costItemStatus,
  financesLedgerOf,
  itemAccruedCostUsd,
  itemMonthlyBurnUsd,
  nextRestartDateYmd,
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
  it("starts with X Premium ($32.10/mo with tax) and since-baseline mode excluding prior Clanker fees", () => {
    const res = checkFinancesLedger(STARTER_FINANCES_LEDGER);
    expect(res.ok).toBe(true);
    expect(STARTER_FINANCES_LEDGER.clankerMode).toBe("since-baseline");
    expect(STARTER_FINANCES_LEDGER.clankerBaseline).not.toBeNull();
    expect(STARTER_FINANCES_LEDGER.costs[0]).toMatchObject({
      name: "X Premium (@lexigotchi)",
      cadence: "monthly",
      amountUsd: 32.1,
      endDate: null,
    });
  });

  it("rejects malformed amounts, dates, duplicates, and invalid modes", () => {
    const bad = checkFinancesLedger({
      version: 1,
      clankerMode: "bogus",
      costs: [
        { id: "a", name: "", category: "social", cadence: "monthly", amountUsd: -5, startDate: "2026-13-01", endDate: null, notes: "" },
        { id: "a", name: "Dup", category: "social", cadence: "monthly", amountUsd: 10, startDate: "2026-12-10", endDate: "2026-12-01", notes: "" },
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
        { id: "ok", name: "Vercel", category: "infra", cadence: "monthly", amountUsd: 20, startDate: "2026-12-01", endDate: null, notes: "" },
        { id: "bad", name: "", category: "infra", cadence: "monthly", amountUsd: -1, startDate: "nope", endDate: null, notes: "" },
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

  it("derives status, monthly burn, and accrued cost purely from startDate and endDate", () => {
    const monthly: CostItem = { id: "x", name: "X Premium", category: "social", cadence: "monthly", amountUsd: 30, startDate: "2026-10-02", endDate: null, notes: "" };
    const future: CostItem = { id: "f", name: "Future plan", category: "infra", cadence: "monthly", amountUsd: 50, startDate: "2027-01-01", endDate: null, notes: "" };
    const endedToday: CostItem = { id: "et", name: "Cancelled today", category: "infra", cadence: "monthly", amountUsd: 40, startDate: "2026-10-01", endDate: "2026-12-02", notes: "" };
    const ended: CostItem = { id: "e", name: "Old tool", category: "infra", cadence: "monthly", amountUsd: 20, startDate: "2026-09-01", endDate: "2026-10-15", notes: "" };
    const plannedStop: CostItem = { id: "ps", name: "Promo", category: "marketing", cadence: "monthly", amountUsd: 25, startDate: "2026-11-01", endDate: "2027-02-01", notes: "" };
    const yearly: CostItem = { id: "d", name: "Domain", category: "domain", cadence: "yearly", amountUsd: 60, startDate: "2026-01-01", endDate: null, notes: "" };
    const once: CostItem = { id: "g", name: "Gas", category: "gas", cadence: "one-time", amountUsd: 100, startDate: "2026-11-10", endDate: null, notes: "" };

    expect(costItemStatus(monthly, "2026-12-02")).toBe("active");
    expect(costItemStatus(future, "2026-12-02")).toBe("scheduled");
    expect(costItemStatus(endedToday, "2026-12-02")).toBe("ended");
    expect(costItemStatus(ended, "2026-12-02")).toBe("ended");
    expect(costItemStatus(plannedStop, "2026-12-02")).toBe("active");
    expect(costItemStatus(once, "2026-12-02")).toBe("one-time");

    expect(itemMonthlyBurnUsd(monthly, "2026-12-02")).toBe(30);
    expect(itemMonthlyBurnUsd(future, "2026-12-02")).toBe(0);
    expect(itemMonthlyBurnUsd(endedToday, "2026-12-02")).toBe(0);
    expect(itemMonthlyBurnUsd(ended, "2026-12-02")).toBe(0);
    expect(itemMonthlyBurnUsd(plannedStop, "2026-12-02")).toBe(25);
    expect(itemMonthlyBurnUsd(yearly, "2026-12-02")).toBe(5);
    expect(itemMonthlyBurnUsd(once, "2026-12-02")).toBe(0);

    expect(itemAccruedCostUsd(monthly, "2026-12-02")).toBe(90); // Oct, Nov, Dec
    expect(itemAccruedCostUsd(future, "2026-12-02")).toBe(0);
    expect(itemAccruedCostUsd(endedToday, "2026-12-02")).toBe(120); // Oct, Nov, Dec paid; stops accruing in Jan
    expect(itemAccruedCostUsd(endedToday, "2027-04-01")).toBe(120);
    expect(itemAccruedCostUsd(ended, "2026-12-02")).toBe(40); // Sep, Oct
    expect(itemAccruedCostUsd(yearly, "2026-12-02")).toBe(60);
    expect(itemAccruedCostUsd(once, "2026-12-02")).toBe(100);
    expect(itemAccruedCostUsd(once, "2026-10-09")).toBe(0);
  });

  it("computes nextRestartDateYmd past the final paid cycle so restarting never double-bills", () => {
    // Started Dec 2, ended Dec 3 (1 monthly cycle paid covering Dec 2 .. Jan 1).
    const endedDec3: CostItem = { id: "x", name: "X Premium", category: "social", cadence: "monthly", amountUsd: 30, startDate: "2026-12-02", endDate: "2026-12-03", notes: "" };
    // Restarting Dec 10 schedules the new span for Jan 2 (after the already-paid cycle).
    expect(nextRestartDateYmd(endedDec3, "2026-12-10")).toBe("2027-01-02");
    // Restarting Mar 10 starts Mar 10 (after the already-paid cycle, with no gap backfill).
    expect(nextRestartDateYmd(endedDec3, "2027-03-10")).toBe("2027-03-10");
    // Month-end clamping: started Jan 31, ended Jan 31 (1 cycle) -> next cycle Feb 28.
    const jan31: CostItem = { id: "j", name: "Sub", category: "infra", cadence: "monthly", amountUsd: 10, startDate: "2026-01-31", endDate: "2026-01-31", notes: "" };
    expect(nextRestartDateYmd(jan31, "2026-02-05")).toBe("2026-02-28");
  });
});

describe("Clanker fees parser", () => {
  it("parses Clanker v4 fee configuration, deduplicates recipient slots, and separates active vs all earned WETH", () => {
    const parsed = parseClankerFees(SAMPLE_CLANKER_API)!;
    expect(parsed).not.toBeNull();
    expect(parsed.feeConfig.type).toBe("dynamic");
    expect(parsed.feeConfig.baseFeePct).toBe(0.5);
    expect(parsed.feeConfig.maxFeePct).toBe(5);
    expect(parsed.feeConfig.protocolFeePct).toBe(0.1);
    expect(parsed.feeConfig.sniperStartPct).toBe(60);
    expect(parsed.feeConfig.sniperEndPct).toBe(0);
    expect(parsed.feeConfig.sniperDecaySeconds).toBe(120);

    expect(parsed.feeConfig.recipients).toHaveLength(1);
    expect(parsed.feeConfig.recipients[0]).toMatchObject({ bps: 10_000, slots: 4 });

    expect(parsed.earned.totalWeth).toBeCloseTo(2.0, 6);
    expect(parsed.earned.activeRecipientsWeth).toBeCloseTo(1.25, 6);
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

describe("the launch-night double count (the owner, 2026-12-22)", () => {
  // Clanker's real answer that night: `claimed` already held the whole uncollected amount.
  const night = parseClankerFees({
    ...SAMPLE_CLANKER_API,
    claimed: { total: "2900877918028343671", byRecipient: { "0xaee1ee60f8534cbfbbe856feb9655d0c4ed35d38": "1790509041916922790" }, claimCount: 4 },
    uncollected: { perRecipient: {}, totalPaired: "483548926457709967", totalClanker: "80479532810851400888527724" },
  })!;
  const oldLedger = { ...STARTER_FINANCES_LEDGER, clankerBaseline: { asOf: "2026-12-02", weth: 1.3117785947122766 } };

  it("counts the uncollected WETH once, and reads the baseline saved with the double count as the corrected one", () => {
    const { clanker } = summarizeFinances(financesLedgerOf(oldLedger), night, SHOP_PRELAUNCH, PRICES, "2026-12-22");
    expect(clanker.newWethSinceBaseline).toBeCloseTo(0.4836, 4); // was 0.9623
    expect(clanker.activeClaimedWeth).toBeCloseTo(1.306967, 4); // what the wallet's transfers add up to
  });

  it("leaves a baseline the owner set as it is", () => {
    const own = { asOf: "2026-12-22", weth: 1.5 };
    expect(financesLedgerOf({ ...oldLedger, clankerBaseline: own }).clankerBaseline).toEqual(own);
  });
});

describe("P&L summary and unknown-is-not-no invariants", () => {
  const clanker: ClankerWordFees = parseClankerFees(SAMPLE_CLANKER_API)!;

  it("computes P&L across all 5 Clanker modes, baseline delta across claims, and break-even math", () => {
    const ledger: FinancesLedger = {
      version: 1,
      clankerMode: "active-live",
      clankerBaseline: { asOf: "2026-12-02", weth: 1.25 }, // the active recipient's lifetime WETH, its 0.01 uncollected included
      costs: STARTER_FINANCES_LEDGER.costs, // $32.10/mo starting 2026-12-02
      manualRevenue: [{ id: "m1", label: "Claim #1", source: "clanker", amountUsd: 50, date: "2026-12-01", notes: "" }],
    };

    // since-baseline excludes all pre-existing Clanker fees ($0 revenue right at baseline)
    const sBaselineAtStart = summarizeFinances({ ...ledger, clankerMode: "since-baseline" }, clanker, SHOP_PRELAUNCH, PRICES, "2026-12-02");
    expect(sBaselineAtStart.clanker.newWethSinceBaseline).toBe(0);
    expect(sBaselineAtStart.clanker.sinceBaselineUsd).toBe(0);
    expect(sBaselineAtStart.totalRevenueUsd).toBe(0);
    expect(sBaselineAtStart.netPnlUsd).toBe(-32.1);
    expect(sBaselineAtStart.uncollectedRunwayMonths).toBe(0);

    // New fees after baseline (+0.05 WETH = $100) count in P&L and survive being claimed without changing total
    const clankerAfterSwaps: ClankerWordFees = {
      ...clanker,
      earned: { ...clanker.earned, activeRecipientsWeth: 1.3 }, // Clanker's API raises BOTH figures by the same 0.05
      uncollected: { ...clanker.uncollected, totalWeth: 0.06 },
    };
    const clankerAfterClaim: ClankerWordFees = {
      ...clanker,
      earned: { ...clanker.earned, activeRecipientsWeth: 1.3 },
      uncollected: { ...clanker.uncollected, totalWeth: 0 }, // claimed: only the uncollected figure falls
    };
    expect(summarizeFinances({ ...ledger, clankerMode: "since-baseline" }, clankerAfterSwaps, SHOP_PRELAUNCH, PRICES, "2026-12-02").clanker.countedUsd).toBe(100);
    expect(summarizeFinances({ ...ledger, clankerMode: "since-baseline" }, clankerAfterClaim, SHOP_PRELAUNCH, PRICES, "2026-12-02").clanker.countedUsd).toBe(100);

    // since-baseline with no baseline set returns unknown (null), never $0
    const sNoBaseline = summarizeFinances({ ...ledger, clankerMode: "since-baseline", clankerBaseline: null }, clanker, SHOP_PRELAUNCH, PRICES, "2026-12-02");
    expect(sNoBaseline.clanker.known).toBe(false);
    expect(sNoBaseline.totalRevenueUsd).toBeNull();

    // uncollected = 0.01 * 2000 ($20) + 100k * 0.00005 ($5) = $25
    // active earned = 1.25 * 2000 = $2500, of which $20 is the uncollected WETH (claimed: 1.24 WETH)
    // all earned = 2.0 * 2000 = $4000
    const sActive = summarizeFinances(ledger, clanker, SHOP_PRELAUNCH, PRICES, "2026-12-02");
    expect(sActive.monthlyBurnUsd).toBe(32.1);
    expect(sActive.totalCostsToDateUsd).toBe(32.1);
    expect(sActive.clanker.uncollectedUsd).toBe(25);
    expect(sActive.clanker.countedUsd).toBe(2505);
    expect(sActive.totalRevenueUsd).toBe(2505);
    expect(sActive.netPnlUsd).toBe(2472.9);
    // $32.10/mo / 30 days / 0.005 base creator rate = $214/day
    expect(sActive.breakEvenDailyWordVolumeUsd).toBe(214);
    // $32.10/mo / ($5 * 80% studio split = $4.00) = 9 sales/mo
    expect(sActive.breakEvenShopSalesAt5Usd).toBe(9);
    // 24h vol $1,000 * 0.005 * 30 = $150/mo
    expect(sActive.estMonthlyClankerAt24hVolUsd).toBe(150);

    const sUncol = summarizeFinances({ ...ledger, clankerMode: "uncollected-plus-manual" }, clanker, SHOP_PRELAUNCH, PRICES, "2026-12-02");
    expect(sUncol.clanker.countedUsd).toBe(75); // $25 uncollected + $50 manual

    const sAll = summarizeFinances({ ...ledger, clankerMode: "all-live" }, clanker, SHOP_PRELAUNCH, PRICES, "2026-12-02");
    expect(sAll.clanker.countedUsd).toBe(4005);

    const sManual = summarizeFinances({ ...ledger, clankerMode: "manual-only" }, null, SHOP_PRELAUNCH, PRICES, "2026-12-02");
    expect(sManual.clanker.countedUsd).toBe(50);
    expect(sManual.netPnlUsd).toBe(17.9);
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
    expect(s.netPnlUsd).toBe(-7.1);
  });

  it("builds monthly cashflow buckets accurately", () => {
    const ledger: FinancesLedger = {
      version: 1,
      clankerMode: "since-baseline",
      clankerBaseline: null,
      costs: [
        { id: "x", name: "X Premium", category: "social", cadence: "monthly", amountUsd: 30, startDate: "2026-10-02", endDate: null, notes: "" },
        { id: "g", name: "Gas", category: "gas", cadence: "one-time", amountUsd: 50, startDate: "2026-11-15", endDate: null, notes: "" },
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
    expect(getBody.ledger.costs[0].amountUsd).toBe(32.1);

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
