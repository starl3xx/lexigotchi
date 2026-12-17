// @vitest-environment jsdom
/**
 * One question for three places (lib/profile/farcasterVouch.ts): has the Farcaster account signed
 * in here verified a wallet in this profile? On 2026-12-11 a tester saw the profile's Farcaster row
 * read "Linked", the beta checklist's first step not done, and Today warn "this wallet isn't
 * linked", all at once: the row asked "signed in?", the checklist "verified a profile wallet?",
 * and Today "verified THIS wallet?". Now the row, the checklist, and Today ask the checklist's
 * question, and unknown is never "no".
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { farcasterVerifiesProfile } from "@/lib/profile/farcasterVouch";
import { betaSignHint, betaVerifyHint } from "@/lib/betaCampaign";

// Made-up wallets: W the connected web wallet, L a wallet linked into its profile, F the
// Farcaster account's own wallet.
const W = "0x1111111111111111111111111111111111111111";
const L = "0x2222222222222222222222222222222222222222";
const F = "0x3333333333333333333333333333333333333333";

const env = vi.hoisted(() => ({
  address: "" as string | undefined,
  isAuthed: true,
  fidWallets: null as string[] | null,
  pub: {
    profile: null as { wallets?: string[] } | null,
    loading: false,
    configKnown: true,
    profilesEnabled: true,
  },
  opened: [] as unknown[],
  /** The connected wallet's stored profile session. */
  session: null as string | null,
  betaOpen: false,
}));

vi.mock("wagmi", () => ({ useAccount: () => ({ address: env.address }) }));
vi.mock("@/components/game/useViewer", () => ({
  useViewer: () => ({ isAuthed: env.isAuthed, linkedWallets: env.fidWallets, environment: "web" }),
}));
vi.mock("@/components/game/useProfile", () => ({
  usePublicProfile: () => env.pub,
  useProfileSession: () => ({ enabled: true, address: env.address ?? null, token: env.session, forget: () => {} }),
}));
// The checklist is open only on the test network before its cutoff; here it is a switch.
vi.mock("@/lib/betaCampaign", async (orig) => ({
  ...(await orig<typeof import("@/lib/betaCampaign")>()),
  isBetaCampaignOpen: () => env.betaOpen,
}));
vi.mock("@/components/game/state", () => ({ useGame: () => ({ openSheet: (s: unknown) => void env.opened.push(s) }) }));

const { useFarcasterVouch } = await import("@/components/game/useFarcasterVouch");
const { WalletMismatch } = await import("@/components/game/WalletMismatch");

function setup(over: Partial<Omit<typeof env, "pub">> & { pub?: Partial<typeof env.pub> } = {}) {
  const { pub, ...rest } = over;
  Object.assign(env, { address: W, isAuthed: true, fidWallets: [F], opened: [], session: null, betaOpen: false }, rest);
  env.pub = { profile: { wallets: [W] }, loading: false, configKnown: true, profilesEnabled: true, ...pub };
}
const vouch = () => renderHook(() => useFarcasterVouch()).result.current.answer;
const counts = () => renderHook(() => useFarcasterVouch()).result.current.checklistCounts;

afterEach(cleanup);

describe("farcasterVerifiesProfile", () => {
  it("counts when the account verified any wallet in the profile, in any case", () => {
    expect(farcasterVerifiesProfile([F.toUpperCase().replace("0X", "0x")], [W, F])).toBe(true);
    expect(farcasterVerifiesProfile([F], [W, L])).toBe(false);
  });

  it("is unknown, never no, while either list is unread", () => {
    expect(farcasterVerifiesProfile(null, [W])).toBeNull();
    expect(farcasterVerifiesProfile(undefined, [W])).toBeNull();
    expect(farcasterVerifiesProfile([F], null)).toBeNull();
    expect(farcasterVerifiesProfile([F], [])).toBeNull();
  });
});

describe("useFarcasterVouch", () => {
  it("asks nothing without a Farcaster sign-in", () => {
    setup({ isAuthed: false });
    expect(vouch()).toBe("signed-out");
  });

  it("is no when the account verified neither this wallet nor any wallet linked to it", () => {
    setup({ pub: { profile: { wallets: [W, L] } } });
    expect(vouch()).toBe("no");
  });

  it("is yes when a wallet linked into the profile is the verified one", () => {
    setup({ fidWallets: [L], pub: { profile: { wallets: [W, L] } } });
    expect(vouch()).toBe("yes");
  });

  it("is unknown while the profile or Farcaster's list loads, or after a failed read", () => {
    setup({ pub: { loading: true } });
    expect(vouch()).toBe("unknown");
    setup({ pub: { configKnown: false, profilesEnabled: false } });
    expect(vouch()).toBe("unknown");
    setup({ pub: { profile: null } });
    expect(vouch()).toBe("unknown");
    setup({ fidWallets: null });
    expect(vouch()).toBe("unknown");
    setup({ address: undefined });
    expect(vouch()).toBe("unknown");
  });

  it("reads the connected wallet alone where profiles are switched off (nothing can be linked)", () => {
    setup({ fidWallets: [W], pub: { profilesEnabled: false, profile: null } });
    expect(vouch()).toBe("yes");
    setup({ pub: { profilesEnabled: false, profile: null } });
    expect(vouch()).toBe("no");
  });
});

