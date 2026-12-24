"use client";
/**
 * Shared Collector View for Phase 1 Wordmarks & Collector’s Card:
 * - Rendered inside `ProfileSheet` (Collector tab, `mode="owner"`) where all 20 Wordmarks appear
 *   (earned + ghost slots) and clicking any earned Wordmark pins/unpins it beside the player’s name.
 * - Rendered inside `PlayerSheet` (Leaderboard Player Peek, `mode="public"`) in read-only mode,
 *   showing stats, Top 2 motion-responsive Word Cards, and earned Wordmarks.
 */
import { useState } from "react";
import { CardTurn } from "../cards/CardTurn";
import { CardBack } from "../cards/CardBack";
import { SceneFrame, toneOf } from "../scenes/SceneFrame";
import { careState, PrestigeStars } from "./LetterTile";
import { TierMark } from "./TierMark";
import { Tooltip } from "./Tooltip";
import { GameIcon } from "./GameIcon";
import { Button, Pill } from "./primitives";
import { WordmarkMedallion, wordmarkLabel } from "./WordmarkMedallion";
import type { Gild } from "./TileCharacter";
import type { OwnedWord } from "./state";
import {
  WORDMARK_BY_ID,
  type PlayerCollectorResponse,
  type TopWordCard,
  type WordmarkId,
  type WordmarkState,
} from "@/lib/wordmarks";

function toOwnedWord(card: TopWordCard, isOwner: boolean): OwnedWord {
  return {
    word: card.word,
    tier: card.tier,
    upper: card.upper,
    staked: card.staked,
    daysUnfed: card.daysUnfed,
    prestigeLevel: card.prestigeLevel,
    prestigePity: 0,
    mine: isOwner,
  };
}

function StatCell({
  label,
  value,
  tip,
  tipAlign = "center",
}: {
  label: string;
  value: string;
  tip?: string;
  tipAlign?: "center" | "start" | "end";
}) {
  const card = (
    <div className="w-full rounded-xl border-2 border-ink/15 bg-card px-2.5 py-2 text-center">
      <div className="fig text-lg leading-tight tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs text-ink/70">{label}</div>
    </div>
  );
  if (!tip) return card;
  return (
    <Tooltip label={tip} side="top" align={tipAlign} className="w-full">
      {card}
    </Tooltip>
  );
}

function ShowcaseWordCard({
  card,
  isOwner,
  onOpen,
}: {
  card: TopWordCard;
  isOwner: boolean;
  onOpen?: (word: string) => void;
}) {
  const owned = toOwnedWord(card, isOwner);
  const face = careState(owned);
  const gild = Math.max(0, Math.min(5, Math.round(card.prestigeLevel))) as Gild;

  return (
    <div className="min-w-0 space-y-1.5">
      <CardTurn
        name={card.word}
        tier={card.tier}
        hungry={face === "hungry"}
        framed
        live
        className={card.cased ? "sc-cased" : ""}
        onOpen={onOpen ? () => onOpen(card.word) : undefined}
        front={
          <SceneFrame
            scene={card.scene}
            word={card.word}
            upper={card.upper}
            state={face}
            tone={toneOf(face)}
            gild={gild}
            tier={card.tier}
            watch
          />
        }
        back={<CardBack word={owned} mini publicView={!isOwner} />}
      />
      <div className="flex min-w-0 flex-wrap items-center gap-1 px-0.5">
        <Tooltip label={card.tier} side="top" align="start">
          <span className="inline-flex">
            <TierMark tier={card.tier} size={14} />
            <span className="sr-only">{card.tier}</span>
          </span>
        </Tooltip>
        <span className="font-display text-sm font-extrabold">{card.word}</span>
        {card.cased && (
          <Pill tone="teal">
            <GameIcon name="cardCase" size={12} /> Cased
          </Pill>
        )}
        <PrestigeStars level={card.prestigeLevel} />
      </div>
    </div>
  );
}

