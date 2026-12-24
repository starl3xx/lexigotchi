"use client";
/**
 * The console's "Execute in wallet" button: sends a batch of `TxIntent`s from the connected wallet
 * (useAdminExecute) and shows what happened, with each transaction on the explorer.
 *
 * What it shows before a send, so nothing is sent to a surprise: every target's FULL address, marked
 * when it is not the committed registry's (a browser override from the Deployments tab), and the
 * sending wallet. When only another wallet, the owner's, can send it, a button changes to that one and
 * keeps the console up (walletSwitch): after the check refuses, or at once with `early`. It refuses outright when the registry is for another chain than the build sends on.
 */
import { useEffect, useRef } from "react";
import { NETWORK } from "@/lib/onchain/network";
import { BASE_DEPLOYMENTS, type ContractKey } from "@/lib/admin/deployments";
import { hashesOf, traceLine } from "@/lib/admin/execute";
import type { TxIntent } from "@/lib/admin/tx";
import { useDeployments } from "./useDeployments";
import { useAdminExecute, type ExecRecord } from "./useAdminExecute";
import { useSwitchWallet } from "./walletSwitch";
import { ConfirmButton, StatusBadge } from "./ui";
import { Check, CircleNotch, Wallet, Warning } from "./icons";

/** The committed address for an intent's target, or null when the registry has none. */
function committedOf(intent: TxIntent): string | null {
  if (intent.contractKey === "word") return BASE_DEPLOYMENTS.wordToken || null;
  return BASE_DEPLOYMENTS.contracts[intent.contractKey as ContractKey] ?? null;
}

const btn =
  "inline-flex items-center gap-1.5 rounded-xl border-[3px] border-ink bg-paper px-3 py-1.5 text-xs font-extrabold shadow-[3px_3px_0_#1b1714] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:cursor-not-allowed disabled:border-ink/40 disabled:text-ink/40 disabled:shadow-none";

function TxLinks({ record, from }: { record: Extract<ExecRecord, { sent: unknown }>; from: string | null }) {
  const hashes = hashesOf(record.trace, record.sent as { via: string; hashes?: string[] } | null);
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
      {hashes.map((h) => (
        <a key={h} href={`${NETWORK.explorer}/tx/${h}`} target="_blank" rel="noreferrer" className="font-mono underline">
          {h.slice(0, 10)}…{h.slice(-8)}
        </a>
      ))}
      {hashes.length === 0 && from && (
        <a href={`${NETWORK.explorer}/address/${from}`} target="_blank" rel="noreferrer" className="underline">
          The sending wallet on the explorer
        </a>
      )}
    </div>
  );
}

