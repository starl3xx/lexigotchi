"use client";
/**
 * Shop — the cosmetics shop's numbers and its owner actions (decisions.md #22): revenue to date,
 * $WORD sent to the Rewards Pool, USDC waiting for a sweep, sales per item, the live settings, and
 * the transaction builders (add, update, on/off sale, revenue wallet, split, pause, the route), and
 * the card that gifts a face to players by name or wallet (GiftFacesCard).
 *
 * Sales and revenue leave out what the team bought until the toggle counts it (the owner, 2026-12-23).
 * The $WORD to the pool and the USDC waiting are always everyone's: a sweep mixes them. The players'
 * numbers come from a gated route, so without an operator's sign-in the tab counts everyone and says so.
 *
 * Adding an item takes two steps: `addItem` here, then its row in the `shop_items` table (name, kind,
 * art; a card face is still kind "scene" in the table). The game shows nothing without that row, except a plain "Test item" card on a test network.
 * Never add an item on mainnet before its row exists.
 */
import { useEffect, useMemo, useState } from "react";
import { CONTRACT_BY_KEY } from "@/lib/admin/contracts";
import { shortAddr } from "@/lib/admin/format";
import { fmtUsdc } from "@/lib/shop/rules";
import type { ShopPlayersPayload } from "@/app/api/admin/shop/players/route";
import { useAdminApi } from "../useAdminApi";
import { useDeployments } from "../useDeployments";
import { AdminCard, Banner, ErrorState, KeyVal, MetricCard, SectionLabel, Spinner, Toggle, useFetch } from "../ui";
import { OperationForm } from "../TxPlan";
import { GiftFacesCard } from "../GiftFacesCard";
import { Coins, CurrencyDollar, Info, Storefront, Warning } from "../icons";
import { when, zoneName } from "../time";
import { NETWORK } from "@/lib/onchain/network";

interface ShopPayload {
  ok: boolean;
  deployed: boolean;
  network: string;
  enabled?: boolean;
  shop?: string;
  usdc?: string;
  owner?: string;
  revenueWallet?: string;
  revenueBps?: number | null;
  maxSlippageBps?: number;
  maxSweepUsdc?: string;
  paused?: boolean | null;
  adapter?: string;
  pegSource?: string;
  pegPackUsdc?: string;
  floorPerUsdc?: string | null;
  pendingRoute?: { adapter: string; pegSource: string; pegPackUsdc: string; readyAt: number } | null;
  pendingUsdc?: string;
  totals?: { sales: number; grossUsdc: string; revenueUsdc: string; wordToPool: string; deferredEverUsdc: string; sweptUsdc: string };
  metaKnown?: boolean;
  items?: {
    id: number;
    name: string | null;
    kind: string | null;
    art: string | null;
    priceUsdc: string;
    start: number;
    end: number;
    maxSupply: number;
    sold: number;
    active: boolean;
    grossUsdc: string;
    revenueUsdc: string;
  }[];
}

const usdc = (units: string | undefined, testnet: boolean) =>
  units === undefined ? "–" : `${testnet ? "" : "$"}${fmtUsdc(BigInt(units))}${testnet ? " test USDC" : ""}`;
const wordWhole = (wei: string | undefined) =>
  wei === undefined ? "–" : Number(BigInt(wei) / 10n ** 18n).toLocaleString("en-US");
/** A chain time (seconds) on the device's clock, with its zone (../time); "–" for none. */
const whenSec = (sec: number) => (sec === 0 ? "–" : when(sec * 1000));

