"use client";
/**
 * Live weekend Letterpress status & press execution hook.
 *
 * - Reads `/api/letterpress/status?wallet=...` when `letterpressAddress()` is configured on this
 *   network; returns `deployed: false` with zero network traffic before deploy or in tests.
 * - Executes `commitPress` (batched with ERC-1155 + exact $WORD approval via `sendCallsAttributed`)
 *   and requests server auto-reveal (`/api/letterpress/reveal` with `{ relay: true }`), falling
 *   back to a wallet `revealPress` call if the relayer is unavailable.
 */
import { useCallback, useState } from "react";
import { useAccount } from "wagmi";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { decodeEventLog } from "viem";
import { NETWORK } from "@/lib/onchain/network";
import { addressOf, letterpressAddress, wordTokenAddress } from "@/lib/onchain/addresses";
import { erc1155ApprovalAbi, erc20Abi, letterpressAbi } from "@/lib/onchain/abis";
import { getPublicClient } from "@/lib/onchain/reads";
import { letterpressCommitCalls, letterpressRecoverCalls, letterpressRevealCalls } from "@/lib/onchain/actions";
import { sendCallsAttributed, type Eip1193Provider } from "@/lib/onchain/sendCalls";
import { buildGrailPool, type LetterpressStatus } from "@/lib/letterpress";
import { REFRESH_RETRIES } from "./useOnchain";

const PRELAUNCH_STATUS: LetterpressStatus = (() => {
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
})();

export function useLetterpressStatus() {
  const { address } = useAccount();
  const deployedAddr = letterpressAddress();

  const q = useQuery<LetterpressStatus>({
    queryKey: ["letterpressStatus", NETWORK.id, address?.toLowerCase() ?? "anon"],
    queryFn: async () => {
      const qs = address ? `?wallet=${encodeURIComponent(address)}` : "";
      const res = await fetch(`/api/letterpress/status${qs}`, { cache: "no-store" });
      const data = await res.json();
      if (!data?.ok) throw new Error(data?.error ?? "unread");
      return data as LetterpressStatus;
    },
    enabled: Boolean(deployedAddr),
    staleTime: 20_000,
    refetchInterval: 60_000,
  });

  return {
    status: deployedAddr ? (q.data ?? null) : PRELAUNCH_STATUS,
    deployed: Boolean(deployedAddr),
    loading: Boolean(deployedAddr) && q.isLoading && !q.data,
    error: q.isError,
    refetch: q.refetch,
  };
}

export type PressPhase = "idle" | "voucher" | "signing" | "pressing" | "done";

export interface PressResult {
  ok: boolean;
  mintIndex?: number;
  error?: string;
}

