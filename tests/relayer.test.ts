/**
 * The relayer itself (src/lib/onchain/relayer.ts), with only the chain faked: the route tests mock
 * this module whole, so what it does with a key, a send, and a receipt is held here. The receipts'
 * logs are real Base Sepolia reveals (the same two as tests/relay-outcome.test.ts), placed at the
 * registry's own Words and Prestige so a redeploy doesn't break them.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { generatePrivateKey } from "viem/accounts";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");

const REGISTRY = JSON.parse(readFileSync(join(process.cwd(), "config/deployments.base-sepolia.json"), "utf8"));
const PRESTIGE = String(REGISTRY.contracts.prestige).toLowerCase();
const WORDS = String(REGISTRY.contracts.words).toLowerCase();
const LETTERS = String(REGISTRY.contracts.letters).toLowerCase();
const TOKEN = 12931324077590062671156152216586026929552115369715937512727007640336868681257n;
const TOKEN_TOPIC = "0x1c96debc0d219b95729d2f18b31465c0470ddc5eaf357fad6e0fe1c8ab01a629";
const HIT_LOGS = [
  { address: WORDS, topics: ["0xb89114fa98ff450c83c778971647aab062d01a91a071126c0306f3383230f903", TOKEN_TOPIC], data: "0x0000000000000000000000000000000000000000000000000000000000000005" },
  { address: PRESTIGE, topics: ["0xe9dbd2346d4570ac7f984825dc399b022a59a77ceb8481985af6284cac58c704", "0x000000000000000000000000000000000000000000000000000000000000004f", TOKEN_TOPIC], data: "0x0000000000000000000000000000000000000000000000000000000000000005" },
];
const MISS_LOGS = [
  { address: PRESTIGE, topics: ["0x2a29521a6750f5310e18e0f5aed68bb2e0cef8a16ce291e32b8938f7ec8ec40b", "0x000000000000000000000000000000000000000000000000000000000000004d", TOKEN_TOPIC], data: "0x0000000000000000000000000000000000000000000000000000000000000001" },
];
const BLOCK = 63_722_225n;
const SIG = `0x${"11".repeat(65)}` as const;

type Req = { address: string; functionName: string; args: readonly unknown[]; dataSuffix?: string; blockNumber?: bigint; gas?: bigint };
const writes: Req[] = [];
const reads: Req[] = [];
const estimates: Req[] = [];
let n = 0;
let writeError: Error | null = null;
let receipt: (hash: string) => unknown = () => ({ status: "success", blockNumber: BLOCK, logs: [] });
let levelRead: (req: Req) => unknown = () => 3;
/** The relayer's own estimate of a call (it screens every reveal before sending). */
let estimate: (req: Req) => bigint = () => 60_000n;
const client = {
  writeContract: async (req: Req) => {
    if (writeError) throw writeError;
    writes.push(req);
    return `0x${String(++n).padStart(64, "0")}`;
  },
  waitForTransactionReceipt: async ({ hash }: { hash: string }) => receipt(hash),
  readContract: async (req: Req) => {
    reads.push(req);
    return levelRead(req);
  },
  estimateContractGas: async (req: Req) => {
    estimates.push(req);
    return estimate(req);
  },
};
vi.mock("viem", async (orig) => ({
  ...(await orig<typeof import("viem")>()),
  createWalletClient: () => ({ extend: () => client }),
}));

const { relayPrestigeReveal, relayRollReveal, relayerConfigured } = await import("@/lib/onchain/relayer");
const { BUILDER_DATA_SUFFIX } = await import("@/lib/onchain/builderCode");
const { addressOf } = await import("@/lib/onchain/addresses");

/** Each test uses its own commit id: the relayer remembers a commit's send for a minute. */
let commit = 1000n;
const next = () => ++commit;

