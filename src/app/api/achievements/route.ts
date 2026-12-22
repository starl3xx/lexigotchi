import { NextResponse } from "next/server";
import { isAddress, getAddress } from "viem";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { NETWORK } from "@/lib/onchain/network";
import { achievementsSchema, roleAddresses } from "@/lib/onchain/addresses";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET `?wallets=0xa,0xb` — the union bag's earned achievements, read from the EAS indexer.
 *
 * Attestations are public composable state; this route just aggregates the bag's wallets and
 * dedupes to the best value per achievement. Only OUR schema and OUR attester count — anyone can
 * attest anything on EAS, so both filters are load-bearing.
 *
 * Both come from the ACTIVE network's registry, and the indexer is the active network's (the same
 * one the keeper's achievements job writes against), so a mainnet build reads mainnet badges.
 * Unknown is not "none": with no schema or keeper in the registry, or an indexer that fails or
 * answers with errors, the route says so (`ok: false`) instead of an empty list.
 */
export async function GET(req: Request) {
  if (!(await allow("status", clientIp(req)))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }
  const raw = new URL(req.url).searchParams.get("wallets") ?? "";
  const wallets = raw.split(",").map((w) => w.trim().toLowerCase()).filter((w) => isAddress(w, { strict: false }));
  if (wallets.length === 0) return NextResponse.json({ ok: false, error: "bad_wallets" }, { status: 400 });

  const schema = achievementsSchema();
  const keeper = roleAddresses().keeper;
  // A known state, not a fault (mainnet until its schema is registered), so 200: a steady 5xx on
  // every profile open would read as an outage in the logs. The client shows badges only on ok.
  if (!schema || !keeper) {
    return NextResponse.json({ ok: false, error: "not_configured" });
  }
  // The keeper attests from a viem account, so easscan holds the attester CHECKSUMMED.
  const attester = getAddress(keeper);

  try {
    const res = await fetch(NETWORK.easIndexer, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        query: `query($schema:String!,$attester:String!,$recipients:[String!]){ attestations(where:{schemaId:{equals:$schema},attester:{equals:$attester},revoked:{equals:false},recipient:{in:$recipients}},take:500){ recipient decodedDataJson }}`,
        // easscan stores recipients CHECKSUMMED — lowercase misses. Send both forms.
        variables: { schema, attester, recipients: [...new Set(wallets.flatMap((w) => [w, getAddress(w)]))] },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`indexer answered ${res.status}`);
    const data = await res.json();
    const attestations = data?.data?.attestations;
    if (data?.errors?.length || !Array.isArray(attestations)) {
      throw new Error(`indexer gave no attestations: ${JSON.stringify(data?.errors ?? null).slice(0, 300)}`);
    }
    const best = new Map<number, number>();
    for (const a of attestations) {
      try {
        const fields = JSON.parse(a.decodedDataJson);
        const ach = Number(fields.find((f: { name: string }) => f.name === "achievement")?.value?.value ?? 0);
        const val = Number(fields.find((f: { name: string }) => f.name === "value")?.value?.value ?? 0);
        if (ach) best.set(ach, Math.max(best.get(ach) ?? 0, val));
      } catch { /* skip unparseable */ }
    }
    return NextResponse.json({
      ok: true,
      achievements: [...best.entries()].map(([achievement, value]) => ({ achievement, value })),
    });
  } catch (err) {
    console.error("[achievements] indexer failed:", err);
    return NextResponse.json({ ok: false, error: "indexer_unavailable" }, { status: 502 });
  }
}
