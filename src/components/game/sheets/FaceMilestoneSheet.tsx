"use client";
/**
 * Card-face unlock milestone celebration (3, 5, and 10 words spelled; lib/scenes FACE_MILESTONES).
 * Opened from CelebrateSheet's inline milestone strip or from the Mailbox's "Try them" note.
 * Mirrors ShopBoughtSheet: live SceneFrame on one of the player's own words, 3 clickable face
 * thumbnails to flip through all 3 unlocked faces live, an optional word switcher, and a one-tap
 * "Put <Face> on <WORD>" button alongside a low-pressure "Later".
 */
import { useEffect, useState, type CSSProperties } from "react";
import { milestoneAt, sceneMeta, type SceneId } from "@/lib/scenes";
import { SceneFrame, SceneThumb } from "../../scenes/SceneFrame";
import { useWordScene } from "../../scenes/useWordScene";
import { useCardNumber } from "../../cards/useCardNumber";
import { FilterChip } from "../controls";
import { Button, Sheet } from "../primitives";
import { useGame, type OwnedWord } from "../state";
import { useMarkMilestoneTried } from "../inbox/useInbox";
import type { Gild } from "../TileCharacter";

export function FaceMilestoneSheet({ words: targetWords, word, face }: { words: number; word?: string; face?: SceneId }) {
  const markTried = useMarkMilestoneTried();
  const milestone = milestoneAt(targetWords);
  const milestoneWords = milestone?.words;

  useEffect(() => {
    if (milestoneWords !== undefined) markTried(milestoneWords);
  }, [milestoneWords, markTried]);

  if (!milestone) return null;
  const initialFace = face && milestone.faces.includes(face) ? face : milestone.faces[0];
  return (
    <MilestoneBody
      key={milestone.words}
      milestoneWords={milestone.words}
      faces={milestone.faces}
      initialFace={initialFace}
      initialWord={word}
    />
  );
}

function MilestoneBody({
  milestoneWords,
  faces,
  initialFace,
  initialWord,
}: {
  milestoneWords: number;
  faces: readonly SceneId[];
  initialFace: SceneId;
  initialWord?: string;
}) {
  const g = useGame();
  const words = g.state.words;
  const [activeFace, setActiveFace] = useState<SceneId>(initialFace);
  const [choice, setChoice] = useState<string | null>(null);
  const on =
    (choice ? words.find((w) => w.word === choice) : null) ??
    (initialWord ? words.find((w) => w.word === initialWord) : null) ??
    words.find((w) => w.mine) ??
    words[0] ??
    null;

  const meta = sceneMeta(activeFace);

  if (!on) {
    return (
      <Sheet open onClose={g.closeSheet} title={`${milestoneWords} words spelled!`}>
        <div className="flex flex-col items-center gap-3 pb-2 text-center">
          <div className="card-stand animate-drop w-full" style={{ "--card-sx": "0px" } as CSSProperties}>
            <div className="card-corner overflow-hidden border-[3px] border-ink">
              <SceneThumb scene={activeFace} />
            </div>
          </div>
          <div>
            <div className="font-display text-xl font-extrabold">{meta.name}</div>
            <p className="mx-auto mt-0.5 max-w-[36ch] text-balance text-sm text-ink/70">{meta.blurb}</p>
          </div>
          <FaceTrio faces={faces} active={activeFace} onPick={setActiveFace} />
          <p className="max-w-[36ch] text-balance text-xs text-ink/70">
            All {faces.length} card faces stay unlocked for good. Once you hold a word, put them on any card.
          </p>
          <Button variant="ghost" full onClick={g.closeSheet}>
            Done
          </Button>
        </div>
      </Sheet>
    );
  }

  return (
    <MilestoneWithWords
      milestoneWords={milestoneWords}
      faces={faces}
      activeFace={activeFace}
      onPickFace={setActiveFace}
      words={words}
      on={on}
      onPickWord={setChoice}
    />
  );
}

function MilestoneWithWords({
  milestoneWords,
  faces,
  activeFace,
  onPickFace,
  words,
  on,
  onPickWord,
}: {
  milestoneWords: number;
  faces: readonly SceneId[];
  activeFace: SceneId;
  onPickFace: (face: SceneId) => void;
  words: readonly OwnedWord[];
  on: OwnedWord;
  onPickWord: (word: string) => void;
}) {
  const g = useGame();
  const { set } = useWordScene(on.word);
  const number = useCardNumber(on.word);
  const gild = Math.max(0, Math.min(5, Math.round(on.prestigeLevel))) as Gild;
  const meta = sceneMeta(activeFace);

  const equip = () => {
    set(activeFace);
    g.closeSheet();
    g.toast(`${meta.name} is now on ${on.word}.`, "good");
  };

  return (
    <Sheet open onClose={g.closeSheet} title={`${milestoneWords} words spelled!`}>
      <div className="flex flex-col items-center gap-3 pb-2 text-center">
        <div className="card-stand animate-drop w-full" style={{ "--card-sx": "0px" } as CSSProperties}>
          <div className="card-corner overflow-hidden border-[3px] border-ink">
            <SceneFrame
              scene={activeFace}
              word={on.word}
              upper={on.upper}
              state="celebrate"
              gild={gild}
              tier={on.tier}
              number={number}
              change="slide"
              watch
            />
          </div>
        </div>
        <div>
          <div className="font-display text-xl font-extrabold">{meta.name}</div>
          <p className="mx-auto mt-0.5 max-w-[36ch] text-balance text-sm text-ink/70">{meta.blurb}</p>
        </div>
        <FaceTrio faces={faces} active={activeFace} onPick={onPickFace} word={on.word} tier={on.tier} />
        {words.length > 1 && (
          <div
            role="radiogroup"
            aria-label="Choose a word"
            className="shop-words flex max-w-full gap-1.5 overflow-x-auto pb-1 md:max-h-[5rem] md:flex-wrap md:justify-center md:overflow-y-auto md:overflow-x-hidden"
          >
            {words.map((w) => (
              <FilterChip key={w.word} role="radio" active={w.word === on.word} onClick={() => onPickWord(w.word)}>
                {w.word}
              </FilterChip>
            ))}
          </div>
        )}
        <div className="flex w-full gap-2 pt-1">
          <Button variant="ghost" className="flex-1" onClick={g.closeSheet}>
            Later
          </Button>
          <Button variant="teal" className="flex-1" onClick={equip}>
            Put {meta.name} on {on.word}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

function FaceTrio({
  faces,
  active,
  onPick,
  word,
  tier,
}: {
  faces: readonly SceneId[];
  active: SceneId;
  onPick: (id: SceneId) => void;
  word?: string;
  tier?: OwnedWord["tier"];
}) {
  return (
    <div role="radiogroup" aria-label="Choose a card face" className="grid w-full grid-cols-3 gap-2">
      {faces.map((id) => {
        const s = sceneMeta(id);
        const on = id === active;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onPick(id)}
            className={`cel-sm flex flex-col gap-1 rounded-xl p-1 text-left ${on ? "bg-ink text-paper ink-latch" : "press bg-card"}`}
          >
            <span className="card-corner block overflow-hidden border-2 border-ink">
              <SceneThumb scene={id} tier={tier} word={word} />
            </span>
            <span className="truncate px-0.5 text-xs font-medium">{s.name}</span>
          </button>
        );
      })}
    </div>
  );
}
