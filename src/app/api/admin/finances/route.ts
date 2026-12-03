/**
 * GET / POST /api/admin/finances — gated operator route (`no-store`).
 *
 * Persists the operator's private upkeep & cost ledger (and optional manual revenue entries) in
 * Postgres `app_values` (`admin.finances.ledger`, optimistic concurrency on `rev` via `swapValue`),
 * and pairs it with live Base mainnet revenue reads (`$WORD` Clanker v4 swap fees + eventual Base
 * mainnet USDC Shop studio revenue) and live ETH / `$WORD` prices.
 *
 * Strictly gated by `checkAdmin(req)` because administrative costs and notes are private to
 * operators. Never exposes secrets, never counts testnet MockUSDC as real USD.
 */
import { NextResponse } from "next/server";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { readValue, swapValue } from "@/lib/db/appValues";
import {
  FINANCES_LEDGER_KEY,
  STARTER_FINANCES_LEDGER,
  checkFinancesLedger,
  financesLedgerOf,
  type ClankerWordFees,
  type FinancesLedger,
  type LiveFinancePrices,
  type MainnetShopRevenue,
} from "@/lib/admin/finances";
import {
  fetchClankerWordFees,
  fetchFinancePrices,
  readMainnetShopRevenue,
} from "@/lib/admin/financesServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const NO_STORE = { "cache-control": "no-store" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

export interface AdminFinancesPayload {
  ok: true;
  /** Whether `app_values` is available for saving the finances ledger. */
  ready: true | "no_table" | "unread";
  /** True before the first save, when `ledger` is the pre-populated starter (X Premium $30/mo). */
  isStarter: boolean;
  /** Optimistic concurrency revision of the stored ledger (0 before first save). */
  rev: number;
  /** Who last saved the ledger and when (ISO), or null before the first save. */
  saved: { by: string | null; at: string } | null;
  ledger: FinancesLedger;
  prices: LiveFinancePrices;
  clanker: ClankerWordFees | null;
  shop: MainnetShopRevenue;
  /** Unix ms when this payload was assembled. */
  fetchedAt: number;
}

async function loadState(fresh = false): Promise<AdminFinancesPayload> {
  const [stored, clanker, prices, shop] = await Promise.all([
    readValue(FINANCES_LEDGER_KEY),
    fetchClankerWordFees(fresh),
    fetchFinancePrices(fresh),
    readMainnetShopRevenue(fresh),
  ]);

  const ready: AdminFinancesPayload["ready"] = stored.ok ? true : stored.missing ? "no_table" : "unread";
  const hasSavedRow = stored.ok && stored.value !== null && stored.value !== undefined;
  const isStarter = !hasSavedRow;
  const ledger = hasSavedRow ? financesLedgerOf(stored.value) : STARTER_FINANCES_LEDGER;
  const rev = stored.ok ? stored.rev : 0;
  const saved = stored.ok && stored.updatedAt ? { by: stored.updatedBy, at: stored.updatedAt.toISOString() } : null;

  return {
    ok: true,
    ready,
    isStarter,
    rev,
    saved,
    ledger,
    prices,
    clanker,
    shop,
    fetchedAt: Date.now(),
  };
}

export async function GET(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return json(refusalBody(gate), gate.status);
  const url = new URL(req.url);
  const fresh = url.searchParams.get("fresh") === "1";
  return json(await loadState(fresh));
}

export async function POST(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return json(refusalBody(gate), gate.status);

  const body = (await req.json().catch(() => null)) as { ledger?: unknown; rev?: unknown } | null;
  if (!body || typeof body !== "object") return json({ ok: false, error: "bad_request" }, 400);

  const checked = checkFinancesLedger(body.ledger);
  if (!checked.ok) return json({ ok: false, error: "invalid", errors: checked.errors }, 400);

  const current = await readValue(FINANCES_LEDGER_KEY);
  if (!current.ok) {
    return json(
      {
        ok: false,
        error: current.missing ? "no_table" : "unread",
        detail: current.missing
          ? "The settings table isn’t there yet: migration 0026 is owed."
          : "The finances ledger couldn’t be read. Try again.",
      },
      503,
    );
  }

  const expectedRev =
    typeof body.rev === "number" && Number.isInteger(body.rev) && body.rev >= 0 ? body.rev : current.rev;
  const swap = await swapValue(FINANCES_LEDGER_KEY, expectedRev, checked.ledger, gate.who);
  if (swap === "lost") {
    return json(
      {
        ok: false,
        error: "conflict",
        detail: "Someone else updated the finances ledger since you loaded it. Refresh to see the latest version.",
      },
      409,
    );
  }
  if (swap === "unavailable") {
    return json({ ok: false, error: "save_failed", detail: "The finances ledger couldn’t be saved. Try again." }, 503);
  }

  console.log(
    `[admin/finances] ${gate.who} saved ledger (${checked.ledger.costs.length} costs, ${checked.ledger.manualRevenue.length} manual revenue, mode=${checked.ledger.clankerMode})`,
  );
  return json(await loadState(false));
}
