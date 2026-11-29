"use client";
/**
 * A letter's live page (lib/nftCard; decisions.md #73, part 3): the letter's own character, drawn
 * by the game's rig, alive as a letter at rest is in the game. It breathes, it blinks and glances
 * now and then, and its eyes follow a pointer that is over it. Nothing else: a letter id never
 * changes what it is, so there is nothing to read.
 */
import { useRef } from "react";
import { TileCharacter, useGaze, usePrefersReducedMotion, useWordLife } from "@/components/game/TileCharacter";

export function LiveLetter({ char, upper }: { char: string; upper: boolean }) {
  const reduced = usePrefersReducedMotion();
  const row = useRef<HTMLDivElement>(null);
  useWordLife(row, !reduced);
  const gaze = useGaze(row, !reduced);
  return (
    <div ref={row} className="live-letter" {...gaze}>
      {/* `fluid`: the letter fills its box, which is measured on the frame (globals.css, .live-letter) */}
      <TileCharacter char={char} upper={upper} state="idle" size={400} detail="full" fluid />
    </div>
  );
}
