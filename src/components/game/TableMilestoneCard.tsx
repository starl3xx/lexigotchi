"use client";
/**
 * Community Table Milestone progress bar (Today & Leaderboard).
 * Renders nothing when disabled, unset, or in practice mode.
 */
import { useQuery } from "@tanstack/react-query";
import { Card, Pill } from "./primitives";
import { useGame } from "./state";
import { useWorld } from "./useWorld";
import { computeMilestoneProgress, type PublicTableMilestone } from "@/lib/tableMilestone";

interface MilestoneApiPayload {
  ok: true;
  milestone: PublicTableMilestone | null;
}

export function TableMilestoneCard() {
  const { state } = useGame();
  const world = useWorld();

  const q = useQuery({
    queryKey: ["tableMilestone"],
    enabled: state.chainBacked,
    staleTime: 60_000,
    refetchInterval: 120_000,
    queryFn: async (): Promise<PublicTableMilestone | null> => {
      const res = await fetch("/api/table-milestone");
      if (!res.ok) return null;
      const body = (await res.json().catch(() => null)) as MilestoneApiPayload | null;
      return body?.ok ? body.milestone : null;
    },
  });

  if (!state.chainBacked || !q.data) return null;

  const liveOwners = world.data?.live && world.data.owners ? Object.keys(world.data.owners).length : null;
  const current = liveOwners !== null ? liveOwners : q.data.current;
  const progress = computeMilestoneProgress({ targetWords: q.data.target }, current);

  return (
    <Card className="p-3.5 md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone={progress.reached ? "gold" : "teal"}>
            {progress.reached ? "Goal reached" : "Table goal"}
          </Pill>
          <span className="font-display text-sm font-extrabold text-ink">{q.data.title}</span>
        </div>
        <span className="fig text-xs font-bold text-ink">
          {progress.current.toLocaleString("en-US")} / {progress.target.toLocaleString("en-US")} words
        </span>
      </div>

      <div
        className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full border-2 border-ink bg-paper-dark"
        role="progressbar"
        aria-label={q.data.title}
        aria-valuenow={progress.current}
        aria-valuemin={0}
        aria-valuemax={progress.target}
      >
        <div
          className={`h-full transition-[width] duration-500 ease-out ${progress.reached ? "bg-gold" : "bg-teal"}`}
          style={{ width: `${progress.pct}%` }}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink/75">
        <span>Unlock: {q.data.rewardText}</span>
        <span className="fig shrink-0 font-medium text-ink/70">
          {progress.reached
            ? "100%"
            : `${progress.remaining.toLocaleString("en-US")} more to go`}
        </span>
      </div>
    </Card>
  );
}
