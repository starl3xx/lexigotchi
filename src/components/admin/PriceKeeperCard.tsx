"use client";
/**
 * Point the five priced contracts at one price keeper, in one send (decisions.md #77).
 *
 * Letters, Words, Rolls, Staking, and Prestige each hold their own `priceKeeper`, and the five-minute
 * price keeper does nothing on a contract that doesn't name its key. This card reads all five, offers
 * one batch of `setPriceKeeper` for the ones that differ, and reads them again after the send.
 *
 * The address is filled in only from the server's own `PRICE_KEEPER_PRIVATE_KEY` (the System
 * route's public address of it, never the key), so a typo can't wire a key nobody holds. With no
 * sign-in the field is empty and says why.
 */
import { useCallback, useEffect, useState } from "react";
import { getPublicClient } from "@/lib/onchain/reads";
import { orThrowAfter } from "@/lib/onchain/traceSend";
import { CONTRACT_BY_KEY, PRICED_CONTRACTS } from "@/lib/admin/contracts";
import type { ContractKey } from "@/lib/admin/deployments";
import { isAddress } from "@/lib/admin/format";
import { buildIntent, validateIntent, type TxIntent } from "@/lib/admin/tx";
import type { SystemPayload } from "@/lib/admin/systemStatus";
import { ExecuteButton } from "./ExecuteButton";
import { useDeployments } from "./useDeployments";
import { useAdminApi } from "./useAdminApi";
import { AdminCard, Banner, Field, StatusBadge, TextField } from "./ui";
import { ArrowsClockwise, Warning } from "./icons";

const PRICED = PRICED_CONTRACTS;

const PRICE_KEEPER_ABI = [
  { type: "function", name: "priceKeeper", inputs: [], outputs: [{ name: "", type: "address" }], stateMutability: "view" },
] as const;

/** Each contract's priceKeeper: the address, or "error" when it couldn't be read. */
type Reads = Partial<Record<ContractKey, string | "error">>;

export function PriceKeeperCard() {
  const d = useDeployments();
  const system = useAdminApi<SystemPayload>("/api/admin/system");
  const serverKey = system.data?.keys.find((k) => k.role === "priceKeeper")?.address ?? null;
  const [addr, setAddr] = useState("");
  const [edited, setEdited] = useState(false);
  useEffect(() => {
    if (!edited && serverKey) setAddr(serverKey);
  }, [serverKey, edited]);

  const [reads, setReads] = useState<Reads>({});
  const [sentIntents, setSentIntents] = useState<TxIntent[] | null>(null);
  const [reading, setReading] = useState(false);
  const readAll = useCallback(async () => {
    if (!d) return;
    setReading(true);
    const client = getPublicClient();
    const next: Reads = {};
    await Promise.all(
      PRICED.map(async (k) => {
        const at = d.contracts[k];
        if (!at || !isAddress(at)) return;
        try {
          next[k] = String(
            await orThrowAfter(client.readContract({ address: at as `0x${string}`, abi: PRICE_KEEPER_ABI, functionName: "priceKeeper" }), 8_000),
          );
        } catch {
          next[k] = "error";
        }
      }),
    );
    setReads(next);
    setReading(false);
  }, [d]);
  useEffect(() => {
    void readAll();
  }, [readAll]);

  const target = isAddress(addr) ? addr.trim() : null;
  const same = (a: string | undefined) => Boolean(target && a && a !== "error" && a.toLowerCase() === target.toLowerCase());
  const deployed = PRICED.filter((k) => d?.contracts[k] && isAddress(d.contracts[k]!));
  // A contract that couldn't be read is included: setting the same address again changes nothing.
  const todo = deployed.filter((k) => !same(reads[k]));
  const intents = todo.map((k) => {
    const def = CONTRACT_BY_KEY[k];
    const fn = def.fns.find((f) => f.fn === "setPriceKeeper")!;
    return buildIntent(def, fn, d!.contracts[k], { keeper: addr });
  });
  const ready = Boolean(target) && intents.length > 0 && intents.every((i) => validateIntent(i).length === 0);
  const notServerKey = Boolean(target && serverKey && target.toLowerCase() !== serverKey.toLowerCase());
  const isZero = target !== null && /^0x0{40}$/i.test(target);

  return (
    <AdminCard title="Price keeper on all five contracts">
      <p className="max-w-prose text-xs text-ink/60">
        The price keeper moves the onchain prices every five minutes, and only on a contract whose <code>priceKeeper</code> is its key. One
        send sets it on every contract below that names another address.
      </p>

      <div className="mt-3 max-w-xl">
        <Field
          label="Price keeper address"
          hint={
            serverKey
              ? "the server's PRICE_KEEPER_PRIVATE_KEY, from the System route"
              : system.refusal
                ? "sign in (System tab) to fill in the server's key"
                : system.loading
                  ? "reading the server's key…"
                  : "the server has no PRICE_KEEPER_PRIVATE_KEY"
          }
        >
          <TextField
            value={addr}
            onChange={(e) => {
              setEdited(true);
              setAddr(e.target.value.trim());
            }}
            placeholder="0x…"
            invalid={addr !== "" && !target}
          />
        </Field>
      </div>
      {notServerKey && (
        <div className="mt-2">
          <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
            This is not the server&rsquo;s price keeper ({serverKey}). The five-minute run signs with that key, so it would still change nothing.
          </Banner>
        </div>
      )}
      {isZero && (
        <div className="mt-2">
          <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
            The zero address switches the price keeper off on these contracts.
          </Banner>
        </div>
      )}

      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-[11px]">
          <thead className="text-ink/45">
            <tr>
              <th className="py-1 pr-3 font-bold">Contract</th>
              <th className="py-1 pr-3 font-bold">priceKeeper now</th>
              <th className="py-1 font-bold">
                <button onClick={() => void readAll()} className="inline-flex items-center gap-1" title="Read again">
                  <ArrowsClockwise weight="bold" size={11} className={reading ? "animate-spin" : ""} /> state
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {PRICED.map((k) => {
              const r = reads[k];
              const live = deployed.includes(k);
              return (
                <tr key={k} className="border-t border-ink/10">
                  <td className="py-1 pr-3 font-bold">{CONTRACT_BY_KEY[k].name}</td>
                  <td className="py-1 pr-3 font-mono text-[10px]">{!live ? "not deployed" : r === undefined ? "…" : r === "error" ? "couldn't read" : r}</td>
                  <td className="py-1">
                    {!live ? null : r === "error" ? (
                      <StatusBadge tone="error">read failed</StatusBadge>
                    ) : !target || r === undefined ? null : same(r) ? (
                      <StatusBadge tone="ok">set</StatusBadge>
                    ) : (
                      <StatusBadge tone="warning">will change</StatusBadge>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3">
        {target && deployed.length > 0 && todo.length === 0 ? (
          <>
            <p className="text-[11px] text-teal">All {deployed.length} contracts already name this address.</p>
            {/* The send that did it, with its transactions, stays in view. */}
            {sentIntents && <ExecuteButton intents={sentIntents} ready />}
          </>
        ) : (
          <ExecuteButton
            intents={intents}
            ready={ready}
            confirmPhrase="setPriceKeeper"
            label={`Set on ${intents.length} contract${intents.length === 1 ? "" : "s"} in wallet`}
            onSettled={() => {
              setSentIntents(intents);
              void readAll();
            }}
          />
        )}
      </div>
    </AdminCard>
  );
}
