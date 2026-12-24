"use client";
/**
 * Tactile Wordmark Unlock Toast:
 * Watches the connected player’s Wordmark tiers and celebrates genuinely NEW unlocks (or tier
 * upgrades I → II → III) with a crisp card-paper toast, the engraved medallion’s lock-in + Icon
 * Moment, and a 1-tap `Pin it` button.
 *
 * Also refreshes the player’s collector card (bypassing edge cache) right after a daily wake
 * finishes so Clockwork streaks and unlock ratchets persist immediately without waiting for the
 * player to open their Profile.
 */
import { useEffect, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { NETWORK } from "@/lib/onchain/network";
import { play, soundOn } from "@/lib/sound";
import { WORDMARK_BY_ID, type WordmarkId, type WordmarkTier } from "@/lib/wordmarks";
import { Button } from "./primitives";
import { X } from "./ui/icons";
import { useGame } from "./state";
import { bustPlayerCollector, usePlayerCollector, useWordmarkPrefs } from "./useWordmarks";
import { useWakeRun } from "./wake/wakeRun";
import { WordmarkMedallion, wordmarkLabel } from "./WordmarkMedallion";

interface QueuedUnlock {
  account: string;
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
  const addrLower = address?.toLowerCase() ?? null;
  const wake = useWakeRun();
  // Defer background unlock polling briefly after `/play` mounts so initial game boot requests
  // (`/api/world`, bag reads) get full network priority; wake landings activate immediately.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (wake?.phase === "landed") {
      setReady(true);
      return;
    }
    const timer = window.setTimeout(() => setReady(true), 2_500);
    return () => window.clearTimeout(timer);
  }, [wake?.phase]);
  const collector = usePlayerCollector(g.state.chainBacked && ready ? addrLower : null);
  const wmPrefs = useWordmarkPrefs({ loadPrefs: false });
  const [queue, setQueue] = useState<QueuedUnlock[]>([]);
  const lastWakeId = useRef<number | null>(null);

  // Clear any pending unlock toasts immediately whenever the connected wallet changes or disconnects
  // so a toast from wallet A can never linger or pin onto wallet B.
  useEffect(() => {
    setQueue([]);
  }, [addrLower]);

  // After a daily wake lands onchain, immediately bust cache and refetch so today's Clockwork
  // wake day is verified live onchain and recorded immediately.
  useEffect(() => {
    if (!g.state.chainBacked || !addrLower) return;
    if (wake?.phase !== "landed" || wake.id === lastWakeId.current) return;
    lastWakeId.current = wake.id;
    bustPlayerCollector(addrLower);
    if (ready) void collector.refetch();
    else setReady(true);
  }, [g.state.chainBacked, addrLower, wake?.phase, wake?.id, ready, collector]);

  useEffect(() => {
    const data = collector.data;
    if (!g.state.chainBacked || !addrLower || !data || !data.live || !data.account) return;
    const acct = data.account.toLowerCase();

    const current: Record<string, number> = {};
    for (const wm of data.wordmarks) {
      if (wm.unlocked && wm.tier > 0) current[wm.id] = wm.tier;
    }

    const prev = readSeen(acct);
    if (!prev) {
      // First visit in this browser: seed silently without spamming past unlocks.
      writeSeen(acct, current);
      return;
    }

    const fresh: QueuedUnlock[] = [];
    for (const wm of data.wordmarks) {
      if (!wm.unlocked || wm.tier === 0) continue;
      const oldTier = (prev[wm.id] ?? 0) as WordmarkTier;
      if (wm.tier > oldTier) {
        fresh.push({ account: acct, id: wm.id, tier: wm.tier as 1 | 2 | 3, upgraded: oldTier > 0 });
      }
    }

    // Merge monotonically so temporary RPC blips never re-trigger an older toast.
    const merged: Record<string, number> = { ...prev };
    for (const [k, v] of Object.entries(current)) {
      merged[k] = Math.max(merged[k] ?? 0, v);
    }
    writeSeen(acct, merged);

    if (fresh.length > 0) {
      setQueue((q) => [...q.filter((item) => item.account === acct), ...fresh]);
    }
  }, [collector.data, g.state.chainBacked, addrLower]);

  const currentAcct = collector.data?.account?.toLowerCase() ?? null;
  const active =
    addrLower && currentAcct && queue[0]?.account === currentAcct ? queue[0] : null;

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
    if (!addrLower || active.account !== currentAcct) {
      dismiss();
      return;
    }
    const ok = await wmPrefs.pinWordmark(active.id, { allowWalletPrompt: true });
    if (ok) {
      collector.refetch();
      g.toast(`${label} pinned to your profile`, "good");
      dismiss();
    } else if (!wmPrefs.needsWalletSignIn) {
      g.toast("Couldn’t pin right now. Try again or pin from your profile.", "bad");
    }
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
          <div className="truncate font-display text-sm font-extrabold text-ink">{label}</div>
          <div className="line-clamp-1 text-xs font-medium text-teal-ink">
            {active.upgraded ? "Wordmark leveled up!" : "Wordmark unlocked!"}
          </div>
          <div className="line-clamp-1 text-xs text-ink/70">{def.description}</div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            size="sm"
            variant="teal"
            disabled={wmPrefs.saving}
            onClick={() => void pinNow()}
          >
            {wmPrefs.needsWalletSignIn ? "Sign in to pin" : "Pin it"}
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
