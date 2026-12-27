"use client";
/**
 * Players → "Referral links": which `?ref=` links have been used, who shared them, and whether
 * the people who arrived actually did anything in the game.
 *
 * Rows come from `lib/admin/playerReferrals.ts`, served inside `/api/admin/players`.
 * Respects the tab's `showTeam` toggle by hiding team invitees (test wallets) while keeping real
 * players who used a team member's own referral link.
 */
import { useMemo, useState } from "react";
import {
  summarizeReferralLinks,
  type ReferralInviteRow,
  type ReferralStage,
  type ReferralsPayload,
} from "@/lib/admin/playerReferrals";
import { basescanAddress, fmtNum, shortAddr } from "@/lib/admin/format";
import { AdminCard, Banner, MetricCard, SectionLabel, StatusBadge } from "../ui";
import { ShareNetwork, Users, Sparkle, Warning } from "../icons";
import { when } from "../time";
import { ago } from "./PlayersTab";

const STAGE_LABEL: Record<ReferralStage, { text: string; cls: string }> = {
  staked: { text: "staked", cls: "border-ink bg-teal/25 text-ink" },
  word: { text: "claimed word", cls: "border-ink bg-gold/30 text-ink" },
  rolled: { text: "rolled", cls: "border-ink bg-gold/20 text-ink" },
  letters: { text: "got letters", cls: "border-ink bg-card text-ink" },
  connected: { text: "connected only", cls: "border-ink/40 bg-transparent text-ink/60" },
  none: { text: "no activity yet", cls: "border-ink/30 bg-transparent text-ink/45" },
};