beforeEach(() => {
  vi.stubEnv("RELAYER_PRIVATE_KEY", generatePrivateKey());
  writes.length = 0;
  reads.length = 0;
  estimates.length = 0;
  writeError = null;
  receipt = () => ({ status: "success", blockNumber: BLOCK, logs: [] });
  levelRead = () => 3;
  estimate = () => 60_000n;
});

describe("a relayed ascension reveal", () => {
  it("sends Prestige.reveal with the builder code, and reads a hit from its event: the new stage, a clean pity", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: HIT_LOGS });
    const id = next();
    const r = await relayPrestigeReveal(id, true, SIG);
    expect(r).toMatchObject({ kind: "mined", success: true, level: 5, pity: 0 });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ functionName: "reveal", args: [id, true, SIG], dataSuffix: BUILDER_DATA_SUFFIX });
    expect(writes[0].address.toLowerCase()).toBe(addressOf("prestige").toLowerCase());
    // a hit's event names the level: nothing more is read
    expect(reads).toHaveLength(0);
  });

  it("a miss: the pity from its event, and the level read AT the reveal's block (the event doesn't carry it)", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: MISS_LOGS });
    const r = await relayPrestigeReveal(next(), false, SIG);
    expect(r).toMatchObject({ kind: "mined", success: false, level: 3, pity: 1 });
    expect(reads).toHaveLength(1);
    // pinned to the block: this very word stood at stage 3 then and stands at 5 now
    expect(reads[0]).toMatchObject({ functionName: "prestigeLevel", args: [TOKEN], blockNumber: BLOCK });
    expect(reads[0].address.toLowerCase()).toBe(addressOf("words").toLowerCase());
  });

  it("the chain's word, not the signed one: a signed success that mined as “failed” is no hit", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: MISS_LOGS });
    const r = await relayPrestigeReveal(next(), true, SIG);
    expect(r).toMatchObject({ kind: "mined", success: false, pity: 1 });
  });

  it("a level that can't be read is null, never guessed", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: MISS_LOGS });
    levelRead = () => {
      throw new Error("missing trie node");
    };
    expect(await relayPrestigeReveal(next(), false, SIG)).toMatchObject({ kind: "mined", success: false, level: null, pity: 1 });
  });

  it("mined with no outcome event says only what is known: broadcast, not seen to do anything", async () => {
    expect(await relayPrestigeReveal(next(), true, SIG)).toMatchObject({ kind: "pending" });
  });

  it("a reverted reveal (another one won the race) and one not mined in the wait are both “broadcast”", async () => {
    receipt = () => ({ status: "reverted", blockNumber: BLOCK, logs: [] });
    expect((await relayPrestigeReveal(next(), true, SIG)).kind).toBe("reverted");
    receipt = () => {
      throw new Error("timed out");
    };
    expect((await relayPrestigeReveal(next(), true, SIG)).kind).toBe("pending");
  });

  it("a refused send is “unavailable”, with a reason that never quotes the error (it can carry the RPC key)", async () => {
    writeError = new Error("insufficient funds for gas * price + value: https://rpc.example/v2/SECRET");
    expect(await relayPrestigeReveal(next(), true, SIG)).toEqual({ kind: "unavailable", reason: "relayer_unfunded" });
    writeError = new Error("execution reverted: https://rpc.example/v2/SECRET");
    expect(await relayPrestigeReveal(next(), true, SIG)).toEqual({ kind: "unavailable", reason: "send_failed" });
  });

  it("with no relayer key nothing is sent", async () => {
    vi.stubEnv("RELAYER_PRIVATE_KEY", "");
    expect(relayerConfigured()).toBe(false);
    expect(await relayPrestigeReveal(next(), true, SIG)).toEqual({ kind: "unavailable", reason: "no_relayer" });
    expect(writes).toHaveLength(0);
  });
});

/**
 * Two real roll reveals on Base Sepolia (Rolls 0x5BA5…8440), both sent by the relayer
 * (0x51E2…1E3), copied from their receipts on 2026-11-26.
 */
