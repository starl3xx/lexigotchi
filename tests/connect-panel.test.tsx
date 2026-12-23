// @vitest-environment happy-dom
/**
 * The game's front door (ConnectPanel) opens with the free letters, and the intro isn't shown to
 * somebody who has just read the homepage's same four steps (the owner, 2026-12-23).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { cleanup, render } from "@testing-library/react";
import { FREE_DAILIES, FREE_PACK } from "@/lib/howItWorks";
import { markSawHome, sawHome } from "@/lib/sawHome";
import { browserHasPlayed, sightingStorageKey } from "@/lib/sightings";

const viewer = vi.hoisted(() => ({ value: { isAuthed: false, environment: "web", signIn: () => {} } as Record<string, unknown> }));
const x = vi.hoisted(() => ({ on: true }));
vi.mock("wagmi", () => ({ useConnect: () => ({ connect: () => {}, connectors: [], isPending: false }) }));
vi.mock("@rainbow-me/rainbowkit", () => ({ useConnectModal: () => ({ openConnectModal: () => {}, connectModalOpen: false }) }));
vi.mock("@/components/game/state", () => ({ useGame: () => ({ state: { view: "mint" }, nav: () => {}, wordBoard: [] }), fmtWord: String, wordUnit: () => "$WORD" }));
vi.mock("@/components/game/useSets", () => ({ useSets: () => ({ released: null }) }));
vi.mock("@/components/game/useViewer", () => ({ useViewer: () => viewer.value }));
vi.mock("@/components/game/useProfile", () => ({ usePublicProfile: () => ({ xEnabled: x.on }) }));
vi.mock("@/components/game/useShare", () => ({ useOpenUrl: () => () => {} }));
vi.mock("@/components/game/SignInWithCoinbaseWallet", () => ({ OrDivider: () => null, SignInWithCoinbaseWallet: () => null }));
vi.mock("@/lib/theme", () => ({ useAppTheme: () => ({ isNight: false }) }));

const { ConnectPanel } = await import("@/components/game/ConnectPanel");
const words = () => render(<ConnectPanel />).container.textContent ?? "";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  viewer.value = { isAuthed: false, environment: "web", signIn: () => {} };
  x.on = true;
});
afterEach(cleanup);

describe("the connect panel", () => {
  it("opens with the free letters, and says the wallet comes first", () => {
    const text = words();
    expect(text).toContain("Get your free letters");
    expect(text).toContain(`A free pack of ${FREE_PACK}, then ${FREE_DAILIES} free daily letters. First connect a wallet`);
    expect(text.indexOf("Connect wallet")).toBeLessThan(text.indexOf("To unlock the free letters"));
    expect(text).toContain("link Farcaster or X, or use a Coinbase-verified wallet");
  });

  it("offers X only where X linking is on", () => {
    x.on = false;
    expect(words()).toContain("link Farcaster, or use a Coinbase-verified wallet");
  });

  it("says a linked Farcaster account still needs a wallet", () => {
    viewer.value = { isAuthed: true, username: "ada", environment: "web", signIn: () => {} };
    const text = words();
    expect(text).toContain("One more step");
    expect(text).toContain("@ada is linked, which unlocks a free pack");
    expect(text).toContain("Now connect a wallet");
  });

  it("welcomes back a browser that has played, without the offer in the heading", () => {
    localStorage.setItem(sightingStorageKey("0xAbC"), "20811");
    expect(browserHasPlayed()).toBe(true);
    const text = words();
    expect(text).toContain("Welcome back");
    expect(text).not.toContain("Get your free letters");
  });
});

describe("the intro after the homepage", () => {
  it("remembers the homepage for this tab only", () => {
    expect(sawHome()).toBe(false);
    markSawHome();
    expect(sawHome()).toBe(true);
    expect(localStorage).toHaveLength(0);
  });

  it("is wired: the homepage marks it, the intro reads it, and /privacy names it", () => {
    expect(readFileSync("src/app/page.tsx", "utf8")).toContain("<SawHome />");
    const app = readFileSync("src/components/game/GameApp.tsx", "utf8");
    expect(app).toContain('if (sawHome()) localStorage.setItem(ONBOARDED_KEY, "1");');
    expect(readFileSync("src/app/privacy/page.tsx", "utf8")).toContain("that you saw the homepage");
  });
});
