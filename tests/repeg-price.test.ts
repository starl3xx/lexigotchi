/**
 * The price keeper's price and its run (decisions.md #78): the onchain read's arithmetic, the
 * cross-check that must pass before money moves, the day's history behind the rolling cap, and the
 * five-minute cron, which does nothing without its own key.
 */
import { describe, it, expect, vi } from "vitest";
import { stringToHex } from "viem";
import { MAX_FEED_AGE_S, wethPerWord, wordPriceFrom } from "@/lib/oracle/onchainWordPrice";
import { AGREE_BPS, CROSS_CHECK_MAX_AGE_MS, checkedPrice, readCrossCheck } from "@/lib/oracle/repegPrice";
import { parseDexScreener, type CrossCheck } from "@/lib/oracle/dexScreener";
import { COOLDOWN_WAIT_S, PRICE_IDS, REPEG_COOLDOWN_S, cooldownWait, dayRefsFrom } from "@/lib/keeper/repegRun";
import { DEFAULT_JOBS, KNOWN_JOBS, jobsFrom } from "@/lib/keeper/jobList";
import vercel from "../vercel.json";

// Read from Base mainnet on 2026-11-28: the WORD/WETH v4 pool's slot0, and Chainlink's ETH/USD.
const SQRT_PRICE = 992934878829948373000391n;
const ETH_ANSWER = 163887000000n; // $1,638.87, 8 decimals
const NOW = 1_795_913_000;

const gecko = (priceUsd: number): CrossCheck => ({ priceUsd, reserveUsd: 13_648, source: "geckoterminal" });

describe("the onchain $WORD price", () => {
  it("reads WETH per WORD from the pool with WORD as currency0, as GeckoTerminal's own quote says", () => {
    // GeckoTerminal's "base token price in quote token" for this pool was 1.5633e-10 at about the
    // same time: the same order of magnitude and side, so WORD is currency0 (inverted it would be ~6e9).
    expect(wethPerWord(SQRT_PRICE)).toBeCloseTo(1.5707e-10, 13);
    expect(Math.abs(wethPerWord(SQRT_PRICE) / 1.5633e-10 - 1)).toBeLessThan(0.01);
  });

  it("is the pool's ratio times Chainlink's ETH/USD", () => {
    const p = wordPriceFrom({ sqrtPriceX96: SQRT_PRICE, ethAnswer: ETH_ANSWER, feedUpdatedAt: BigInt(NOW - 60), nowS: NOW });
    expect(p?.ethUsd).toBe(1638.87);
    expect(p?.priceUsd).toBeCloseTo(2.5741e-7, 10);
  });

  it("refuses a stale feed, a zero, or a negative answer", () => {
    expect(wordPriceFrom({ sqrtPriceX96: SQRT_PRICE, ethAnswer: ETH_ANSWER, feedUpdatedAt: BigInt(NOW - MAX_FEED_AGE_S - 1), nowS: NOW })).toBeNull();
    expect(wordPriceFrom({ sqrtPriceX96: 0n, ethAnswer: ETH_ANSWER, feedUpdatedAt: BigInt(NOW), nowS: NOW })).toBeNull();
    expect(wordPriceFrom({ sqrtPriceX96: SQRT_PRICE, ethAnswer: -1n, feedUpdatedAt: BigInt(NOW), nowS: NOW })).toBeNull();
  });
});

describe("the cross-check", () => {
  const onchain = wordPriceFrom({ sqrtPriceX96: SQRT_PRICE, ethAnswer: ETH_ANSWER, feedUpdatedAt: BigInt(NOW), nowS: NOW })!;

  it("passes the onchain price, with GeckoTerminal's depth, when the two agree", () => {
    const c = checkedPrice(onchain, gecko(2.5724e-7));
    expect(c.ok).toBe(true);
    if (c.ok) expect(c.live).toEqual({ priceUsd: onchain.priceUsd, reserveUsd: 13_648, source: "onchain" });
  });

  it("moves nothing when they disagree by more than 5%, or when either is missing", () => {
    expect(AGREE_BPS).toBe(500);
    expect(checkedPrice(onchain, gecko(2.5741e-7 * 1.06))).toMatchObject({ ok: false, reason: "sources_disagree" });
    expect(checkedPrice(onchain, gecko(2.5741e-7 * 0.94))).toMatchObject({ ok: false, reason: "sources_disagree" });
    expect(checkedPrice(null, gecko(2.5724e-7))).toMatchObject({ ok: false, reason: "no_onchain_price" });
    expect(checkedPrice(onchain, null)).toMatchObject({ ok: false, reason: "no_crosscheck" });
  });

  it("takes DexScreener's deepest Base pair of $WORD when GeckoTerminal can't answer", () => {
    // DexScreener's answer for $WORD on 2026-11-28, trimmed.
    const json = { pairs: [
      { chainId: "base", baseToken: { address: "0x304e649e69979298BD1AEE63e175ADf07885fb4b" }, priceUsd: "0.0000002587", liquidity: { usd: 19805.91, base: 63353337319 } },
      { chainId: "base", baseToken: { address: "0x304e649e69979298BD1AEE63e175ADf07885fb4b" }, priceUsd: "0.0000009", liquidity: { usd: 16 } },
      { chainId: "ethereum", baseToken: { address: "0x304e649e69979298BD1AEE63e175ADf07885fb4b" }, priceUsd: "1", liquidity: { usd: 1e9 } },
    ] };
    const check = parseDexScreener(json)!;
    expect(check.source).toBe("dexscreener");
    expect(check.priceUsd).toBe(2.587e-7);
    expect(check.reserveUsd).toBeCloseTo(63353337319 * 2.587e-7, 2);
    expect(checkedPrice(onchain, check)).toMatchObject({ ok: true, checkedBy: "dexscreener" });
    expect(parseDexScreener({ pairs: [] })).toBeNull();
    expect(parseDexScreener("nope")).toBeNull();
  });
});

