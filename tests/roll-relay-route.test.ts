/**
 * The server finishes rolls (decisions.md #14): /api/roll/reveal with `{ relay: true }` sends the
 * reveal from the relayer key, so the player's wallet never previews the result. Pinned here: which
 * answer carries a signature (only "nothing was broadcast"), and that an old client, or a server
 * with no relayer key, keeps the wallet path exactly as before.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { generatePrivateKey } from "viem/accounts";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");
vi.stubEnv("SIGNER_PRIVATE_KEY", generatePrivateKey());
vi.stubEnv("SIGNER_DRAW_SECRET", "test-secret-not-a-real-one");

vi.mock("@/lib/auth/quickAuth", () => ({ getAuthedFid: async () => null }));
vi.mock("@/lib/ratelimit", () => ({ allow: async () => true }));

const PLAYER = "0x51E29Ba3Ff9ebdb5e6d32f6AB52F2FD3b21Ae1E3" as const;
const HASH = `0x${"ab".repeat(32)}` as const;

// Rolls.commits: (owner, letterIndex, kind, pos, revealed, pityAtCommit, tokenId)
let commitTuple: readonly unknown[] = [];
/** Per-id commits for a round; an id not named here reads as `commitTuple`, "none" as out of range. */
let commitsById: Record<string, readonly unknown[] | "none"> = {};
vi.mock("@/lib/onchain/reads", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/reads")>()),
  getPublicClient: () => ({
    readContract: async ({ args }: { args: readonly [bigint] }) => {
      const c = commitsById[String(args[0])];
      if (c === "none") throw new Error("panic 0x32");
      return c ?? commitTuple;
    },
  }),
}));

let configured = true;
type Relay = import("@/lib/onchain/relayer").RollRelay;
const relayRollReveal = vi.fn(async (..._a: unknown[]): Promise<Relay> => ({ kind: "unavailable", reason: "send_failed" }));
type Relays = import("@/lib/onchain/relayer").RollsRelay;
type Item = import("@/lib/onchain/relayer").RollRevealItem;
const relayRollReveals = vi.fn(async (_items: readonly Item[]): Promise<Relays> => ({ kind: "unavailable", reason: "send_failed" }));
vi.mock("@/lib/onchain/relayer", () => ({
  RELAY_WAIT_MS: 20_000,
  relayerConfigured: () => configured,
  relayRollReveal: (...a: unknown[]) => relayRollReveal(...a),
  relayRollReveals: (items: readonly Item[]) => relayRollReveals(items),
}));

const post = (body: unknown) =>
  new Request("http://localhost/api/roll/reveal", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7" },
    body: JSON.stringify(body),
  });
const call = async (body: unknown) => {
  const { POST } = await import("@/app/api/roll/reveal/route");
  const res = await POST(post(body));
  return { status: res.status, body: await res.json() };
};

beforeEach(() => {
  configured = true;
  relayRollReveal.mockClear();
  relayRollReveals.mockClear();
  commitTuple = [PLAYER, 4, 0, 0, false, 2, 0n];
  commitsById = {};
});

