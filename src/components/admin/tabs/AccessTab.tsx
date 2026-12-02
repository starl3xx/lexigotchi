"use client";
/**
 * Access & Safety — who owns each contract and how the suite is wired, both read from the chain,
 * the ownership handover (Ownable2Step: transfer, then accept from the new owner) for every owned
 * contract that is deployed, the role wallets, and an honest account of the emergency levers.
 *
 * Every read is the chain's own answer: a contract that isn't deployed is named and skipped, and a
 * read that fails shows "?", never "no" (CLAUDE.md: unknown is not no).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getPublicClient } from "@/lib/onchain/reads";
import { orThrowAfter } from "@/lib/onchain/traceSend";
import { CONTRACTS } from "@/lib/admin/contracts";
import { ABI_BY_KEY } from "@/lib/admin/abiByKey";
import type { ContractKey, Deployments, RoleKey } from "@/lib/admin/deployments";
import { checkReadable, judge, wiringChecks, type Verdict, type WiringCheck } from "@/lib/admin/wiring";
import type { TxIntent } from "@/lib/admin/tx";
import { castCommand, safeBatchJson } from "@/lib/admin/tx";
import { basescanAddress, isAddress, shortAddr } from "@/lib/admin/format";
import { useDeployments } from "../useDeployments";
import { ExecuteButton } from "../ExecuteButton";
import { AdminCard, Banner, CopyButton, Field, KeyVal, SectionLabel, StatusBadge, TextField } from "../ui";
import { ArrowsClockwise, Info, ShieldCheck, Warning } from "../icons";
import { NETWORK } from "@/lib/onchain/network";

/**
 * The contracts that have an owner to hand over (Ownable2Step). SaleFees has none, so a batch that
 * included it would revert as a whole (Bugbot on #185).
 */
const OWNED = CONTRACTS.filter((c) => c.fns.some((f) => f.fn === "transferOwnership"));

const ZERO = "0x0000000000000000000000000000000000000000";
const same = (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** One contract's owner and pending owner: an address, or undefined when the read failed. */
type OwnerRead = { owner?: string; pending?: string };

const LEVERS: [string, string][] = [
  ["Halt rolls, ascension, and draws", "Rotate the signer to a dead key (Letters, Rolls, Staking, Prestige: setSigner). No reveal can be produced, so no outcome resolves."],
  ["Halt first-day claims of a new set", "Rotate Words' claim signer (Words.setClaimSigner). Claims outside a first day are untouched."],
  ["Pause the daily jackpot", "Rotate the Jackpot keeper (Jackpot.setKeeper): resolve() can't be called."],
  ["Pause earnings and bounty payouts", "Rotate the YieldDistributor or Bounty keeper, or stop opening epochs. The pots keep filling safely."],
  ["Pause the Shop or the case fee", "Shop.pause() stops buying; ItemFees.pause() stops every item fee (no case takes a word). Both unpause."],
  ["Freeze the answer sequence", "AnswerChain.setHead works only before the chain starts or once it is used up: it can never be rewritten mid-stream."],
];

export function AccessTab() {
  const d = useDeployments();
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <ShieldCheck weight="bold" size={18} />
        <h2 className="font-display text-lg font-extrabold">Access &amp; Safety</h2>
      </div>
      {d && <OwnershipCard d={d} />}
      {d && <RolesCard d={d} />}
      {d && <WiringCard d={d} />}
      <LeversCard />
    </div>
  );
}

// --- ownership ------------------------------------------------------------------------------------

