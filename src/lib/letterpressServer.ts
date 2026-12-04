/**
 * Server-side Letterpress chain snapshot reader — shared by /api/letterpress/status,
 * /api/letterpress/voucher, and the hourly /api/cron/sets announcement job.
 */
import { getAbiItem, getAddress, isAddress } from "viem";
import { letterpressAbi } from "@/lib/onchain/abis";
import { letterpressAddress, letterpressDeployBlock } from "@/lib/onchain/addresses";
import { getPublicClient } from "@/lib/onchain/reads";
import {
  REFUND_DELAY_SEC,
  buildGrailPool,
  type LetterpressPendingCommit,
  type LetterpressStatus,
} from "@/lib/letterpress";
import { accountWalletsStrict } from "@/lib/db/walletLinks";

const ONE_WORD = 10n ** 18n;

/**
 * Canonical profile key for a wallet: BigInt(canonicalAccountAddress). Shared across all linked
 * wallets. Uses `accountWalletsStrict` so a database outage throws instead of failing open and
 * letting linked wallets split the weekend cap.
 */
export async function letterpressProfileKey(wallet: string): Promise<{ account: string; fid: bigint }> {
  const { account } = await accountWalletsStrict(wallet);
  return { account, fid: BigInt(account) };
}

/**
 * Locate any unrevealed, unrefunded commit owned by `buyer`.
 * Tries the indexed `PressCommitted` log scan first, then falls back to scanning recent commits
 * backwards from `commitCount()` (stopping once all `pendingPresses` open commits are accounted
 * for) if the RPC rejects a wide log range. Throws on RPC failure so callers never fail open and
 * mask an active escrow.
 */
export async function findPendingCommit(
  press: `0x${string}`,
  buyer: `0x${string}`,
  pendingPresses: number,
): Promise<LetterpressPendingCommit | null> {
  if (pendingPresses <= 0) return null;
  const client = getPublicClient();
  const normalized = getAddress(buyer);

  try {
    const logs = await client.getLogs({
      address: press,
      event: getAbiItem({ abi: letterpressAbi, name: "PressCommitted" }),
      args: { buyer: normalized },
      fromBlock: letterpressDeployBlock(),
      toBlock: "latest",
    });
    for (let i = logs.length - 1; i >= 0; i--) {
      const cid = logs[i]?.args.commitId;
      if (cid === undefined) continue;
      const c = await client.readContract({
        address: press,
        abi: letterpressAbi,
        functionName: "getCommit",
        args: [cid],
      });
      if (!c.revealed && !c.refunded) {
        const committedAt = Number(c.committedAt);
        return {
          commitId: cid.toString(),
          committedAt,
          canRecoverAt: committedAt + REFUND_DELAY_SEC,
        };
      }
    }
    return null;
  } catch {
    // Fallback when RPC rejects wide `getLogs` block range: scan commits backwards via `getCommit`.
    const total = await client.readContract({
      address: press,
      abi: letterpressAbi,
      functionName: "commitCount",
    });
    let openSeen = 0;
    for (let id = total; id > 0n; id--) {
      const cid = id - 1n;
      const c = await client.readContract({
        address: press,
        abi: letterpressAbi,
        functionName: "getCommit",
        args: [cid],
      });
      if (!c.revealed && !c.refunded) {
        if (c.buyer.toLowerCase() === normalized.toLowerCase()) {
          const committedAt = Number(c.committedAt);
          return {
            commitId: cid.toString(),
            committedAt,
            canRecoverAt: committedAt + REFUND_DELAY_SEC,
          };
        }
        openSeen += 1;
        if (openSeen >= pendingPresses) break;
      }
    }
    return null;
  }
}

/** Read live Letterpress on-chain state, optionally including a player's per-window usage. */
export async function readLetterpressStatus(wallet?: string | null): Promise<LetterpressStatus> {
  const press = letterpressAddress();
  if (!press) {
    const { pool, totalLeft } = buildGrailPool([], []);
    return {
      deployed: false,
      paused: false,
      window: { open: false, windowId: 0, opensAt: 0, closesAt: 0 },
      maxPerProfile: 2,
      used: 0,
      windowCap: 0,
      windowCount: 0,
      priceWei: "0",
      priceWord: 0,
      pendingPresses: 0,
      remainingPool: totalLeft,
      pool,
    };
  }

  const client = getPublicClient();
  const [win, counts, priceWei, maxPerProfile, windowCap, paused] = await Promise.all([
    client.readContract({ address: press, abi: letterpressAbi, functionName: "windowState" }),
    client.readContract({ address: press, abi: letterpressAbi, functionName: "poolCounts" }),
    client.readContract({ address: press, abi: letterpressAbi, functionName: "pressPrice" }),
    client.readContract({ address: press, abi: letterpressAbi, functionName: "maxPerProfile" }),
    client.readContract({ address: press, abi: letterpressAbi, functionName: "windowCap" }),
    client.readContract({ address: press, abi: letterpressAbi, functionName: "paused" }),
  ]);

  const [open, winIdRaw, opensAtRaw, closesAtRaw] = win;
  const windowId = Number(winIdRaw);
  const opensAt = Number(opensAtRaw);
  const closesAt = Number(closesAtRaw);
  const [capsRaw, mintedRaw, pendingRaw] = counts;
  const caps = capsRaw.map(Number);
  const minted = mintedRaw.map(Number);
  const pendingPresses = Number(pendingRaw);
  const { pool, totalLeft } = buildGrailPool(caps, minted);

  let used = 0;
  let windowCount = 0;
  if (windowId > 0) {
    const reads: Promise<unknown>[] = [
      client.readContract({ address: press, abi: letterpressAbi, functionName: "windowCount", args: [windowId] }),
    ];
    if (wallet && isAddress(wallet)) {
      const { fid } = await letterpressProfileKey(wallet);
      reads.push(
        client.readContract({ address: press, abi: letterpressAbi, functionName: "windowUsed", args: [windowId, fid] }),
      );
    }
    const res = await Promise.all(reads);
    windowCount = Number(res[0] ?? 0);
    if (res.length > 1) used = Number(res[1] ?? 0);
  }

  const pendingCommit =
    pendingPresses > 0 && wallet && isAddress(wallet)
      ? await findPendingCommit(press, getAddress(wallet), pendingPresses)
      : null;

  return {
    deployed: true,
    paused: Boolean(paused),
    window: { open: Boolean(open), windowId, opensAt, closesAt },
    maxPerProfile: Number(maxPerProfile),
    used,
    windowCap: Number(windowCap),
    windowCount,
    priceWei: priceWei.toString(),
    priceWord: Number(priceWei / ONE_WORD),
    pendingPresses,
    remainingPool: Math.max(0, totalLeft - pendingPresses),
    pool,
    pendingCommit,
  };
}
