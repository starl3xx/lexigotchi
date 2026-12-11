// @vitest-environment jsdom
/**
 * The faucet panel's "Get some from the game" (decisions.md #134, #135): which credential each
 * sign-in sends, the free wallet sign-in first, and a rejected sign-in forgotten (Bugbot on #608).
 * The route is held in tests/gas-drip-route.test.ts.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");

const WALLET = "0x4444444444444444444444444444444444444444";

const env = vi.hoisted(() => ({
  authed: false,
  token: null as string | null,
  /** What the wallet sign-in hands back: a token, or null when declined. */
  signIn: "tok-new" as string | null,
  signIns: 0,
  signOuts: 0,
  authedPosts: [] as unknown[],
  authedAnswer: { ok: true, status: "sent" } as Record<string, unknown>,
  toasts: [] as string[],
}));

vi.mock("wagmi", () => ({ useAccount: () => ({ address: WALLET }) }));
vi.mock("@/components/game/state", () => ({
  useGame: () => ({
    state: { chainBacked: true },
    toast: (text: string) => void env.toasts.push(text),
    addDemoBalance: () => {},
    getTestUsdc: async () => false,
  }),
}));
vi.mock("@/components/game/useShare", () => ({ useOpenUrl: () => () => {} }));
vi.mock("@/lib/onchain/reads", () => ({ getPublicClient: () => ({ getBalance: async () => 0n, readContract: async () => 0n }) }));
vi.mock("@/lib/shop/config", () => ({ shopEnabled: () => false, testUsdcFaucetOn: () => false }));
vi.mock("@/components/game/useViewer", () => ({ useViewer: () => ({ isAuthed: env.authed }) }));
vi.mock("@/components/game/useProfile", () => ({
  useProfile: () => ({
    enabled: true,
    sessionToken: env.token,
    ensureToken: async () => {
      env.signIns++;
      await new Promise((r) => setTimeout(r, 5));
      return env.signIn;
    },
    signOut: () => void env.signOuts++,
  }),
}));
vi.mock("@/components/game/campaignClient", () => ({
  authedPostJson: async (_path: string, body: unknown) => {
    env.authedPosts.push(body);
    return env.authedAnswer;
  },
}));

let TestFaucets: typeof import("@/components/game/TestFaucets").TestFaucets;
beforeAll(async () => {
  ({ TestFaucets } = await import("@/components/game/TestFaucets"));
});

const fetchMock = vi.fn();
let fetchAnswer: Record<string, unknown> = { ok: true, status: "sent" };

beforeEach(() => {
  Object.assign(env, { authed: false, token: null, signIn: "tok-new", signIns: 0, signOuts: 0, authedPosts: [], authedAnswer: { ok: true, status: "sent" }, toasts: [] });
  fetchAnswer = { ok: true, status: "sent" };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ({ json: async () => fetchAnswer }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  render(<TestFaucets />, { wrapper: wrap });
  return screen.findByRole("button", { name: /Get some from the game/ });
};
const tap = async (b: HTMLElement) => {
  await act(async () => {
    fireEvent.click(b);
    await new Promise((r) => setTimeout(r, 20));
  });
};

describe("Get some from the game", () => {
  it("a Farcaster sign-in sends its own token only, never a plain request or the wallet's session (Bugbot on #608)", async () => {
    env.authed = true;
    env.token = "tok-old";
    await tap(await show());
    expect(env.authedPosts).toEqual([{ wallet: WALLET }]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(env.signIns).toBe(0);
  });

  it("a wallet with no sign-in asks for one free sign-in first, once however often it is tapped, then sends the session", async () => {
    const b = await show();
    expect(screen.getByText(/one free sign-in with your wallet, no transaction/)).toBeTruthy();
    await act(async () => {
      fireEvent.click(b);
      fireEvent.click(b);
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(env.signIns).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe("/api/faucet/gas");
    expect((init.headers as Record<string, string>)["x-lexigotchi-session"]).toBe("tok-new");
    expect(JSON.parse(String(init.body))).toEqual({ wallet: WALLET });
    expect(env.authedPosts).toEqual([]);
  });

  it("a declined sign-in sends nothing and says nothing", async () => {
    env.signIn = null;
    await tap(await show());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(env.toasts).toEqual([]);
  });

  it("forgets a sign-in the server no longer takes, so the next tap asks for a fresh one (Bugbot on #608)", async () => {
    env.token = "tok-stale";
    fetchAnswer = { ok: false, error: "sign_in_required" };
    await tap(await show());
    expect(env.signOuts).toBe(1);
    expect(env.toasts).toEqual(["Sign in to get test ETH from the game."]);
  });
});
