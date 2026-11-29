import { describe, expect, it } from "vitest";
import { decodeFunctionData, encodeFunctionData, toFunctionSelector, type AbiFunction } from "viem";
import { CONTRACTS, CONTRACT_BY_KEY } from "@/lib/admin/contracts";
import { ABI_BY_KEY } from "@/lib/admin/abiByKey";
import { abiOf, encodeIntent, typedValue } from "@/lib/admin/encode";
import type { TxIntent } from "@/lib/admin/tx";
import { lettersAbi, feeRouterAbi, wordsAbi, erc20Abi } from "@/lib/onchain/abis";
import { buildIntent } from "@/lib/admin/tx";

/**
 * The console's registry (lib/admin/contracts.ts) is typed by hand. Until "Execute in wallet", a
 * typo in a signature only made a `cast` command that failed in a terminal; now the console encodes
 * it and a wallet sends it. Every signature must be a function the contract really has.
 */
describe("every console function is in its contract's real ABI", () => {
  for (const c of CONTRACTS) {
    for (const fn of c.fns) {
      it(`${c.name}.${fn.signature}`, () => {
        const abi = ABI_BY_KEY[c.key];
        expect(abi, `no ABI for ${c.key}`).toBeTruthy();
        const want = toFunctionSelector(`function ${fn.signature}`);
        const have = abi.filter((x): x is AbiFunction => x.type === "function").map((x) => toFunctionSelector(x));
        expect(have, `${c.name} has no ${fn.signature}`).toContain(want);
        // The form's arguments line up with the signature's.
        expect(abiOf(fn.signature).inputs.length).toBe(fn.args.length);
      });
    }
  }
});

const ADDR = "0x1111111111111111111111111111111111111111";
const KEEPER = "0x2222222222222222222222222222222222222222";

describe("encodeIntent", () => {
  it("encodes setPriceKeeper exactly as viem does with the real ABI", () => {
    const def = CONTRACT_BY_KEY.letters;
    const fn = def.fns.find((f) => f.fn === "setPriceKeeper")!;
    const call = encodeIntent(buildIntent(def, fn, ADDR, { keeper: KEEPER }));
    expect(call.to).toBe(ADDR);
    expect(call.value).toBeUndefined();
    expect(call.data).toBe(encodeFunctionData({ abi: lettersAbi, functionName: "setPriceKeeper", args: [KEEPER] }));
  });

  it("encodes the FeeRouter split tuple from its four fields", () => {
    const def = CONTRACT_BY_KEY.feeRouter;
    const fn = def.fns.find((f) => f.fn === "setSplit")!;
    const values: Record<string, string> = {};
    for (const a of fn.args) {
      if (a.components) a.components.forEach((c, i) => (values[`${a.name}.${c.name}`] = ["4000", "3000", "2000", "1000"][i]));
      else values[a.name] = "0";
    }
    const call = encodeIntent(buildIntent(def, fn, ADDR, values));
    const decoded = decodeFunctionData({ abi: feeRouterAbi, data: call.data });
    expect(decoded.functionName).toBe("setSplit");
    const tuple = decoded.args![1] as Record<string, number>;
    expect(Object.values(tuple).map(Number)).toEqual([4000, 3000, 2000, 1000]);
  });

  it("encodes a list of token ids (Words.setGate)", () => {
    const def = CONTRACT_BY_KEY.words;
    const fn = def.fns.find((f) => f.fn === "setGate")!;
    const [ids, until] = fn.args.map((a) => a.name);
    const call = encodeIntent(buildIntent(def, fn, ADDR, { [ids]: "[1, 2,3]", [until]: "1764547200" }));
    const decoded = decodeFunctionData({ abi: wordsAbi, data: call.data });
    expect(decoded.args).toEqual([[1n, 2n, 3n], 1764547200n]);
  });

  it("encodes the Treasury tab's $WORD approve", () => {
    const intent: TxIntent = {
      contractKey: "word",
      contractName: "$WORD",
      address: ADDR,
      signature: "approve(address,uint256)",
      fn: "approve",
      args: [
        { name: "spender", type: "address", value: KEEPER },
        { name: "amount", type: "uint256", value: "1000000000000000000000000000" },
      ],
    };
    expect(encodeIntent(intent).data).toBe(
      encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [KEEPER, 10n ** 27n] }),
    );
  });

  it("carries a value as a hex quantity", () => {
    const intent: TxIntent = { contractKey: "x", contractName: "X", address: ADDR, signature: "ping()", fn: "ping", args: [], value: "255" };
    expect(encodeIntent(intent).value).toBe("0xff");
  });

  it("refuses rather than encode a bad call", () => {
    const def = CONTRACT_BY_KEY.letters;
    const fn = def.fns.find((f) => f.fn === "setPriceKeeper")!;
    expect(() => encodeIntent(buildIntent(def, fn, ADDR, { keeper: "0x123" }))).toThrow(/address/);
    expect(() => encodeIntent(buildIntent(def, fn, null, { keeper: KEEPER }))).toThrow(/no valid address/);
    expect(() => typedValue({ name: "cap", type: "uint32[3]" }, "[1,2]")).toThrow(/exactly 3/);
    expect(() => typedValue({ name: "flag", type: "bool" }, "yes")).toThrow(/true or false/);
  });
});
