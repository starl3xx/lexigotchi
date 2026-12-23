// @vitest-environment jsdom
/**
 * Live onchain activity strip inside the landing page's beta social-proof section:
 * - Pure tally math (packs vs single dailies, letters collected, words spelled).
 * - Display-floor gate so resets and launch minute 1 stay clean (no zeros or tiny counts).
 * - Network-aware caption ("Live from the Base Sepolia testnet" vs "Live on Base").
 * - Graceful omission when `stats` is null, undeployed, or below floor.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import {
  LANDING_STATS_FLOOR,
  hasEnoughLandingStats,
  tallyLandingActivity,
  type LandingActivityStats,
} from "@/lib/onchain/landingStats";
import { LandingPage } from "@/components/landing/LandingPage";
import { WORDS } from "@/lib/dictionary";
import { wordTier } from "@/lib/economy";
import { readLandingOffer } from "@/lib/sets/landingOffer";

const offer = vi.hoisted(() => ({ root: "0x1" as string | null, known: true, book: true, held: [] as string[], claimed: [] as string[] | null }));
vi.mock("@/lib/onchain/addresses", async (real) => ({ ...(await real<typeof import("@/lib/onchain/addresses")>()), isSuiteDeployed: () => true }));
vi.mock("@/lib/sets/server", () => ({
  serving: async () => ({ ok: true, chainRoot: offer.root, held: new Set(offer.held), book: { known: offer.book } }),
  collabNow: async () => ({ known: offer.known, words: new Map() }),
  claimedAmong: async () => offer.claimed,
}));

window.matchMedia = ((q: string) => ({
  matches: false,
  media: q,
  addEventListener() {},
  removeEventListener() {},
})) as unknown as typeof window.matchMedia;

vi.mock("@/components/game/useWordLookup", () => import("./word-lookup-mock"));
vi.mock("@/components/landing/useOfferedWords", () => ({
  useOfferedWords: () => ({ words: null, offered: null, failed: false }),
}));

afterEach(cleanup);

describe("tallyLandingActivity", () => {
  it("counts five-letter packs separately from single dailies and totals all letters", () => {
    const out = tallyLandingActivity(
      [
        { letterIds: [0n, 1n, 2n, 3n, 4n] }, // pack (5)
        { letterIds: [7n] }, // daily (1)
        { letterIds: [5n, 6n, 7n, 8n, 9n] }, // pack (5)
        { letterIds: [12n] }, // daily (1)
        { letterIds: [] }, // ignored
        {}, // ignored
      ],
      14,
    );
    expect(out).toEqual({ lettersMinted: 12, packsOpened: 2, wordsClaimed: 14 });
  });

  it("clamps negative claimed counts to zero", () => {
    expect(tallyLandingActivity([], -3)).toEqual({ lettersMinted: 0, packsOpened: 0, wordsClaimed: 0 });
  });
});

describe("hasEnoughLandingStats", () => {
  it("requires every counter to clear its display floor", () => {
    const atFloor = {
      lettersMinted: LANDING_STATS_FLOOR.lettersMinted,
      packsOpened: LANDING_STATS_FLOOR.packsOpened,
      wordsClaimed: LANDING_STATS_FLOOR.wordsClaimed,
    };
    expect(hasEnoughLandingStats(atFloor)).toBe(true);
    expect(hasEnoughLandingStats(null)).toBe(false);
    expect(hasEnoughLandingStats(undefined)).toBe(false);
    expect(hasEnoughLandingStats({ ...atFloor, lettersMinted: atFloor.lettersMinted - 1 })).toBe(false);
    expect(hasEnoughLandingStats({ ...atFloor, packsOpened: atFloor.packsOpened - 1 })).toBe(false);
    expect(hasEnoughLandingStats({ ...atFloor, wordsClaimed: atFloor.wordsClaimed - 1 })).toBe(false);
  });
});

describe("LandingPage live activity strip", () => {
  const sample: LandingActivityStats = {
    lettersMinted: 1240,
    packsOpened: 210,
    wordsClaimed: 68,
    isTestnet: true,
    networkName: "Base Sepolia",
  };

  it("renders nothing when stats are null or below the display floor", () => {
    const { rerender } = render(<LandingPage stats={null} />);
    expect(screen.queryByLabelText("Live game activity")).toBeNull();

    rerender(<LandingPage stats={{ ...sample, wordsClaimed: LANDING_STATS_FLOOR.wordsClaimed - 1 }} />);
    expect(screen.queryByLabelText("Live game activity")).toBeNull();
  });

  it("renders formatted counts and testnet caption inside the beta section once above floor", () => {
    render(<LandingPage stats={sample} />);
    const strip = screen.getByLabelText("Live game activity");
    expect(strip.textContent).toContain("Live from the Base Sepolia testnet");
    expect(strip.textContent).toContain("1,240");
    expect(strip.textContent).toContain("Letters collected");
    expect(strip.textContent).toContain("210");
    expect(strip.textContent).toContain("Packs opened");
    expect(strip.textContent).toContain("68");
    expect(strip.textContent).toContain("Words spelled");
  });

  it("switches the caption automatically for mainnet", () => {
    render(<LandingPage stats={{ ...sample, isTestnet: false, networkName: "Base" }} />);
    const strip = screen.getByLabelText("Live game activity");
    expect(strip.textContent).toContain("Live on Base");
    expect(strip.textContent).not.toContain("testnet");
  });
});

describe("LandingPage fact strip", () => {
  const facts = () => screen.getByLabelText("The game in numbers").textContent ?? "";

  it("counts the words and the rarest ones left, live", () => {
    const { rerender } = render(<LandingPage offer={{ words: 4060, top: 44, topLeft: 22 }} />);
    expect(facts()).toContain("4,060words, one owner each");
    expect(facts()).toMatch(/22\D*of 44 Mythic words left to claim/);
    rerender(<LandingPage offer={{ words: 4060, top: 44, topLeft: 0 }} />);
    expect(facts()).toContain("Mythic words, every one owned");
    expect(facts()).not.toContain("left to claim");
  });

  it("gives the launch's own counts, and says so, when the live ones can't be read", () => {
    render(<LandingPage offer={null} />);
    expect(facts()).toContain("words at launch, one owner each");
    expect(facts()).toContain("Mythic words at launch");
  });

  it("promises no partner a date that has passed", () => {
    const { container } = render(<LandingPage />);
    expect(container.textContent).not.toMatch(/after (mainnet )?launch/);
  });
});

describe("the live offer", () => {
  const rarest = WORDS.filter((w) => wordTier(w) === "Mythic");

  it("counts the words on offer, and the rarest nobody holds, without the held ones", async () => {
    Object.assign(offer, { root: "0x1", known: true, held: rarest.slice(0, 6), claimed: rarest.slice(6, 28) });
    expect(await readLandingOffer()).toEqual({ words: WORDS.length - 6, top: 44, topLeft: 22 });
  });

  it("is unknown when the chain's root, the sets, or the claims can't be read", async () => {
    Object.assign(offer, { root: null, known: true, held: [], claimed: [] });
    expect(await readLandingOffer()).toBeNull(); // the held words would be a guess (Bugbot on #664)
    Object.assign(offer, { root: "0x1", known: false });
    expect(await readLandingOffer()).toBeNull();
    Object.assign(offer, { known: true, book: false }); // the sets came back between the two reads
    expect(await readLandingOffer()).toBeNull();
    Object.assign(offer, { book: true, claimed: null });
    expect(await readLandingOffer()).toBeNull();
  });
});
