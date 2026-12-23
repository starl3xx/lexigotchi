// @vitest-environment jsdom
/**
 * "Telegram reminders" in the profile (components/game/TelegramRow.tsx): link a Telegram account
 * in two taps, see that it is linked, and unlink. The link to Telegram is opened by its own tap,
 * after the server has made it; the card then asks until the link shows.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TelegramRow, type TelegramRowProfile } from "@/components/game/TelegramRow";

const opened = vi.hoisted(() => ({ urls: [] as string[] }));
vi.mock("@/components/game/useShare", () => ({ useOpenUrl: () => async (url: string) => void opened.urls.push(url) }));

const counted = vi.hoisted(() => ({ step: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ countStep: counted.step }));

const A = "0x00000000000000000000000000000000000000aa";
const LINK = "https://t.me/lexigotchi_bot?start=code-0123456789abcdef";
let calls: { method: string; token?: string; body?: unknown }[] = [];
let linked: { name: string; tagged?: boolean | null; linkedAt?: string } | null = null;
/** Linked long ago, and linked as the test runs. */
const OLDER = "2026-11-27T10:00:00.000Z";
const justNow = () => new Date(Date.now() + 1).toISOString();
/** How long the server says a link works. */
let linkLifeMs = 15 * 60_000;
let answer: (method: string, body?: { tagged?: boolean }) => { json: unknown };

beforeEach(() => {
  calls = [];
  counted.step.mockClear();
  linked = null;
  linkLifeMs = 15 * 60_000;
  opened.urls = [];
  answer = (method, body) => {
    if (method === "POST") return { json: { ok: true, url: LINK, madeAt: new Date().toISOString(), expiresAt: new Date(Date.now() + linkLifeMs).toISOString() } };
    if (method === "DELETE") {
      linked = null;
      return { json: { ok: true, linked: null } };
    }
    if (method === "PUT" && linked) linked = { ...linked, tagged: body?.tagged };
    return { json: { ok: true, linked } };
  };
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, token: (init.headers as Record<string, string>)?.["x-lexigotchi-session"], body });
    return { status: 200, json: async () => answer(method, body).json } as Response;
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = (p: Partial<TelegramRowProfile> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TelegramRow p={{ address: A, sessionToken: "tok", ensureToken: async () => "tok", ...p }} />
    </QueryClientProvider>,
  );

