/**
 * The share video's camera (./loopRenderer), kept apart from the renderer so the share panel can
 * work out where the card stands without loading the video's drawing code (OGL loads on the tap).
 */
import { CARD_H, CARD_W } from "@/lib/cardArt/engrave";

/** The camera's field of view, top to bottom, in degrees, and how far it stands from the card (in card heights). */
export const LOOP_CAMERA = { fov: 30, distance: 2.65 } as const;

/** The card's width in pixels at rest (flat, not lifted), in a frame `height` pixels tall. 901 in the 720-tall video. */
export function restingCardWidth(height: number): number {
  const cardHeight = height / (2 * LOOP_CAMERA.distance * Math.tan((LOOP_CAMERA.fov * Math.PI) / 360));
  return (cardHeight * CARD_W) / CARD_H;
}
