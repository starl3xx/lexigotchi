"use client";
/**
 * Operator panel for weekly bounty theme overrides (Broadcast tab).
 *
 * Shows the current in-progress week (read-only, locked) and the next 4 upcoming Thursday-to-Wednesday
 * bounty weeks. Overrides are saved in `app_values` (`bounty.theme.overrides:<chainId>`) and read by
 * the payout keeper, game UI, payout notifications, and Telegram bot.
 *
 * If a recent closed "Bounty theme" poll has a unique winning option matching one of `THEMES`, offers
 * a 1-click button to lock that winning theme for the next upcoming week.
 */
import { useMemo, useState } from "react";
import type { AdminBountyThemesState } from "@/app/api/admin/bounty-themes/route";
import type { AdminPollsState } from "@/app/api/admin/polls/route";
import {
  BOUNTY_THEME_COOLDOWN_WEEKS,
  bountyPollTargetPeriod,
  checkBountyThemeCooldown,
  formatThemeCooldownShort,
  getBountyThemeCooldowns,
  matchThemeByLabel,
  periodDateRange,
  resolveThemeForPeriod,
  wasDefaultThemeShifted,
} from "@/lib/bountyThemes";
import { isPollVisible } from "@/lib/polls";
import { THEMES, themeForPeriod } from "@/lib/themes";
import { useAdminApi } from "../useAdminApi";
import { GatedState } from "../GatedState";
import { AdminCard, Banner, SectionLabel, type Tone } from "../ui";
import { Info, Warning } from "../icons";
import { when } from "../time";

const UPCOMING_WEEKS = 4;

