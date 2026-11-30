"use client";
/**
 * A Shop purchase or airmail gift face celebrates once it lands or is opened: for a card face,
 * "Hey, nice Face!" with the face shown live on one of the player's own words (in the rig's
 * celebrate state, with `watch`), a compact word switcher when they hold more than one word, and
 * a one-tap "Put it on WORD" that equips the face, closes the sheet, and confirms in a toast.
 * Accessories (cases) and other Shop items get a clean "Congrats!" confirmation.
 */
import { useEffect, useState, type CSSProperties } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { SceneId } from "@/lib/scenes";
import { SceneFrame, SceneThumb } from "../../scenes/SceneFrame";
import { useWordScene } from "../../scenes/useWordScene";
import { CaseThumb } from "../../cards/CardCase";
import { useCardNumber } from "../../cards/useCardNumber";
import { FilterChip } from "../controls";
import { Button, Sheet } from "../primitives";
import { useGame, type OwnedWord } from "../state";
import { recordGiftedFaceInCache } from "../useShop";
import type { Gild } from "../TileCharacter";

export type GiftNote = { title: string; body: string };

export function ShopBoughtSheet({
  name,
  scene,
  isCase,
  word,
  note,
}: {
  name: string;
  scene: SceneId | null;
  isCase: boolean;
  word?: string;
  note?: GiftNote;
}) {
  const g = useGame();
  const qc = useQueryClient();
  // A gift sent a moment ago counts at once when opened from the mailbox (useGiftedFaces):
  // seed any loaded gifts cache immediately so a quick equip doesn't flash Stock while refetching.
  useEffect(() => {
    if (!note) return;
    if (scene) recordGiftedFaceInCache(qc, scene);
    void qc.invalidateQueries({ queryKey: ["gifts"] });
  }, [note, scene, qc]);
  if (scene) return <FaceBought name={name} face={scene} word={word} note={note} />;
  return (
    <Sheet open onClose={g.closeSheet} title="Congrats!">
      <div className="flex flex-col items-center gap-3 pb-2 text-center">
        {isCase && (
          <div className="mx-auto w-4/5">
            <CaseThumb>
              <SceneThumb scene="stock" tier="Rare" />
            </CaseThumb>
          </div>
        )}
        <div className="pt-1 font-display text-2xl font-extrabold">{name} is yours.</div>
        <p className="max-w-[36ch] text-balance text-sm text-ink/70">
          {isCase ? "Put a word in it with the Case button under its card." : "It’s saved to your Collection."}
        </p>
        <Button variant="ghost" full onClick={g.closeSheet}>
          Done
        </Button>
      </div>
    </Sheet>
  );
}

function GiftNoteBox({ note }: { note: GiftNote }) {
  return (
    <div className="w-full rounded-xl border-2 border-ink/15 bg-card px-3 py-2 text-center">
      <div className="text-sm font-medium text-ink">{note.title}</div>
      {note.body && <p className="mt-0.5 text-xs text-ink/70">{note.body}</p>}
    </div>
  );
}

function FaceBought({ name, face, word, note }: { name: string; face: SceneId; word?: string; note?: GiftNote }) {
  const g = useGame();
  const words = g.state.words;
  const [choice, setChoice] = useState<string | null>(null);
  const on =
    (choice ? words.find((w) => w.word === choice) : null) ??
    (word ? words.find((w) => w.word === word) : null) ??
    words.find((w) => w.mine) ??
    words[0] ??
    null;

  if (!on) {
    return (
      <Sheet open onClose={g.closeSheet} title="Hey, nice Face!">
        <div className="flex flex-col items-center gap-3 pb-2 text-center">
          {note && <GiftNoteBox note={note} />}
          <div className="card-stand animate-drop w-full" style={{ "--card-sx": "0px" } as CSSProperties}>
            <div className="card-corner overflow-hidden border-[3px] border-ink">
              <SceneThumb scene={face} />
            </div>
          </div>
          <div className="pt-1 font-display text-2xl font-extrabold">{name} is yours.</div>
          <p className="max-w-[36ch] text-balance text-sm text-ink/70">
            It’s permanently in your Collection. Once you spell a word, you can put it on as many of your cards as you like.
          </p>
          <Button variant="ghost" full onClick={g.closeSheet}>
            Done
          </Button>
        </div>
      </Sheet>
    );
  }

  return <FaceWithWords name={name} face={face} words={words} on={on} onPick={setChoice} note={note} />;
}

function FaceWithWords({
  name,
  face,
  words,
  on,
  onPick,
  note,
}: {
  name: string;
  face: SceneId;
  words: readonly OwnedWord[];
  on: OwnedWord;
  onPick: (word: string) => void;
  note?: GiftNote;
}) {
  const g = useGame();
  const { set } = useWordScene(on.word);
  const number = useCardNumber(on.word);
  const gild = Math.max(0, Math.min(5, Math.round(on.prestigeLevel))) as Gild;

  const equip = () => {
    set(face);
    g.closeSheet();
    g.toast(`${name} is now on ${on.word}.`, "good");
  };

  return (
    <Sheet open onClose={g.closeSheet} title="Hey, nice Face!">
      <div className="flex flex-col items-center gap-3 pb-2 text-center">
        {note && <GiftNoteBox note={note} />}
        <div className="card-stand animate-drop w-full" style={{ "--card-sx": "0px" } as CSSProperties}>
          <div className="card-corner overflow-hidden border-[3px] border-ink">
            <SceneFrame scene={face} word={on.word} upper={on.upper} state="celebrate" gild={gild} tier={on.tier} number={number} watch />
          </div>
        </div>
        <div className="pt-1 font-display text-2xl font-extrabold">{name} is yours.</div>
        <p className="max-w-[36ch] text-balance text-sm text-ink/70">
          It’s permanently in your Collection. Put it on as many of your words as you like, anytime.
        </p>
        {words.length > 1 && (
          <div
            role="radiogroup"
            aria-label="Choose a word"
            className="shop-words flex max-w-full gap-1.5 overflow-x-auto pb-1 md:max-h-[5rem] md:flex-wrap md:justify-center md:overflow-y-auto md:overflow-x-hidden"
          >
            {words.map((w) => (
              <FilterChip key={w.word} role="radio" active={w.word === on.word} onClick={() => onPick(w.word)}>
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
            Put it on {on.word}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
