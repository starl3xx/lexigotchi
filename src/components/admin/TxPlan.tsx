"use client";
/**
 * Transaction-plan UI — turns a registry function into an editable form and renders the resulting
 * `TxIntent` as a copy-pasteable `cast send` command + an optional Gnosis Safe batch, with a gated
 * execute affordance. This is the shared engine behind the Parameters, Keeper, Treasury, and Access tabs.
 *
 * "Execute in wallet" (ExecuteButton) sends the same TxIntent from the connected wallet: it checks the
 * wallet holds the role and dry-runs the call first. The cast command stays beside it for a hardware
 * wallet driven from a terminal, and the Safe batch for a Safe.
 */
import { useEffect, useMemo, useState } from "react";
import { argDefault, type ContractDef, type ContractFn } from "@/lib/admin/contracts";
import { buildIntent, castCommand, safeBatchJson, validateIntent, type TxIntent } from "@/lib/admin/tx";
import { fmtUsd, isAddress, usdToWordWei } from "@/lib/admin/format";
import { liveWordPrice } from "@/lib/params";
import { Banner, ConfirmButton, CopyButton, Field, StatusBadge, TextField, Toggle } from "./ui";
import { CaretDown, Warning } from "./icons";
import { ExecuteButton } from "./ExecuteButton";
import { NETWORK } from "@/lib/onchain/network";
import { loadCastSigner, signerFlags } from "@/lib/admin/castSigner";

/** The form's values as a TxIntent (lib/admin/tx.ts; re-exported for the tabs that import it here). */
export { buildIntent };

function initialValues(fn: ContractFn): Record<string, string> {
  const v: Record<string, string> = {};
  for (const a of fn.args) {
    if (a.type.startsWith("(") && a.components) {
      for (const c of a.components) v[`${a.name}.${c.name}`] = "";
    } else {
      v[a.name] = argDefault(a);
    }
  }
  return v;
}

const usdHelpable = (type: string, name: string) =>
  type === "uint256" && /price|fee|cost|snack|amount/i.test(name);

/** Renders the cast command + Safe batch + execute gate for a built intent. */
export function TxOutput({ intent, chainId = NETWORK.id }: { intent: TxIntent; chainId?: number }) {
  const [showSafe, setShowSafe] = useState(false);
  const errs = validateIntent(intent);
  // Also require a valid target address — a missing/malformed address must not render copy-ready
  // output (the targets would silently fall back to placeholders).
  const addrOk = isAddress(intent.address ?? "");
  const ready = errs.length === 0 && addrOk;
  const cast = ready ? castCommand(intent) : "";
  const safe = ready ? safeBatchJson([intent], { name: `${intent.contractName}.${intent.fn}` }, chainId) : "";

  return (
    <div className="mt-3 space-y-2">
      {!ready && (
        <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
          {errs.length ? errs.join(" · ") : "Set this contract's address in the Deployments tab to build the transaction."}
        </Banner>
      )}
      {ready && (
        <>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-ink/45">
                cast send <span className="normal-case tracking-normal text-ink/40">· signs with {signerFlags(loadCastSigner())} (set in Deployments)</span>
              </span>
              <CopyButton text={cast} small />
            </div>
            <pre className="overflow-x-auto rounded-xl border-2 border-ink bg-ink/[0.04] p-2.5 font-mono text-[11px] leading-relaxed text-ink/85">
              {cast}
            </pre>
          </div>
          <div>
            <button
              onClick={() => setShowSafe((s) => !s)}
              className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-ink/45"
            >
              <CaretDown weight="bold" size={12} className={showSafe ? "rotate-180" : ""} /> Safe transaction builder JSON (optional — only if you execute via a Safe)
            </button>
            {showSafe && (
              <div className="mt-1">
                <div className="mb-1 flex justify-end">
                  <CopyButton text={safe} small label="Copy JSON" />
                </div>
                <pre className="max-h-60 overflow-auto rounded-xl border-2 border-ink bg-ink/[0.04] p-2.5 font-mono text-[10px] leading-relaxed text-ink/75">
                  {safe}
                </pre>
              </div>
            )}
          </div>
        </>
      )}
      <ExecuteButton intents={[intent]} ready={ready} />
    </div>
  );
}

/**
 * Editable operation form for one registry function. Renders the right control per argument type,
 * builds the TxIntent live, and shows the cast/Safe output.
 */
