"use client";
/**
 * A cased word on its standalone share page (`/s/[text]`): shows the live SceneFrame inside an
 * interactive 3D Collector's case that visitors can drag to spin or flip over to see the word's
 * engraved card back through the clear plastic slab.
 */
import type { Gild } from "@/components/game/TileCharacter";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import { CaseSlab } from "./CaseSlab";
import type { Tier } from "@/lib/economy";
import type { SceneId } from "@/lib/scenes";
import type { CollabLook } from "@/lib/collabLook";
import { CARD_LOOKS } from "@/lib/cardArt/looks";
import { collabCardLook } from "@/lib/collabLook";

export function ShowcaseCase({
  word,
  upper,
  scene,
  tier,
  number,
  gild,
  collab,
  sinceMs,
  backSrc,
}: {
  word: string;
  upper: boolean[];
  scene: SceneId;
  tier?: Tier;
  number: number | null;
  gild: Gild;
  collab: CollabLook | null;
  sinceMs: number;
  backSrc: string;
}) {
  const ink = (collab ? collabCardLook(collab) : CARD_LOOKS[tier ?? "Common"]).ink;
  return (
    <div className="w-full max-w-3xl">
      <CaseSlab
        drag
        className="cc-showcase"
        code={word}
        ink={ink}
        since={sinceMs}
        front={<SceneFrame scene={scene} word={word} upper={upper} tier={tier} number={number} gild={gild} collab={collab} watch />}
        backContent={<img src={backSrc} width={1200} height={675} decoding="async" alt={`${word}’s card back`} className="block h-full w-full object-cover" />}
      />
    </div>
  );
}
