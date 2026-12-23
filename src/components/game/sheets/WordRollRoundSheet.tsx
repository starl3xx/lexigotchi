"use client";
/**
 * Roll one or more lowercase letters inside one word at once (decisions.md #94).
 *
 * Opened directly from the inline Raise card on `WordSheet` (`autoStart: true` — jumps straight
 * into rolling the picked tiles) or from a word's single-letter `RollSheet` (`autoStart: false` —
 * lets the player review/toggle slots first). Each slot is an ordinary roll at its own letter's
 * odds and one roll's fee. A miss never harms the word or its letters.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { readPity } from "@/lib/onchain/reads";
import { NETWORK } from "@/lib/onchain/network";
import { TileCharacter } from "../TileCharacter";
import { tileTierOf, useCollabLook } from "../collabLooksContext";
import { Button, Sheet } from "../primitives";
import { RollOddsPill, RollShortfall, rollRoundSlotClass } from "./RollOddsPill";
import { charToIdx, fmtWord, useGame, wordUnit } from "../state";
import { UsdLine } from "../UsdNote";
import {
  allRaisedPercent,
  clearWordRoundLaunch,
  getWordRoundLaunch,
  nextWordRound,
  roundHeadline,
  sanitizeWordPick,
  tally,
  toggleWordPosition,
  wordRoundPositions,
  type WordRoundOutcome,
  type WordRoundResult,
} from "../rollRound";
import { useRollCues } from "../useSound";

type Phase = "pick" | "rolling" | "done";

export function WordRollRoundSheet({
  word: wordKey,
  positions: startPositions,
  launchId,
}: {
  word: string;
  positions: number[];
  /** Already-started `rollWordMany` run registered on button click (never started inside an effect). */
  launchId?: number;
}) {
  const g = useGame();
  const { state } = g;
  const wordObj = state.words.find((w) => w.word === wordKey);
  const wordText = wordObj?.word ?? wordKey;
  const collabLook = useCollabLook(wordText);
  const tileTier = wordObj ? tileTierOf(wordObj.tier, collabLook) : undefined;
  const upperNow = wordObj?.upper ?? [true, true, true, true, true];

  // A caretaker rolls in the staker's name, so the odds come from the staker's pity.
  const stakerPity = useQuery({
    queryKey: ["pity", NETWORK.id, wordObj?.care ? wordObj.holder?.toLowerCase() : null],
    queryFn: () => readPity(wordObj!.holder as `0x${string}`),
    enabled: Boolean(wordObj?.care && wordObj.holder),
    staleTime: 30_000,
  });
  const pitySource =
    wordObj?.care && wordObj.holder
      ? g.pityOf(wordObj.holder, stakerPity.data ?? Array.from({ length: 26 }, () => 0))
      : state.pity;

  const hasLaunch = launchId !== undefined && getWordRoundLaunch(launchId) !== undefined;
  const [picked, setPicked] = useState<number[]>(() => {
    // A synchronous practice launch has already raised winning slots in `upperNow` before this
    // sheet mounts, so keep the exact rolled `startPositions` for the rolling animation.
    if (hasLaunch && startPositions.length > 0) return [...startPositions];
    const clean = sanitizeWordPick(wordText, upperNow, startPositions);
    return clean.length > 0 ? clean : wordRoundPositions(wordText, upperNow);
  });
  const [phase, setPhase] = useState<Phase>(hasLaunch && picked.length > 0 ? "rolling" : "pick");
  const [results, setResults] = useState<WordRoundResult[]>([]);
  // Every slot raised while this sheet is open: the chain's read can lag by more than one round, and a
  // slot already raised must never be offered again.
  const [raisedHere, setRaisedHere] = useState<number[]>([]);
  const [note, setNote] = useState("");
  const [syncOutcome, setSyncOutcome] = useState<WordRoundOutcome | null>(null);
  const [shrug, setShrug] = useState(false);

  // Track the initial positions for launchId recovery without re-running the launch effect when
  // subsequent user clicks update `picked`.
  const launchPositionsRef = useRef(picked);
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (phase !== "done") return;
    setShrug(true);
    const id = window.setTimeout(() => setShrug(false), 1200);
    return () => window.clearTimeout(id);
  }, [phase]);

  const close = useCallback(() => {
    if (launchId !== undefined) clearWordRoundLaunch(launchId);
    if (wordObj) g.openSheet({ kind: "word", word: wordObj.word });
    else g.closeSheet();
  }, [g, wordObj, launchId]);

  const land = useCallback((o: WordRoundOutcome) => {
    if (!aliveRef.current) return;
    if (o.status === "not-started") {
      setPhase("pick");
      return;
    }
    setPicked(o.results.map((r) => r.pos));
    setResults(o.results);
    setRaisedHere((was) => [...was, ...o.results.filter((r) => r.success === true).map((r) => r.pos)]);
    setNote(o.note ?? "");
    setPhase("done");
  }, []);

  const landLost = useCallback(
    (positions: number[]) => {
      if (!aliveRef.current) return;
      setResults(positions.map((pos) => ({ pos, idx: charToIdx(wordText[pos]), success: null })));
      setNote("We lost track of these rolls. Rolling those letters again finishes them first, with no new fee.");
      setPhase("done");
    },
    [wordText],
  );

  // Attach to an already-started run launched from WordSheet's Roll click. Never invokes
  // `rollWordMany` from an effect, so React remounts can neither double-charge nor drop the result.
  useEffect(() => {
    if (launchId === undefined) return;
    const launch = getWordRoundLaunch(launchId);
    if (!launch) return;
    let cancelled = false;
    if (launch.rejected) {
      landLost(launchPositionsRef.current);
      return;
    }
    if (launch.outcome instanceof Promise) {
      if (launch.settled) {
        land(launch.settled);
        return;
      }
      void launch.outcome
        .then((o) => {
          if (!cancelled) land(o);
        })
        .catch(() => {
          if (!cancelled) landLost(launchPositionsRef.current);
        });
      return () => {
        cancelled = true;
      };
    }
    const remainingMs = Math.max(0, 850 - (Date.now() - launch.startedAt));
    const id = window.setTimeout(() => {
      if (!cancelled) land(launch.outcome as WordRoundOutcome);
    }, remainingMs);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [launchId, land, landLost]);

  // Practice-mode reveal animation timer for rolls initiated directly inside this sheet.
  useEffect(() => {
    if (!syncOutcome) return;
    const id = window.setTimeout(() => {
      land(syncOutcome);
      setSyncOutcome(null);
    }, 850);
    return () => window.clearTimeout(id);
  }, [syncOutcome, land]);

  const roll = useCallback(
    (positions: number[]) => {
      if (positions.length === 0) return;
      if (launchId !== undefined) clearWordRoundLaunch(launchId);
      setPicked(positions);
      setResults([]);
      setNote("");
      const out = g.rollWordMany(wordText, positions);
      if (out instanceof Promise) {
        setPhase("rolling");
        void out.then(land).catch(() => landLost(positions));
        return;
      }
      if (out.status === "not-started") {
        setPhase("pick");
        return;
      }
      setPhase("rolling");
      setSyncOutcome(out);
    },
    [g, wordText, land, landLost, launchId],
  );

  const { raised, missed, finishing } = tally(results);
  useRollCues({
    rolling: phase === "rolling",
    outcome: phase !== "done" ? "none" : raised > 0 ? "win" : missed > 0 && finishing === 0 ? "miss" : "none",
  });

  if (!wordObj) {
    return (
      <Sheet open onClose={close} title={`Roll letters in ${wordKey}`}>
        <p className="py-6 text-center text-sm text-ink/70">This word is no longer in your collection.</p>
      </Sheet>
    );
  }

  const price = g.price("roll");
  const unit = wordUnit(state);
  const cost = price * picked.length;
  const distinctLower = wordRoundPositions(wordText, upperNow);
  const pickedChars = new Set(picked.map((p) => wordText[p]?.toUpperCase()));
  const showingDupSwap = [...wordText].some((ch, i) => !upperNow[i] && !picked.includes(i) && pickedChars.has(ch.toUpperCase()));
  const pickedLetterIndexes = picked.map((p) => charToIdx(wordText[p]));
  const pickShort = picked.length > 0 && !g.canAfford(cost);

  // Combine live upper state with the slots raised in this sheet (in case chain refresh lags).
  const afterUpper = upperNow.map((up, i) => up || raisedHere.includes(i));
  const nowFullyRaised = afterUpper.every(Boolean);
  const { positions: nextPositions, copies } = nextWordRound(wordText, afterUpper, results);
  // "s again and the next i": the misses, then the copies a raised letter makes room for.
  const nextNames = (again: boolean) =>
    nextPositions
      .filter((pos) => results.some((r) => r.pos === pos && r.success === false) === again)
      .map((pos) => (again ? `${wordText[pos].toLowerCase()} again` : `the next ${wordText[pos].toLowerCase()}`));
  const nextCost = price * nextPositions.length;
  const canRollNext = phase === "done" && finishing === 0 && nextPositions.length > 0;
  const nextShort = canRollNext && !g.canAfford(nextCost);

  return (
    <Sheet open onClose={close} title={`Roll letters in ${wordText}`}>
      <div className="flex flex-col gap-3 pb-2">
        {phase === "pick" && (
          <>
            <p className="text-sm text-ink/70">
              Pick the lowercase letters to roll at once. Each one rolls on its own odds and costs one roll. A miss never
              harms the letter.
            </p>
            <div className="flex items-start justify-center gap-1.5 py-1">
              {[...wordText].map((ch, i) => {
                const isUp = upperNow[i];
                const on = picked.includes(i);
                const dupBlocked = !isUp && !on && pickedChars.has(ch.toUpperCase());
                const unpicked = !isUp && !on && !dupBlocked && picked.length > 0;
                const pity = pitySource[charToIdx(ch)] ?? 0;
                const pct = Math.round(g.rollProb(pity) * 100);
                const tip = isUp
                  ? `${ch} is already UPPERCASE`
                  : on
                    ? `Leave ${ch.toLowerCase()} out`
                    : dupBlocked
                      ? `Swap to this ${ch.toLowerCase()}`
                      : `Pick ${ch.toLowerCase()}`;
                const onToggle = !isUp ? () => setPicked((p) => toggleWordPosition(wordText, upperNow, p, i)) : undefined;
                return (
                  <div key={i} className="flex w-[54px] flex-col items-center gap-1.5">
                    <div className={unpicked ? "opacity-60 transition-opacity" : "transition-opacity"}>
                      <TileCharacter
                        char={ch}
                        upper={isUp}
                        size={50}
                        selected={!isUp && on}
                        dim={dupBlocked}
                        title={tip}
                        onClick={onToggle}
                      />
                    </div>
                    {isUp ? (
                      <span className="py-0.5 text-xs leading-tight text-ink/70">Raised</span>
                    ) : dupBlocked ? (
                      <button type="button" onClick={onToggle} title={tip} className="py-0.5 text-xs leading-tight text-ink/70">
                        Next
                      </button>
                    ) : (
                      <RollOddsPill percent={pct} selected={on} onClick={onToggle} title={tip} />
                    )}
                  </div>
                );
              })}
            </div>
            {showingDupSwap && (
              <p className="text-center text-xs text-ink/70">
                One copy of a repeated letter rolls per round. Tap the other to swap.
              </p>
            )}
            {distinctLower.length > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
                {picked.length < distinctLower.length && (
                  <button
                    type="button"
                    className="font-medium text-ink underline decoration-ink/40 underline-offset-2"
                    onClick={() => setPicked(distinctLower)}
                  >
                    Select all
                  </button>
                )}
                {picked.length > 0 && (
                  <button
                    type="button"
                    className="font-medium text-ink/70 underline decoration-ink/40 underline-offset-2"
                    onClick={() => setPicked([])}
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
            {picked.length > 1 && (
              <p className="text-center text-sm text-ink/70">
                All {picked.length} raised at once: <span className="fact text-ink">{allRaisedPercent(pitySource, pickedLetterIndexes)}%</span>.
              </p>
            )}
          </>
        )}

        {/* Full character rigs (arms, legs, shoes, shadow) so multi-letter rolls match RollSheet's theater. */}
        {phase !== "pick" && (
          <div className="char-stage flex min-h-[168px] w-full flex-wrap items-end justify-center gap-x-0 gap-y-3 px-1.5 py-4 sm:gap-x-1 sm:px-3">
            {picked.map((pos, idx) => {
              const ch = wordText[pos] ?? "?";
              const li = charToIdx(ch);
              const r = results.find((x) => x.pos === pos);
              const win = phase === "done" && r?.success === true;
              const state_ =
                phase === "rolling" || (phase === "done" && r?.success == null) ? "rolling" : win ? "upgrade" : shrug ? "peckish" : "idle";
              return (
                <div key={pos} className={`flex ${rollRoundSlotClass(picked.length)} flex-col items-center gap-1`}>
                  <TileCharacter char={ch} upper={win} state={state_} size={88} detail="full" fluid tier={tileTier} index={idx} />
                  {phase === "done" && (
                    <span className="whitespace-nowrap text-xs text-ink/70">
                      {r?.success === true ? (
                        "Raised"
                      ) : r?.success === false ? (
                        <>
                          Next <span className="fact">{Math.round(g.rollProb(pitySource[li] ?? 0) * 100)}%</span>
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
            {raised > 0 && (
              <p className="text-sm text-ink/70">
                {nowFullyRaised
                  ? `All five letters of ${wordText} are UPPERCASE now. Stake and wake it to earn $WORD.`
                  : `${raised === 1 ? "That letter is" : "Those letters are"} UPPERCASE inside ${wordText} now.`}
              </p>
            )}
            {missed > 0 && (
              <p className="text-sm text-ink/70">The letters that missed are untouched, never burned, and their next roll is likelier.</p>
            )}
            {canRollNext && copies > 0 && (
              <p className="text-sm text-ink/70">
                Next roll: {new Intl.ListFormat("en").format([...nextNames(true), ...nextNames(false)])}.
              </p>
            )}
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
                : picked.length === 1
                  ? `Roll ${wordText[picked[0]].toLowerCase()} · ${fmtWord(cost)} ${unit}`
                  : `Roll ${picked.length} letters · ${fmtWord(cost)} ${unit}`}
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
            <Button full={!canRollNext} variant="ghost" onClick={close}>
              {finishing > 0 ? "Close (we’ll finish it)" : "Done"}
            </Button>
            {canRollNext && (
              <Button variant="gold" className="flex-1" disabled={nextShort} onClick={() => roll(nextPositions)}>
                {copies > 0
                  ? `Roll ${nextPositions.length} letters · ${fmtWord(nextCost)} ${unit}`
                  : missed > 0
                    ? `${missed === 1 ? "Roll it again" : `Roll ${missed} again`} · ${fmtWord(nextCost)} ${unit}`
                    : nextPositions.length === 1
                      ? `Roll ${wordText[nextPositions[0]].toLowerCase()} · ${fmtWord(nextCost)} ${unit}`
                      : `Roll ${nextPositions.length} left · ${fmtWord(nextCost)} ${unit}`}
              </Button>
            )}
          </div>
        )}
        {canRollNext && <UsdLine word={nextCost} className="mt-1.5 text-center" />}
        {nextShort && <RollShortfall amount={nextCost} count={nextPositions.length} />}
      </div>
    </Sheet>
  );
}
