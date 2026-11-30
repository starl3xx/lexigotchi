/**
 * One word's case fee, read from ItemFees (decisions.md #90): a case is bought once in the Shop, and
 * each word it goes on costs a one-time fee in $WORD (the owner: $1). The fee is paid per wallet
 * (`ItemFees.paid(item, target, payer)`), so a profile has paid a word's fee when ANY of its wallets
 * has, for any case item. Read from the chain every time, never stored: a payment that landed
 * counts even if saving the word's case afterwards failed.
 *
 * `caseFeeOf` is the rule (pure, tested); `readCaseFee` reads its pieces in one multicall, for the
 * server's check before it puts a word in a case and for the game's Case button.
 */
import { itemFeesAbi } from "@/lib/onchain/abis";
import { itemFeesAddress } from "@/lib/onchain/addresses";
import { getPublicClient } from "@/lib/onchain/reads";
import { tokenIdOf } from "@/lib/onchain/tokenId";
import type { CaseFee } from "./cases";

/** What the chain says about one word's fee: each case item's fee, and every (item, wallet) payment. */
export interface CaseFeeReads {
  /** Each case item's fee. `quote`: its $WORD now, or null when the contract wouldn't quote it. */
  fees: readonly { itemId: number; priceUsdc: bigint; active: boolean; quote: bigint | null }[];
  /** Whether each (case item, wallet) pair has paid this word's fee. */
  paid: readonly boolean[];
}

/**
 * The word's fee (pure, tested): paid when any wallet paid it for any case item; otherwise the fee
 * of the lowest-numbered case item that has an active fee the contract can quote; otherwise null
 * (no fee to pay: nothing is offered).
 */
export function caseFeeOf(r: CaseFeeReads): CaseFee | null {
  if (r.paid.some(Boolean)) return { paid: true };
  const payable = [...r.fees]
    .filter((f) => f.active && f.priceUsdc > 0n && f.quote !== null && f.quote > 0n)
    .sort((a, b) => a.itemId - b.itemId)[0];
  return payable ? { paid: false, itemId: payable.itemId, priceUsdc: payable.priceUsdc, quote: payable.quote! } : null;
}

/**
 * Read one word's fee for a profile's wallets. Null where there is nothing to read (no ItemFees on
 * this network, no case item, or no wallet). Throws when a read fails: the caller must treat that
 * as unknown, never as "not paid".
 */
export async function readCaseFee(a: { caseItemIds: readonly number[]; word: string; wallets: readonly string[] }): Promise<CaseFee | null> {
  const address = itemFeesAddress();
  const items = [...new Set(a.caseItemIds)].filter((id) => Number.isInteger(id) && id > 0);
  const wallets = [...new Set(a.wallets.map((w) => w.toLowerCase()))] as `0x${string}`[];
  if (!address || items.length === 0 || wallets.length === 0) return null;
  const target = tokenIdOf(a.word);
  const feeCalls = items.map((id) => ({ address, abi: itemFeesAbi, functionName: "fees", args: [BigInt(id)] }) as const);
  const quoteCalls = items.map((id) => ({ address, abi: itemFeesAbi, functionName: "quote", args: [BigInt(id)] }) as const);
  const paidCalls = items.flatMap((id) =>
    wallets.map((w) => ({ address, abi: itemFeesAbi, functionName: "paid", args: [BigInt(id), target, w] }) as const),
  );
  const out = await getPublicClient().multicall({ allowFailure: true, contracts: [...feeCalls, ...quoteCalls, ...paidCalls] });
  const feeOut = out.slice(0, items.length);
  const quoteOut = out.slice(items.length, 2 * items.length);
  const paidOut = out.slice(2 * items.length);
  // A fee or a payment that can't be read is unknown, never "none": only a quote may fail (the
  // contract refuses to quote a fee that's switched off or can't be priced).
  if ([...feeOut, ...paidOut].some((r) => r.status !== "success")) throw new Error("case fee read failed");
  return caseFeeOf({
    fees: items.map((itemId, i) => {
      const [priceUsdc, , active] = feeOut[i].result as readonly [bigint, number, boolean];
      const q = quoteOut[i];
      return { itemId, priceUsdc, active, quote: q.status === "success" ? (q.result as bigint) : null };
    }),
    paid: paidOut.map((r) => r.result as boolean),
  });
}