describe("the day's history (the rolling cap's reference)", () => {
  const ev = (item: keyof typeof PRICE_IDS, oldPrice: bigint, blockNumber: bigint, logIndex = 0) => ({
    priceId: stringToHex(PRICE_IDS[item], { size: 32 }), oldPrice, blockNumber, logIndex,
  });

  it("takes each price's OLDEST move in the window, and nothing for a price that didn't move", () => {
    const refs = dayRefsFrom([ev("pack", 120n, 30n), ev("pack", 100n, 10n), ev("daily", 7n, 20n), ev("pack", 110n, 10n, 1)], ["pack", "daily", "roll"]);
    expect(refs).toEqual({ pack: 100n, daily: 7n }); // no roll: it didn't move in the window
  });

  it("names each price as its contract's event does", () => {
    expect(PRICE_IDS).toEqual({ pack: "packPrice", daily: "dailyPrice", roll: "rollPrice", claim: "claimPrice", snack: "snackPrice", prestige: "prestigeFee", prestigeSnack: "snackCost" });
    expect(dayRefsFrom([ev("prestigeSnack", 9n, 1n)], ["prestige", "prestigeSnack"])).toEqual({ prestigeSnack: 9n });
  });
});

describe("one runner: the five-minute cron", () => {
  it("is scheduled every five minutes, the contracts' own cooldown", () => {
    expect(vercel.crons).toContainEqual({ path: "/api/cron/repeg", schedule: "*/5 * * * *" });
  });

  it("is not in the daily keeper's defaults (two runners would race one key), but stays a job by hand", () => {
    expect(DEFAULT_JOBS).not.toContain("repeg");
    expect(jobsFrom(undefined)).not.toContain("repeg");
    expect(KNOWN_JOBS).toContain("repeg");
  });

  it("does nothing without its own key, and reads no price", async () => {
    const { runRepeg } = await import("@/lib/keeper/repegRun");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await expect(runRepeg({ dry: false, env: {} })).resolves.toEqual({ status: "no_key" });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("refuses a caller without the cron secret", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const { GET } = await import("@/app/api/cron/repeg/route");
    const res = await GET(new Request("http://x/api/cron/repeg"));
    expect(res.status).toBe(401);
    vi.unstubAllEnvs();
  });
});

describe("a stale GeckoTerminal answer is no cross-check (Bugbot on #368)", () => {
  const NOW = 1_800_000_000_000;
  const gecko = (fetchedAt: number | null, source: "geckoterminal" | "fallback" = "geckoterminal") => async () =>
    ({ priceUsd: 0.0001, reserveUsd: 9_000, source, fetchedAt }) as Awaited<ReturnType<typeof import("@/lib/oracle/wordPrice").fetchWordPrice>>;
  const dex = vi.fn(async (): Promise<CrossCheck> => ({ priceUsd: 0.00011, reserveUsd: 8_000, source: "dexscreener" }));

  it("uses a fresh GeckoTerminal answer and never asks DexScreener", async () => {
    dex.mockClear();
    const c = await readCrossCheck({ gecko: gecko(NOW - 30_000), dex, now: () => NOW });
    expect(c?.source).toBe("geckoterminal");
    expect(dex).not.toHaveBeenCalled();
  });

  it("asks DexScreener when GeckoTerminal's answer is a kept old one", async () => {
    dex.mockClear();
    const c = await readCrossCheck({ gecko: gecko(NOW - CROSS_CHECK_MAX_AGE_MS - 1), dex, now: () => NOW });
    expect(c?.source).toBe("dexscreener");
    expect(dex).toHaveBeenCalledTimes(1);
  });

  it("asks DexScreener when GeckoTerminal has only the fallback constant", async () => {
    dex.mockClear();
    expect((await readCrossCheck({ gecko: gecko(null, "fallback"), dex, now: () => NOW }))?.source).toBe("dexscreener");
  });
});

describe("a cooldown about to end is waited for, so a move every five minutes isn't every ten (Bugbot on #368)", () => {
  const NOW = 1_800_000_000;
  it("moves now when the cooldown is over or the contract never moved", () => {
    expect(cooldownWait(0n, NOW)).toBe(0);
    expect(cooldownWait(BigInt(NOW - REPEG_COOLDOWN_S), NOW)).toBe(0);
  });
  it("waits the seconds left when the last move landed just after the last run began", () => {
    expect(cooldownWait(BigInt(NOW - REPEG_COOLDOWN_S + 12), NOW)).toBe(12);
    expect(cooldownWait(BigInt(NOW - REPEG_COOLDOWN_S + COOLDOWN_WAIT_S), NOW)).toBe(COOLDOWN_WAIT_S);
  });
  it("skips a contract that moved too recently to wait for", () => {
    expect(cooldownWait(BigInt(NOW - REPEG_COOLDOWN_S + COOLDOWN_WAIT_S + 1), NOW)).toBeNull();
    expect(cooldownWait(BigInt(NOW - 5), NOW)).toBeNull();
  });
  it("fits a full wait inside the route's time", async () => {
    const route = await import("@/app/api/cron/repeg/route");
    expect(route.maxDuration).toBeGreaterThanOrEqual(60 + COOLDOWN_WAIT_S);
  });
});
