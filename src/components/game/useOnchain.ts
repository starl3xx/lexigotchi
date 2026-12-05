"use client";
/**
 * The game's connection to the chain: wallet state, live reads, and the one send path.
 *
 * Sends go through `sendCallsAttributed` with the connector's raw EIP-1193 provider, never wagmi's
 * write hooks — those would omit the ERC-8021 builder suffix and silently forfeit Base builder
 * rewards (the transaction still succeeds, which is what makes it easy to miss).
 *
 * Reads are react-query so the UI gets caching, refetch-on-focus, and a single invalidation point
 * after a send. Params are shared across players and move rarely; player state is per-wallet and
 * moves constantly, so they're separate queries with different staleness.
 */
import { useCallback, useMemo } from "react";
import { useAccount, useConnect } from "wagmi";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { sendCallsAttributed, type Call, type Eip1193Provider, type SendResult } from "@/lib/onchain/sendCalls";
import { readGameParams, readPlayerState, type GameParams, type PlayerState } from "@/lib/onchain/reads";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";

/**
 * Params are global and only move on a repeg, which can now come every five minutes (decisions.md
 * #78): re-read them each minute, so what a price says follows the chain within a minute.
 */
const PARAMS_STALE_MS = 60_000;
/** Player state changes with every action; keep it tight so buttons don't lie. */
const PLAYER_STALE_MS = 5_000;
/** Staggered re-reads after a write, to outlast RPC read-after-write lag (see send()). */
export const REFRESH_RETRIES = [2_000, 6_000];

export interface OnchainState {
  address?: `0x${string}`;
  isConnected: boolean;
  /** True when the suite has addresses on this network — the gate for showing on-chain UI at all. */
  deployed: boolean;
  isTestnet: boolean;
  networkName: string;
  params?: GameParams;
  player?: PlayerState;
  loading: boolean;
  error?: string;
  connect: () => void;
  /** Send a batch through the attributed chokepoint, then refresh reads. */
  send: (calls: Call[], opts?: { sponsored?: boolean }) => Promise<SendResult>;
  refresh: () => Promise<void>;
}

export function useOnchain(): OnchainState {
  const { address, isConnected, connector } = useAccount();
  const { connect, connectors } = useConnect();
  const qc = useQueryClient();
  const deployed = useMemo(() => isSuiteDeployed(), []);

  const paramsQ = useQuery({
    queryKey: ["gameParams", NETWORK.id],
    queryFn: readGameParams,
    enabled: deployed,
    staleTime: PARAMS_STALE_MS,
    refetchInterval: PARAMS_STALE_MS,
  });

  const playerQ = useQuery({
    queryKey: ["playerState", NETWORK.id, address],
    queryFn: () => readPlayerState(address as `0x${string}`),
    enabled: deployed && !!address,
    staleTime: PLAYER_STALE_MS,
  });

  const refresh = useCallback(async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["gameParams", NETWORK.id] }),
      qc.invalidateQueries({ queryKey: ["playerState", NETWORK.id, address] }),
    ]);
  }, [qc, address]);

  const send = useCallback(
    async (calls: Call[], opts?: { sponsored?: boolean }) => {
      if (!address) throw new Error("Connect a wallet first.");
      if (!connector?.getProvider) throw new Error("This connector exposes no EIP-1193 provider.");
      const provider = (await connector.getProvider()) as Eip1193Provider;
      const result = await sendCallsAttributed(provider, address, calls, { sponsored: opts?.sponsored === true });
      // The batch is not atomic, so an approval can land while the action fails. Never trust the
      // intended end state — re-read it.
      //
      // Read-after-write on a public RPC is NOT consistent: a read issued the instant a transaction
      // mines routinely hits a node that hasn't caught up, returning pre-transaction state. This bit
      // three separate verifications during the Sepolia rehearsal — balances that "didn't change",
      // logs that "weren't there", a commit that "didn't exist" — every one of them a stale read of
      // a change that had in fact landed. Refreshing once here would show the player their old bag
      // and look exactly like a failed action.
      await refresh();
      for (const delay of REFRESH_RETRIES) {
        setTimeout(() => void refresh(), delay);
      }
      return result;
    },
    [address, connector, refresh],
  );

  const doConnect = useCallback(() => {
    // The mini-app connector is first in the config and auto-connects inside a Farcaster client;
    // this is the explicit fallback for the web.
    const target = connectors[0];
    if (target) connect({ connector: target });
  }, [connect, connectors]);

  const errorMessage = (paramsQ.error as Error | null)?.message ?? (playerQ.error as Error | null)?.message;
  const loading = paramsQ.isLoading || playerQ.isLoading;

  return useMemo<OnchainState>(
    () => ({
      address,
      isConnected,
      deployed,
      isTestnet: NETWORK.isTestnet,
      networkName: NETWORK.name,
      params: paramsQ.data,
      player: playerQ.data,
      loading,
      error: errorMessage,
      connect: doConnect,
      send,
      refresh,
    }),
    [address, isConnected, deployed, paramsQ.data, playerQ.data, loading, errorMessage, doConnect, send, refresh],
  );
}
