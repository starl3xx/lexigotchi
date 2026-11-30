/**
 * Reading one word's case fee from ItemFees (lib/shop/caseFee, decisions.md #90), with the chain
 * stood in for: the word is hashed as Words hashes it (UPPERCASE), every wallet and every case item
 * is asked, a read that fails is unknown (never "not paid"), and only a quote may fail.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodeFunctionResult, encodeAbiParameters } from "viem";
import { itemFeesAbi } from "@/lib/onchain/abis";
import { tokenIdOf } from "@/lib/onchain/tokenId";

/**
 * `fees(itemId)` as viem decodes it from the generated ABI: a public mapping's getter has three
 * outputs, so it comes back as an ARRAY (Shop.item returns one struct, so that one is an object).
 * Built with viem's own decoder, so a change of shape fails here, not on the chain.
 */
const feesAnswer = (priceUsdc: bigint, source: number, active: boolean) =>
  decodeFunctionResult({
    abi: itemFeesAbi,
    functionName: "fees",
    data: encodeAbiParameters([{ type: "uint128" }, { type: "uint8" }, { type: "bool" }], [priceUsdc, source, active]),
  });

const FEES = "0x00000000000000000000000000000000000f3e05";
let address: string | null = FEES;
type Read = { functionName: string; args: readonly unknown[] };
let asked: Read[] = [];
let answer: (r: Read) => { status: "success"; result: unknown } | { status: "failure"; error: Error } = () => ({ status: "success", result: false });

vi.mock("@/lib/onchain/addresses", async (orig) => ({ ...(await orig<typeof import("@/lib/onchain/addresses")>()), itemFeesAddress: () => address }));
vi.mock("@/lib/onchain/reads", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/reads")>()),
  getPublicClient: () => ({
    multicall: async ({ contracts }: { contracts: Read[] }) => {
      asked = contracts;
      return contracts.map(answer);
    },
  }),
}));

const { readCaseFee } = await import("@/lib/shop/caseFee");
const W1 = "0x00000000000000000000000000000000000000A1";
const W2 = "0x00000000000000000000000000000000000000b2";
const QUOTE = 4_220_000n * 10n ** 18n;

beforeEach(() => {
  address = FEES;
  asked = [];
  answer = (r) =>
    r.functionName === "fees"
      ? { status: "success", result: feesAnswer(1_000_000n, 0, true) }
      : r.functionName === "quote"
        ? { status: "success", result: QUOTE }
        : { status: "success", result: false };
});

describe("reading a word's case fee", () => {
  it("reads fees() in the shape viem decodes it: price, source, active", () => {
    expect(Array.isArray(feesAnswer(1_000_000n, 0, true))).toBe(true);
    expect(feesAnswer(2_500_000n, 2, false)).toEqual([2_500_000n, 2, false]);
  });

  it("hashes the word as Words does, whatever its case, and asks every wallet for every case item", async () => {
    const fee = await readCaseFee({ caseItemIds: [4, 9], word: "crane", wallets: [W1, W2, W1.toLowerCase()] });
    expect(fee).toEqual({ paid: false, itemId: 4, priceUsdc: 1_000_000n, quote: QUOTE });
    const paid = asked.filter((r) => r.functionName === "paid");
    expect(paid).toHaveLength(4); // two items × two wallets (the repeat named once)
    for (const r of paid) expect(r.args[1]).toBe(tokenIdOf("CRANE"));
    expect(paid.map((r) => `${r.args[0]}:${String(r.args[2])}`).sort()).toEqual(
      [`4:${W1.toLowerCase()}`, `4:${W2}`, `9:${W1.toLowerCase()}`, `9:${W2}`].sort(),
    );
  });

  it("is paid when any wallet paid it", async () => {
    answer = (r) => (r.functionName === "paid" && r.args[2] === W2 ? { status: "success", result: true } : r.functionName === "fees" ? { status: "success", result: feesAnswer(1_000_000n, 0, true) } : { status: "success", result: r.functionName === "quote" ? QUOTE : false });
    expect(await readCaseFee({ caseItemIds: [4], word: "CRANE", wallets: [W1, W2] })).toEqual({ paid: true });
  });

  it("throws when a fee or a payment can't be read: unknown, never \"not paid\"", async () => {
    answer = (r) => (r.functionName === "paid" ? { status: "failure", error: new Error("rpc") } : { status: "success", result: r.functionName === "fees" ? feesAnswer(1_000_000n, 0, true) : QUOTE });
    await expect(readCaseFee({ caseItemIds: [4], word: "CRANE", wallets: [W1] })).rejects.toThrow();
    answer = (r) => (r.functionName === "fees" ? { status: "failure", error: new Error("rpc") } : { status: "success", result: r.functionName === "quote" ? QUOTE : false });
    await expect(readCaseFee({ caseItemIds: [4], word: "CRANE", wallets: [W1] })).rejects.toThrow();
  });

  it("offers nothing when the contract won't quote the fee (switched off, or no peg)", async () => {
    answer = (r) => (r.functionName === "quote" ? { status: "failure", error: new Error("NoFee") } : { status: "success", result: r.functionName === "fees" ? feesAnswer(1_000_000n, 0, true) : false });
    expect(await readCaseFee({ caseItemIds: [4], word: "CRANE", wallets: [W1] })).toBeNull();
  });

  it("reads nothing with no ItemFees, no case item, or no wallet", async () => {
    address = null;
    expect(await readCaseFee({ caseItemIds: [4], word: "CRANE", wallets: [W1] })).toBeNull();
    address = FEES;
    expect(await readCaseFee({ caseItemIds: [], word: "CRANE", wallets: [W1] })).toBeNull();
    expect(await readCaseFee({ caseItemIds: [4], word: "CRANE", wallets: [] })).toBeNull();
    expect(asked).toEqual([]);
  });
});
