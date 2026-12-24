/**
 * The console's "Execute in wallet": the checks before a send and the words for what became of it.
 *
 * The console used to stop at a `cast` command. Now the connected wallet can send the same calls,
 * through the one write chokepoint (`sendCallsAttributed`, so the builder suffix rides along). Before
 * the wallet opens, every call is checked from the CONNECTED wallet: the contract's own `owner()` (or
 * `keeper()`) against it, so a wrong wallet is named before anything is signed, and a dry run
 * (`eth_call`) that would show a revert. A call that follows an approve in the same batch is not
 * dry-run: it needs the allowance the approve gives, so it would always "fail" alone. The button
 * says which calls were not checked.
 *
 * Pure apart from the reader passed in, so it is tested without a chain (tests/admin-execute.test.ts).
 */
import { BaseError, ContractFunctionRevertedError, decodeErrorResult, type Abi } from "viem";
import { CONTRACT_BY_KEY, type FnKind } from "./contracts";
import type { ContractKey } from "./deployments";
import { ABI_BY_KEY } from "./abiByKey";
import type { TxIntent } from "./tx";
import type { EncodedCall } from "./encode";
import type { SendTrace } from "@/lib/onchain/traceSend";

/** The view that names who may call a function, or null when the function has no single caller. */
export type RoleView = "owner" | "keeper" | "priceKeeper" | "pendingOwner";

/**
 * The role an intent needs, from the console's registry, and only a view its contract really has
 * (tests/admin-execute.test.tsx holds every registry function to that). A repeg is the price
 * keeper's; a "keeper" call on a contract with no keeper (SaleFees.flush, Shop.sweep) is anyone's,
 * and an off-registry target such as $WORD has no role: the dry run alone checks those.
 */
export function roleOf(intent: TxIntent): RoleView | null {
  const def = CONTRACT_BY_KEY[intent.contractKey as ContractKey];
  const fn = def?.fns.find((f) => f.signature === intent.signature);
  if (!fn) return null;
  const byKind: Partial<Record<FnKind, RoleView>> = { owner: "owner", lifecycle: "owner", keeper: "keeper" };
  const want: RoleView | null =
    fn.fn === "acceptOwnership" ? "pendingOwner" : fn.kind === "keeper" && /^repeg/.test(fn.fn) ? "priceKeeper" : (byKind[fn.kind] ?? null);
  const abi = ABI_BY_KEY[def.key];
  const has = abi?.some((x) => x.type === "function" && x.name === want && x.inputs.length === 0);
  return want && has ? want : null;
}

const ROLE_NAME: Record<RoleView, string> = { owner: "owner", keeper: "keeper", priceKeeper: "price keeper", pendingOwner: "pending owner" };

/** The sentence that names the one wallet that can send a call. */
export function senderNote(intent: TxIntent, view: RoleView, holder: string): string {
  return `Only ${intent.contractName}'s ${ROLE_NAME[view]} can send this: ${holder}.`;
}

/** Reads the checks need: injected, so the rules run without a chain. */
export interface CheckReader {
  /** The address a role view returns. Throws when it can't be read. */
  role: (to: `0x${string}`, view: RoleView) => Promise<string>;
  /** A dry run of the call from `from`. Resolves when it would succeed, throws with the revert when not. */
  dryRun: (from: `0x${string}`, call: EncodedCall) => Promise<void>;
}

export interface StepCheck {
  label: string;
  /** "ok": the role matched and the dry run passed; "skipped": not dry-run (follows an approve). */
  status: "ok" | "skipped" | "problem";
  /** A sentence for a problem, or why a step was skipped. */
  note?: string;
}

