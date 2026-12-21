"use client";
/**
 * Operator panel for in-app Player Polls (Broadcast tab).
 * Create a poll (2-4 options, category, duration) and monitor or close live polls early.
 */
import { useState } from "react";
import type { AdminBountyThemesState } from "@/app/api/admin/bounty-themes/route";
import type { AdminPollsState } from "@/app/api/admin/polls/route";
import {
  POLL_KINDS,
  POLL_KIND_LABEL,
  POLL_MAX_OPTIONS,
  POLL_MIN_OPTIONS,
  POLL_OPTION_MAX,
  POLL_TITLE_MAX,
  formatPollTimeLeft,
  type PollKind,
} from "@/lib/polls";
import {
  BOUNTY_POLL_SLATES,
  BOUNTY_THEME_COOLDOWN_WEEKS,
  bountyPollTargetPeriod,
  checkBountyThemeCooldown,
  formatThemeCooldownShort,
  getBountyThemeCooldowns,
  periodDateRange,
  suggestBountyPollSlate,
  validateBountyPollOptions,
} from "@/lib/bountyThemes";
import { THEMES } from "@/lib/themes";
import { useAdminApi } from "../useAdminApi";
import { GatedState } from "../GatedState";
import { AdminCard, Banner, ConfirmButton, Field, SectionLabel, TextField, type Tone } from "../ui";
import { Info, Warning } from "../icons";
import { when } from "../time";

const DURATIONS = [
  { hours: 24, label: "24 hours" },
  { hours: 48, label: "48 hours" },
  { hours: 72, label: "72 hours" },
  { hours: 168, label: "7 days" },
] as const;

