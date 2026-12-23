"use client";
/**
 * The Today tab's letters card, second only to the words (starl3xx, 2026-11-24: "Top right (second)
 * should be letters: daily letter plus the players' loose letters (uppercase first) to a limit,
 * with a Spell button and/or a mint more").
 *
 * Today's free letter (pull it, see it, or how to unlock it), then the loose letters as tiles,
 * UPPERCASE first (they spell words that earn), each with its count; a lowercase tile opens the roll
 * to raise it, as in the Bag. Past the limit, one tile says how many more and opens the Bag. Then
 * the two ways forward: Spell (when the letters spell a word now) and Mint more.
 */
import { useEffect, useState } from "react";
import { useAccount, useBalance } from "wagmi";
import { Button, Card, Countdown, SectionTitle } from "./primitives";
import { LetterTile } from "./LetterTile";
import { DailyUnlock, useDailyEligibility } from "./DailyUnlock";
import { Bell, Check, X } from "./ui/icons";
import { GameIcon } from "./GameIcon";
import { idxToChar, useGame } from "./state";
import { useCanSpell, useEmptyStageCase } from "./useTodayPlan";
import { wordsUnknown } from "./WordsPending";
import { useReminderStatus } from "./useReminderStatus";
import { NETWORK } from "@/lib/onchain/network";

export const REMINDERS_ROW_DISMISSED_KEY = "lexigotchi:reminders-row-dismissed:v1";

/** Letter tiles before the "+N" tile: two rows of six on a phone. */
const SHOWN = 12;

export function TodayLetters() {
  const g = useGame();
  const { state } = g;
  const { address } = useAccount();
  const daily = useDailyEligibility();
  // Spelling uses the connected wallet's own letters, and only a word nobody owns (useTodayPlan).
  const canSpell = useCanSpell();
  const stage = useEmptyStageCase();
  const freePackReady =
    state.chainBacked && daily.eligible && Boolean(g.freeLetters && !g.freeLetters.packTaken && !g.freeLetters.packStop);
  const freeDailyReady = daily.eligible && !state.dailyMinted && !(g.freeLetters && (g.freeLetters.done || g.freeLetters.stop));
  const { data: ethBalance } = useBalance({
    address,
    chainId: NETWORK.id,
    query: { enabled: Boolean(address && state.chainBacked && (freePackReady || freeDailyReady)) },
  });
  const needsGasNote = state.chainBacked && (freePackReady || freeDailyReady) && ethBalance?.value === 0n;
  if (state.status !== "ready") return null;

  const loose = [
    ...state.upper.map((c, i) => ({ i, c, upper: true })),
    ...state.lower.map((c, i) => ({ i, c, upper: false })),
  ].filter((l) => l.c > 0);
  const total = loose.reduce((s, l) => s + l.c, 0);
  const over = loose.length > SHOWN;
  const shown = over ? loose.slice(0, SHOWN - 1) : loose;
  // The "+N" counts letters, not kinds of letter: an e×3 that didn't fit is three more.
  const hidden = loose.slice(shown.length).reduce((s, l) => s + l.c, 0);
  // One loud "get letters" button on Today at a time. With no word of the player's own on stage, the
  // empty stage asks for letters when they have none or too few ("start", "more"); otherwise (their
  // words on stage, or all in a linked wallet) this card asks, unless they can spell already or have
  // a free pack or daily waiting right above.
  const stageAsks = !state.words.some((w) => w.mine) && (stage === "start" || stage === "more");
  const mintLoud = !canSpell && !stageAsks && !freePackReady && !freeDailyReady;

  return (
    <Card>
      <SectionTitle action={<span className="text-xs font-medium text-ink/70">{total} loose</span>}>Your letters</SectionTitle>

      {/* free starter pack of 5: shown right on Today once verified, until opened */}
      {freePackReady && (
        <div className="mb-2.5 flex items-center justify-between gap-3 rounded-xl border-2 border-ink/20 bg-wash-teal p-2.5">
          <div className="min-w-0 text-sm text-ink/70">
            <span className="font-medium text-ink">Your free pack of 5 is ready.</span>
            <div className="text-xs text-ink/70">Five letters, on the house.</div>
          </div>
          <Button variant="primary" size="sm" onClick={() => g.openPack()}>
            Open free
          </Button>
        </div>
      )}

      {/* today's free letter */}
      <div className="mb-3 rounded-xl border-2 border-dashed border-ink/25 p-2.5">
        {state.dailyMinted ? (
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-ink/70">
              {/* the letter today's daily gave, when this browser saw it */}
              {state.dailyLetter != null && (
                <LetterTile char={idxToChar(state.dailyLetter)} size={30} title={`Today’s letter: ${idxToChar(state.dailyLetter).toLowerCase()}`} />
              )}
              <span>
                Today’s free letter: claimed <Check weight="bold" size={13} className="inline text-teal-ink" />
                {/* streak is a mock-only stat: on chain it would always read 0, which looks broken */}
                {!state.chainBacked && (
                  <span data-practice-only>
                    {" "}· streak <GameIcon name="burn" size={13} className="inline align-[-2px]" /> {state.streak}
                  </span>
                )}
              </span>
            </span>
            <span className="shrink-0 text-xs text-ink/70">
              {/* the 10th was the last: no countdown to a letter that isn't coming */}
              {g.freeLetters?.done ? "your last free one" : <>next in <Countdown /></>}
            </span>
          </div>
        ) : daily.eligible && g.freeLetters && (g.freeLetters.done || g.freeLetters.stop) ? (
          // All 10 taken, or free letters have stopped for everyone (decisions.md #21).
          <p className="text-sm text-ink/70">
            {g.freeLetters.done
              ? `You’ve had all ${g.freeLetters.dailyLimit} free daily letters. Packs of 5 are always for sale.`
              : g.freeLetters.stop === "dictionary"
                ? "The dictionary is nearly full, so free letters have ended. Packs are still for sale."
                : "All the free letters have been given out. Packs are still for sale."}
          </p>
        ) : !daily.eligible ? (
          // A signed-out web player can't claim it from here: the shared DailyUnlock offers both
          // identities (Farcaster, or a Coinbase-verified wallet). Inside a Farcaster client the
          // viewer is signed in already, so this never shows there.
          <DailyUnlock />
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm text-ink/70">
              <span className="font-medium text-ink">Your free letter is ready.</span>
              <div className="text-xs text-ink/70">
                {g.freeLetters?.dailyLeft != null
                  ? `${g.freeLetters.dailyLeft} of your ${g.freeLetters.dailyLimit} free daily letters left`
                  : "One a day, on the house"}
              </div>
            </div>
            <Button
              variant={freePackReady ? "ghost" : "primary"}
              size="sm"
              onClick={() => {
                const idx = g.dailyMint();
                // "pending" = the onchain flow started; only a real null means "already pulled".
                if (idx === null) g.toast("Already claimed today", "info");
              }}
            >
              Pull
            </Button>
          </div>
        )}
        {needsGasNote && (
          <p className="mt-2 border-t border-dashed border-ink/15 pt-1.5 text-xs text-ink/70">
            Free in $WORD · needs a tiny bit of ETH on Base for gas.
          </p>
        )}
      </div>

      {/* the loose letters, UPPERCASE first */}
      {loose.length === 0 ? (
        <p className="py-2 text-center text-sm text-ink/70">
          {freePackReady ? (
            "No loose letters yet. Open your free pack above to get started."
          ) : (
            <>
              {/* "yet" is for a newcomer; while the words still load, the player may well have some */}
              No loose letters{state.words.length > 0 || wordsUnknown(state) ? " right now" : " yet"}. Mint a pack of 5
              {state.dailyMinted ? "" : ", or take your free letter"}.
            </>
          )}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2 md:gap-2.5">
          {shown.map((l) => {
            const props = {
              char: idxToChar(l.i),
              upper: l.upper,
              count: l.c,
              title: l.upper ? `${idxToChar(l.i)} (raised)` : `Raise ${idxToChar(l.i).toLowerCase()} → ${idxToChar(l.i)}`,
              onClick: l.upper ? undefined : () => g.openSheet({ kind: "roll", target: { kind: "loose", idx: l.i } }),
            };
            // Phones: six tiles a row. Wider screens: bigger tiles, as in the Bag.
            return (
              <div key={`${l.upper ? "U" : "l"}${l.i}`}>
                <div className="md:hidden">
                  <LetterTile {...props} />
                </div>
                <div className="hidden md:block">
                  <LetterTile {...props} size={52} />
                </div>
              </div>
            );
          })}
          {hidden > 0 && (
            <button
              onClick={() => g.nav("bag", "letters")}
              aria-label={`${hidden} more letters in your Collection`}
              className="cel-sm press grid h-11 w-11 place-items-center rounded-lg bg-card font-display text-sm font-extrabold text-ink/70 md:h-[52px] md:w-[52px]"
            >
              +{hidden}
            </button>
          )}
        </div>
      )}

      <div className="mt-3 flex gap-2">
        {canSpell && (
          <Button variant="teal" className="flex-1" onClick={() => g.nav("claim")}>
            Spell a word
          </Button>
        )}
        <Button variant={mintLoud ? "primary" : "ghost"} className="flex-1" onClick={() => g.nav("mint")}>
          {total > 0 ? "Mint more" : "Mint letters"}
        </Button>
      </div>

      <ReminderSetupRow hasActivity={total > 0 || state.words.length > 0 || state.mintCount > 0 || state.dailyMinted} />
    </Card>
  );
}

