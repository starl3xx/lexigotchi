// @vitest-environment jsdom
/**
 * The profile, grouped by the question a player brings (decisions.md #68; starl3xx, 2026-11-28:
 * "this is good to merge in-game"). Five parts in one order; Disconnect under Wallets; Move only
 * from a wallet that is not the game wallet; a link that names Reminders lands there; and the
 * guards the old boxes had: no "Add email" before the player's own view arrives, X's Unlink kept
 * while X is switched off, Telegram only where it is set up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { effectiveKinds } from "@/lib/notify/kinds";

// Made-up wallets: G the game wallet, F1 and F2 joined through Farcaster.
const G = "0x1111111111111111111111111111111111111111";
const F1 = "0x2222222222222222222222222222222222222222";
const F2 = "0x3333333333333333333333333333333333333333";
const fn = () => {};

const env = vi.hoisted(() => ({
  address: "",
  focus: undefined as undefined | string,
  profile: null as Record<string, unknown> | null,
  holdings: {} as Record<string, { letters: number; words: number; staked: number; word: number }>,
  xEnabled: true,
  telegramEnabled: true,
  signedIn: true,
  ownLoaded: true,
  disconnects: 0,
  pending: null as null | { code: string; account?: string; madeBy?: string },
  fcSignedIn: false,
  vouch: "signed-out" as "signed-out" | "unknown" | "yes" | "no",
  canLink: true,
  checklistCounts: false,
  betaOpen: false,
}));

vi.mock("wagmi", () => ({ useAccount: () => ({ address: env.address }), useDisconnect: () => ({ disconnect: () => void env.disconnects++ }) }));
vi.mock("@rainbow-me/rainbowkit", () => ({ useConnectModal: () => ({ openConnectModal: fn }), useAccountModal: () => ({ openAccountModal: fn }) }));
vi.mock("@/components/game/state", () => ({
  useGame: () => ({
    state: { chainBacked: true, sheet: { kind: "profile", focus: env.focus }, words: [] },
    freeLetters: { done: false, dailyLeft: 6, dailyLimit: 10, packTaken: true },
    closeSheet: fn,
    openSheet: fn,
    toast: fn,
    moveToWallet: async () => "sent",
    setCaretaker: async () => {},
    busy: null,
  }),
}));
vi.mock("@/components/game/useViewer", () => ({
  useViewer: () => ({
    environment: "web",
    isAuthed: env.fcSignedIn,
    username: env.fcSignedIn ? "quillcasts" : null,
    fid: env.fcSignedIn ? 4242 : null,
    pfpUrl: null,
    signIn: fn,
    signOut: fn,
  }),
}));
vi.mock("@/components/game/useFarcasterVouch", () => ({
  useFarcasterVouch: () => ({ answer: env.vouch, canLink: env.canLink, checklistCounts: env.checklistCounts }),
}));
vi.mock("@/lib/betaCampaign", async (orig) => ({
  ...(await orig<typeof import("@/lib/betaCampaign")>()),
  isBetaCampaignOpen: () => env.betaOpen,
}));
vi.mock("@/components/game/useVerifiedWallet", () => ({ useVerifiedWallet: () => ({ verified: true, recheck: fn }) }));
vi.mock("@/components/game/DailyUnlock", () => ({ useDailyEligibility: () => ({ eligible: true, checking: false }) }));
vi.mock("@/components/game/useShare", () => ({ useOpenUrl: () => fn }));
vi.mock("@/components/game/usePlayerWallets", () => ({ usePlayerWallets: () => [env.address] }));
vi.mock("@/components/game/useWebPush", () => ({ useWebPush: () => ({ state: "on", error: null, errorDetail: null, enable: fn, disable: fn }) }));
vi.mock("@/components/game/useSound", () => ({ useSound: () => ({ ready: true, on: false, set: fn }) }));
vi.mock("@/components/game/useSets", () => ({ useSets: () => ({ known: true, sets: [] }) }));
vi.mock("@/components/game/useAddMiniApp", () => ({ useAddMiniApp: () => ({ added: false, adding: false, inFarcaster: false, add: async () => ({ ok: true }) }) }));
vi.mock("@/lib/onchain/reads", () => ({ readCaretakers: async (xs: unknown[]) => xs.map(() => false) }));
vi.mock("@/components/game/useWalletHoldings", () => ({ useWalletHoldings: () => ({ holdings: env.holdings, refetch: fn }) }));
vi.mock("@/components/game/useProfile", async (orig) => {
  const real = await orig<typeof import("@/components/game/useProfile")>();
  return {
    ...real,
    readPendingLink: () => env.pending,
    writePendingLink: fn,
    useProfile: () => ({
      enabled: true,
      xEnabled: env.xEnabled,
      emailEnabled: true,
      telegramEnabled: env.telegramEnabled,
      address: env.address,
      signedIn: env.signedIn,
      sessionToken: env.signedIn ? "tok" : null,
      ensureToken: async () => "tok",
      ownLoaded: env.ownLoaded,
      ownFailed: false,
      busy: false,
      error: null,
      profile: env.profile,
      setEmailReminders: async () => ({ error: null }),
      removeEmail: async () => ({ error: null }),
      setGameWallet: async () => ({}),
    }),
  };
});

const { ProfileSheet } = await import("@/components/game/sheets/ProfileSheet");

const empty = { letters: 0, words: 0, staked: 0, word: 0 };
function his(over: Partial<typeof env> = {}) {
  Object.assign(env, {
    address: G,
    focus: undefined,
    xEnabled: true,
    telegramEnabled: true,
    signedIn: true,
    ownLoaded: true,
    pending: null,
    fcSignedIn: false,
    vouch: "signed-out",
    canLink: true,
    checklistCounts: false,
    betaOpen: false,
    holdings: { [G]: { letters: 212, words: 21, staked: 0, word: 99_750_006 }, [F1]: empty, [F2]: { ...empty, letters: 5, word: 11_352_000 } },
    profile: {
      address: G,
      account: G,
      wallets: [G, F1, F2],
      viaFarcaster: [F1, F2],
      gameWallet: G,
      nameSource: "x",
      x: { id: "1", username: "quill", name: "Quill", pfpUrl: "https://pics.example/q.png", createdAt: "2019-01-01T00:00:00Z", linkedAt: null },
      email: { address: "quill@example.com", reminders: true },
    },
    ...over,
  });
}

const draw = (tab: "collector" | "settings" = "settings") => {
  const res = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ProfileSheet />
    </QueryClientProvider>,
  );
  if (tab === "settings" && !env.focus) {
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  }
  return res;
};
const part = (id: string) => document.getElementById(`profile-${id}`)!;

beforeEach(() => {
  env.disconnects = 0;
  // jsdom draws nothing, so it has no scrollIntoView; the link offer and `focus` call it.
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal("fetch", async (url: string) => {
    const u = String(url);
    const body = u.includes("/api/profile/telegram")
      ? { ok: true, linked: { name: "Quill" } }
      : u.includes("/api/profile/reminders")
        ? { ok: true, kinds: effectiveKinds(null), emailCadence: "each" }
        : u.includes("/api/profile/wordmarks")
          ? { ok: true, prefs: { pinnedWordmark: null, showX: true, showFarcaster: true, showTelegram: false } }
          : u.includes("/api/player/")
            ? {
                ok: true,
                live: true,
                account: G,
                pinnedWordmark: null,
                socials: {},
                stats: { words: 0, dictionaryPct: 0, rank: null, awake: 0, staked: 0, wins: 0, streak: 0 },
                topWords: [],
                wordmarks: [],
              }
            : { ok: true, achievements: [] };
    return { ok: true, status: 200, json: async () => body } as Response;
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the profile's parts", () => {
  it("opens on the Collector tab by default and switches to Settings when asked", () => {
    his();
    draw("collector");
    expect(screen.getByRole("button", { name: "Collector" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Settings" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("button", { name: "Settings" }).getAttribute("aria-pressed")).toBe("true");
    expect(part("accounts")).toBeTruthy();
  });

  it("are You, then Accounts, Wallets, Reminders, This device, in that order", () => {
    his();
    draw();
    const ids = [...document.querySelectorAll("section[id^=profile-]")].map((s) => s.id);
    expect(ids).toEqual(["profile-accounts", "profile-wallets", "profile-reminders", "profile-device"]);
    expect(screen.getByText("@quill")).toBeTruthy();
  });

  it("shares no key between siblings (three boxes once all used the wallet's address)", () => {
    his();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    draw();
    expect(errors.mock.calls.map((c) => String(c[0])).filter((m) => /same key/.test(m))).toEqual([]);
  });

  it("puts Disconnect under Wallets, not at the top", () => {
    his();
    draw();
    const button = within(part("wallets")).getByRole("button", { name: "Disconnect this wallet" });
    fireEvent.click(button);
    expect(env.disconnects).toBe(1);
    expect(screen.getAllByRole("button", { name: /Disconnect/ })).toHaveLength(1);
  });

  it("says the wallets joined through Farcaster, and never offers to Link it beside them", () => {
    his();
    draw();
    const accounts = within(part("accounts"));
    expect(accounts.getByText(/2 wallets joined through it/)).toBeTruthy();
    expect(accounts.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(accounts.queryByRole("button", { name: "Link" })).toBeNull(); // X is linked, Farcaster says Sign in
  });
});

// A web sign-in proves the Farcaster account, not that it is this profile's. The row used to read
// as done while the beta checklist didn't count it and Today warned (2026-12-11).
describe("the Farcaster row, signed in on the web", () => {
  const unverified = /hasn’t verified a wallet in this profile/;

  it("says so, and names both fixes, when the account verified none of the profile's wallets", () => {
    his({ fcSignedIn: true, vouch: "no" });
    draw();
    const accounts = within(part("accounts"));
    expect(accounts.getByText(/@quillcasts/)).toBeTruthy();
    const line = accounts.getByText(unverified);
    expect(line.textContent).toMatch(/Verify this wallet in Farcaster \(Settings, then Verified addresses\)/);
    expect(line.textContent).toMatch(/link your Farcaster wallet under Wallets/);
  });

  it("never offers linking where wallets can't be linked (Bugbot on #603)", () => {
    his({ fcSignedIn: true, vouch: "no", canLink: false });
    draw();
    const line = within(part("accounts")).getByText(unverified);
    expect(line.textContent).toMatch(/Verify this wallet in Farcaster/);
    expect(line.textContent).not.toMatch(/link your Farcaster wallet/);
  });

  it("names the checklist only while it can't count the account (the owner, 2026-12-11)", () => {
    his({ fcSignedIn: true, vouch: "no", betaOpen: true });
    draw();
    expect(within(part("accounts")).getByText(unverified).textContent).toMatch(/beta checklist can’t count it/);
    cleanup();
    his({ fcSignedIn: true, vouch: "no", betaOpen: true, checklistCounts: true });
    draw();
    const line = within(part("accounts")).getByText(unverified);
    expect(line.textContent).not.toMatch(/checklist/);
    expect(line.textContent).toMatch(/won’t show in the Farcaster app/);
  });

  it("says nothing more once it verified one, or while that is unknown", () => {
    for (const vouch of ["yes", "unknown"] as const) {
      his({ fcSignedIn: true, vouch });
      draw();
      expect(within(part("accounts")).queryByText(unverified)).toBeNull();
      cleanup();
    }
  });
});

describe("wallets", () => {
  it("lists the game wallet first, and offers to change it only when asked", () => {
    his({ profile: { ...(his(), env.profile!), wallets: [F1, G, F2] } });
    draw();
    const wallets = within(part("wallets"));
    const rows = [...part("wallets").querySelectorAll(".font-mono.text-sm")].map((n) => n.textContent);
    expect(rows).toEqual(["0x1111…1111", "0x2222…2222", "0x3333…3333"]);
    expect(wallets.queryByRole("button", { name: "Make game wallet" })).toBeNull();
    fireEvent.click(wallets.getByRole("button", { name: "Change" }));
    expect(wallets.getAllByRole("button", { name: "Make game wallet" })).toHaveLength(2);
  });

  it("never offers Move on the game wallet itself, and offers it from another wallet", () => {
    his();
    const first = draw();
    expect(within(part("wallets")).queryByRole("button", { name: /Move/ })).toBeNull();
    first.unmount();
    his({ address: F2, holdings: { [G]: { ...empty, letters: 200 }, [F1]: empty, [F2]: { ...empty, letters: 5 } } });
    draw();
    expect(within(part("wallets")).getByRole("button", { name: "Move these to your game wallet" })).toBeTruthy();
  });
});

describe("wallets, after Bugbot on #343", () => {
  it("never tells a player to move staked words: they stay with the wallet that staked them", () => {
    his({ holdings: { [G]: { ...empty, letters: 10 }, [F1]: { ...empty, staked: 2 }, [F2]: { ...empty, letters: 5 } } });
    draw();
    const line = within(part("wallets")).getByText(/stay with the wallet that staked them/).textContent!;
    expect(line).toContain("5 letters in 0x3333…3333. Switch to that wallet to move them to your game wallet.");
    expect(line).toContain("2 staked words in 0x2222…2222 stay with the wallet that staked them. Wake them from there");
    expect(line).not.toMatch(/2 words in 0x2222/);
  });

  it("keeps Disconnect while another wallet's link is offered, so the wrong wallet can leave without losing the link", () => {
    his({ pending: { code: "abc", account: "0x9999999999999999999999999999999999999999" } });
    draw();
    const wallets = within(part("wallets"));
    expect(wallets.getByText("Link this wallet?")).toBeTruthy();
    fireEvent.click(wallets.getByRole("button", { name: "Disconnect this wallet" }));
    expect(env.disconnects).toBe(1);
  });
});

describe("reminders", () => {
  it("lands on Reminders when a link names them", async () => {
    his({ focus: "reminders" });
    const seen: string[] = [];
    // jsdom draws nothing, so it has no scrollIntoView: give it one that notes where it was asked to go.
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this.id);
    };
    draw();
    await waitFor(() => expect(seen).toContain("profile-reminders"));
  });

  it("draws email as a switch, with how often under it only while it is on", async () => {
    his();
    const first = draw();
    const reminders = within(part("reminders"));
    expect((reminders.getByRole("switch", { name: "Email me reminders" }) as HTMLInputElement).checked).toBe(true);
    expect(reminders.getByRole("radiogroup", { name: "How often by email" })).toBeTruthy();
    first.unmount();
    his({ profile: { ...(his(), env.profile!), email: { address: "quill@example.com", reminders: false } } });
    draw();
    expect(within(part("reminders")).queryByRole("radiogroup", { name: "How often by email" })).toBeNull();
  });

  it("never offers Add email before the player's own view has arrived", () => {
    his({ ownLoaded: false, profile: { ...(his(), env.profile!), email: null } });
    draw();
    const reminders = within(part("reminders"));
    expect(reminders.queryByRole("button", { name: "Add email" })).toBeNull();
    expect(reminders.getByText("Loading your email settings…")).toBeTruthy();
  });

  it("shows Telegram only where it is set up", async () => {
    his();
    const first = draw();
    expect(await within(part("reminders")).findByText("Linked to")).toBeTruthy();
    first.unmount();
    his({ telegramEnabled: false });
    draw();
    expect(within(part("reminders")).queryByText("Telegram")).toBeNull();
  });
});

it("keeps X's Unlink while an X account is linked and X is switched off", () => {
  his({ xEnabled: false });
  draw();
  expect(within(part("accounts")).getByRole("button", { name: "Unlink" })).toBeTruthy();
});

it("keeps sound and the picture stamp under This device, as switches", () => {
  his();
  draw();
  const device = within(part("device"));
  expect(device.getByRole("switch", { name: "Sound" })).toBeTruthy();
  expect(device.getByRole("switch", { name: "Show my picture on my cards" })).toBeTruthy();
  expect(device.getByText("Kept in this browser only.")).toBeTruthy();
});