const ROLLS = String(REGISTRY.contracts.rolls).toLowerCase();
/** tx 0xc2f6f30d…d5ca60: commit 135 missed, and its letter's pity became 2. */
const ROLL_MISS_LOGS = [
  {
    address: ROLLS,
    topics: ["0x0ef831ff1075bd3977c013d508a4a8b0083212c6715dfea107b919f8c9e832fd", "0x0000000000000000000000000000000000000000000000000000000000000087", "0x0000000000000000000000000fc0f78fc939606db65f5bbf2f3715262c0b2f6e"],
    data: "0x000000000000000000000000000000000000000000000000000000000000000b0000000000000000000000000000000000000000000000000000000000000002",
  },
];
/** tx 0x6031dd8f…cfaa88: commit 137 hit. Four other contracts' logs come before Rolls' own. */
const ROLL_HIT_LOGS = [
  { address: LETTERS, topics: ["0xc3d58168c5ae7397731d063d5bbf3d657854427343f4c083240f7aacaa2d0f62", "0x000000000000000000000000c1b4e6625e1b1588aeea70913526c4418f390f91", "0x000000000000000000000000c1b4e6625e1b1588aeea70913526c4418f390f91", "0x0000000000000000000000000000000000000000000000000000000000000000"], data: "0x00000000000000000000000000000000000000000000000000000000000000170000000000000000000000000000000000000000000000000000000000000001" },
  { address: LETTERS, topics: ["0xc3d58168c5ae7397731d063d5bbf3d657854427343f4c083240f7aacaa2d0f62", "0x000000000000000000000000c1b4e6625e1b1588aeea70913526c4418f390f91", "0x0000000000000000000000000000000000000000000000000000000000000000", "0x000000000000000000000000c1b4e6625e1b1588aeea70913526c4418f390f91"], data: "0x00000000000000000000000000000000000000000000000000000000000000310000000000000000000000000000000000000000000000000000000000000001" },
  { address: WORDS, topics: ["0xe1bb1745426d461ddc0424f57bab3bcb4a468247fc2013b8f1d1c2fc944929ce", "0xe57df55a9a044dadb27a82cab24f4ebc0cb94e0cf6d1aabe46a5b1f14d5ce7f4"], data: "0x00000000000000000000000000000000000000000000000000000000000000010000000000000000000000000000000000000000000000000000000000000017" },
  { address: WORDS, topics: ["0xf8e1a15aba9398e019f0b49df1a4fde98ee17ae345cb5f6b5e2c27f5033e8ce7"], data: "0xe57df55a9a044dadb27a82cab24f4ebc0cb94e0cf6d1aabe46a5b1f14d5ce7f4" },
  { address: ROLLS, topics: ["0x9c7a20ef9da5947c3f7f1e0d51163b5d987af21f254496bb3d1385e6db51d38a", "0x0000000000000000000000000000000000000000000000000000000000000089", "0x000000000000000000000000b8980ff66aaad42c1e46ea9dd2dc1c75a7a54039"], data: "0x0000000000000000000000000000000000000000000000000000000000000017" },
];

