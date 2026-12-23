// @vitest-environment jsdom
/**
 * Guardrails for the Weekend Letterpress screen (Pre-launch, Closed Prep, and Open Live),
 * pure weekend schedule math, opening announcement logic, and navigation wiring.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FORGE_MULTIPLE, GRAILS, LETTER_FORGE_CAP, TOTAL_FORGE_CAP } from "@/lib/economy";
import {
  buildGrailPool,
  computeWeekendWindow,
  formatCountdown,
  freeLowercaseCounts,
  type LetterpressStatus,
} from "@/lib/letterpress";
import { letterpressOpenEvent } from "@/lib/notify/letterpress";
import { letterpressCommitDigest, letterpressRevealDigest } from "@/lib/onchain/digests";

// These tests are about a network with no contracts (tests/helpers/practiceRegistry).
vi.mock("../config/deployments.json", async (orig) => (await import("./helpers/practiceRegistry")).practiceRegistry(orig));

vi.mock("wagmi", () => ({
  useAccount: () => ({ address: undefined, connector: undefined }),
}));

const { GameCtx } = await import("@/components/game/state");
const { LetterpressScreen, LetterpressClosedView, LetterpressOpenView } = await import(
  "@/components/game/screens/LetterpressScreen"
);
const { LetterpressTheater } = await import("@/components/game/LetterpressTheater");

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(cleanup);

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const SAT_DEC_5_2026 = 1796428800; // Sat 2026-12-05 00:00:00 UTC

function sampleStatus(over: Partial<LetterpressStatus> = {}): LetterpressStatus {
  const { pool, totalLeft } = buildGrailPool([], []);
  return {
    deployed: true,
    paused: false,
    window: { open: false, windowId: 2971, opensAt: SAT_DEC_5_2026, closesAt: SAT_DEC_5_2026 + 48 * 3600 },
    maxPerProfile: 2,
    used: 0,
    windowCap: 0,
    windowCount: 0,
    priceWei: (8_500_000n * 10n ** 18n).toString(),
    priceWord: 8_500_000,
    pendingPresses: 0,
    remainingPool: totalLeft,
    pool,
    ...over,
  };
}

describe("Letterpress pure weekend schedule, readiness, digests, and alerts", () => {
  it("opens Saturday 00:00 UTC for 48 hours and closes Monday 00:00 UTC", () => {
    const fri = computeWeekendWindow(SAT_DEC_5_2026 - 6 * 3600);
    expect(fri.open).toBe(false);
    expect(fri.opensAt).toBe(SAT_DEC_5_2026);
    expect(fri.closesAt).toBe(SAT_DEC_5_2026 + 48 * 3600);

    const sat = computeWeekendWindow(SAT_DEC_5_2026);
    expect(sat.open).toBe(true);
    expect(sat.windowId).toBe(fri.windowId);

    const mon = computeWeekendWindow(SAT_DEC_5_2026 + 48 * 3600);
    expect(mon.open).toBe(false);
    expect(mon.windowId).toBe(sat.windowId + 1);
    expect(mon.opensAt).toBe(SAT_DEC_5_2026 + 7 * 86_400);
  });

  it("excludes listed letters from freeLowercaseCounts and formats countdowns", () => {
    const held = new Array(26).fill(0);
    held[4] = 6; // 6 e's
    const listed = new Array(52).fill(0);
    listed[4] = 2; // 2 e's listed for sale
    expect(freeLowercaseCounts(held, listed)[4]).toBe(4);
    expect(formatCountdown(SAT_DEC_5_2026, SAT_DEC_5_2026 - (30 * 3600 + 22 * 60))).toBe("1d 6h 22m");
    expect(formatCountdown(SAT_DEC_5_2026, SAT_DEC_5_2026 - 42 * 60)).toBe("42m");
  });

  it("builds deterministic 32-byte commit and reveal digests", () => {
    const lp = "0x00000000000000000000000000000000000000aa" as const;
    const buyer = "0x00000000000000000000000000000000000000bb" as const;
    const d1 = letterpressCommitDigest({ letterpress: lp, buyer, fid: 1n, windowId: 2971, used: 0, deadline: 1000n });
    const d2 = letterpressCommitDigest({ letterpress: lp, buyer, fid: 1n, windowId: 2971, used: 1, deadline: 1000n });
    const dr = letterpressRevealDigest({ letterpress: lp, commitId: 0n, buyer, mintIndex: 16 });
    expect(d1).toMatch(/^0x[0-9a-f]{64}$/);
    expect(d1).not.toBe(d2); // Press #1 and Press #2 vouchers never share a digest
    expect(dr).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("emits an opening notification only while open within 6 hours with Grails remaining", () => {
    const open = sampleStatus({
      window: { open: true, windowId: 2971, opensAt: SAT_DEC_5_2026, closesAt: SAT_DEC_5_2026 + 48 * 3600 },
    });
    const ev = letterpressOpenEvent(open, (SAT_DEC_5_2026 + 600) * 1000);
    expect(ev?.windowId).toBe(2971);
    expect(ev?.mark).toBe("open:2971");
    expect(ev?.note.title).toBe("Weekend Letterpress is open");
    expect(ev?.note.targetUrl).toContain("go=letterpress");
    expect(ev?.telegram.text).toContain("Weekend Letterpress is open");

    // Past 6-hour announce window -> silent
    expect(letterpressOpenEvent(open, (SAT_DEC_5_2026 + 7 * 3600) * 1000)).toBeNull();
    // Closed or paused or empty -> silent
    expect(letterpressOpenEvent(sampleStatus(), (SAT_DEC_5_2026 + 600) * 1000)).toBeNull();
    expect(letterpressOpenEvent({ ...open, paused: true }, (SAT_DEC_5_2026 + 600) * 1000)).toBeNull();
    expect(letterpressOpenEvent({ ...open, remainingPool: 0 }, (SAT_DEC_5_2026 + 600) * 1000)).toBeNull();
  });
});

describe("LetterpressScreen (Pre-launch)", () => {
  it("renders locked weekend mechanics and the letterpress die-stamp icon", () => {
    const { container, getAllByText, getByText } = wrap(<LetterpressScreen />);
    expect(container.querySelector('[data-game-icon="letterpress"]')).toBeTruthy();
    expect(getAllByText("Coming soon").length).toBeGreaterThanOrEqual(1);
    expect(getByText("Press five extra letters into a Grail")).toBeTruthy();
    expect(getByText("2 presses / weekend")).toBeTruthy();
    expect(getByText("Pay $2.00 in $WORD")).toBeTruthy();
    expect(getByText("75% Pool · 10% Jackpot · 10% Burn · 5% Treasury")).toBeTruthy();
    expect(getByText("2 per profile per 48h weekend")).toBeTruthy();
    expect(getByText(`${FORGE_MULTIPLE}× dictionary slots on the 5 Grails`)).toBeTruthy();
    expect(getByText(TOTAL_FORGE_CAP.toLocaleString("en-US"))).toBeTruthy();
  });

  it("renders all five Grails with their derived reserve caps and share percentages", () => {
    const { container } = wrap(<LetterpressScreen />);
    const items = container.querySelectorAll("[data-grail]");
    expect(items.length).toBe(GRAILS.length);

    for (const ch of GRAILS) {
      const el = container.querySelector(`[data-grail="${ch.toLowerCase()}"]`);
      expect(el, `missing Grail tile for ${ch}`).toBeTruthy();
      const cap = LETTER_FORGE_CAP[ch];
      const pct = ((cap / TOTAL_FORGE_CAP) * 100).toFixed(1);
      expect(el!.textContent).toContain(String(cap));
      expect(el!.textContent).toContain(`${pct}%`);
    }
  });

  it("follows Lexigotchi house copy rules (no em dashes or banned vocab)", () => {
    const { container } = wrap(<LetterpressScreen />);
    const text = container.textContent ?? "";
    expect(text).not.toContain("—");
    expect(text).not.toMatch(/\b(yield|fed|NFT|scene|lottery|ticket|drawn)\b/i);
  });
});

describe("LetterpressClosedView (Anticipation & Prep)", () => {
  it("shows countdown, Press #1 / Press #2 readiness, reminder CTA, and Mint/Market jumps", () => {
    const onRemind = vi.fn();
    const onNavMint = vi.fn();
    const onNavMarket = vi.fn();
    const status = sampleStatus();
    const { container } = wrap(
      <LetterpressClosedView
        status={status}
        nowSec={SAT_DEC_5_2026 - 30 * 3600}
        freeLower={7}
        unit="test $WORD"
        signedOut={false}
        onRemind={onRemind}
        onNavMint={onNavMint}
        onNavMarket={onNavMarket}
      />,
    );
    expect(screen.getByText("Next Weekend Press opens Saturday")).toBeTruthy();
    expect(screen.getByText("Press #1")).toBeTruthy();
    expect(screen.getByText("Press #2")).toBeTruthy();
    expect(screen.getByText("1 / 2 ready")).toBeTruthy();
    expect(screen.getByText("1d 6h 00m")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Set weekend reminder" }));
    expect(onRemind).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Rip a pack" }));
    expect(onNavMint).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Browse Market" }));
    expect(onNavMarket).toHaveBeenCalledTimes(1);

    const text = container.textContent ?? "";
    expect(text).not.toContain("—");
    expect(text).not.toMatch(/\b(yield|fed|NFT|scene|lottery|ticket|drawn)\b/i);
  });
});

describe("LetterpressOpenView (Weekend Live Workbench)", () => {
  it("picks 5 extra letters, labels Press #1, and invokes onPress with the 5 indices", () => {
    const onPress = vi.fn().mockResolvedValue({ ok: true, mintIndex: 16 });
    const avail = new Array(26).fill(0);
    avail[4] = 6; // 6 e's
    const status = sampleStatus({
      window: { open: true, windowId: 2971, opensAt: SAT_DEC_5_2026, closesAt: SAT_DEC_5_2026 + 48 * 3600 },
    });
    const { container } = wrap(
      <LetterpressOpenView
        status={status}
        nowSec={SAT_DEC_5_2026 + 3600}
        availableByIndex={avail}
        balance={50_000_000}
        unit="test $WORD"
        signedOut={false}
        phase="idle"
        onPress={onPress}
        onResetPhase={vi.fn()}
      />,
    );
    expect(screen.getByText("This weekend: 2 / 2 left")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pick 5 extras" }));
    const pressBtn = screen.getByRole("button", { name: "Press #1 · 1 rare letter" });
    fireEvent.click(pressBtn);
    expect(onPress).toHaveBeenCalledWith([4, 4, 4, 4, 4]);

    const text = container.textContent ?? "";
    expect(text).not.toContain("—");
    expect(text).not.toMatch(/\b(yield|fed|NFT|scene|lottery|ticket|drawn)\b/i);
  });

  it("shows Finish press and 1h Return 5 letters actions for an unfinished commit", () => {
    const onResume = vi.fn().mockResolvedValue({ ok: true, mintIndex: 16 });
    const onRecover = vi.fn().mockResolvedValue({ ok: true });
    const pending = {
      commitId: "42",
      committedAt: SAT_DEC_5_2026 + 100,
      canRecoverAt: SAT_DEC_5_2026 + 3700,
    };
    const status = sampleStatus({
      window: { open: true, windowId: 2971, opensAt: SAT_DEC_5_2026, closesAt: SAT_DEC_5_2026 + 48 * 3600 },
      pendingCommit: pending,
    });
    const avail = new Array(26).fill(0);
    avail[4] = 6;
    wrap(
      <LetterpressOpenView
        status={status}
        nowSec={SAT_DEC_5_2026 + 4000}
        availableByIndex={avail}
        balance={50_000_000}
        unit="test $WORD"
        signedOut={false}
        phase="idle"
        onPress={vi.fn()}
        onResume={onResume}
        onRecover={onRecover}
        onResetPhase={vi.fn()}
      />,
    );
    expect(screen.getByText("Unfinished press waiting")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Finish press" }));
    expect(onResume).toHaveBeenCalledWith("42");
    fireEvent.click(screen.getByRole("button", { name: "Return 5 letters" }));
    expect(onRecover).toHaveBeenCalledWith("42");
  });

  it("renders the Cast-Iron Screw Press theater across signing, pressing, and Grail reveal states", () => {
    const onDone = vi.fn();
    const { container, rerender } = wrap(
      <LetterpressTheater inputs={["t", "a", "a", "t", "t"]} phase="signing" mintedLetter={null} />,
    );
    expect(container.querySelector('[data-press-stage="poised"]')).toBeTruthy();
    expect(screen.getByText("Confirm in your wallet to press these 5 letters…")).toBeTruthy();
    // Renders 5 plain inanimate woodblock type sorts (never squishing living characters)
    const blocks = container.querySelectorAll(".lp-type-block");
    expect(blocks.length).toBe(5);
    for (const block of blocks) expect(block.querySelector("svg")).toBeNull();

    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LetterpressTheater inputs={["t", "a", "a", "t", "t"]} phase="pressing" mintedLetter={null} />
      </QueryClientProvider>,
    );
    expect(container.querySelector('[data-press-stage="stamping"]')).toBeTruthy();
    expect(screen.getByText("Pressing 5 letters into 1 Grail…")).toBeTruthy();

    // Direct revealed state shows the celebrating Grail, glory rays, and Done action
    cleanup();
    const revealed = wrap(
      <LetterpressTheater
        inputs={["t", "a", "a", "t", "t"]}
        phase="done"
        mintedLetter="q"
        pressesLeft={1}
        nextPressNumber={2}
        onDone={onDone}
      />,
    );
    expect(revealed.container.querySelector('[data-press-stage="revealed"]')).toBeTruthy();
    expect(revealed.container.querySelector(".lp-glory")).toBeTruthy();
    expect(screen.getByText("You pressed a q!")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe("Letterpress navigation wiring", () => {
  const app = readFileSync(join(process.cwd(), "src/components/game/GameApp.tsx"), "utf8");
  const more = readFileSync(join(process.cwd(), "src/components/game/screens/MoreScreen.tsx"), "utf8");
  const qj = readFileSync(join(process.cwd(), "src/components/game/QuickJump.tsx"), "utf8");

  it("registers letterpress as a public Collect screen in GameApp without dropping it when Shop is enabled", () => {
    expect(app).toContain('case "letterpress": return <LetterpressScreen />;');
    expect(app).toContain('letterpress: "Letterpress"');
    expect(app).toContain('letterpress: { label: "Collect",');
    expect(app).toMatch(/PUBLIC_VIEWS[\s\S]*?"letterpress"/);
    expect(app).toMatch(/MORE:\s*View\[\][\s\S]*?"letterpress"/);
    expect(app).toContain('{ view: "letterpress", label: "Letterpress", gameIcon: "letterpress", badge: "Soon" }');
    expect(app).toContain("...group.items.slice(1)");
  });

  it("exposes Letterpress in MoreScreen and QuickJump with Coming soon / Soon cues", () => {
    expect(more).toContain('nav("letterpress")');
    expect(more).toContain('name="letterpress"');
    expect(more).toContain("Coming soon");
    expect(qj).toContain('id: "room:letterpress"');
    expect(qj).toContain('name="letterpress"');
    expect(qj).toContain('go("letterpress")');
  });

  it("uses strict linked-wallet lookup, stickyDraw cap-race retry, and never masks pending/failed reveals", () => {
    const server = readFileSync(join(process.cwd(), "src/lib/letterpressServer.ts"), "utf8");
    const reveal = readFileSync(join(process.cwd(), "src/app/api/letterpress/reveal/route.ts"), "utf8");
    const hook = readFileSync(join(process.cwd(), "src/components/game/useLetterpress.ts"), "utf8");
    const relayer = readFileSync(join(process.cwd(), "src/lib/onchain/relayer.ts"), "utf8");
    const screenSrc = readFileSync(join(process.cwd(), "src/components/game/screens/LetterpressScreen.tsx"), "utf8");

    expect(server).toContain("accountWalletsStrict");
    expect(server).not.toContain("accountOf(");
    expect(reveal).toContain("stickyDraw");
    expect(reveal).toContain('error: "reveal_pending"');
    expect(reveal).toContain('error: "reveal_reverted"');
    expect(reveal).toContain("(freshAvailable[mintIndex] ?? 0) <= 0");
    expect(relayer).toContain("`letterpress:${commitId}:${mintIndex}`");
    expect(hook).toContain('revealed.relayed === "mined" || revealed.relayed === "already"');
    expect(hook).toContain('revealed?.error === "reveal_pending"');
    expect(screenSrc).toContain("Checking the weekend press…");
    expect(screenSrc).toContain("Couldn’t check the Letterpress right now");
  });
});
