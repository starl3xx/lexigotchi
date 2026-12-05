"use client";
/**
 * Interactive fanned 3-card collectible deck for the landing page (Delight & Motion System #8).
 *
 * Three real one-of-one `<SceneFrame small />` word cards fan open on hover or tap, and clicking
 * any card brings it to the front of the hand. Only translates and rotates the outer card wrappers
 * (never scales letter tiles), respects `prefers-reduced-motion`, and carries zero wallet imports.
 */
import { useState } from "react";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import type { Gild } from "@/components/game/TileCharacter";
import { NO_COLLAB, tierWith } from "@/lib/rarity";
import type { SceneId } from "@/lib/scenes";

interface DeckCard {
  word: string;
  scene: SceneId;
  upper: boolean[];
  gild: Gild;
}

/** Each card's look; its word is the page's (`ExampleSlots.deck`, words the game offers: decisions.md #111). */
const DECK_LOOKS: readonly Omit<DeckCard, "word">[] = [
  { scene: "bookshelf", upper: [true, true, true, false, false], gild: 0 },
  { scene: "marquee", upper: [true, true, true, true, true], gild: 2 },
  { scene: "stage", upper: [true, true, true, true, true], gild: 5 },
];

export function FannedDeck({ words }: { words: readonly string[] }) {
  const DECK_CARDS: readonly DeckCard[] = DECK_LOOKS.map((look, i) => ({ ...look, word: words[i] }));
  // Index of the card currently on top of the hand (defaults to the center card).
  const [frontIdx, setFrontIdx] = useState(1);
  const [tappedOpen, setTappedOpen] = useState(false);

  const slotFor = (idx: number): "left" | "center" | "right" => {
    if (idx === frontIdx) return "center";
    const leftIdx = (frontIdx + 2) % DECK_CARDS.length;
    return idx === leftIdx ? "left" : "right";
  };

  return (
    <div
      className="fan-deck relative flex h-full w-full items-center justify-center"
      data-open={tappedOpen ? "true" : "false"}
      onMouseLeave={() => setTappedOpen(false)}
      role="group"
      aria-label="Sample one-of-one word cards"
    >
      {DECK_CARDS.map((card, idx) => {
        const slot = slotFor(idx);
        const isFront = slot === "center";
        const tier = tierWith(card.word, NO_COLLAB);
        return (
          <button
            key={idx}
            type="button"
            data-slot={slot}
            aria-pressed={isFront}
            aria-label={`${card.word} (${tier} one-of-one card)${isFront ? ", in front" : ", bring to front"}`}
            onClick={() => {
              if (isFront) {
                setTappedOpen((v) => !v);
              } else {
                setFrontIdx(idx);
                setTappedOpen(true);
              }
            }}
            className="fan-card card-corner absolute block w-[152px] cursor-pointer overflow-hidden p-0 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-candy-deep sm:w-[160px]"
          >
            <SceneFrame
              small
              animated={isFront}
              scene={card.scene}
              word={card.word}
              upper={card.upper}
              tier={tier}
              gild={card.gild}
            />
          </button>
        );
      })}
    </div>
  );
}