describe("a relayed roll reveal (live for every roll: it must read as it did before ascension joined it)", () => {
  it("sends Rolls.reveal with the builder code", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: ROLL_MISS_LOGS });
    const id = next();
    await relayRollReveal(id, false, SIG);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ functionName: "reveal", args: [id, false, SIG], dataSuffix: BUILDER_DATA_SUFFIX });
    expect(writes[0].address.toLowerCase()).toBe(addressOf("rolls").toLowerCase());
  });

  it("a miss: mined, with the pity its RollFailed event carries", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: ROLL_MISS_LOGS });
    expect(await relayRollReveal(next(), false, SIG)).toMatchObject({ kind: "mined", success: false, pity: 2 });
  });

  it("a hit: mined, read from RollSucceeded past the other contracts' logs, with a clean pity", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: ROLL_HIT_LOGS });
    expect(await relayRollReveal(next(), true, SIG)).toMatchObject({ kind: "mined", success: true, pity: 0 });
  });

  it("the chain's word, not the signed one, and nothing of the word ladder is read for a roll", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: ROLL_MISS_LOGS });
    expect(await relayRollReveal(next(), true, SIG)).toMatchObject({ kind: "mined", success: false, pity: 2 });
    expect(reads).toHaveLength(0);
  });

  it("reverted, not mined in the wait, and a refused send are what they were", async () => {
    receipt = () => ({ status: "reverted", blockNumber: BLOCK, logs: [] });
    expect((await relayRollReveal(next(), true, SIG)).kind).toBe("reverted");
    receipt = () => {
      throw new Error("timed out");
    };
    expect((await relayRollReveal(next(), true, SIG)).kind).toBe("pending");
    writeError = new Error("insufficient funds for gas");
    expect(await relayRollReveal(next(), true, SIG)).toEqual({ kind: "unavailable", reason: "relayer_unfunded" });
  });
});

describe("rolls and ascensions count their commits separately", () => {
  it("roll 7 and ascension 7 are two sends with two answers; a repeat of either reuses its own", async () => {
    // Under one key for both, the ascension would be answered with the roll's result for a minute.
    receipt = (hash) => ({ status: "success", blockNumber: BLOCK, logs: hash.endsWith("1") ? [] : MISS_LOGS });
    n = 0;
    const id = next();
    const roll = await relayRollReveal(id, true, SIG); // tx …1: no roll event → "pending"
    const ascension = await relayPrestigeReveal(id, false, SIG); // tx …2: the real miss
    expect(roll.kind).toBe("pending");
    expect(ascension).toMatchObject({ kind: "mined", success: false, pity: 1 });
    expect(writes).toHaveLength(2);
    expect(writes[0].address.toLowerCase()).toBe(addressOf("rolls").toLowerCase());
    expect(writes[1].address.toLowerCase()).toBe(addressOf("prestige").toLowerCase());
    // a repeat request for the same commit is answered by the first send, not a second one
    expect(await relayPrestigeReveal(id, false, SIG)).toBe(ascension);
    expect(await relayRollReveal(id, true, SIG)).toBe(roll);
    expect(writes).toHaveLength(2);
  });

  it("every relayed write carries the builder code", async () => {
    await relayRollReveal(next(), true, SIG);
    await relayPrestigeReveal(next(), true, SIG);
    expect(writes).toHaveLength(2);
    for (const w of writes) expect(w.dataSuffix).toBe(BUILDER_DATA_SUFFIX);
  });
});

/**
 * A pack's reveal (decisions.md #49). The receipt's logs are a real Base Sepolia pack reveal
 * (tests/pack-reveal-logs.ts): five transfers, then the one `Revealed`.
 */
const { relayLettersReveal } = await import("@/lib/onchain/relayer");
const { PACK_LETTERS, PACK_REVEAL_LOGS } = await import("./pack-reveal-logs");

