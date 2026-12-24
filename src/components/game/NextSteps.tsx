"use client";
/**
 * "Your next steps" on the Today tab: each row says what the player can do and does it from here
 * (the rules live in todaySteps.ts). Hidden when there is nothing to do.
 */
import { useState, type ReactNode } from "react";
import { Button, Card, SectionTitle } from "./primitives";
import { GameIcon } from "./GameIcon";
import { EngravedMark } from "./EngravedMark";
import { fmtWord, hunger, spendLower, spendUpper, useGame } from "./state";
import { pickStage } from "./stagePick";
import { nextSteps, type NextStep } from "./todaySteps";
import { useTakenWords, useWordPool } from "./useTodayPlan";
import { useForSale } from "./useForSale";
import { useTierOf } from "./useRarity";
import { useWishlist } from "./useWishlist";
import { useOpenWord } from "./useDictionary";
import { claimAction } from "@/lib/claimFee";
import { stageName } from "@/lib/ascension";
import { nextFaceMilestoneNudge, nextHoloMilestoneNudge } from "@/lib/nearMiss";

/** Rows shown before "Show more": a list of five read as a to-do list, not a nudge. */
const SHOWN = 3;

export function NextSteps() {
  const g = useGame();
  const openWord = useOpenWord();
  const tierOf = useTierOf();
  const { state } = g;
  const [all, setAll] = useState(false);
  const taken = useTakenWords();
  // the words a "spell" step may name: the words the game offers (decisions.md #111)
  const pool = useWordPool();
  const forSale = useForSale();
  const wishes = useWishlist();
  if (state.status !== "ready") return null;

  // Don't ask twice: the Today stage already asks for an unstaked star to be staked, and for a
  // brand-new player the stage and the letters card both point at getting letters ("start").
  const forSaleSet = new Set(forSale.keys());
  // With the same listed words as the stage, so "the stage already asks" names the same word (Bugbot on #192).
  const staged = pickStage(state.words, (w) => hunger(w), forSaleSet);
  const stagedStake = staged?.mood === "unstaked" ? staged.word.word : null;
  const steps = nextSteps({
    words: state.words,
    claimables: g.claimables,
    // what the connected wallet can play: letters on sale are out of play (decisions.md #115)
    lower: spendLower(state),
    upper: spendUpper(state),
    bagLetters: state.lower.reduce((a, b) => a + b, 0) + state.upper.reduce((a, b) => a + b, 0),
    pity: state.pity,
    rollProb: g.rollProb,
    taken,
    pool,
    forSale: forSaleSet,
    wished: wishes.set,
    maxPrestigeLevel: g.maxPrestigeLevel,
    prestigeProb: g.prestigeProb,
    tierOf,
    unfinishedAscents: g.unfinishedAscents,
  }).filter((s) => !(s.kind === "stake" && s.word === stagedStake) && s.kind !== "start");
  const faceNudge = nextFaceMilestoneNudge(state.wordsSpelled);
  const visible = all ? steps : steps.slice(0, SHOWN);
  // Not twice: when a row on screen already offers this word's try, the line under the list is left out.
  const holo = faceNudge ? null : nextHoloMilestoneNudge(state.words, tierOf, forSaleSet);
  const holoNudge = visible.some((s) => s.kind === "ascend" && s.word === holo?.word) ? null : holo;
  if (steps.length === 0 && !faceNudge && !holoNudge) return null;
  const hidden = steps.length - visible.length;

  const roll = g.price("roll");
  const getWord = (amount: number, action: string) => g.openSheet({ kind: "balance", need: { amount, action } });

  return (
    <Card>
      <SectionTitle>Your next steps</SectionTitle>
      {visible.length > 0 && (
      <ul className="divide-y-2 divide-ink/10">
        {visible.map((s, i) => (
          <Row key={keyOf(s)} step={s} openWord={openWord} openSpell={() => g.nav("claim")} reveal={i >= SHOWN ? i - SHOWN : undefined}>
            {/* "Collect", never "Claim" (claiming is spelling a word); teal, as care and growth are */}
            {s.kind === "rewards" && (
              <Button size="sm" variant="teal" onClick={g.claimEarnings}>
                Collect
              </Button>
            )}
            {s.kind === "stake" && (
              <Button size="sm" variant="teal" onClick={() => g.toggleStake(s.word)}>
                Stake
              </Button>
            )}
            {/* The claim fee for THIS word, by its tier (decisions.md #60). */}
            {s.kind === "spell" &&
              (g.canAfford(g.claimFee(s.word)) ? (
                <Button size="sm" variant="teal" onClick={() => g.claim(s.word, s.cases)}>
                  Claim · {fmtWord(g.claimFee(s.word))}
                </Button>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => getWord(g.claimFee(s.word), claimAction(tierOf(s.word)))}>
                  Get $WORD
                </Button>
              ))}
            {/* No price here: it spends nothing. The ascend sheet shows the cost before a try. */}
            {s.kind === "ascend" && (
              <Button size="sm" variant="gold" onClick={() => g.openSheet({ kind: "ascend", word: s.word })}>
                Ascend
              </Button>
            )}
            {s.kind === "roll" &&
              (g.canAfford(roll) ? (
                <Button size="sm" variant="gold" onClick={() => g.openSheet({ kind: "roll", target: { kind: "word", word: s.word, pos: s.pos } })}>
                  Roll · {fmtWord(roll)}
                </Button>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => getWord(roll, "a roll")}>
                  Get $WORD
                </Button>
              ))}
            {s.kind === "start" && (
              <Button size="sm" variant="primary" onClick={() => g.nav("mint")}>
                Get letters
              </Button>
            )}
          </Row>
        ))}
      </ul>
      )}
      {hidden > 0 && (
        <button onClick={() => setAll(true)} className="mt-2 w-full border-t-2 border-ink/10 pt-2 text-left text-xs font-medium text-ink/70 underline">
          Show {hidden} more {hidden === 1 ? "step" : "steps"}
        </button>
      )}
      {visible.some((s) => s.kind === "roll") && (
        <p className="mt-2 text-xs text-ink/70">A word earns $WORD once all 5 of its letters are UPPERCASE.</p>
      )}
      {faceNudge && (
        <div className={`${visible.length > 0 ? "mt-2.5 border-t-2 border-ink/10 pt-2.5" : "pt-1"} flex items-center justify-between gap-3 text-xs`}>
          <p className="min-w-0 leading-snug text-ink/70">
            <strong className="font-display text-ink">{faceNudge.current} of {faceNudge.target} words spelled.</strong>{" "}
            Spell 1 more to unlock {faceNudge.faceList}.
          </p>
          <Button size="sm" variant="ghost" onClick={() => g.nav("claim")}>
            Spell
          </Button>
        </div>
      )}
      {holoNudge && (
        <div className={`${visible.length > 0 ? "mt-2.5 border-t-2 border-ink/10 pt-2.5" : "pt-1"} flex items-center justify-between gap-3 text-xs`}>
          <p className="min-w-0 leading-snug text-ink/70">
            <strong className="font-display text-ink">{holoNudge.word}</strong> is at Gilded 4: one step from Holographic.
          </p>
          <Button size="sm" variant="ghost" onClick={() => openWord(holoNudge.word)}>
            Open
          </Button>
        </div>
      )}
    </Card>
  );
}

