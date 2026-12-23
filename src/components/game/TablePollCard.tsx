"use client";
/**
 * In-app Player Polls card for Today (OSRS-style community votes).
 * Renders nothing when no poll is open or recently closed (< 48h), or in practice mode.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle } from "./ui/icons";
import { Button, Card, Pill } from "./primitives";
import { useGame } from "./state";
import { useProfile } from "./useProfile";
import { maybeAuthedFetch } from "./campaignClient";
import { formatPollTimeLeft, type PublicPoll } from "@/lib/polls";

const SESSION_HEADER = "x-lexigotchi-session";

interface PollsResponse {
  ok: true;
  tableReady: boolean;
  polls: PublicPoll[];
}

export function TablePollCard() {
  const g = useGame();
  const { state } = g;
  const profile = useProfile();
  const qc = useQueryClient();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ pollId: number; kind: "verify" | "error"; text: string } | null>(null);

  const queryKey = ["tablePolls", profile.address ?? "anon", profile.sessionToken ? "signed" : "plain"] as const;

  const q = useQuery({
    queryKey,
    enabled: state.chainBacked,
    staleTime: 60_000,
    refetchInterval: 120_000,
    queryFn: async (): Promise<PublicPoll[]> => {
      const headers: Record<string, string> = profile.sessionToken ? { [SESSION_HEADER]: profile.sessionToken } : {};
      const res = await maybeAuthedFetch("/api/polls", { cache: "no-store", headers });
      if (!res.ok) return [];
      const body = (await res.json().catch(() => null)) as PollsResponse | null;
      return body?.ok && Array.isArray(body.polls) ? body.polls : [];
    },
  });

  if (!state.chainBacked || !q.data || q.data.length === 0) return null;

  const castVote = async (poll: PublicPoll, optionIdx: number) => {
    if (!poll.open) return;
    if (poll.myVote === optionIdx) return;
    const key = `${poll.id}:${optionIdx}`;
    setBusyKey(key);
    setNotice(null);

    const submit = async (token: string | null) => {
      const headers: Record<string, string> = {
        "content-type": "application/json",
        ...(token ? { [SESSION_HEADER]: token } : {}),
      };
      const res = await maybeAuthedFetch(`/api/polls/${poll.id}/vote`, {
        method: "POST",
        cache: "no-store",
        headers,
        body: JSON.stringify({ optionIdx, wallet: profile.address ?? undefined }),
      });
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        poll?: PublicPoll;
        error?: string;
        message?: string;
      } | null;
      return { status: res.status, body };
    };

    try {
      let token = profile.sessionToken;
      let res = await submit(token);

      // If no Quick Auth / session was accepted yet and a wallet is connected, prompt 1 free wallet sign-in.
      if (res.status === 401 && res.body?.error === "sign_in_required" && profile.address) {
        if (token) profile.signOut();
        token = await profile.ensureToken();
        if (!token) {
          setNotice({ pollId: poll.id, kind: "error", text: "Sign in with your wallet to cast your vote." });
          return;
        }
        res = await submit(token);
      }

      if (res.status === 403 && res.body?.error === "verification_required") {
        setNotice({
          pollId: poll.id,
          kind: "verify",
          text: "Voting is 1 vote per verified profile. Link Farcaster, an X account older than 90 days, or Coinbase Verified in Profile.",
        });
        return;
      }

      if (!res.body?.ok || !res.body.poll) {
        const msg =
          res.body?.error === "poll_closed"
            ? "This poll just closed."
            : res.body?.error === "sign_in_required"
              ? "Connect a wallet to vote."
              : res.body?.error === "rate_limited"
                ? "Too many tries. Wait a minute and try again."
                : "Couldn’t save your vote. Try again.";
        setNotice({ pollId: poll.id, kind: "error", text: msg });
        if (res.body?.error === "poll_closed") void qc.invalidateQueries({ queryKey: ["tablePolls"] });
        return;
      }

      const updated = res.body.poll;
      qc.setQueryData<PublicPoll[]>(queryKey, (prev) =>
        prev ? prev.map((p) => (p.id === updated.id ? updated : p)) : [updated],
      );
      void qc.invalidateQueries({ queryKey: ["tablePolls"] });
    } catch {
      setNotice({ pollId: poll.id, kind: "error", text: "Couldn’t reach the server. Try again." });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-3">
      {q.data.map((poll) => {
        const showBars = !poll.open || poll.myVote !== null;
        const pollNotice = notice && notice.pollId === poll.id ? notice : null;
        const canInteract = poll.open && Boolean(profile.address);

        return (
          <Card key={poll.id} className="p-3.5 md:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Pill tone={poll.open ? "teal" : "neutral"}>{poll.kindLabel}</Pill>
                <span className="text-xs font-medium text-ink/70">
                  {poll.open ? formatPollTimeLeft(poll.closesAt) : "Closed · Final results"}
                </span>
              </div>
              <span className="fig text-xs text-ink/70">
                {poll.totalVotes.toLocaleString("en-US")} {poll.totalVotes === 1 ? "vote" : "votes"}
              </span>
            </div>

            <h3 className="mt-2 font-display text-base font-extrabold leading-snug text-ink">{poll.title}</h3>

            <div className="mt-3 space-y-2" role="list" aria-label={poll.title}>
              {poll.options.map((opt) => {
                const picked = poll.myVote === opt.index;
                const won = !poll.open && poll.winnerIndices.includes(opt.index);
                const isBusy = busyKey === `${poll.id}:${opt.index}`;
                const barTone = won
                  ? "bg-gold/35"
                  : picked
                    ? "bg-teal/25"
                    : "bg-ink/10";
                const borderTone = won
                  ? "border-gold-deep"
                  : picked
                    ? "border-teal-ink"
                    : "border-ink/25 hover:border-ink";

                return (
                  <button
                    key={opt.index}
                    type="button"
                    role="listitem"
                    disabled={!poll.open || busyKey !== null}
                    onClick={() => void castVote(poll, opt.index)}
                    aria-pressed={picked}
                    className={`relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-xl border-2 bg-paper px-3 py-2.5 text-left transition-colors disabled:cursor-default ${borderTone}`}
                  >
                    {showBars && (
                      <span
                        aria-hidden
                        className={`pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-300 ease-out ${barTone}`}
                        style={{ width: `${opt.pct}%` }}
                      />
                    )}
                    <span className="relative flex min-w-0 items-center gap-2 text-sm font-medium text-ink">
                      {picked && <CheckCircle weight="fill" size={16} className="shrink-0 text-teal-ink" aria-hidden />}
                      <span className="truncate">{opt.label}</span>
                      {won && <Pill tone="gold">Winner</Pill>}
                    </span>
                    <span className="relative shrink-0 text-xs font-medium tabular-nums text-ink/70">
                      {isBusy ? "Saving…" : showBars ? `${opt.pct}%` : null}
                    </span>
                  </button>
                );
              })}
            </div>

            {pollNotice && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-ink/20 bg-paper-dark/50 px-3 py-2 text-xs text-ink">
                <span>{pollNotice.text}</span>
                {pollNotice.kind === "verify" && (
                  <Button size="sm" variant="teal" onClick={() => g.openSheet({ kind: "profile" })}>
                    Open Profile
                  </Button>
                )}
              </div>
            )}

            <p className="mt-2.5 text-xs text-ink/70">
              {!poll.open
                ? "Final tally from verified Lexigotchi profiles."
                : poll.myVote !== null
                  ? "Your vote is in. Tap another option to switch before the poll closes."
                  : canInteract
                    ? "1 vote per verified profile. Tap an option to weigh in."
                    : "Connect a wallet to weigh in. 1 vote per verified profile."}
            </p>
          </Card>
        );
      })}
    </div>
  );
}
