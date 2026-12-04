"use client";
/**
 * A player's words for the Jackpot page: "Your 26 words in the running", and the bounty half's
 * "Your 3 words in the bounty" (starl3xx, 2026-11-29). The rules are inTheRunning.ts.
 *
 * - **Every word shows.** A word that counts is a chip; one that doesn't is the same chip dimmed
 *   (a dashed outline, its name in secondary ink) with a mark for why where there is one: asleep,
 *   or for sale. A tap opens the word, as everywhere (useOpenWord).
 * - **What puts a word back in is one tap under them:** "Wake all N" (useWake, the one way a Wake
 *   button wakes: game/wake) for the asleep and the sleepy, and "Stake X" for the connected
 *   wallet's own unstaked words. There is no batch stake: each Stake is its own send. A word for
 *   sale, or one in another of the player's wallets, gets a line saying so and no button.
 * - **"Wake all" only where it is all** (`wakeAllCovers`): it wakes every sleepy word the player
 *   has, so a card that lists some of them (the bounty's) gives each its own "Wake X" instead.
 * - **Unknown is not "none":** while the words load, or after their read failed, it says so and
 *   counts nothing.
 */
import { useMemo, type ReactNode } from "react";
import { Button, Card, SectionTitle } from "./primitives";
import { GameIcon } from "./GameIcon";
import { feedAllLabel, wordsToFeed } from "./feedAll";
import { isSignedOut } from "./signedOut";
import { hunger, useGame, type OwnedWord } from "./state";
import { runningWords, wakeAllCovers, type OutWhy } from "./inTheRunning";
import { useForSale } from "./useForSale";
import { useOpenWord } from "./useDictionary";
import { useTierOf } from "./useRarity";
import { useWake } from "./wake/wakeRun";
import { useWakeCost } from "./useWakeCost";
import { usePrefersReducedMotion } from "./motionPrefs";
import { rarestFirstBy } from "@/lib/market/deals";

/** Stake (or single Wake) buttons shown before "N more": a row of buttons, not the whole Collection. */
const STAKE_SHOWN = 3;

/** What a dimmed word's chip says to a screen reader, and on a mouse's hover. */
const WHY_SAID: Record<OutWhy, string> = {
  asleep: "asleep",
  unstaked: "not staked",
  forSale: "for sale in the Market",
  away: "in another of your wallets",
};

/** One word, or "N words": "GRAPE is", "3 words are". */
function who(list: readonly OwnedWord[], one: string, many: string): string {
  return list.length === 1 ? `${list[0].word} ${one}` : `${list.length} words ${many}`;
}