describe("a relayed pack reveal", () => {
  it("sends Letters.reveal with the builder code, and answers with the letters the chain minted", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: PACK_REVEAL_LOGS });
    const id = next();
    const r = await relayLettersReveal(id, PACK_LETTERS, SIG);
    expect(r).toMatchObject({ kind: "mined", letterIndexes: PACK_LETTERS });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ functionName: "reveal", args: [id, PACK_LETTERS, SIG], dataSuffix: BUILDER_DATA_SUFFIX });
    expect(writes[0].address.toLowerCase()).toBe(addressOf("letters").toLowerCase());
    // the event says everything: nothing is read after it
    expect(reads).toHaveLength(0);
  });

  it("the chain's letters, not the signed ones: what the event names is what the answer says", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: PACK_REVEAL_LOGS });
    const r = await relayLettersReveal(next(), [0, 0, 0, 0, 0], SIG);
    expect(r).toMatchObject({ kind: "mined", letterIndexes: PACK_LETTERS });
  });

  it("mined with no Revealed event says only what is known: broadcast, and no letters", async () => {
    const r = await relayLettersReveal(next(), PACK_LETTERS, SIG);
    expect(r).toMatchObject({ kind: "pending" });
    expect(r).not.toHaveProperty("letterIndexes");
  });

  it("a reverted reveal and one not mined in the wait are both “broadcast”, with no letters", async () => {
    receipt = () => ({ status: "reverted", blockNumber: BLOCK, logs: [] });
    const reverted = await relayLettersReveal(next(), PACK_LETTERS, SIG);
    expect(reverted.kind).toBe("reverted");
    expect(reverted).not.toHaveProperty("letterIndexes");
    receipt = () => {
      throw new Error("timed out");
    };
    expect((await relayLettersReveal(next(), PACK_LETTERS, SIG)).kind).toBe("pending");
  });

  it("a refused send is “unavailable” (a capped letter would revert the estimate): the wallet path stays open", async () => {
    writeError = new Error("execution reverted: CapExceeded https://rpc.example/v2/SECRET");
    expect(await relayLettersReveal(next(), PACK_LETTERS, SIG)).toEqual({ kind: "unavailable", reason: "send_failed" });
    writeError = new Error("insufficient funds for gas * price + value");
    expect(await relayLettersReveal(next(), PACK_LETTERS, SIG)).toEqual({ kind: "unavailable", reason: "relayer_unfunded" });
  });

  it("with no relayer key nothing is sent", async () => {
    vi.stubEnv("RELAYER_PRIVATE_KEY", "");
    expect(await relayLettersReveal(next(), PACK_LETTERS, SIG)).toEqual({ kind: "unavailable", reason: "no_relayer" });
    expect(writes).toHaveLength(0);
  });

  it("a pack and a roll with the same commit id are different commits: neither answers for the other", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: PACK_REVEAL_LOGS });
    const id = next();
    const pack = await relayLettersReveal(id, PACK_LETTERS, SIG);
    const roll = await relayRollReveal(id, true, SIG); // the same receipt holds no roll event → "pending"
    expect(pack).toMatchObject({ kind: "mined", letterIndexes: PACK_LETTERS });
    expect(roll.kind).toBe("pending");
    expect(writes).toHaveLength(2);
    // a repeat request for the same pack is answered by the first send, not a second one
    expect(await relayLettersReveal(id, PACK_LETTERS, SIG)).toBe(pack);
    expect(writes).toHaveLength(2);
  });
});

/**
 * A reveal that can't land is never paid for twice (the fourteenth audit pass, `relayer-gas-drain`).
 * A roll's or a pack's reveal mints to the player, whose holder contract can refuse the letter (the
 * reveal then reverts every time) or burn gas. Each reveal is estimated alone before it is sent.
 */
const { screenRollReveals, relayRollReveals, ROLL_REVEAL_GAS_CEILING, LETTERS_REVEAL_GAS_CEILING } = await import("@/lib/onchain/relayer");
const { rollsAbi } = await import("@/lib/onchain/abis");
const { ContractFunctionExecutionError, ContractFunctionRevertedError, encodeErrorResult } = await import("viem");

/** What viem throws when an estimate reverts: the contract's own error inside, when the ABI knows it. */
const revertError = (data: `0x${string}`) =>
  new ContractFunctionExecutionError(new ContractFunctionRevertedError({ abi: rollsAbi, data, functionName: "reveal" }), {
    abi: rollsAbi,
    functionName: "reveal",
    args: [],
  });
const ALREADY = encodeErrorResult({ abi: rollsAbi, errorName: "AlreadyRevealed" });
/** A holder contract's own revert (not one of Rolls' errors). */
const REFUSED = "0xf23a6e61" as const;

