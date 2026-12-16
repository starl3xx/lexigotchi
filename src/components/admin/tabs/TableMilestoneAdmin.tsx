"use client";
/**
 * Operator panel for Community Table Milestones (Broadcast tab).
 * Stored per network in `app_values` (`table.milestone:<chainId>`).
 */
import { useEffect, useState } from "react";
import type { AdminTableMilestoneState } from "@/app/api/admin/table-milestone/route";
import {
  TABLE_MILESTONE_REWARD_MAX,
  TABLE_MILESTONE_TITLE_MAX,
  computeMilestoneProgress,
} from "@/lib/tableMilestone";
import { useAdminApi } from "../useAdminApi";
import { GatedState } from "../GatedState";
import { AdminCard, Banner, Field, TextField, type Tone } from "../ui";
import { Info, Warning } from "../icons";
import { when } from "../time";

export function TableMilestoneAdmin() {
  const api = useAdminApi<AdminTableMilestoneState>("/api/admin/table-milestone");
  const [enabled, setEnabled] = useState(false);
  const [title, setTitle] = useState("");
  const [targetWords, setTargetWords] = useState("100");
  const [rewardText, setRewardText] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ tone: Tone; text: string } | null>(null);

  useEffect(() => {
    if (!api.data || hydrated) return;
    setEnabled(api.data.config.enabled);
    setTitle(api.data.config.title);
    setTargetWords(String(api.data.config.targetWords));
    setRewardText(api.data.config.rewardText);
    setHydrated(true);
  }, [api.data, hydrated]);

  if (api.refusal) {
    return (
      <GatedState
        refusal={api.refusal}
        canSignIn={api.canSignIn}
        signIn={api.signIn}
        signingIn={api.signingIn}
        signInError={api.signInError}
        address={api.address}
      />
    );
  }

  const head = "Community Table Milestone (Today & Leaderboard)";
  if (api.data && api.data.ready !== true) {
    return (
      <AdminCard title={head}>
        <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
          <span className="text-xs">
            {api.data.ready === "no_table"
              ? "The app_values table isn’t there yet (migration 0026 is owed)."
              : "Could not read the milestone setting right now."}
          </span>
        </Banner>
      </AdminCard>
    );
  }

  const targetNum = Math.floor(Number(targetWords));
  const targetOk = Number.isInteger(targetNum) && targetNum >= 1 && targetNum <= 100_000;
  const cleanTitle = title.trim();
  const cleanReward = rewardText.trim();
  const valid =
    targetOk &&
    cleanTitle.length <= TABLE_MILESTONE_TITLE_MAX &&
    cleanReward.length <= TABLE_MILESTONE_REWARD_MAX &&
    (!enabled || (cleanTitle.length >= 3 && cleanReward.length >= 3));

  const preview =
    api.data?.claimedWords != null && targetOk
      ? computeMilestoneProgress({ targetWords: targetNum }, api.data.claimedWords)
      : null;

  const save = async () => {
    if (!valid) return;
    setBusy(true);
    setSaid(null);
    const res = await api.send<AdminTableMilestoneState>("/api/admin/table-milestone", {
      config: {
        enabled,
        title: cleanTitle,
        targetWords: targetNum,
        rewardText: cleanReward,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setSaid({ tone: "error", text: `Could not save: ${res.error}` });
      return;
    }
    setSaid({
      tone: "accent",
      text: enabled
        ? "Milestone saved and live on Today and Leaderboard."
        : "Milestone hidden from the game.",
    });
    api.reload();
  };

  return (
    <AdminCard title={head}>
      <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
        <span className="text-xs">
          Shows a shared progress bar on Today and Leaderboard as players spell words together. Hidden completely when switched off.
        </span>
      </Banner>

      <div className="mt-4 space-y-3">
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Show milestone progress bar in the game
        </label>

        <Field label="Goal title" hint={`${cleanTitle.length}/${TABLE_MILESTONE_TITLE_MAX}`}>
          <TextField
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            invalid={cleanTitle.length > TABLE_MILESTONE_TITLE_MAX}
            placeholder="Opening Week: 250 words spelled"
          />
        </Field>

        <Field
          label="Target words spelled"
          hint={api.data?.claimedWords != null ? `Live now: ${api.data.claimedWords.toLocaleString("en-US")}` : undefined}
        >
          <TextField
            type="number"
            min={1}
            max={100000}
            value={targetWords}
            onChange={(e) => setTargetWords(e.target.value)}
            invalid={!targetOk}
            placeholder="250"
          />
        </Field>

        <Field label="Reward unlocked at goal" hint={`${cleanReward.length}/${TABLE_MILESTONE_REWARD_MAX}`}>
          <TextField
            value={rewardText}
            onChange={(e) => setRewardText(e.target.value)}
            invalid={cleanReward.length > TABLE_MILESTONE_REWARD_MAX}
            placeholder="Commemorative card face gifted to every active word holder"
          />
        </Field>

        {preview && (
          <div className="rounded-xl border-2 border-dashed border-ink/25 bg-paper px-3 py-2 text-xs">
            <div className="flex items-center justify-between font-bold">
              <span>{cleanTitle || "Preview"}</span>
              <span className="tabular-nums">
                {preview.current.toLocaleString("en-US")} / {preview.target.toLocaleString("en-US")} ({preview.pct}%)
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full border border-ink bg-paper-dark">
              <div className="h-full bg-teal" style={{ width: `${preview.pct}%` }} />
            </div>
            {cleanReward && <div className="mt-1 text-ink/70">Unlock: {cleanReward}</div>}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={busy || !valid}
            onClick={() => void save()}
            className="rounded-xl border-[3px] border-ink bg-teal px-4 py-2 text-sm font-extrabold text-ink shadow-[3px_3px_0_#1b1714] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-40"
          >
            {busy ? "Saving…" : "Save milestone"}
          </button>
          {api.data?.saved && (
            <span className="text-xs text-ink/50">Last saved {when(api.data.saved.at)}</span>
          )}
        </div>

        {said && (
          <Banner tone={said.tone} icon={<Info weight="bold" size={14} />}>
            <span className="text-xs">{said.text}</span>
          </Banner>
        )}
      </div>
    </AdminCard>
  );
}