export function CollectorView({
  mode,
  data,
  loading = false,
  error = false,
  onPin,
  pinBusy = false,
  pinError = null,
  needsWalletSignIn = false,
  onOpenWord,
  onSpellCta,
}: {
  mode: "owner" | "public";
  data: PlayerCollectorResponse | null;
  loading?: boolean;
  error?: boolean;
  onPin?: (id: WordmarkId | null, opts?: { allowWalletPrompt?: boolean }) => void;
  pinBusy?: boolean;
  pinError?: string | null;
  needsWalletSignIn?: boolean;
  onOpenWord?: (word: string) => void;
  onSpellCta?: () => void;
}) {
  const isOwner = mode === "owner";
  const [selectedId, setSelectedId] = useState<WordmarkId | null>(null);
  const [playingId, setPlayingId] = useState<WordmarkId | null>(null);

  if (loading && !data) {
    return (
      <div className="space-y-4 py-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[58px] animate-pulse rounded-xl border-2 border-ink/10 bg-paper-dark/50" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="aspect-[16/9] animate-pulse rounded-xl border-2 border-ink/10 bg-paper-dark/50" />
          <div className="aspect-[16/9] animate-pulse rounded-xl border-2 border-ink/10 bg-paper-dark/50" />
        </div>
        <p className="text-center text-xs text-ink/70">Loading collector card…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <p className="py-6 text-center text-sm text-ink/70">
        Couldn’t load this collector card right now. Try again in a moment.
      </p>
    );
  }

  const { stats, topWords, wordmarks, pinnedWordmark } = data;
  const unlockedCount = wordmarks.filter((w) => w.unlocked).length;
  const visibleWordmarks = isOwner ? wordmarks : wordmarks.filter((w) => w.unlocked);
  const pinnedId = pinnedWordmark?.id ?? null;

  const jackpotWins = stats.jackpotWins ?? 0;
  const bountyWins = stats.bountyWins ?? 0;
  const fourthStat =
    jackpotWins > 0 && bountyWins === 0
      ? {
          label: jackpotWins === 1 ? "Jackpot" : "Jackpots",
          value: jackpotWins.toLocaleString("en-US"),
          tip: `Daily secret word ${jackpotWins === 1 ? "jackpot" : "jackpots"} won`,
        }
      : bountyWins > 0 && jackpotWins === 0
        ? {
            label: bountyWins === 1 ? "Bounty" : "Bounties",
            value: bountyWins.toLocaleString("en-US"),
            tip: `Weekly theme ${bountyWins === 1 ? "bounty" : "bounties"} won`,
          }
        : jackpotWins > 0 && bountyWins > 0
          ? {
              label: "Prizes",
              value: (jackpotWins + bountyWins).toLocaleString("en-US"),
              tip: `${jackpotWins} ${jackpotWins === 1 ? "Jackpot" : "Jackpots"} · ${bountyWins} ${bountyWins === 1 ? "Bounty" : "Bounties"}`,
            }
          : stats.wins > 0
            ? {
                label: stats.wins === 1 ? "Prize" : "Prizes",
                value: stats.wins.toLocaleString("en-US"),
                tip: "Jackpot & bounty prizes won",
              }
            : stats.streak > 0
              ? {
                  label: "Wake streak",
                  value: `${stats.streak}d`,
                  tip: "Consecutive days waking staked words",
                }
              : {
                  label: "Awake",
                  value: stats.staked > 0 ? `${stats.awake}/${stats.staked}` : "0",
                  tip:
                    stats.staked > 0
                      ? `${stats.awake} of ${stats.staked} staked words awake`
                      : "No staked words yet",
                };

  const dictStr =
    stats.words === 0
      ? "0%"
      : stats.dictionaryPct >= 1
        ? `${stats.dictionaryPct.toFixed(1)}%`
        : `${stats.dictionaryPct.toFixed(2)}%`;

  const selectedState: WordmarkState | null = selectedId
    ? (wordmarks.find((w) => w.id === selectedId) ?? null)
    : null;
  const selectedDef = selectedState ? WORDMARK_BY_ID[selectedState.id] : null;

  const triggerPlay = (id: WordmarkId) => {
    setPlayingId(null);
    window.requestAnimationFrame(() => setPlayingId(id));
  };

  const handleMedallionClick = (wm: WordmarkState) => {
    setSelectedId((prev) => (prev === wm.id && !isOwner ? null : wm.id));
    if (!wm.unlocked) return;
    triggerPlay(wm.id);
    // Only pin directly on tap when we can save silently (Farcaster Quick Auth or active wallet
    // session). Otherwise select the Wordmark and show a clear "Sign in to pin" explanation below.
    if (isOwner && onPin && !pinBusy && !needsWalletSignIn) {
      onPin(pinnedId === wm.id ? null : wm.id, { allowWalletPrompt: false });
    }
  };

  return (
    <div className="space-y-5">
      {/* Compact 4-stat collector ledger */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatCell label={stats.words === 1 ? "Word" : "Words"} value={stats.words.toLocaleString("en-US")} />
        <StatCell label="Dictionary" value={dictStr} />
        <StatCell label="Rank" value={stats.rank ? `#${stats.rank.toLocaleString("en-US")}` : "–"} />
        <StatCell label={fourthStat.label} value={fourthStat.value} tip={fourthStat.tip} tipAlign="end" />
      </div>

      {/* Top 2 motion-responsive Word Cards */}
      <section className="border-t-2 border-ink/15 pt-4">
        <div className="mb-2.5 flex items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-extrabold">Top Words</h3>
          {topWords.length > 0 && (
            <span className="text-xs text-ink/70">Tap to inspect or flip</span>
          )}
        </div>
        {topWords.length > 0 ? (
          <div className={`grid gap-3 ${topWords.length === 1 ? "max-w-[320px] grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
            {topWords.map((card) => (
              <ShowcaseWordCard
                key={card.word}
                card={card}
                isOwner={isOwner}
                onOpen={onOpenWord}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border-2 border-dashed border-ink/20 bg-paper-dark/30 px-4 py-4 text-center">
            <p className="text-sm text-ink/70">
              {isOwner
                ? "Spell your first 5-letter word to showcase it here."
                : "No words claimed yet."}
            </p>
            {isOwner && onSpellCta && (
              <Button size="sm" variant="teal" className="mt-2.5" onClick={onSpellCta}>
                Go to Spell
              </Button>
            )}
          </div>
        )}
      </section>

      {/* Wordmarks shelf */}
      <section className="border-t-2 border-ink/15 pt-4">
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <div className="flex items-baseline gap-2">
            <h3 className="font-display text-base font-extrabold">Wordmarks</h3>
            <span className="text-xs font-medium text-ink/70 tabular-nums">
              {unlockedCount} / {wordmarks.length}
            </span>
          </div>
          <span className="text-xs text-ink/70">
            {isOwner
              ? unlockedCount > 0
                ? needsWalletSignIn
                  ? "Tap any earned to inspect or pin"
                  : "Tap any earned to pin"
                : "Earn milestones as you play"
              : unlockedCount > 0
                ? "Hover or tap to inspect"
                : ""}
          </span>
        </div>

        {visibleWordmarks.length === 0 ? (
          <p className="rounded-xl border-2 border-dashed border-ink/20 bg-paper-dark/30 px-4 py-4 text-center text-sm text-ink/70">
            No Wordmarks unlocked yet.
          </p>
        ) : (
          <div className="grid auto-rows-fr grid-cols-4 gap-2 sm:grid-cols-5">
            {visibleWordmarks.map((wm, idx) => {
              const def = WORDMARK_BY_ID[wm.id];
              const isPinned = pinnedId === wm.id;
              const isSelected = selectedId === wm.id;
              const label = wordmarkLabel(wm.id, wm.tier);
              const tip = wm.progress
                ? `${label} · ${def.description} (${wm.progress.label})`
                : `${label} · ${def.description}`;
              // Align outer columns inward at both grid widths (4-col mobile, 5-col sm+) so
              // tooltips never clip against the Sheet’s walls.
              const colMobile = idx % 4;
              const tipAlign = colMobile === 0 ? "start" : colMobile === 3 ? "end" : "center";
              const colSm = idx % 5;
              const tipSmAlign = colSm === 0 ? "start" : colSm === 4 ? "end" : "center";
              const progressPct = wm.progress
                ? Math.min(100, Math.round((wm.progress.current / Math.max(1, wm.progress.target)) * 100))
                : 0;

              const slotTone = isPinned
                ? "border-teal-ink bg-wash-teal"
                : isSelected
                  ? "border-ink bg-card"
                  : wm.unlocked
                    ? "border-ink/15 bg-card hover:border-ink/50"
                    : "border-dashed border-ink/15 bg-paper-dark/30 hover:border-ink/40";

              return (
                <Tooltip
                  key={wm.id}
                  label={tip}
                  side="top"
                  align={tipAlign}
                  smAlign={tipSmAlign}
                  className="h-full w-full"
                >
                  <button
                    type="button"
                    disabled={isOwner && pinBusy && wm.unlocked}
                    onClick={() => handleMedallionClick(wm)}
                    aria-label={tip}
                    aria-pressed={isOwner && wm.unlocked ? isPinned : undefined}
                    className={`wm-host group relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-xl border-2 px-1.5 py-2.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink ${slotTone}`}
                  >
                    {isPinned && (
                      <span
                        aria-hidden="true"
                        className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-teal-ink"
                      />
                    )}
                    <WordmarkMedallion
                      id={wm.id}
                      tier={wm.tier}
                      size="md"
                      ghost={!wm.unlocked}
                      playing={playingId === wm.id}
                    />
                    <span
                      className={`mt-1.5 line-clamp-1 w-full text-xs leading-tight ${
                        wm.unlocked ? "font-medium text-ink" : "text-ink/70"
                      }`}
                    >
                      {def.name}
                    </span>
                    {/* Flush bottom-edge progress meter keeps every tile uniform in height. */}
                    {wm.progress && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-ink/10"
                      >
                        <span
                          className="block h-full bg-teal-ink transition-[width] duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </span>
                    )}
                  </button>
                </Tooltip>
              );
            })}
          </div>
        )}

        {/* Selected Wordmark detail strip (especially helpful on touch screens) */}
        {selectedState && selectedDef && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-ink/15 bg-card px-3 py-2.5 text-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              <WordmarkMedallion
                id={selectedState.id}
                tier={selectedState.tier}
                size="sm"
                ghost={!selectedState.unlocked}
                playing={playingId === selectedState.id}
              />
              <div className="min-w-0 leading-snug">
                <div className="font-medium text-ink">
                  {wordmarkLabel(selectedState.id, selectedState.tier)}
                  {!selectedState.unlocked && (
                    <span className="ml-1.5 font-normal text-ink/70">· Locked</span>
                  )}
                </div>
                <p className="text-ink/70">{selectedDef.description}</p>
                {selectedState.progress && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-ink/15">
                      <div
                        className="h-full rounded-full bg-teal-ink"
                        style={{
                          width: `${Math.min(100, Math.round((selectedState.progress.current / Math.max(1, selectedState.progress.target)) * 100))}%`,
                        }}
                      />
                    </div>
                    <span className="text-xs font-medium text-ink/70 tabular-nums">
                      {selectedState.progress.label}
                    </span>
                  </div>
                )}
              </div>
            </div>
            {isOwner && selectedState.unlocked && onPin && (
              <div className="flex flex-col items-end gap-1">
                <Button
                  size="sm"
                  variant={pinnedId === selectedState.id ? "ghost" : "teal"}
                  disabled={pinBusy}
                  onClick={() =>
                    onPin(pinnedId === selectedState.id ? null : selectedState.id, {
                      allowWalletPrompt: true,
                    })
                  }
                >
                  {pinnedId === selectedState.id
                    ? needsWalletSignIn
                      ? "Sign in to unpin"
                      : "Unpin"
                    : needsWalletSignIn
                      ? "Sign in to pin"
                      : "Pin"}
                </Button>
                {needsWalletSignIn && (
                  <span className="text-xs text-ink/70">
                    One free signature (no gas) saves pins for 30 days.
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {pinError && (
          <p role="status" className="mt-2 text-xs font-medium text-candy-ink">
            {pinError}
          </p>
        )}
      </section>
    </div>
  );
}
