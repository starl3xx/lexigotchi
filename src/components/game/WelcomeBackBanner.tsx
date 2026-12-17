"use client";
/**
 * Safe-return re-entry banner on Today (Forever Loops #2):
 * Greets players returning after 3+ days away (or arriving on a fresh browser with staked words
 * asleep 3+ days) with a calm catch-up summary and a 1-tap wake on their rarest asleep word,
 * plus explicit $WORD + USD cost context for waking all sleepy words.
 */
import { useEffect, useMemo, useState } from "react";
import { computeWelcomeBack } from "@/lib/welcomeBack";
import { Button } from "./primitives";
import { GameIcon } from "./GameIcon";
import { X } from "./ui/icons";
import { isSignedOut } from "./signedOut";
import { useGame, wordAndUsd } from "./state";
import { useForSale } from "./useForSale";
import { usePastWords, utcDay } from "./usePastWords";
import { useSets } from "./useSets";
import { useTierOf } from "./useRarity";
import { useWake } from "./wake/wakeRun";
import { useWakeCost } from "./useWakeCost";
import { usePrefersReducedMotion } from "./motionPrefs";
import { feedAllLabel, wordsToFeed } from "./feedAll";

const LAST_SEEN_KEY = "lexigotchi:last-seen-at:v1";
const SESSION_VISIT_KEY = "lexigotchi:session-visit:v1";
const DISMISSED_DAY_KEY = "lexigotchi:welcome-back-dismissed-day:v1";

interface SessionVisit {
  prev: number | null;
  arrivedAt: number;
  day: string;
}