describe("/api/roll/reveal with relay", () => {
  it("mined: answers with the outcome the chain applied and the exact pity, and no signature", async () => {
    relayRollReveal.mockResolvedValueOnce({ kind: "mined", txHash: HASH, success: false, pity: 3 });
    const { body } = await call({ commitId: "7", relay: true });
    expect(relayRollReveal).toHaveBeenCalledTimes(1);
    expect(body.reveal).toMatchObject({ relayed: "mined", success: false, pity: 3, letterIndex: 4, txHash: HASH });
    expect(body.reveal.owner.toLowerCase()).toBe(PLAYER.toLowerCase());
    expect(body.reveal.signature).toBeUndefined();
  });

  it("the chain's outcome wins over the signed one (a stale signed success is a no-op on chain)", async () => {
    relayRollReveal.mockResolvedValueOnce({ kind: "mined", txHash: HASH, success: false, pity: 2 });
    const { body } = await call({ commitId: "7", relay: true });
    expect(body.reveal.success).toBe(false);
    expect(body.reveal.pity).toBe(2);
  });

  it("pending or reverted: broadcast, so NO signature (a wallet reveal would only revert)", async () => {
    for (const kind of ["pending", "reverted"] as const) {
      relayRollReveal.mockResolvedValueOnce({ kind, txHash: HASH });
      const { body } = await call({ commitId: "7", relay: true });
      expect(body.reveal.relayed).toBe(kind);
      expect(body.reveal.signature).toBeUndefined();
    }
  });

  it("unavailable (nothing broadcast): falls back to the signature, and the wallet sends it", async () => {
    relayRollReveal.mockResolvedValueOnce({ kind: "unavailable", reason: "relayer_unfunded" });
    const { body } = await call({ commitId: "7", relay: true });
    expect(body.reveal.relayed).toBeUndefined();
    expect(body.reveal.signature).toMatch(/^0x[0-9a-f]{130}$/);
  });

  it("no relayer key: never tries, answers with the signature", async () => {
    configured = false;
    const { body } = await call({ commitId: "7", relay: true });
    expect(relayRollReveal).not.toHaveBeenCalled();
    expect(body.reveal.signature).toMatch(/^0x[0-9a-f]{130}$/);
  });

  it("an old client (no relay flag) keeps the wallet path exactly", async () => {
    const { body } = await call({ commitId: "7" });
    expect(relayRollReveal).not.toHaveBeenCalled();
    expect(body.reveal.signature).toMatch(/^0x[0-9a-f]{130}$/);
  });

  it("already revealed: the outcome under relay (a lost response is normal there), 409 without", async () => {
    commitTuple = [PLAYER, 4, 0, 0, true, 2, 0n];
    const relayed = await call({ commitId: "7", relay: true });
    expect(relayed.status).toBe(200);
    expect(relayed.body.reveal.relayed).toBe("already");
    expect(typeof relayed.body.reveal.success).toBe("boolean");
    expect(relayRollReveal).not.toHaveBeenCalled();
    expect((await call({ commitId: "7" })).status).toBe(409);
  });
});

/**
 * A round (decisions.md #94): several rolls paid in one transaction, each decided exactly as a single
 * roll is (its own commit, its own pity snapshot, the same draw), all finished in ONE relayed send.
 */
