/**
 * Commits the relayer sends no more (the fourteenth audit pass, `relayer-gas-drain`).
 *
 * A reveal mints to the player, which calls a holder contract's ERC-1155 hook, and a contract can
 * refuse what it is sent. Then every reveal of that commit reverts, the commit stays open, and the
 * relayer paid for each request to finish it. The relayer screens each reveal alone before it sends
 * (lib/onchain/relayer.ts), so a reveal that fails in that check is never broadcast. A hook can still
 * act one way in the check and another on chain. So a reveal that WAS broadcast and failed, while its
 * commit stayed open, is struck here, and from then on the route hands that commit's signature to the
 * player's wallet, which pays for its own send.
 *
 * Keyed by contract and commit (each contract counts its own commits, and a redeploy restarts them).
 * Shared through Upstash Redis for 30 days; each serverless instance also keeps its own. A read that
 * fails relays as before (deliberate, the reverse of "unknown is not no"): the reveal is still
 * screened and its gas capped, so the worst case is one more capped send, never an honest player's
 * reveal pushed to their wallet because Redis was slow.
 */
import { getRedis } from "@/lib/redis";

const TTL_SECONDS = 30 * 24 * 60 * 60;
const struck = new Set<string>();

const keyOf = (contract: string, commitId: bigint) => `relay:skip:${contract.toLowerCase()}:${commitId}`;

/** True when this commit's relayed reveal already failed on chain: hand it to the wallet. */
export async function relaySkipped(contract: string, commitId: bigint): Promise<boolean> {
  const key = keyOf(contract, commitId);
  if (struck.has(key)) return true;
  const redis = getRedis();
  if (!redis) return false;
  try {
    return (await redis.exists(key)) > 0;
  } catch {
    return false;
  }
}

/** Never relay this commit again: its reveal was broadcast, failed, and the commit is still open. */
export async function skipRelay(contract: string, commitId: bigint): Promise<void> {
  const key = keyOf(contract, commitId);
  struck.add(key);
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.set(key, 1, { ex: TTL_SECONDS });
  } catch {
    /* this instance still remembers it */
  }
}