/** Why a dry run failed, in words: the contract's own error name where the console knows the ABI. */
export function revertReason(err: unknown, abi?: Abi): string {
  if (err instanceof BaseError) {
    const reverted = err.walk((e) => e instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
    if (reverted?.data?.errorName) return reverted.data.errorName;
    const raw = err.walk((e) => typeof (e as { data?: unknown }).data === "string") as { data?: string } | null;
    if (abi && raw?.data && /^0x[0-9a-f]{8}/i.test(raw.data)) {
      try {
        return decodeErrorResult({ abi, data: raw.data as `0x${string}` }).errorName;
      } catch {
        /* not one of this contract's errors */
      }
    }
    return err.shortMessage;
  }
  return err instanceof Error ? err.message : String(err);
}

/**
 * Check every step from the connected wallet. A role that doesn't match is a problem that names the
 * right wallet; a read that fails is a problem too (never "probably fine"). Steps after an approve
 * are skipped, with the reason.
 */
export async function checkSteps(
  from: `0x${string}`,
  steps: readonly { intent: TxIntent; call: EncodedCall; abi?: Abi }[],
  read: CheckReader,
): Promise<StepCheck[]> {
  const out: StepCheck[] = [];
  let afterApprove = false;
  for (const { intent, call, abi } of steps) {
    const label = `${intent.contractName}.${intent.fn}`;
    const view = roleOf(intent);
    if (view) {
      let holder: string;
      try {
        holder = await read.role(call.to, view);
      } catch (e) {
        out.push({ label, status: "problem", note: `Couldn't read ${intent.contractName}'s ${ROLE_NAME[view]}: ${revertReason(e)}` });
        afterApprove ||= intent.fn === "approve";
        continue;
      }
      if (holder.toLowerCase() !== from.toLowerCase()) {
        out.push({ label, status: "problem", note: `${senderNote(intent, view, holder)} Connect that wallet.` });
        afterApprove ||= intent.fn === "approve";
        continue;
      }
    }
    if (afterApprove) {
      out.push({ label, status: "skipped", note: "Not dry-run: it needs the approve before it to land first." });
    } else {
      try {
        await read.dryRun(from, call);
        out.push({ label, status: "ok" });
      } catch (e) {
        out.push({ label, status: "problem", note: `A dry run reverts: ${revertReason(e, abi)}` });
      }
    }
    afterApprove ||= intent.fn === "approve";
  }
  return out;
}

/**
 * What a send's trace means for the button. "done": it landed. "failed": it can't have happened,
 * so sending again is safe. "unsure": it may still land, so the console sends NOTHING more until the
 * page is reloaded (a second send of a seed would seed twice).
 */
export type SendVerdict = "done" | "failed" | "unsure";

export function verdictOf(trace: SendTrace): SendVerdict {
  switch (trace.kind) {
    case "landed":
    case "seen":
      return "done";
    case "reverted":
    case "wallet_failed":
    case "other_chain":
      return "failed";
    default:
      return "unsure";
  }
}

/** One line for a trace, for the operator. */
export function traceLine(trace: SendTrace, chainName: string): string {
  switch (trace.kind) {
    case "landed":
      return `Landed on ${chainName}.`;
    case "seen":
      return "The change shows on the chain.";
    case "reverted":
      return `A transaction reverted on ${chainName}: it changed nothing.`;
    case "wallet_failed":
      return "The wallet says the batch failed: nothing changed.";
    case "other_chain":
      return `The wallet ran it on chain ${trace.chainId}, not ${chainName}.`;
    case "pending":
      return `${chainName} knows the transaction and hasn't mined it yet.`;
    case "unseen":
      return `${chainName} hasn't seen the transaction yet (still in the wallet, or never sent).`;
    case "wallet_pending":
      return "The wallet says the batch is still pending.";
    default:
      return "Nobody could say whether it landed.";
  }
}

/** The hashes a send names, for explorer links: every one of a one-at-a-time send, else the trace's. */
export function hashesOf(trace: SendTrace | null, sent: { via: string; hashes?: string[] } | null): string[] {
  if (sent?.via === "sendTransaction" && sent.hashes?.length) return sent.hashes;
  return trace && "hash" in trace ? [trace.hash] : [];
}

/** The key one batch is known by: the exact calls, in order. */
export function batchKey(calls: readonly EncodedCall[]): string {
  return calls.map((c) => `${c.to.toLowerCase()}:${c.data}:${c.value ?? "0x0"}`).join("|");
}
