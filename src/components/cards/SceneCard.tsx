"use client";
/**
 * A word's card in the game: its front (the word in its scene, scenes/SceneFrame) and its story on
 * the back (./CardBack), turned by the button in its corner.
 *
 * The turn, the back's first mount, and the card's own light are ./CardTurn's, which knows nothing
 * of the game: this hands it the game's word (its name, its rarity, whether it is hungry) and the
 * game's back. A card outside the game hands it another back (the NFT's live card).
 */
import type { ReactNode } from "react";
import { hunger, type OwnedWord } from "../game/state";
import { CardBack } from "./CardBack";
import { CardTurn } from "./CardTurn";

export { FLIP_MS, FlipIcon } from "./CardTurn";

export function SceneCard({
  word,
  front,
  flipped,
  onFlip,
  small = false,
  framed = false,
  onOpen,
  live = true,
  className = "",
}: {
  word: OwnedWord;
  /** The front: the word standing in its scene (scenes/SceneFrame). */
  front: ReactNode;
  flipped?: boolean;
  onFlip?: (back: boolean) => void;
  /** A thumbnail (the Bag's grid): the back's short form, and a smaller button. */
  small?: boolean;
  /** Draw the card's own outline and corners (a card on the page); off where the host frames it. */
  framed?: boolean;
  /** Tapping the card, either side, opens the word (a card in the Bag). */
  onOpen?: () => void;
  /** Off while something covers the card (a sheet over the Today stage), so only the card in focus
   *  catches the light. */
  live?: boolean;
  className?: string;
}) {
  return (
    <CardTurn
      name={word.word}
      tier={word.tier}
      hungry={hunger(word) === "hungry"}
      front={front}
      back={<CardBack word={word} mini={small} />}
      flipped={flipped}
      onFlip={onFlip}
      small={small}
      framed={framed}
      onOpen={onOpen}
      live={live}
      className={className}
    />
  );
}
