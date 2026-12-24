"use client";
/**
 * "Execute in wallet" for the operator console: check, send, and follow a batch of `TxIntent`s.
 *
 * ONE send at a time for the whole console, and never a second one while the first may still land.
 * The record of each batch lives in this module, not in a component, so switching tabs mid-send
 * keeps the lock: a remounted button finds the send it started. A send that is only "unsure"
 * (pending, unseen, nobody could say) locks every button until the page is reloaded; "Check again"
 * asks the chain once more without sending. That is the rule that keeps a seed from going out twice.
 *
 * Sends go through `sendCallsAttributed` (the builder suffix, the chain guard), never sponsored:
 * the paymaster policy covers player actions, not owner calls.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { getPublicClient } from "@/lib/onchain/reads";
import { NETWORK } from "@/lib/onchain/network";
import { ensureChain, sendCallsAttributed, WrongChainError, type Eip1193Provider, type SendResult } from "@/lib/onchain/sendCalls";
import { orThrowAfter, settleSend, withTimeout, type SendTrace, type TraceDeps } from "@/lib/onchain/traceSend";
import { encodeIntent, type EncodedCall } from "@/lib/admin/encode";
import { ABI_BY_KEY } from "@/lib/admin/abiByKey";
import { batchKey, checkSteps, roleOf, senderNote, verdictOf, type CheckReader, type RoleView, type StepCheck } from "@/lib/admin/execute";
import type { TxIntent } from "@/lib/admin/tx";

export type ExecRecord =
  | { step: "checking" }
  /** `from`: the wallet the checks were for. Another wallet has its own answer. */
  | { step: "blocked"; checks: StepCheck[]; from: string }
  | { step: "wallet"; checks: StepCheck[] }
  | {
      step: "waiting" | "done" | "failed" | "unsure";
      checks: StepCheck[];
      sent: SendResult;
      trace: SendTrace;
      /** Calls of the batch never sent: the one-at-a-time fallback stopped after a step didn't land. */
      short?: number;
    }
  /**
   * The wallet threw after the send began (not a decline): part of the batch may be out, and its
   * hashes are lost with the throw. Locked like "unsure", with nothing to trace.
   */
  | { step: "unsure"; checks: StepCheck[]; sent: null; trace: null; message: string }
  /** Nothing was sent (or, for a declined batch of several calls, see `partial`): a retry is safe. */
  | { step: "error"; message: string; partial?: boolean };

/** Steps during which nothing else may start. */
const BUSY = new Set<ExecRecord["step"]>(["checking", "wallet", "waiting", "unsure"]);

const records = new Map<string, ExecRecord>();
const listeners = new Set<() => void>();
let version = 0;