describe("Telegram reminders", () => {
  it("offers Link Telegram, then the link as its own tap, and opens nothing by itself", async () => {
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Link Telegram" }));
    const open = await screen.findByRole("button", { name: "Open Telegram" });
    // the server made the link with the profile's session, and nothing has been opened yet
    expect(calls.filter((c) => c.method === "POST")).toEqual([{ method: "POST", token: "tok" }]);
    expect(opened.urls).toEqual([]);
    expect(screen.getByText("Press Start in Telegram, then come back here.")).toBeTruthy();
    fireEvent.click(open);
    expect(opened.urls).toEqual([LINK]);
  });

  it("shows the link once the bot has made it, without a reload", async () => {
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Link Telegram" }));
    await screen.findByRole("button", { name: "Open Telegram" });
    linked = { name: "ann_plays", linkedAt: justNow() }; // the player pressed Start over in Telegram
    await waitFor(() => expect(screen.getByText("ann_plays")).toBeTruthy(), { timeout: 5000 });
    expect(screen.queryByRole("button", { name: "Open Telegram" })).toBeNull();
    expect(screen.getByRole("button", { name: "Unlink" })).toBeTruthy();
    expect(counted.step.mock.calls).toEqual([["remindersOn", { by: "telegram" }]]); // decisions.md #140
  }, 8000);

  it("never counts an older link that is read late as one just made (Bugbot on #665)", async () => {
    linked = { name: "ann_plays", linkedAt: OLDER };
    const draw = (sessionToken: string | null) => (
      <QueryClientProvider client={client}>
        <TelegramRow p={{ address: A, sessionToken, ensureToken: async () => "tok" }} />
      </QueryClientProvider>
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(draw(null)); // no session yet, so the row can't know
    fireEvent.click(await screen.findByRole("button", { name: "Link Telegram" }));
    await screen.findByRole("button", { name: "Open Telegram" });
    rerender(draw("tok"));
    expect(await screen.findByText("ann_plays")).toBeTruthy();
    expect(counted.step).not.toHaveBeenCalled();
  });

  it("never counts a link made elsewhere after a kept \"not linked\" answer (Bugbot on #665)", async () => {
    linked = { name: "ann_plays", linkedAt: OLDER };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["telegramLink", A, "tok"], null, { updatedAt: 1 }); // old, so it is asked again
    render(
      <QueryClientProvider client={client}>
        <TelegramRow p={{ address: A, sessionToken: "tok", ensureToken: async () => "tok" }} />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("ann_plays")).toBeTruthy();
    expect(counted.step).not.toHaveBeenCalled();
  });

  it("never counts an account linked elsewhere while the row was open, when a new link is made here (Bugbot on #665)", async () => {
    show();
    const button = await screen.findByRole("button", { name: "Link Telegram" });
    linked = { name: "ann_plays", linkedAt: OLDER }; // the row still says "not linked"
    fireEvent.click(button);
    expect(await screen.findByText("ann_plays", {}, { timeout: 5000 })).toBeTruthy();
    expect(counted.step).not.toHaveBeenCalled();
  }, 8000);

  it("counts a link made here when the row opened on a kept, fresh \"not linked\" answer (Bugbot on #665)", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["telegramLink", A, "tok"], null); // seconds old: the row doesn't ask again on its own
    render(
      <QueryClientProvider client={client}>
        <TelegramRow p={{ address: A, sessionToken: "tok", ensureToken: async () => "tok" }} />
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Link Telegram" }));
    await screen.findByRole("button", { name: "Open Telegram" });
    linked = { name: "ann_plays", linkedAt: justNow() }; // the very next read already shows the link
    expect(await screen.findByText("ann_plays", {}, { timeout: 5000 })).toBeTruthy();
    expect(counted.step.mock.calls).toEqual([["remindersOn", { by: "telegram" }]]);
  }, 8000);

  it("never says a link expired once it has worked", async () => {
    linkLifeMs = 4000; // long enough to link, short enough to wait out
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Link Telegram" }));
    await screen.findByRole("button", { name: "Open Telegram" });
    linked = { name: "ann_plays" };
    await waitFor(() => expect(screen.getByText("ann_plays")).toBeTruthy(), { timeout: 5000 });
    // past the link's life
    await new Promise((r) => setTimeout(r, 4500));
    expect(screen.queryByText(/expired/)).toBeNull();
    expect(screen.getByText("ann_plays")).toBeTruthy();
  }, 15000);

  it("gives up on a link that has expired: Link Telegram comes back, for a fresh one", async () => {
    linkLifeMs = 300;
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Link Telegram" }));
    await screen.findByRole("button", { name: "Open Telegram" });
    expect(await screen.findByText("That link has expired. Tap Link Telegram for a new one.", {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open Telegram" })).toBeNull();
    expect(screen.getByRole("button", { name: "Link Telegram" })).toBeTruthy();
    // and it has stopped asking
    const asked = calls.length;
    await new Promise((r) => setTimeout(r, 3500));
    expect(calls.length).toBe(asked);
  }, 10000);

  it("shows a linked account by name and unlinks it", async () => {
    linked = { name: "ann_plays" };
    show();
    expect(await screen.findByText("ann_plays")).toBeTruthy();
    expect(counted.step).not.toHaveBeenCalled(); // linked before this visit
    fireEvent.click(screen.getByRole("button", { name: "Unlink" }));
    await screen.findByRole("button", { name: "Link Telegram" });
    expect(calls.some((c) => c.method === "DELETE" && c.token === "tok")).toBe(true);
  });

  it("asks for the wallet's sign-in first, and says so when there is none", async () => {
    const ensureToken = vi.fn(async () => null);
    show({ sessionToken: null, ensureToken });
    fireEvent.click(screen.getByRole("button", { name: "Link Telegram" }));
    expect(await screen.findByText("Sign in with your wallet to link Telegram.")).toBeTruthy();
    expect(ensureToken).toHaveBeenCalledTimes(1);
    // signed out, nothing is asked of the server
    expect(calls).toEqual([]);
  });

  it("says when it isn't switched on yet, or when the server refuses", async () => {
    answer = (method) => (method === "POST" ? { json: { ok: false, error: "not_configured" } } : { json: { ok: true, linked: null } });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Link Telegram" }));
    expect(await screen.findByText("Telegram reminders aren’t switched on yet. Try again soon.")).toBeTruthy();
    answer = (method) => (method === "POST" ? { json: { ok: false, error: "wibble" } } : { json: { ok: true, linked: null } });
    fireEvent.click(screen.getByRole("button", { name: "Link Telegram" }));
    expect(await screen.findByText("Couldn’t do that. Try again.")).toBeTruthy();
  });
});

describe("Tag me on leaderboards and bot posts", () => {
  it("is on for a linked player, says what a tag shows, and turns off with the profile's session", async () => {
    linked = { name: "ann_plays", tagged: true };
    show();
    const tag = (await screen.findByRole("switch", { name: "Tag me on leaderboards and bot posts" })) as HTMLInputElement;
    expect(tag.checked).toBe(true);
    expect(screen.getByText(/The group then sees which Telegram account is yours/)).toBeTruthy();
    // the bot's posts too, the Mythic word's first (decisions.md #116)
    expect(screen.getByText(/when you make a Mythic word/)).toBeTruthy();
    fireEvent.click(tag);
    await waitFor(() => expect((screen.getByRole("switch", { name: "Tag me on leaderboards and bot posts" }) as HTMLInputElement).checked).toBe(false));
    expect(calls.filter((c) => c.method === "PUT")).toEqual([{ method: "PUT", token: "tok", body: { tagged: false } }]);
  });

  it("is never shown when the choice couldn't be read, nor before Telegram is linked", async () => {
    linked = { name: "ann_plays", tagged: null };
    show();
    await screen.findByText("ann_plays");
    expect(screen.queryByRole("switch")).toBeNull();
    cleanup();
    linked = null;
    show();
    await screen.findByRole("button", { name: "Link Telegram" });
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
