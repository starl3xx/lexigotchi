"use client";
/**
 * Dismissible Today strip inviting connected wallet players into the Lexigotchi Telegram group.
 *
 * Shown only inside `/play` for real connected wallets (not signed-out visitors or practice mode)
 * and persisted in `localStorage` once joined or dismissed so it stays out of the way for regulars.
 */
import { useEffect, useState } from "react";
import { TELEGRAM_GROUP_URL } from "@/lib/site";
import { Button } from "./primitives";
import { TelegramLogo, X } from "./ui/icons";
import { useGame } from "./state";
import { isSignedOut } from "./signedOut";
import { useOpenUrl } from "./useShare";

export const TG_GROUP_DISMISSED_KEY = "lexigotchi:tg-group-dismissed";

export function TelegramGroupBanner() {
  const { state } = useGame();
  const openUrl = useOpenUrl();
  // Start hidden until mount so SSR and hydration match and regulars never see a flash.
  const [visible, setVisible] = useState(false);

  // Wait until the player has taken a first onchain step (at least one letter, word, or mint)
  // so brand-new wallets see a calm Today screen focused on claiming their free starter letters.
  const hasActivity =
    (state.lower?.some((c) => c > 0) ?? false) ||
    (state.upper?.some((c) => c > 0) ?? false) ||
    (state.words?.length ?? 0) > 0 ||
    (state.mintCount ?? 0) > 0 ||
    state.dailyMinted === true;

  const eligible = Boolean(TELEGRAM_GROUP_URL) && state.chainBacked && !isSignedOut(state) && hasActivity;

  useEffect(() => {
    if (!eligible) {
      setVisible(false);
      return;
    }
    try {
      setVisible(localStorage.getItem(TG_GROUP_DISMISSED_KEY) !== "1");
    } catch {
      setVisible(true);
    }
  }, [eligible]);

  if (!eligible || !visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(TG_GROUP_DISMISSED_KEY, "1");
    } catch {
      /* ignore private-browsing storage errors */
    }
  };

  const join = () => {
    dismiss();
    void openUrl(TELEGRAM_GROUP_URL);
  };

  return (
    <div
      role="region"
      aria-label="Lexigotchi Telegram group"
      className="cel-sm flex items-center gap-3 rounded-2xl bg-card px-3.5 py-2.5"
    >
      <span
        aria-hidden
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-paper text-ink"
      >
        <TelegramLogo size={17} weight="bold" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-display text-sm font-extrabold leading-tight text-ink">
          Join the players’ Telegram group
        </p>
        <p className="mt-0.5 text-xs leading-snug text-ink/70">
          Trade letters, share words, and get early heads-up on drops and weekend Letterpress.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button size="sm" variant="teal" onClick={join}>
          Join ↗
        </Button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss Telegram group banner"
          title="Dismiss"
          className="hit-44 round-btn flex h-8 w-8 items-center justify-center rounded-lg text-ink/70 hover:bg-ink/10 hover:text-ink"
        >
          <X size={15} weight="bold" />
        </button>
      </div>
    </div>
  );
}
