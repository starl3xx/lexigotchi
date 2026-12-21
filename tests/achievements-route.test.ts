/**
 * /api/achievements reads the ACTIVE network's badges: the indexer, the schema, and the attester
 * all follow `NEXT_PUBLIC_CHAIN_ID` (it used to read Base Sepolia's whatever the build). And
 * unknown is not "none": no schema or keeper in the registry, or an indexer that fails or answers
 * with errors, is `ok: false`, never `ok: true` with an empty list.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getAddress } from "viem";
import sepoliaRegistry from "../config/deployments.base-sepolia.json";

vi.mock("@/lib/ratelimit", () => ({ allow: async () => true }));

const WALLET = "0x51e29ba3ff9ebdb5e6d32f6ab52f2fd3b21ae1e3";
const MAINNET_SCHEMA = `0x${"ab".repeat(32)}`;
const MAINNET_KEEPER = "0x00000000000000000000000000000000000000c1";

const attestation = (achievement: number, value: number) => ({
  recipient: getAddress(WALLET),
  decodedDataJson: JSON.stringify([
    { name: "achievement", value: { value: achievement } },
    { name: "value", value: { value } },
  ]),
});

let fetchMock: ReturnType<typeof vi.fn>;
function indexerAnswers(body: unknown, status = 200) {
  fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
}

async function routeOn(chainId: string, registry?: { schema: string | null; keeper?: string }) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", chainId);
  if (registry) {
    vi.doMock("@/lib/onchain/addresses", async (orig) => ({
      ...(await orig<typeof import("@/lib/onchain/addresses")>()),
      achievementsSchema: () => registry.schema,
      roleAddresses: () => (registry.keeper ? { keeper: registry.keeper } : {}),
    }));
  }
  return import("@/app/api/achievements/route");
}

const get = (mod: { GET: (r: Request) => Promise<Response> }) =>
  mod.GET(new Request(`https://lexigotchi.test/api/achievements?wallets=${WALLET}`));

beforeEach(() => {
  vi.doUnmock("@/lib/onchain/addresses");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("/api/achievements follows the network", () => {
  it("a Base Sepolia build reads Sepolia's indexer with its schema and its keeper", async () => {
    indexerAnswers({ data: { attestations: [attestation(1, 1), attestation(7, 3), attestation(7, 5)] } });
    const res = await get(await routeOn("84532"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      achievements: [{ achievement: 1, value: 1 }, { achievement: 7, value: 5 }],
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://base-sepolia.easscan.org/graphql");
    const { variables } = JSON.parse(init.body);
    expect(variables.schema).toBe(sepoliaRegistry.easAchievementsSchema);
    expect(variables.attester).toBe(getAddress(sepoliaRegistry.roles.keeper));
    expect(variables.recipients).toEqual([WALLET, getAddress(WALLET)]);
  });

  it("a mainnet build reads mainnet's indexer with mainnet's schema and keeper (checksummed)", async () => {
    indexerAnswers({ data: { attestations: [attestation(2, 1)] } });
    const res = await get(await routeOn("8453", { schema: MAINNET_SCHEMA, keeper: MAINNET_KEEPER }));
    expect(await res.json()).toEqual({ ok: true, achievements: [{ achievement: 2, value: 1 }] });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://base.easscan.org/graphql");
    const { variables } = JSON.parse(init.body);
    expect(variables.schema).toBe(MAINNET_SCHEMA);
    expect(variables.attester).toBe(getAddress(MAINNET_KEEPER));
  });

  it("no schema or no keeper in the registry is not configured, not an empty list", async () => {
    indexerAnswers({ data: { attestations: [] } });
    for (const registry of [{ schema: null, keeper: MAINNET_KEEPER }, { schema: MAINNET_SCHEMA }]) {
      const res = await get(await routeOn("8453", registry));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: false, error: "not_configured" });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("an indexer that errors is unavailable, not an empty list", async () => {
    indexerAnswers({ errors: [{ message: "schema not found" }], data: null });
    let res = await get(await routeOn("84532"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false, error: "indexer_unavailable" });

    indexerAnswers({ message: "bad gateway" }, 500);
    res = await get(await routeOn("84532"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false, error: "indexer_unavailable" });
  });

  it("every network names its own indexer", async () => {
    const { NETWORKS } = await import("@/lib/onchain/network");
    for (const n of NETWORKS) {
      expect(n.easIndexer).toBe(n.isTestnet ? "https://base-sepolia.easscan.org/graphql" : "https://base.easscan.org/graphql");
    }
  });
});