/**
 * Quiet, dismissible 1-line reminders row for connected wallets that have taken a first step
 * and don't yet have any reminder channel turned on.
 */
function ReminderSetupRow({ hasActivity }: { hasActivity: boolean }) {
  const { state, openSheet } = useGame();
  const { waiting, hasAnyChannel, canOfferAny } = useReminderStatus();
  const [visible, setVisible] = useState(false);

  const eligible = state.chainBacked && hasActivity && !waiting && !hasAnyChannel && canOfferAny;

  useEffect(() => {
    if (!eligible) {
      setVisible(false);
      return;
    }
    try {
      setVisible(localStorage.getItem(REMINDERS_ROW_DISMISSED_KEY) !== "1");
    } catch {
      setVisible(true);
    }
  }, [eligible]);

  if (!eligible || !visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(REMINDERS_ROW_DISMISSED_KEY, "1");
    } catch {
      /* ignore private-browsing storage errors */
    }
  };

  const hasStaked = state.words.some((w) => w.mine && w.staked);

  return (
    <div className="mt-3 flex items-center justify-between gap-2 border-t border-dashed border-ink/15 pt-2.5 text-xs text-ink/70">
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <Bell weight="bold" size={13} className="shrink-0 text-ink/70" />
        <span className="truncate">
          {hasStaked ? "Want a nudge before a word gets sleepy?" : "Want a nudge for tomorrow’s free letter?"}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => openSheet({ kind: "profile", focus: "reminders" })}
          className="font-medium text-teal-ink underline underline-offset-2"
        >
          Set up
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss reminders suggestion"
          className="round-btn flex h-6 w-6 items-center justify-center rounded-md text-ink/70 hover:bg-ink/10 hover:text-ink"
        >
          <X size={12} weight="bold" />
        </button>
      </span>
    </div>
  );
}
