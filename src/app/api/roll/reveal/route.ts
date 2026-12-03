import { NextResponse } from "next/server";
import { getAuthedFid } from "@/lib/auth/quickAuth";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { addressOf } from "@/lib/onchain/addresses";
import { rollsRevealDigest } from "@/lib/onchain/digests";
import { signDigest, drawSuccess } from "@/lib/onchain/signer";
import { getPublicClient } from "@/lib/onchain/reads";
import { rollsAbi } from "@/lib/onchain/abis";
import { rollSuccessProbability } from "@/lib/params";
import { relayRollReveal, relayRollReveals, relayerConfigured, screenRollReveals, RELAY_WAIT_MS, type RollRevealItem } from "@/lib/onchain/relayer";
import { relaySkipped, skipRelay } from "@/lib/onchain/relaySkip";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// A relayed reveal waits up to RELAY_WAIT_MS for its block; leave room around it.
export const maxDuration = 30;

const ZERO = "0x0000000000000000000000000000000000000000";

/** A round names one roll per letter (Rolls.commitLooseRolls), so it can never hold more than 26. */
const MAX_ROUND = 26;

// Rolls.commits: (owner, letterIndex, kind, pos, revealed, pityAtCommit, tokenId)
type CommitTuple = readonly [string, number, number, number, boolean, number, bigint];

/**
 * POST — decide and sign a roll outcome. Body: `{ commitId: "123" }`
 *
 * Every input to the decision comes from `commits(commitId)` on-chain, never the request body: the
 * owner, the letter index, and critically the pity SNAPSHOT taken at commit time. Using live pity
 * instead would let a player influence their own odds by rolling other letters in between, and using
 * a client-supplied letterIndex would let them re-target the digest.
 *
 * The outcome is derived (HMAC of chainId+commitId), so this endpoint is idempotent: asking twice
 * returns the same answer. That is not an optimisation. The reveal is permissionless and the signer
 * decides the result, so a sampler that rolled fresh per request would let a player retry until they
 * won.
 *
 * AUTH IS OPTIONAL, as on /api/mint/reveal. The signature binds the owner STORED in the commit (a
 * reveal pays nobody new, whoever relays it) and the outcome is fixed per commitId, so a caller
 * learns nothing it can spend or reroll. Requiring a Farcaster session would shut wallet-only
 * players out of a mechanic they paid for (decisions.md #9). The FID, when present, is only the
 * rate-limit key; anonymous callers are bucketed by IP.
 *
 * RELAY (`{ relay: true }`, decisions.md #14): the server sends the reveal itself
 * (lib/onchain/relayer), so the player confirms one transaction per roll and the wallet never
 * previews the result. The answer then carries the outcome read from the mined reveal, not a
 * signature. Without a relayer key, or when the send is refused before broadcast, the answer is the
 * signature as before and the player's wallet sends it. An already-revealed commit answers with
 * its outcome under relay (a lost response is a normal case there), and 409 otherwise.
 *
 * A ROUND (`{ commitIds: ["12", "13", "14"], relay: true }`, decisions.md #94): several rolls the
 * player paid for in one transaction (Rolls.commitLooseRolls). Each is decided exactly as a single
 * roll is, from its own commit and its own pity snapshot, by the same draw, so a round changes no
 * one's odds. They are finished in ONE relayed transaction (`relayRollReveals`), and the answer is
 * `reveals`: one entry per id, in the order asked, each shaped like a single roll's `reveal` (or
 * `{ commitId, error }` for an id the chain doesn't know, or one already revealed without relay).
 * One request is one rate-limit step, however many letters it names. A round is one player's: ids
 * whose commits name different owners are refused (`mixed_owners`), so one request can never put
 * another player's reveal in a batch beside its own.
 *
 * A REVEAL THAT CAN'T LAND IS SENT ONCE AT MOST (the fourteenth audit pass, `relayer-gas-drain`). A
 * roll's success mints the uppercase letter to its owner, and a holder contract can refuse it, so
 * that reveal reverts every time. The relayer estimates each reveal alone before it sends
 * (`screenRollReveals`; a single roll's send does the same): one that would revert, or cost more
 * than its ceiling, goes back as its signature for the player's wallet to send (`AlreadyRevealed`
 * answers `already`). A reveal that was broadcast and failed with its commit still open is struck
 * (lib/onchain/relaySkip) and answered with its signature too; a struck commit is never relayed again.
 */
