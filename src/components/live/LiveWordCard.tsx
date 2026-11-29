"use client";
/**
 * A word's live card (lib/nftCard; decisions.md #73, part 3): the game's own card, outside the
 * game. The front is the game's front (scenes/SceneFrame), so its letters breathe, blink, and look
 * at the pointer; the turn and the light are the game's (cards/CardTurn). The back is the server's
 * picture of the back (`/s/<word>/back`), which says what the game's back says about the WORD and
 * reads the chain itself: the game's own back (cards/CardBack) tells a player's story, from the
 * player's wallet, and there is no player here.
 *
 * Everything it shows is handed in by the page, which read it from the chain. It keeps nothing in
 * the browser: a marketplace's frame has no storage to keep it in.
 */
import { useEffect, useState } from "react";
import { CardTurn } from "@/components/cards/CardTurn";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import type { Gild } from "@/components/game/TileCharacter";
import type { CollabLook } from "@/lib/collabLook";
import type { Tier } from "@/lib/economy";
import type { SceneId } from "@/lib/scenes";

export function LiveWordCard({
  word,
  upper,
  text,
  tier,
  number,
  gild,
  look,
  scene,
  back,
}: {
  /** UPPERCASE, a dictionary word. */
  word: string;
  upper: boolean[];
  /** The word as its letters stand now ("CRAne"), for the back's description. */
  text: string;
  tier: Tier;
  number: number | null;
  gild: Gild;
  look: CollabLook | null;
  scene: SceneId;
  /** The back's picture (lib/showcase `showcaseBackPath`). */
  back: string;
}) {
  const [flipped, setFlipped] = useState(false);
  // The back's picture is drawn by the server when it is first asked for, which takes a moment:
  // ask a little after the front has settled, so a first turn finds it there.
  useEffect(() => {
    const t = window.setTimeout(() => {
      new Image().src = back;
    }, 1200);
    return () => window.clearTimeout(t);
  }, [back]);
  return (
    <CardTurn
      name={word}
      tier={tier}
      framed
      className="card-stand live-card"
      flipped={flipped}
      onFlip={setFlipped}
      front={<SceneFrame scene={scene} word={word} upper={upper} tier={tier} number={number} gild={gild} collab={look} watch animated={!flipped} />}
      back={
        // eslint-disable-next-line @next/next/no-img-element -- one still picture from the game's own renderer, already sized
        <img src={back} width={1200} height={675} alt={`The back of ${text}’s card.`} className="block h-full w-full" draggable={false} />
      }
    />
  );
}