export function OperationForm({
  contract,
  fn,
  address,
  prefill,
  chainId = NETWORK.id,
}: {
  contract: ContractDef;
  fn: ContractFn;
  address?: string | null;
  prefill?: Record<string, string>;
  chainId?: number;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => ({
    ...initialValues(fn),
    ...(prefill ?? {}),
  }));
  // Sensitive actions require a deliberate type-to-confirm before the transaction is revealed.
  const [revealed, setRevealed] = useState(!fn.danger);
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set(Object.keys(prefill ?? {})));
  const set = (k: string, v: string) => {
    setValues((p) => ({ ...p, [k]: v }));
    setTouched((t) => (t.has(k) ? t : new Set(t).add(k)));
    if (fn.danger) setRevealed(false); // editing a sensitive action re-requires confirmation
  };
  // A $WORD amount with a dollar target is filled at the live peg. The console mounts the price
  // feed at the top (useWordPrice), so a form opened before it answered holds the fallback price:
  // fill every field nobody has typed in again ONCE, when the live price first arrives. Never on
  // the feed's later refreshes (every minute): an amount must not move while it is being checked.
  const live = liveWordPrice();
  const hasLive = live !== null;
  useEffect(() => {
    if (!hasLive) return;
    const refill = fn.args.filter((a) => a.usd !== undefined && !touched.has(a.name) && values[a.name] !== argDefault(a));
    if (refill.length === 0) return;
    setValues((p) => ({ ...p, ...Object.fromEntries(refill.map((a) => [a.name, argDefault(a)])) }));
    if (fn.danger) setRevealed(false); // an amount changed: a sensitive action is confirmed again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLive]);
  const intent = useMemo(() => buildIntent(contract, fn, address, values), [contract, fn, address, values]);
  const errsByArg = useMemo(() => {
    const e = new Set(validateIntent(intent).map((m) => m.split(" ")[0]));
    return e;
  }, [intent]);

  return (
    <div className="cel rounded-2xl bg-paper p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h4 className="font-display text-sm font-extrabold">{fn.title}</h4>
            {fn.danger && <StatusBadge tone="error">sensitive</StatusBadge>}
            {fn.kind === "keeper" && <StatusBadge tone="accent">keeper</StatusBadge>}
          </div>
          <p className="mt-0.5 max-w-prose text-xs text-ink/60">{fn.desc}</p>
        </div>
        <code className="shrink-0 rounded bg-ink/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-ink/55">
          {fn.fn}
        </code>
      </div>

      {fn.args.length > 0 && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {fn.args.map((a) => {
            if (a.type === "bool") {
              return (
                <Field key={a.name} label={a.name} hint={a.help}>
                  <Toggle
                    checked={values[a.name] === "true"}
                    onChange={(v) => set(a.name, v ? "true" : "false")}
                    label={values[a.name] === "true" ? "true" : "false"}
                  />
                </Field>
              );
            }
            if (a.type.startsWith("(") && a.components) {
              return (
                <div key={a.name} className="sm:col-span-2">
                  <div className="mb-1 text-xs font-bold text-ink/70">
                    {a.name} <span className="text-[10px] font-normal text-ink/45">({a.help})</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {a.components.map((c) => (
                      <Field key={c.name} label={c.name}>
                        <TextField
                          value={values[`${a.name}.${c.name}`] ?? ""}
                          onChange={(e) => set(`${a.name}.${c.name}`, e.target.value)}
                          placeholder="bps"
                          inputMode="numeric"
                        />
                      </Field>
                    ))}
                  </div>
                </div>
              );
            }
            return (
              <Field key={a.name} label={a.name} hint={a.help ? `${a.type} · ${a.help}` : a.type}>
                <TextField
                  value={values[a.name] ?? ""}
                  onChange={(e) => set(a.name, e.target.value)}
                  placeholder={a.type}
                  invalid={errsByArg.has(a.name)}
                />
                {usdHelpable(a.type, a.name) && (
                  <div className="mt-1 flex items-center gap-1.5">
                    <span className="text-[10px] text-ink/45">from USD $</span>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0.25"
                      onChange={(e) => {
                        const usd = Number(e.target.value);
                        if (Number.isFinite(usd) && usd > 0) set(a.name, usdToWordWei(usd));
                      }}
                      className="w-20 rounded-lg border-2 border-ink/40 bg-paper px-2 py-0.5 text-[11px]"
                    />
                    <span className="text-[10px] text-ink/40">→ fills wei at the current peg</span>
                  </div>
                )}
                {a.usd !== undefined && !touched.has(a.name) && (
                  <div className={`mt-0.5 text-[10px] ${live ? "text-ink/45" : "font-bold text-candy-ink"}`}>
                    {live
                      ? `${fmtUsd(a.usd)} at the live $WORD price`
                      : `${fmtUsd(a.usd)} at a FIXED fallback price: the live price hasn't loaded, so check this amount`}
                  </div>
                )}
              </Field>
            );
          })}
        </div>
      )}

      {revealed ? (
        <TxOutput intent={intent} chainId={chainId} />
      ) : (
        <div className="mt-3 space-y-2">
          <Banner tone="error" icon={<Warning weight="bold" size={14} />}>
            Sensitive action — double-check the arguments above, then type <code>{fn.fn}</code> to reveal the transaction.
          </Banner>
          <ConfirmButton phrase={fn.fn} onConfirm={() => setRevealed(true)}>
            Reveal sensitive transaction
          </ConfirmButton>
        </div>
      )}
    </div>
  );
}
