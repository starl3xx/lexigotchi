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
import { useCallback, useSyncExternalStore } from "react";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { getPublicClient } from "@/lib/onchain/reads";
import { NETWORK } from "@/lib/onchain/network";
import { sendCallsAttributed, WrongChainError, type Eip1193Provider, type SendResult } from "@/lib/onchain/sendCalls";
import { orThrowAfter, settleSend, withTimeout, type SendTrace, type TraceDeps } from "@/lib/onchain/traceSend";
import { encodeIntent, type EncodedCall } from "@/lib/admin/encode";
import { ABI_BY_KEY } from "@/lib/admin/abiByKey";
import { batchKey, checkSteps, verdictOf, type CheckReader, type RoleView, type StepCheck } from "@/lib/admin/execute";
import type { TxIntent } from "@/lib/admin/tx";

export type ExecRecord =
  | { step: "checking" }
  | { step: "blocked"; checks: StepCheck[] }
  | { step: "wallet"; checks: StepCheck[] }
  | { step: "waiting" | "done" | "failed" | "unsure"; checks: StepCheck[]; sent: SendResult; trace: SendTrace }
  | { step: "error"; message: string };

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

/** For tests: forget every record. */
export function resetExecuteStore() {
  records.clear();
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
async function follow(key: string, checks: StepCheck[], sent: SendResult, provider: Eip1193Provider) {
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
  put(key, { step: verdictOf(trace), checks, sent, trace });
}

function errorText(e: unknown): string {
  const err = e as { code?: number; message?: string; shortMessage?: string; data?: { originalError?: { code?: number } } };
  if (err?.code === 4001 || err?.data?.originalError?.code === 4001) return "You declined in the wallet. Nothing was sent.";
  if (e instanceof WrongChainError) return e.message;
  return (err?.shortMessage ?? err?.message ?? String(e)).slice(0, 200);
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

export function useAdminExecute(intents: readonly TxIntent[]) {
  const { address, connector, isConnected } = useAccount();
  const { openConnectModal } = useConnectModal();
  useSyncExternalStore(subscribe, () => version, () => 0);

  const batch = encodeBatch(intents);
  const key = "key" in batch ? batch.key : null;
  const record = key ? (records.get(key) ?? null) : null;
  const busy = busyKey();
  /** Another batch holds the send slot. */
  const lockedBy = busy && busy !== key ? records.get(busy)! : null;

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
      put(k, { step: "blocked", checks });
      return;
    }
    put(k, { step: "wallet", checks });
    let provider: Eip1193Provider;
    let sent: SendResult;
    try {
      provider = (await connector?.getProvider?.()) as Eip1193Provider;
      if (!provider) throw new Error("The wallet has no provider: reconnect it.");
      sent = await sendCallsAttributed(provider, address, batch.calls, { sponsored: false });
    } catch (e) {
      put(k, { step: "error", message: errorText(e) });
      return;
    }
    await follow(k, checks, sent, provider);
  }, [address, batch, connector, intents]);

  /** Ask the chain again about an unsure send. Sends nothing. */
  const recheck = useCallback(async () => {
    if (!key || !record || record.step !== "unsure") return;
    // A hash is traced on the chain alone; only a batch id needs the wallet, and without one it
    // stays "unsure" (never "failed": that would unlock a resend).
    const provider = ((await connector?.getProvider?.().catch(() => undefined)) as Eip1193Provider | undefined) ?? {
      request: () => Promise.reject(new Error("no wallet connected")),
    };
    await follow(key, record.checks, record.sent, provider);
  }, [connector, key, record]);

  return {
    /** The batch as calls, or why it can't be encoded. */
    batch,
    record,
    lockedBy,
    address: address ?? null,
    connected: isConnected && Boolean(address),
    connect: openConnectModal,
    run,
    recheck,
  };
}