function OwnershipCard({ d }: { d: Deployments }) {
  const deployed = OWNED.filter((c) => isAddress(d.contracts[c.key] ?? ""));
  const notDeployed = OWNED.filter((c) => !isAddress(d.contracts[c.key] ?? ""));
  // null until a read lands FOR THESE ADDRESSES: nothing is offered before the chain has answered,
  // and a read made for another suite (the registry changed while the tab stayed open) never
  // stands in for this one, even when the read again fails (Bugbot on #537).
  const addrKey = deployed.map((c) => `${c.key}=${d.contracts[c.key]}`).join(",");
  const [readState, setReads] = useState<{ for: string; data: Partial<Record<ContractKey, OwnerRead>> } | null>(null);
  const reads = readState?.for === addrKey ? readState.data : null;
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const readFailed = failedFor === addrKey;
  const [reading, setReading] = useState(false);
  // Only the newest read may answer: the console stays mounted, so a registry change can start a
  // read while the one before it is still out, and the slower one must not overwrite (Bugbot on #537).
  const latest = useRef(0);
  const read = useCallback(async () => {
    const me = ++latest.current;
    setReading(true);
    const client = getPublicClient();
    const calls = deployed.flatMap((c) => [
      { address: d.contracts[c.key] as `0x${string}`, abi: ABI_BY_KEY[c.key], functionName: "owner" },
      { address: d.contracts[c.key] as `0x${string}`, abi: ABI_BY_KEY[c.key], functionName: "pendingOwner" },
    ]);
    try {
      const r = await orThrowAfter(client.multicall({ contracts: calls, allowFailure: true }), 12_000);
      if (me !== latest.current) return;
      const next: Partial<Record<ContractKey, OwnerRead>> = {};
      deployed.forEach((c, i) => {
        const o = r[i * 2];
        const p = r[i * 2 + 1];
        next[c.key] = {
          owner: o.status === "success" ? String(o.result) : undefined,
          pending: p.status === "success" ? String(p.result) : undefined,
        };
      });
      setReads({ for: addrKey, data: next });
      setFailedFor(null);
    } catch {
      if (me !== latest.current) return;
      // A failed read again keeps the last answer: it never wipes a good read into "send everything".
      setFailedFor(addrKey);
    }
    setReading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);
  useEffect(() => {
    void read();
  }, [read]);

  const [target, setTarget] = useState("");
  const [edited, setEdited] = useState(false);
  useEffect(() => {
    if (!edited && d.roles.owner) setTarget(d.roles.owner);
  }, [d.roles.owner, edited]);
  const valid = isAddress(target);

  // Only contracts whose owner AND pending owner were read are offered (unknown is not no). A
  // contract whose read failed is named instead, to be read again before the handover.
  const known = (c: (typeof OWNED)[number]) => {
    const r = reads?.[c.key];
    return r && r.owner !== undefined && r.pending !== undefined ? (r as Required<OwnerRead>) : null;
  };
  const unread = reads === null ? [] : deployed.filter((c) => !known(c));
  // Transfer: owned by someone else and not yet pending to the new owner, or owned by the new owner
  // with ANOTHER wallet pending (it could still accept: transferring to the owner itself replaces it).
  const toTransfer = deployed.filter((c) => {
    const r = known(c);
    if (!r || same(r.pending, target)) return false;
    return !same(r.owner, target) || r.pending.toLowerCase() !== ZERO;
  });
  // Accept: the contracts whose pending owner is the new owner.
  const toAccept = deployed.filter((c) => same(known(c)?.pending, target));

  const intent = (c: (typeof OWNED)[number], fn: "transferOwnership" | "acceptOwnership"): TxIntent => ({
    contractKey: c.key,
    contractName: c.name,
    address: d.contracts[c.key] ?? null,
    signature: fn === "transferOwnership" ? "transferOwnership(address)" : "acceptOwnership()",
    fn,
    args: fn === "transferOwnership" ? [{ name: "newOwner", type: "address", value: target.trim() }] : [],
  });
  const transferIntents = useMemo(() => toTransfer.map((c) => intent(c, "transferOwnership")), [toTransfer, target, d]); // eslint-disable-line react-hooks/exhaustive-deps
  const acceptIntents = useMemo(() => toAccept.map((c) => intent(c, "acceptOwnership")), [toAccept, d]); // eslint-disable-line react-hooks/exhaustive-deps
  const ownedByOwner = deployed.filter((c) => same(reads?.[c.key]?.owner, d.roles.owner)).length;

  return (
    <AdminCard
      title="Who owns each contract"
      action={
        <button onClick={() => void read()} className="inline-flex items-center gap-1 text-xs font-bold text-ink/55" disabled={reading}>
          <ArrowsClockwise weight="bold" size={12} className={reading ? "animate-spin" : ""} /> Read again
        </button>
      }
    >
      <p className="mb-2 text-xs text-ink/60">
        Read from the chain. {d.roles.owner ? <>The registry&apos;s owner is <span className="font-mono">{shortAddr(d.roles.owner)}</span>: {reads === null ? "…" : ownedByOwner} of {deployed.length} deployed contracts are its{unread.length ? ` (${unread.length} couldn’t be read)` : ""}.</> : "The registry names no owner yet."}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wider text-ink/45">
              <th className="py-1 pr-2">Contract</th>
              <th className="py-1 pr-2">Owner</th>
              <th className="py-1">Pending owner</th>
            </tr>
          </thead>
          <tbody>
            {deployed.map((c) => {
              const r = reads?.[c.key];
              const owner = r?.owner;
              const pending = r?.pending;
              return (
                <tr key={c.key} className="border-t-2 border-ink/10">
                  <td className="py-1 pr-2 font-bold">
                    <a href={basescanAddress(d.contracts[c.key]!)} target="_blank" rel="noreferrer" className="underline decoration-ink/20">
                      {c.name}
                    </a>
                  </td>
                  <td className="py-1 pr-2 font-mono">
                    {reads === null && reading ? (
                      "…"
                    ) : owner === undefined ? (
                      reading ? "…" : <StatusBadge tone="warning">?</StatusBadge>
                    ) : (
                      <>
                        {shortAddr(owner)}{" "}
                        {same(owner, d.roles.owner) ? <StatusBadge tone="ok">owner</StatusBadge> : <StatusBadge tone="warning">not the registry&apos;s owner</StatusBadge>}
                      </>
                    )}
                  </td>
                  <td className="py-1 font-mono text-ink/60">
                    {pending === undefined ? (reading ? "…" : "?") : pending.toLowerCase() === ZERO ? "none" : shortAddr(pending)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {notDeployed.length > 0 && (
        <p className="mt-2 text-[11px] text-ink/50">Not deployed on {NETWORK.name}: {notDeployed.map((c) => c.name).join(", ")}.</p>
      )}
      {NETWORK.isTestnet && (
        <p className="mt-1 text-[11px] text-ink/45">MockUSDC and its adapter (test network only) are plain Ownable: one step, from their owner, with cast.</p>
      )}

      <div className="mt-4 border-t-2 border-ink/10 pt-3">
        <SectionLabel>hand ownership over (two steps)</SectionLabel>
        <Field label="New owner" hint="the hardware wallet that will own the suite; filled from the registry's owner">
          <TextField
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
              setEdited(true);
            }}
            placeholder="0x…"
            invalid={target !== "" && !valid}
          />
        </Field>
        {readFailed && (
          <p className="mt-2 text-xs font-bold text-candy-ink">The last read failed: the steps below are from the read before it. Read again before sending.</p>
        )}
        {unread.length > 0 && (
          <p className="mt-2 text-xs text-candy-ink">
            Not offered until read: {unread.map((c) => c.name).join(", ")} (owner or pending owner couldn&apos;t be read).
          </p>
        )}
        {valid && reads === null && <p className="mt-3 text-xs text-ink/55">{reading ? "Reading each owner…" : "Couldn’t read the owners. Read again."}</p>}
        {valid && reads !== null && (
          <div className="mt-3 space-y-4">
            <Step
              n={1}
              title={`Transfer ${toTransfer.length} to the new owner (send from each contract's current owner)`}
              empty="Every contract that was read is owned by this address with nothing else pending, or is pending to it."
              intents={transferIntents}
              confirmPhrase="transferOwnership"
              chainId={d.chainId}
              onSettled={read}
            />
            <Step
              n={2}
              title={`Accept ${toAccept.length} (send from the new owner)`}
              empty="Nothing is pending to this address."
              intents={acceptIntents}
              chainId={d.chainId}
              onSettled={read}
            />
          </div>
        )}
      </div>
    </AdminCard>
  );
}

function Step({
  n,
  title,
  empty,
  intents,
  confirmPhrase,
  chainId,
  onSettled,
}: {
  n: number;
  title: string;
  empty: string;
  intents: TxIntent[];
  confirmPhrase?: string;
  chainId: number;
  onSettled: () => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wide text-ink/45">
          {n} · {title}
        </span>
        {intents.length > 0 && <CopyButton small label="Copy Safe batch (optional)" text={safeBatchJson(intents, { name: `Lexigotchi: ${title}` }, chainId)} />}
      </div>
      {intents.length === 0 ? (
        <p className="text-xs text-ink/55">{empty}</p>
      ) : (
        <>
          <ExecuteButton intents={intents} ready confirmPhrase={confirmPhrase} onSettled={onSettled} />
          <pre className="mt-2 max-h-40 overflow-auto rounded-xl border-2 border-ink bg-ink/[0.04] p-2.5 font-mono text-[10px] leading-relaxed text-ink/75">
            {intents.map((i) => castCommand(i)).join("\n\n")}
          </pre>
        </>
      )}
    </div>
  );
}

// --- roles ----------------------------------------------------------------------------------------

const ROLE_ROWS: [RoleKey, string, string][] = [
  ["owner", "Owner", "signs every owner call"],
  ["treasury", "Treasury", "receives the treasury share of each fee, and the marketplace royalty"],
  ["signer", "Signer", "signs draws, rolls, ascension, vouchers; sends nothing"],
  ["keeper", "Keeper", "the daily run: resolve, epochs, payouts"],
  ["priceKeeper", "Price keeper", "repeg every five minutes"],
];

function RolesCard({ d }: { d: Deployments }) {
  return (
    <AdminCard title="Role wallets (the registry)">
      {ROLE_ROWS.map(([k, label, what]) => {
        const a = d.roles[k];
        return (
          <KeyVal
            key={k}
            k={
              <span>
                <span className="font-bold">{label}</span> <span className="text-[11px] text-ink/45">{what}</span>
              </span>
            }
            v={
              a ? (
                <span className="inline-flex items-center gap-1.5">
                  <a href={basescanAddress(a)} target="_blank" rel="noreferrer" className="font-mono text-[11px] underline decoration-ink/20">
                    {a}
                  </a>
                  <CopyButton small text={a} label="Copy" />
                </span>
              ) : (
                <span className="text-xs text-ink/45">not set</span>
              )
            }
          />
        );
      })}
      <p className="mt-2 text-[11px] text-ink/45">The relayer (reveals) and the revenue wallet are named by no contract&apos;s role: the System tab shows the server keys, and the wiring below reads the Shop&apos;s revenue wallet.</p>
    </AdminCard>
  );
}

// --- wiring ---------------------------------------------------------------------------------------

function WiringCard({ d }: { d: Deployments }) {
  const checks = useMemo(() => wiringChecks(d), [d]);
  const readable = checks.filter((c) => checkReadable(c, d));
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({});
  const [reading, setReading] = useState(false);
  const latest = useRef(0); // only the newest read may answer (see OwnershipCard)
  const read = useCallback(async () => {
    const me = ++latest.current;
    setReading(true);
    const next: Record<string, Verdict> = {};
    try {
      const r = await orThrowAfter(
        getPublicClient().multicall({
          contracts: readable.map((c) => ({
            address: d.contracts[c.contract] as `0x${string}`,
            abi: ABI_BY_KEY[c.contract],
            functionName: c.fn,
            args: c.args as unknown[] | undefined,
          })),
          allowFailure: true,
        }),
        15_000,
      );
      readable.forEach((c, i) => {
        next[c.id] = judge(c, r[i].status === "success" ? r[i].result : undefined);
      });
    } catch {
      readable.forEach((c) => (next[c.id] = judge(c, undefined)));
    }
    if (me !== latest.current) return;
    setVerdicts(next);
    setReading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);
  useEffect(() => {
    void read();
  }, [read]);

  const wrong = readable.filter((c) => verdicts[c.id]?.state === "wrong").length;
  const unknown = readable.filter((c) => verdicts[c.id]?.state === "unknown").length;
  const groups = [...new Set(checks.map((c) => c.group))];

  return (
    <AdminCard
      title="Wiring, read from the chain"
      action={
        <button onClick={() => void read()} className="inline-flex items-center gap-1 text-xs font-bold text-ink/55" disabled={reading}>
          <ArrowsClockwise weight="bold" size={12} className={reading ? "animate-spin" : ""} /> Read again
        </button>
      }
    >
      {readable.length === 0 ? (
        <p className="text-xs text-ink/55">No contracts on {NETWORK.name} yet: the checks run once the registry names them.</p>
      ) : (
        <p className="mb-2 text-xs text-ink/60">
          {reading && Object.keys(verdicts).length === 0
            ? "Reading…"
            : wrong === 0 && unknown === 0
              ? `All ${readable.length} checks match the registry.`
              : `${wrong} ${wrong === 1 ? "check differs" : "checks differ"} from the registry${unknown ? `, ${unknown} couldn’t be read` : ""}.`}
        </p>
      )}
      {readable.length > 0 &&
        groups.map((g) => (
          <div key={g} className="mt-2">
            <SectionLabel>{g}</SectionLabel>
            <ul className="mt-1 space-y-1">
              {checks
                .filter((c) => c.group === g)
                .map((c) => (
                  <WiringRow key={c.id} check={c} verdict={checkReadable(c, d) ? verdicts[c.id] : null} reading={reading} />
                ))}
            </ul>
          </div>
        ))}
    </AdminCard>
  );
}

function WiringRow({ check, verdict, reading }: { check: WiringCheck; verdict: Verdict | null | undefined; reading: boolean }) {
  const mark =
    verdict === null ? (
      <StatusBadge tone="accent">not deployed</StatusBadge>
    ) : !verdict ? (
      <span className="text-ink/40">{reading ? "…" : "?"}</span>
    ) : verdict.state === "ok" ? (
      <StatusBadge tone="ok">ok</StatusBadge>
    ) : verdict.state === "wrong" ? (
      <StatusBadge tone="error">differs</StatusBadge>
    ) : verdict.state === "unknown" ? (
      <StatusBadge tone="warning">?</StatusBadge>
    ) : verdict.state === "unset" ? (
      <StatusBadge tone="accent">no registry value</StatusBadge>
    ) : (
      <StatusBadge tone="accent">reads</StatusBadge>
    );
  const shown = verdict && verdict.state !== "unknown" ? (isAddress(verdict.shown) ? shortAddr(verdict.shown) : verdict.shown) : null;
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
      <span className="text-ink/75">
        {check.label}
        {check.note && <span className="ml-1 text-[10px] text-ink/40">({check.note})</span>}
      </span>
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink/60">
        {shown}
        {verdict?.state === "wrong" && <span className="text-candy-ink">want {verdict.want}</span>}
        {mark}
      </span>
    </li>
  );
}

// --- levers ---------------------------------------------------------------------------------------

function LeversCard() {
  return (
    <AdminCard title="Emergency levers">
      <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
        <span className="text-xs">
          The game&apos;s suite has <strong>no global pause</strong> by design: solvency is structural, so the pots
          can&apos;t be drained. The levers below halt one flow each by rotating the key that drives it. The Shop and
          ItemFees, beside the suite, can pause.
        </span>
      </Banner>
      <div className="mt-3 space-y-2">
        {LEVERS.map(([k, v]) => (
          <KeyVal key={k} k={<span className="font-bold">{k}</span>} v={<span className="max-w-[62%] text-right text-xs font-normal text-ink/60">{v}</span>} />
        ))}
      </div>
      <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
        <span className="text-xs">A failed roll never harms the letter, and the pots can never pay more than they hold, so a halted flow is always safe to resume. Each lever is a form in the Parameters tab.</span>
      </Banner>
    </AdminCard>
  );
}
