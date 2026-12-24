"use client";
/**
 * Shared Collector View for Lexigotchi’s Profile (`Collector` tab, `mode="owner"`) and
 * Leaderboard Player Peek (`PlayerSheet`, `mode="public"`).
 *
 * Hierarchy:
 * 1. Unified Collector Ledger — hero `N words collected` anchor with nested Dictionary %,
 *    claimed-supply %, and `#rank / players` context, 5-tier Rarity mix with real `TierMark`
 *    stones, and 9 plain-English Collector Vitals.
 * 2. Wordmarks Tray — 6-column square jewel-box slots (4-col mobile), trimmed hover tooltips,
 *    and a persistent calm inspector strip anchored inside the tray.
 * 3. Alphabet A–Z Matrix — live 26-letter coverage (lowercase, UPPERCASE, and 5 Grail letters).
 * 4. Curated 3-Word Showcase — player-picked 3-slot trophy shelf with blank `+ Pick a word`
 *    slots and an inline searchable picker/swapper (falls back to Top 3 on public peeks).
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CardTurn } from "../cards/CardTurn";
import { CardBack } from "../cards/CardBack";
import { SceneFrame, toneOf } from "../scenes/SceneFrame";
import { careState, PrestigeStars } from "./LetterTile";
import { TierMark } from "./TierMark";
import { Tooltip } from "./Tooltip";
import { GameIcon } from "./GameIcon";
import { Button, Pill } from "./primitives";
import { Plus } from "./ui/icons";
import { WordmarkMedallion, wordmarkLabel } from "./WordmarkMedallion";
import type { Gild } from "./TileCharacter";
import type { OwnedWord } from "./state";
import type { Tier } from "@/lib/economy";
import { TIER_MARK_COLOR } from "@/lib/tierMark";
import {
  GRAIL_LETTER_INDICES,
  SHOWCASE_SLOT_COUNT,
  tierRoman,
  WORDMARK_BY_ID,
  type PlayerCollectorResponse,
  type ShowcaseSlots,
  type TopWordCard,
  type WordmarkId,
  type WordmarkState,
} from "@/lib/wordmarks";

const RARITY_ORDER: readonly Tier[] = ["Common", "Uncommon", "Rare", "Legendary", "Mythic"];
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

function fmtPct(pct: number): string {
  if (!pct || pct <= 0) return "0%";
  if (pct >= 10) return `${pct.toFixed(1)}%`;
  if (pct >= 1) return `${pct.toFixed(1)}%`;
  return `${pct.toFixed(2)}%`;
}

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

const ShowcaseWordCard = memo(function ShowcaseWordCard({
  card,
  slotIdx,
  isOwner,
  editing = false,
  onOpen,
  onSwapSlot,
}: {
  card: TopWordCard;
  slotIdx?: number;
  isOwner: boolean;
  editing?: boolean;
  onOpen?: (word: string) => void;
  onSwapSlot?: (slotIdx: number) => void;
}) {
  const owned = toOwnedWord(card, isOwner);
  const face = careState(owned);
  const gild = Math.max(0, Math.min(5, Math.round(card.prestigeLevel))) as Gild;

  return (
    <div
      className={`min-w-0 space-y-1.5 rounded-2xl transition-shadow ${
        editing ? "ring-2 ring-teal-ink ring-offset-2 ring-offset-paper" : ""
      }`}
    >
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
            number={card.number}
            watch
          />
        }
        back={<CardBack word={owned} mini publicView={!isOwner} number={card.number} />}
      />
      <div className="flex min-w-0 items-center justify-between gap-1.5 px-0.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1">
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
        {isOwner && onSwapSlot && slotIdx !== undefined && (
          <button
            type="button"
            onClick={() => onSwapSlot(slotIdx)}
            className="shrink-0 text-xs font-medium text-teal-ink underline hover:opacity-80"
          >
            {editing ? "Done" : "Swap"}
          </button>
        )}
      </div>
    </div>
  );
});

function VitalCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-r border-ink/10 px-3 py-2 text-xs tabular-nums [&:nth-child(2n)]:border-r-0 sm:[&:nth-child(2n)]:border-r sm:[&:nth-child(3n)]:border-r-0">
      <span className="text-ink/70">{label}</span>
      <span className="shrink-0 font-extrabold text-ink">{value}</span>
    </div>
  );
}

export function CollectorView({
  mode,
  data,
  loading = false,
  error = false,
  onPin,
  onSaveShowcase,
  pinBusy = false,
  pinError = null,
  showcaseError = null,
  needsWalletSignIn = false,
  onOpenWord,
  onSpellCta,
}: {
  mode: "owner" | "public";
  data: PlayerCollectorResponse | null;
  loading?: boolean;
  error?: boolean;
  onPin?: (id: WordmarkId | null, opts?: { allowWalletPrompt?: boolean }) => void;
  onSaveShowcase?: (
    slots: ShowcaseSlots,
    opts?: { allowWalletPrompt?: boolean },
  ) => Promise<boolean> | boolean;
  pinBusy?: boolean;
  pinError?: string | null;
  showcaseError?: string | null;
  needsWalletSignIn?: boolean;
  onOpenWord?: (word: string) => void;
  onSpellCta?: () => void;
}) {
  const isOwner = mode === "owner";
  const [selectedId, setSelectedId] = useState<WordmarkId | null>(null);
  const [playingId, setPlayingId] = useState<WordmarkId | null>(null);
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [pickerQuery, setPickerQuery] = useState("");
  // Keep latest confirmed Showcase slot names locally until the parent query catches up so
  // rapid sequential picks across Slots 1 → 2 → 3 can never overwrite an earlier save.
  // Scoped to the account that started the save so an account switch can never inherit stale slots.
  const [savedSlotNames, setSavedSlotNames] = useState<{
    account: string;
    slots: ShowcaseSlots;
  } | null>(null);
  const accountRef = useRef<string | undefined>(data?.account);
  accountRef.current = data?.account;
  const serverSlotsKey = (data?.showcaseSlots ?? []).map((s) => s?.word ?? "").join("|");
  const serverSlotsKeyRef = useRef(serverSlotsKey);
  serverSlotsKeyRef.current = serverSlotsKey;
  const saveSeqRef = useRef(0);

  // Reset transient editor state when switching between accounts
  useEffect(() => {
    saveSeqRef.current += 1;
    setSelectedId(null);
    setEditingSlot(null);
    setPickerQuery("");
    setSavedSlotNames(null);
  }, [data?.account]);

  // Clear local override once fresh server/practice `showcaseSlots` arrive from the parent query
  useEffect(() => {
    setSavedSlotNames(null);
  }, [serverSlotsKey]);

  const wordmarks = data?.wordmarks ?? [];
  const visibleWordmarks = useMemo(
    () => (isOwner ? wordmarks : wordmarks.filter((w) => w.unlocked)),
    [isOwner, wordmarks],
  );

  // Persistent calm default selection inside the Wordmarks tray so the sheet height never jumps
  const activeWordmark: WordmarkState | null = useMemo(() => {
    if (visibleWordmarks.length === 0) return null;
    if (selectedId) {
      const match = visibleWordmarks.find((w) => w.id === selectedId);
      if (match) return match;
    }
    const pinnedId = data?.pinnedWordmark?.id;
    if (pinnedId) {
      const pinMatch = visibleWordmarks.find((w) => w.id === pinnedId);
      if (pinMatch) return pinMatch;
    }
    return visibleWordmarks.find((w) => w.unlocked) ?? visibleWordmarks[0] ?? null;
  }, [visibleWordmarks, selectedId, data?.pinnedWordmark?.id]);

  const ownedCatalog = useMemo(() => data?.ownedCatalog ?? [], [data?.ownedCatalog]);
  const normalizedQuery = pickerQuery.trim().toUpperCase();
  const filteredCatalog = useMemo(
    () =>
      ownedCatalog.filter(
        (w) =>
          !normalizedQuery ||
          w.word.includes(normalizedQuery) ||
          w.tier.toUpperCase().includes(normalizedQuery),
      ),
    [ownedCatalog, normalizedQuery],
  );

  const toggleEditSlot = useCallback((idx: number) => {
    setEditingSlot((prev) => (prev === idx ? null : idx));
    setPickerQuery("");
  }, []);

  if (loading && !data) {
    return (
      <div className="space-y-4 py-4">
        <div className="h-[172px] animate-pulse rounded-2xl border-2 border-ink/10 bg-paper-dark/50" />
        <div className="h-[210px] animate-pulse rounded-2xl border-2 border-ink/10 bg-paper-dark/50" />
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

  const { stats, topWords, pinnedWordmark } = data;
  const rarityMix = stats.rarityMix ?? { Common: 0, Uncommon: 0, Rare: 0, Legendary: 0, Mythic: 0 };
  const raritiesOwned = RARITY_ORDER.filter((t) => rarityMix[t] > 0).length;
  const unlockedCount = wordmarks.filter((w) => w.unlocked).length;
  const pinnedId = pinnedWordmark?.id ?? null;

  const alphabet = data.alphabet && data.alphabet.length === 26 ? data.alphabet : Array.from({ length: 26 }, () => 0 as const);
  let alphabetHeld = 0;
  let grailsHeld = 0;
  for (let i = 0; i < 26; i++) {
    if (alphabet[i] > 0) {
      alphabetHeld += 1;
      if (GRAIL_LETTER_INDICES.has(i)) grailsHeld += 1;
    }
  }

  // Curated 3-slot Showcase state
  const rawSlots: (TopWordCard | null)[] = Array.from(
    { length: SHOWCASE_SLOT_COUNT },
    (_, i) => data.showcaseSlots?.[i] ?? null,
  );
  const activeSavedSlots =
    savedSlotNames && savedSlotNames.account === data.account ? savedSlotNames.slots : null;
  const currentSlotNames: ShowcaseSlots = activeSavedSlots ?? [
    rawSlots[0]?.word ?? null,
    rawSlots[1]?.word ?? null,
    rawSlots[2]?.word ?? null,
  ];
  const chosenCount = currentSlotNames.filter(Boolean).length;

  // Public peeks show curated picks if the player chose any, else gracefully fall back to Top 3
  const publicCards: TopWordCard[] = data.hasCustomShowcase
    ? rawSlots.filter((c): c is TopWordCard => c !== null)
    : topWords.slice(0, SHOWCASE_SLOT_COUNT);

  const activeDef = activeWordmark ? WORDMARK_BY_ID[activeWordmark.id] : null;

  const triggerPlay = (id: WordmarkId) => {
    setPlayingId(null);
    window.requestAnimationFrame(() => setPlayingId(id));
  };

  const handleMedallionClick = (wm: WordmarkState) => {
    setSelectedId(wm.id);
    if (!wm.unlocked) return;
    triggerPlay(wm.id);
    if (isOwner && onPin && !pinBusy && !needsWalletSignIn) {
      onPin(pinnedId === wm.id ? null : wm.id, { allowWalletPrompt: false });
    }
  };

  const commitShowcase = async (next: ShowcaseSlots): Promise<boolean> => {
    if (!onSaveShowcase || pinBusy) return false;
    const saveAccount = data.account;
    const seq = ++saveSeqRef.current;
    const ok = Boolean(await onSaveShowcase(next, { allowWalletPrompt: true }));
    if (!ok) return false;
    // Ignore stale completions if the user switched accounts while the save was in flight.
    if (accountRef.current !== saveAccount || saveSeqRef.current !== seq) return false;
    const nextKey = next.map((s) => s ?? "").join("|");
    setSavedSlotNames(
      serverSlotsKeyRef.current === nextKey ? null : { account: saveAccount, slots: next },
    );
    return true;
  };

  const assignSlotWord = async (slotIdx: number, word: string) => {
    const next: ShowcaseSlots = [...currentSlotNames] as ShowcaseSlots;
    const prevIdx = next.indexOf(word);
    if (prevIdx !== -1 && prevIdx !== slotIdx) {
      next[prevIdx] = next[slotIdx];
    }
    next[slotIdx] = word;
    const ok = await commitShowcase(next);
    if (!ok) return;
    const nextBlank = next.indexOf(null);
    setEditingSlot(nextBlank !== -1 ? nextBlank : null);
    setPickerQuery("");
  };

  const removeSlotWord = async (slotIdx: number) => {
    const next: ShowcaseSlots = [...currentSlotNames] as ShowcaseSlots;
    next[slotIdx] = null;
    const ok = await commitShowcase(next);
    if (!ok) return;
    setEditingSlot(null);
    setPickerQuery("");
  };

  const autoFillShowcase = async () => {
    const topNames = topWords.slice(0, SHOWCASE_SLOT_COUNT).map((w) => w.word);
    const next: ShowcaseSlots = [topNames[0] ?? null, topNames[1] ?? null, topNames[2] ?? null];
    const ok = await commitShowcase(next);
    if (!ok) return;
    setEditingSlot(null);
    setPickerQuery("");
  };

  const clearShowcase = async () => {
    const ok = await commitShowcase([null, null, null]);
    if (!ok) return;
    setEditingSlot(null);
    setPickerQuery("");
  };

  return (
    <div className="space-y-5">
      {/* 1. Unified Collector Ledger */}
      <section className="overflow-hidden rounded-2xl border-2 border-ink/15 bg-card">
        {/* Hero anchor: "N words collected" + subordinate share & standing tray */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/15 px-4 py-3.5">
          <div className="flex items-baseline gap-2">
            <span className="fig text-3xl leading-none tabular-nums">
              {stats.words.toLocaleString("en-US")}
            </span>
            <span className="text-sm font-medium text-ink/70">
              {stats.words === 1 ? "word collected" : "words collected"}
            </span>
          </div>

          <div className="grid w-full grid-cols-3 overflow-hidden rounded-xl border border-ink/15 bg-paper-dark/50 sm:w-auto sm:inline-grid">
            <div className="border-r border-ink/15 px-2.5 py-1.5 text-center sm:px-3.5 sm:text-left">
              <div className="font-display text-sm font-extrabold leading-tight tabular-nums text-ink">
                {fmtPct(stats.dictionaryPct)}
              </div>
              <div className="mt-0.5 text-xs leading-tight text-ink/70">of Dictionary</div>
            </div>
            <div className="border-r border-ink/15 px-2.5 py-1.5 text-center sm:px-3.5 sm:text-left">
              <div className="font-display text-sm font-extrabold leading-tight tabular-nums text-ink">
                {fmtPct(stats.claimedSharePct)}
              </div>
              <div className="mt-0.5 text-xs leading-tight text-ink/70">of claimed words</div>
            </div>
            <div className="px-2.5 py-1.5 text-center sm:px-3.5 sm:text-left">
              <div className="font-display text-sm font-extrabold leading-tight tabular-nums text-ink">
                {stats.rank ? `#${stats.rank.toLocaleString("en-US")}` : "–"}
                {stats.rank && stats.totalPlayers > 0 && (
                  <span className="text-xs font-medium text-ink/70">
                    {" "}
                    / {stats.totalPlayers.toLocaleString("en-US")}
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xs leading-tight text-ink/70">players</div>
            </div>
          </div>
        </div>

        {/* Rarity mix bar + real TierMark stone icons */}
        <div className="border-b border-ink/15 px-4 py-3">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span className="font-medium text-ink">Rarity mix</span>
            <span className="text-ink/70 tabular-nums">
              {raritiesOwned} / 5 rarities
              {raritiesOwned === 5 ? " · Full Spectrum" : ""}
            </span>
          </div>
          <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-ink/10">
            {stats.words > 0 &&
              RARITY_ORDER.map((tier) => {
                const count = rarityMix[tier];
                if (count <= 0) return null;
                return (
                  <span
                    key={tier}
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(2, (count / stats.words) * 100)}%`,
                      backgroundColor: TIER_MARK_COLOR[tier],
                    }}
                  />
                );
              })}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-ink/70 tabular-nums">
            {RARITY_ORDER.map((tier) => (
              <span key={tier} className="inline-flex items-center gap-1.5">
                <TierMark tier={tier} size={13} />
                <span>{tier}</span>
                <span className="font-extrabold text-ink">{rarityMix[tier]}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Plain-English 3-column Collector Vitals */}
        <div className="grid grid-cols-2 bg-paper-dark/40 sm:grid-cols-3">
          <VitalCell label="Daily $WORD share" value={fmtPct(stats.dailySharePct)} />
          <VitalCell
            label="Staked & awake"
            value={stats.staked > 0 ? `${stats.awake} / ${stats.staked}` : "0"}
          />
          <VitalCell
            label="Longest wake streak"
            value={
              stats.bestStreak > 0
                ? `${stats.bestStreak} ${stats.bestStreak === 1 ? "day" : "days"}`
                : "0 days"
            }
          />
          <VitalCell
            label="Words spelled all-time"
            value={stats.spelledAllTime.toLocaleString("en-US")}
          />
          <VitalCell
            label="Earliest card"
            value={stats.earliestCardNumber ? `#${stats.earliestCardNumber.toLocaleString("en-US")}` : "–"}
          />
          <VitalCell label="Gilded or Holo" value={stats.ascendedWords.toLocaleString("en-US")} />
          <VitalCell
            label="Weekly bounties won"
            value={stats.bountyWins.toLocaleString("en-US")}
          />
          <VitalCell label="Jackpots won" value={stats.jackpotWins.toLocaleString("en-US")} />
          <VitalCell
            label="In Collector’s Cases"
            value={stats.casedWords.toLocaleString("en-US")}
          />
        </div>
      </section>

      {/* 2. Wordmarks FIRST — 6-col square jewel-box tray */}
      <section>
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
          <p className="rounded-2xl border-2 border-dashed border-ink/20 bg-paper-dark/30 px-4 py-4 text-center text-sm text-ink/70">
            No Wordmarks unlocked yet.
          </p>
        ) : (
          <div className="rounded-2xl border-2 border-ink/15 bg-paper-dark/40 p-2.5">
            <div className="grid auto-rows-fr grid-cols-4 gap-1.5 sm:grid-cols-6 sm:gap-2">
              {visibleWordmarks.map((wm, idx) => {
                const def = WORDMARK_BY_ID[wm.id];
                const isPinned = pinnedId === wm.id;
                const isSelected = activeWordmark?.id === wm.id;
                const fullLabel = wordmarkLabel(wm.id, wm.tier);
                // Hover tooltip skips repeating the Wordmark title since the tile displays it directly underneath.
                const tierPrefix =
                  def.tiers && wm.unlocked && wm.tier > 0 ? `Tier ${tierRoman(wm.tier)} · ` : "";
                const hoverTip = wm.progress
                  ? `${tierPrefix}${def.description} (${wm.progress.label})`
                  : `${tierPrefix}${def.description}`;
                const ariaTip = `${fullLabel} · ${hoverTip}`;

                // Align edge columns inward at both grid widths (4-col mobile, 6-col sm+) so
                // tooltips never clip against the Sheet’s walls.
                const colMobile = idx % 4;
                const tipAlign = colMobile === 0 ? "start" : colMobile === 3 ? "end" : "center";
                const colSm = idx % 6;
                const tipSmAlign = colSm === 0 ? "start" : colSm === 5 ? "end" : "center";
                const progressPct = wm.progress
                  ? Math.min(100, Math.round((wm.progress.current / Math.max(1, wm.progress.target)) * 100))
                  : 0;

                const slotTone = isPinned
                  ? "border-teal-ink bg-wash-teal"
                  : isSelected
                    ? "border-ink bg-card"
                    : wm.unlocked
                      ? "border-ink/15 bg-card hover:border-ink/50"
                      : "border-dashed border-ink/20 bg-transparent hover:border-ink/50";

                return (
                  <Tooltip
                    key={wm.id}
                    label={hoverTip}
                    side="top"
                    align={tipAlign}
                    smAlign={tipSmAlign}
                    className="h-full w-full"
                  >
                    <button
                      type="button"
                      disabled={isOwner && pinBusy && wm.unlocked}
                      onClick={() => handleMedallionClick(wm)}
                      aria-label={ariaTip}
                      aria-pressed={isOwner && wm.unlocked ? isPinned : undefined}
                      className={`wm-host group relative flex aspect-[1/1.04] h-full w-full flex-col items-center justify-center overflow-hidden rounded-xl border-2 px-1 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink ${slotTone}`}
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

            {/* Persistent inspector anchored cleanly inside the tray */}
            {activeWordmark && activeDef && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-ink/15 bg-card px-3 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2.5">
                  <WordmarkMedallion
                    id={activeWordmark.id}
                    tier={activeWordmark.tier}
                    size="sm"
                    ghost={!activeWordmark.unlocked}
                    playing={playingId === activeWordmark.id}
                  />
                  <div className="min-w-0 leading-snug">
                    <div className="font-medium text-ink">
                      {wordmarkLabel(activeWordmark.id, activeWordmark.tier)}
                      {!activeWordmark.unlocked && (
                        <span className="ml-1.5 font-normal text-ink/70">· Locked</span>
                      )}
                    </div>
                    <p className="text-ink/70">{activeDef.description}</p>
                    {activeWordmark.progress && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-ink/15">
                          <div
                            className="h-full rounded-full bg-teal-ink"
                            style={{
                              width: `${Math.min(100, Math.round((activeWordmark.progress.current / Math.max(1, activeWordmark.progress.target)) * 100))}%`,
                            }}
                          />
                        </div>
                        <span className="text-xs font-medium text-ink/70 tabular-nums">
                          {activeWordmark.progress.label}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                {isOwner && activeWordmark.unlocked && onPin && (
                  <div className="flex flex-col items-end gap-1">
                    <Button
                      size="sm"
                      variant={pinnedId === activeWordmark.id ? "ghost" : "teal"}
                      disabled={pinBusy}
                      onClick={() =>
                        onPin(pinnedId === activeWordmark.id ? null : activeWordmark.id, {
                          allowWalletPrompt: true,
                        })
                      }
                    >
                      {pinnedId === activeWordmark.id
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
          </div>
        )}

        {pinError && (
          <p role="status" className="mt-2 text-xs font-medium text-candy-ink">
            {pinError}
          </p>
        )}
      </section>

      {/* 3. Alphabet A–Z Matrix */}
      <section
        className="border-t-2 border-ink/15 pt-4"
        style={{ contentVisibility: "auto", containIntrinsicSize: "auto 180px" }}
      >
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h3 className="font-display text-base font-extrabold">Alphabet</h3>
            <span className="text-xs font-medium text-ink/70 tabular-nums">
              {alphabetHeld} / 26 held · {grailsHeld} / 5 Grails
            </span>
          </div>
          <span className="text-xs text-ink/70">
            {alphabetHeld >= 26
              ? "Pangram complete"
              : `${26 - alphabetHeld} away from Pangram`}
          </span>
        </div>

        <div className="rounded-2xl border-2 border-ink/15 bg-card p-3">
          <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-[repeat(13,minmax(0,1fr))]">
            {ALPHABET.map((ch, idx) => {
              const lvl = alphabet[idx] ?? 0;
              const isGrail = GRAIL_LETTER_INDICES.has(idx);
              const tileTone =
                lvl === 2
                  ? "border-gold-ink bg-wash-gold font-extrabold text-gold-ink"
                  : lvl === 1
                    ? "border-ink bg-card font-extrabold text-ink"
                    : "border-dashed border-ink/15 bg-paper-dark/40 font-medium text-ink/70 opacity-55";
              const statusDesc =
                lvl === 2 ? "UPPERCASE held" : lvl === 1 ? "lowercase held" : "not held";
              return (
                <div
                  key={ch}
                  aria-label={`${ch}: ${statusDesc}${isGrail ? ", Grail letter" : ""}`}
                  className={`relative flex aspect-square items-center justify-center rounded-lg border-[1.5px] font-display text-sm select-none ${tileTone}`}
                >
                  {lvl === 2 ? ch : ch.toLowerCase()}
                  {isGrail && (
                    <span
                      aria-hidden="true"
                      className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: TIER_MARK_COLOR.Mythic }}
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink/70">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded border border-ink bg-card" />
              Lowercase held
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded border border-gold-ink bg-wash-gold" />
              UPPERCASE held
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: TIER_MARK_COLOR.Mythic }}
              />
              Grail letter (J K Q X Z)
            </span>
          </div>
        </div>
      </section>

      {/* 4. Curated 3-Word Showcase */}
      <section className="border-t-2 border-ink/15 pt-4">
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h3 className="font-display text-base font-extrabold">Showcase</h3>
            <span className="text-xs font-medium text-ink/70 tabular-nums">
              {isOwner
                ? ownedCatalog.length > 0
                  ? `${chosenCount} / ${SHOWCASE_SLOT_COUNT} chosen`
                  : "No words yet"
                : data.hasCustomShowcase
                  ? `${publicCards.length} featured`
                  : publicCards.length > 0
                    ? `Top ${publicCards.length} ${publicCards.length === 1 ? "word" : "words"}`
                    : ""}
            </span>
          </div>
          {isOwner && ownedCatalog.length > 0 && onSaveShowcase && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={pinBusy}
                onClick={() => void autoFillShowcase()}
                className="text-xs font-medium text-teal-ink underline disabled:opacity-50"
              >
                Auto-fill top {Math.min(SHOWCASE_SLOT_COUNT, ownedCatalog.length)}
              </button>
              {chosenCount > 0 && (
                <button
                  type="button"
                  disabled={pinBusy}
                  onClick={() => void clearShowcase()}
                  className="text-xs font-medium text-ink/70 underline disabled:opacity-50"
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </div>

        {isOwner ? (
          ownedCatalog.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-ink/20 bg-paper-dark/30 px-4 py-4 text-center">
              <p className="text-sm text-ink/70">
                Spell your first 5-letter word to showcase it here.
              </p>
              {onSpellCta && (
                <Button size="sm" variant="teal" className="mt-2.5" onClick={onSpellCta}>
                  Go to Spell
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {rawSlots.map((card, idx) =>
                  card ? (
                    <ShowcaseWordCard
                      key={`slot-${idx}-${card.word}`}
                      card={card}
                      slotIdx={idx}
                      isOwner
                      editing={editingSlot === idx}
                      onOpen={onOpenWord}
                      onSwapSlot={onSaveShowcase ? toggleEditSlot : undefined}
                    />
                  ) : (
                    <button
                      key={`blank-${idx}`}
                      type="button"
                      disabled={pinBusy || !onSaveShowcase}
                      onClick={() => {
                        setEditingSlot((prev) => (prev === idx ? null : idx));
                        setPickerQuery("");
                      }}
                      className={`flex aspect-[16/10] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-3 py-4 text-center transition-colors ${
                        editingSlot === idx
                          ? "border-solid border-teal-ink bg-wash-teal text-teal-ink"
                          : "border-ink/30 bg-paper-dark/40 text-ink/70 hover:border-teal-ink hover:bg-wash-teal hover:text-teal-ink"
                      }`}
                    >
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-current">
                        <Plus size={16} weight="bold" aria-hidden />
                      </span>
                      <span className="text-xs font-medium">Pick a word</span>
                      <span className="text-xs opacity-75">Slot {idx + 1} of 3</span>
                    </button>
                  ),
                )}
              </div>

              {/* Inline searchable Showcase word picker drawer */}
              {editingSlot !== null && onSaveShowcase && (
                <div className="cel-sm mt-3 rounded-2xl bg-card p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-sm font-extrabold text-ink">
                      Choose word for Slot {editingSlot + 1}
                    </span>
                    <div className="flex items-center gap-3">
                      {currentSlotNames[editingSlot] && (
                        <button
                          type="button"
                          disabled={pinBusy}
                          onClick={() => void removeSlotWord(editingSlot)}
                          className="text-xs font-medium text-candy-ink underline disabled:opacity-50"
                        >
                          Remove word
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSlot(null);
                          setPickerQuery("");
                        }}
                        className="text-xs font-medium text-ink/70 underline"
                      >
                        Done
                      </button>
                    </div>
                  </div>

                  {needsWalletSignIn && (
                    <p className="mb-2 text-xs text-ink/70">
                      Saving asks for one free wallet signature (no gas, lasts 30 days).
                    </p>
                  )}

                  {showcaseError && (
                    <p role="status" className="mb-2 text-xs font-medium text-candy-ink">
                      {showcaseError}
                    </p>
                  )}

                  {ownedCatalog.length > 6 && (
                    <input
                      type="text"
                      value={pickerQuery}
                      onChange={(e) => setPickerQuery(e.target.value)}
                      placeholder="Filter your words…"
                      aria-label="Filter your words"
                      className="mb-2.5 w-full rounded-xl border-2 border-ink/20 bg-paper px-3 py-1.5 text-xs text-ink outline-none focus:border-ink"
                    />
                  )}

                  {filteredCatalog.length === 0 ? (
                    <p className="py-3 text-center text-xs text-ink/70">No matching words.</p>
                  ) : (
                    <div className="ink-scroll grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-3">
                      {filteredCatalog.map((w) => {
                        const slotPos = currentSlotNames.indexOf(w.word);
                        const isHere = slotPos === editingSlot;
                        const detail =
                          w.prestigeLevel >= 5
                            ? "Holo"
                            : w.prestigeLevel > 0
                              ? `G${w.prestigeLevel}`
                              : w.cased
                                ? "Cased"
                                : w.number
                                  ? `#${w.number}`
                                  : w.tier;
                        return (
                          <button
                            key={w.word}
                            type="button"
                            disabled={pinBusy}
                            onClick={() => void assignSlotWord(editingSlot, w.word)}
                            className={`flex items-center justify-between gap-1.5 rounded-xl border-2 px-2.5 py-2 text-left text-xs transition-colors disabled:opacity-50 ${
                              slotPos !== -1
                                ? "border-teal-ink bg-wash-teal"
                                : "border-ink/15 bg-paper hover:border-ink"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <TierMark tier={w.tier} size={12} />
                                <span className="truncate font-display font-extrabold text-ink">
                                  {w.word}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-xs text-ink/70">{detail}</div>
                            </div>
                            {slotPos !== -1 && (
                              <span className="shrink-0 text-xs font-medium text-teal-ink">
                                {isHere ? "Here" : `#${slotPos + 1}`}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              {showcaseError && editingSlot === null && (
                <p role="status" className="mt-2 text-xs font-medium text-candy-ink">
                  {showcaseError}
                </p>
              )}
            </>
          )
        ) : publicCards.length > 0 ? (
          <div
            className={`grid gap-3 ${
              publicCards.length === 1
                ? "max-w-[300px] grid-cols-1"
                : publicCards.length === 2
                  ? "grid-cols-1 sm:grid-cols-2"
                  : "grid-cols-1 sm:grid-cols-3"
            }`}
          >
            {publicCards.map((card) => (
              <ShowcaseWordCard
                key={card.word}
                card={card}
                isOwner={false}
                onOpen={onOpenWord}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border-2 border-dashed border-ink/20 bg-paper-dark/30 px-4 py-4 text-center text-sm text-ink/70">
            No words claimed yet.
          </p>
        )}
      </section>
    </div>
  );
}
