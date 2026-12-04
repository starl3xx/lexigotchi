import { beforeEach, describe, expect, it, vi } from "vitest";

const PRESS = "0x00000000000000000000000000000000000000aa" as const;
const BUYER = "0x00000000000000000000000000000000000000bb" as const;

const readContract = vi.fn();
const getLogs = vi.fn();
const relayLetterpressReveal = vi.fn();
const relaySkipped = vi.fn();
const skipRelay = vi.fn();
const signDigest = vi.fn();

vi.mock("@/lib/auth/quickAuth", () => ({ getAuthedFid: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/auth/clientIp", () => ({ clientIp: () => "127.0.0.1" }));
vi.mock("@/lib/ratelimit", () => ({ allow: vi.fn().mockResolvedValue(true) }));
vi.mock("@/lib/onchain/addresses", () => ({
  letterpressAddress: () => PRESS,
  letterpressDeployBlock: () => 0n,
}));
vi.mock("@/lib/onchain/reads", () => ({
  getPublicClient: () => ({ readContract, getLogs }),
}));
vi.mock("@/lib/onchain/signer", () => ({
  drawGrail: (_contract: string, _commitId: bigint, available: readonly number[]) => {
    const idx = available.findIndex((n) => n > 0);
    if (idx < 0) throw new Error("empty");
    return idx;
  },
  signDigest,
}));
vi.mock("@/lib/onchain/stickyDraw", () => ({
  stickyDraw: async ({ draw }: { draw: () => number[] }) => draw(),
}));
vi.mock("@/lib/onchain/relayer", () => ({
  relayerConfigured: () => true,
  relayLetterpressReveal,
}));
vi.mock("@/lib/onchain/relaySkip", () => ({
  relaySkipped,
  skipRelay,
}));

const { POST } = await import("@/app/api/letterpress/reveal/route");

function makeCaps(qLeft: number, vLeft: number): readonly [bigint[], bigint[], bigint] {
  const caps = new Array<bigint>(26).fill(0n);
  const minted = new Array<bigint>(26).fill(0n);
  caps[16] = BigInt(qLeft); // q
  caps[21] = BigInt(vLeft); // v
  return [caps, minted, 1n];
}

function makeReq(body: Record<string, unknown>) {
  return new Request("http://localhost/api/letterpress/reveal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/letterpress/reveal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    relaySkipped.mockResolvedValue(false);
    skipRelay.mockResolvedValue(undefined);
    signDigest.mockResolvedValue("0x1234" as `0x${string}`);
    getLogs.mockResolvedValue([]);
  });

  it("returns 202 ok:false reveal_pending when relayer tx is still pending", async () => {
    readContract
      .mockResolvedValueOnce({ buyer: BUYER, revealed: false, refunded: false })
      .mockResolvedValueOnce(makeCaps(1, 5));
    relayLetterpressReveal.mockResolvedValueOnce({ kind: "pending", txHash: "0xabc" });

    const res = await POST(makeReq({ commitId: "7", relay: true }));
    expect(res.status).toBe(202);
    const json = await res.json();
    expect(json).toMatchObject({ ok: false, error: "reveal_pending", relayed: "pending", txHash: "0xabc" });
  });

  it("returns 503 ok:false reveal_reverted when tx reverted and commit is still unrevealed", async () => {
    readContract
      .mockResolvedValueOnce({ buyer: BUYER, revealed: false, refunded: false })
      .mockResolvedValueOnce(makeCaps(1, 5))
      .mockResolvedValueOnce({ buyer: BUYER, revealed: false, refunded: false });
    relayLetterpressReveal.mockResolvedValueOnce({ kind: "reverted", txHash: "0xdef" });

    const res = await POST(makeReq({ commitId: "8", relay: true }));
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json).toMatchObject({ ok: false, error: "reveal_reverted", relayed: "reverted" });
  });

  it("retries with a fresh Grail without calling skipRelay when a race exhausts the drawn letter", async () => {
    // Only q (index 16) is available on read 1 -> drawGrail must pick 16.
    // Relay fails because another press took the last q -> fresh poolCounts has q=0, v=5 -> retry picks 21 and mines!
    readContract
      .mockResolvedValueOnce({ buyer: BUYER, revealed: false, refunded: false })
      .mockResolvedValueOnce(makeCaps(1, 0))
      .mockResolvedValueOnce(makeCaps(0, 5));
    relayLetterpressReveal
      .mockResolvedValueOnce({ kind: "failed", txHash: "0x111" })
      .mockResolvedValueOnce({ kind: "mined", txHash: "0x222", mintIndex: 21 });

    const res = await POST(makeReq({ commitId: "9", relay: true }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({ ok: true, relayed: "mined", mintIndex: 21, txHash: "0x222" });
    expect(skipRelay).not.toHaveBeenCalled();
    expect(relayLetterpressReveal).toHaveBeenCalledTimes(2);
    expect(relayLetterpressReveal.mock.calls[0][1]).toBe(16);
    expect(relayLetterpressReveal.mock.calls[1][1]).toBe(21);
  });

  it("calls skipRelay and returns wallet fallback signature when relay fails while stock still remains", async () => {
    readContract
      .mockResolvedValueOnce({ buyer: BUYER, revealed: false, refunded: false })
      .mockResolvedValueOnce(makeCaps(1, 0))
      .mockResolvedValueOnce(makeCaps(1, 0));
    relayLetterpressReveal.mockResolvedValueOnce({ kind: "failed", txHash: "0x333" });

    const res = await POST(makeReq({ commitId: "10", relay: true }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({ ok: true, commitId: "10", mintIndex: 16, signature: "0x1234" });
    expect(skipRelay).toHaveBeenCalledWith(PRESS, 10n);
  });
});
