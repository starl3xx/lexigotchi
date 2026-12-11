// @vitest-environment jsdom
/**
 * The checklist's client hook (`useBetaCampaign`) and the wallet's profile session (decisions.md
 * #133): every status read carries the session, a failed read never blanks the checklist on
 * screen, and the step's sign-in reads again at once with the new session (Bugbot on #604).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const W = "0x1111111111111111111111111111111111111111";

const env = vi.hoisted(() => ({
  token: null as string | null,
  issued: "fresh-token" as string | null,
  fail: false,
  verified: false,
  reads: [] as { url: string; session: string | null }[],
  /** When set, a read WITHOUT a session waits for this to be called. */
  gate: null as Promise<void> | null,
}));

vi.mock("wagmi", () => ({ useAccount: () => ({ address: W }) }));
vi.mock("@/components/game/useViewer", () => ({ useViewer: () => ({ fid: 4242, isAuthed: true }) }));
vi.mock("@/components/game/useProfile", () => ({
  useProfile: () => ({ enabled: true, sessionToken: env.token, ensureToken: async () => env.issued }),
}));
vi.mock("@/lib/betaCampaign", async (orig) => ({
  ...(await orig<typeof import("@/lib/betaCampaign")>()),
  isBetaCampaignOpen: () => true,
}));
vi.mock("@/components/game/campaignClient", () => ({
  maybeAuthedFetch: async (url: string, init?: RequestInit) => {
    const session = new Headers(init?.headers).get("x-lexigotchi-session");
    env.reads.push({ url, session });
    if (!session && env.gate && url.includes("/api/beta/status")) await env.gate;
    if (url.includes("/api/beta/action")) {
      return Response.json({ ok: true, verified: true, account: W, payoutWallet: W, progress: { verifiedAt: null, sharedAt: "2026-12-11T12:00:00Z" }, summary: {}, persisted: true });
    }
    if (env.fail) return new Response("nope", { status: 500 });
    const verifiedAt = env.verified || session === "fresh-token" ? "2026-12-11T12:00:00Z" : null;
    return Response.json({ ok: true, account: W, payoutWallet: W, progress: { verifiedAt }, summary: {}, persisted: true });
  },
}));

const { useBetaCampaign } = await import("@/components/game/useBetaCampaign");

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  Object.assign(env, { token: null, issued: "fresh-token", fail: false, verified: false, reads: [], gate: null });
});
afterEach(cleanup);

describe("useBetaCampaign and the wallet's session", () => {
  it("sends the session with every status read", async () => {
    env.token = "stored-token";
    const { result } = renderHook(() => useBetaCampaign(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).not.toBeNull());
    expect(env.reads[0].session).toBe("stored-token");
    await act(() => result.current.refresh());
    expect(env.reads.at(-1)).toMatchObject({ session: "stored-token" });
    expect(env.reads.at(-1)!.url).toMatch(/fresh=1/);
  });

  it("keeps the last good checklist when a read fails", async () => {
    env.verified = true;
    const { result } = renderHook(() => useBetaCampaign(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data?.progress.verifiedAt).toBeTruthy());
    env.fail = true;
    await act(() => result.current.refresh());
    expect(result.current.data?.progress.verifiedAt).toBeTruthy();
  });

  it("reads again with the new session as soon as the wallet signs in, and is signing until then", async () => {
    const { result } = renderHook(() => useBetaCampaign(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).not.toBeNull());
    expect(result.current.data?.progress.verifiedAt).toBeNull();
    let signed: Promise<boolean> = Promise.resolve(false);
    act(() => {
      signed = result.current.signInToCount();
    });
    expect(result.current.signing).toBe(true);
    await act(async () => expect(await signed).toBe(true));
    expect(env.reads.at(-1)).toMatchObject({ session: "fresh-token" });
    expect(result.current.data?.progress.verifiedAt).toBeTruthy();
    expect(result.current.signing).toBe(false);
    expect(result.current.readWithSession).toBe(false); // the mock's stored token never changed
  });

  it("reads again when a session arrives another way, so step 1 can count it (Bugbot on #604)", async () => {
    const { result, rerender } = renderHook(() => useBetaCampaign(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).not.toBeNull());
    expect(result.current.readWithSession).toBe(false);
    env.token = "fresh-token"; // signed in from the Profile sheet, or loaded from storage
    rerender();
    await waitFor(() => expect(result.current.readWithSession).toBe(true));
    expect(env.reads.at(-1)).toMatchObject({ session: "fresh-token" });
    expect(result.current.data?.progress.verifiedAt).toBeTruthy();
  });

  it("never lets an older read land over the read made with the new session (Bugbot on #604)", async () => {
    let letGo = () => {};
    env.gate = new Promise<void>((r) => (letGo = r));
    const { result } = renderHook(() => useBetaCampaign(), { wrapper: wrapper() });
    await waitFor(() => expect(env.reads.length).toBe(1)); // the first read, without a session, is out
    await act(async () => expect(await result.current.signInToCount()).toBe(true));
    expect(result.current.data?.progress.verifiedAt).toBeTruthy();
    await act(async () => {
      letGo();
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(result.current.data?.progress.verifiedAt).toBeTruthy();
    expect(result.current.data?.readWith).toBe("fresh-token");
  });

  it("never lets a slower, older read replace a step just saved (Bugbot on #604)", async () => {
    const { result } = renderHook(() => useBetaCampaign(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).not.toBeNull());
    let letGo = () => {};
    env.gate = new Promise<void>((r) => (letGo = r));
    let slow: Promise<unknown> = Promise.resolve();
    act(() => {
      slow = result.current.refresh(); // starts first, answers last
    });
    await act(async () => expect((await result.current.recordAction("share_x")).ok).toBe(true));
    expect(result.current.data?.progress.sharedAt).toBeTruthy();
    await act(async () => {
      letGo();
      await slow;
    });
    expect(result.current.data?.progress.sharedAt).toBeTruthy();
  });

  it("shares the read order between screens that use it, so the sheet's reads still show (Bugbot on #604)", async () => {
    // Today's banner and the checklist sheet: two copies of the hook on one cache.
    const { result } = renderHook(() => ({ banner: useBetaCampaign(), sheet: useBetaCampaign() }), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.banner.data).not.toBeNull());
    await act(async () => void (await result.current.banner.refresh()));
    await act(async () => expect((await result.current.sheet.recordAction("share_x")).ok).toBe(true));
    expect(result.current.sheet.data?.progress.sharedAt).toBeTruthy();
    expect(result.current.banner.data?.progress.sharedAt).toBeTruthy();
    await act(async () => expect(await result.current.sheet.signInToCount()).toBe(true));
    expect(result.current.sheet.data?.progress.verifiedAt).toBeTruthy();
  });

  it("says the sign-in didn't count when its read failed, so the step still offers it", async () => {
    const { result } = renderHook(() => useBetaCampaign(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).not.toBeNull());
    env.fail = true;
    await act(async () => expect(await result.current.signInToCount()).toBe(false));
    expect(result.current.data?.readWith).toBeNull();
  });

  it("reads nothing more when the wallet sign-in is refused", async () => {
    env.issued = null;
    const { result } = renderHook(() => useBetaCampaign(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).not.toBeNull());
    const before = env.reads.length;
    await act(async () => expect(await result.current.signInToCount()).toBe(false));
    expect(env.reads.length).toBe(before);
  });
});
