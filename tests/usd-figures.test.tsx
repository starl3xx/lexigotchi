// @vitest-environment jsdom
/**
 * Dollar figures beside $WORD amounts (lib/usdFigure, the game's usdApprox / wordAndUsd, UsdNote):
 * "≈$1.00", read "at current $WORD price" (decisions.md #80, refined in #120 / U1).
 *
 * What must hold:
 *   - no figure without a LIVE price (the cell starts at June's constant), or with a stale one;
 *   - the test game names its unit "test $WORD" beside every figure;
 *   - `UsdLine` renders a quiet "≈$0.25" by default under decision-point CTAs & pots, and appends
 *     "at current $WORD price" when `withNote` is set (BalanceSheet);
 *   - the canonical "Dollar figures (≈) are at current $WORD price." note lives in CheatSheet
 *     (Prices & odds tab) and BalanceSheet, rather than repeating across every screen;
 *   - dense Dictionary grids omit per-card dollar clutter.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { USD_NOTE, USD_STALE_MS, approxUsd } from "@/lib/usdFigure";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("approxUsd", () => {
  const NOW = 1_800_000_000_000;
  const price = { usd: 0.000_000_258, fetchedAt: NOW - 30_000 };

  it("says an amount at the live price", () => {
    expect(approxUsd(3_878_222, price, NOW)).toMatch(/^≈\$1\.0\d$/); // a pack, about $1
    expect(approxUsd(969_555, price, NOW)).toBe("≈$0.25"); // a roll
    expect(approxUsd(50_000_000, price, NOW)).toBe("≈$13"); // a balance ($12.90)
    expect(approxUsd(9_400_000_000, price, NOW)).toBe("≈$2.4K"); // a pot
  });

  it("says under a cent as under a cent, never ≈$0.00, and nothing as ≈$0.00", () => {
    expect(approxUsd(10_000, price, NOW)).toBe("<$0.01");
    expect(approxUsd(0, price, NOW)).toBe("≈$0.00");
  });

  it("gives no figure for an unknown amount, or without a live price, or with a stale one", () => {
    expect(approxUsd(null, price, NOW)).toBeNull();
    expect(approxUsd(Number.NaN, price, NOW)).toBeNull();
    expect(approxUsd(-5, price, NOW)).toBeNull();
    expect(approxUsd(3_878_222, null, NOW)).toBeNull();
    expect(approxUsd(3_878_222, { ...price, usd: 0 }, NOW)).toBeNull();
    expect(approxUsd(3_878_222, { ...price, fetchedAt: NOW - USD_STALE_MS - 1 }, NOW)).toBeNull();
  });
});

/** The game's helpers, on the network named, with or without a live price. */
async function gameOn(chainId: "84532" | "8453", live: number | null) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", chainId);
  const params = await import("@/lib/params");
  if (live !== null) params.setLiveWordUsd(live, Date.now());
  const state = await import("@/components/game/state");
  const note = await import("@/components/game/UsdNote");
  return { ...state, ...note };
}

describe("in the test game", () => {
  it("names test $WORD, with its figure, once the price is live", async () => {
    const g = await gameOn("84532", 0.000_000_258);
    const chain = { chainBacked: true };
    expect(g.isTestWord(chain)).toBe(true);
    expect(g.wordUnit(chain)).toBe("test $WORD");
    expect(g.wordAndUsd(chain, 969_555)).toBe("969.6K test $WORD (≈$0.25)");
    // the practice game on the same build plays the real prices' preview: plain $WORD
    expect(g.wordUnit({ chainBacked: false })).toBe("$WORD");
  });

  it("shows no figure before the oracle answers: June's constant is no current price", async () => {
    const g = await gameOn("84532", null);
    expect(g.usdApprox(969_555)).toBeNull();
    expect(g.wordAndUsd({ chainBacked: true }, 969_555)).toBe("969.6K test $WORD");
    render(
      <>
        <g.UsdNote />
        <g.UsdLine word={969_555} />
        <g.UsdLine word={969_555} withNote />
        <g.UsdFig word={969_555} />
      </>,
    );
    expect(document.body.textContent).toBe("");
  });

  it("renders quiet UsdLine by default, and carries USD_NOTE with withNote or UsdNote", async () => {
    const g = await gameOn("84532", 0.000_000_258);
    render(
      <>
        <g.UsdLine word={969_555} />
        <g.UsdLine word={969_555} withNote />
        <g.UsdNote />
      </>,
    );
    expect(screen.getByText("≈$0.25")).toBeTruthy();
    expect(screen.getByText(`≈$0.25 ${USD_NOTE}`)).toBeTruthy();
    expect(screen.getByText(`Dollar figures (≈) are ${USD_NOTE}.`)).toBeTruthy();
  });
});

describe("in the real game", () => {
  it("names $WORD, with the same figure", async () => {
    const g = await gameOn("8453", 0.000_000_258);
    expect(g.wordUnit({ chainBacked: true })).toBe("$WORD");
    expect(g.wordAndUsd({ chainBacked: true }, 969_555)).toBe("969.6K $WORD (≈$0.25)");
  });
});

describe("U1 centralized USD note and clean surfaces (decisions.md #120)", () => {
  const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

  it("keeps the canonical USD note in CheatSheet and BalanceSheet", () => {
    expect(read("src/components/game/sheets/CheatSheet.tsx")).toContain("<UsdNote");
    expect(read("src/components/game/sheets/BalanceSheet.tsx")).toContain("<UsdLine word={state.balance} withNote");
  });

  it("keeps quiet UsdLine and unit labels on the Jackpot and Bounty pages", () => {
    const jackpot = read("src/components/game/screens/JackpotScreen.tsx");
    expect(jackpot).toContain("{state.potsKnown && <UsdLine word={state.jackpotPot}");
    expect(jackpot).toContain('<div className="text-xs text-ink/70">{wordUnit(state)}</div>');
    const bounty = read("src/components/game/screens/BountySection.tsx");
    expect(bounty).toContain("{state.potsKnown && <UsdLine word={POOL}");
    expect(bounty).toContain("{wordUnit(state)} pool · fresh theme each week");
  });

  it("omits per-card USD clutter and UsdNote from the Dictionary grid", () => {
    const dict = read("src/components/game/screens/DictionaryScreen.tsx");
    expect(dict).not.toContain("<UsdNote");
    expect(dict).not.toContain("usd={usdApprox}");
  });
});
