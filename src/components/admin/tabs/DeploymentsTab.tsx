"use client";
/**
 * Deployments — the address registry. Paste the addresses printed by `forge script Deploy` to light
 * up live operations across the dashboard. This browser keeps the fields that differ from the
 * committed file until that file names another suite (lib/admin/deployments); export the WHOLE file
 * (flags, deploy block, and Shop block kept) and commit it to make it permanent.
 */
import { useEffect, useRef, useState } from "react";
import {
  CONTRACT_KEYS,
  ROLE_KEYS,
  REGISTRY_FILE,
  loadDeployments,
  saveDeployments,
  clearDeployments,
  BASE_DEPLOYMENTS,
  exportRegistry,
  overrides,
  type Deployments,
  type ContractKey,
  type RoleKey,
} from "@/lib/admin/deployments";
import { CONTRACT_BY_KEY } from "@/lib/admin/contracts";
import { basescanAddress, isAddress, shortAddr } from "@/lib/admin/format";
import { AdminCard, Banner, CopyButton, Field, SectionLabel, Select, TextField } from "../ui";
import { NETWORK } from "@/lib/onchain/network";
import { loadCastSigner, rpcFlag, saveCastSigner, signerFlags, type CastSigner } from "@/lib/admin/castSigner";
import { ArrowRight, Database, Info } from "../icons";

export function DeploymentsTab() {
  const [draft, setDraft] = useState<Deployments>(BASE_DEPLOYMENTS);
  const [saved, setSaved] = useState(false);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => setDraft(loadDeployments()), []);
  useEffect(() => () => clearTimeout(savedTimer.current), []);

  const setContract = (k: ContractKey, v: string) =>
    setDraft((p) => ({ ...p, contracts: { ...p.contracts, [k]: v.trim() || null } }));
  const setRole = (k: RoleKey, v: string) => setDraft((p) => ({ ...p, roles: { ...p.roles, [k]: v.trim() || null } }));

  const persist = () => {
    saveDeployments(draft);
    setSaved(true);
    clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSaved(false), 1500);
    window.dispatchEvent(new Event("lexi:deployments"));
  };
  const reset = () => {
    clearDeployments();
    setDraft(BASE_DEPLOYMENTS);
    window.dispatchEvent(new Event("lexi:deployments"));
  };

  const exportJson = JSON.stringify(exportRegistry(draft), null, 2);
  const differs = new Set(overrides(draft).map((o) => o.field));
  const committedHint = (field: string, committed: string | null) =>
    differs.has(field) ? <span className="font-bold text-candy-ink">differs from the committed {committed ? shortAddr(committed) : "(none)"}</span> : undefined;

  const invalid = (v: string | null) => !!v && !isAddress(v);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Database weight="bold" size={18} />
        <h2 className="font-display text-lg font-extrabold">Deployments</h2>
      </div>

      <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
        <span className="text-xs">
          The committed registry is <code>{REGISTRY_FILE}</code>. A change saved here stays in this browser only, and only
          until that file names another suite. To make it permanent, copy the whole file below into{" "}
          <code>{REGISTRY_FILE}</code> and commit it.
        </span>
      </Banner>

      <AdminCard title="Contract addresses">
        <div className="grid gap-3 sm:grid-cols-2">
          {CONTRACT_KEYS.map((k) => {
            const addr = draft.contracts[k];
            return (
              <Field
                key={k}
                label={CONTRACT_BY_KEY[k].name}
                hint={
                  committedHint(`contracts.${k}`, BASE_DEPLOYMENTS.contracts[k]) ??
                  (addr && isAddress(addr) ? <a href={basescanAddress(addr)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-teal underline">Basescan <ArrowRight size={10} /></a> : undefined)
                }
              >
                <TextField value={addr ?? ""} onChange={(e) => setContract(k, e.target.value)} placeholder="0x…" invalid={invalid(addr)} />
              </Field>
            );
          })}
        </div>
      </AdminCard>

      <AdminCard title="Roles & token">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="$WORD token" hint={committedHint("wordToken", BASE_DEPLOYMENTS.wordToken)}>
            <TextField value={draft.wordToken} onChange={(e) => setDraft((p) => ({ ...p, wordToken: e.target.value.trim() }))} invalid={invalid(draft.wordToken)} />
          </Field>
          {ROLE_KEYS.map((k) => (
            <Field key={k} label={k} hint={committedHint(`roles.${k}`, BASE_DEPLOYMENTS.roles[k])}>
              <TextField value={draft.roles[k] ?? ""} onChange={(e) => setRole(k, e.target.value)} placeholder="0x…" invalid={invalid(draft.roles[k])} />
            </Field>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2">
          <button onClick={persist} className="rounded-xl border-[3px] border-ink bg-candy px-4 py-2 text-sm font-extrabold text-paper shadow-[3px_3px_0_#1b1714] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none">
            {saved ? "Saved ✓" : "Save to browser"}
          </button>
          <button onClick={reset} className="text-xs font-bold text-ink/50">Reset to committed</button>
        </div>
      </AdminCard>

      <CastSignerCard />

      <AdminCard title={REGISTRY_FILE} action={<CopyButton text={exportJson} label="Copy JSON" />}>
        <SectionLabel>the whole file, with these addresses: commit it to make them permanent</SectionLabel>
        <pre className="max-h-72 overflow-auto rounded-xl border-2 border-ink bg-ink/[0.04] p-3 font-mono text-[10px] leading-relaxed text-ink/75">
          {exportJson}
        </pre>
      </AdminCard>
    </div>
  );
}

/** How every `cast send` the console prints signs (lib/admin/castSigner), kept in this browser. */
function CastSignerCard() {
  const [s, setS] = useState<CastSigner>(() => loadCastSigner());
  const [path, setPath] = useState(s.mode === "ledger" ? (s.path ?? "") : "");
  const [name, setName] = useState(s.mode === "account" ? s.name : "");
  const apply = (next: CastSigner) => {
    saveCastSigner(next);
    setS(loadCastSigner());
  };
  return (
    <AdminCard title="cast commands">
      <SectionLabel>how every printed cast send signs, in this browser</SectionLabel>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <Field label="Sign with" hint="the owner is a hardware wallet; never a private key in a command">
          <Select
            value={s.mode}
            onChange={(v) => apply(v === "account" ? { mode: "account", name: name || "owner" } : { mode: "ledger", path: path || undefined })}
            options={[
              { value: "ledger", label: "Ledger (--ledger)" },
              { value: "account", label: "Keystore account (--account)" },
            ]}
          />
        </Field>
        {s.mode === "ledger" ? (
          <Field label="Ledger account path" hint="blank = Ledger Live account 0; check with cast wallet address --ledger">
            <TextField
              value={path}
              onChange={(e) => setPath(e.target.value)}
              onBlur={() => apply({ mode: "ledger", path: path.trim() || undefined })}
              placeholder="m/44'/60'/0'/0/0"
            />
          </Field>
        ) : (
          <Field label="Keystore account name" hint="cast wallet import <name> --interactive">
            <TextField value={name} onChange={(e) => setName(e.target.value)} onBlur={() => apply({ mode: "account", name: name.trim() })} placeholder="owner" />
          </Field>
        )}
      </div>
      <p className="mt-2 font-mono text-[11px] text-ink/60">
        cast send … {rpcFlag()} {signerFlags(s)}
      </p>
      <p className="mt-1 text-[11px] text-ink/55">
        <code>BASE_RPC</code> is your own RPC for {NETWORK.name}, never a public one: public RPCs disagree about nonces under load.
      </p>
    </AdminCard>
  );
}
