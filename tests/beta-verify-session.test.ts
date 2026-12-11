/**
 * The checklist's first step and a Farcaster sign-in (the owner, 2026-12-11): it counts for a
 * profile when it verified one of the profile's wallets, OR when the same request carries a
 * profile session signed by one of them, as the free letters count it (`resolveFreeIdentity`).
 * A session from a wallet outside the profile never counts. Only the evaluation is real here: no
 * database (so nothing is stored), no chain, and Farcaster's verified wallets are faked.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";

// The checklist is open only on the test network.
vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");

const PROFILE = "0x1111111111111111111111111111111111111111";
const LINKED = "0x2222222222222222222222222222222222222222";
const STRANGER = "0x3333333333333333333333333333333333333333";
const FID = 4242;

const env = vi.hoisted(() => ({ fidWallets: [] as string[], lookups: 0 }));

vi.mock("@/lib/db/client", () => ({ isCampaignConfigured: () => false, getDb: () => { throw new Error("no db in this test"); } }));
vi.mock("@/lib/db/walletLinks", () => ({
  accountOf: async (w: string) => (w === LINKED ? PROFILE : w),
  walletsOfAccount: async () => [PROFILE, LINKED],
  linkMapFrom: () => new Map(),
  loadLinkMapStrict: async () => new Map(),
}));
vi.mock("@/lib/db/gameWallet", () => ({ gameWalletOf: async () => null }));
vi.mock("@/lib/neynar", () => ({
  lookupProfile: async () => {
    env.lookups++;
    return { linkedWallets: env.fidWallets };
  },
}));
vi.mock("@/lib/onchain/verifications", () => ({ coinbaseVerifiedMany: async () => new Map() }));
vi.mock("@/lib/onchain/addresses", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/addresses")>()),
  isSuiteDeployed: () => false,
}));

// Loaded after the network is set: lib/onchain/network reads it once, at load.
let evaluateBetaProfile: typeof import("@/lib/db/betaCampaign").evaluateBetaProfile;
beforeAll(async () => {
  ({ evaluateBetaProfile } = await import("@/lib/db/betaCampaign"));
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));
  env.fidWallets = [];
  env.lookups = 0;
});
afterEach(() => vi.useRealTimers());

describe("the checklist's first step and a Farcaster sign-in", () => {
  it("counts a sign-in that comes with a profile session from one of the profile's wallets", async () => {
    const s = await evaluateBetaProfile(PROFILE, { authedFid: FID, sessionWallet: LINKED.toUpperCase().replace("0X", "0x") });
    expect(s.progress.verifiedVia).toBe("farcaster");
    expect(s.progress.verifiedAt).not.toBeNull();
    expect(env.lookups).toBe(0);
  });

  it("still counts one that verified a wallet in the profile, with no session", async () => {
    env.fidWallets = [LINKED];
    const s = await evaluateBetaProfile(PROFILE, { authedFid: FID });
    expect(s.progress.verifiedVia).toBe("farcaster");
  });

  it("never counts a session from a wallet outside the profile", async () => {
    const s = await evaluateBetaProfile(PROFILE, { authedFid: FID, sessionWallet: STRANGER });
    expect(s.progress.verifiedAt).toBeNull();
  });

  it("never counts a session alone, or a sign-in that verified none of the profile's wallets", async () => {
    expect((await evaluateBetaProfile(PROFILE, { sessionWallet: PROFILE })).progress.verifiedAt).toBeNull();
    env.fidWallets = [STRANGER];
    expect((await evaluateBetaProfile(PROFILE, { authedFid: FID })).progress.verifiedAt).toBeNull();
  });
});