function ActionChip({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "warn" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border-2 border-ink px-1.5 py-px text-[11px] font-bold ${
        tone === "warn" ? "bg-gold/30" : "bg-card"
      }`}
    >
      {children}
    </span>
  );
}

function inviteeChips(r: ReferralInviteRow) {
  const out: { k: string; label: string; warn?: boolean }[] = [];
  if (r.dailies) out.push({ k: "dailies", label: `daily ×${r.dailies}` });
  if (r.packs) out.push({ k: "packs", label: `pack ×${r.packs}` });
  if (r.waiting) out.push({ k: "waiting", label: `${r.waiting} unopened`, warn: true });
  if (r.claims) out.push({ k: "claims", label: `claimed ×${r.claims}` });
  if (r.rolls) out.push({ k: "rolls", label: `rolled ×${r.rolls} (${r.rollWins} up)` });
  if (r.stakes) out.push({ k: "stakes", label: `staked ×${r.stakes}` });
  if (r.feeds) out.push({ k: "feeds", label: `woke ×${r.feeds}` });
  if (r.listings) out.push({ k: "listings", label: `listed ×${r.listings}` });
  return out;
}

function Avatar({ pfpUrl }: { pfpUrl: string | null }) {
  return pfpUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={pfpUrl} alt="" className="h-5 w-5 shrink-0 rounded-full border-2 border-ink object-cover" />
  ) : (
    <span className="h-5 w-5 shrink-0 rounded-full border-2 border-ink bg-paper-dark" />
  );
}

export function PlayerReferrals({
  referrals,
  showTeam,
  now,
}: {
  referrals: ReferralsPayload;
  showTeam: boolean;
  now: number;
}) {
  const [selectedLink, setSelectedLink] = useState<string | null>(null);

  const visibleRows = useMemo(
    () => referrals.rows.filter((r) => showTeam || !r.inviteeOperator),
    [referrals.rows, showTeam],
  );
  const { links, totals } = useMemo(() => summarizeReferralLinks(visibleRows), [visibleRows]);

  const activeFilter = useMemo(
    () => (selectedLink && links.some((l) => l.key === selectedLink) ? selectedLink : null),
    [selectedLink, links],
  );

  const filteredInvitees = useMemo(
    () =>
      activeFilter
        ? visibleRows.filter((r) => `${r.referrer}:${r.via.toLowerCase()}` === activeFilter)
        : visibleRows,
    [visibleRows, activeFilter],
  );

  const hiddenTeamInvitees = referrals.rows.length - visibleRows.length;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionLabel>
          Referral links (?ref=) · {referrals.known ? `${fmtNum(totals.linksUsed)} links · ${fmtNum(totals.total)} invited` : "not readable"}
          {!showTeam && hiddenTeamInvitees > 0 ? ` · ${hiddenTeamInvitees} team test invite${hiddenTeamInvitees === 1 ? "" : "s"} hidden` : ""}
        </SectionLabel>
        {activeFilter && (
          <button
            type="button"
            onClick={() => setSelectedLink(null)}
            className="rounded-full border-2 border-ink bg-card px-2.5 py-0.5 text-[11px] font-bold hover:bg-teal/15"
          >
            Show all links ({fmtNum(visibleRows.length)})
          </button>
        )}
      </div>

      {!referrals.known && (
        <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
          Couldn’t read referral records from the database just now. Refresh to try again.
        </Banner>
      )}

      {referrals.known && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <MetricCard
              icon={<ShareNetwork weight="bold" size={14} />}
              label="Referral links used"
              value={fmtNum(totals.linksUsed)}
              sub={totals.linksUsed === 0 ? "none claimed or seen yet" : "click a link below to filter"}
            />
            <MetricCard
              icon={<Users weight="bold" size={14} />}
              label="Referred players"
              value={fmtNum(totals.total)}
              sub={`${fmtNum(totals.verified)} verified · ${fmtNum(totals.seenOnly)} connect-only`}
            />
            <MetricCard
              icon={<Sparkle weight="bold" size={14} />}
              label="Played onchain"
              tone={totals.active > 0 ? "accent" : undefined}
              value={fmtNum(totals.active)}
              sub={
                totals.total > 0
                  ? `${Math.round((totals.active / totals.total) * 100)}% of referred · ${fmtNum(totals.gotLetters)} got letters`
                  : "got letters, rolled, claimed, or staked"
              }
            />
            <MetricCard
              icon={<Sparkle weight="bold" size={14} />}
              label="Words & stakes"
              value={`${fmtNum(totals.claimedWord)} / ${fmtNum(totals.staked)}`}
              sub="claimed a word / staked a word"
            />
          </div>

          {links.length === 0 ? (
            <AdminCard>
              <p className="text-sm text-ink/65">
                No referral links have been used yet. Share a link like{" "}
                <code className="rounded bg-paper-dark px-1 py-0.5 font-mono text-xs">lexigotchi.fun/play?ref=starl3xx</code>{" "}
                or <code className="rounded bg-paper-dark px-1 py-0.5 font-mono text-xs">lexigotchi.fun/?ref=starl3xx</code>. Wallets that
                connect via that link show up here right away, and upgrade to verified (for Town Crier) once they sign in.
              </p>
            </AdminCard>
          ) : (
            <>
              <div className="cel overflow-x-auto rounded-2xl bg-paper">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead className="border-b-2 border-ink text-[11px] text-ink/55">
                    <tr>
                      <th className="px-3 py-2 font-bold">Referral link</th>
                      <th className="px-3 py-2 font-bold">Shared by</th>
                      <th className="px-3 py-2 font-bold text-right">Invited</th>
                      <th className="px-3 py-2 font-bold text-right">Played onchain</th>
                      <th className="px-3 py-2 font-bold">Funnel</th>
                      <th className="px-3 py-2 font-bold">Last used</th>
                    </tr>
                  </thead>
                  <tbody>
                    {links.map((l) => {
                      const selected = activeFilter === l.key;
                      const pct = l.total > 0 ? Math.round((l.active / l.total) * 100) : 0;
                      return (
                        <tr
                          key={l.key}
                          onClick={() => setSelectedLink(selected ? null : l.key)}
                          className={`cursor-pointer border-b border-ink/10 align-middle transition-colors ${
                            selected ? "bg-gold/20" : "hover:bg-gold/10"
                          }`}
                        >
                          <td className="px-3 py-2 font-mono font-bold">
                            <button
                              type="button"
                              aria-pressed={selected}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedLink(selected ? null : l.key);
                              }}
                              className="text-left underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
                            >
                              ?ref={l.via}
                            </button>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <Avatar pfpUrl={l.referrerPfpUrl} />
                              <span className="font-bold">{l.referrerName ? `@${l.referrerName}` : shortAddr(l.referrer)}</span>
                              {l.referrerOperator && <StatusBadge tone="accent">team</StatusBadge>}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            <span className="font-bold">{fmtNum(l.total)}</span>
                            <div className="text-[11px] font-sans text-ink/50">
                              {l.verified} verified{l.seenOnly ? ` · ${l.seenOnly} seen` : ""}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            <span className="font-bold">{fmtNum(l.active)}</span>
                            <span className="ml-1 text-[11px] text-ink/55">({pct}%)</span>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap gap-1">
                              <ActionChip>{l.gotLetters} letters</ActionChip>
                              <ActionChip>{l.claimedWord} words</ActionChip>
                              <ActionChip>{l.staked} staked</ActionChip>
                            </div>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-ink/65" title={when(l.lastAt)}>
                            {ago(l.lastAt, now)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="cel overflow-x-auto rounded-2xl bg-paper">
                <table className="w-full min-w-[860px] text-left text-xs">
                  <thead className="border-b-2 border-ink text-[11px] text-ink/55">
                    <tr>
                      <th className="px-3 py-2 font-bold">Referred player</th>
                      <th className="px-3 py-2 font-bold">Via link</th>
                      <th className="px-3 py-2 font-bold">Stage</th>
                      <th className="px-3 py-2 font-bold">What they did</th>
                      <th className="px-3 py-2 font-bold">Holds now</th>
                      <th className="px-3 py-2 font-bold">Arrived / last seen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInvitees.map((r) => {
                      const chips = inviteeChips(r);
                      const stage = STAGE_LABEL[r.stage];
                      return (
                        <tr
                          key={r.invitee}
                          className={`border-b border-ink/10 align-top ${r.inviteeOperator ? "bg-paper-dark/40" : ""}`}
                        >
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <Avatar pfpUrl={r.inviteePfpUrl} />
                              <div className="min-w-0">
                                <div className="font-bold">{r.inviteeName ? `@${r.inviteeName}` : shortAddr(r.invitee)}</div>
                                <a
                                  href={basescanAddress(r.invitee)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block font-mono text-[11px] text-ink/50 underline"
                                >
                                  {shortAddr(r.invitee)}
                                </a>
                              </div>
                            </div>
                            {r.inviteeOperator && (
                              <div className="mt-1">
                                <StatusBadge tone="accent">team</StatusBadge>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-mono font-bold">?ref={r.via}</div>
                            <div className="text-[11px] text-ink/55">
                              by {r.referrerName ? `@${r.referrerName}` : shortAddr(r.referrer)}
                            </div>
                            <div className="mt-1">
                              {r.status === "verified" ? (
                                <span
                                  title="Signed-in referral claim; counts toward Town Crier once active onchain"
                                  className="inline-flex items-center rounded-full border-2 border-ink bg-teal/20 px-1.5 py-px text-[10px] font-bold"
                                >
                                  verified
                                </span>
                              ) : (
                                <span
                                  title="Unverified wallet-connect sighting before profile sign-in; does not unlock Town Crier"
                                  className="inline-flex items-center rounded-full border-2 border-dashed border-ink/40 px-1.5 py-px text-[10px] font-bold text-ink/60"
                                >
                                  connect-only
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span className={`inline-flex items-center rounded-full border-2 px-2 py-0.5 text-[11px] font-bold ${stage.cls}`}>
                              {stage.text}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            {chips.length ? (
                              <div className="flex flex-wrap gap-1">
                                {chips.map((c) => (
                                  <ActionChip key={c.k} tone={c.warn ? "warn" : "plain"}>
                                    {c.label}
                                  </ActionChip>
                                ))}
                              </div>
                            ) : (
                              <span className="text-ink/45">
                                {r.stage === "connected" ? "connected, nothing onchain yet" : "no activity yet"}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {r.holds.letters + r.holds.words === 0 ? (
                              <span className="text-ink/45">–</span>
                            ) : (
                              <>
                                <div>
                                  {r.holds.letters} letter{r.holds.letters === 1 ? "" : "s"}
                                  {r.holds.upper ? ` (${r.holds.upper} UPPER)` : ""}
                                </div>
                                <div className="text-[11px] text-ink/55">
                                  {r.holds.words} word{r.holds.words === 1 ? "" : "s"}
                                  {r.holds.staked ? ` · ${r.holds.staked} staked` : ""}
                                </div>
                              </>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <div>{when(r.at)}</div>
                            <div className="text-[11px] text-ink/50">
                              {r.lastSeen ? `last seen ${ago(r.lastSeen, now)}` : "not seen since"}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
