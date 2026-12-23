// @vitest-environment jsdom
/**
 * Guardrails for the frictionless new-player free starter flow and calm post-action reminders:
 * 1. TodayLetters surfaces the free pack of 5 directly on Today with 1-tap Open free, plus a
 *    quiet Base gas note ONLY when a connected wallet has confirmed 0 ETH.
 * 2. DailyUnlock starts X OAuth directly on tap (instead of detouring through ProfileSheet) and
 *    clearly explains the 90-day age date when a linked X account is too new.
 * 3. WebRemindersHost fires at most once on open web AFTER an active session mint + closing Mail,
 *    never on page load, never inside Farcaster, and never when any reminder channel is already on.
 * 4. TodayLetters shows a quiet, dismissible 1-line reminders setup row only after first activity
 *    and only when no reminder channel is active.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";

const fn = () => {};
const openPack = vi.fn();
const dailyMint = vi.fn();
const openSheet = vi.fn();
const closeSheet = vi.fn();
const toast = vi.fn();
const nav = vi.fn();
const startXLink = vi.fn<() => Promise<string | null>>(async () => "https://x.com/i/oauth2/authorize");
const openUrl = vi.fn();
const enablePush = vi.fn();

const env = vi.hoisted(() => ({
  address: "0x1111111111111111111111111111111111111111" as `0x${string}` | undefined,
  ethValue: 1000000000000000n as bigint | undefined,
  viewerEnv: "web" as "web" | "farcaster" | "loading",
  isAuthed: true,
  verified: false as boolean | null,
  xEnabled: true,
  emailEnabled: true,
  telegramEnabled: true,
  profilesEnabled: true,
  ownLoaded: true,
  configKnown: true,
  xProfile: null as { id: string; username: string; name: string | null; pfpUrl: string | null; createdAt: string | null; linkedAt: string | null } | null,
  emailSaved: null as { address: string; reminders: boolean } | null,
  telegramLinked: false,
  pushState: "off" as "off" | "on" | "working" | "unavailable" | "denied",
  pushDetecting: false,
  miniAdded: false,
  chainBacked: true,
  status: "ready" as "ready" | "loading" | "no-wallet",
  lower: Array(26).fill(0) as number[],
  upper: Array(26).fill(0) as number[],
  words: [] as { word: string; mine: boolean; staked: boolean }[],
  dailyMinted: false,
  mintCount: 0,
  sheet: null as { kind: string } | null,
  freeLetters: {
    dailyLeft: 10,
    dailyLimit: 10,
    done: false,
    packTaken: false,
    stop: null,
    packStop: null,
    dictionaryFull: false,
  } as {
    dailyLeft: number | null;
    dailyLimit: number;
    done: boolean;
    packTaken: boolean;
    stop: null | "budget" | "dictionary";
    packStop: null | "budget" | "dictionary";
    dictionaryFull: boolean;
  } | null,
}));

vi.mock("wagmi", () => ({
  useAccount: () => ({ address: env.address }),
  useBalance: () => ({ data: env.ethValue === undefined ? undefined : { value: env.ethValue } }),
}));

vi.mock("@rainbow-me/rainbowkit", () => ({
  useConnectModal: () => ({ openConnectModal: fn }),
}));

vi.mock("@/components/game/state", () => ({
  idxToChar: (i: number) => String.fromCharCode(65 + i),
  useGame: () => ({
    state: {
      chainBacked: env.chainBacked,
      status: env.status,
      lower: env.lower,
      upper: env.upper,
      words: env.words,
      dailyMinted: env.dailyMinted,
      dailyLetter: null,
      streak: 0,
      mintCount: env.mintCount,
      sheet: env.sheet,
    },
    freeLetters: env.freeLetters,
    openPack,
    dailyMint,
    openSheet,
    closeSheet,
    toast,
    nav,
  }),
}));

vi.mock("@/components/game/useTodayPlan", () => ({
  useCanSpell: () => false,
  useEmptyStageCase: () => (env.lower.some((c) => c > 0) ? "more" : "start"),
}));

vi.mock("@/components/game/useViewer", () => ({
  useViewer: () => ({
    environment: env.viewerEnv,
    isAuthed: env.isAuthed,
    signIn: fn,
    signOut: fn,
  }),
}));

vi.mock("@/components/game/useVerifiedWallet", () => ({
  useVerifiedWallet: () => ({ verified: env.verified, recheck: fn }),
}));

vi.mock("@/components/game/useShare", () => ({
  useOpenUrl: () => openUrl,
}));

vi.mock("@/components/game/useAddMiniApp", () => ({
  useAddMiniApp: () => ({
    inFarcaster: env.viewerEnv === "farcaster",
    added: env.miniAdded,
    ready: true,
    adding: false,
    add: async () => ({ ok: true }),
  }),
}));

vi.mock("@/components/game/useWebPush", () => ({
  useWebPush: () => ({
    state: env.pushState,
    detecting: env.pushDetecting,
    error: null,
    errorDetail: null,
    enable: enablePush,
    disable: fn,
  }),
}));

vi.mock("@/components/game/useProfile", () => ({
  usePublicProfile: () => ({
    profile: env.xProfile ? { address: env.address ?? "", nameSource: null, x: env.xProfile } : null,
    xCounts: Boolean(env.xProfile && env.xProfile.createdAt && Date.now() - new Date(env.xProfile.createdAt).getTime() >= 90 * 86_400_000),
    loading: false,
    xEnabled: env.xEnabled,
    emailEnabled: env.emailEnabled,
    telegramEnabled: env.telegramEnabled,
    profilesEnabled: true,
    configKnown: env.configKnown,
  }),
  useProfile: () => ({
    enabled: env.profilesEnabled,
    xEnabled: env.xEnabled,
    emailEnabled: env.emailEnabled,
    telegramEnabled: env.telegramEnabled,
    address: env.address,
    signedIn: true,
    sessionToken: "tok",
    ownLoaded: env.ownLoaded,
    ownFailed: false,
    busy: false,
    error: null,
    profile: {
      address: env.address ?? "",
      nameSource: null,
      x: env.xProfile,
      email: env.emailSaved,
    },
    startXLink,
  }),
}));

const { TodayLetters, REMINDERS_ROW_DISMISSED_KEY } = await import("@/components/game/TodayLetters");
const { DailyUnlock } = await import("@/components/game/DailyUnlock");
const { WebRemindersHost, REMINDERS_NUDGE_KEY } = await import("@/components/game/WebRemindersHost");
const { RemindersNudgeSheet } = await import("@/components/game/sheets/RemindersNudgeSheet");

let qc: QueryClient;

function renderWithQuery(ui: ReactElement) {
  const result = render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
  return {
    ...result,
    rerender: (next: ReactElement) => result.rerender(<QueryClientProvider client={qc}>{next}</QueryClientProvider>),
  };
}

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(["telegramLink", env.address, "tok"], null);
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: () => ({
      matches: false,
      addEventListener: fn,
      removeEventListener: fn,
      addListener: fn,
      removeListener: fn,
    }),
  });
  if (typeof HTMLDialogElement !== "undefined") {
    HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    };
  }
  localStorage.clear();
  openPack.mockClear();
  dailyMint.mockClear();
  openSheet.mockClear();
  closeSheet.mockClear();
  toast.mockClear();
  nav.mockClear();
  startXLink.mockClear();
  openUrl.mockClear();
  enablePush.mockClear();
  env.address = "0x1111111111111111111111111111111111111111";
  env.ethValue = 1000000000000000n;
  env.viewerEnv = "web";
  env.isAuthed = true;
  env.verified = false;
  env.xEnabled = true;
  env.emailEnabled = true;
  env.telegramEnabled = true;
  env.profilesEnabled = true;
  env.ownLoaded = true;
  env.configKnown = true;
  env.xProfile = null;
  env.emailSaved = null;
  env.telegramLinked = false;
  env.pushState = "off";
  env.pushDetecting = false;
  env.miniAdded = false;
  env.chainBacked = true;
  env.status = "ready";
  env.lower = Array(26).fill(0);
  env.upper = Array(26).fill(0);
  env.words = [];
  env.dailyMinted = false;
  env.mintCount = 0;
  env.sheet = null;
  env.freeLetters = {
    dailyLeft: 10,
    dailyLimit: 10,
    done: false,
    packTaken: false,
    stop: null,
    packStop: null,
    dictionaryFull: false,
  };
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("TodayLetters free starter flow", () => {
  it("surfaces the free pack of 5 right on Today with 1-tap Open free", () => {
    renderWithQuery(<TodayLetters />);
    expect(screen.getByText("Your free pack of 5 is ready.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open free" }));
    expect(openPack).toHaveBeenCalledTimes(1);
    // Quiet gas note stays hidden when wallet has ETH
    expect(screen.queryByText(/needs a tiny bit of ETH on Base/i)).toBeNull();
  });

  it("shows the quiet Base gas note only when a connected wallet has 0 ETH", () => {
    env.ethValue = 0n;
    renderWithQuery(<TodayLetters />);
    expect(screen.getByText("Free in $WORD · needs a tiny bit of ETH on Base for gas.")).toBeTruthy();
  });

  it("shows the quiet reminders setup row only after first activity and lets players dismiss it", () => {
    const { rerender } = renderWithQuery(<TodayLetters />);
    expect(screen.queryByText(/Want a nudge/i)).toBeNull();

    env.lower = [1, ...Array(25).fill(0)];
    rerender(<TodayLetters />);
    expect(screen.getByText("Want a nudge for tomorrow’s free letter?")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Set up" }));
    expect(openSheet).toHaveBeenCalledWith({ kind: "profile", focus: "reminders" });

    fireEvent.click(screen.getByRole("button", { name: "Dismiss reminders suggestion" }));
    expect(localStorage.getItem(REMINDERS_ROW_DISMISSED_KEY)).toBe("1");
    expect(screen.queryByText(/Want a nudge/i)).toBeNull();
  });

  it("hides the reminders setup row when any reminder channel is already on", () => {
    env.lower = [1, ...Array(25).fill(0)];
    env.emailSaved = { address: "player@example.com", reminders: true };
    renderWithQuery(<TodayLetters />);
    expect(screen.queryByText(/Want a nudge/i)).toBeNull();
  });
});

describe("DailyUnlock direct X flow", () => {
  it("starts X OAuth directly on tap instead of opening ProfileSheet", async () => {
    env.isAuthed = false;
    startXLink.mockResolvedValueOnce(null);
    renderWithQuery(<DailyUnlock />);
    fireEvent.click(screen.getByRole("button", { name: /Link X/i }));
    expect(startXLink).toHaveBeenCalledWith("redirect");
    expect(openSheet).not.toHaveBeenCalled();
  });

  it("explains the 90-day age unlock date when the linked X account is too new", () => {
    env.isAuthed = false;
    const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000).toISOString();
    env.xProfile = {
      id: "123",
      username: "freshacct",
      name: "Fresh",
      pfpUrl: null,
      createdAt: tenDaysAgo,
      linkedAt: tenDaysAgo,
    };
    renderWithQuery(<DailyUnlock />);
    expect(screen.getByText(/Your linked X account \(@freshacct\) unlocks free letters on/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Link X/i })).toBeNull();
  });

  it("explains missing X age and offers profile management when createdAt is null", () => {
    env.isAuthed = false;
    env.xProfile = {
      id: "124",
      username: "unknownage",
      name: "Unknown",
      pfpUrl: null,
      createdAt: null,
      linkedAt: new Date().toISOString(),
    };
    renderWithQuery(<DailyUnlock />);
    expect(screen.getByText(/couldn’t be verified for the 90-day age rule/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Manage X in your profile/i }));
    expect(openSheet).toHaveBeenCalledWith({ kind: "profile" });
  });
});

describe("WebRemindersHost & RemindersNudgeSheet", () => {
  it("fires once on open web after an active mint and closing Mail, never on page load", () => {
    vi.useFakeTimers();
    env.mintCount = 0;
    const { rerender } = renderWithQuery(<WebRemindersHost />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(openSheet).not.toHaveBeenCalled();

    // Mint happens while MailSheet is open — waits for MailSheet to close
    env.mintCount = 1;
    env.sheet = { kind: "mail" };
    rerender(<WebRemindersHost />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(openSheet).not.toHaveBeenCalled();

    // Player closes MailSheet — fires once after the settle beat
    env.sheet = null;
    rerender(<WebRemindersHost />);
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(openSheet).toHaveBeenCalledTimes(1);
    expect(openSheet).toHaveBeenCalledWith({ kind: "remindersNudge" });
    expect(localStorage.getItem(REMINDERS_NUDGE_KEY)).toBe("1");
  });

  it("skips inside Farcaster or when a reminder channel is already enabled", () => {
    vi.useFakeTimers();
    env.mintCount = 1;
    env.viewerEnv = "farcaster";
    const { rerender } = renderWithQuery(<WebRemindersHost />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(openSheet).not.toHaveBeenCalled();

    env.viewerEnv = "web";
    qc.setQueryData(["telegramLink", env.address, "tok"], { name: "@player" });
    rerender(<WebRemindersHost />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(openSheet).not.toHaveBeenCalled();
    expect(localStorage.getItem(REMINDERS_NUDGE_KEY)).toBe("1");
  });

  it("does not wait forever when profiles are disabled with a stored session", () => {
    vi.useFakeTimers();
    env.profilesEnabled = false;
    env.emailEnabled = false;
    env.telegramEnabled = false;
    env.ownLoaded = false;
    env.mintCount = 1;
    renderWithQuery(<WebRemindersHost />);
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(openSheet).toHaveBeenCalledWith({ kind: "remindersNudge" });
  });

  it("offers 1-tap browser reminders or Email/Telegram setup inside RemindersNudgeSheet", () => {
    const { container } = renderWithQuery(<RemindersNudgeSheet />);
    expect(screen.getByText("Don’t miss tomorrow’s free letter")).toBeTruthy();

    // House copy rules: zero em dashes, no banned vocab
    const text = container.textContent ?? "";
    expect(text).not.toContain("—");
    expect(text).not.toMatch(/\b(yield|fed|NFT|scene|lottery|ticket|drawn)\b/i);

    fireEvent.click(screen.getByRole("button", { name: /Turn on browser reminders/i }));
    expect(enablePush).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Use Email or Telegram instead/i }));
    expect(openSheet).toHaveBeenCalledWith({ kind: "profile", focus: "reminders" });
  });
});