export function TablePollsAdmin() {
  const api = useAdminApi<AdminPollsState>("/api/admin/polls");
  const bountyApi = useAdminApi<AdminBountyThemesState>("/api/admin/bounty-themes");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<PollKind>("bounty");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [durationHours, setDurationHours] = useState<number>(72);
  const [slateSeed, setSlateSeed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ tone: Tone; text: string } | null>(null);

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

  const head = "In-app player polls (Today)";
  if (api.data && !api.data.tableReady) {
    return (
      <AdminCard title={head}>
        <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
          <span className="text-xs">
            The polls table isn&apos;t there yet on this database. Run <code>npm run db:migrate</code> (migration 0029) to enable in-app polls.
          </span>
        </Banner>
      </AdminCard>
    );
  }

  const bountyData = bountyApi.data?.ready === true ? bountyApi.data : null;
  const bountyOverrides = bountyData ? bountyData.overrides : {};
  const bountyTargetPeriod = bountyData
    ? Math.max(bountyData.currentPeriod + 1, bountyPollTargetPeriod(Date.now() + durationHours * 3_600_000))
    : null;
  const bountyCooldowns =
    bountyTargetPeriod !== null ? getBountyThemeCooldowns(bountyTargetPeriod, bountyOverrides) : null;
  const eligibleThemeCount =
    bountyTargetPeriod !== null
      ? THEMES.filter((_, idx) => checkBountyThemeCooldown(bountyTargetPeriod, idx, bountyOverrides).ok).length
      : null;

  const cleanTitle = title.trim();
  const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
  const distinctCount = new Set(cleanOpts.map((o) => o.toLowerCase())).size;
  const bountyCheck =
    kind === "bounty" && bountyTargetPeriod !== null
      ? validateBountyPollOptions(cleanOpts, bountyTargetPeriod, bountyOverrides)
      : null;
  const ready =
    cleanTitle.length >= 4 &&
    cleanTitle.length <= POLL_TITLE_MAX &&
    cleanOpts.length >= POLL_MIN_OPTIONS &&
    cleanOpts.length <= POLL_MAX_OPTIONS &&
    distinctCount === cleanOpts.length &&
    cleanOpts.every((o) => o.length <= POLL_OPTION_MAX) &&
    (!bountyCheck || bountyCheck.ok);

  const updateOption = (idx: number, val: string) => {
    setOptions((prev) => prev.map((item, i) => (i === idx ? val : item)));
  };

  const addOption = () => {
    if (options.length < POLL_MAX_OPTIONS) setOptions((prev) => [...prev, ""]);
  };

  const removeOption = (idx: number) => {
    if (options.length > POLL_MIN_OPTIONS) setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const submitCreate = async () => {
    if (!ready) return;
    setBusy(true);
    setSaid(null);
    const res = await api.send<{ ok: true }>("/api/admin/polls", {
      action: "create",
      title: cleanTitle,
      kind,
      options: cleanOpts,
      durationHours,
    });
    setBusy(false);
    if (!res.ok) {
      setSaid({ tone: "error", text: `Could not create poll: ${res.error}` });
      return;
    }
    setTitle("");
    setOptions(["", ""]);
    setSaid({ tone: "accent", text: "Poll is live on Today now." });
    api.reload();
  };

  const submitClose = async (pollId: number) => {
    setBusy(true);
    setSaid(null);
    const res = await api.send<{ ok: true }>("/api/admin/polls", { action: "close", pollId });
    setBusy(false);
    if (!res.ok) {
      setSaid({ tone: "error", text: `Could not close poll: ${res.error}` });
      return;
    }
    setSaid({ tone: "accent", text: "Poll closed. Final results stay on Today for 48 hours." });
    api.reload();
  };

  return (
    <AdminCard title={head}>
      <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
        <span className="text-xs">
          Open polls show on every player&apos;s Today screen. 1 vote per verified profile (Farcaster, X older than 90 days, or Coinbase Verified).
          Closed polls stay visible for 48 hours with final tallies, then vanish automatically.
        </span>
      </Banner>

      <div className="mt-4 space-y-3">
        <Field label="Question" hint={`${cleanTitle.length}/${POLL_TITLE_MAX}`}>
          <TextField
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            invalid={cleanTitle.length > POLL_TITLE_MAX}
            placeholder="Which bounty theme should run next week?"
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Category">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as PollKind)}
              className="w-full rounded-xl border-[3px] border-ink bg-paper px-3 py-2 text-sm font-medium outline-none"
            >
              {POLL_KINDS.map((k) => (
                <option key={k} value={k}>
                  {POLL_KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Open for">
            <select
              value={durationHours}
              onChange={(e) => setDurationHours(Number(e.target.value))}
              className="w-full rounded-xl border-[3px] border-ink bg-paper px-3 py-2 text-sm font-medium outline-none"
            >
              {DURATIONS.map((d) => (
                <option key={d.hours} value={d.hours}>
                  {d.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <SectionLabel>options ({POLL_MIN_OPTIONS} to {POLL_MAX_OPTIONS})</SectionLabel>
            {options.length < POLL_MAX_OPTIONS && (
              <button
                type="button"
                onClick={addOption}
                className="text-xs font-bold text-teal-ink underline"
              >
                + Add option
              </button>
            )}
          </div>
          {kind === "bounty" && (
            <div className="space-y-1.5">
              {bountyTargetPeriod !== null && eligibleThemeCount !== null && (
                <div className="text-[11px] font-medium text-ink/65">
                  {BOUNTY_THEME_COOLDOWN_WEEKS}-week cooldown for{" "}
                  <strong className="text-ink">{periodDateRange(bountyTargetPeriod).label}</strong>:{" "}
                  {eligibleThemeCount} of {THEMES.length} themes eligible.
                </div>
              )}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-ink/60">Quick slates:</span>
                {bountyTargetPeriod !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!title.trim()) setTitle("Which bounty theme should run next week?");
                      const picked = suggestBountyPollSlate(bountyTargetPeriod, bountyOverrides, 4, slateSeed);
                      setOptions(picked.map((idx) => THEMES[idx].name));
                      setSlateSeed((s) => s + 1);
                    }}
                    className="rounded-lg border-2 border-ink bg-teal/25 px-2 py-1 text-[11px] font-extrabold text-ink hover:bg-teal/40"
                  >
                    Suggest 4 eligible
                  </button>
                )}
                {BOUNTY_POLL_SLATES.map((slate) => {
                  const blockedTheme =
                    bountyTargetPeriod !== null
                      ? slate.indices.find((idx) => !checkBountyThemeCooldown(bountyTargetPeriod, idx, bountyOverrides).ok)
                      : undefined;
                  const disabled = blockedTheme !== undefined;
                  const cdInfo = blockedTheme !== undefined ? bountyCooldowns?.get(blockedTheme) : undefined;
                  return (
                    <button
                      key={slate.label}
                      type="button"
                      disabled={disabled}
                      title={
                        disabled
                          ? `${THEMES[blockedTheme].name}${cdInfo ? ` (${formatThemeCooldownShort(cdInfo)})` : " is on cooldown"}`
                          : undefined
                      }
                      onClick={() => {
                        if (!title.trim()) setTitle("Which bounty theme should run next week?");
                        setOptions(slate.indices.map((idx) => THEMES[idx].name));
                      }}
                      className="rounded-lg border-2 border-ink/25 bg-paper px-2 py-1 text-[11px] font-bold text-ink hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {slate.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {options.map((opt, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              {kind === "bounty" && (
                <select
                  aria-label={`Pick bounty theme for option ${i + 1}`}
                  value={THEMES.some((t) => t.name === opt) ? opt : ""}
                  onChange={(e) => {
                    if (e.target.value) updateOption(i, e.target.value);
                  }}
                  className="max-w-[16rem] rounded-xl border-2 border-ink/30 bg-card px-2 py-2 text-xs font-medium outline-none"
                >
                  <option value="">Pick theme…</option>
                  {THEMES.map((t, idx) => {
                    const check =
                      bountyTargetPeriod !== null
                        ? checkBountyThemeCooldown(bountyTargetPeriod, idx, bountyOverrides)
                        : { ok: true as const };
                    const cd = bountyCooldowns?.get(idx);
                    const isCurrent = t.name === opt;
                    const suffix = !check.ok
                      ? cd
                        ? ` (${formatThemeCooldownShort(cd)})`
                        : " (cooldown conflict)"
                      : "";
                    return (
                      <option key={t.name} value={t.name} disabled={!check.ok && !isCurrent}>
                        {t.name}
                        {suffix}
                      </option>
                    );
                  })}
                </select>
              )}
              <div className="min-w-[10rem] flex-1">
                <TextField
                  value={opt}
                  onChange={(e) => updateOption(i, e.target.value)}
                  invalid={opt.trim().length > POLL_OPTION_MAX}
                  placeholder={`Option ${i + 1}`}
                />
              </div>
              {options.length > POLL_MIN_OPTIONS && (
                <button
                  type="button"
                  onClick={() => removeOption(i)}
                  className="rounded-lg border-2 border-ink/25 px-2.5 py-2 text-xs font-bold text-ink/70 hover:border-ink hover:text-ink"
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>

        {bountyCheck && !bountyCheck.ok && (
          <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
            <span className="text-xs">{bountyCheck.error}</span>
          </Banner>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <ConfirmButton phrase="poll" disabled={busy || !ready} onConfirm={() => void submitCreate()}>
            Publish poll to Today
          </ConfirmButton>
        </div>

        {said && (
          <Banner tone={said.tone} icon={<Info weight="bold" size={14} />}>
            <span className="text-xs">{said.text}</span>
          </Banner>
        )}
      </div>

      <div className="mt-6 space-y-2">
        <SectionLabel>recent polls</SectionLabel>
        {!api.data ? (
          <span className="text-xs text-ink/50">Loading…</span>
        ) : api.data.polls.length === 0 ? (
          <span className="text-xs text-ink/50">No polls created on this network yet.</span>
        ) : (
          <ul className="space-y-3">
            {api.data.polls.map((p) => (
              <li key={p.id} className="rounded-xl border-2 border-ink/15 bg-paper px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold">{p.title}</div>
                  <span className="text-xs font-bold text-ink/70">
                    {p.kindLabel} · {p.open ? formatPollTimeLeft(p.closesAt) : "Closed"} · {p.totalVotes} {p.totalVotes === 1 ? "vote" : "votes"}
                  </span>
                </div>
                <ul className="mt-2 space-y-1">
                  {p.options.map((o) => (
                    <li key={o.index} className="flex items-center justify-between gap-2 text-xs text-ink/80">
                      <span>
                        {o.label}
                        {!p.open && p.winnerIndices.includes(o.index) ? " (Winner)" : ""}
                      </span>
                      <span className="tabular-nums font-bold">
                        {o.votes} ({o.pct}%)
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink/50">
                  <span>Created {when(p.createdAt)}</span>
                  {p.open && (
                    <ConfirmButton phrase="close" disabled={busy} onConfirm={() => void submitClose(p.id)}>
                      Close poll early
                    </ConfirmButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AdminCard>
  );
}
