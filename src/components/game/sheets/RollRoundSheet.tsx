"use client";
/**
 * Roll several letters at once (decisions.md #94): pick loose lowercase letters, roll them in one
 * transaction, see each one's result. Each letter is an ordinary roll (its own fee, its own odds from
 * its own misses), so a round never changes an odd: several raised at once is only luck. The rules
 * are `../rollRound` (pure, tested); the money rule is the stores' (a round that may have been paid
 * is never offered again until it is finished).
 */
import { useEffect, useState } from "react";
import { TileCharacter } from "../TileCharacter";
import { Button, Sheet } from "../primitives";
import { RollOddsPill, RollShortfall } from "./RollOddsPill";
import { fmtWord, idxToChar, spendLower, useGame, wordUnit } from "../state";
import { UsdLine } from "../UsdNote";
import {
  ROUND_MAX,
  allRaisedPercent,
  pickForMe,
  roundHeadline,
  roundLetters,
  tally,
  togglePick,
  type RoundOutcome,
  type RoundResult,
} from "../rollRound";
import { useRollCues } from "../useSound";

type Phase = "pick" | "rolling" | "done";

export function RollRoundSheet({ picked: start }: { picked?: number[] }) {
  const g = useGame();
  const { state } = g;
  // MINE, not the union: the round's commit checks the connected wallet's balance of each letter.
  // Less what is on sale: a roll burns the letter, and letters on sale are out of play (decisions.md #115).
  const candidates = roundLetters(spendLower(state));
  const [picked, setPicked] = useState<number[]>(() => (start ?? []).filter((i) => candidates.includes(i)).slice(0, ROUND_MAX));
  const [phase, setPhase] = useState<Phase>("pick");
  const [results, setResults] = useState<RoundResult[]>([]);
  const [note, setNote] = useState("");
  // A miss gets a visible reaction, as in the roll sheet: the letter droops for a moment.
  const [shrug, setShrug] = useState(false);
  useEffect(() => {
    if (phase !== "done") return;
    setShrug(true);
    const id = window.setTimeout(() => setShrug(false), 1200);
    return () => window.clearTimeout(id);
  }, [phase]);

  const price = g.price("roll");
  const unit = wordUnit(state);
  const cost = price * picked.length;
  const pickShort = picked.length > 0 && !g.canAfford(cost);
  const full = picked.length >= ROUND_MAX;
  const { raised, missed, finishing } = tally(results);
  useRollCues({
    rolling: phase === "rolling",
    outcome: phase !== "done" ? "none" : raised > 0 ? "win" : missed > 0 && finishing === 0 ? "miss" : "none",
  });
  const misses = results.filter((r) => r.success === false).map((r) => r.idx);
  const missesCost = price * misses.length;
  const againShort = misses.length > 0 && finishing === 0 && !g.canAfford(missesCost);

  const roll = (letters: number[]) => {
    if (letters.length === 0) return;
    setPicked(letters);
    const out = g.rollMany(letters);
    const land = (o: RoundOutcome) => {
      // "not-started": nothing was spent (a cancelled signature, a refusal), so picking again is safe.
      if (o.status === "not-started") return setPhase("pick");
      // Show the letters the round ROLLED, which may be fewer than were picked: a letter with an
      // unfinished roll is finished instead, and the rest are left for the next round. A letter
      // shown but missing from the results would read as "Finishing" (Bugbot on #474).
      setPicked(o.results.map((r) => r.idx));
      setResults(o.results);
      setNote(o.note ?? "");
      setPhase("done");
    };
    if (out instanceof Promise) {
      setPhase("rolling");
      void out.then(land).catch(() => {
        // A rejection says nothing about whether the fees were taken: treat them as taken.
        setResults(letters.map((idx) => ({ idx, success: null })));
        setNote("We lost track of these rolls. Rolling those letters again finishes them first, with no new fee.");
        setPhase("done");
      });
      return;
    }
    if (out.status === "not-started") return; // the practice store said why (a toast or the balance sheet)
    setPhase("rolling");
    window.setTimeout(() => land(out), 850);
  };

  return (
    <Sheet open onClose={g.closeSheet} title="Roll several letters">
      <div className="flex flex-col gap-3 pb-2">
        {phase === "pick" && (
          <>
            <p className="text-sm text-ink/70">
              Pick up to {ROUND_MAX} letters to roll at once. Each one rolls on its own odds and costs one roll. A miss never
              harms the letter.
            </p>
            {candidates.length === 0 ? (
              <p className="text-sm text-ink/70">You have no lowercase letters in this wallet to roll.</p>
            ) : (
              <div className="grid grid-cols-5 gap-x-2 gap-y-3 pt-1 sm:grid-cols-6">
                {candidates.map((i) => {
                  const on = picked.includes(i);
                  const unpicked = !on && !full && picked.length > 0;
                  const ch = idxToChar(i).toLowerCase();
                  const pct = Math.round(g.rollProb(state.pity[i] ?? 0) * 100);
                  const tip = on ? `Leave ${ch} out` : full ? `A round holds up to ${ROUND_MAX} letters` : `Pick ${ch}`;
                  const onToggle = () => setPicked((p) => togglePick(p, i));
                  return (
                    <div key={i} className="flex flex-col items-center gap-1.5">
                      <div className={unpicked ? "opacity-60 transition-opacity" : "transition-opacity"}>
                        <TileCharacter
                          char={idxToChar(i)}
                          size={52}
                          selected={on}
                          dim={!on && full}
                          title={tip}
                          onClick={onToggle}
                        />
                      </div>
                      <RollOddsPill percent={pct} selected={on} disabled={!on && full} onClick={onToggle} title={tip} />
                    </div>
                  );
                })}
              </div>
            )}
            {candidates.length > 1 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <button
                  type="button"
                  className="font-medium text-ink underline decoration-ink/40 underline-offset-2"
                  onClick={() => setPicked(pickForMe(candidates, state.pity))}
                >
                  {candidates.length > ROUND_MAX ? `Pick ${ROUND_MAX} for me, best odds first` : "Pick them all"}
                </button>
                {picked.length > 0 && (
                  <button type="button" className="font-medium text-ink/70 underline decoration-ink/40 underline-offset-2" onClick={() => setPicked([])}>
                    Clear
                  </button>
                )}
              </div>
            )}
            {picked.length > 1 && (
              <p className="text-sm text-ink/70">
                All {picked.length} raised at once: <span className="fact text-ink">{allRaisedPercent(state.pity, picked)}%</span>.
              </p>
            )}
          </>
        )}

        {/* Five results fit one row from 360 px wide: each result is its 60 px tile wide (the smallest
            size that still draws the letter's face, where rolling, a raise, and a shrug show), and a
            label no wider than its tile. */}
        {phase !== "pick" && (
          <div className="char-stage flex min-h-[160px] w-full flex-wrap items-end justify-center gap-x-1 gap-y-3 py-4">
            {picked.map((i) => {
              const r = results.find((x) => x.idx === i);
              const win = phase === "done" && r?.success === true;
              const state_ =
                phase === "rolling" || (phase === "done" && r?.success == null) ? "rolling" : win ? "upgrade" : shrug ? "peckish" : "idle";
              return (
                <div key={i} className="flex w-[60px] flex-col items-center gap-1">
                  <TileCharacter char={idxToChar(i)} upper={win} state={state_} size={60} />
                  {phase === "done" && (
                    <span className="whitespace-nowrap text-xs text-ink/70">
                      {r?.success === true ? (
                        "Raised"
                      ) : r?.success === false ? (
                        <>
                          Next <span className="fact">{Math.round(g.rollProb(state.pity[i] ?? 0) * 100)}%</span>
                        </>
                      ) : (
                        "Finishing"
                      )}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {phase === "done" && (
          <div className="text-center">
            <h3 className={`font-display text-2xl font-extrabold ${raised > 0 ? "text-gold-deep" : finishing > 0 ? "text-ink" : "text-candy-ink"}`}>
              {roundHeadline(results)}
            </h3>
            {raised > 0 && <p className="text-sm text-ink/70">Raised letters are UPPERCASE now: spell them into any word.</p>}
            {missed > 0 && <p className="text-sm text-ink/70">The letters that missed are untouched, never burned, and their next roll is likelier.</p>}
            {note && <p className="mt-1 text-sm text-ink/70">{note}</p>}
          </div>
        )}
      </div>

      <div className="mt-3">
        {phase === "pick" && (
          <>
            <Button full size="lg" variant="gold" disabled={picked.length === 0 || pickShort} onClick={() => roll(picked)}>
              {picked.length === 0
                ? "Pick letters to roll"
                : `Roll ${picked.length === 1 ? "1 letter" : `${picked.length} letters`} · ${fmtWord(cost)} ${unit}`}
            </Button>
            {picked.length > 0 && <UsdLine word={cost} className="mt-1.5 text-center" />}
            {pickShort && <RollShortfall amount={cost} count={picked.length} />}
          </>
        )}
        {phase === "rolling" && (
          <Button full size="lg" variant="gold" disabled>
            Rolling…
          </Button>
        )}
        {phase === "done" && (
          <div className="flex gap-2">
            <Button full={!(misses.length > 0 && finishing === 0)} variant="ghost" onClick={g.closeSheet}>
              {finishing > 0 ? "Close (we’ll finish it)" : "Done"}
            </Button>
            {/* A miss never touches its letter, so the misses can always roll again: no holdings read,
                which may lag the reveal. Not while any roll is still finishing: it is paid for. */}
            {misses.length > 0 && finishing === 0 && (
              <Button variant="gold" className="flex-1" disabled={againShort} onClick={() => roll(misses)}>
                {misses.length === 1 ? "Roll it again" : `Roll ${misses.length} again`} · {fmtWord(missesCost)} {unit}
              </Button>
            )}
          </div>
        )}
        {phase === "done" && misses.length > 0 && finishing === 0 && <UsdLine word={missesCost} className="mt-1.5 text-center" />}
        {phase === "done" && againShort && <RollShortfall amount={missesCost} count={misses.length} />}
      </div>
    </Sheet>
  );
}