export async function POST(req: Request) {
  const fid = await getAuthedFid(req);
  if (!(await allow("record-add", fid ?? clientIp(req))))
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });

  let raw: string | undefined;
  let rawIds: unknown;
  let wantRelay = false;
  try {
    const body = await req.json();
    raw = body?.commitId;
    rawIds = body?.commitIds;
    wantRelay = body?.relay === true;
  } catch {
    /* handled below */
  }
  if (rawIds !== undefined) {
    const ids = Array.isArray(rawIds) ? rawIds.map(String) : [];
    if (ids.length === 0 || ids.length > MAX_ROUND || !ids.every((id) => /^\d+$/.test(id)) || new Set(ids).size !== ids.length) {
      return NextResponse.json({ ok: false, error: "bad_commit_ids" }, { status: 400 });
    }
    return revealRound(ids.map((id) => BigInt(id)), wantRelay);
  }
  if (!raw || !/^\d+$/.test(String(raw))) {
    return NextResponse.json({ ok: false, error: "bad_commit_id" }, { status: 400 });
  }
  const commitId = BigInt(raw);
  const rolls = addressOf("rolls");

  let commit: readonly [string, number, number, number, boolean, number, bigint];
  try {
    commit = (await getPublicClient().readContract({
      address: rolls,
      abi: rollsAbi,
      functionName: "commits",
      args: [commitId],
    })) as unknown as typeof commit;
  } catch {
    // An out-of-range id panics (0x32) on the dynamic array before any named error can fire.
    return NextResponse.json({ ok: false, error: "unknown_commit" }, { status: 404 });
  }

  const [owner, letterIndex, , , revealed, pityAtCommit] = commit;
  if (!owner || owner === ZERO) {
    return NextResponse.json({ ok: false, error: "unknown_commit" }, { status: 404 });
  }

  // 40% base, +15pp per prior failure, capped at 85% (params.ts) — from the SNAPSHOT, not live pity.
  const probability = rollSuccessProbability(Number(pityAtCommit));
  const success = drawSuccess("roll", rolls, commitId, probability);
  const facts = {
    commitId: String(commitId),
    pityAtCommit: Number(pityAtCommit),
    letterIndex: Number(letterIndex),
    owner,
    probability,
  };

  if (revealed) {
    if (!wantRelay) return NextResponse.json({ ok: false, error: "already_revealed" }, { status: 409 });
    // The outcome is fixed per commit, so this is the answer the first request got. (A signed
    // success that no longer applied was a no-op on chain; the pity read will say so.)
    return NextResponse.json({ ok: true, reveal: { ...facts, success, relayed: "already" } });
  }

  const signature = await signDigest(
    rollsRevealDigest({
      rolls,
      commitId,
      owner: owner as `0x${string}`,
      letterIndex: Number(letterIndex),
      success,
    }),
  );

  if (wantRelay && relayerConfigured() && (await relaySkipped(rolls, commitId))) {
    console.warn(`[roll/reveal] commit ${commitId} failed on chain before; the player's wallet sends it`);
  } else if (wantRelay && relayerConfigured()) {
    const r = await relayRollReveal(commitId, success, signature);
    if (r.kind === "mined") {
      return NextResponse.json({
        ok: true,
        // The outcome as the chain applied it (the reveal's own event), and the exact new pity.
        reveal: { ...facts, success: r.success, pity: r.pity, relayed: "mined", txHash: r.txHash },
      });
    }
    if (r.kind === "pending" || r.kind === "reverted") {
      // Broadcast: the player's wallet must NOT send a second reveal. The chain finishes it.
      return NextResponse.json({ ok: true, reveal: { ...facts, success, relayed: r.kind, txHash: r.txHash } });
    }
    if (r.kind === "failed") {
      // Mined and failed, the commit still open: it would fail the same way again. Never relay it.
      await skipRelay(rolls, commitId);
      console.warn(`[roll/reveal] commit ${commitId}'s relayed reveal failed on chain; the player's wallet sends it`);
    } else if (r.reason === "already_revealed") {
      // Another request revealed it first: the same answer as an already-revealed commit.
      return NextResponse.json({ ok: true, reveal: { ...facts, success, relayed: "already" } });
    } else {
      console.warn(`[roll/reveal] relay unavailable (${r.reason}); the player's wallet sends commit ${commitId}`);
    }
    // Nothing more will be broadcast: fall through to the signature, and the wallet sends it.
  }

  return NextResponse.json({
    ok: true,
    reveal: {
      commitId: String(commitId),
      success,
      signature,
      // Surfaced so the UI can show honest odds rather than the base rate, and the new pity
      // (lib/onchain/pityOverlay) before the chain read catches up.
      pityAtCommit: Number(pityAtCommit),
      letterIndex: Number(letterIndex),
      owner,
      probability,
    },
  });
}

/** One commit as the chain has it, or null when the id is out of range (the array read panics). */
async function readCommit(rolls: `0x${string}`, commitId: bigint): Promise<CommitTuple | null> {
  try {
    const c = (await getPublicClient().readContract({
      address: rolls,
      abi: rollsAbi,
      functionName: "commits",
      args: [commitId],
    })) as unknown as CommitTuple;
    return c[0] && c[0] !== ZERO ? c : null;
  } catch {
    return null;
  }
}

