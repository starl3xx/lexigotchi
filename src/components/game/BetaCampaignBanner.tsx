"use client";
/**
 * Dismissible Today banner announcing the Dec 22 Base mainnet launch and the 7-step testnet
 * beta checklist that awards the gift-only Holidays 2026 card face on mainnet.
 *
 * Shown only on Base Sepolia testnet while the snapshot window is open (`isBetaCampaignOpen()`).
 * Dismissed state lives in localStorage; the checklist stays reachable from More anytime.
 */
import { useEffect, useState } from "react";
import { BETA_REWARD_NAME, isBetaCampaignOpen, MAINNET_LAUNCH_LABEL } from "@/lib/betaCampaign";
import { Button } from "./primitives";
import { GameIcon } from "./GameIcon";
import { X } from "./ui/icons";
import { useGame } from "./state";
import { useBetaCampaign } from "./useBetaCampaign";

export const BETA_BANNER_DISMISSED_KEY = "lexigotchi:dec22-beta-banner-dismissed";

const BANNER_TONE = {
  open: "bg-wash-gold",
  done: "bg-wash-teal",
} as const;

export function BetaCampaignBanner() {
  const { state, openSheet } = useGame();
  const beta = useBetaCampaign();
  const [visible, setVisible] = useState(false);

  const eligible = state.chainBacked && isBetaCampaignOpen();

  useEffect(() => {
    if (!eligible) {
      setVisible(false);
      return;
    }
    try {
      setVisible(localStorage.getItem(BETA_BANNER_DISMISSED_KEY) !== "1");
    } catch {
      setVisible(true);
    }
  }, [eligible]);

  if (!eligible || !visible) return null;

  const summary = beta.data?.summary ?? null;
  const complete = Boolean(summary?.complete);

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(BETA_BANNER_DISMISSED_KEY, "1");
    } catch {
      /* ignore private-browsing storage errors */
    }
  };

  return (
    <div
      role="region"
      aria-label={`Base mainnet launches ${MAINNET_LAUNCH_LABEL}`}
      className={`cel-sm flex items-center gap-3 rounded-2xl px-3.5 py-2.5 ${BANNER_TONE[complete ? "done" : "open"]}`}
    >
      <span
        aria-hidden
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-card"
      >
        <GameIcon name="gift" size={18} surface="light" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-display text-sm font-extrabold leading-tight text-ink">
          {complete
            ? `${BETA_REWARD_NAME} unlocked for ${MAINNET_LAUNCH_LABEL}`
            : `Base mainnet opens ${MAINNET_LAUNCH_LABEL}`}
        </p>
        <p className="mt-0.5 text-xs leading-snug text-ink/70">
          {complete
            ? "You finished all 7 beta steps. Your free card face arrives on mainnet."
            : summary
              ? `${summary.doneCount} of ${summary.totalCount} beta steps done for the free ${BETA_REWARD_NAME} card face.`
              : `Finish 7 quick beta steps to get the limited ${BETA_REWARD_NAME} card face free on mainnet.`}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button size="sm" variant={complete ? "teal" : "gold"} onClick={() => openSheet({ kind: "betaCampaign" })}>
          {complete ? "View" : "Checklist"}
        </Button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss Opening Night banner"
          title="Dismiss"
          className="hit-44 round-btn flex h-8 w-8 items-center justify-center rounded-lg text-ink/70 hover:bg-ink/10 hover:text-ink"
        >
          <X size={15} weight="bold" />
        </button>
      </div>
    </div>
  );
}