export function useLetterpressPress() {
  const { address, connector } = useAccount();
  const qc = useQueryClient();
  const [phase, setPhase] = useState<PressPhase>("idle");

  const invalidateAll = useCallback(async () => {
    const run = () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ["letterpressStatus", NETWORK.id] }),
        qc.invalidateQueries({ queryKey: ["playerState", NETWORK.id] }),
        qc.invalidateQueries({ queryKey: ["ownedWords", NETWORK.id] }),
        qc.invalidateQueries({ queryKey: ["linkedLetters", NETWORK.id] }),
      ]);
    await run();
    for (const delay of REFRESH_RETRIES) {
      setTimeout(() => void run(), delay);
    }
  }, [qc]);

  /** Poll `getCommit(commitId)` until `predicate` holds onchain, returning whether it confirmed. */
  const waitForCommitState = useCallback(
    async (
      pressAddr: `0x${string}`,
      commitId: bigint,
      predicate: (c: { revealed: boolean; refunded: boolean }) => boolean,
    ): Promise<boolean> => {
      const pub = getPublicClient();
      for (let attempt = 0; attempt < 10; attempt++) {
        const c = await pub
          .readContract({
            address: pressAddr,
            abi: letterpressAbi,
            functionName: "getCommit",
            args: [commitId],
          })
          .catch(() => null);
        if (c && predicate(c)) return true;
        if (attempt < 9) await new Promise((r) => setTimeout(r, 1_500));
      }
      return false;
    },
    [],
  );

  /** Settle an already-committed press via server auto-reveal, falling back to wallet reveal with onchain confirmation. */
  const finishCommit = useCallback(
    async (pressAddr: `0x${string}`, commitId: bigint, provider: Eip1193Provider, buyer: `0x${string}`): Promise<PressResult> => {
      const pub = getPublicClient();
      type RevealPayload = {
        ok?: boolean;
        relayed?: string;
        mintIndex?: number;
        signature?: `0x${string}`;
        error?: string;
      };
      let revealed: RevealPayload | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const rRes = await fetch("/api/letterpress/reveal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ commitId: commitId.toString(), relay: true }),
        });
        revealed = (await rRes.json().catch(() => null)) as RevealPayload | null;
        if (revealed?.error === "reveal_pending" && attempt < 2) {
          await new Promise((r) => setTimeout(r, 2_000));
          continue;
        }
        break;
      }

      // Case A: server relayer mined (or confirmed already mined) with the minted Grail index
      if (
        revealed?.ok &&
        (revealed.relayed === "mined" || revealed.relayed === "already") &&
        typeof revealed.mintIndex === "number"
      ) {
        await invalidateAll();
        setPhase("done");
        return { ok: true, mintIndex: revealed.mintIndex };
      }

      // Case B: fallback — relayer was unavailable and returned a signature for wallet reveal.
      // Only celebrate once `getCommit(commitId).revealed` is confirmed true onchain (covers both
      // EOA `sendTransaction` and smart-wallet `wallet_sendCalls` batches).
      if (revealed?.ok && !revealed.relayed && revealed.signature && typeof revealed.mintIndex === "number") {
        const revCalls = letterpressRevealCalls(pressAddr, commitId, revealed.mintIndex, revealed.signature);
        const revSent = await sendCallsAttributed(provider, buyer, revCalls, { sponsored: false });
        if (revSent.via === "sendTransaction" && revSent.hashes.length > 0) {
          const revHash = revSent.hashes[revSent.hashes.length - 1] as `0x${string}`;
          const revReceipt = await pub.waitForTransactionReceipt({ hash: revHash, timeout: 30_000 }).catch(() => null);
          if (revReceipt && revReceipt.status !== "success") {
            await invalidateAll();
            setPhase("idle");
            return { ok: false, error: "Reveal didn’t land onchain. Tap Finish press to try again." };
          }
        }
        const confirmed = await waitForCommitState(pressAddr, commitId, (c) => c.revealed);
        if (!confirmed) {
          await invalidateAll();
          setPhase("idle");
          return { ok: false, error: "Reveal sent, still confirming onchain. Tap Finish press in a moment." };
        }
        await invalidateAll();
        setPhase("done");
        return { ok: true, mintIndex: revealed.mintIndex };
      }

      // Case C: reveal already landed onchain, but log read couldn't resolve the index yet
      if (revealed?.ok && revealed.relayed === "already") {
        await invalidateAll();
        setPhase("idle");
        return { ok: false, error: "Press finished onchain. Check your Collection for your new Grail letter." };
      }

      // Any pending, reverted, or failed reveal must never report success
      await invalidateAll();
      setPhase("idle");
      if (revealed?.error === "reveal_pending") {
        return { ok: false, error: "Press committed, reveal is still confirming. Tap Finish press in a moment." };
      }
      return { ok: false, error: "Press committed, reveal didn’t finish yet. Tap Finish press to retry." };
    },
    [invalidateAll, waitForCommitState],
  );

  const press = useCallback(
    async (burnIndexes: readonly [number, number, number, number, number]): Promise<PressResult> => {
      const pressAddr = letterpressAddress();
      if (!pressAddr) return { ok: false, error: "Letterpress is not live on this network yet." };
      if (!address || !connector?.getProvider) return { ok: false, error: "Connect a wallet first." };

      setPhase("voucher");
      try {
        // 1. Request single-use profile voucher
        const vRes = await fetch("/api/letterpress/voucher", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wallet: address }),
        });
        const voucher = (await vRes.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          fid?: string;
          deadline?: string;
          priceWei?: string;
          signature?: `0x${string}`;
        } | null;
        if (!voucher?.ok || !voucher.fid || !voucher.deadline || !voucher.priceWei || !voucher.signature) {
          const msg =
            voucher?.error === "pending_commit"
              ? "You already have an unfinished press waiting. Tap Finish press first."
              : voucher?.error === "window_closed"
              ? "This weekend’s Letterpress window is closed."
              : voucher?.error === "allowance_used"
                ? "You’ve used all your presses for this weekend."
                : voucher?.error === "window_sold_out"
                  ? "This weekend’s press batch is full."
                  : voucher?.error === "pool_empty"
                    ? "The Grail reserve is empty."
                    : "Couldn’t start your press just now. Try again in a moment.";
          setPhase("idle");
          return { ok: false, error: msg };
        }

        // 2. Read live approvals and build attributed commit batch
        const pub = getPublicClient();
        const lettersAddr = addressOf("letters");
        const [wordAllowance, lettersApproved, countBefore] = await Promise.all([
          pub.readContract({
            address: wordTokenAddress(),
            abi: erc20Abi,
            functionName: "allowance",
            args: [address, pressAddr],
          }),
          pub.readContract({
            address: lettersAddr,
            abi: erc1155ApprovalAbi,
            functionName: "isApprovedForAll",
            args: [address, pressAddr],
          }),
          pub.readContract({
            address: pressAddr,
            abi: letterpressAbi,
            functionName: "commitCount",
          }),
        ]);

        const calls = letterpressCommitCalls({
          letterpress: pressAddr,
          burnIndexes,
          fid: BigInt(voucher.fid),
          deadline: BigInt(voucher.deadline),
          signature: voucher.signature,
          priceWei: BigInt(voucher.priceWei),
          wordAllowance,
          lettersApproved,
        });

        setPhase("signing");
        const provider = (await connector.getProvider()) as Eip1193Provider;
        const sent = await sendCallsAttributed(provider, address, calls, { sponsored: false });

        // 3. Locate commitId from PressCommitted event (or scan newest commits from countBefore)
        setPhase("pressing");
        let commitId: bigint | null = null;
        const commitHash =
          sent.via === "sendTransaction" && sent.hashes.length > 0
            ? (sent.hashes[sent.hashes.length - 1] as `0x${string}`)
            : null;
        const receipt = commitHash
          ? await pub.waitForTransactionReceipt({ hash: commitHash, timeout: 30_000 }).catch(() => null)
          : null;
        if (receipt) {
          for (const log of receipt.logs) {
            if (log.address.toLowerCase() !== pressAddr.toLowerCase()) continue;
            try {
              const ev = decodeEventLog({ abi: letterpressAbi, data: log.data, topics: log.topics });
              if (ev.eventName === "PressCommitted") {
                commitId = BigInt((ev.args as { commitId: bigint }).commitId);
                break;
              }
            } catch {
              /* ignore unrelated event */
            }
          }
        }
        if (commitId === null) {
          // Smart wallet batch id without direct txHash: poll commitCount for our new commit.
          for (let attempt = 0; attempt < 10 && commitId === null; attempt++) {
            const countNow = await pub.readContract({
              address: pressAddr,
              abi: letterpressAbi,
              functionName: "commitCount",
            });
            for (let id = countNow - 1n; id >= countBefore; id--) {
              const c = await pub.readContract({
                address: pressAddr,
                abi: letterpressAbi,
                functionName: "getCommit",
                args: [id],
              });
              if (c.buyer.toLowerCase() === address.toLowerCase() && !c.revealed && !c.refunded) {
                commitId = id;
                break;
              }
              if (id === 0n) break;
            }
            if (commitId === null) await new Promise((r) => setTimeout(r, 1_500));
          }
        }
        if (commitId === null) {
          await invalidateAll();
          setPhase("idle");
          return { ok: false, error: "Press sent, still confirming onchain. Once it lands, tap Finish press." };
        }

        // 4. Ask server to draw and auto-relay revealPress (or finish via wallet with onchain confirm)
        return await finishCommit(pressAddr, commitId, provider, address);
      } catch (err) {
        const msg = String((err as { shortMessage?: string; message?: string })?.shortMessage ?? (err as Error)?.message ?? "");
        setPhase("idle");
        if (/reject|denied|cancel/i.test(msg)) return { ok: false, error: "Press cancelled." };
        if (/PriceAboveMax/i.test(msg)) return { ok: false, error: "The $WORD price just moved up. Try pressing again." };
        return { ok: false, error: "Couldn’t complete the press. Try again in a moment." };
      }
    },
    [address, connector, finishCommit, invalidateAll],
  );

  const resumeReveal = useCallback(
    async (commitIdStr: string): Promise<PressResult> => {
      const pressAddr = letterpressAddress();
      if (!pressAddr) return { ok: false, error: "Letterpress is not live on this network yet." };
      if (!address || !connector?.getProvider) return { ok: false, error: "Connect a wallet first." };
      setPhase("pressing");
      try {
        const provider = (await connector.getProvider()) as Eip1193Provider;
        return await finishCommit(pressAddr, BigInt(commitIdStr), provider, address);
      } catch (err) {
        const msg = String((err as { shortMessage?: string; message?: string })?.shortMessage ?? (err as Error)?.message ?? "");
        setPhase("idle");
        if (/reject|denied|cancel/i.test(msg)) return { ok: false, error: "Reveal cancelled." };
        return { ok: false, error: "Couldn’t finish your press yet. Try again in a moment." };
      }
    },
    [address, connector, finishCommit],
  );

  const recoverPress = useCallback(
    async (commitIdStr: string): Promise<{ ok: boolean; error?: string }> => {
      const pressAddr = letterpressAddress();
      if (!pressAddr) return { ok: false, error: "Letterpress is not live on this network yet." };
      if (!address || !connector?.getProvider) return { ok: false, error: "Connect a wallet first." };
      setPhase("signing");
      try {
        const commitId = BigInt(commitIdStr);
        const provider = (await connector.getProvider()) as Eip1193Provider;
        const calls = letterpressRecoverCalls(pressAddr, commitId);
        const sent = await sendCallsAttributed(provider, address, calls, { sponsored: false });
        setPhase("pressing");
        if (sent.via === "sendTransaction" && sent.hashes.length > 0) {
          const hash = sent.hashes[sent.hashes.length - 1] as `0x${string}`;
          const receipt = await getPublicClient()
            .waitForTransactionReceipt({ hash, timeout: 30_000 })
            .catch(() => null);
          if (receipt && receipt.status !== "success") {
            await invalidateAll();
            setPhase("idle");
            return { ok: false, error: "Couldn’t return your 5 letters onchain. Try again in a moment." };
          }
        }
        const confirmed = await waitForCommitState(pressAddr, commitId, (c) => c.refunded);
        await invalidateAll();
        setPhase("idle");
        if (!confirmed) {
          return { ok: false, error: "Recovery sent, still confirming onchain. Check back in a moment." };
        }
        return { ok: true };
      } catch (err) {
        const msg = String((err as { shortMessage?: string; message?: string })?.shortMessage ?? (err as Error)?.message ?? "");
        setPhase("idle");
        if (/reject|denied|cancel/i.test(msg)) return { ok: false, error: "Recovery cancelled." };
        if (/RefundTooSoon/i.test(msg)) return { ok: false, error: "Escrowed letters unlock 1 hour after pressing." };
        return { ok: false, error: "Couldn’t return your 5 letters yet. Try again in a moment." };
      }
    },
    [address, connector, invalidateAll, waitForCommitState],
  );

  return { press, resumeReveal, recoverPress, phase, resetPhase: () => setPhase("idle") };
}
