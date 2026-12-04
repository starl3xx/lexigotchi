import { NextResponse } from "next/server";
import { getAbiItem } from "viem";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { clientIp } from "@/lib/auth/clientIp";
import { allow } from "@/lib/ratelimit";
import { letterpressAbi } from "@/lib/onchain/abis";
import { letterpressAddress, letterpressDeployBlock } from "@/lib/onchain/addresses";
import { letterpressRevealDigest } from "@/lib/onchain/digests";
import { getPublicClient } from "@/lib/onchain/reads";
import { drawGrail, signDigest } from "@/lib/onchain/signer";
import { relayLetterpressReveal, relayerConfigured } from "@/lib/onchain/relayer";
import { relaySkipped, skipRelay } from "@/lib/onchain/relaySkip";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const NO_STORE = { "Cache-Control": "no-store" };

async function readRevealedGrail(commitId: bigint, press: `0x${string}`): Promise<number | null> {
  try {
    const logs = await getPublicClient().getLogs({
      address: press,
      event: getAbiItem({ abi: letterpressAbi, name: "PressRevealed" }),
      args: { commitId },
      fromBlock: letterpressDeployBlock(),
      toBlock: "latest",
    });
    const idx = logs[0]?.args.mintIndex;
    if (idx === undefined) return null;
    const n = Number(idx);
    return Number.isInteger(n) && n >= 0 && n <= 25 ? n : null;
  } catch {
    return null;
  }
}

/**
 * POST /api/letterpress/reveal
 * Body: `{ commitId: "0", relay?: true }`
 *
 * Deterministically draws 1 remaining Grail letter for `commitId` (weighted by live
 * `forgeCap - forgeMinted`), signs `revealPress`, and auto-relays when `relay: true` and the
 * relayer key is configured so pressing is a single wallet confirmation.
 */
export async function POST(req: Request) {
  const fid = await getAuthedFid(req);
  if (!(await allow("record-add", fid ?? clientIp(req)))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429, headers: NO_STORE });
  }

  const press = letterpressAddress();
  if (!press) {
    return NextResponse.json({ ok: false, error: "not_deployed" }, { status: 404, headers: NO_STORE });
  }

  let commitIdRaw: string | undefined;
  let wantRelay = false;
  try {
    const body = (await req.json()) as { commitId?: unknown; relay?: unknown };
    if (typeof body.commitId === "string" || typeof body.commitId === "number") {
      commitIdRaw = String(body.commitId);
    }
    wantRelay = body.relay === true;
  } catch {
    /* handled below */
  }
  if (!commitIdRaw || !/^\d+$/.test(commitIdRaw)) {
    return NextResponse.json({ ok: false, error: "bad_commit_id" }, { status: 400, headers: NO_STORE });
  }
  const commitId = BigInt(commitIdRaw);

  try {
    const client = getPublicClient();
    const [commit, counts] = await Promise.all([
      client.readContract({ address: press, abi: letterpressAbi, functionName: "getCommit", args: [commitId] }),
      client.readContract({ address: press, abi: letterpressAbi, functionName: "poolCounts" }),
    ]);

    if (commit.refunded) {
      return NextResponse.json({ ok: false, error: "refunded" }, { status: 409, headers: NO_STORE });
    }
    if (commit.revealed) {
      const mintIndex = await readRevealedGrail(commitId, press);
      return NextResponse.json(
        { ok: true, relayed: "already", ...(mintIndex !== null ? { mintIndex } : {}) },
        { headers: NO_STORE },
      );
    }

    const [capsRaw, mintedRaw] = counts;
    const available = capsRaw.map((c, i) => Math.max(0, Number(c) - Number(mintedRaw[i] ?? 0)));
    const mintIndex = drawGrail(press, commitId, available);
    const digest = letterpressRevealDigest({
      letterpress: press,
      commitId,
      buyer: commit.buyer,
      mintIndex,
    });
    const signature = await signDigest(digest);

    if (wantRelay && relayerConfigured() && !(await relaySkipped(press, commitId))) {
      const relay = await relayLetterpressReveal(commitId, mintIndex, signature);
      if (relay.kind === "mined") {
        return NextResponse.json(
          { ok: true, relayed: "mined", txHash: relay.txHash, mintIndex: relay.mintIndex },
          { headers: NO_STORE },
        );
      }
      if (relay.kind === "unavailable" && relay.reason === "already_revealed") {
        const landed = await readRevealedGrail(commitId, press);
        return NextResponse.json(
          { ok: true, relayed: "already", ...(landed !== null ? { mintIndex: landed } : {}) },
          { headers: NO_STORE },
        );
      }
      if (relay.kind === "pending" || relay.kind === "reverted") {
        return NextResponse.json(
          { ok: true, relayed: relay.kind, txHash: relay.txHash },
          { headers: NO_STORE },
        );
      }
      if (relay.kind === "failed") {
        await skipRelay(press, commitId);
      }
    }

    return NextResponse.json(
      { ok: true, commitId: commitId.toString(), mintIndex, signature },
      { headers: NO_STORE },
    );
  } catch (err) {
    const e = err as { code?: string; name?: string } | null;
    console.error("[letterpress/reveal] failed:", String(e?.code ?? e?.name ?? "error").slice(0, 40));
    return NextResponse.json({ ok: false, error: "reveal_failed" }, { status: 503, headers: NO_STORE });
  }
}
