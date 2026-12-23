"use client";
/**
 * RemindersNudgeSheet — one-time, calm post-action reminders invitation for open-web players,
 * opened by WebRemindersHost after their first onchain mint in a session.
 */
import { useEffect, useState } from "react";
import { useGame } from "../state";
import { useReminderStatus } from "../useReminderStatus";
import { TileCharacter } from "../TileCharacter";
import { Button, Sheet } from "../primitives";
import { Bell, Check, CircleNotch } from "../ui/icons";

export function RemindersNudgeSheet() {
  const { state, openSheet, closeSheet, toast } = useGame();
  const { push, profile, canBrowserPush, canEmailOrTelegram } = useReminderStatus();
  const [askedPush, setAskedPush] = useState(false);
  const done = askedPush && push.state === "on";
  const hasStaked = state.words.some((w) => w.mine && w.staked);
  const altChannelLabel =
    profile.emailEnabled && profile.telegramEnabled
      ? "Email or Telegram"
      : profile.emailEnabled
        ? "Email"
        : "Telegram";

  useEffect(() => {
    if (!done) return;
    toast("Reminders are on", "good");
    const id = window.setTimeout(closeSheet, 900);
    return () => window.clearTimeout(id);
  }, [done, closeSheet, toast]);

  const onEnablePush = () => {
    setAskedPush(true);
    // Must stay synchronous inside the tap so Safari allows Notification.requestPermission().
    push.enable();
  };

  const openProfileReminders = () => {
    openSheet({ kind: "profile", focus: "reminders" });
  };

  return (
    <Sheet open onClose={closeSheet} title="Quiet reminders">
      <div className="flex flex-col items-center gap-4 pb-2 text-center">
        <div className="char-stage flex w-full justify-center py-3">
          <TileCharacter char="A" detail="full" state={done ? "celebrate" : "idle"} size={96} />
        </div>
        <div>
          <h3 className="font-display text-lg font-extrabold">
            {hasStaked ? "Never let your words fall asleep" : "Don’t miss tomorrow’s free letter"}
          </h3>
          <p className="mx-auto mt-1 max-w-[22rem] text-sm leading-relaxed text-ink/70">
            Pick a quiet nudge for your free daily letter, sleepy words, and weekly bounties. No spam, turn off anytime.
          </p>
        </div>

        {push.error && (
          <p role="alert" className="text-xs font-medium text-candy-ink">
            {push.error}
          </p>
        )}

        <div className="flex w-full flex-col items-center gap-2">
          {(canBrowserPush || push.state === "working" || done) && (
            <Button
              full
              size="lg"
              variant="primary"
              onClick={onEnablePush}
              disabled={push.state === "working" || done}
            >
              {done ? (
                <>
                  <Check weight="bold" size={18} /> Reminders are on
                </>
              ) : push.state === "working" ? (
                <>
                  <CircleNotch weight="bold" size={18} className="animate-spin" /> Turning on…
                </>
              ) : (
                <>
                  <Bell weight="bold" size={18} /> Turn on browser reminders
                </>
              )}
            </Button>
          )}

          {canEmailOrTelegram && !done && (
            <Button
              full
              size={canBrowserPush || push.state === "working" ? "md" : "lg"}
              variant={canBrowserPush || push.state === "working" ? "ghost" : "primary"}
              onClick={openProfileReminders}
            >
              {canBrowserPush || push.state === "working"
                ? `Use ${altChannelLabel} instead`
                : `Set up ${altChannelLabel}`}
            </Button>
          )}

          <button
            type="button"
            onClick={closeSheet}
            className="round-btn rounded-lg px-2 py-1 text-sm font-medium text-ink/70 hover:text-ink"
          >
            Not now
          </button>
        </div>
      </div>
    </Sheet>
  );
}