function put(key: string, r: ExecRecord) {
  records.set(key, r);
  version++;
  for (const l of listeners) l();
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The batch that holds the console's one send slot, if any. */
export function busyKey(): string | null {
  for (const [k, r] of records) if (BUSY.has(r.step)) return k;
  return null;
}

/** Whether any send of this console is in progress or may still land. */
export function useConsoleBusy(): boolean {
  return useSyncExternalStore(subscribe, () => busyKey() !== null, () => false);
}

/** For tests: forget every record. */
export function resetExecuteStore() {
  records.clear();
  roles.clear();
  version++;
  for (const l of listeners) l();
}

const READ_MS = 8_000;
const roleAbi = (name: RoleView) =>
  [{ type: "function", name, inputs: [], outputs: [{ name: "", type: "address" }], stateMutability: "view" }] as const;

function reader(): CheckReader {
  const client = getPublicClient();
  return {
    role: async (to, view) =>
      String(await orThrowAfter(client.readContract({ address: to, abi: roleAbi(view), functionName: view }), READ_MS)),
    dryRun: async (from, call) => {
      await orThrowAfter(
        client.call({ account: from, to: call.to, data: call.data, value: call.value ? BigInt(call.value) : undefined }),
        READ_MS,
      );
    },
  };
}

function traceDeps(provider: Eip1193Provider): TraceDeps {
  const client = getPublicClient();
  const notFound = (e: unknown, name: string) => {
    if ((e as { name?: string })?.name === name) return null;
    throw e;
  };
  return {
    chainId: NETWORK.id,
    walletTimeoutMs: 5_000,
    receipt: (hash) =>
      orThrowAfter(client.getTransactionReceipt({ hash }), 5_000).then(
        (r) => ({ status: r.status }),
        (e) => notFound(e, "TransactionReceiptNotFoundError"),
      ),
    known: (hash) =>
      orThrowAfter(client.getTransaction({ hash }), 5_000).then(
        () => true,
        (e) => notFound(e, "TransactionNotFoundError") ?? false,
      ),
    callsStatus: (id) => provider.request({ method: "wallet_getCallsStatus", params: [id] }),
  };
}

/** Follow a send until its fate is known, writing each answer to the record. */
async function follow(key: string, checks: StepCheck[], sent: SendResult, provider: Eip1193Provider, calls: number) {
  const last: { trace: SendTrace } = { trace: { kind: "unknown" } };
  put(key, { step: "waiting", checks, sent, trace: last.trace });
  const settled = await withTimeout(
    settleSend(sent, traceDeps(provider), {
      onTrace: (t) => {
        last.trace = t;
        put(key, { step: "waiting", checks, sent, trace: t });
      },
    }),
    60_000,
    null,
  );
  const trace = settled ?? last.trace;
  // A fallback send stopped early (its wait answered false) whose sent part all landed is NOT done:
  // the rest was never sent. Nothing of it is still out, so sending again is safe.
  const short = sent.via === "sendTransaction" ? calls - sent.hashes.length : 0;
  const verdict = verdictOf(trace);
  put(key, { step: verdict === "done" && short > 0 ? "failed" : verdict, checks, sent, trace, short });
}

function declined(e: unknown): boolean {
  const err = e as { code?: number; data?: { originalError?: { code?: number } } };
  return err?.code === 4001 || err?.data?.originalError?.code === 4001;
}

function errorText(e: unknown): string {
  if (declined(e)) return "You declined in the wallet. Nothing was sent.";
  if (e instanceof WrongChainError) return e.message;
  const err = e as { message?: string; shortMessage?: string };
  return (err?.shortMessage ?? err?.message ?? String(e)).slice(0, 200);
}

/**
 * Wait for a transaction of the fallback to land. False (a revert, or no receipt in time, or a read
 * that failed) stops the rest of the batch, and the hashes sent so far are traced as usual: a revert
 * is "failed" (retry is safe), a transaction still out is "unsure" (locked), each with its link.
 */
async function landed(hash: string): Promise<boolean> {
  try {
    const r = await getPublicClient().waitForTransactionReceipt({ hash: hash as `0x${string}`, timeout: 180_000 });
    return r.status === "success";
  } catch {
    return false;
  }
}

/** Encode a batch, or say what is wrong with it. */
export function encodeBatch(intents: readonly TxIntent[]): { calls: EncodedCall[]; key: string } | { error: string } {
  try {
    const calls = intents.map(encodeIntent);
    return { calls, key: batchKey(calls) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/** Role reads a few buttons share: a tab may show many forms of one contract. Short, since a role can move. */
const roles = new Map<string, { at: number; holder: Promise<string> }>();
const ROLE_FRESH_MS = 15_000;
function roleHolder(to: `0x${string}`, view: RoleView): Promise<string> {
  const k = `${to.toLowerCase()}:${view}`;
  const hit = roles.get(k);
  if (hit && Date.now() - hit.at < ROLE_FRESH_MS) return hit.holder;
  const holder = reader().role(to, view);
  roles.set(k, { at: Date.now(), holder });
  holder.catch(() => roles.delete(k));
  return holder;
}

/**
 * Whether the connected wallet is the wrong one for this batch, said BEFORE a phrase is typed: the
 * sentence that names the right wallet, or null. Null also while it is read and when it can't be:
 * `run` checks again and is the one that decides.
 */
function useWrongWallet(intents: readonly TxIntent[], key: string | null, address: string | undefined, ask: boolean): string | null {
  const [found, setFound] = useState<{ key: string; address: string; note: string } | null>(null);
  useEffect(() => {
    if (!ask || !key || !address) return;
    let live = true;
    void Promise.all(
      intents.map(async (intent) => {
        const view = roleOf(intent);
        if (!view) return null;
        const holder = await roleHolder(intent.address as `0x${string}`, view).catch(() => null);
        return holder && holder.toLowerCase() !== address.toLowerCase() ? senderNote(intent, view, holder) : null;
      }),
    ).then((notes) => {
      const note = notes.find((x) => x !== null);
      if (live) setFound(note ? { key, address, note } : null);
    });
    return () => {
      live = false;
    };
    // `key` is the exact calls, so the intents behind it are the same ones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, key, address]);
  return found && found.key === key && found.address === address ? found.note : null;
}

export function useAdminExecute(intents: readonly TxIntent[], ready = true) {
  const { address, connector, isConnected } = useAccount();
  const { openConnectModal } = useConnectModal();
  useSyncExternalStore(subscribe, () => version, () => 0);

  const batch = encodeBatch(intents);
  const key = "key" in batch ? batch.key : null;
  const kept = key ? (records.get(key) ?? null) : null;
  const record = kept?.step === "blocked" && kept.from !== address ? null : kept;
  const busy = busyKey();
  /** Another batch holds the send slot. */
  const lockedBy = busy && busy !== key ? records.get(busy)! : null;

  const wrongWallet = useWrongWallet(intents, key, address, ready);

  const run = useCallback(async () => {
    if (!("key" in batch) || busyKey() || !address) return;
    const k = batch.key;
    put(k, { step: "checking" });
    let checks: StepCheck[];
    try {
      checks = await checkSteps(
        address,
        intents.map((intent, i) => ({ intent, call: batch.calls[i], abi: ABI_BY_KEY[intent.contractKey] })),
        reader(),
      );
    } catch (e) {
      put(k, { step: "error", message: errorText(e) });
      return;
    }
    if (checks.some((c) => c.status === "problem")) {
      put(k, { step: "blocked", checks, from: address });
      return;
    }
    put(k, { step: "wallet", checks });
    let provider: Eip1193Provider;
    try {
      // Everything that can fail BEFORE anything is sent fails here: no provider, the wrong chain.
      provider = (await connector?.getProvider?.()) as Eip1193Provider;
      if (!provider) throw new Error("The wallet has no provider: reconnect it.");
      await ensureChain(provider);
    } catch (e) {
      put(k, { step: "error", message: errorText(e) });
      return;
    }
    let sent: SendResult;
    try {
      sent = await sendCallsAttributed(provider, address, batch.calls, {
        sponsored: false,
        // A wallet without batches gets one transaction a call: wait for each to land before the
        // next, so the wallet estimates a seed after its approve, and a reverted approve stops it.
        waitBetween: landed,
      });
    } catch (e) {
      if (declined(e)) {
        // A decline of the first prompt sends nothing. In the one-at-a-time fallback, a decline of a
        // later prompt leaves the earlier calls out: an approve or a setter, which may go again.
        const several = batch.calls.length > 1;
        put(k, {
          step: "error",
          partial: several,
          message: several
            ? "You declined in the wallet. If the wallet had already sent the first calls, they stand: check the list below before sending again."
            : "You declined in the wallet. Nothing was sent.",
        });
        return;
      }
      // Any other throw once the send began may follow a broadcast (a relay timeout, or a later
      // call of the fallback failing after the first went out). Lock, and say where to look.
      put(k, { step: "unsure", checks, sent: null, trace: null, message: errorText(e) });
      return;
    }
    await follow(k, checks, sent, provider, batch.calls.length);
  }, [address, batch, connector, intents]);

  /** Ask the chain again about an unsure send. Sends nothing. */
  const recheck = useCallback(async () => {
    if (!key || !record || record.step !== "unsure" || !record.sent) return;
    // A hash is traced on the chain alone; only a batch id needs the wallet, and without one it
    // stays "unsure" (never "failed": that would unlock a resend).
    const provider = ((await connector?.getProvider?.().catch(() => undefined)) as Eip1193Provider | undefined) ?? {
      request: () => Promise.reject(new Error("no wallet connected")),
    };
    await follow(key, record.checks, record.sent, provider, "calls" in batch ? batch.calls.length : 0);
  }, [batch, connector, key, record]);

  return {
    /** The batch as calls, or why it can't be encoded. */
    batch,
    record,
    lockedBy,
    /** Names the wallet that can send this, when the connected one can't. */
    wrongWallet,
    address: address ?? null,
    connected: isConnected && Boolean(address),
    connect: openConnectModal,
    run,
    recheck,
  };
}
