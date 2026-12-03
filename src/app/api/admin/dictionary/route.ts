/**
 * /api/admin/dictionary: operator view of the full dictionary, private launch holds (sponsors +
 * themed-set plans), active chain sets, and onchain claims.
 *
 * GATED on the server (`checkAdmin`) and `no-store`. Never logs words or bucket names.
 */
import { NextResponse } from "next/server";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { readValue, swapValue } from "@/lib/db/appValues";
import { NETWORK } from "@/lib/onchain/network";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { loadSets } from "@/lib/sets/server";
import { worldSoon } from "@/lib/worldSnapshot";
import { DICTIONARY_PLAN_KEY, EMPTY_DICTIONARY_PLAN, type ActiveSetRef, type DictionaryPlan } from "@/lib/admin/dictionaryPlan";
import { checkDictionaryPlan, dictionaryPlanOf } from "@/lib/admin/dictionaryPlanCheck";
import { forgetDictionaryPlan } from "@/lib/admin/dictionaryPlanServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

export interface AdminDictionaryPayload {
  ok: true;
  network: string;
  testnet: boolean;
  /** Whether `app_values` is available for saving launch holds. */
  ready: true | "no_table" | "unread";
  /** Optimistic concurrency revision of the stored plan. */
  rev: number;
  /** Who last saved the plan and when (ISO), or null before the first save. */
  saved: { by: string | null; at: string } | null;
  plan: DictionaryPlan;
  /** Active sets on the current network (`word_sets`). Null if unread. */
  activeSets: ActiveSetRef[] | null;
  /**
   * Words currently claimed onchain on the active network (UPPERCASE). Empty where no suite is
   * deployed (nothing can be claimed there); null only when the chain couldn't be read.
   */
  claimedWords: string[] | null;
}

async function loadState(): Promise<AdminDictionaryPayload> {
  const [stored, setsBook, worldRes] = await Promise.all([
    readValue(DICTIONARY_PLAN_KEY),
    loadSets({ fresh: true }),
    // The game's own world, kept for a minute and shared with every player's read (worldSoon), not a
    // whole scan of the chain's logs on every load and every save of this tab.
    isSuiteDeployed() ? worldSoon(8_000) : Promise.resolve(undefined),
  ]);

  const ready: AdminDictionaryPayload["ready"] = stored.ok ? true : stored.missing ? "no_table" : "unread";
  const plan = stored.ok && stored.value ? dictionaryPlanOf(stored.value) : EMPTY_DICTIONARY_PLAN;
  const rev = stored.ok ? stored.rev : 0;
  const saved = stored.ok && stored.updatedAt ? { by: stored.updatedBy, at: stored.updatedAt.toISOString() } : null;

  const activeSets: ActiveSetRef[] | null = setsBook.known
    ? setsBook.sets.map((s) => ({
        id: s.id,
        name: s.name,
        status: s.status,
        type: s.type,
        partnerName: s.partnerName,
        words: s.words.map((w) => w.word).sort(),
      }))
    : null;

  const claimedWords: string[] | null =
    worldRes === undefined
      ? []
      : worldRes?.body.owners
        ? [...new Set(Object.keys(worldRes.body.owners).map((w) => w.toUpperCase()))].sort()
        : null;

  return {
    ok: true,
    network: NETWORK.name,
    testnet: NETWORK.isTestnet,
    ready,
    rev,
    saved,
    plan,
    activeSets,
    claimedWords,
  };
}

export async function GET(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return json(refusalBody(gate), gate.status);
  return json(await loadState());
}

export async function POST(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return json(refusalBody(gate), gate.status);

  const body = (await req.json().catch(() => null)) as { plan?: unknown; rev?: unknown } | null;
  if (!body || typeof body !== "object") return json({ ok: false, error: "bad_request" }, 400);

  const checked = checkDictionaryPlan(body.plan);
  if (!checked.ok) return json({ ok: false, error: "invalid", errors: checked.errors }, 400);

  const current = await readValue(DICTIONARY_PLAN_KEY);
  if (!current.ok) {
    return json(
      {
        ok: false,
        error: current.missing ? "no_table" : "unread",
        detail: current.missing
          ? "The settings table isn’t there yet: migration 0026 is owed."
          : "The plan couldn’t be read. Try again.",
      },
      503,
    );
  }

  const expectedRev = typeof body.rev === "number" && Number.isInteger(body.rev) && body.rev >= 0 ? body.rev : current.rev;
  const swap = await swapValue(DICTIONARY_PLAN_KEY, expectedRev, checked.plan, gate.who);
  if (swap === "lost") {
    return json(
      {
        ok: false,
        error: "conflict",
        detail: "Someone else updated the plan since you loaded it. Refresh to see the latest version.",
      },
      409,
    );
  }
  if (swap === "unavailable") {
    return json({ ok: false, error: "save_failed", detail: "The plan couldn’t be saved. Try again." }, 503);
  }

  forgetDictionaryPlan();
  console.log(`[admin/dictionary] ${gate.who} saved the dictionary plan (${checked.plan.buckets.length} buckets)`);
  return json(await loadState());
}
