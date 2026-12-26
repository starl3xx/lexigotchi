// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { Attribution } from "ox/erc8021";
import { sendCallsAttributed, CHAIN_ID_HEX, WrongChainError, type Eip1193Provider } from "@/lib/onchain/sendCalls";
import { BUILDER_CODE, BUILDER_DATA_SUFFIX } from "@/lib/onchain/builderCode";
import { NETWORK } from "@/lib/onchain/network";

const FROM = ("0x" + "1".repeat(40)) as `0x${string}`;
const TO = ("0x" + "2".repeat(40)) as `0x${string}`;
const DATA = ("0xa9059cbb" + "00".repeat(8)) as `0x${string}`;

/**
 * A wallet with a chain. `sendCallsAttributed` now refuses to send unless `eth_chainId` agrees with
 * the game's chain, so every mock has to model one — which is the point: the real bug was a wallet
 * parked on Ethereum mainnet whose `eth_sendTransaction` sailed a Sepolia commit off to chain 1.
 */
function mockProvider(opts: {
  chainId?: string;
  switchBehavior?: "switch" | "silent-noop" | "reject" | "unrecognized";
  supports5792?: boolean;
  /** What wallet_sendCalls answers (default the bare id "0xbatchid"). */
  batchReply?: unknown;
}) {
  let chain = opts.chainId ?? CHAIN_ID_HEX;
  const calls: { method: string; params?: unknown[] }[] = [];
  const provider: Eip1193Provider = {
    request: async (a) => {
      calls.push(a);
      switch (a.method) {
        case "eth_chainId":
          return chain;
        case "wallet_switchEthereumChain":
          if (opts.switchBehavior === "reject") throw { code: 4001, message: "User rejected" };
          if (opts.switchBehavior === "unrecognized" && !calls.some((c) => c.method === "wallet_addEthereumChain"))
            throw { code: 4902, message: "Unrecognized chain" };
          if (opts.switchBehavior !== "silent-noop")
            chain = (a.params as { chainId: string }[])[0].chainId;
          return null; // a silent-noop RESOLVES — that's what makes it treacherous
        case "wallet_addEthereumChain":
          return null;
        case "wallet_sendCalls":
          if (opts.supports5792 === false) throw { code: 4200, message: "Unsupported method" };
          return "batchReply" in opts ? opts.batchReply : "0xbatchid";
        case "eth_sendTransaction":
          return "0xtxhash";
        default:
          throw new Error(`unexpected method ${a.method}`);
      }
    },
  };
  return { provider, calls, sends: () => calls.filter((c) => c.method === "wallet_sendCalls" || c.method === "eth_sendTransaction") };
}