export function BountyThemeScheduleAdmin() {
  const api = useAdminApi<AdminBountyThemesState>("/api/admin/bounty-themes");
  const pollsApi = useAdminApi<AdminPollsState>("/api/admin/polls");
  const [drafts, setDrafts] = useState<Record<number, number>>({});
  const [busyPeriod, setBusyPeriod] = useState<number | null>(null);
  const [said, setSaid] = useState<{ tone: Tone; text: string } | null>(null);

  const recentWinner = useMemo(() => {
    const polls = pollsApi.data?.polls ?? [];
    // Only inspect the single newest closed visible bounty poll; never fall through to an older poll
    // if the newest one ended in a tie, had zero votes, or used a custom label.
    const latest = polls.find((p) => p.kind === "bounty" && !p.open && isPollVisible(p));
    if (!latest || latest.winnerIndices.length !== 1) return null;
    const winOpt = latest.options[latest.winnerIndices[0]];
    if (!winOpt) return null;
    const themeIdx = matchThemeByLabel(winOpt.label);
    if (themeIdx === null) return null;
    const closesMs = Date.parse(latest.closesAt);
    const validatedTargetPeriod = Number.isFinite(closesMs) ? bountyPollTargetPeriod(closesMs) : null;
    return {
      pollTitle: latest.title,
      themeIdx,
      themeName: THEMES[themeIdx].name,
      votes: latest.totalVotes,
      validatedTargetPeriod,
    };
  }, [pollsApi.data]);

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

  const head = "Weekly bounty theme schedule";
  if (api.data && api.data.ready !== true) {
    return (
      <AdminCard title={head}>
        <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
          <span className="text-xs">
            {api.data.ready === "no_table"
              ? "The app_values table isn’t there yet (migration 0026 is owed)."
              : "Couldn’t read the bounty theme schedule right now."}
          </span>
        </Banner>
      </AdminCard>
    );
  }

  const currentPeriod = api.data?.currentPeriod ?? null;
  const overrides = api.data?.overrides ?? {};
  const upcoming =
    currentPeriod === null ? [] : Array.from({ length: UPCOMING_WEEKS }, (_, i) => currentPeriod + 1 + i);

  const applyTheme = async (period: number, themeIdx: number | null) => {
    setBusyPeriod(period);
    setSaid(null);
    const res = await api.send<AdminBountyThemesState>("/api/admin/bounty-themes", { period, themeIdx });
    setBusyPeriod(null);
    if (!res.ok) {
      setSaid({ tone: "error", text: `Couldn’t update week ${period}: ${res.error}` });
      return;
    }
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[period];
      return next;
    });
    const range = periodDateRange(period).label;
    const resolvedAfterReset =
      themeIdx === null
        ? THEMES[resolveThemeForPeriod(period, res.overrides)].name
        : THEMES[themeIdx].name;
    setSaid({
      tone: "accent",
      text:
        themeIdx === null
          ? `Reset ${range} back to ${resolvedAfterReset}.`
          : `Locked ${range} to “${resolvedAfterReset}”.`,
    });
    api.reload();
  };

  const nextPeriod = upcoming[0] ?? null;
  // Lock an early-closed poll to the exact future week its scheduled `closesAt` was validated for,
  // never an earlier week whose cooldown window differs.
  const winnerTargetPeriod =
    nextPeriod === null || recentWinner === null
      ? null
      : recentWinner.validatedTargetPeriod !== null
        ? Math.max(nextPeriod, recentWinner.validatedTargetPeriod)
        : nextPeriod;
  const winnerAlreadyMatches =
    winnerTargetPeriod !== null &&
    recentWinner !== null &&
    resolveThemeForPeriod(winnerTargetPeriod, overrides) === recentWinner.themeIdx &&
    overrides[String(winnerTargetPeriod)] === recentWinner.themeIdx;
  const recentWinnerCooldown =
    winnerTargetPeriod !== null && recentWinner !== null
      ? checkBountyThemeCooldown(winnerTargetPeriod, recentWinner.themeIdx, overrides)
      : null;

  return (
    <AdminCard title={head}>
      <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
        <span className="text-xs">
          Bounty weeks run seven game days, Thursday to Wednesday.{" "}
          {currentPeriod !== null && <>The next one starts {when((currentPeriod + 1) * 7 * 86_400_000)}. </>}The active week is locked so nobody&apos;s staked words change mid-week,
          and every theme carries a {BOUNTY_THEME_COOLDOWN_WEEKS}-week cooldown so themes cannot repeat back-to-back or close together.
        </span>
      </Banner>

      {!api.data || currentPeriod === null ? (
        <p className="mt-4 text-xs text-ink/50">Loading…</p>
      ) : (
        <div className="mt-4 space-y-4">
          {recentWinner && winnerTargetPeriod !== null && !winnerAlreadyMatches && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-teal-ink bg-teal/15 px-3 py-2.5 text-xs">
              <div>
                <div className="font-bold text-ink">Closed bounty poll winner ready</div>
                <div className="text-ink/80">
                  “{recentWinner.themeName}” won “{recentWinner.pollTitle}” ({recentWinner.votes}{" "}
                  {recentWinner.votes === 1 ? "vote" : "votes"}).
                </div>
                {recentWinnerCooldown && !recentWinnerCooldown.ok && (
                  <div className="mt-1 font-bold text-candy">{recentWinnerCooldown.error}</div>
                )}
              </div>
              <button
                type="button"
                disabled={busyPeriod !== null || (recentWinnerCooldown !== null && !recentWinnerCooldown.ok)}
                onClick={() => void applyTheme(winnerTargetPeriod, recentWinner.themeIdx)}
                className="rounded-lg border-2 border-ink bg-teal px-3 py-1.5 text-xs font-extrabold text-ink shadow-[2px_2px_0_#1b1714] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-40"
              >
                Lock for {periodDateRange(winnerTargetPeriod).label}
              </button>
            </div>
          )}

          <div>
            <SectionLabel>this week (locked)</SectionLabel>
            <div className="rounded-xl border-2 border-ink/15 bg-paper px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">
                  {periodDateRange(currentPeriod).label} · Period {currentPeriod}
                </span>
                <span className="text-xs font-bold text-ink/60">
                  {overrides[String(currentPeriod)] !== undefined
                    ? "Voted override"
                    : wasDefaultThemeShifted(currentPeriod, overrides)
                      ? `Auto-shifted (${BOUNTY_THEME_COOLDOWN_WEEKS}w cooldown)`
                      : "Default rotation"}
                </span>
              </div>
              <div className="mt-0.5 text-xs text-ink/80">
                {THEMES[resolveThemeForPeriod(currentPeriod, overrides)].name}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <SectionLabel>next {UPCOMING_WEEKS} weeks</SectionLabel>
            {upcoming.map((period) => {
              const defIdx = themeForPeriod(period);
              const savedOverride = overrides[String(period)];
              const activeIdx = resolveThemeForPeriod(period, overrides);
              const shifted = wasDefaultThemeShifted(period, overrides);
              const chosenIdx = drafts[period] ?? activeIdx;
              const dirty = chosenIdx !== activeIdx;
              const isOverridden = savedOverride !== undefined;
              const range = periodDateRange(period);
              const cooldowns = getBountyThemeCooldowns(period, overrides);
              const chosenCheck = dirty ? checkBountyThemeCooldown(period, chosenIdx, overrides) : { ok: true as const };
              const resetCheck = isOverridden ? checkBountyThemeCooldown(period, null, overrides) : { ok: true as const };

              return (
                <div key={period} className="rounded-xl border-2 border-ink/15 bg-paper px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-ink">
                      {range.label} · Period {period}
                    </span>
                    <span className={`font-bold ${isOverridden ? "text-teal-ink" : "text-ink/55"}`}>
                      {isOverridden
                        ? "Override active"
                        : shifted
                          ? `Auto-shifted (${BOUNTY_THEME_COOLDOWN_WEEKS}w cooldown)`
                          : "Default rotation"}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <select
                      value={chosenIdx}
                      disabled={busyPeriod !== null}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [period]: Number(e.target.value) }))}
                      className="min-w-0 flex-1 rounded-xl border-2 border-ink bg-card px-2.5 py-1.5 text-xs font-medium outline-none"
                    >
                      {THEMES.map((t, i) => {
                        const check = checkBountyThemeCooldown(period, i, overrides);
                        const cd = cooldowns.get(i);
                        const suffix = !check.ok
                          ? cd
                            ? ` (${formatThemeCooldownShort(cd)})`
                            : " (cooldown conflict)"
                          : i === defIdx
                            ? " (default)"
                            : "";
                        return (
                          <option key={i} value={i} disabled={!check.ok && i !== activeIdx}>
                            {t.name}
                            {suffix}
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="button"
                      disabled={busyPeriod !== null || !dirty || !chosenCheck.ok}
                      onClick={() => void applyTheme(period, chosenIdx)}
                      className="rounded-lg border-2 border-ink bg-teal px-3 py-1.5 text-xs font-extrabold text-ink disabled:opacity-40"
                    >
                      {busyPeriod === period ? "Saving…" : "Lock theme"}
                    </button>
                    {isOverridden && (
                      <button
                        type="button"
                        disabled={busyPeriod !== null || !resetCheck.ok}
                        title={!resetCheck.ok ? resetCheck.error : undefined}
                        onClick={() => void applyTheme(period, null)}
                        className="rounded-lg border-2 border-ink/25 bg-card px-2.5 py-1.5 text-xs font-bold text-ink/70 hover:border-ink hover:text-ink disabled:opacity-40"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  {!chosenCheck.ok && (
                    <div className="mt-1.5 text-[11px] font-bold text-candy">{chosenCheck.error}</div>
                  )}
                  {isOverridden && !resetCheck.ok && (
                    <div className="mt-1.5 text-[11px] text-ink/65">{resetCheck.error}</div>
                  )}
                </div>
              );
            })}
          </div>

          {api.data.saved && (
            <div className="text-xs text-ink/50">Last updated {when(api.data.saved.at)}</div>
          )}

          {said && (
            <Banner tone={said.tone} icon={<Info weight="bold" size={14} />}>
              <span className="text-xs">{said.text}</span>
            </Banner>
          )}
        </div>
      )}
    </AdminCard>
  );
}
