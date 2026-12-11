"use client";
/**
 * Client hook for the Road to Opening Night (Dec 22) testnet beta checklist.
 * Reads `/api/beta/status` with TanStack Query (no wallet signature required to view progress)
 * and posts share / Telegram group completions via `/api/beta/action` using either Farcaster
 * Quick Auth or the player's 30-day SIWE profile session.
 */
import { useCallback, useMemo, useState } from "react";
import { useAccount } from "wagmi";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isBetaCampaignOpen, type BetaProgressRecord, type BetaSummary } from "@/lib/betaCampaign";
import { maybeAuthedFetch } from "./campaignClient";
import { useProfile } from "./useProfile";
import { useViewer } from "./useViewer";

export interface BetaStatusPayload {
  ok: true;
  active: boolean;
  launchDate: string;
  snapshotIso: string;
  account: string;
  payoutWallet: string;
  progress: BetaProgressRecord;
  summary: BetaSummary;
  persisted: boolean;
}

export type BetaActionKind = "share_farcaster" | "share_x" | "telegram_group";

export function useBetaCampaign() {
  const { address } = useAccount();
  const addr = address?.toLowerCase() ?? null;
  const viewer = useViewer();
  const profile = useProfile();
  const qc = useQueryClient();
  const open = isBetaCampaignOpen();
  const [acting, setActing] = useState<BetaActionKind | null>(null);
  const [actionNote, setActionNote] = useState<string | null>(null);

  // The wallet's profile session rides with every status read: with a Farcaster sign-in, it is what
  // lets step 1 count that account for this profile (the free letters' rule; the owner, 2026-12-11).
  const sessionToken = profile.sessionToken;
  const statusInit = useMemo<RequestInit | undefined>(
    () => (sessionToken ? { headers: { "x-lexigotchi-session": sessionToken } } : undefined),
    [sessionToken],
  );
  const queryKey = useMemo(() => ["betaCampaign", addr, viewer.fid, Boolean(sessionToken)] as const, [addr, viewer.fid, sessionToken]);

  const query = useQuery<BetaStatusPayload | null>({
    queryKey,
    enabled: open && Boolean(addr),
    staleTime: 60_000,
    queryFn: async () => {
      if (!addr) return null;
      const res = await maybeAuthedFetch(`/api/beta/status?address=${encodeURIComponent(addr)}`, statusInit);
      if (!res.ok) return null;
      const body = (await res.json().catch(() => null)) as BetaStatusPayload | null;
      return body?.ok ? body : null;
    },
  });

  const refresh = useCallback(async () => {
    if (!addr || !open) return null;
    const res = await maybeAuthedFetch(`/api/beta/status?address=${encodeURIComponent(addr)}&fresh=1`, statusInit);
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as BetaStatusPayload | null;
    if (body?.ok) {
      qc.setQueryData(queryKey, body);
      return body;
    }
    return null;
  }, [addr, open, qc, queryKey, statusInit]);

  /**
   * Signed in with Farcaster but without this wallet's profile session: one gasless wallet sign-in
   * makes the session, and the status read that follows carries both, so step 1 counts.
   */
  const [signing, setSigning] = useState(false);
  const signInToCount = useCallback(async (): Promise<boolean> => {
    setSigning(true);
    try {
      return Boolean(await profile.ensureToken());
    } finally {
      setSigning(false);
    }
  }, [profile]);

  const recordAction = useCallback(
    async (action: BetaActionKind): Promise<{ ok: boolean; verified?: boolean; error?: string }> => {
      if (!addr) return { ok: false, error: "Connect your wallet first." };
      setActing(action);
      setActionNote(null);
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        // Prefer an existing 30-day wallet profile session; otherwise rely on Farcaster Quick Auth
        // (automatically attached by maybeAuthedFetch) or prompt one gasless wallet sign-in.
        let tok = profile.sessionToken;
        if (!tok && !viewer.fid) {
          tok = await profile.ensureToken();
          if (!tok) {
            const msg = "Sign the one-time profile check in your wallet to save this step.";
            setActionNote(msg);
            return { ok: false, error: msg };
          }
        }
        if (tok) headers["x-lexigotchi-session"] = tok;

        const res = await maybeAuthedFetch("/api/beta/action", {
          method: "POST",
          headers,
          body: JSON.stringify({ action, address: addr }),
        });
        const body = (await res.json().catch(() => null)) as
          | (BetaStatusPayload & { verified?: boolean })
          | { ok: false; error?: string }
          | null;

        if (res.status === 401 && !tok) {
          // Farcaster FID didn't match this wallet yet — fall back to a wallet profile session.
          const signedTok = await profile.ensureToken();
          if (signedTok) {
            const retry = await maybeAuthedFetch("/api/beta/action", {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-lexigotchi-session": signedTok },
              body: JSON.stringify({ action, address: addr }),
            });
            const retryBody = (await retry.json().catch(() => null)) as
              | (BetaStatusPayload & { verified?: boolean })
              | { ok: false; error?: string }
              | null;
            if (retry.ok && retryBody?.ok) {
              qc.setQueryData(queryKey, {
                ok: true,
                active: open,
                launchDate: query.data?.launchDate ?? "2026-12-22",
                snapshotIso: query.data?.snapshotIso ?? "2026-12-21T23:59:59Z",
                account: retryBody.account,
                payoutWallet: retryBody.payoutWallet,
                progress: retryBody.progress,
                summary: retryBody.summary,
                persisted: retryBody.persisted,
              });
              return { ok: true, verified: retryBody.verified };
            }
          }
        }

        if (!res.ok || !body?.ok) {
          const errCode = body && "error" in body ? body.error : "unavailable";
          const msg =
            errCode === "campaign_closed"
              ? "The beta snapshot window has closed."
              : errCode === "rate_limited"
                ? "Too many tries. Wait a moment and try again."
                : "Couldn’t save that step yet. Try again.";
          setActionNote(msg);
          return { ok: false, error: msg };
        }

        qc.setQueryData(queryKey, {
          ok: true,
          active: open,
          launchDate: query.data?.launchDate ?? "2026-12-22",
          snapshotIso: query.data?.snapshotIso ?? "2026-12-21T23:59:59Z",
          account: body.account,
          payoutWallet: body.payoutWallet,
          progress: body.progress,
          summary: body.summary,
          persisted: body.persisted,
        });

        if (action === "share_farcaster" && body.verified === false) {
          setActionNote("Cast posted! Farcaster can take a few seconds to index it. Tap Verify cast in a moment.");
        }
        return { ok: true, verified: body.verified };
      } catch {
        const msg = "Couldn’t reach the server. Try again.";
        setActionNote(msg);
        return { ok: false, error: msg };
      } finally {
        setActing(null);
      }
    },
    [addr, open, profile, qc, query.data?.launchDate, query.data?.snapshotIso, queryKey, viewer.fid],
  );

  return {
    open,
    connected: Boolean(addr),
    data: query.data ?? null,
    loading: query.isLoading,
    fetching: query.isFetching,
    acting,
    actionNote,
    setActionNote,
    refresh,
    recordAction,
    /** This wallet has a profile session (sent with every status read). */
    hasSession: Boolean(sessionToken),
    /** Profiles are switched on, so a wallet session can be made at all. */
    canSignIn: profile.enabled,
    signing,
    signInToCount,
  };
}