// The chokepoint's whole job is to make attribution un-skippable. Assert it injects the builder
// dataSuffix on BOTH the ERC-5792 path and the eth_sendTransaction fallback.
describe("sendCallsAttributed — the write chokepoint", () => {
  it("uses wallet_sendCalls on Base with the builder dataSuffix capability", async () => {
    const { provider, calls } = mockProvider({});
    const res = await sendCallsAttributed(provider, FROM, [{ to: TO, data: DATA }]);
    expect(res).toEqual({ via: "sendCalls", id: "0xbatchid" });

    // ERC-5792 v2 wallets answer an object; the id inside it is the one wallet_getCallsStatus knows.
    const v2 = mockProvider({ batchReply: { id: "0xv2batch", capabilities: {} } });
    expect(await sendCallsAttributed(v2.provider, FROM, [{ to: TO, data: DATA }])).toEqual({ via: "sendCalls", id: "0xv2batch" });

    // A reply with no id is still a send (the wallet accepted it), never the string "undefined".
    for (const batchReply of [{ capabilities: {} }, null]) {
      const noId = mockProvider({ batchReply });
      expect(await sendCallsAttributed(noId.provider, FROM, [{ to: TO, data: DATA }])).toEqual({ via: "sendCalls" });
    }

    const send = calls.find((c) => c.method === "wallet_sendCalls")!;
    const p = (send.params as Record<string, unknown>[])[0];
    expect(p.from).toBe(FROM);
    expect(p.chainId).toBe(CHAIN_ID_HEX);
    expect(p.capabilities).toEqual({ dataSuffix: { value: BUILDER_DATA_SUFFIX, optional: true } });
    expect((p.calls as Record<string, unknown>[])[0]).toMatchObject({ to: TO, data: DATA + BUILDER_DATA_SUFFIX.slice(2) });
  });

  // The Farcaster wallet accepts wallet_sendCalls and drops the optional dataSuffix capability: 149
  // game transactions on Base Sepolia from wallets seen in a Farcaster host carried no builder code
  // (2026-12-07). So the suffix rides in every call's own calldata too, once.
  it("appends the suffix to EVERY call's calldata on the batch path, once, and keeps the capability", async () => {
    const OTHER = ("0x" + "3".repeat(40)) as `0x${string}`;
    const APPROVE = ("0x095ea7b3" + "00".repeat(64)) as `0x${string}`;
    const { provider, calls } = mockProvider({});
    await sendCallsAttributed(provider, FROM, [
      { to: OTHER, data: APPROVE },
      { to: TO, data: DATA, value: "0x1" },
    ]);
    const p = (calls.find((c) => c.method === "wallet_sendCalls")!.params as Record<string, unknown>[])[0];
    const sent = p.calls as { to: string; data: `0x${string}`; value?: string }[];
    expect(sent).toEqual([
      { to: OTHER, data: APPROVE + BUILDER_DATA_SUFFIX.slice(2), value: undefined },
      { to: TO, data: DATA + BUILDER_DATA_SUFFIX.slice(2), value: "0x1" },
    ]);
    for (const c of sent) {
      expect(Attribution.fromData(c.data)).toEqual({ codes: [BUILDER_CODE], id: 0 });
      expect(c.data.split(BUILDER_DATA_SUFFIX.slice(2)).length - 1).toBe(1); // exactly one copy
    }
    expect(p.capabilities).toEqual({ dataSuffix: { value: BUILDER_DATA_SUFFIX, optional: true } });
  });

  it("leaves a bare value transfer's calldata empty on the batch path (a receive()-only contract refuses data)", async () => {
    const { provider, calls } = mockProvider({});
    await sendCallsAttributed(provider, FROM, [{ to: TO, value: "0x1" }]);
    const p = (calls.find((c) => c.method === "wallet_sendCalls")!.params as Record<string, unknown>[])[0];
    expect(p.calls).toEqual([{ to: TO, data: "0x", value: "0x1" }]);
    expect(p.capabilities).toEqual({ dataSuffix: { value: BUILDER_DATA_SUFFIX, optional: true } });
  });

  it("falls back to eth_sendTransaction with the suffix appended when 5792 is unsupported", async () => {
    const { provider, calls } = mockProvider({ supports5792: false });
    const res = await sendCallsAttributed(provider, FROM, [{ to: TO, data: DATA }]);
    expect(res).toEqual({ via: "sendTransaction", hashes: ["0xtxhash"] });

    const tx = (calls.find((c) => c.method === "eth_sendTransaction")!.params as Record<string, unknown>[])[0];
    expect(tx.to).toBe(TO);
    // Exactly once: the fallback appends to the ORIGINAL call, not to the batch path's suffixed copy.
    expect(tx.data).toBe(DATA + BUILDER_DATA_SUFFIX.slice(2));
  });

  it("re-throws a non-unsupported provider error (e.g. user rejection)", async () => {
    const { provider } = mockProvider({});
    provider.request = (async (a: { method: string }) => {
      if (a.method === "eth_chainId") return CHAIN_ID_HEX;
      throw { code: 4001, message: "User rejected the request" };
    }) as Eip1193Provider["request"];
    await expect(sendCallsAttributed(provider, FROM, [{ to: TO }])).rejects.toMatchObject({ code: 4001 });
  });

  it("never falls back after a rejection, even when its message names wallet_sendCalls", async () => {
    // WalletConnect-relayed wallets word their errors freely. The message alone matches the
    // "unsupported" regex; the 4001 code is what says the player refused.
    const { provider, sends } = mockProvider({});
    const inner = provider.request;
    provider.request = (async (a: { method: string; params?: unknown[] }) => {
      if (a.method === "wallet_sendCalls") {
        await inner(a); // record it, then refuse
        throw { code: 4001, message: "User rejected wallet_sendCalls" };
      }
      return inner(a);
    }) as Eip1193Provider["request"];
    await expect(sendCallsAttributed(provider, FROM, [{ to: TO, data: DATA }])).rejects.toMatchObject({ code: 4001 });
    expect(sends().map((c) => c.method)).toEqual(["wallet_sendCalls"]); // no eth_sendTransaction
  });
});