describe("a reveal that would fail is never broadcast", () => {
  it("a single roll whose estimate reverts sends nothing: the wallet gets it (a holder that refuses its letter)", async () => {
    estimate = () => {
      throw revertError(REFUSED);
    };
    expect(await relayRollReveal(next(), true, SIG)).toEqual({ kind: "unavailable", reason: "reverts" });
    expect(writes).toHaveLength(0);
  });

  it("a single roll another request revealed first says so, and sends nothing", async () => {
    estimate = () => {
      throw revertError(ALREADY);
    };
    expect(await relayRollReveal(next(), true, SIG)).toEqual({ kind: "unavailable", reason: "already_revealed" });
    expect(writes).toHaveLength(0);
  });

  it("an estimate that fails for want of the RPC is a refused send, never quoting the error", async () => {
    estimate = () => {
      throw new Error("fetch failed: https://rpc.example/v2/SECRET");
    };
    expect(await relayRollReveal(next(), true, SIG)).toEqual({ kind: "unavailable", reason: "send_failed" });
    expect(writes).toHaveLength(0);
  });

  it("a reveal estimated above its ceiling is not sent (a hook that burns gas)", async () => {
    estimate = () => ROLL_REVEAL_GAS_CEILING + 1n;
    expect(await relayRollReveal(next(), true, SIG)).toEqual({ kind: "unavailable", reason: "gas_ceiling" });
    estimate = () => LETTERS_REVEAL_GAS_CEILING + 1n;
    expect(await relayLettersReveal(next(), PACK_LETTERS, SIG)).toEqual({ kind: "unavailable", reason: "gas_ceiling" });
    expect(writes).toHaveLength(0);
  });

  it("every roll and pack reveal carries a gas limit: half again on the estimate, never past the ceiling", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: ROLL_MISS_LOGS });
    estimate = () => 60_000n;
    await relayRollReveal(next(), false, SIG);
    estimate = () => ROLL_REVEAL_GAS_CEILING - 1n;
    await relayRollReveal(next(), false, SIG);
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: PACK_REVEAL_LOGS });
    estimate = () => 127_000n;
    await relayLettersReveal(next(), PACK_LETTERS, SIG);
    expect(writes.map((w) => w.gas)).toEqual([90_000n, ROLL_REVEAL_GAS_CEILING, 190_500n]);
    // the estimate is the relayer's own, of the very call it sends
    expect(estimates[0]).toMatchObject({ functionName: "reveal", dataSuffix: BUILDER_DATA_SUFFIX });
  });

  it("mined, reverted, and the commit still open at that block: failed, for a reason of its own", async () => {
    receipt = () => ({ status: "reverted", blockNumber: BLOCK, logs: [] });
    levelRead = () => [ROLLS, 4, 0, 0, false, 2, 0n]; // Rolls.commits: revealed is false
    const id = next();
    expect((await relayRollReveal(id, true, SIG)).kind).toBe("failed");
    expect(reads.at(-1)).toMatchObject({ functionName: "commits", args: [id], blockNumber: BLOCK });
    levelRead = () => [LETTERS, 5, false]; // Letters.commits: (buyer, count, revealed)
    expect((await relayLettersReveal(next(), PACK_LETTERS, SIG)).kind).toBe("failed");
  });

  it("mined, reverted, and revealed at that block (a lost race), or unreadable: reverted, as before, never struck", async () => {
    receipt = () => ({ status: "reverted", blockNumber: BLOCK, logs: [] });
    levelRead = () => [ROLLS, 4, 0, 0, true, 2, 0n];
    expect((await relayRollReveal(next(), true, SIG)).kind).toBe("reverted");
    levelRead = () => {
      throw new Error("missing trie node");
    };
    expect((await relayRollReveal(next(), true, SIG)).kind).toBe("reverted");
  });
});