describe("/api/roll/reveal for a round", () => {
  // Three letters: e with no misses, q with two, z with five (capped at 85%).
  const ROUND = { "20": [PLAYER, 4, 0, 0, false, 0, 0n], "21": [PLAYER, 16, 0, 0, false, 2, 0n], "22": [PLAYER, 25, 0, 0, false, 5, 0n] } as const;
  beforeEach(() => {
    commitsById = { ...ROUND };
  });

  it("decides each roll exactly as a single roll of that commit would (a round changes no odds)", async () => {
    const round = await call({ commitIds: ["20", "21", "22"] });
    expect(round.status).toBe(200);
    for (const [i, id] of ["20", "21", "22"].entries()) {
      const single = await call({ commitId: id });
      const r = round.body.reveals[i];
      expect(r.commitId).toBe(id);
      expect(r.success).toBe(single.body.reveal.success);
      expect(r.probability).toBe(single.body.reveal.probability);
      expect(r.signature).toBe(single.body.reveal.signature);
    }
    expect(round.body.reveals.map((r: { probability: number }) => r.probability)).toEqual([0.4, 0.7, 0.85]);
  });

  it("relay: ONE send for the whole round, each answer the chain's outcome, no signatures", async () => {
    relayRollReveals.mockImplementationOnce(async (items) => ({
      kind: "mined",
      txHash: HASH,
      outcomes: new Map(items.map((it, k) => [String(it.commitId), { success: k === 1, pity: k === 1 ? 0 : 9 }])),
    }));
    const { body } = await call({ commitIds: ["20", "21", "22"], relay: true });
    expect(relayRollReveals).toHaveBeenCalledTimes(1);
    expect(relayRollReveal).not.toHaveBeenCalled();
    expect(relayRollReveals.mock.calls[0][0].map((it) => String(it.commitId))).toEqual(["20", "21", "22"]);
    expect(body.reveals.map((r: { relayed: string }) => r.relayed)).toEqual(["mined", "mined", "mined"]);
    expect(body.reveals.map((r: { success: boolean }) => r.success)).toEqual([false, true, false]);
    expect(body.reveals[0]).toMatchObject({ letterIndex: 4, pity: 9, txHash: HASH });
    for (const r of body.reveals) expect(r.signature).toBeUndefined();
  });

  it("a commit with no outcome in the mined batch is 'reverted': broadcast, so never handed to the wallet", async () => {
    relayRollReveals.mockResolvedValueOnce({ kind: "mined", txHash: HASH, outcomes: new Map([["20", { success: true, pity: 0 }]]) });
    const { body } = await call({ commitIds: ["20", "21"], relay: true });
    expect(body.reveals[0].relayed).toBe("mined");
    expect(body.reveals[1].relayed).toBe("reverted");
    expect(body.reveals[1].signature).toBeUndefined();
  });

  it("pending: every roll of the round is broadcast, none gets a signature", async () => {
    relayRollReveals.mockResolvedValueOnce({ kind: "pending", txHash: HASH });
    const { body } = await call({ commitIds: ["20", "21"], relay: true });
    for (const r of body.reveals) {
      expect(r.relayed).toBe("pending");
      expect(r.signature).toBeUndefined();
    }
  });

  it("unavailable (nothing broadcast), or no relayer key: a signature for each, and the wallet sends them", async () => {
    relayRollReveals.mockResolvedValueOnce({ kind: "unavailable", reason: "relayer_unfunded" });
    const a = await call({ commitIds: ["20", "21"], relay: true });
    for (const r of a.body.reveals) expect(r.signature).toMatch(/^0x[0-9a-f]{130}$/);
    configured = false;
    relayRollReveals.mockClear();
    const b = await call({ commitIds: ["20", "21"], relay: true });
    expect(relayRollReveals).not.toHaveBeenCalled();
    for (const r of b.body.reveals) expect(r.signature).toMatch(/^0x[0-9a-f]{130}$/);
  });

  it("an already-revealed roll answers its outcome under relay and is not sent again; an unknown id says so", async () => {
    commitsById = { ...ROUND, "21": [PLAYER, 16, 0, 0, true, 2, 0n], "23": "none" };
    relayRollReveals.mockImplementationOnce(async (items) => ({
      kind: "mined",
      txHash: HASH,
      outcomes: new Map(items.map((it) => [String(it.commitId), { success: false, pity: 1 }])),
    }));
    const { body } = await call({ commitIds: ["20", "21", "23"], relay: true });
    expect(relayRollReveals.mock.calls[0][0].map((it) => String(it.commitId))).toEqual(["20"]);
    expect(body.reveals[1].relayed).toBe("already");
    expect(body.reveals[2]).toEqual({ commitId: "23", error: "unknown_commit" });
    const plain = await call({ commitIds: ["21"] });
    expect(plain.body.reveals[0]).toEqual({ commitId: "21", error: "already_revealed" });
  });

  it("refuses an empty list, more than 26, a repeated id, or one that isn't a number", async () => {
    for (const commitIds of [[], Array.from({ length: 27 }, (_, i) => String(i)), ["20", "20"], ["20", "x"], "20"]) {
      const { status, body } = await call({ commitIds, relay: true });
      expect(status).toBe(400);
      expect(body.error).toBe("bad_commit_ids");
    }
    expect(relayRollReveals).not.toHaveBeenCalled();
  });
});