/** A round (decisions.md #94): each roll decided as a single one is, all finished in one send. */
async function revealRound(ids: bigint[], wantRelay: boolean) {
  const rolls = addressOf("rolls");
  const commits = await Promise.all(ids.map((id) => readCommit(rolls, id)));

  type Facts = { commitId: string; pityAtCommit: number; letterIndex: number; owner: string; probability: number; success: boolean };
  // One player's round: a batch never holds another player's reveal beside this caller's.
  const owners = new Set(commits.filter((c): c is CommitTuple => c !== null).map((c) => c[0].toLowerCase()));
  if (owners.size > 1) return NextResponse.json({ ok: false, error: "mixed_owners" }, { status: 400 });

  const reveals: Record<string, unknown>[] = [];
  const open: { at: number; id: bigint; facts: Facts; signature: `0x${string}` }[] = [];
  for (let i = 0; i < ids.length; i++) {
    const c = commits[i];
    if (!c) {
      reveals.push({ commitId: String(ids[i]), error: "unknown_commit" });
      continue;
    }
    const [owner, letterIndex, , , revealed, pityAtCommit] = c;
    // From the SNAPSHOT, by the same draw as a single roll: a round changes no one's odds.
    const probability = rollSuccessProbability(Number(pityAtCommit));
    const success = drawSuccess("roll", rolls, ids[i], probability);
    const facts: Facts = { commitId: String(ids[i]), pityAtCommit: Number(pityAtCommit), letterIndex: Number(letterIndex), owner, probability, success };
    if (revealed) {
      reveals.push(wantRelay ? { ...facts, relayed: "already" } : { commitId: String(ids[i]), error: "already_revealed" });
      continue;
    }
    const signature = await signDigest(
      rollsRevealDigest({ rolls, commitId: ids[i], owner: owner as `0x${string}`, letterIndex: Number(letterIndex), success }),
    );
    reveals.push({}); // filled below, in the order asked
    open.push({ at: reveals.length - 1, id: ids[i], facts, signature });
  }

  // Every open reveal not answered below goes back as its signature, and the wallet sends it.
  const answered = new Set<number>();
  if (open.length && wantRelay && relayerConfigured()) {
    const item = (o: (typeof open)[number]): RollRevealItem => ({ commitId: o.id, success: o.facts.success, signature: o.signature });
    const struck = await Promise.all(open.map((o) => relaySkipped(rolls, o.id)));
    const candidates = open.filter((_, k) => !struck[k]);
    // Each reveal estimated alone: one that would revert never rides the batch (the audit's finding).
    const verdicts = candidates.length ? await screenRollReveals(candidates.map(item)) : new Map<string, string>();
    const toSend = candidates.filter((o) => verdicts.get(o.facts.commitId) === "send");
    for (const o of candidates) {
      if (verdicts.get(o.facts.commitId) !== "already") continue;
      reveals[o.at] = { ...o.facts, relayed: "already" }; // another request revealed it first
      answered.add(o.at);
    }
    if (toSend.length) {
      const r = await relayRollReveals(toSend.map(item));
      if (r.kind === "mined") {
        for (const o of toSend) {
          const got = r.outcomes.get(o.facts.commitId);
          if (got) {
            reveals[o.at] = { ...o.facts, success: got.success, pity: got.pity, relayed: "mined", txHash: r.txHash };
          } else if (r.failed.has(o.facts.commitId)) {
            // Failed inside the batch with its commit still open: its own failure. Never relay it again.
            await skipRelay(rolls, o.id);
            continue;
          } else {
            // No event and revealed at that block: another request won the race. Broadcast all the
            // same, so the wallet must not send it; the chain holds its result.
            reveals[o.at] = { ...o.facts, relayed: "reverted", txHash: r.txHash };
          }
          answered.add(o.at);
        }
      } else if (r.kind === "reverted") {
        // The whole send reverted (Multicall3 caps no single call, so a hook that is cheap in the
        // estimate can burn the batch's gas on chain). A commit still open is struck, as above.
        for (const o of toSend) {
          if (r.failed.has(o.facts.commitId)) {
            await skipRelay(rolls, o.id);
            continue;
          }
          reveals[o.at] = { ...o.facts, relayed: "reverted", txHash: r.txHash };
          answered.add(o.at);
        }
      } else if (r.kind === "pending") {
        for (const o of toSend) {
          reveals[o.at] = { ...o.facts, relayed: r.kind, txHash: r.txHash };
          answered.add(o.at);
        }
      } else {
        console.warn(`[roll/reveal] relay unavailable (${r.reason}); the player's wallet sends ${toSend.length} reveals`);
      }
    }
    const toWallet = open.length - answered.size;
    if (toWallet) console.warn(`[roll/reveal] ${toWallet} of a round's reveals go to the player's wallet`);
  }
  for (const o of open) if (!answered.has(o.at)) reveals[o.at] = { ...o.facts, signature: o.signature };
  return NextResponse.json({ ok: true, reveals });
}