describe("a round: each reveal screened alone, and the batch capped", () => {
  const item = (commitId: bigint, success = true) => ({ commitId, success, signature: SIG });

  it("screens each reveal by itself: send, already revealed, or the wallet (a revert, or over the ceiling)", async () => {
    const [a, b, c, d] = [next(), next(), next(), next()];
    estimate = (req) => {
      const id = req.args[0];
      if (id === b) throw revertError(ALREADY);
      if (id === c) throw revertError(REFUSED);
      return id === d ? ROLL_REVEAL_GAS_CEILING + 1n : 60_000n;
    };
    const verdicts = await screenRollReveals([item(a), item(b), item(c), item(d)]);
    expect([...verdicts.entries()]).toEqual([
      [String(a), "send"],
      [String(b), "already"],
      [String(c), "wallet"],
      [String(d), "wallet"],
    ]);
    expect(estimates.every((e) => e.functionName === "reveal" && e.address.toLowerCase() === ROLLS)).toBe(true);
    expect(writes).toHaveLength(0);
  });

  it("with no relayer key, every reveal goes to the wallet", async () => {
    vi.stubEnv("RELAYER_PRIVATE_KEY", "");
    const id = next();
    expect([...(await screenRollReveals([item(id)])).values()]).toEqual(["wallet"]);
  });

  it("the batch's gas limit is never past one ceiling a reveal; a silent reveal still open at that block is failed", async () => {
    // commit 135 has its RollFailed event; two others have none: one still open, one revealed by another request
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: ROLL_MISS_LOGS });
    const open = next();
    const raced = next();
    levelRead = (req) => [ROLLS, 4, 0, 0, req.args[0] === raced, 2, 0n];
    estimate = () => 10_000_000n; // a node's estimate far past any honest round
    const r = await relayRollReveals([item(135n, false), item(open), item(raced)]);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ functionName: "aggregate3", gas: ROLL_REVEAL_GAS_CEILING * 3n, dataSuffix: BUILDER_DATA_SUFFIX });
    expect(r.kind).toBe("mined");
    if (r.kind !== "mined") return;
    expect(r.outcomes.get("135")).toEqual({ success: false, pity: 2 });
    expect([...r.failed]).toEqual([String(open)]);
    // both silent reveals were read at the batch's own block
    expect(reads.filter((q) => q.functionName === "commits").every((q) => q.blockNumber === BLOCK)).toBe(true);
  });

  it("a round whose WHOLE send reverted (a hook burned the batch's gas): each commit still open at that block is failed", async () => {
    receipt = () => ({ status: "reverted", blockNumber: BLOCK, logs: [] });
    const open = next();
    const raced = next();
    levelRead = (req) => [ROLLS, 4, 0, 0, req.args[0] === raced, 2, 0n];
    const r = await relayRollReveals([item(open), item(raced)]);
    expect(r.kind).toBe("reverted");
    if (r.kind !== "reverted") return;
    expect([...r.failed]).toEqual([String(open)]);
    expect(reads.filter((q) => q.functionName === "commits").every((q) => q.blockNumber === BLOCK)).toBe(true);
    // unreadable is never failed: nothing is handed to a wallet on a guess
    levelRead = () => {
      throw new Error("missing trie node");
    };
    const unread = await relayRollReveals([item(next())]);
    expect(unread.kind === "reverted" && unread.failed.size).toBe(0);
  });

  it("the same round asked in another order shares one send", async () => {
    receipt = () => ({ status: "success", blockNumber: BLOCK, logs: [] });
    levelRead = () => [ROLLS, 4, 0, 0, true, 2, 0n];
    const [a, b] = [next(), next()];
    const first = await relayRollReveals([item(a), item(b)]);
    expect(await relayRollReveals([item(b), item(a)])).toBe(first);
    expect(writes).toHaveLength(1);
  });
});
