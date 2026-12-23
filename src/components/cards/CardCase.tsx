"use client";
/**
 * A word's card in its plastic case (decisions.md #42, #89; ./CaseSlab): resolves the word's
 * collab/rarity sticker ink and mounts the live `<CardBack />` when no custom `backContent` is
 * supplied. Standalone share pages (`/s/[text]`) use `./CaseSlab` directly so they never pull
 * game state or wallet/Farcaster providers into their bundle.
 */
import type { ReactNode } from "react";
import { CARD_LOOKS } from "@/lib/cardArt/looks";
import { collabCardLook } from "@/lib/collabLook";
import { useCollabLook } from "@/components/game/collabLooksContext";
import type { OwnedWord } from "../game/state";
import { CardBack } from "./CardBack";
import { CaseSlab } from "./CaseSlab";

export {
  BAR_MODULES,
  CASE_REST,
  CASE_TURN_MS,
  CORNER_STEPS,
  CaseSlab,
  CaseThumb,
  TILT_MAX,
  barcodeBars,
  caseCorners,
  dragTilt,
  isBackSide,
  nearestSide,
  restAngle,
  settleTilt,
  showsBack,
} from "./CaseSlab";

export function CardCase({
  word,
  front,
  backContent,
  ink: inkProp,
  code: codeProp,
  since,
  drag = false,
  onFlip,
  className = "",
}: {
  word?: OwnedWord;
  /** The card's front: the word standing in its scene (scenes/SceneFrame). */
  front: ReactNode;
  /** Optional custom card back (used by Shop preview and /admin Card Studio). */
  backContent?: ReactNode;
  /** Optional sticker ink override (defaults to the word's collab/rarity look, or Rare). */
  ink?: string;
  /** Optional barcode seed & accessible name when `word` is omitted. */
  code?: string;
  /** When the word went into its case (ms), for the sticker's "Authenticated" day. Unknown: the sticker leaves it out. */
  since?: number | null;
  /** Turn it with a drag too (an opened word's card). Off where a drag means something else. */
  drag?: boolean;
  onFlip?: (back: boolean) => void;
  className?: string;
}) {
  // The case's sticker is lettered in the ink of the card inside it: a collab word's own look's
  // (lib/collabLook.ts), in place of its rarity's.
  const mine = useCollabLook(word?.word ?? "");
  const look = mine ? collabCardLook(mine) : CARD_LOOKS[word?.tier ?? "Rare"];
  const ink = inkProp ?? look.ink;
  const code = word?.word ?? codeProp ?? "case";
  const barcodeSeed = word?.word ?? codeProp ?? "lexigotchi";
  const resolvedBack = backContent ?? (word ? <CardBack word={word} /> : null);
  return (
    <CaseSlab
      front={front}
      backContent={resolvedBack}
      ink={ink}
      code={code}
      barcodeSeed={barcodeSeed}
      since={since}
      drag={drag}
      onFlip={onFlip}
      className={className}
    />
  );
}
