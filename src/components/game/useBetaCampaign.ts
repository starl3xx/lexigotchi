"use client";
/**
 * Client hook for the Road to Opening Night (Dec 22) testnet beta checklist.
 * Reads `/api/beta/status` with TanStack Query (no wallet signature required to view progress)
 * and posts share / Telegram group completions via `/api/beta/action` using either Farcaster
 * Quick Auth or the player's 30-day SIWE profile session.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  /**
   * The profile session this read was made with (client-side only; the server never sends it), so
   * the hook can tell a checklist read before the wallet signed in from one read after.
   */
  readWith?: string | null;
  /** When this read started, in this hook's order (client-side only): see `isNewer`. */
  seq?: number;
}

export type BetaActionKind = "share_farcaster" | "share_x" | "telegram_group";

/**
 * When each checklist read started, counted for the whole page: the cache is shared by every
 * screen that uses this hook (Today's banner and the checklist sheet), so the count must be too
 * (Bugbot on #604). See `isNewer`.
 */
let readsStarted = 0;
const nextRead = () => ++readsStarted;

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
  // lets step 1 count that account for this profile (decisions.md #133). It is NOT in the query key:
  // a new key would show an empty checklist while its first read is out (Bugbot on #604). Instead
  // each read records the session it was made with (`readWith`), and a read made without the
  // session the wallet has now is read again (the effect below), whenever and wherever it signed in.
  const sessionToken = profile.sessionToken;
  const tokenRef = useRef(sessionToken);
  tokenRef.current = sessionToken;
  const queryKey = useMemo(() => ["betaCampaign", addr, viewer.fid] as const, [addr, viewer.fid]);

  /** One status read. A failed read THROWS, so the checklist on screen keeps the last good read. */
  const readStatus = useCallback(
    async (fresh: boolean, token: string | null): Promise<BetaStatusPayload> => {
      const res = await maybeAuthedFetch(
        `/api/beta/status?address=${encodeURIComponent(addr ?? "")}${fresh ? "&fresh=1" : ""}`,
        token ? { headers: { "x-lexigotchi-session": token } } : undefined,
      );
      const body = res.ok ? ((await res.json().catch(() => null)) as BetaStatusPayload | null) : null;
      if (!body?.ok) throw new Error(`beta status ${res.status}`);
      return { ...body, readWith: token };
    },
    [addr],
  );

  // Reads can land out of order (a slow read, a fresh one, an action's answer). Each takes a number
  // when it STARTS, and goes on screen only if it started after the one shown, so an older answer
  // never replaces a newer checklist or a step just saved, and a failed read changes nothing
  // (Bugbot on #604).
  const isNewer = useCallback(
    (seq: number) => seq > (qc.getQueryData<BetaStatusPayload | null>(queryKey)?.seq ?? 0),
    [qc, queryKey],
  );

  const query = useQuery<BetaStatusPayload | null>({
    queryKey,
    enabled: open && Boolean(addr),
    staleTime: 60_000,
    retry: 1,
    queryFn: async () => {
      if (!addr) return null;
      const seq = nextRead();
      // The session at the moment of the read, never one captured when the query was set up.
      const body = await readStatus(false, tokenRef.current);
      return isNewer(seq) ? { ...body, seq } : (qc.getQueryData<BetaStatusPayload | null>(queryKey) ?? { ...body, seq });
    },
  });

  /** A fresh read with `token`, shown unless a newer one already is; the checklist then on screen, or null when it failed. */
  const refresh = useCallback(
    async (token: string | null = tokenRef.current) => {
      if (!addr || !open) return null;
      const seq = nextRead();
      try {
        const body = await readStatus(true, token);
        if (isNewer(seq)) {
          qc.setQueryData(queryKey, { ...body, seq });
          return body;
        }
        // A read that started later is already on screen: that one is the answer.
        return qc.getQueryData<BetaStatusPayload | null>(queryKey) ?? body;
      } catch {
        return null;
      }
    },
    [addr, open, qc, queryKey, readStatus, isNewer],
  );

  /**
   * Signed in with Farcaster but without this wallet's profile session: one gasless wallet sign-in
   * makes the session, and a fresh read with it follows at once, so step 1 counts. `signing` holds
   * until that read is back, so the step never shows the other hint in between. False when the
   * sign-in was refused or the read failed: the step then still offers the sign-in.
   */
  const [signing, setSigning] = useState(false);
  const signingRef = useRef(false);
  const signInToCount = useCallback(async (): Promise<boolean> => {
    setSigning(true);
    signingRef.current = true;
    try {
      const tok = await profile.ensureToken();
      if (!tok) return false;
      return (await refresh(tok)) !== null;
    } finally {
      signingRef.current = false;
      setSigning(false);
    }
  }, [profile, refresh]);

  // A session that arrived any other way (loaded from storage, or a sign-in in the Profile sheet):
  // the checklist on screen was read without it, so read again now rather than after `staleTime`.
  const readWith = query.data?.readWith ?? null;
  useEffect(() => {
    if (!sessionToken || !query.data || readWith === sessionToken || signingRef.current) return;
    void refresh(sessionToken);
  }, [sessionToken, readWith, query.data, refresh]);

  const recordAction = useCallback(
    async (action: BetaActionKind): Promise<{ ok: boolean; verified?: boolean; error?: string }> => {
      if (!addr) return { ok: false, error: "Connect your wallet first." };
      setActing(action);
      setActionNote(null);
      const seq = nextRead();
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
              if (isNewer(seq)) qc.setQueryData(queryKey, {
                ok: true,
                active: open,
                launchDate: query.data?.launchDate ?? "2026-12-22",
                snapshotIso: query.data?.snapshotIso ?? "2026-12-21T23:59:59Z",
                account: retryBody.account,
                payoutWallet: retryBody.payoutWallet,
                progress: retryBody.progress,
                summary: retryBody.summary,
                persisted: retryBody.persisted,
                readWith: signedTok,
                seq,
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

        if (isNewer(seq)) qc.setQueryData(queryKey, {
          ok: true,
          active: open,
          launchDate: query.data?.launchDate ?? "2026-12-22",
          snapshotIso: query.data?.snapshotIso ?? "2026-12-21T23:59:59Z",
          account: body.account,
          payoutWallet: body.payoutWallet,
          progress: body.progress,
          summary: body.summary,
          persisted: body.persisted,
          readWith: tok ?? null,
          seq,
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
    [addr, open, profile, qc, query.data?.launchDate, query.data?.snapshotIso, queryKey, viewer.fid, isNewer],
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
    /** The checklist on screen was read with this wallet's current profile session. */
    readWithSession: Boolean(sessionToken) && readWith === sessionToken,
    /** Profiles are switched on, so a wallet session can be made at all. */
    canSignIn: profile.enabled,
    signing,
    signInToCount,
  };
}
