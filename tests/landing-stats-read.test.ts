/**
 * Chain-read path for `src/lib/onchain/landingStats.ts`:
 * - Returns null without touching RPC when the suite isn't deployed.
 * - Returns null when the node's latest block is behind deployBlock.
 * - Reads `Letters.Revealed` and `Words.Claimed` at one consistent block tip.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({
  deployed: true,
  deployBlock: 100n,
  latestBlock: 500n,
  revealedLogs: [] as { args: { letterIds?: bigint[] } }[],
  claimedLogs: [] as { args: { word?: string } }[],
  getBlockNumberCalls: 0,
  getLogsCalls: [] as { address: string; fromBlock: bigint; toBlock?: bigint }[],
}));

vi.mock("@/lib/onchain/addresses", () => ({
  isSuiteDeployed: () => state.deployed,
  deployBlock: () => state.deployBlock,
  addressOf: (key: string) => (key === "letters" ? "0x0000000000000000000000000000000000000001" : "0x0000000000000000000000000000000000000002"),
}));

vi.mock("@/lib/onchain/reads", () => ({
  getPublicClient: () => ({
    getBlockNumber: async () => {
      state.getBlockNumberCalls += 1;
      return state.latestBlock;
    },
  }),
}));

vi.mock("@/lib/onchain/logs", () => ({
  getLogsAdaptive: async (_client: unknown, args: { address: string; fromBlock: bigint; toBlock?: bigint }) => {
    state.getLogsCalls.push({ address: args.address, fromBlock: args.fromBlock, toBlock: args.toBlock });
    return args.address.endsWith("1") ? state.revealedLogs : state.claimedLogs;
  },
}));

import { readLandingActivityStats } from "@/lib/onchain/landingStats";

beforeEach(() => {
  state.deployed = true;
  state.deployBlock = 100n;
  state.latestBlock = 500n;
  state.revealedLogs = [];
  state.claimedLogs = [];
  state.getBlockNumberCalls = 0;
  state.getLogsCalls = [];
});

describe("readLandingActivityStats", () => {
  it("returns null without querying RPC when the suite is not deployed", async () => {
    state.deployed = false;
    expect(await readLandingActivityStats()).toBeNull();
    expect(state.getBlockNumberCalls).toBe(0);
    expect(state.getLogsCalls).toEqual([]);
  });

  it("returns null when the chain tip is behind deployBlock", async () => {
    state.latestBlock = 99n;
    expect(await readLandingActivityStats()).toBeNull();
    expect(state.getBlockNumberCalls).toBe(1);
    expect(state.getLogsCalls).toEqual([]);
  });

  it("tallies revealed letters, opened packs, and claimed words from one consistent block tip", async () => {
    state.revealedLogs = [
      { args: { letterIds: [0n, 1n, 2n, 3n, 4n] } },
      { args: { letterIds: [5n, 6n, 7n, 8n, 9n] } },
      { args: { letterIds: [10n] } },
    ];
    state.claimedLogs = [
      { args: { word: "CRANE" } },
      { args: { word: "PLANT" } },
      { args: { word: "SWIRL" } },
    ];

    const stats = await readLandingActivityStats();
    expect(stats).not.toBeNull();
    expect(stats!.lettersMinted).toBe(11);
    expect(stats!.packsOpened).toBe(2);
    expect(stats!.wordsClaimed).toBe(3);
    expect(state.getLogsCalls).toEqual([
      { address: "0x0000000000000000000000000000000000000001", fromBlock: 100n, toBlock: 500n },
      { address: "0x0000000000000000000000000000000000000002", fromBlock: 100n, toBlock: 500n },
    ]);
  });
});
