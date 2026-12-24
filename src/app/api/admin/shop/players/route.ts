/**
 * GET /api/admin/shop/players: the Shop's sales with whatever the TEAM bought left out (the owner,
 * 2026-12-23), by who paid: the Players tab's line, `teamWallet`.
 *
 * GATED on the server, unlike /api/admin/shop beside it, and never cached. Purchases are public, so a
 * players-only count next to them can point at the wallets left out, and TEAM_WALLETS is not public
 * (Bugbot on #687). Refuses to answer when the linked wallets can't be read: a team wallet could then
 * pass for a player's.
 */
import { NextResponse } from "next/server";
import { getAbiItem } from "viem";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { teamWallet } from "@/lib/admin/playersData";
import { shopTotals } from "@/lib/admin/shopStats";
import { isMissingTable } from "@/lib/db/profiles";
import { linkMapFrom, loadLinkMapStrict } from "@/lib/db/walletLinks";
import { shopAbi } from "@/lib/onchain/abis";
import { shopAddress, shopDeployBlock } from "@/lib/onchain/addresses";
import { getLogsAdaptive } from "@/lib/onchain/logs";
import { getPublicClient } from "@/lib/onchain/reads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PURCHASED = getAbiItem({ abi: shopAbi, name: "Purchased" });
const NO_STORE = { "cache-control": "no-store" };

export interface ShopSales {
  sales: number;
  grossUsdc: string;
  revenueUsdc: string;
  /** By item id; an item nobody bought has no row. */
  items: Record<number, { sold: number; revenueUsdc: string }>;
}
export interface ShopPlayersPayload {
  ok: true;
  /** Every purchase, from the same read as `players`: /api/admin/shop is edge-cached and can be behind. */
  all: ShopSales;
  /** Without the team's. */
  players: ShopSales;
}

export async function GET(req: Request) {
  const who = await checkAdmin(req);
  if (!who.ok) return NextResponse.json(refusalBody(who), { status: who.status, headers: NO_STORE });
  const shop = shopAddress();
  try {
    const [logs, links] = await Promise.all([
      shop ? getLogsAdaptive(getPublicClient(), { address: shop, event: PURCHASED, fromBlock: shopDeployBlock() }) : [],
      loadLinkMapStrict().catch((err) => {
        if (isMissingTable(err)) return linkMapFrom([]); // before migration 0008: nobody linked a wallet
        throw err;
      }),
    ]);
    const isTeam = teamWallet(links);
    const sum = (bought: typeof logs): ShopSales => {
      const t = shopTotals(
        bought.map((l) => ({
          itemId: Number(l.args.itemId),
          priceUsdc: l.args.priceUsdc!,
          toStudio: l.args.toStudio!,
          wordToPool: l.args.wordToPool!,
          deferredUsdc: l.args.deferredUsdc!,
        })),
        [],
      );
      return {
        sales: t.sales,
        grossUsdc: t.grossUsdc.toString(),
        revenueUsdc: t.revenueUsdc.toString(),
        items: Object.fromEntries([...t.perItem].map(([id, i]) => [id, { sold: i.sales, revenueUsdc: i.revenueUsdc.toString() }])),
      };
    };
    const body: ShopPlayersPayload = { ok: true, all: sum(logs), players: sum(logs.filter((l) => !isTeam(l.args.buyer!))) };
    return NextResponse.json(body, { headers: NO_STORE });
  } catch (err) {
    console.error("[admin/shop/players] failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503, headers: NO_STORE });
  }
}
