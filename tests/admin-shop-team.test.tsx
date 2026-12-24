// @vitest-environment jsdom
/**
 * The Shop tab counts players' sales, not the team's, until its toggle says otherwise (the owner,
 * 2026-12-23). Pinned: whose a wallet is follows linked wallets, a limited edition still shows every
 * sale, and an unread team never passes for "nobody bought".
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { linkMapFrom } from "@/lib/db/walletLinks";
import { teamWallet } from "@/lib/admin/playersData";

const w = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;

let data: Record<string, unknown>;
vi.mock("@/components/admin/ui", async (orig) => ({ ...(await orig<object>()), useFetch: () => ({ data, loading: false, error: null, reload: () => {} }) }));
vi.mock("@/components/admin/useDeployments", () => ({ useDeployments: () => null }));
vi.mock("@/components/admin/TxPlan", () => ({ OperationForm: () => null }));
vi.mock("@/components/admin/GiftFacesCard", () => ({ GiftFacesCard: () => null }));
const { ShopTab } = await import("@/components/admin/tabs/ShopTab");

const item = (id: number, name: string, sold: number, players: number | null, maxSupply = 0) => ({
  id, name, kind: "scene", art: null, priceUsdc: "5000000", start: 0, end: 0, maxSupply, sold, active: true, grossUsdc: "0",
  revenueUsdc: String(sold * 4_000_000), players: players === null ? null : { sold: players, revenueUsdc: String(players * 4_000_000) },
});
const shop = (known: boolean) => ({
  ok: true, deployed: true, network: "Base",
  totals: { sales: 5, grossUsdc: "25000000", revenueUsdc: "20000000", wordToPool: "0", deferredEverUsdc: "0", sweptUsdc: "0" },
  players: known ? { sales: 1, grossUsdc: "5000000", revenueUsdc: "4000000" } : null,
  items: [item(1, "Sea Floor", 3, known ? 1 : null), item(2, "Limited", 2, known ? 0 : null, 25)],
});
const cells = (name: string) => [...screen.getByText(name).closest("tr")!.children].map((c) => c.textContent);
afterEach(cleanup);

describe("the team's purchases", () => {
  it("are any wallet's of an account with a team wallet, whichever wallet heads it", () => {
    const isTeam = teamWallet(linkMapFrom([{ address: w(2), account: w(1) }, { address: w(3), account: w(1) }]), new Set([w(2), w(9)]));
    expect([1, 2, 3, 9, 4].map((n) => isTeam(w(n)))).toEqual([true, true, true, true, false]);
    expect(isTeam(w(0xa1).toUpperCase().replace("0X", "0x"))).toBe(false);
  });

  it("are left out until the toggle counts them", () => {
    data = shop(true);
    render(<ShopTab />);
    screen.getByText(/^1 sale ·/);
    expect(cells("Sea Floor")[3]).toBe("1");
    expect(cells("Limited")[3]).toBe("0 (2 / 25 in all)");
    fireEvent.click(screen.getByRole("button", { name: /Count the team’s purchases \(4\)/ }));
    screen.getByText(/^5 sales/);
    expect(cells("Sea Floor")[3]).toBe("3");
    expect(cells("Limited")[3]).toBe("2 / 25");
  });

  it("are counted, and the tab says so, when they can't be told apart", () => {
    data = shop(false);
    render(<ShopTab />);
    screen.getByText(/couldn’t be told apart/);
    screen.getByText(/^5 sales/);
    expect(cells("Sea Floor")[3]).toBe("3");
    expect(screen.queryByRole("button", { name: /Count the team/ })).toBeNull();
  });
});