/**
 * The chain guard. Modeled on a REAL transaction: reads come from our RPC so the UI looks right on
 * any chain, and the fallback tx carries no chain id — a wallet on Ethereum mainnet sent a Sepolia
 * daily commit to chain 1 (real gas, an address with no code there, nothing minted).
 */
describe("sendCallsAttributed — the chain guard", () => {
  it("does not touch switch methods when the wallet is already on the game's chain", async () => {
    const { provider, calls } = mockProvider({});
    await sendCallsAttributed(provider, FROM, [{ to: TO, data: DATA }]);
    expect(calls.some((c) => c.method === "wallet_switchEthereumChain")).toBe(false);
  });

  it("switches a wrong-chain wallet, verifies, then sends", async () => {
    const { provider, calls, sends } = mockProvider({ chainId: "0x1", switchBehavior: "switch" });
    const res = await sendCallsAttributed(provider, FROM, [{ to: TO, data: DATA }]);
    expect(res.via).toBe("sendCalls");
    // The send happened strictly AFTER the switch — order is the guarantee.
    const order = calls.map((c) => c.method);
    expect(order.indexOf("wallet_switchEthereumChain")).toBeLessThan(order.indexOf("wallet_sendCalls"));
    expect(sends()).toHaveLength(1);
  });

  it("REFUSES to send when the user rejects the switch — the mainnet-tx bug", async () => {
    const { provider, sends } = mockProvider({ chainId: "0x1", switchBehavior: "reject" });
    await expect(sendCallsAttributed(provider, FROM, [{ to: TO, data: DATA }])).rejects.toMatchObject({ code: 4001 });
    expect(sends()).toHaveLength(0); // nothing may leave on the wrong chain — this is the whole fix
  });

  it("REFUSES to send when the switch resolves but silently does nothing", async () => {
    // The treacherous wallet: wallet_switchEthereumChain resolves, chain unchanged. Only the
    // re-check catches it.
    const { provider, sends } = mockProvider({ chainId: "0x1", switchBehavior: "silent-noop" });
    await expect(sendCallsAttributed(provider, FROM, [{ to: TO, data: DATA }])).rejects.toBeInstanceOf(WrongChainError);
    expect(sends()).toHaveLength(0);
  });

  it("teaches the wallet an unrecognized chain (4902), using the PUBLIC rpc, then sends", async () => {
    const { provider, calls, sends } = mockProvider({ chainId: "0x1", switchBehavior: "unrecognized" });
    await sendCallsAttributed(provider, FROM, [{ to: TO, data: DATA }]);

    const add = calls.find((c) => c.method === "wallet_addEthereumChain")!;
    const cfg = (add.params as Record<string, unknown>[])[0];
    expect(cfg.chainId).toBe(CHAIN_ID_HEX);
    // Never the keyed Alchemy URL: the wallet stores this as the chain's RPC forever.
    expect(cfg.rpcUrls).toEqual([NETWORK.publicRpc]);
    expect(String((cfg.rpcUrls as string[])[0])).not.toMatch(/alchemy|apikey|v2\//i);
    expect(sends()).toHaveLength(1);
  });
});

/**
 * Gas sponsorship: the paymasterService capability appears only when configured, always optional,
 * and always alongside (never instead of) the builder attribution.
 */
describe("sponsorship is asked per call", () => {
  it("only a call that asks (Move here) offers the paymaster, even with sponsorship on", async () => {
    process.env.NEXT_PUBLIC_PAYMASTER_ENABLED = "1";
    vi.stubGlobal("window", { location: { origin: "https://lexigotchi.example" } });
    const capsOf = async (sponsored?: boolean) => {
      const { provider, calls } = mockProvider({});
      await sendCallsAttributed(provider, FROM, [{ to: TO, data: DATA }], sponsored === undefined ? {} : { sponsored });
      const p = (calls.find((c) => c.method === "wallet_sendCalls")!.params as Record<string, unknown>[])[0];
      return p.capabilities as Record<string, unknown>;
    };
    expect("paymasterService" in (await capsOf())).toBe(false); // every other action: the wallet pays
    expect("paymasterService" in (await capsOf(false))).toBe(false);
    expect("paymasterService" in (await capsOf(true))).toBe(true);
    vi.unstubAllGlobals();
    delete process.env.NEXT_PUBLIC_PAYMASTER_ENABLED;
  });

  it("retries wallet_sendCalls once without paymasterService when the paymaster refuses, but never retries user rejection", async () => {
    process.env.NEXT_PUBLIC_PAYMASTER_ENABLED = "1";
    vi.stubGlobal("window", { location: { origin: "https://lexigotchi.example" } });
    try {
      // Paymaster policy / cap refusal -> retries once without paymasterService
      const seenCaps: Record<string, unknown>[] = [];
      let attempts = 0;
      const paymasterErrProvider = {
        async request({ method, params }: { method: string; params?: unknown[] }) {
          if (method === "eth_chainId") return CHAIN_ID_HEX;
          if (method === "wallet_sendCalls") {
            attempts += 1;
            const p = (params as Record<string, unknown>[])[0];
            seenCaps.push(p.capabilities as Record<string, unknown>);
            if (attempts === 1) throw Object.assign(new Error("CDP paymaster policy limit exceeded"), { code: -32002 });
            return { id: "batch-fallback" };
          }
          throw new Error(`unexpected ${method}`);
        },
      };
      const res = await sendCallsAttributed(paymasterErrProvider, FROM, [{ to: TO, data: DATA }], { sponsored: true });
      expect(res).toEqual({ via: "sendCalls", id: "batch-fallback" });
      expect(attempts).toBe(2);
      expect("paymasterService" in seenCaps[0]).toBe(true);
      expect("paymasterService" in seenCaps[1]).toBe(false);

      // Paymaster refusal whose wording mentions wallet_sendCalls / "not supported", or a generic
      // EIP-5792 capability refusal (5700), MUST trigger the self-pay wallet_sendCalls retry first.
      for (const err of [
        Object.assign(new Error("wallet_sendCalls: paymaster sponsorship not supported"), { code: -32000 }),
        Object.assign(new Error("Capability not supported"), { code: 5700 }),
      ]) {
        const methods: string[] = [];
        const caps: Record<string, unknown>[] = [];
        const p = {
          async request({ method, params }: { method: string; params?: unknown[] }) {
            if (method === "eth_chainId") return CHAIN_ID_HEX;
            methods.push(method);
            if (method === "wallet_sendCalls") {
              caps.push(((params as Record<string, unknown>[])[0].capabilities ?? {}) as Record<string, unknown>);
              if (methods.length === 1) throw err;
              return { id: "batch-retry-ok" };
            }
            throw new Error(`unexpected ${method}`);
          },
        };
        expect(await sendCallsAttributed(p, FROM, [{ to: TO, data: DATA }], { sponsored: true })).toEqual({
          via: "sendCalls",
          id: "batch-retry-ok",
        });
        expect(methods).toEqual(["wallet_sendCalls", "wallet_sendCalls"]);
        expect("paymasterService" in caps[0]).toBe(true);
        expect("paymasterService" in caps[1]).toBe(false);
      }

      // If an unsponsored send (or the retry itself) still gets 5700 "not supported", fall back to eth_sendTransaction.
      const fallbackMethods: string[] = [];
      const capRefusingProvider = {
        async request({ method }: { method: string }) {
          if (method === "eth_chainId") return CHAIN_ID_HEX;
          fallbackMethods.push(method);
          if (method === "wallet_sendCalls") throw Object.assign(new Error("Capability not supported"), { code: 5700 });
          if (method === "eth_sendTransaction") return "0xtx5700";
          throw new Error(`unexpected ${method}`);
        },
      };
      expect(await sendCallsAttributed(capRefusingProvider, FROM, [{ to: TO, data: DATA }])).toEqual({
        via: "sendTransaction",
        hashes: ["0xtx5700"],
      });
      expect(fallbackMethods).toEqual(["wallet_sendCalls", "eth_sendTransaction"]);

      // User rejection (4001) and EIP-5792 upgrade rejection (5750) -> NEVER retry or fall back
      for (const rejection of [
        Object.assign(new Error("User rejected paymaster transaction"), { code: 4001 }),
        Object.assign(new Error("Upgrade rejected"), { code: 5750 }),
      ]) {
        let rejectAttempts = 0;
        const rejectProvider = {
          async request({ method }: { method: string }) {
            if (method === "eth_chainId") return CHAIN_ID_HEX;
            if (method === "wallet_sendCalls") {
              rejectAttempts += 1;
              throw rejection;
            }
            throw new Error(`unexpected ${method}`);
          },
        };
        await expect(sendCallsAttributed(rejectProvider, FROM, [{ to: TO, data: DATA }], { sponsored: true })).rejects.toMatchObject({
          code: rejection.code,
        });
        expect(rejectAttempts).toBe(1);
      }
    } finally {
      vi.unstubAllGlobals();
      delete process.env.NEXT_PUBLIC_PAYMASTER_ENABLED;
    }
  });
});

describe("paymasterCapability", () => {
  it("is empty when the toggle is off — missing CDP setup degrades to user-paid gas", async () => {
    delete process.env.NEXT_PUBLIC_PAYMASTER_ENABLED;
    const { paymasterCapability } = await import("@/lib/onchain/sendCalls");
    expect(paymasterCapability()).toEqual({});
  });

  it("advertises OUR proxy with optional:true when enabled", async () => {
    process.env.NEXT_PUBLIC_PAYMASTER_ENABLED = "1";
    const { paymasterCapability } = await import("@/lib/onchain/sendCalls");
    const cap = paymasterCapability() as { paymasterService?: { url: string; optional: boolean } };
    expect(cap.paymasterService?.url).toMatch(/\/api\/paymaster$/);
    // optional is LOAD-BEARING: a non-7677 wallet must ignore this, never reject the send.
    expect(cap.paymasterService?.optional).toBe(true);
    delete process.env.NEXT_PUBLIC_PAYMASTER_ENABLED;
  });

  it("rides WITH the builder suffix, never replacing it", async () => {
    process.env.NEXT_PUBLIC_PAYMASTER_ENABLED = "1";
    const { paymasterCapability } = await import("@/lib/onchain/sendCalls");
    const merged = BUILDER_DATA_SUFFIX && { ...paymasterCapability(), dataSuffix: { value: BUILDER_DATA_SUFFIX, optional: true } };
    expect(merged && "paymasterService" in merged && "dataSuffix" in merged).toBe(true);
    delete process.env.NEXT_PUBLIC_PAYMASTER_ENABLED;
  });
});
