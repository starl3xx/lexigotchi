import { NextResponse } from "next/server";
import { economyPayload, type EconomyPayload } from "@/lib/admin/metrics";
import { fetchWordPrice } from "@/lib/oracle/wordPrice";
import { readGameParams } from "@/lib/onchain/reads";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { orThrowAfter } from "@/lib/onchain/traceSend";

/**
 * Economy detail: prices, fee splits, ROI, the health scorecard, sink analysis.
 *
 * The sim payload is memoized and priced off the deterministic fallback peg, so its numbers stay
 * comparable run to run. What the operator reads as TODAY's is not the sim: the price table's $WORD
 * column is repriced at the oracle's live peg (it showed the fallback's ~8% gap while saying "live"),
 * `pegInfo` is the live answer with its source, and `chainWord` is what each contract charges now.
 */
export async function GET() {
  const payload = economyPayload();
  const [live, chain] = await Promise.all([
    fetchWordPrice(),
    isSuiteDeployed() ? orThrowAfter(readGameParams(), 8_000).catch(() => null) : Promise.resolve(null),
  ]);
  const onchain: Record<string, number | undefined> = chain
    ? { pack: chain.word.pack, dailyMint: chain.word.daily, roll: chain.word.roll, claim: chain.word.claim, snack: chain.word.snack, prestige: chain.word.prestigeFee }
    : {};
  const body: EconomyPayload = {
    ...payload,
    prices: payload.prices.map((p) => ({ ...p, word: p.usd * live.wordPerUsd, chainWord: onchain[p.key] ?? null })),
    claimTierBps: chain?.claimTierBps ?? null,
    pegInfo: {
      wordUsd: live.priceUsd,
      wordPerUsd: live.wordPerUsd,
      source: live.source,
      fetchedAt: live.fetchedAt,
    },
  };
  return NextResponse.json(body);
}