describe("useFarcasterVouch: what the checklist counts (the owner, 2026-12-11)", () => {
  it("counts a sign-in that comes with this wallet's profile session, though Farcaster verified none", () => {
    setup({ session: "tok" });
    expect(vouch()).toBe("no");
    expect(counts()).toBe(true);
  });

  it("counts a verified profile wallet, and nothing without a sign-in or a session", () => {
    setup({ fidWallets: [W] });
    expect(counts()).toBe(true);
    setup();
    expect(counts()).toBe(false);
    setup({ isAuthed: false, session: "tok" });
    expect(counts()).toBe(false);
    setup({ address: undefined, session: "tok" });
    expect(counts()).toBe(false);
  });
});

describe("Today's notice (WalletMismatch)", () => {
  it("warns only when the account verified no wallet in the profile, and opens Wallets", () => {
    setup();
    render(<WalletMismatch />);
    expect(screen.getByText("Your Farcaster account hasn’t verified this wallet.")).toBeTruthy();
    expect(document.body.textContent).toMatch(/Settings, then Verified addresses/);
    expect(document.body.textContent).not.toMatch(/Warpcast/);
    fireEvent.click(screen.getByRole("button", { name: "Open Wallets" }));
    expect(env.opened).toEqual([{ kind: "profile", focus: "wallets" }]);
  });

  it("stays quiet for a wallet linked into a profile whose other wallet is verified", () => {
    setup({ fidWallets: [L], pub: { profile: { wallets: [W, L] } } });
    render(<WalletMismatch />);
    expect(screen.queryByText(/hasn’t verified this wallet/)).toBeNull();
  });

  it("offers only verifying where wallets can't be linked, with no Wallets button (Bugbot on #603)", () => {
    setup({ pub: { profilesEnabled: false, profile: null } });
    render(<WalletMismatch />);
    expect(document.body.textContent).toMatch(/verify this wallet in Farcaster/);
    expect(document.body.textContent).not.toMatch(/link your Farcaster wallet/);
    expect(screen.queryByRole("button", { name: "Open Wallets" })).toBeNull();
  });

  it("names the checklist only while it can't count the account", () => {
    setup({ betaOpen: true });
    render(<WalletMismatch />);
    expect(document.body.textContent).toMatch(/the beta checklist can’t count Farcaster for this profile/);
    cleanup();
    // With a profile session the checklist counts it; the Farcaster app still won't show these letters.
    setup({ betaOpen: true, session: "tok" });
    render(<WalletMismatch />);
    expect(screen.getByText("Your Farcaster account hasn’t verified this wallet.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/beta checklist/);
  });

  it("stays quiet while anything is unknown", () => {
    setup({ fidWallets: null });
    render(<WalletMismatch />);
    expect(screen.queryByText(/hasn’t verified this wallet/)).toBeNull();
  });
});

describe("the beta checklist's first step", () => {
  it("names the account, both fixes, and the wait, in the house style", () => {
    const line = betaVerifyHint("quillcasts");
    expect(line).toMatch(/^You’re signed in with Farcaster as @quillcasts, but it hasn’t verified a wallet in this profile/);
    expect(line).toMatch(/Verify this wallet in Farcaster \(Settings, then Verified addresses\)/);
    expect(line).toMatch(/link your Farcaster wallet under Wallets/);
    expect(line).not.toMatch(/[—']/);
    expect(betaVerifyHint(null)).toMatch(/^You’re signed in with Farcaster, but/);
    expect(betaVerifyHint("quillcasts", false)).not.toMatch(/link your Farcaster wallet/);
    expect(betaVerifyHint("quillcasts", false)).toMatch(/Verified addresses\)\. It can take a few minutes/);
  });

  it("asks for the free wallet sign-in when that is all it takes, in the house style", () => {
    const line = betaSignHint("quillcasts");
    expect(line).toMatch(/^You’re signed in with Farcaster as @quillcasts\. Sign in once with this wallet/);
    expect(line).toMatch(/no transaction/);
    expect(line).not.toMatch(/[—']/);
    expect(betaSignHint(null)).toMatch(/^You’re signed in with Farcaster\. Sign in/);
  });
});