export function ExecuteButton({
  intents,
  ready,
  confirmPhrase,
  label = "Execute in wallet",
  early = false,
  onSettled,
}: {
  intents: readonly TxIntent[];
  /** The form is complete and valid (the parent shows why not). */
  ready: boolean;
  /** Typed to confirm before the wallet opens (a seed, a role change). */
  confirmPhrase?: string;
  label?: string;
  /** Say a wrong wallet before the send is tried. For a form filled in to be sent now, not one that is always on show. */
  early?: boolean;
  /** Called once a send's fate is known (landed, failed, or unsure), with it. */
  onSettled?: (step: ExecRecord["step"]) => void;
}) {
  const d = useDeployments();
  const x = useAdminExecute(intents, early && ready);
  const switchWallet = useSwitchWallet();
  const { record, lockedBy } = x;
  const settledRef = useRef<ExecRecord | null>(null);
  useEffect(() => {
    const settled = record?.step === "done" || record?.step === "failed" || record?.step === "unsure" || (record?.step === "error" && record.partial);
    if (record && settled && record !== settledRef.current) {
      settledRef.current = record;
      onSettled?.(record.step);
    }
  }, [record, onSettled]);

  const wrongChain = d !== null && d.chainId !== NETWORK.id;
  const encodeError = "error" in x.batch ? x.batch.error : null;
  const firstApprove = intents.findIndex((i) => i.fn === "approve");
  const unchecked = firstApprove >= 0 ? intents.slice(firstApprove + 1) : [];
  const step = record?.step ?? "idle";
  const inFlight = step === "checking" || step === "wallet" || step === "waiting";
  /** Nothing of this send is out, and the connected wallet can't make it: offer the right one instead. */
  const wrongWallet = x.connected && !lockedBy && (step === "idle" || step === "blocked" || step === "failed" || step === "error") ? x.wrongWallet : null;
  const canSend = ready && !encodeError && !wrongChain && !lockedBy && x.connected && !inFlight && step !== "done" && step !== "unsure";

  const send = () => void x.run();
  const action = step === "blocked" || step === "failed" || step === "error" ? "Try again" : label;

  return (
    <div className="space-y-2 pt-1">
      {ready && !encodeError && (
        <div className="space-y-0.5 text-[11px] text-ink/60">
          {intents.map((i, n) => {
            const committed = committedOf(i);
            const differs = committed !== null && i.address?.toLowerCase() !== committed.toLowerCase();
            return (
              <div key={n} className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold">{i.contractName}</span>
                <code className="font-mono text-[10px]">{i.address}</code>
                {(differs || committed === null) && (
                  <StatusBadge tone="warning">{committed === null ? "not in the committed registry" : "not the committed address"}</StatusBadge>
                )}
              </div>
            );
          })}
          {x.address && (
            <div>
              from <code className="font-mono text-[10px]">{x.address}</code>
            </div>
          )}
        </div>
      )}

      {wrongWallet && (
        <p className="break-words text-[11px] text-candy">
          <Warning weight="bold" size={11} className="mr-1 inline" />
          {wrongWallet} It isn&rsquo;t the wallet connected now. This form stays filled in while you change wallets.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!x.connected ? (
          <button onClick={() => x.connect?.()} className={btn}>
            <Wallet weight="bold" size={13} /> Connect a wallet to send
          </button>
        ) : wrongWallet ? (
          <button onClick={() => void switchWallet()} className={btn}>
            <Wallet weight="bold" size={13} /> Connect that wallet
          </button>
        ) : confirmPhrase && canSend ? (
          <ConfirmButton phrase={confirmPhrase} onConfirm={send}>
            <Wallet weight="bold" size={13} /> {action}
          </ConfirmButton>
        ) : (
          <button onClick={send} disabled={!canSend} className={btn}>
            {inFlight ? <CircleNotch weight="bold" size={13} className="animate-spin" /> : step === "done" ? <Check weight="bold" size={13} /> : <Wallet weight="bold" size={13} />}
            {step === "checking" ? "Checking…" : step === "wallet" ? "Confirm in your wallet…" : step === "waiting" ? `Waiting for ${NETWORK.name}…` : step === "done" ? "Done" : action}
          </button>
        )}
        {record?.step === "unsure" && record.sent && (
          <button onClick={() => void x.recheck()} className={btn}>
            Check again
          </button>
        )}
        <span className="text-[11px] text-ink/50">
          {wrongChain
            ? `The registry is for chain ${d?.chainId}, and this build sends on ${NETWORK.name}. Nothing can be sent.`
            : encodeError && ready
              ? encodeError
              : lockedBy
                ? lockedBy.step === "unsure"
                  ? "A send from this console isn't confirmed yet. Check it on the explorer, then reload the page to send again."
                  : "Another send from this console is in progress."
                : step === "idle" && unchecked.length > 0
                  ? `The dry run checks the steps up to the approve; ${unchecked.map((i) => i.fn).join(", ")} is checked by its own send.`
                  : null}
        </span>
      </div>

      {record && record.step === "blocked" && !wrongWallet && (
        <ul className="space-y-0.5 text-[11px]">
          {record.checks.map((c, n) => (
            <li key={n} className={c.status === "problem" ? "text-candy" : "text-ink/55"}>
              {c.status === "problem" ? <Warning weight="bold" size={11} className="mr-1 inline" /> : null}
              <span className="font-bold">{c.label}</span>
              {c.note ? `: ${c.note}` : " checked"}
            </li>
          ))}
        </ul>
      )}
      {record && record.step === "error" && <p className="text-[11px] text-candy">{record.message}</p>}
      {record && "sent" in record && (
        <div className="space-y-1">
          <p className={`text-[11px] ${record.step === "done" ? "text-teal" : record.step === "waiting" ? "text-ink/60" : "text-candy"}`}>
            {record.trace
              ? traceLine(record.trace, NETWORK.name)
              : `The wallet answered with an error after the send began (${"message" in record ? record.message : ""}), so part of it may be out.`}
            {"short" in record && record.short ? ` ${record.short} later call${record.short === 1 ? " was" : "s were"} not sent.` : ""}
            {record.step === "unsure" && " Nothing more will be sent from this console until the page is reloaded."}
            {record.step === "failed" && " Sending again is safe."}
          </p>
          <TxLinks record={record} from={x.address} />
          {record.checks.some((c) => c.status === "skipped") && (
            <p className="text-[11px] text-ink/45">
              Not dry-run before sending: {record.checks.filter((c) => c.status === "skipped").map((c) => c.label).join(", ")}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
