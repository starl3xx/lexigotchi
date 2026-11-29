"use client";
/**
 * A gift, opened (decisions.md #77, part 4): the card face on one of the player's own words, as the
 * Shop's view shows a face they have (sheets/ShopItemSheet `OnWord`, `PutOn`), with the owner's
 * words, "Put it on WORD", and "Choose a word" (the face picker). The face was theirs from the
 * moment it was sent (G-A): opening is the ceremony. With no word yet, the face shows alone.
 */
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useGame } from "../state";
import { Button } from "../primitives";
import { sceneMeta } from "@/lib/scenes";
import { SceneThumb } from "../../scenes/SceneFrame";
import { OnWord, PutOn } from "../sheets/ShopItemSheet";
import type { NoteView } from "@/lib/inbox/notes";

export function GiftView({ note, onBack, onDone }: { note: NoteView & { face: NonNullable<NoteView["face"]> }; onBack: () => void; onDone: () => void }) {
  const g = useGame();
  const qc = useQueryClient();
  // the faces the player has are read again, so a gift sent a moment ago counts at once (useGiftedFaces)
  useEffect(() => void qc.invalidateQueries({ queryKey: ["gifts"] }), [qc]);
  const w = g.state.words.find((x) => x.mine) ?? g.state.words[0] ?? null;
  const name = sceneMeta(note.face).name;
  return (
    <div className="flex flex-col gap-3">
      <button onClick={onBack} className="self-start text-sm font-medium text-ink/70 underline">
        Back to your mail
      </button>
      <div>
        <h3 className="font-display text-lg font-extrabold leading-tight">{note.title}</h3>
        <p className="text-sm text-ink/70">{note.body}</p>
      </div>
      <div className="card-stand">{w ? <OnWord scene={note.face} w={w} /> : <SceneThumb scene={note.face} />}</div>
      <div>
        <div className="font-display text-base font-extrabold">{name} is yours</div>
        <p className="text-sm text-ink/70">A card face for every word you hold. It stays with your profile.</p>
      </div>
      {w && <PutOn scene={note.face} w={w} />}
      {w && (
        <Button
          variant="ghost"
          full
          onClick={() => {
            onDone();
            g.openSheet({ kind: "scene", word: w.word });
          }}
        >
          Choose a word
        </Button>
      )}
    </div>
  );
}
