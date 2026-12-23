"use client";
/**
 * Tactile Wordmark Unlock Toast:
 * Watches the connected player’s Wordmark tiers and celebrates genuinely NEW unlocks (or tier
 * upgrades I → II → III) with a crisp card-paper toast, the engraved medallion’s lock-in + Icon
 * Moment, and a 1-tap `Pin it` button.
 *
 * First load on a fresh browser seeds already-earned Wordmarks silently so returning players are
 * never spammed with historical unlocks.
 */
import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { NETWORK } from "@/lib/onchain/network";
import { play, soundOn } from "@/lib/sound";
import { WORDMARK_BY_ID, type WordmarkId, type WordmarkTier } from "@/lib/wordmarks";
import { Button } from "./primitives";
import { X } from "./ui/icons";
import { useGame } from "./state";
import { usePlayerCollector, useWordmarkPrefs } from "./useWordmarks";
import { WordmarkMedallion, wordmarkLabel } from "./WordmarkMedallion";

interface QueuedUnlock {
  id: WordmarkId;
  tier: 1 | 2 | 3;
  upgraded: boolean;
}

const storageKey = (account: string) => `lexigotchi:wordmarks:seen:${NETWORK.id}:${account.toLowerCase()}`;

function readSeen(account: string): Record<string, number> | null {
  try {
    const raw = localStorage.getItem(storageKey(account));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, number>) : null;
  } catch {
    return null;
  }
}

function writeSeen(account: string, map: Record<string, number>): void {
  try {
    localStorage.setItem(storageKey(account), JSON.stringify(map));
  } catch {
    /* ignore private-mode storage errors */
  }
}

export function WordmarkUnlockToast() {
  const g = useGame();
  const { address } = useAccount();
  const collector = usePlayerCollector(g.state.chainBacked ? address : null);
  const wmPrefs = useWordmarkPrefs();
  const [queue, setQueue] = useState<QueuedUnlock[]>([]);

  useEffect(() => {
    const data = collector.data;
    if (!g.state.chainBacked || !data || !data.live || !data.account) return;

    const current: Record<string, number> = {};
    for (const wm of data.wordmarks) {
      if (wm.unlocked && wm.tier > 0) current[wm.id] = wm.tier;
    }

    const prev = readSeen(data.account);
    if (!prev) {
      // First visit in this browser: seed silently without spamming past unlocks.
      writeSeen(data.account, current);
      return;
    }

    const fresh: QueuedUnlock[] = [];
    for (const wm of data.wordmarks) {
      if (!wm.unlocked || wm.tier === 0) continue;
      const oldTier = (prev[wm.id] ?? 0) as WordmarkTier;
      if (wm.tier > oldTier) {
        fresh.push({ id: wm.id, tier: wm.tier as 1 | 2 | 3, upgraded: oldTier > 0 });
      }
    }

    // Merge monotonically so temporary RPC blips never re-trigger an older toast.
    const merged: Record<string, number> = { ...prev };
    for (const [k, v] of Object.entries(current)) {
      merged[k] = Math.max(merged[k] ?? 0, v);
    }
    writeSeen(data.account, merged);

    if (fresh.length > 0) {
      setQueue((q) => [...q, ...fresh]);
    }
  }, [collector.data, g.state.chainBacked]);

  const active = queue[0] ?? null;

  // Play a crisp tactile sound cue + auto-dismiss after 9s if untouched.
  useEffect(() => {
    if (!active) return;
    if (soundOn()) play("stamp", { gain: 0.75 });
    const timer = window.setTimeout(() => {
      setQueue((q) => q.slice(1));
    }, 9_000);
    return () => window.clearTimeout(timer);
  }, [active]);

  if (!active) return null;

  const def = WORDMARK_BY_ID[active.id];
  const label = wordmarkLabel(active.id, active.tier);

  const dismiss = () => setQueue((q) => q.slice(1));
  const pinNow = async () => {
    const ok = await wmPrefs.pinWordmark(active.id);
    if (ok) {
      collector.refetch();
      g.toast(`${label} pinned to your profile`, "good");
    }
    dismiss();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[65] flex justify-center px-3 md:bottom-5 md:justify-end md:px-6"
    >
      <div className="wm-host pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl border-[3px] border-ink bg-card px-3.5 py-3 shadow-cel">
        <WordmarkMedallion id={active.id} tier={active.tier} size="sm" lockIn playing />
        <div className="min-w-0 flex-1 leading-snug">
          <div className="text-xs font-medium text-teal-ink">
            {active.upgraded ? "Wordmark leveled up!" : "Wordmark unlocked!"}
          </div>
          <div className="truncate font-display text-sm font-extrabold text-ink">{label}</div>
          <div className="line-clamp-1 text-xs text-ink/70">{def.description}</div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            size="sm"
            variant="teal"
            disabled={wmPrefs.saving}
            onClick={() => void pinNow()}
          >
            Pin it
          </Button>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss Wordmark notice"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink/70 hover:bg-ink/5 hover:text-ink"
          >
            <X size={14} weight="bold" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
