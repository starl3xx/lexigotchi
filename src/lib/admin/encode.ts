/**
 * The console's transaction plans as calldata, so "Execute in wallet" can send them.
 *
 * A `TxIntent` (lib/admin/tx.ts) is a human signature and text values, which is all `cast` and the
 * Safe builder need. A wallet needs bytes: this file parses the signature as an ABI item and turns
 * each text value into the typed value viem encodes. Its own file, so `tx.ts` stays free of viem.
 * `tests/admin-encode.test.ts` checks every function of the console's registry against its
 * contract's real ABI: until the button, a typo in a signature cost nothing; now it would send a
 * call no contract answers.
 */
import { encodeFunctionData, getAddress, parseAbiItem, type AbiFunction, type AbiParameter } from "viem";
import { validateIntent, type TxIntent } from "./tx";
import { isAddress } from "./format";

export interface EncodedCall {
  to: `0x${string}`;
  data: `0x${string}`;
  /** Wei as a hex quantity, or undefined for none. */
  value?: `0x${string}`;
}

/** The signature as an ABI function ("setPriceKeeper(address)" → its AbiFunction). */
export function abiOf(signature: string): AbiFunction {
  return parseAbiItem(`function ${signature}`) as AbiFunction;
}

/** Split "a,b,(c,d),[e,f]" at its top-level commas. */
function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim() !== "") out.push(cur.trim());
  return out;
}

/** One text value as the typed value viem encodes for `param`. Throws with the argument's name. */
export function typedValue(param: AbiParameter, raw: string): unknown {
  const v = raw.trim();
  const name = param.name || param.type;
  const list = /^(.*)\[(\d*)\]$/.exec(param.type);
  if (list) {
    if (!/^\[.*\]$/.test(v)) throw new Error(`${name} must be a list like [1,2,3]`);
    const items = splitTop(v.slice(1, -1));
    if (list[2] !== "" && items.length !== Number(list[2])) throw new Error(`${name} needs exactly ${list[2]} values`);
    return items.map((item) => typedValue({ ...param, type: list[1] } as AbiParameter, item));
  }
  if (param.type === "tuple") {
    const parts = splitTop(v.replace(/^\(|\)$/g, ""));
    const comps = (param as { components: readonly AbiParameter[] }).components;
    if (parts.length !== comps.length) throw new Error(`${name} needs ${comps.length} values`);
    return comps.map((c, i) => typedValue(c, parts[i]));
  }
  if (param.type === "address") {
    const clean = v.replace(/^["']|["']$/g, "");
    if (!isAddress(clean)) throw new Error(`${name} must be a 0x address`);
    return getAddress(clean);
  }
  if (param.type === "bool") {
    if (v !== "true" && v !== "false") throw new Error(`${name} must be true or false`);
    return v === "true";
  }
  if (/^u?int\d*$/.test(param.type)) {
    if (!/^-?\d+$/.test(v)) throw new Error(`${name} must be a whole number`);
    return BigInt(v);
  }
  if (/^bytes\d*$/.test(param.type)) {
    if (!/^0x[0-9a-fA-F]*$/.test(v)) throw new Error(`${name} must be 0x hex`);
    return v as `0x${string}`;
  }
  if (param.type === "string") return raw;
  throw new Error(`${name}: type ${param.type} isn't supported here`);
}

/** A whole intent as one call. Throws, naming what is wrong, rather than encode a bad call. */
export function encodeIntent(intent: TxIntent): EncodedCall {
  const errs = validateIntent(intent);
  if (errs.length) throw new Error(errs.join(" · "));
  if (!intent.address || !isAddress(intent.address)) throw new Error(`${intent.contractName} has no valid address`);
  const abi = abiOf(intent.signature);
  if (abi.inputs.length !== intent.args.length) {
    throw new Error(`${intent.signature} takes ${abi.inputs.length} arguments, the form has ${intent.args.length}`);
  }
  const args = abi.inputs.map((p, i) => typedValue(p, intent.args[i].value));
  const data = encodeFunctionData({ abi: [abi], functionName: abi.name, args });
  const wei = intent.value && intent.value !== "0" ? BigInt(intent.value) : 0n;
  return { to: getAddress(intent.address), data, value: wei > 0n ? (`0x${wei.toString(16)}` as `0x${string}`) : undefined };
}