function keyOf(s: NextStep): string {
  if (s.kind === "spell") return `spell:${s.word}`;
  return s.kind === "stake" || s.kind === "roll" || s.kind === "ascend" ? `${s.kind}:${s.word}` : s.kind;
}

/** One step: an icon, what to do and why, and the button that does it. */
function Row({
  step,
  openWord,
  openSpell,
  reveal,
  children,
}: {
  step: NextStep;
  openWord: (word: string, cases?: boolean[]) => void;
  openSpell: () => void;
  reveal?: number;
  children: ReactNode;
}) {
  const { icon, text } = describe(step, openWord, openSpell);
  return (
    // Rows revealed by "Show more" slide in one after another (globals.css, .row-in).
    <li
      className={`flex items-center gap-3 py-2.5 first:pt-1 last:pb-0 ${reveal !== undefined ? "row-in" : ""}`}
      style={reveal !== undefined ? { animationDelay: `${reveal * 45}ms` } : undefined}
    >
      <span className="shrink-0 text-ink/70" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-sm leading-snug">{text}</span>
      <span className="shrink-0">{children}</span>
    </li>
  );
}

function describe(s: NextStep, openWord: (word: string, cases?: boolean[]) => void, openSpell: () => void): { icon: ReactNode; text: ReactNode } {
  const wordLink = (word: string, cases?: boolean[]) => (
    <button
      type="button"
      onClick={() => openWord(word, cases)}
      className="font-display font-extrabold text-ink underline decoration-2 underline-offset-2"
    >
      {word}
    </button>
  );
  switch (s.kind) {
    case "rewards":
      return {
        icon: <GameIcon name="coins" size={20} />,
        text: (
          <>
            <strong>{fmtWord(s.amount)} $WORD</strong> your words earned hasn’t been paid out yet.
          </>
        ),
      };
    case "stake":
      return {
        icon: <GameIcon name="pot" size={20} />,
        text: (
          <>
            {wordLink(s.word)} isn’t staked. Stake it to enter the daily jackpot
            {s.earns ? " and earn $WORD every day" : ""}.
          </>
        ),
      };
    case "spell": {
      // Claim goes straight to the wallet and locks the letters in, so say here how many go in raised.
      const raised = s.cases.filter(Boolean).length;
      return {
        icon: <GameIcon name="spell" size={20} />,
        text: (
          <>
            You can spell {wordLink(s.word, s.cases)}
            {s.others > 0 && (
              <>
                {" "}
                and{" "}
                <button type="button" onClick={openSpell} className="font-medium text-ink underline underline-offset-2">
                  {s.others.toLocaleString("en-US")} other {s.others === 1 ? "word" : "words"}
                </button>
              </>
            )}{" "}
            with your letters.
            {raised > 0 && raised < 5 && <> {s.word} would use {raised} UPPERCASE {raised === 1 ? "letter" : "letters"}.</>}
            {raised === 5 && <> {s.word} would be all UPPERCASE, so it earns $WORD from day one once staked.</>}
          </>
        ),
      };
    }
    case "ascend":
      return {
        icon: <EngravedMark kind="star" size={20} className="text-ink" />,
        text: (
          <>
            Ascend {wordLink(s.word)} to {stageName(s.level)}: {Math.round(s.odds * 100)}% odds.
          </>
        ),
      };
    case "roll":
      return {
        icon: <EngravedMark kind="crown" size={20} className="text-ink" />,
        text: (
          <>
            Roll the <strong className="font-display">{s.letter}</strong> in {wordLink(s.word)} to
            raise it: {Math.round(s.odds * 100)}% odds.
          </>
        ),
      };
    case "start":
      return {
        icon: <GameIcon name="pack" size={20} />,
        text: <>Get your first letters: your free pack and daily letters, or a pack of 5.</>,
      };
  }
}