export function ShopTab() {
  const d = useDeployments();
  const { data, loading, error, reload } = useFetch<ShopPayload>("/api/admin/shop");
  const contract = CONTRACT_BY_KEY.shop;
  const [countTeam, setCountTeam] = useState(false);
  const api = useAdminApi<ShopPlayersPayload>("/api/admin/shop/players");
  // Kept once read: another wallet, connected to send, may not have signed in.
  const [kept, setKept] = useState<ShopPlayersPayload | null>(null);
  useEffect(() => {
    if (api.data) setKept(api.data);
  }, [api.data]);
  const split = api.data ?? kept;
  const teamSales = split ? split.all.sales - split.players.sales : 0;
  /** Neither answer yet: no number is shown that would change a moment later. */
  const reading = !split && api.loading;
  // Both sides of the toggle from the one read, so they can never disagree.
  const own = split && (countTeam ? split.all : split.players);
  const sales = reading ? null : (own ?? data?.totals);
  const teamToo = teamSales > 0 && !countTeam ? ", the team’s too" : "";
  const testnet = NETWORK.isTestnet;
  const groups = useMemo(() => {
    const m = new Map<string, typeof contract.fns>();
    for (const f of contract.fns.filter((x) => x.kind === "owner")) m.set(f.group, [...(m.get(f.group) ?? []), f]);
    return [...m.entries()];
  }, [contract]);
  const address = d?.contracts.shop ?? null;
  // "Edit" on an item fills Update an item with ALL its current values: updateItem writes every
  // field, so a form left at 0 would open a window or lift a supply limit for good.
  const [editing, setEditing] = useState<NonNullable<ShopPayload["items"]>[number] | null>(null);
  const editPrefill = editing
    ? { itemId: String(editing.id), priceUsdc: editing.priceUsdc, start: String(editing.start), end: String(editing.end), maxSupply: String(editing.maxSupply) }
    : undefined;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Storefront weight="bold" size={18} />
        <h2 className="font-display text-lg font-extrabold">Shop</h2>
        {teamSales > 0 && (
          <div className="ml-auto">
            <Toggle checked={countTeam} onChange={setCountTeam} label={`Count the team’s purchases (${teamSales})`} />
          </div>
        )}
      </div>

      <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
        Cosmetics for USDC. Each sale sends the studio&apos;s share straight to the revenue wallet and swaps the rest to $WORD for
        the Rewards Pool, in the same transaction. Adding an item is two steps: <strong>addItem</strong> below, then its row in{" "}
        <code>shop_items</code> (name, kind, art; a card face is kind <code>scene</code> with the face’s id as its art, and a case is kind <code>case</code>). Without that row the game shows nothing (on a test network, a plain
        &ldquo;Test item&rdquo; card). Never add a mainnet item before its row exists.
      </Banner>

      {loading && !data ? (
        <Spinner />
      ) : error ? (
        <ErrorState msg={error} onRetry={reload} />
      ) : !data?.deployed ? (
        <AdminCard>
          <p className="text-sm text-ink/70">No Shop on {data?.network ?? NETWORK.name} yet. Mainnet: DeployShop.s.sol (ask the owner first).</p>
        </AdminCard>
      ) : (
        <>
          {!split && !api.loading && (
            <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
              The sales below count everyone&rsquo;s, the team&rsquo;s too.{" "}
              {api.refusal ? `Leaving the team out needs an operator’s sign-in: ${api.refusal.hint}` : "The team’s purchases couldn’t be told apart."}{" "}
              {!api.refusal ? (
                <button className="font-bold underline" onClick={() => api.reload()}>
                  Try again
                </button>
              ) : (
                api.refusal.error === "sign_in" &&
                api.canSignIn && (
                  <button className="font-bold underline" disabled={api.signingIn} onClick={() => void api.signIn()}>
                    {api.signingIn ? "Waiting for the wallet…" : "Sign in"}
                  </button>
                )
              )}
            </Banner>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard icon={<CurrencyDollar weight="bold" />} label="Revenue to date" value={usdc(sales?.revenueUsdc, testnet)} sub={sales ? `${sales.sales} ${sales.sales === 1 ? "sale" : "sales"} · ${usdc(sales.grossUsdc, testnet)} paid` : "reading the sales…"} />
            <MetricCard icon={<Coins weight="bold" />} label="$WORD to the pool" value={wordWhole(data.totals?.wordToPool)} sub={`at purchase and by sweeps (bounty carve included)${teamToo}`} />
            <MetricCard
              icon={<Warning weight="bold" />}
              label="USDC waiting"
              value={usdc(data.pendingUsdc, testnet)}
              sub={`${usdc(data.totals?.deferredEverUsdc, testnet)} waited ever · ${usdc(data.totals?.sweptUsdc, testnet)} swept${teamToo}`}
              tone={data.pendingUsdc === undefined || BigInt(data.pendingUsdc) > 0n ? "warning" : "ok"}
            />
            <MetricCard icon={<Storefront weight="bold" />} label="Items" value={data.items === undefined ? "?" : String(data.items.length)} sub={data.enabled ? "SHOP_ENABLED is on" : "SHOP_ENABLED is off: hidden in the game"} />
          </div>

          {data.pendingRoute && (
            <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
              A route change is pending: adapter {shortAddr(data.pendingRoute.adapter)}, peg {shortAddr(data.pendingRoute.pegSource)} at{" "}
              {fmtUsdc(BigInt(data.pendingRoute.pegPackUsdc))} USDC a pack. It can be accepted from {whenSec(data.pendingRoute.readyAt)}.
            </Banner>
          )}

          <AdminCard title="Settings">
            <div className="grid gap-x-6 sm:grid-cols-2">
              <KeyVal k="Shop" v={data.shop ? shortAddr(data.shop) : "–"} mono />
              <KeyVal k="USDC" v={data.usdc ? shortAddr(data.usdc) : "–"} mono />
              <KeyVal k="Owner" v={data.owner ? shortAddr(data.owner) : "–"} mono />
              <KeyVal k="Revenue wallet" v={data.revenueWallet ? shortAddr(data.revenueWallet) : "–"} mono />
              <KeyVal k="Split" v={data.revenueBps == null ? "–" : `${data.revenueBps / 100}% studio · ${100 - data.revenueBps / 100}% pool`} />
              <KeyVal k="Floor allowance" v={`${(data.maxSlippageBps ?? 0) / 100}% under the peg`} />
              <KeyVal k="Floor for 1 USDC" v={data.floorPerUsdc ? `${wordWhole(data.floorPerUsdc)} $WORD` : "– (no peg, or the read failed: swaps wait)"} />
              <KeyVal k="A sweep's size" v={usdc(data.maxSweepUsdc, testnet)} />
              <KeyVal k="Adapter" v={data.adapter ? shortAddr(data.adapter) : "–"} mono />
              <KeyVal k="Peg" v={data.pegSource ? `${shortAddr(data.pegSource)} at ${fmtUsdc(BigInt(data.pegPackUsdc ?? "0"))} USDC a pack` : "–"} />
              <KeyVal k="Paused" v={data.paused == null ? "? (couldn’t read)" : data.paused ? "yes" : "no"} />
            </div>
          </AdminCard>

          <AdminCard title="Sales per item">
            {data.items === undefined ? (
              <p className="text-sm text-ink/60">The item registry couldn&apos;t be read. Reload to try again.</p>
            ) : data.items.length === 0 ? (
              <p className="text-sm text-ink/60">The registry is empty.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-ink/55">
                      <th className="py-1 pr-3">#</th>
                      <th className="py-1 pr-3">Name</th>
                      <th className="py-1 pr-3">Price</th>
                      <th className="py-1 pr-3">Sold</th>
                      <th className="py-1 pr-3">Revenue</th>
                      <th className="py-1 pr-3">Window ({zoneName()})</th>
                      <th className="py-1 pr-3">On sale</th>
                      <th className="py-1" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.items!.map((it) => {
                      const none = { sold: 0, revenueUsdc: "0" };
                      const shown = own ? (own.items[it.id] ?? none) : it;
                      const inAll = split ? (split.all.items[it.id] ?? none).sold : it.sold;
                      return (
                      <tr key={it.id} className="border-t-2 border-ink/10">
                        <td className="py-1 pr-3 font-mono">{it.id}</td>
                        <td className="py-1 pr-3">{it.name ?? <span className="text-ink/45">no metadata{testnet ? " (Test item)" : ": hidden"}</span>}</td>
                        <td className="py-1 pr-3">{usdc(it.priceUsdc, testnet)}</td>
                        <td className="py-1 pr-3">
                          {reading ? "–" : shown.sold}
                          {/* A limited edition runs out by every sale, whoever bought. */}
                          {it.maxSupply ? (shown.sold !== inAll ? ` (${inAll} / ${it.maxSupply} in all)` : ` / ${it.maxSupply}`) : ""}
                        </td>
                        <td className="py-1 pr-3">{usdc(reading ? undefined : shown.revenueUsdc, testnet)}</td>
                        <td className="py-1 pr-3">
                          {whenSec(it.start)} → {it.end ? whenSec(it.end) : "open"}
                        </td>
                        <td className="py-1 pr-3">{it.active ? "yes" : "no"}</td>
                        <td className="py-1">
                          <button
                            className="text-[11px] font-bold underline"
                            onClick={() => {
                              setEditing(it);
                              document.getElementById("shop-update-item")?.scrollIntoView({ behavior: "smooth", block: "center" });
                            }}
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>
        </>
      )}

      <GiftFacesCard items={data?.metaKnown ? (data.items ?? null) : null} loading={loading} reload={reload} />

      {groups.map(([group, fns]) => (
        <section key={`shop:${group}`} className="space-y-3">
          <SectionLabel>{group}</SectionLabel>
          {fns.map((fn) => (
            fn.fn === "updateItem" ? (
              <div id="shop-update-item" key={`shop:${fn.fn}:${editing?.id ?? "none"}`}>
                <OperationForm contract={contract} fn={fn} address={address} chainId={d?.chainId ?? NETWORK.id} prefill={editPrefill} />
              </div>
            ) : (
              <OperationForm key={`shop:${fn.fn}`} contract={contract} fn={fn} address={address} chainId={d?.chainId ?? NETWORK.id} />
            )
          ))}
        </section>
      ))}
    </div>
  );
}