export function RunningWords({
  words,
  heading,
  intro,
  sitsOut,
  putIn,
  empty,
  children,
}: {
  /** The words this card is about: every word, or the bounty's matching words. */
  words: readonly OwnedWord[];
  /** The card's title for this many words in, or null while that isn't known. */
  heading: (n: number | null) => string;
  /** What counts, in a line under the title. */
  intro: ReactNode;
  /** What an asleep word sits out ("the jackpot", "this week’s bounty"). */
  sitsOut: string;
  /** Where staking puts a word ("in the running", "in the bounty"). */
  putIn: string;
  /** What shows when there are no words to list. */
  empty: ReactNode;
  /** More rows under the actions (the bounty's words to spell). */
  children?: ReactNode;
}) {
  const g = useGame();
  const { state } = g;
  const tierOf = useTierOf();
  const forSale = useForSale();
  const openWord = useOpenWord();
  const wake = useWake();
  const reduced = usePrefersReducedMotion();

  const signedOut = isSignedOut(state);
  const known = state.status === "ready" && !state.wordsLoading && !state.wordsError;
  const r = useMemo(() => {
    const order = rarestFirstBy(tierOf);
    const sorted = [...words].sort((a, b) => order(a.word, b.word));
    return runningWords(sorted, { forSale: new Set(forSale.keys()) });
  }, [words, forSale, tierOf]);

  const asleep = r.out.filter((o) => o.why === "asleep").map((o) => o.word);
  const sleepy = r.sleepy.filter((w) => r.toWake.includes(w));
  const listed = r.out.filter((o) => o.why === "forSale").map((o) => o.word);
  const away = r.out.filter((o) => o.why === "away").map((o) => o.word);
  // one "Wake all" only when it wakes exactly this list (it wakes every sleepy word the player has)
  const allFeedable = wordsToFeed(state.words);
  const wakeAll = wakeAllCovers(r.toWake, allFeedable);
  // Match feedAll()'s bag order when wakeAll is active, and treat multi-button partial lists as any-first.
  const wakeTargets = wakeAll ? allFeedable : r.toWake;
  const multipleButtons = !wakeAll && r.toWake.length > 1;
  const wakeCost = useWakeCost(wakeTargets, { anyFirst: multipleButtons });
  // staking doesn't wake a word (its sleep clock runs while it's unstaked), so say so
  const stakeAsleep = r.toStake.filter((w) => hunger(w) === "hungry");

  return (
    <Card>
      <SectionTitle>{heading(known ? r.in.length : null)}</SectionTitle>
      <p className="mb-2 text-xs text-ink/70">{intro}</p>
      {signedOut ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-[1_1_12rem] text-sm text-ink/70">
            Connect a wallet to see your words {putIn}.
          </p>
          <Button size="sm" variant="primary" onClick={() => g.nav("home")}>
            Connect wallet
          </Button>
        </div>
      ) : !known ? (
        state.wordsError ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-ink/70">Your words couldn’t be read just now.</p>
            {g.reloadWords && (
              <Button size="sm" variant="ghost" onClick={g.reloadWords}>
                Try again
              </Button>
            )}
          </div>
        ) : (
          <p className="text-sm text-ink/70">Reading your words…</p>
        )
      ) : words.length === 0 ? (
        <>
          {empty}
          {/* the extra rows matter most here: the bounty's words to spell, for a player with no match yet */}
          {children && <div className="mt-3 space-y-2.5 border-t-2 border-ink/10 pt-3 empty:hidden">{children}</div>}
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {r.in.map((w) => (
              <button
                key={w.word}
                onClick={() => openWord(w.word)}
                title={r.sleepy.includes(w) ? `${w.word} is sleepy` : undefined}
                className="cel-sm press inline-flex items-center gap-1 rounded-lg bg-card px-2 py-1 text-sm font-extrabold"
              >
                {w.word}
                {r.sleepy.includes(w) && <GameIcon name="sleepy" size={14} />}
              </button>
            ))}
            {r.out.map(({ word: w, why }) => (
              <button
                key={w.word}
                onClick={() => openWord(w.word)}
                title={`${w.word} is ${WHY_SAID[why]}`}
                aria-label={`${w.word}, ${WHY_SAID[why]}`}
                className="inline-flex items-center gap-1 rounded-lg border-2 border-dashed border-ink/40 px-2 py-1 text-sm font-extrabold text-ink/70 transition-colors hover:bg-ink/5"
              >
                {w.word}
                {why === "asleep" && <GameIcon name="asleep" size={14} />}
                {why === "forSale" && <GameIcon name="market" size={14} />}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-2.5 border-t-2 border-ink/10 pt-3 empty:hidden">
            {r.out.length === 0 && sleepy.length === 0 && (
              <p className="text-sm">{words.length === 1 ? "It’s" : "All of them are"} staked and awake.</p>
            )}
            {r.toWake.length > 0 && (
              <Fix
                text={[
                  asleep.length > 0 && `${who(asleep, "is asleep and sits", "are asleep and sit")} out ${sitsOut}.`,
                  sleepy.length > 0 && `${who(sleepy, "is sleepy: still in, until it falls", "are sleepy: still in, until they fall")} asleep.`,
                ]
                  .filter(Boolean)
                  .join(" ")}
                note={
                  wakeCost.ready ? (
                    <span className={`tabular-nums ${!multipleButtons && wakeCost.cost.isFree ? "font-medium text-teal-ink" : "text-ink/70"}`}>
                      {multipleButtons ? wakeCost.eachLine : wakeCost.cost.text}
                    </span>
                  ) : undefined
                }
              >
                {wakeAll ? (
                  <Button size="sm" variant="teal" onClick={() => wake(r.toWake, { all: r.toWake.length > 1, focus: r.toWake[0].word, reduced })}>
                    {feedAllLabel(r.toWake)}
                  </Button>
                ) : (
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {r.toWake.slice(0, STAKE_SHOWN).map((w) => (
                      <Button key={w.word} size="sm" variant="teal" onClick={() => wake([w], { focus: w.word, reduced })}>
                        Wake {w.word}
                      </Button>
                    ))}
                    {r.toWake.length > STAKE_SHOWN && (
                      <Button size="sm" variant="ghost" onClick={() => g.nav("bag")}>
                        {r.toWake.length - STAKE_SHOWN} more
                      </Button>
                    )}
                  </div>
                )}
              </Fix>
            )}
            {r.toStake.length > 0 && (
              <Fix
                text={`${who(r.toStake, "isn’t staked.", "aren’t staked.")} Stake ${r.toStake.length === 1 ? "it" : "a word"} to put it ${putIn}.${stakeAsleep.length > 0 ? ` ${who(stakeAsleep, "is asleep too: wake it once it’s", "are asleep too: wake them once they’re")} staked.` : ""}`}
              >
                <div className="flex flex-wrap justify-end gap-1.5">
                  {r.toStake.slice(0, STAKE_SHOWN).map((w) => (
                    <Button key={w.word} size="sm" variant="teal" onClick={() => g.toggleStake(w.word)}>
                      Stake {w.word}
                    </Button>
                  ))}
                  {r.toStake.length > STAKE_SHOWN && (
                    <Button size="sm" variant="ghost" onClick={() => g.nav("bag")}>
                      {r.toStake.length - STAKE_SHOWN} more
                    </Button>
                  )}
                </div>
              </Fix>
            )}
            {listed.length > 0 && (
              <p className="text-xs text-ink/70">
                {who(listed, "is for sale in the Market, so it isn’t", "are for sale in the Market, so they aren’t")} staked.
              </p>
            )}
            {away.length > 0 && (
              <p className="text-xs text-ink/70">
                {who(away, "is in another of your wallets. Connect that wallet to stake or wake it.", "are in another of your wallets. Connect that wallet to stake or wake them.")}
              </p>
            )}
            {children}
          </div>
        </>
      )}
    </Card>
  );
}

/** A line saying what is wrong, and the button that puts it right. */
function Fix({ text, note, children }: { text: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
      <div className="min-w-0 flex-[1_1_12rem]">
        <p className="text-sm leading-snug">{text}</p>
        {note && <p className="mt-0.5 text-xs leading-snug">{note}</p>}
      </div>
      {/* on the right, under the sentence too when it wraps there */}
      <div className="ml-auto shrink-0">{children}</div>
    </div>
  );
}
