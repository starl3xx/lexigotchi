// @vitest-environment jsdom
/**
 * The Shop tab counts players' sales, not the team's, until its toggle says otherwise (the owner,
 * 2026-12-23). Pinned: whose a wallet is follows linked wallets, a limited edition still shows every
 * sale, an unread team never passes for "nobody bought", and only an operator gets the players' numbers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { linkMapFrom } from "@/lib/db/walletLinks";
import { teamWallet } from "@/lib/admin/playersData";

const w = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;

let api: Record<string, unknown>;
const { signIn, checkAdmin, readLinks } = vi.hoisted(() => ({ signIn: vi.fn(), checkAdmin: vi.fn(), readLinks: vi.fn() }));
vi.mock("@/components/admin/ui", async (orig) => ({ ...(await orig<object>()), useFetch: () => ({ data: SHOP, loading: false, error: null, reload: () => {} }) }));
vi.mock("@/components/admin/useAdminApi", () => ({ useAdminApi: () => api }));
vi.mock("@/components/admin/useDeployments", () => ({ useDeployments: () => null }));
vi.mock("@/components/admin/TxPlan", () => ({ OperationForm: () => null }));
vi.mock("@/components/admin/GiftFacesCard", () => ({ GiftFacesCard: () => null }));
vi.mock("@/lib/admin/serverAuth", async (orig) => ({ ...(await orig<object>()), checkAdmin }));
vi.mock("@/lib/db/walletLinks", async (orig) => ({ ...(await orig<object>()), loadLinkMapStrict: readLinks }));
vi.mock("@/lib/onchain/addresses", async (orig) => ({ ...(await orig<object>()), shopAddress: () => w(0x50), shopDeployBlock: () => 1n }));
vi.mock("@/lib/onchain/logs", () => ({
  getLogsAdaptive: async () =>
    [2, 2, 7].map((n) => ({ args: { buyer: w(n), itemId: 1n, priceUsdc: 5_000_000n, toStudio: 4_000_000n, wordToPool: 0n, deferredUsdc: 0n } })),
}));
const { ShopTab } = await import("@/components/admin/tabs/ShopTab");

const item = (id: number, name: string, sold: number, maxSupply = 0) => ({
  id, name, kind: "scene", art: null, priceUsdc: "5000000", start: 0, end: 0, maxSupply, sold, active: true, grossUsdc: "0", revenueUsdc: String(sold * 4_000_000),
});
const SHOP = {
  ok: true, deployed: true, network: "Base",
  totals: { sales: 5, grossUsdc: "25000000", revenueUsdc: "20000000", wordToPool: "0", deferredEverUsdc: "0", sweptUsdc: "0" },
  items: [item(1, "Sea Floor", 3), item(2, "Limited", 2, 25)],
};
/** One sale ahead of SHOP, whose answer is edge-cached: a player just bought Sea Floor. */
const SPLIT = {
  ok: true,
  all: { sales: 6, grossUsdc: "30000000", revenueUsdc: "24000000", items: { 1: { sold: 4, revenueUsdc: "16000000" }, 2: { sold: 2, revenueUsdc: "8000000" } } },
  players: { sales: 1, grossUsdc: "5000000", revenueUsdc: "4000000", items: { 1: { sold: 1, revenueUsdc: "4000000" } } },
};
const cells = (name: string) => [...screen.getByText(name).closest("tr")!.children].map((c) => c.textContent);
afterEach(cleanup);

describe("the team's purchases", () => {
  it("are any wallet's of an account with a team wallet, whichever wallet heads it", () => {
    const isTeam = teamWallet(linkMapFrom([{ address: w(2), account: w(1) }, { address: w(3), account: w(1) }]), new Set([w(2), w(9)]));
    expect([1, 2, 3, 9, 4].map((n) => isTeam(w(n)))).toEqual([true, true, true, true, false]);
    expect(isTeam(w(0xa1).toUpperCase().replace("0X", "0x"))).toBe(false);
  });

  it("are left out until the toggle counts them, and the shared amounts say they hold them", () => {
    api = { data: SPLIT, loading: false, refusal: null };
    // The first paint already has them: no moment of "couldn't be told apart".
    expect(renderToString(<ShopTab />)).not.toMatch(/count everyone/);
    const { rerender } = render(<ShopTab />);
    screen.getByText(/^1 sale ·/);
    expect(cells("Sea Floor")[3]).toBe("1");
    expect(cells("Limited")[3]).toBe("0 (2 / 25 in all)");
    expect(screen.getAllByText(/the team’s too/)).toHaveLength(2); // $WORD to the pool, USDC waiting
    // Changing to a wallet that hasn't signed in doesn't bring them back.
    api = { data: null, loading: false, refusal: { error: "sign_in", hint: "" } };
    rerender(<ShopTab />);
    screen.getByText(/^1 sale ·/);
    fireEvent.click(screen.getByRole("button", { name: /Count the team’s purchases \(5\)/ }));
    screen.getByText(/^6 sales/);
    expect(cells("Sea Floor")[3]).toBe("4");
    expect(cells("Limited")[3]).toBe("2 / 25");
    expect(screen.queryByText(/the team’s too/)).toBeNull();
  });

  it("aren't shown as players' while being read, and are counted openly without a sign-in", () => {
    api = { data: null, loading: true, refusal: null };
    const { rerender } = render(<ShopTab />);
    screen.getByText(/reading the sales/);
    expect(cells("Sea Floor")[3]).toBe("–");
    api = { data: null, loading: false, refusal: { error: "sign_in", hint: "Sign in with an operator wallet." }, canSignIn: true, signIn };
    rerender(<ShopTab />);
    screen.getByText(/count everyone’s, the team’s too/);
    screen.getByText(/^5 sales/);
    expect(cells("Sea Floor")[3]).toBe("3");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(signIn).toHaveBeenCalled();
  });
});

describe("GET /api/admin/shop/players", () => {
  const get = async () => (await import("@/app/api/admin/shop/players/route")).GET(new Request("https://x.test"));
  beforeEach(() => {
    vi.stubEnv("TEAM_WALLETS", w(3));
    checkAdmin.mockResolvedValue({ ok: true, via: "dev", who: "dev" });
    readLinks.mockResolvedValue(linkMapFrom([{ address: w(3), account: w(2) }]));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("counts by who paid, linked wallets included, and is never cached", async () => {
    const res = await get();
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      ok: true,
      all: { sales: 3, grossUsdc: "15000000", revenueUsdc: "12000000", items: { 1: { sold: 3, revenueUsdc: "12000000" } } },
      players: { sales: 1, grossUsdc: "5000000", revenueUsdc: "4000000", items: { 1: { sold: 1, revenueUsdc: "4000000" } } },
    });
  });

  it("answers nobody but an operator, and never with links it couldn't read", async () => {
    readLinks.mockRejectedValue(new Error("down"));
    expect((await get()).status).toBe(503);
    checkAdmin.mockResolvedValue({ ok: false, status: 401, error: "sign_in" });
    const res = await get();
    expect(res.status).toBe(401);
    expect(await res.json()).not.toHaveProperty("players");
  });
});
