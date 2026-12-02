import type { ReactElement } from "react";
import { OgTile } from "./tile";
import { PAPER, paperMedal } from "@/lib/cardArt/paper";
import { svgDataUri } from "@/lib/cardArt/engrave";
import { TWINKLE_LETTERS } from "@/components/game/tileShapes";
import { ALPHABET, scrabbleValue } from "@/lib/economy";

/**
 * A letter's NFT picture, as the element the picture route draws (`/l/{id}/card`; decisions.md
 * #73): the letter's own character, as the share pictures draw it (`_og/tile`, the game's rig as a
 * still), on the game's paper with the stock card's engraving and crosshatch (lib/cardArt/paper).
 * Lowercase ids 0..25 and UPPERCASE 26..51.
 *
 * - **On paper, never the dark table.** Look 1 stood the letter on the table, where its ink arms,
 *   legs, and shoes were hard to see (the rule a dark card face already follows, decisions.md #57).
 * - **A lowercase letter shows its points, and a rare letter its corner twinkle,** as in the game.
 *   The twinkle is the game's own rule, the six rarest letters: one more than the five grails, so
 *   W's picture has it beside the trait "Grail: No".
 *
 * Here, and not in the route, so that its test can draw it too: when what this returns changes,
 * the picture's look has changed, and `LETTER_LOOK` (lib/letterMetadata) must move with it
 * (tests/collection-art.test.tsx).
 */

/** 3000 × 3000: the size OpenSea asks for. */
export const LETTER_PICTURE = 3000;
/** The letter's width in the picture (its box is 240 by 340 units, so it stands 1,955 tall). */
export const LETTER_PICTURE_TILE = 1380;
let ground: string | null = null;

export function letterPicture(id: number): ReactElement {
  const upper = id >= 26;
  const L = ALPHABET[id % 26];
  ground ??= svgDataUri(paperMedal(LETTER_PICTURE));
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: LETTER_PICTURE,
        height: LETTER_PICTURE,
        fontFamily: "Soehne",
        backgroundColor: PAPER,
      }}
    >
      <img src={ground} width={LETTER_PICTURE} height={LETTER_PICTURE} style={{ position: "absolute", left: 0, top: 0 }} />
      <OgTile char={upper ? L : L.toLowerCase()} upper={upper} w={LETTER_PICTURE_TILE} uid={`l${id}`} points={upper ? undefined : scrabbleValue(L)} spark={TWINKLE_LETTERS.has(L)} />
    </div>
  );
}