export function WelcomeBackBanner() {
  const g = useGame();
  const { state } = g;
  const tierOf = useTierOf();
  const forSale = useForSale();
  const { days } = usePastWords();
  const { sets } = useSets();
  const wake = useWake();
  const reduced = usePrefersReducedMotion();

  const [now] = useState(() => Date.now());
  const todayKey = String(utcDay(now));
  const [visit, setVisit] = useState<SessionVisit | null>(null);
  const [dismissed, setDismissed] = useState(true);

  const ready = state.status === "ready" && !isSignedOut(state) && !state.wordsLoading && !state.wordsError;

  useEffect(() => {
    if (!ready) return;
    try {
      // Snapshot `{ prev, arrivedAt, day }` once per UTC day in sessionStorage and immediately
      // advance localStorage. Using the frozen `arrivedAt` prevents a <3 day visit from drifting
      // past 3 days during an open tab, and refreshing on UTC day rollover prevents stale replays.
      const rawSession = sessionStorage.getItem(SESSION_VISIT_KEY);
      let current: SessionVisit | null = null;
      if (rawSession) {
        try {
          const parsed = JSON.parse(rawSession) as Partial<SessionVisit>;
          if (parsed && parsed.day === todayKey && typeof parsed.arrivedAt === "number") {
            current = {
              prev: typeof parsed.prev === "number" && Number.isFinite(parsed.prev) ? parsed.prev : null,
              arrivedAt: parsed.arrivedAt,
              day: parsed.day,
            };
          }
        } catch {
          current = null;
        }
      }
      if (!current) {
        const storedRaw = localStorage.getItem(LAST_SEEN_KEY);
        const storedNum = storedRaw ? Number(storedRaw) : null;
        const prev = storedNum && Number.isFinite(storedNum) ? storedNum : null;
        current = { prev, arrivedAt: now, day: todayKey };
        sessionStorage.setItem(SESSION_VISIT_KEY, JSON.stringify(current));
        localStorage.setItem(LAST_SEEN_KEY, String(now));
      }
      setVisit(current);
      setDismissed(localStorage.getItem(DISMISSED_DAY_KEY) === todayKey);
    } catch {
      setVisit({ prev: null, arrivedAt: now, day: todayKey });
      setDismissed(false);
    }
  }, [ready, now, todayKey]);

  const bagLetters = useMemo(
    () => state.lower.reduce((a, b) => a + b, 0) + state.upper.reduce((a, b) => a + b, 0),
    [state.lower, state.upper],
  );
  const hasActivity = state.words.length > 0 || bagLetters > 0;
  const forSaleSet = useMemo(() => new Set(forSale.keys()), [forSale]);

  const summary = useMemo(() => {
    if (!ready || dismissed || !visit) return null;
    return computeWelcomeBack({
      lastSeenAt: visit.prev,
      now: visit.arrivedAt,
      hasActivity,
      words: state.words,
      forSale: forSaleSet,
      days,
      sets,
      tierOf,
    });
  }, [ready, dismissed, visit, hasActivity, state.words, forSaleSet, days, sets, tierOf]);

  const wakeTargets = useMemo(() => wordsToFeed(state.words), [state.words]);
  const leadTarget = useMemo(
    () => (summary?.leadWord ? state.words.find((w) => w.word === summary.leadWord && w.mine) ?? null : null),
    [summary, state.words],
  );
  const leadCost = useWakeCost(leadTarget ? [leadTarget] : []);
  const allCost = useWakeCost(wakeTargets);

  if (!summary) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      const cleared: SessionVisit = { prev: now, arrivedAt: now, day: todayKey };
      setVisit(cleared);
      sessionStorage.setItem(SESSION_VISIT_KEY, JSON.stringify(cleared));
      localStorage.setItem(DISMISSED_DAY_KEY, todayKey);
      localStorage.setItem(LAST_SEEN_KEY, String(now));
    } catch {
      /* ignore storage errors */
    }
  };

  const leadFree = Boolean(leadTarget && leadCost.freeState === "available");
  const canWakeAll = wakeTargets.length > 1 && allCost.ready;

  const subtitle = summary.returnedAfterAbsence
    ? summary.asleepWords.length > 0
      ? `${summary.asleepWords.length === 1 ? `${summary.asleepWords[0]} fell asleep` : `${summary.asleepWords.length} of your words fell asleep`} while you were away (${summary.awayDays} days).`
      : `You were away ${summary.awayDays} days. Here’s what moved while you were gone.`
    : `${summary.asleepWords.length === 1 ? `${summary.asleepWords[0]} is asleep` : `${summary.asleepWords.length} of your words are asleep`}. Wake them to rejoin the jackpot.`;

  return (
    <div
      role="region"
      aria-label="Welcome back to the table"
      className="cel-sm rounded-2xl bg-wash-gold px-4 py-3 text-ink"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            aria-hidden
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-card"
          >
            <GameIcon name="wake" size={18} surface="light" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-sm font-extrabold leading-tight">Welcome back to the table</p>
            <p className="mt-0.5 text-xs leading-snug text-ink/70">{subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss welcome back card"
          className="grid size-8 shrink-0 place-items-center rounded-full text-ink/60 hover:bg-ink/10 hover:text-ink"
        >
          <X size={16} weight="bold" />
        </button>
      </div>

      <ul className="mt-2.5 space-y-1 border-y border-ink/15 py-2 text-xs text-ink/80">
        {state.potsKnown && (
          <li className="flex items-baseline justify-between gap-3">
            <span className="text-ink/70">Daily jackpot</span>
            <span className="text-right font-medium">
              {summary.drawsWhileAway > 0 ? `${summary.drawsWhileAway} ${summary.drawsWhileAway === 1 ? "draw" : "draws"} · ` : ""}
              Pot is {wordAndUsd(state, state.jackpotPot)}
            </span>
          </li>
        )}
        {summary.newSets.length > 0 && (
          <li className="flex items-baseline justify-between gap-3">
            <span className="text-ink/70">New sets</span>
            <span className="text-right font-medium">{summary.newSets.join(" and ")} opened</span>
          </li>
        )}
        {summary.asleepWords.length > 0 && leadFree && (
          <li className="flex items-baseline justify-between gap-3">
            <span className="text-ink/70">Today’s care</span>
            <span className="text-right font-medium">First word is free today</span>
          </li>
        )}
      </ul>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {leadTarget && (
          <Button
            size="sm"
            variant="teal"
            onClick={() => {
              wake([leadTarget], { focus: leadTarget.word, reduced });
              dismiss();
            }}
          >
            {leadFree ? `Wake ${leadTarget.word} · Free today` : `Wake ${leadTarget.word}`}
          </Button>
        )}
        {canWakeAll && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              wake(wakeTargets, { all: true, focus: wakeTargets[0]?.word ?? null, reduced });
              dismiss();
            }}
          >
            {feedAllLabel(wakeTargets)}
            {allCost.cost.shortText ? ` · ${allCost.cost.shortText}` : ""}
          </Button>
        )}
        {!leadTarget && (
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              dismiss();
              g.nav("mint");
            }}
          >
            Open a pack
          </Button>
        )}
      </div>
      {leadTarget && !leadFree && leadCost.ready && leadCost.cost.text && (
        <p className="mt-1.5 text-xs text-ink/70">Waking {leadTarget.word} costs {leadCost.cost.text}.</p>
      )}
    </div>
  );
}
