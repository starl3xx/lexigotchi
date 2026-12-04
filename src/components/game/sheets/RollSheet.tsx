"use client";
/** Roll & Shine — commit→reveal an upgrade. Fail is a no-op (the asset is never harmed). */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { readPity } from "@/lib/onchain/reads";
import { NETWORK } from "@/lib/onchain/network";
import { TileSolo } from "../TileCharacter";
import { Button, PityMeter, Sheet } from "../primitives";
import { EngravedMark } from "../EngravedMark";
import { charToIdx, fmtWord, forSaleLower, idxToChar, spendLower, useGame, wordUnit, type RollTarget } from "../state";
import { onSaleLine } from "@/lib/market/forSale";
import { UsdLine } from "../UsdNote";
import { RollShortfall } from "./RollOddsPill";
import { roundLetters, wordRoundPositions } from "../rollRound";
import { useRollCues } from "../useSound";

type Phase = "ready" | "rolling" | "win" | "miss" | "stranded";

export function RollSheet({ target }: { target: RollTarget }) {
  const g = useGame();
  const { state } = g;
  const [phase, setPhase] = useState<Phase>("ready");
  const [stranded, setStranded] = useState("");
  useRollCues({
    rolling: phase === "rolling",
    outcome: phase === "win" ? "win" : phase === "miss" ? "miss" : "none",
  });
  // A miss gets a visible reaction: the letter droops (the rig's peckish pose) for a moment, then
  // settles back to idle beside the new odds. It used to keep the same calm face as before the roll.
  const [shrug, setShrug] = useState(false);
  useEffect(() => {
    if (phase !== "miss") return;
    setShrug(true);
    const id = window.setTimeout(() => setShrug(false), 1200);
    return () => window.clearTimeout(id);
  }, [phase]);

  const loose = target.kind === "loose";
  const word = !loose ? state.words.find((w) => w.word === target.word) : undefined;
  const char = loose ? idxToChar(target.idx) : word ? word.word[target.pos] : "?";
  // word-position rolls share the per-letter pity streak (the (owner, letterId) rule)
  // A caretaker rolls in the STAKER's name, so the odds come from the staker's pity, not this wallet's.
  const stakerPity = useQuery({
    queryKey: ["pity", NETWORK.id, word?.care ? word.holder?.toLowerCase() : null],
    queryFn: () => readPity(word!.holder as `0x${string}`),
    enabled: Boolean(word?.care && word.holder),
    staleTime: 30_000,
  });
  // Until the staker's pity is read, show base odds rather than this wallet's (unrelated) streak.
  // With this browser's fresh reveal notes laid over it, as the provider does for this wallet.
  const pitySource =
    word?.care && word.holder
      ? g.pityOf(word.holder, stakerPity.data ?? Array.from({ length: 26 }, () => 0))
      : state.pity;
  const pity = loose ? state.pity[target.idx] : word ? pitySource[charToIdx(word.word[target.pos])] : 0;

  const close = () => {
    // returning from a word-position roll? pop back to the word sheet for flow
    if (!loose && word) g.openSheet({ kind: "word", word: word.word });
    else g.closeSheet();
  };

  const reveal = () => {
    const result = loose ? g.rollLoose(target.idx) : g.rollWord(target.word, target.pos);
    if (result instanceof Promise) {
      // The chain store resolves asynchronously (wallet prompt, then a reveal tx).
      setPhase("rolling");
      void result
        .then((r) => {
          // "not-started" means nothing was spent — a cancelled signature or a failed sign-in — so
          // going back to ready is correct. "stranded" means the fee IS spent and the commit is
          // open; returning to ready there would offer a second paid roll while the first sits
          // unresolved.
          if (r.status === "not-started") setPhase("ready");
          else if (r.status === "stranded") { setStranded(r.note); setPhase("stranded"); }
          else setPhase(r.success ? "win" : "miss");
        })
        // A rejection says NOTHING about whether the fee was taken, so it must not be treated as
        // unpaid — returning to ready would offer a second paid roll on top of an open commit.
        // Unknown resolves to stranded: the conservative direction is to withhold the retry.
        .catch(() => {
          setStranded("We lost track of this roll. Reopen to check before rolling again");
          setPhase("stranded");
        });
      return;
    }
    if (result === null) {
      // the roll never happened (no letter / slot already raised / unaffordable — api toasted why);
      // don't fake a "No luck" miss
      close();
      return;
    }
    setPhase("rolling");
    window.setTimeout(() => setPhase(result ? "win" : "miss"), 850);
  };

  // MINE, not the union — the roll commit checks msg.sender's balance of this letter. Less what is
  // on sale: a roll burns the lowercase letter, and letters on sale are out of play (decisions.md #115).
  const looseLeft = loose ? spendLower(state)[target.idx] : 0;
  /** Every copy of this loose letter is on sale: no roll until one comes off sale. */
  const allOnSale = loose && looseLeft < 1 && (forSaleLower(state)[target.idx] ?? 0) > 0;
  // "Roll again" from the result, so rolling until it lands never means closing the sheet and
  // reopening it (starl3xx, 2026-11-24). A miss never touches the letter, so it can always roll
  // again: no holdings read, which may lag the reveal. A win can only on a loose letter with another
  // lowercase copy left; a raised word slot is done.
  const canRollAgain = phase === "miss" || (phase === "win" && loose && looseLeft > 0);
  const rollPrice = g.price("roll");
  const unit = wordUnit(state);
  const short = !g.canAfford(rollPrice);
  const showingRollCta = phase === "ready" || ((phase === "win" || phase === "miss") && canRollAgain);

  return (
    <Sheet open onClose={close} title="Raise a letter">
      <div className="flex flex-col items-center gap-3 pb-2">
        {/* The character. While the roll is out it can't look (the rig's rolling state): eyes shut
            tight, one peeking, hands on its corners, for as long as the chain takes. Nothing is drawn
            over it: the bar that used to sweep across ended after a second and then sat on the
            letter's left third until the roll came back. */}
        <div className="char-stage relative flex min-h-[240px] w-full items-end justify-center px-4 py-3">
          {phase === "win" ? (
            <TileSolo char={char} upper state="upgrade" size={150} />
          ) : (
            <TileSolo char={char} state={phase === "rolling" ? "rolling" : phase === "miss" && shrug ? "peckish" : "idle"} size={140} />
          )}
        </div>

        {phase === "win" && (
          <div className="text-center">
            <div className="flex items-center justify-center gap-1 font-display text-2xl font-extrabold text-gold-deep">
              RAISED! <EngravedMark kind="crown" size={26} className="text-ink" />
            </div>
            <p className="text-sm text-ink/70">Now UPPERCASE: the blue game tile. Spell it into any word, and once all five of a word’s letters are raised, it earns $WORD.</p>
          </div>
        )}
        {/* The new odds, shown at once: the provider lays the pity this miss set over the chain
            read (lib/onchain/pityOverlay). "Pity climbs" with an unchanged meter read as "nothing
            happened" to the first tester who missed. */}
        {phase === "miss" && (
          <div className="w-full max-w-[16rem] text-center">
            <div className="font-display text-2xl font-extrabold text-candy-ink">No luck</div>
            <p className="text-sm text-ink/70">
              Your letter is untouched, never burned. Your next roll on {char.toUpperCase()} is{" "}
              <strong className="font-medium text-ink">{Math.round(g.rollProb(pity) * 100)}%</strong>.
            </p>
            <div className="mt-2 text-left">
              <PityMeter pity={pity} />
            </div>
          </div>
        )}
        {/* Paid, unresolved. Deliberately NOT offering another roll: the fee is spent and the commit
            is still open, so a retry would buy a second one and strand the first. */}
        {phase === "stranded" && (
          <div className="text-center">
            <div className="font-display text-2xl font-extrabold text-gold-deep">Still rolling</div>
            <p className="text-sm text-ink/70">{stranded}</p>
          </div>
        )}
        {(phase === "ready" || phase === "rolling") && (
          <div className="w-full max-w-[16rem]">
            <PityMeter pity={pity} />
          </div>
        )}
      </div>

      <div className="mt-3">
        {phase === "ready" && (
          <Button full size="lg" variant="gold" disabled={short || allOnSale} onClick={reveal}>
            Roll · {fmtWord(rollPrice)} {unit}
          </Button>
        )}
        {phase === "ready" && allOnSale && (
          <p className="mt-1.5 text-center text-sm text-ink/70">
            {onSaleLine([target.idx], "roll it")}{" "}
            <button type="button" onClick={() => g.nav("swap", "sellLetters")} className="font-medium text-ink underline">
              Your letters for sale
            </button>
          </p>
        )}
        {phase === "rolling" && (
          <Button full size="lg" variant="gold" disabled>
            Rolling…
          </Button>
        )}
        {phase === "stranded" && (
          <Button full size="lg" variant="ghost" onClick={close}>
            Close (we’ll finish it)
          </Button>
        )}
        {/* Roll again rolls at once (one tap a roll), so its price is on it. Done sizes to its text so
            the priced label fits beside it on a phone. */}
        {(phase === "win" || phase === "miss") && (
          <div className="flex gap-2">
            <Button full={!canRollAgain} variant="ghost" onClick={close}>
              Done
            </Button>
            {canRollAgain && (
              <Button variant="gold" className="flex-1" disabled={short} onClick={reveal}>
                Roll again · {fmtWord(rollPrice)} {unit}
              </Button>
            )}
          </div>
        )}
        {/* the roll's price in dollars, under the button (a priced label must still fit on a phone) */}
        {showingRollCta && <UsdLine word={rollPrice} className="mt-1.5 text-center" />}
        {showingRollCta && short && <RollShortfall amount={rollPrice} count={1} />}
        {/* A round (decisions.md #94): this letter and others, one transaction, each on its own odds. */}
        {phase === "ready" && loose && g.rollRounds && roundLetters(spendLower(state)).length > 1 && (
          <div className="mt-2 text-center">
            <button
              type="button"
              onClick={() => g.openSheet({ kind: "rollRound", picked: [target.idx] })}
              className="text-xs font-medium text-ink underline decoration-ink/40 underline-offset-2"
            >
              Roll several letters at once
            </button>
          </div>
        )}
        {phase === "ready" && !loose && word && wordRoundPositions(word.word, word.upper).length > 1 && (
          <div className="mt-2 text-center">
            <button
              type="button"
              onClick={() =>
                g.openSheet({
                  kind: "wordRollRound",
                  word: word.word,
                  positions: wordRoundPositions(word.word, word.upper),
                })
              }
              className="text-xs font-medium text-ink underline decoration-ink/40 underline-offset-2"
            >
              Roll several letters in {word.word} at once
            </button>
          </div>
        )}
        {phase === "ready" && target.kind === "loose" && !g.market.lettersClosed && (
          <div className="mt-2 text-center">
            <button
              type="button"
              onClick={() => g.openSheet({ kind: "sellLetter", letterId: target.idx })}
              className="text-xs font-medium text-teal-ink underline"
            >
              Sell {char.toLowerCase()} on the Market
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
